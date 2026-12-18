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

const finger=(id,x=.5,y=.5,size)=>({id,x,y,size});
const noteOns=messages=>messages.filter(([s])=>(s&0xf0)===144);
const noteOffs=messages=>messages.filter(([s])=>(s&0xf0)===128);
const bendAt=(messages,channel)=>messages.filter(([s])=>s===224+channel).map(([,lsb,msb])=>lsb+(msb<<7));
const ccAt=(messages,channel,number)=>messages.filter(([s,n])=>s===176+channel && n===number).map(m=>m[2]);
test('both Helpers keep a lead finger by device and hand shared axes back after lift or loss',()=>{
  const helper={role:'helper',xTarget:'pitch',yTarget:'expression'};
  const {player,midi,incoming}=setup({profiles:{trackpad:helper,mouse:helper}});
  const pad=finger(7,.25,.25),second=finger(3,1,.75),mouse=finger(7,.75,.5);
  incoming(144,60,90);
  const held=player.voices.get('midi:0:60');
  player.contacts('trackpad',[pad,second]);
  player.contacts('trackpad',[second,pad]);
  assert.equal(player.pitch(held),59);
  assert.equal(player.level(held),.75);
  player.contacts('mouse',[mouse]);
  player.contacts('trackpad',[second,{...pad,x:.251,y:.252}]);
  assert.equal(player.pitch(held),61);
  assert.equal(player.level(held),.5);
  player.contacts('trackpad',[second,{...pad,x:.125}]);
  assert.equal(player.pitch(held),58.5);
  assert.equal(player.level(held),.5,'an X move must not reclaim a resting Y');
  player.contacts('trackpad',[second]);
  assert.equal(player.pitch(held),62);
  assert.equal(player.level(held),.25);
  player.event({type:'devices',trackpad:false,mouse:true});
  assert.equal(player.pitch(held),61);
  assert.equal(player.level(held),.5);
  player.contacts('mouse',[]);
  assert.deepEqual(bendAt(midi(),0),[4096,12288,2048,16383,12288,8192]);
  assert.deepEqual(ccAt(midi(),0,11),[95,64,32,64,127]);
  assert.equal(player.owners.size,0);
  assert.equal(noteOns(midi()).length,0);
  player.panic();
});

test('instrument, Helper, Touch Bar, lid and incoming notes share sustain until the last owner lifts',()=>{
  for(const [instrument,helper] of [['trackpad','mouse'],['mouse','trackpad']]) {
    const profiles={
      [instrument]:{role:'glide',pitches:[60.25,66.5]},
      [helper]:{role:'helper',xTarget:'pitch',yTarget:'expression',areaTarget:'sustain'}
    };
    const {player,incoming,midi,tone}=setup({profiles,lid:'sustain',outputBendRange:12});
    const {StripControls}=require('./controllers.js');
    const strip=new StripControls({onValue:(...args)=>player.control(...args)});
    player.contacts(instrument,[finger(4,0)]);
    player.bar(1,true);
    incoming(145,64,88);
    player.contacts(helper,[finger(4,.75,.25,.8)]);
    const voice=player.voices.get(instrument+':4');
    checkWirePitch(midi(),voice,61.25,12);
    assert.equal(player.pitch(player.voices.get('bar:1')),63);
    assert.equal(player.level(player.voices.get('midi:1:64')),.75);
    strip.touch(3,'pedal');strip.end('pedal');
    player.event({type:'lid',degrees:112});
    player.contacts(instrument,[]);
    player.bar(1,false);
    incoming(129,64,0);
    player.release(helper);
    strip.clear();
    assert.equal(player.voices.size,3);
    assert.deepEqual(ccAt(midi(),0,64),[127]);
    player.event({type:'devices',lid:false});
    assert.equal(player.voices.size,0);
    assert.equal(player.members.size,0);
    assert.equal(player.owners.size,0);
    assert.deepEqual(ccAt(midi(),0,64),[127,0]);
    assert.deepEqual(ccAt(midi(),voice.ch,64),[127,0]);
    assert.equal(noteOns(midi()).length,2);
    assert.equal(noteOffs(midi()).length,2);
    assert.equal(tone().filter(t=>t.notes.length===0).length,3);
  }
});

