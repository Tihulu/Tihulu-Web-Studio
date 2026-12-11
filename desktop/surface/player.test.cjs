// SPDX-License-Identifier: AGPL-3.0-or-later
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {SurfacePlayer} = require('./player.js');
function setup(prefs={}) {
  const log=[];
  const player=new SurfacePlayer(cmd=>log.push(cmd));
  player.configure({input:'tihulu-haptic-in',route:'both',haptic:true,...prefs});
  const touch=(...coordinates)=>player.event({type:'contacts',source:'trackpad',
    contacts:coordinates.map(([x,y=.5],id)=>({x,y,id}))});
  const incoming=(...bytes)=>player.event({type:'midiIn',port:'tihulu-haptic-in',bytes});
  const midi=()=>log.filter(c=>c.type==='midi').map(c=>c.bytes);
  const tone=()=>log.filter(c=>c.type==='hapticTone');
  return {player,touch,log,midi,tone,incoming};
}
test('two fingers sharing a key release their own motor voices and the final MIDI owner',()=>{
  const {touch,tone,midi}=setup();
  touch([0],[.01]); touch([.01]); touch();
  assert.deepEqual(midi(),[[144,60,93],[128,60,0]]);
  assert.deepEqual(tone().map(t=>t.notes),[[60],[60],[],[]]);
});
test('fretless slides use separate free channels and re-centre after releasing',()=>{
  const {touch,midi,tone}=setup({trackpad:'fretless',channel:9});
  touch([0],[.5]); touch([.025],[.5]); touch();
  assert.deepEqual(midi().filter(([s])=>s>=144 && s<160),[[154,60,93],[155,66,93]]);
  assert.ok(tone().some(t=>t.notes[0]===60.3));
  for(const ch of [10,11]) {
    assert.deepEqual(midi().filter(([status])=>status===224+ch).at(-1),[224+ch,0,64]);
    assert.ok(midi().some(([s])=>s===128+ch));
  }
});
test('bottom left kick goes to GM channel 10 and changes use note-off before note-on',()=>{
  const {touch,midi,tone}=setup({trackpad:'drums'});
  touch([0,1]);touch([.3,1]);touch();
  assert.deepEqual(midi(),[[153,36,96],[137,36,0],[153,38,96],[137,38,0]]);
  assert.ok(tone().every(t=>t.kind==='drum'));
});
test('MIDI In bends and sustains haptics, including velocity-zero release, without thru',()=>{
  const {midi,tone,incoming,player}=setup();
  player.event({type:'midiIn',port:'234',bytes:[144,50,80]});
  assert.equal(tone().length,0);
  incoming(146,64,127); incoming(226,0,96); incoming(178,64,127); incoming(146,64,0);
  assert.deepEqual(tone().at(-1).notes,[65]);
  incoming(178,64,0);
  assert.deepEqual(tone().at(-1).notes,[]);
  assert.deepEqual(midi(),[]);
});
test('Magic Mouse pitch springs, lid maps calibrated expression and releases when missing',()=>{
  const {player,midi}=setup({mouse:'pitch',lid:'expression',invert:true});
  player.event({type:'contacts',source:'mouse',contacts:[{id:7,x:1,y:0}]});
  player.release('mouse');
  player.event({type:'lid',degrees:110});
  player.event({type:'devices',lid:false});
  assert.deepEqual(midi(),[[224,127,127],[224,0,64],[176,11,25],[176,11,127]]);
});
test('focus loss releases local controls and notes without breaking background MIDI In',()=>{
  const {player,incoming,tone,midi}=setup();
  incoming(144,72,80); player.bar(0,true); player.control('sustain',1); player.bar(0,false);
  assert.equal(player.voices.size,2);
  player.releaseSurfaces();
  assert.equal(player.voices.size,1);
  assert.deepEqual(midi().at(-1),[176,64,0]);
  incoming(128,72,0);
  assert.deepEqual(tone().at(-1).notes,[]);
  assert.equal(player.voices.size,0);
});
test('changing destinations releases held notes on the original port before moving',()=>{
  const {player,log}=setup();
  player.bar(1,true);
  player.configure({output:'-200'});
  player.bar(2,true); player.event({type:'inputReset'});
  assert.deepEqual(log.filter(c=>c.type==='midi').map(c=>[c.port,c.bytes[0]]),[
    ['tihulu-virtual-source',144],['tihulu-virtual-source',128],['-200',144],['-200',128]
  ]);
  assert.equal(log.at(-1).type,'panic');
});
test('disabling haptics withdraws active tones and audio-only mode sends no channel data',()=>{
  const {player,touch,midi,tone}=setup({route:'audio'});
  touch([1]);
  player.configure({haptic:false});
  assert.deepEqual(tone().map(t=>t.notes),[[72],[]]);
  player.panic();
  assert.deepEqual(midi(),[]);
});
