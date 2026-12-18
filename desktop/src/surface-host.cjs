// SPDX-License-Identifier: AGPL-3.0-or-later
'use strict';

const {spawn} = require('node:child_process');
const {existsSync} = require('node:fs');
const {join} = require('node:path');

const inRange = (n, min, max) => Number.isFinite(n) && n >= min && n <= max;
const endpoint = id => typeof id === 'string' && /^-?\d{1,10}$/.test(id) &&
  inRange(Number(id), -2147483648, 2147483647);
const dataByte = n => Number.isInteger(n) && inRange(n, 0, 127);

function validCommand(c) {
  if (!c || Object.getPrototypeOf(c) !== Object.prototype || !Object.hasOwn(c, 'type')) return false;
  const only = (...fields) => Object.keys(c).every(k => k === 'type' || fields.includes(k));
  switch (c.type) {
    case 'start': case 'stop': case 'status': case 'panic': case 'rescan': case 'heartbeat':
      return only();
    case 'clickGuard':
      return only('enabled') && Object.hasOwn(c, 'enabled') && typeof c.enabled === 'boolean';
    case 'midiInput':
      return only('port') && (c.port === '' || c.port === 'tihulu-haptic-in' || endpoint(c.port));
    case 'midi': {
      if (!only('port','bytes') || !(c.port === 'tihulu-virtual-source' || endpoint(c.port)) ||
          !Array.isArray(c.bytes) || c.bytes.length < 2 || c.bytes.length > 3) return false;
      // Single channel-voice messages. Program change and channel pressure have one data byte.
      const [status, a, b] = c.bytes;
      return Number.isInteger(status) && inRange(status, 0x80, 0xef) && dataByte(a) &&
        ((status & 0xe0) === 0xc0 ? c.bytes.length === 2 : c.bytes.length === 3 && dataByte(b));
    }
    case 'haptic':
      return only('pattern') && ['generic','alignment','levelChange'].includes(c.pattern);
    case 'hapticGain':
      return only('value') && inRange(c.value, 0, 1);
    case 'hapticTone':
      if (!only('owner','source','kind','notes','velocity','gain') ||
          typeof c.owner !== 'string' || !c.owner.length || c.owner.length > 160 ||
          !Array.isArray(c.notes) || c.notes.length > 32 ||
          ('source' in c && !['trackpad','mouse'].includes(c.source)) ||
          ('kind' in c && !['note','drum','speech'].includes(c.kind)) ||
          ('gain' in c && !inRange(c.gain, 0, 1))) return false;
      for (const pitch of c.notes) if (!inRange(pitch, 0, 127)) return false;
      return c.notes.length ? inRange(c.velocity, 1, 127) : !('velocity' in c) || c.velocity === 0;
    default:
      return false;
  }
}

function createSurfaceHost({app, emit, platform = process.platform, resources = process.resourcesPath,
  spawnProcess = spawn, exists = existsSync, startupMs = 15000, graceMs = 1500}) {
  const parent = app.isPackaged ? join(resources, 'native') : join(app.getAppPath(), 'native', 'build');
  const executable = join(parent, 'Tihulu Mac Studio.app', 'Contents', 'MacOS', 'TihuluSurface');
  let session;
  const available = () => platform === 'darwin' && exists(executable);

  function shutdown(s, failure) {
    if (s.closing) return;
    s.closing = true;
    clearTimeout(s.startup);
    s.reject(failure || new Error('Surface closed before startup'));
    if (!s.exited) {
      // EOF lets the helper release active notes, controllers and motor voices.
      s.terminate = setTimeout(() => {
        s.force = setTimeout(() => s.child.kill('SIGKILL'), graceMs);
        s.child.kill('SIGTERM');
      }, graceMs);
      s.child.stdin.end();
    }
    if (failure) emit({type:'disconnected'});
  }

  async function open() {
    while (session?.closing) await session.closed;
    if (session) return session.ready;
    if (!available()) throw new Error('Mac surface bridge unavailable');
    const child = spawnProcess(executable, [], {stdio:['pipe','pipe','ignore']});
    const s = session = {child};
    s.ready = new Promise((resolve, reject) => { s.resolve = resolve; s.reject = reject; });
    s.closed = new Promise(resolve => { s.finish = resolve; });
    const fail = error => shutdown(s, error);
    s.startup = setTimeout(() => fail(new Error('Mac surface startup timed out')), startupMs);
    child.on('error', fail);
    child.stdin.on('error', fail);
    child.stdout.on('error', fail);
    child.stdout.once('end', () => fail(new Error('Mac surface stream ended')));
    child.once('close', () => {
      s.exited = true;
      clearTimeout(s.terminate);
      clearTimeout(s.force);
      fail(new Error('Mac surface process closed'));
      if (session === s) session = undefined;
      s.finish();
    });

    let tail = '';
    child.stdout.setEncoding('utf8');
    child.stdout.on('data', chunk => {
      if (s.closing) return;
      const lines = (tail + chunk).split('\n');
      tail = lines.pop();
      for (const line of lines) {
        if (s.closing) return;
        if (line.length > 65536) return fail(new Error('Oversized surface event'));
        let event;
        try { event = JSON.parse(line); } catch { continue; }
        if (!event || typeof event !== 'object' || Array.isArray(event)) continue;
        if (event.type === 'ready') {
          clearTimeout(s.startup);
          s.started = true;
          s.resolve();
        }
        emit(event);
      }
      if (tail.length > 65536) fail(new Error('Oversized surface event'));
    });
    return s.ready;
  }

  function send(command) {
    const s = session;
    if (!s?.started || s.closing || !validCommand(command)) return false;
    // Never queue stale gestures or silently lose note-offs if the native reader stalls.
    const pipe = s.child.stdin;
    if (!pipe.writable || pipe.writableLength >= 32768) {
      shutdown(s, new Error('Mac surface pipe unavailable'));
      return false;
    }
    try { pipe.write(JSON.stringify(command) + '\n'); return true; }
    catch (error) { shutdown(s, error); return false; }
  }
  function close() {
    const s = session;
    if (!s) return Promise.resolve();
    shutdown(s);
    return s.closed;
  }
  return {available, open, send, close};
}
module.exports = {createSurfaceHost};