test('manual pedal survives missing sensor reports and hands off without chatter around the midpoint',()=>{
  for(const invert of [true,false]){
    const {player,midi}=setup({lid:'sustain',low:80,high:110,invert});
    const sample=offset=>player.event({type:'lid',degrees:95+(invert?-offset:offset)});
    player.pedal(1);
    player.bar(0,true);player.bar(0,false);
    player.event({type:'devices',lid:false,mouse:true});
    player.event({type:'devices',lid:false,trackpad:true});
    for (const offset of [2,0,-1,0,1,-1])sample(offset);
    assert.equal(player.voices.size,1);
    assert.deepEqual(ccAt(midi(),0,64),[127]);
    sample(-2);sample(-1);
    assert.equal(player.voices.size,0);
    sample(0);
    player.event({type:'devices',lid:false});
    assert.deepEqual(ccAt(midi(),0,64),[127,0,127,0]);
    player.pedal(1);
    player.configure({lid:'expression'});
    assert.equal(player.controls.sustain,0);
    player.pedal(.25);
    player.panic();
    assert.equal(player.owners.size,0);
    assert.deepEqual(ccAt(midi(),0,11),[32,127]);
  }
});

test('per-source haptics change held motor voices independently without MIDI retriggers',()=>{
  const hapticSources={trackpad:true,mouse:true,bar:true,midi:false};
  const {player,incoming,midi,tone}=setup({hapticSources,mouse:'keys'});
  player.contacts('trackpad',[finger(1,0)]);
  player.contacts('mouse',[finger(1,1)]);
  player.bar(1,true);
  incoming(145,67,80);
  assert.deepEqual(tone().map(t=>t.owner),['trackpad:1','mouse:1','bar:1']);
  hapticSources.mouse=false;
  hapticSources.midi=true;
  player.configure({hapticSources});
  assert.deepEqual(tone().slice(3).map(t=>[t.owner,t.notes]),[['mouse:1',[]],['midi:1:67',[67]]]);
  player.control('pitch',.75);
  assert.deepEqual(tone().slice(5).map(t=>t.owner),['trackpad:1','bar:1','midi:1:67']);
  player.configure({hapticSources:{bar:false,trackpad:false}});
  assert.equal(player.voices.size,4);
  assert.equal(noteOns(midi()).length,3);
  assert.equal(noteOffs(midi()).length,0);
  player.configure({haptic:false});
  player.configure({haptic:true});
  assert.deepEqual(tone().slice(-2).map(t=>[t.owner,t.notes]),[['midi:1:67',[]],['midi:1:67',[68]]]);
  player.panic();
  assert.deepEqual(tone().at(-1).notes,[]);
  assert.equal(noteOffs(midi()).length,3);
});

test('source mutes also gate drum attacks and pulse-only devices',()=>{
  for(const musicalHaptics of [true,false]){
    const {player,log,midi}=setup({trackpad:'drums',mouse:'drums',musicalHaptics,hapticSources:{mouse:false}});
    for(const id of ['mouse','trackpad'])player.contacts(id,[finger(1,id==='mouse'?0:1)]);
    assert.equal(log.filter(e=>e.type===(musicalHaptics?'hapticTone':'haptic')).length,1);
    assert.equal(noteOns(midi()).length,2);
    player.panic();
  }
});

