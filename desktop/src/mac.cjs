'use strict';

const {spawn} = require('node:child_process');
const {existsSync} = require('node:fs');
const {join} = require('node:path');
const {createInterface} = require('node:readline');

const sections = ['trackpad', 'mouse', 'helper', 'lid', 'touchbar'];
const languages = ['en', 'tr', 'de'];

function createMacHost({app, onClose = () => {}, platform = process.platform,
  resources = process.resourcesPath, spawnProcess = spawn, exists = existsSync}) {
  const parent = app.isPackaged ? join(resources, 'native') : join(app.getAppPath(), 'native', 'build');
  const executable = join(parent, 'Tihulu Mac Studio.app', 'Contents', 'MacOS', 'TihuluMacStudio');
  let session;

  function available() { return platform === 'darwin' && exists(executable); }
  function isOpen() { return !!session && !session.closing; }
  function send(target, message) {
    if (target.child.stdin.writable && !target.child.stdin.destroyed)
      target.child.stdin.write(JSON.stringify(message) + '\n');
  }
  async function open(language = 'en', section) {
    if (!languages.includes(language) || (section !== undefined && !sections.includes(section)))
      throw new Error('Invalid Mac Studio view');
    if (!available()) throw new Error('Mac hardware module is unavailable');
    if (session?.closing) await session.closed;
    if (session) {
      const current = session;
      await current.ready;
      if (current === session && !current.closing) send(current, {action:'focus', language, section});
      return;
    }
    const child = spawnProcess(executable, ['-StudioLanguage', language, '-StudioDevice', section ?? 'trackpad'],
      {stdio:['pipe', 'pipe', 'ignore']});
    const current = {child, closing:false};
    session = current;
    let resolveClosed;
    current.closed = new Promise(resolve => { resolveClosed = resolve; });
    current.ready = new Promise((resolve, reject) => {
      const lines = createInterface({input:child.stdout});
      const timeout = setTimeout(() => {
        reject(new Error('Mac Studio did not start'));
        child.kill();
      }, 30000);
      timeout.unref();
      lines.on('line', line => {
        if (line === 'studio-ready') { clearTimeout(timeout); resolve(); }
      });
      // A window can be closed between a focus request and its delivery.
      child.stdin.on('error', () => {});
      function finished(error) {
        clearTimeout(timeout);
        clearTimeout(current.killTimer);
        lines.close();
        reject(error instanceof Error ? error : new Error('Mac Studio closed before it was ready'));
        resolveClosed();
        if (session === current) { session = undefined; onClose(); }
      }
      child.once('error', finished);
      child.once('close', finished);
    });
    await current.ready;
  }
  function close() {
    const current = session;
    if (!current) return Promise.resolve();
    if (!current.closing) {
      current.closing = true;
      // EOF releases the original editor's MIDI notes and haptics even if the Electron process exits.
      current.child.stdin.end();
      current.killTimer = setTimeout(() => current.child.kill(), 3000);
      current.killTimer.unref();
    }
    return current.closed;
  }
  return {available, isOpen, open, close};
}
module.exports = {createMacHost};
