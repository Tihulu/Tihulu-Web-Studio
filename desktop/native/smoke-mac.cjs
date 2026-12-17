'use strict';

const {createMacHost} = require('../src/mac.cjs');
const assert = require('node:assert/strict');
const path = require('node:path');
const {spawn} = require('node:child_process');
const {createInterface} = require('node:readline');
const resources = process.argv[2] && path.resolve(process.argv[2]);
const desktop = path.join(__dirname,'..');
const app = {isPackaged:!!resources, getAppPath:()=>desktop};

async function verifyGamepad(parent) {
  const executable = path.join(parent,'Tihulu Mac Studio.app','Contents','MacOS','TihuluMacStudio');
  const child = spawn(executable,['--verify-gamepad-window'],{stdio:['pipe','pipe','inherit']});
  const lines = createInterface({input:child.stdout});
  let launcherReady = false, gamepadReady = false, handReady = false, error, deadline, killTimer;
  let stage = 'starting the native hardware launcher';
  await new Promise((resolve,reject) => {
    const fail = reason => {
      if (error) return;
      error = new Error(reason + ' (last stage: ' + stage + ')');
      child.kill();
      killTimer = setTimeout(()=>child.kill('SIGKILL'),1500);
      killTimer.unref();
    };
    const armTimeout = ms => {
      clearTimeout(deadline);
      deadline = setTimeout(()=>fail('Timed out waiting for the packaged native studio'),ms);
    };
    armTimeout(30000);
    lines.on('line', line=>{
      if (line === 'studio-ready') {
        launcherReady = true; stage = 'hardware launcher ready; opening Gamepad Studio';
        console.log(stage);
      } else if (line.startsWith('gamepad-stage')) {
        stage = line;
        console.log(line);
      } else if (line.startsWith('gamepad-error') || line.startsWith('hand-error')) {
        fail(line);
      } else if (line === 'gamepad-ready' && !gamepadReady) {
        if (!launcherReady) { fail('Gamepad readiness arrived before the hardware launcher'); return; }
        gamepadReady = true;
        stage = 'native Gamepad checks passed; opening Hand Studio';
        console.log(stage);
        armTimeout(30000);
      } else if (line === 'hand-ready' && gamepadReady && !handReady) {
        handReady = true;
        stage = 'Zombie set both native Hand Studio clocks to 83 BPM; closing via stdin EOF';
        console.log(stage);
        armTimeout(8000);
        child.stdin.end();
      }
    });
    child.stdin.on('error', e=>fail('Cannot communicate with the native child: ' + e.message));
    child.once('error',e=>{error=e;});
    child.once('close',(code,signal)=>{
      clearTimeout(deadline); clearTimeout(killTimer); lines.close();
      if (error) reject(error);
      else if (handReady && code === 0) resolve();
      else reject(new Error('Native Gamepad child exited (' + (signal || code) + '), last stage: ' + stage));
    });
  });
}
(async () => {
  if(resources){
    const {execFileSync}=require('node:child_process');
    const assert=require('node:assert/strict');
    const driver=require(path.join(resources,'native','WindowSurface.node'));
    assert.equal(typeof driver.bind,'function');
    const speech=JSON.parse(execFileSync(path.join(resources,'dictation','tihulu-tactile'),['--self-test'],{timeout:15000}));
    assert.equal(speech.frames[0][3],69);
    console.log('Extracted AppKit bridge and Swift speech frames passed.');
  }
  const {createSurfaceHost}=require('../src/surface-host.cjs');
  const events=[];
  const surface=createSurfaceHost({app,resources,emit:e=>events.push(e)});
  assert.ok(surface.available(), 'Missing packaged headless driver');
  try {
    await surface.open();
    assert.ok(surface.send({type:'status'}));
    for(let i=0;i<100&&!events.some(e=>e.type==='ports');i++)await new Promise(r=>setTimeout(r,50));
    assert.ok(events.some(e=>e.type==='ready'&&e.mixer));
    assert.ok(events.some(e=>e.type==='ports'&&e.inputs.some(p=>p.id==='tihulu-haptic-in')&&e.outputs.some(p=>p.id==='tihulu-virtual-source')));
    assert.ok(!events.some(e=>e.type==='capture'&&e.active));
    console.log('Extracted Electron surface, mixer, CoreMIDI input and output passed.');
  } finally {await surface.close();}
  const host = createMacHost({app,resources});
  assert.ok(host.available(), 'Build the Mac Studio module first');
  try {
    await host.open('en','trackpad');
    assert.ok(host.isOpen());
    await host.open('tr','touchbar');
    await host.open('de','lid');
  } finally { await host.close(); }
  assert.ok(!host.isOpen());
  await verifyGamepad(resources ? path.join(resources,'native') : path.join(desktop,'native','build'));
  const {createDawPairing}=require('../src/daw-pairing.cjs');
  const pair=createDawPairing({app,resources});
  try { await pair.open(); console.log('The system Bluetooth MIDI configuration window opened from the Mac bundle.'); }
  finally { pair.close(); }
  console.log('Packaged native Gamepad and Hand Studio windows opened, verified and closed.');
})().catch(error=>{console.error(error);process.exitCode=1;});
