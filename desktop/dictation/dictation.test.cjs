'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { EventEmitter } = require('node:events');
const { makeWav, registerDictation } = require('./main.cjs');
const strings = require('./strings.js');

test('WAV has exactly the requested signed little endian mono samples', () => {
  const raw = makeWav(Int16Array.of(-32768, 0, 32767));
  assert.equal(raw.length, 50);
  assert.equal(raw.toString('ascii', 0, 4), 'RIFF');
  assert.equal(raw.readUInt32LE(4), 42);
  assert.equal(raw.readUInt32LE(24), 16000);
  assert.equal(raw.readUInt16LE(22), 1);
  assert.equal(raw.readUInt32LE(40), 6);
  assert.deepEqual([...raw.subarray(44)], [0, 128, 0, 0, 255, 127]);
  for (const input of [[], new Int16Array(), new Int16Array(16000 * 61), new Uint8Array(4)]) assert.throws(() => makeWav(input));
});

test('dictation labels cover the same actions and errors in all interface languages', () => {
  for (const language of ['en', 'tr', 'de']) assert.deepEqual(Object.keys(strings[language]).sort(), Object.keys(strings.en).sort());
});

test('IPC consumes local audio, transcribes with selected model, cleans up and rejects other pages', {skip: process.platform === 'win32'}, async t => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'tihulu-dictation-test-'));
  t.after(() => fs.rm(dir, {recursive:true,force:true}));
  const cli = path.join(dir,'whisper-cli');
  const model = path.join(dir,'ggml-base.bin');
  const trace = path.join(dir,'trace.json');
  const env = ['TIHULU_WHISPER_CLI','TIHULU_WHISPER_MODEL','TIHULU_TEST_TRACE'];
  const original = env.map(key => process.env[key]);
  t.after(() => env.forEach((key,i) => { if(original[i] === undefined) delete process.env[key]; else process.env[key] = original[i]; }));
  await fs.writeFile(model, 'fake test model');
  await fs.writeFile(cli, '#!/usr/bin/env node\nconst fs=require("node:fs"),args=process.argv.slice(2);fs.writeFileSync(process.env.TIHULU_TEST_TRACE,JSON.stringify(args));fs.writeFileSync(args[args.indexOf("-of")+1]+".txt"," Sözler burada. ");', {mode:0o700});
  process.env.TIHULU_WHISPER_CLI = cli;
  process.env.TIHULU_WHISPER_MODEL = model;
  process.env.TIHULU_TEST_TRACE = trace;
  const handlers = {};
  const app = new EventEmitter();
  app.getPath = () => dir;
  const sender = new EventEmitter();
  sender.id = 1;
  const event = {sender};
  registerDictation({ipcMain:{handle:(name,fn)=>{handlers[name]=fn;}},dialog:{},BrowserWindow:{},app,authorize:e=>e===event});
  assert.equal((await handlers['dictation:status'](event)).model, 'ggml-base.bin');
  await assert.rejects(handlers['dictation:status']({sender}),/Forbidden/);
  const transcribe = (...args) => handlers['dictation:transcribe'](event,...args);
  assert.deepEqual(await transcribe('whisper', 'nl', Int16Array.of(1)), {error:'invalidLocale'});
  assert.deepEqual(await transcribe('whisper', 'tr', Int16Array.of(1)), {text:'Sözler burada.'});
  const args = JSON.parse(await fs.readFile(trace));
  assert.equal(args[args.indexOf('-l')+1], 'tr');
  assert.equal(args[args.indexOf('-m')+1], model);
  await assert.rejects(fs.stat(path.dirname(args[args.indexOf('-f')+1])), {code:'ENOENT'});
});