test('microtonal frets retain exact pitches across concurrent surfaces, remaps, and the Touch Bar',()=>{
  const steps=[0,12*5/53,12*13/53,12*17/53,12*22/53];
  const trackpad={role:'keys',root:57,steps,low:57,high:69};
  const mouse={role:'keys',pitches:[51,55.1,58.375]};
  const {player,midi,tone}=setup({root:57,steps,profiles:{trackpad,mouse}});
  const pitches=steps.map(d=>57+d).concat(69);
  assert.deepEqual(player.layout('trackpad'),pitches);
  player.contacts('trackpad',[finger(1,.35)]);
  player.contacts('mouse',[finger(1,.92)]);
  player.bar(6,true);
  assert.deepEqual(tone().map(t=>t.notes),[[pitches[2]],[58.375],[pitches[1]+12]]);
  const trackVoice=player.voices.get('trackpad:1');
  const channels=new Set();
  for(const v of player.voices.values()) {
    channels.add(v.ch);
    assert.ok(Math.abs(v.pitch-v.note-(bendAt(midi(),v.ch)[0]-8192)/4096)<=.5/4096);
  }
  assert.equal(channels.size,3);
  mouse.role='off';player.configure({profiles:{trackpad,mouse}});
  assert.equal(player.voices.size,2);
  assert.equal(player.voices.get('trackpad:1'),trackVoice);
  assert.equal(noteOffs(midi()).length,1);
  player.panic();
  for(const ch of channels)assert.equal(bendAt(midi(),ch).at(-1),8192);
});
test('glide hits each exact fret centre, holds endpoints and preserves voice across a wide MIDI re-anchor',()=>{
  const pitches=[48.1,50,51.11,58.375,66];
  const {player,touch,midi,tone}=setup({profiles:{trackpad:{role:'glide',pitches}}});
  assert.deepEqual(player.layout('trackpad'),pitches);
  touch([0]);
  const first=player.voices.get('trackpad:0');
  for(const [i,note] of pitches.entries()) {
    touch([(i+.5)/pitches.length]);
    assert.equal(player.voices.get('trackpad:0'),first);
    assert.equal(first.pitch,note);
    assert.ok(Math.abs(first.pitch-first.note)<=2);
    if(i+1<pitches.length) {
      touch([(i+1)/pitches.length]);
      assert.equal(first.pitch,(note+pitches[i+1])/2);
    }
  }
  touch([1]);
  assert.equal(first.pitch,pitches.at(-1));
  assert.ok(!tone().some(t=>t.notes.length===0));
  touch();
  assert.equal(tone().filter(t=>!t.notes.length).length,1);
  assert.deepEqual(noteOns(midi()).map(m=>m[1]),noteOffs(midi()).map(m=>m[1]));
  assert.equal(bendAt(midi(),first.ch).at(-1),8192);
});
test('continuous fretless range uses X, held size changes per-finger expression, missing size uses fixed attack',()=>{
  const p={role:'fretless',low:45,high:75,velocity:'area',areaTarget:'expression',fixedVelocity:88,areaMin:.1,areaMax:.9};
  const {player,midi,tone}=setup({profiles:{trackpad:p}});
  player.contacts('trackpad',[finger(1,.25,.8,.3),finger(2,.4,.4)]);
  const one=player.voices.get('trackpad:1'),two=player.voices.get('trackpad:2');
  assert.equal(one.pitch,52.5);
  assert.equal(one.velocity,32);assert.equal(two.velocity,88);
  assert.deepEqual(ccAt(midi(),one.ch,11),[32]);
  assert.deepEqual(ccAt(midi(),two.ch,11),[]);
  player.contacts('trackpad',[finger(2,.4,.4),finger(1,.25,.8,.7)]);
  assert.equal(noteOns(midi()).length,2);
  assert.equal(one.velocity,32);
  assert.ok(Math.abs(tone().at(-1).gain-.75)<1e-10);
  assert.deepEqual(ccAt(midi(),one.ch,11),[32,95]);
  player.contacts('trackpad',[finger(1,.25,.8,.5)]);
  assert.equal(player.voices.get('trackpad:1'),one);
  player.release('trackpad');
  assert.deepEqual(ccAt(midi(),one.ch,11),[32,95,64,127]);
  assert.equal(player.members.size,0);
});
test('Y vibrato is measured from each own onset, ignores jitter and returns to exact cents without a new attack',()=>{
  const profile={role:'keys',pitches:[60.17,64.22],vibrato:true,depth:45,rate:5};
  const {player,midi,tone}=setup({profiles:{trackpad:profile}});
  const one=finger(7,.15,.72),two=finger(6,.78,.49);
  player.contacts('trackpad',[one,two]);
  const a=player.voices.get('trackpad:7'),b=player.voices.get('trackpad:6');
  player.contacts('trackpad',[{...two,y:.48},{...one,y:.24}]);
  assert.equal(a.depth,45);assert.equal(b.depth,0);
  player.tick(a.began+50);
  assert.ok(Math.abs(tone().at(-1).notes[0]-60.62)<1e-10);
  assert.equal(bendAt(midi(),b.ch).length,1);
  assert.equal(bendAt(midi(),a.ch).at(-1),8192+Math.round(.62*4096));
  player.contacts('trackpad',[two,one]);
  assert.equal(bendAt(midi(),a.ch).at(-1),8192+Math.round(.17*4096));
  assert.equal(noteOns(midi()).length,2);
  assert.equal(player.interval,null);
  player.panic();
  assert.equal(player.fingers.size,0);
});
test('area pedal uses hysteresis and releases only its own sustain contribution',()=>{
  const mouse={role:'helper',xTarget:'off',yTarget:'off',areaTarget:'sustain',threshold:.55};
  const {player,midi,incoming}=setup({profiles:{mouse}});
  const pressure=size=>player.contacts('mouse',[finger(9,.2,.8,size)]);
  incoming(145,57,80);
  pressure(.6);pressure(.53);pressure(.56);
  incoming(129,57,0);
  assert.equal(player.voices.size,1);
  assert.deepEqual(ccAt(midi(),0,64),[127]);
  player.control('sustain',1);
  pressure(.1);
  assert.equal(player.voices.size,1);
  player.control('sustain',0);
  assert.equal(player.voices.size,0);
  pressure(.8);pressure(undefined);
  assert.deepEqual(ccAt(midi(),0,64),[127,0,127,0]);
  player.panic();
});
test('a two-axis helper shapes incoming MIDI while preserving each channel wheel and expression without feedback',()=>{
  const mouse={role:'helper',xTarget:'pitch',yTarget:'expression',areaTarget:'sustain'};
  const {player,midi,incoming}=setup({profiles:{mouse}});
  incoming(226,0,96);incoming(178,11,64);incoming(146,64,100);
  incoming(147,60,100);incoming(178,1,80);
  const a=player.voices.get('midi:2:64'),b=player.voices.get('midi:3:60');
  assert.equal(midi().length,0);
  player.contacts('mouse',[finger(0,.75,.25,.6)]);
  player.tick(a.began+250/5.6);
  assert.ok(Math.abs(player.pitch(a)-(66+.65*80/127))<1e-8);
  assert.equal(player.pitch(b),61);
  assert.equal(player.level(a),.75*64/127);
  assert.equal(player.level(b),.75);
  incoming(178,64,127);
  incoming(130,64,0);incoming(131,60,0);
  player.release('mouse');
  assert.equal(player.voices.size,1);
  assert.equal(player.level(a),64/127);
  assert.equal(bendAt(midi(),0).at(-1),8192);
  assert.equal(ccAt(midi(),0,11).at(-1),127);
  assert.deepEqual(ccAt(midi(),0,64),[127,0]);
  incoming(178,64,0);
  assert.equal(player.voices.size,0);
  assert.equal(player.interval,null);
  assert.ok(midi().every(([status])=>status===176 || status===224));
});
test('fourteen simultaneous independent contacts cannot steal an active MIDI channel or leave notes behind',()=>{
  const {player,midi}=setup({profiles:{trackpad:{role:'glide'},mouse:{role:'fretless'}}});
  for(const source of ['trackpad','mouse'])player.contacts(source,Array.from({length:8},(_,i)=>finger(i,i/8)));
  assert.equal(player.members.size,14);
  assert.ok(!player.members.has(0) && !player.members.has(9));
  player.control('sustain',1);
  player.control('expression',.66);
  player.event({type:'devices',mouse:false});
  assert.equal(player.members.size,8);
  player.panic();
  assert.equal(player.members.size,0);
  assert.equal(noteOns(midi()).length,noteOffs(midi()).length);
  for(const [s] of noteOns(midi())) {
    const ch=s&15;
    assert.equal(bendAt(midi(),ch).at(-1),8192);
    assert.equal(ccAt(midi(),ch,11).at(-1),127);
    assert.equal(ccAt(midi(),ch,64).at(-1),0);
  }
});
test('editable 3×3, 4×4, and 5×5 kits use row-major cells and retrigger adjacent duplicate pads',()=>{
  for(const n of [3,4,5]) {
    const drumNotes=Array.from({length:n*n},(_,i)=>35+i);
    drumNotes[1]=drumNotes[0];
    const mouse={role:'drums',drumNotes,velocity:'area',fixedVelocity:77};
    const {player,midi}=setup({profiles:{mouse}});
    player.contacts('mouse',[finger(1,0,0,.5)]);
    player.contacts('mouse',[finger(1,.5/n,0,.6)]);
    player.contacts('mouse',[finger(1,1.5/n,0,.9)]);
    player.contacts('mouse',[finger(1,1,1)]);
    player.release('mouse');
    assert.deepEqual(noteOns(midi()),[[153,35,64],[153,35,114],[153,drumNotes.at(-1),77]]);
    assert.equal(noteOffs(midi()).length,3);
  }
  const {player,midi}=setup({profiles:{trackpad:{role:'drums',drumNotes:[200],velocity:'y'}}});
  player.contacts('trackpad',[finger(1,0,1)]);
  assert.deepEqual(noteOns(midi()),[[153,36,65]]);
  player.panic();
});
test('negative tonic edits and pitches above one octave keep their Touch Bar positions',()=>{
  const {player,tone}=setup({steps:[-.15,5,13.38]});
  for (let i=0;i<3;i++)player.bar(i,true);
  assert.deepEqual(tone().map(t=>t.notes[0]),[59.85,65,73.38]);
  player.panic();
});
test('GM kit pressure uses shared CC11, restores the other surface on lift and resets on stop',()=>{
  const kit={role:'drums',areaTarget:'expression'};
  const {player,midi,tone}=setup({profiles:{trackpad:kit,mouse:kit}});
  player.contacts('trackpad',[finger(1,.1,.1,.25)]);
  assert.equal(tone().at(-1).gain,.25);
  player.contacts('trackpad',[finger(1,.1,.1,.5)]);
  player.contacts('mouse',[finger(1,.7,.7,.75)]);
  player.release('mouse');
  player.panic();
  assert.deepEqual(ccAt(midi(),9,11),[32,64,95,64,127]);
  assert.deepEqual(ccAt(midi(),0,11),[]);
  assert.equal(noteOns(midi()).length,2);
});

