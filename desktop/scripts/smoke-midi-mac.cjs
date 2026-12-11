'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const {execFileSync, spawn} = require('node:child_process');
const {once} = require('node:events');
const {createInterface} = require('node:readline');
const {setTimeout: delay} = require('node:timers/promises');
const desktop = path.join(__dirname, '..');

async function timeout(promise, ms, reason) {
  let timer;
  try {
    return await Promise.race([promise,new Promise((_,reject) => {
      timer = setTimeout(()=>reject(new Error(reason)),ms);
    })]);
  } finally { clearTimeout(timer); }
}

async function runRenderer() {
  const {app, BrowserWindow} = require('electron');
  app.setPath('userData', process.env.TIHULU_MIDI_TEST_PROFILE);
  const ports = JSON.parse(process.env.TIHULU_MIDI_TEST_PORTS);
  // Start the production main process with its original protocol, permission
  // checks, studio origin, preload, and persisted instrument partition.
  require('../src/main.cjs');
  async function loadedWindow(fragment) {
    return timeout((async () => {
      for (;;) {
        const win = BrowserWindow.getAllWindows().find(w=>w.webContents.getURL().includes(fragment));
        if (win && !win.webContents.isLoadingMainFrame()) return win;
        await delay(50);
      }
    })(),20000,'Studio window failed to load: '+fragment);
  }
  try {
    await app.whenReady();
    const home = await loadedWindow('/renderer/index.html');
    await home.webContents.executeJavaScript("window.studio.open('gamepad')",true);
    const gamepad = await loadedWindow('tihulu://studio/gamepad-studio/');
    // Include a quiet and loud attack, release velocity, and note-on zero on
    // drum channel 10. Notes travel from Chromium into and out of CoreMIDI.
    const expected = [[0x99,36,19],[0x89,36,7],[0x99,38,124],[0x99,38,0]];
    const received = await timeout(gamepad.webContents.executeJavaScript(`(async () => {
      const expected = ${JSON.stringify(expected)};
      const names = ${JSON.stringify(ports)};
      const access = await navigator.requestMIDIAccess({sysex:false});
      if (access.sysexEnabled) throw new Error('Expected standard MIDI access');
      const find = (ports,name) => [...ports.values()].find(p=>p.name?.includes(name));
      let input,output;
      const deadline = performance.now() + 10000;
      do {
        input=find(access.inputs,names.input); output=find(access.outputs,names.output);
        if (input && output) break;
        await new Promise(resolve=>setTimeout(resolve,80));
      } while(performance.now()<deadline);
      if (!input || !output) throw new Error('CoreMIDI loopback ports did not appear');
      try {
        await input.open(); await output.open();
        const incoming = new Promise((resolve,reject) => {
          const received = [];
          const timer = setTimeout(()=>reject(new Error('MIDI echo timed out: '+JSON.stringify(received))),5000);
          input.onmidimessage = e => {
            received.push([...e.data]);
            if (received.length===expected.length) { clearTimeout(timer); resolve(received); }
          };
        });
        expected.forEach(bytes=>output.send(bytes));
        return await incoming;
      } finally {
        input.onmidimessage=null;
        await Promise.allSettled([input.close(),output.close()]);
      }
    })()`,true),20000,'Web MIDI round trip did not finish');
    assert.deepEqual(received,expected);
    console.log('Production Gamepad Studio → CoreMIDI destination → CoreMIDI source → Web MIDI input:',JSON.stringify(received));
    app.quit();
  } catch (error) { console.error(error);app.exit(1); }
}

async function runHost() {
  if (process.platform !== 'darwin') throw new Error('This CoreMIDI test requires macOS.');
  const temp=await fs.mkdtemp(path.join(os.tmpdir(),'tihulu-midi-'));
  let loop, electron, childCompleted;
  try {
    const binary = path.join(temp,'midi-loop');
    execFileSync('xcrun',['--sdk','macosx','clang','-fobjc-arc','-fblocks','-Wno-deprecated-declarations',
      '-I'+path.join(desktop,'..','tools','mac-studio-bridge'),'-framework','Foundation','-framework','CoreMIDI',
      path.join(desktop,'tests','fixtures','CoreMidiLoop.m'),'-o',binary],{stdio:'inherit'});
    loop=spawn(binary,[],{stdio:['pipe','pipe','inherit']});
    const reader=createInterface({input:loop.stdout});
    const [json] = await timeout(Promise.race([once(reader,'line'), once(loop,'exit').then(([code])=>{
      throw new Error('CoreMIDI fixture exited before publishing its ports: '+code);
    })]),10000,'CoreMIDI fixture did not publish its ports');
    const ports=JSON.parse(json);
    const profile=path.join(temp,'profile');
    await fs.mkdir(profile);
    electron=spawn(require('electron'),[__filename],{stdio:'inherit',env:{...process.env,
      TIHULU_MIDI_TEST_PORTS:JSON.stringify(ports),TIHULU_MIDI_TEST_PROFILE:profile}});
    childCompleted=once(electron,'exit');
    const [code]=await timeout(childCompleted,45000,'Production Electron process did not finish the loopback test');
    assert.equal(code,0,'Electron CoreMIDI loopback failed');
  } finally {
    if (electron && electron.exitCode===null && !electron.signalCode) electron.kill();
    if (loop && loop.exitCode===null && !loop.signalCode) {
      const done = once(loop,'exit');
      loop.stdin.end();
      try { await timeout(done,3000,'Closing CoreMIDI fixture'); } catch { loop.kill(); }
    }
    await fs.rm(temp,{recursive:true,force:true});
  }
}
(process.versions.electron ? runRenderer() : runHost()).catch(error=>{console.error(error);process.exitCode=1;});
