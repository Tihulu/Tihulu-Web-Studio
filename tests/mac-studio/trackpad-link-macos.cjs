// SPDX-License-Identifier: AGPL-3.0-or-later
// Exercise the distributed app and its silent device discovery on the hosted Mac.
const assert = require('node:assert/strict');
const {spawn} = require('node:child_process');
const {join} = require('node:path');
const {setTimeout: delay} = require('node:timers/promises');
const WebSocket = require('ws');

const url = 'ws://127.0.0.1:47631/studio';
const origin = 'https://tihulu.github.io';
const protocol = 'tihulu-studio-v1';
const sockets = new Set();

function openSession(address = url, site = origin, requested = protocol) {
  const socket = new WebSocket(address, requested, {origin: site, handshakeTimeout: 2500});
  sockets.add(socket);
  socket.on('close', () => sockets.delete(socket));
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.terminate();
      reject(new Error('No Trackpad Link welcome'));
    }, 3000);
    socket.once('error', reject);
    socket.once('close', (code) => {
      clearTimeout(timer);
      reject(new Error('Connection closed before welcome: ' + code));
    });
    socket.once('message', (data) => {
      clearTimeout(timer);
      try {
        const message = JSON.parse(data);
        assert.equal(message.type, 'hello');
        assert.equal(message.version, 1);
        assert.equal(socket.protocol, protocol);
        resolve(socket);
      } catch (error) {
        reject(error);
      }
    });
  });
}

async function ping(socket) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Missing pong')), 1500);
    socket.once('message', (data) => {
      clearTimeout(timer);
      try { assert.equal(JSON.parse(data).type, 'pong'); resolve(); }
      catch (error) { reject(error); }
    });
    socket.send(JSON.stringify({type: 'ping'}));
  });
}

async function closeSession(socket) {
  const closed = new Promise((resolve) => socket.once('close', resolve));
  socket.close();
  await closed;
}

async function waitForAgent(process) {
  for (let attempt = 0; attempt < 40; attempt++) {
    assert.equal(process.exitCode, null, 'Agent exited during startup');
    try { return await openSession(); }
    catch (error) {
      if (error.code !== 'ECONNREFUSED' || attempt === 39) throw error;
      await delay(100);
    }
  }
}

async function main() {
  const bundle = process.argv[2];
  assert.ok(bundle, 'Pass the unpacked application path');
  const app = spawn(join(bundle, 'Contents/MacOS/TihuluTrackpadLink'), {stdio: 'inherit'});
  try {
    const active = await waitForAgent(app);
    await ping(active);
    await assert.rejects(openSession(), 'Only one tab can own the connection');
    await closeSession(active);
    await assert.rejects(openSession(url, 'https://example.org'), 'Reject other origins');
    await assert.rejects(openSession(url + '/wrong'), 'Reject unexpected paths');
    await assert.rejects(openSession(url, origin, 'wrong-protocol'), 'Reject other protocols');
    const next = await openSession();
    await ping(next);
    const discovered = new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('No device report from the installed agent')), 2400);
      next.once('message', data => {
        clearTimeout(timer);
        try {
          const report = JSON.parse(data);
          assert.equal(report.type, 'devices');
          for (const key of ['trackpad', 'mouse', 'haptics', 'musicalHaptics']) assert.equal(typeof report[key], 'boolean');
          resolve();
        } catch (error) { reject(error); }
      });
    });
    next.send(JSON.stringify({type:'start'}));
    await discovered;
    const leaseEnded = new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('A silent session kept its device lease')), 5500);
      next.once('close', () => { clearTimeout(timer); resolve(); });
    });
    await leaseEnded;
    const final = await openSession();
    await closeSession(final);
    console.log('Packaged agent passed loopback, origin, path, subprotocol, single-owner, ping, capability discovery, idle release and reconnect checks.');
  } finally {
    for (const socket of sockets) socket.terminate();
    app.kill();
  }
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