function checkWirePitch(messages,v,expected,range) {
  const wheel=bendAt(messages,v.ch).at(-1);
  const observed=v.note+(wheel-8192)*range/8192;
  assert.ok(Math.abs(expected-observed)<=range/8192+1e-9,
    'Expected '+expected+', decoded '+observed+' on channel '+(v.ch+1));
}

test('±12 preserves one attack across a tuned octave in either direction, including the fractional tonic',()=>{
  const pitches=[60.17,62.49,65.29,69.25,72.17];
  for(const role of ['glide','fretless'])for(const reverse of [true,false]) {
    const {player,touch,midi,tone}=setup({outputBendRange:12,profiles:{trackpad:{role,pitches,low:60.17,high:72.17}}});
    for(let i=0;i<=100;i++) {
      const x=reverse?1-i/100:i/100;
      touch([x]);
      const v=player.voices.get('trackpad:0');
      checkWirePitch(midi(),v,v.pitch,12);
      assert.equal(tone().at(-1).notes[0],v.pitch);
    }
    assert.equal(noteOns(midi()).length,1);
    assert.equal(noteOffs(midi()).length,0);
    touch();
    assert.equal(noteOffs(midi()).length,1);
    assert.equal(bendAt(midi(),1).at(-1),8192);
    assert.equal(player.members.size,0);
  }
});

