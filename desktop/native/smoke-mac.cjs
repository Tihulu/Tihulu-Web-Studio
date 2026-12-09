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
  let ready = false;
  await new Promise((resolve,reject) => {
    const timeout = setTimeout(()=>{ child.kill(); reject(new Error('Native Gamepad Studio did not load the packaged rumble panel, controller adapter and MIDI bridge.')); },30000);
    lines.on('line', line=>{
      if (line === 'gamepad-ready') { ready = true; child.stdin.end(); }
    });
    child.on('error',error=>{ clearTimeout(timeout); reject(error); });
    child.on('close',code=>{
      clearTimeout(timeout);
      if (ready && code === 0) resolve();
      else reject(new Error('Native Gamepad Studio closed unexpectedly (' + code + ')'));
    });
  });
}
(async () => {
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
  console.log('The hardware window and original native Gamepad window opened from the application bundle and closed cleanly.');
})().catch(error=>{console.error(error);process.exitCode=1;});
