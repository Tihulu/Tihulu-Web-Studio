// SPDX-License-Identifier: AGPL-3.0-or-later
'use strict';

const {test} = require('node:test');
const assert = require('node:assert/strict');
const {EventEmitter} = require('node:events');
const {PassThrough} = require('node:stream');
const {join} = require('node:path');
const {createSurfaceHost} = require('./surface-host.cjs');

function setup(options = {}) {
  const events = [], spawns = [];
  const host = createSurfaceHost({
    app:{isPackaged:true}, platform:'darwin', resources:'Resources', exists:() => true,
    graceMs:15, emit:event=>events.push(event),
    spawnProcess(file, args, config) {
      const child = new EventEmitter();
      Object.assign(child, {file, args, config, stdin:new PassThrough(), stdout:new PassThrough(),
        ready:()=>child.stdout.write('{"type":"ready"}\n'),
        exit:()=>child.emit('close', 0),
        signals:[], kill(signal) { child.signals.push(signal); if (signal === 'SIGKILL') child.exit(); }});
      spawns.push(child);
      return child;
    },
    ...options
  });
  return {events, spawns, host};
}

test('Mac surface is gated by OS and presence of the packaged binary', async () => {
  for (const options of [{platform:'win32'}, {platform:'linux'}, {exists:()=>false}]) {
    const {host, spawns} = setup(options);
    assert.equal(host.available(), false);
    await assert.rejects(host.open(), /unavailable/);
    assert.equal(host.send({type:'start'}), false);
    assert.equal(spawns.length, 0);
    await host.close();
  }
});

test('one session, ordered UTF-8 frames, no commands before readiness, clean shutdown', async () => {
  const {host, events, spawns} = setup();
  const first = host.open(), second = host.open();
  assert.equal(spawns.length, 1);
  const [child] = spawns;
  assert.equal(child.file, join('Resources','native','Tihulu Mac Studio.app','Contents','MacOS','TihuluSurface'));
  assert.deepEqual(child.args, []);
  assert.deepEqual(child.config.stdio, ['pipe','pipe','ignore']);
  assert.equal(host.send({type:'start'}), false);
  const bytes = Buffer.from('false\n[]\nnot JSON\n{"type":"status","message":"ü"}\r\n{"type":"ready"}\n{"type":"ports"}\n');
  const split = bytes.indexOf('ü') + 1;
  child.stdout.write(bytes.subarray(0,split));
  child.stdout.write(bytes.subarray(split));
  await Promise.all([first, second]);
  assert.deepEqual(events, [{type:'status',message:'ü'}, {type:'ready'}, {type:'ports'}]);
  const closing = host.close();
  assert.equal(child.stdin.writableEnded, true);
  assert.equal(host.send({type:'heartbeat'}), false);
  child.stdout.write('{"type":"late"}\n');
  child.exit();
  await closing;
  assert.equal(events.length, 3);
});