test('±12 combines cents, helper and Y vibrato in semitones while keeping MIDI In at ±2',()=>{
  const trackpad={role:'glide',pitches:[57.17,63.22],vibrato:true,rate:5,depth:45};
  const mouse={role:'fretless',low:40,high:59};
  const {player,midi,incoming}=setup({outputBendRange:12,profiles:{trackpad,mouse}});
  player.contacts('trackpad',[finger(8,0,.8)]);
  player.contacts('mouse',[finger(6,.5)]);
  player.control('pitch',1);
  player.contacts('trackpad',[finger(8,1,.1)]);
  const a=player.voices.get('trackpad:8'),b=player.voices.get('mouse:6');
  player.tick(a.began+50);
  checkWirePitch(midi(),a,63.22+2+.45,12);
  checkWirePitch(midi(),b,49.5+2,12);
  assert.equal(bendAt(midi(),0).at(-1),8192+Math.round(2*8192/12));
  player.control('pitch',.5);
  player.contacts('trackpad',[finger(8,1,.8)]);
  checkWirePitch(midi(),a,63.22,12);
  checkWirePitch(midi(),b,49.5,12);
  assert.equal(noteOns(midi()).length,2);
  incoming(226,0,96);incoming(146,64,100);
  assert.equal(player.pitch(player.voices.get('midi:2:64')),65);
  player.panic();
  for(const ch of [0,a.ch,b.ch])assert.equal(bendAt(midi(),ch).at(-1),8192);
});

test('wide range still reanchors beyond the bend limit and releases sustained members on a sensitivity change',()=>{
  const {player,midi,touch}=setup({trackpad:'fretless',outputBendRange:12,profiles:{trackpad:{low:48,high:80}}});
  touch([0]);player.control('sustain',1);touch([.375]);
  assert.equal(noteOns(midi()).length,1);
  touch([.4]);
  const v=player.voices.get('trackpad:0');
  checkWirePitch(midi(),v,60.8,12);
  assert.equal(noteOns(midi()).length,2);
  touch();
  assert.equal(player.members.size,1);
  player.configure({outputBendRange:2});
  assert.equal(player.members.size,0);
  assert.equal(ccAt(midi(),v.ch,64).at(-1),0);
  assert.equal(bendAt(midi(),v.ch).at(-1),8192);
  touch([.4]);
  checkWirePitch(midi(),player.voices.get('trackpad:0'),60.8,2);
  player.panic();
  assert.deepEqual(noteOns(midi()).map(m=>m[1]),noteOffs(midi()).map(m=>m[1]));
});

test('invalid sensitivity preserves legacy routing and changing it in audio mode keeps sounding notes',()=>{
  const {player,touch,midi}=setup({outputBendRange:Infinity,route:'audio',trackpad:'fretless'});
  assert.equal(player.settings.outputBendRange,2);
  touch([.4]);
  const voice=player.voices.get('trackpad:0');
  player.configure({outputBendRange:12});
  assert.equal(player.voices.get('trackpad:0'),voice);
  player.panic();
  assert.deepEqual(midi(),[]);
});