test('validates channel messages, haptic limits, routes and command fields before writing', async () => {
  const {host, spawns} = setup({app:{isPackaged:false,getAppPath:()=> 'dev'}});
  const opening = host.open(), [child] = spawns;
  assert.equal(child.file, join('dev','native','build','Tihulu Mac Studio.app','Contents','MacOS','TihuluSurface'));
  child.ready();
  await opening;
  const midi = {type:'midi',port:'tihulu-virtual-source',bytes:[0x90,60,125]};
  const tone = {type:'hapticTone',owner:'player-1',notes:[69,72.25],velocity:100,gain:1,kind:'note'};
  const commands = [
    ...['start','stop','panic','rescan','heartbeat','status'].map(type=>({type})),
    ...[true,false].map(enabled=>({type:'clickGuard',enabled})),
    ...['','-24','tihulu-haptic-in'].map(port=>({type:'midiInput',port})),
    midi, {...midi,port:'125',bytes:[0xc7,19]}, {...midi,bytes:[0xdf,45]}, {...midi,bytes:[0xe0,0,64]},
    {type:'hapticGain',value:0.35},{type:'haptic',pattern:'levelChange'},tone,
    {...tone,notes:[36],kind:'drum',source:'mouse'}, {type:'hapticTone',owner:'player-1',notes:[]}
  ];
  for (const command of commands) assert.equal(host.send(command), true, JSON.stringify(command));
  for (const bad of [
    null, [], 0, {type:'shutdown'}, {type:'start',extra:true}, {type:'midiInput',port:'2147483648'},
    {type:'clickGuard'}, {type:'clickGuard',enabled:1}, {type:'clickGuard',enabled:'false'},
    {type:'clickGuard',enabled:true,background:true}, {type:'clickGuard',enabled:true,mask:1},
    {...midi,port:'tihulu-haptic-in'}, {...midi,port:123}, {...midi,bytes:[0x7f,60,127]},
    {...midi,bytes:[0xf0,60,127]}, {...midi,bytes:[0x90,60]}, {...midi,bytes:[0xc0,60,1]},
    {...midi,bytes:[0x90,60,128]}, {...midi,bytes:[0x90,60.1,1]}, {type:'hapticGain',value:Infinity},
    {type:'haptic',pattern:'unknown'}, {...tone,velocity:-1}, {...tone,gain:1.01},
    {...tone,owner:'a'.repeat(161)}, {...tone,notes:[NaN]}, {...tone,notes:new Array(33).fill(60)},
    {...tone,notes:[,]}, {...tone,kind:'sequence'}
  ]) assert.equal(host.send(bad), false, JSON.stringify(bad));
  assert.deepEqual(child.stdin.read().toString().trim().split('\n').map(s=>JSON.parse(s)), commands);
  const closing = host.close();
  child.exit();
  await closing;
});

test('a reopen waits for the old helper to release exclusive hardware', async () => {
  const {host, events, spawns} = setup();
  const first = host.open();
  const closing = host.close();
  const restart = host.open();
  await assert.rejects(first, /closed/);
  assert.equal(spawns.length, 1);
  spawns[0].exit();
  await closing;
  spawns[1].ready();
  await restart;
  spawns[1].exit();
  assert.deepEqual(events, [{type:'ready'}, {type:'disconnected'}]);
});

test('startup timeout ends input and escalates if the child ignores shutdown', async () => {
  const {host, events, spawns} = setup({startupMs:10});
  await assert.rejects(host.open(), /timed out/);
  assert.ok(spawns[0].stdin.writableEnded);
  await host.close();
  assert.deepEqual(spawns[0].signals, ['SIGTERM','SIGKILL']);
  assert.deepEqual(events, [{type:'disconnected'}]);
});

test('errors, EOF, and oversized frames reject startup and disconnect exactly once', async () => {
  for (const fail of [
    child=>child.emit('error', new Error('spawn failed')),
    child=>child.stdin.emit('error', new Error('EPIPE')),
    child=>child.stdout.end(),
    child=>child.stdout.write('x'.repeat(65537)),
    child=>child.exit()
  ]) {
    const {host, events, spawns} = setup();
    const opening = host.open();
    fail(spawns[0]);
    await assert.rejects(opening);
    spawns[0].exit();
    await host.close();
    assert.deepEqual(events, [{type:'disconnected'}]);
  }
});

test('a stalled pipe is shut down rather than buffering unbounded messages', async () => {
  const {host, events, spawns} = setup();
  const opening = host.open(), [child] = spawns;
  child.ready();
  await opening;
  child.stdin.cork();
  let count = 0;
  while (count < 3000 && host.send({type:'heartbeat'})) count++;
  assert.ok(count > 0 && count < 3000);
  assert.equal(child.stdin.writableEnded, true);
  child.exit();
  await host.close();
  assert.deepEqual(events, [{type:'ready'}, {type:'disconnected'}]);
});