test('Mac bank keeps one attack per slide, retires every layer and limits tails',async t=>{
  const entry=require('node:path').join(__dirname,'../instruments/camera/hand-voices.mjs');
  if(!require('node:fs').existsSync(entry)&&!process.env.CI)return t.skip('Run npm run prepare:studios first');
  const bank=await import(require('node:url').pathToFileURL(entry).href);
  const calls=[],sources=[];
  // Record automation and source ownership with the production voice factory.
  // The Mac smoke test also meters a real AudioContext in the renderer.
  const param=()=>({
    value:0,cancelScheduledValues(){},cancelAndHoldAtTime(){},
    setValueAtTime(value){this.value=value;},
    setTargetAtTime(value){this.value=value;calls.push(this);}
  });
  const node=()=>({gain:param(),frequency:param(),detune:param(),Q:param(),
    connect(to){return to;},disconnect(){this.detached=true;}});
  function source(){
    const part={...node(),setPeriodicWave(){},start(){this.started=true;},stop(at){this.stopAt=at;}};
    sources.push(part);return part;
  }
  const ctx={state:'running',currentTime:1,sampleRate:48000,destination:node(),
    createGain:node,createDynamicsCompressor:node,createBiquadFilter:node,
    createOscillator:source,createBufferSource:source,createPeriodicWave:()=>({}),
    createBuffer:(_,length,rate)=>({duration:length/rate,getChannelData:()=>new Float32Array(length)})};
  const previous=globalThis.AudioContext;
  globalThis.AudioContext=class {constructor(){return ctx;}};
  t.after(()=>{if(previous===undefined)delete globalThis.AudioContext;else globalThis.AudioContext=previous;});
  const player=new SurfacePlayer(()=>{},bank);
  await player.unlock();
  for(const tone of bank.handTones.filter(tone=>tone.kind!=='wave')){
    player.configure({voice:tone.id});
    player.note('f','trackpad',60.125,103,false,true);
    const v=player.voices.get('f'),instrument=v.instrument,count=sources.length;
    assert.equal(instrument.id,tone.id);
    calls.length=0;
    player.note('f','trackpad',61.375,103,false,true);
    assert.equal(player.voices.get('f').instrument,instrument);
    assert.equal(sources.length,count);
    assert.ok(!calls.includes(instrument.amp.gain),'slide restarted the attack');
    for(const {osc,ratio} of instrument.oscillators)
      assert.ok(Math.abs(osc.frequency.value-440*2**((61.375-69)/12)*ratio)<1e-8);
    player.off('f');
    assert.equal(instrument.osc.stopAt,1+Math.max(.025,tone.adsr[3]));
    instrument.osc.onended();
    assert.equal(player.tails.size,0);
  }
  // Simulate a sample ending while the key remains pressed. Its MIDI
  // owner survives until lift and no spent source may enter the tail set.
  const unwrapped=player.createVoice;
  player.createVoice=(id)=>{
    const osc=ctx.createBufferSource();
    return {id,osc,recorded:true,model:{adsr:[.001,.07,1,.2]},amp:ctx.createGain(),
      oscillators:[{osc,ratio:1/440}],strike(){},begin(at){osc.start(at);},
      stop(){assert.fail('Spent source scheduled a second release');},
      detach(){osc.disconnect();}};
  };
  player.configure({voice:'grand-piano'});
  player.note('ring','trackpad',60.125,100,false,true);
  const held=player.voices.get('ring'),ended=held.osc;
  ended.stopAt=1;ended.onended();
  assert.ok(ended.detached && !held.osc);
  player.note('ring','trackpad',61.125,100,false,true);
  assert.equal(player.voices.get('ring'),held);
  player.off('ring');
  assert.equal(player.tails.size,0);
  player.createVoice=unwrapped;
  player.configure({voice:'selpe-baglama'});
  player.bar(0,true);
  player.control('sustain',1);
  player.bar(0,false);
  player.configure({voice:'handpan'});
  assert.equal(player.voices.get('bar:0').instrument.id,'selpe-baglama');
  player.control('sustain',0);
  assert.equal(player.tails.size,1);
  player.configure({route:'midi'});
  assert.equal(player.tails.size,0,'MIDI-only routing must silence ringing tails');
  player.configure({route:'audio'});
  for(let n=0;n<40;n++){player.bar(1,true);player.bar(1,false);}
  assert.equal(player.tails.size,32);
  player.note('m','mouse',62.75,96);
  player.panic();
  assert.equal(player.tails.size+player.voices.size,0);
  assert.ok(sources.every(part=>part.started && Number.isFinite(part.stopAt) && part.detached));
});
