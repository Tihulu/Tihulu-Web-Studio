// SPDX-License-Identifier: AGPL-3.0-or-later
'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {StripControls}=require('./controllers.js');
const {SurfacePlayer}=require('./player.js');

// Fake time also lets a test manually invoke an already cancelled callback.
function setup(){
  let time=0,changed=0;
  const wire=[],events=[],jobs=new Set();
  const player=new SurfacePlayer(m=>{if(m.type==='midi')wire.push(m.bytes);});
  player.configure({route:'both',input:'tihulu-haptic-in'});
  const ctl=new StripControls({
    onValue:(target,value,owner)=>{
      events.push([target,value,owner]);
      player.control(target,value,owner);
    },
    onChange(){changed++;},
    now:()=>time,
    later(fn,delay){const job={fn,at:time+delay};jobs.add(job);return job;},
    cancel:job=>jobs.delete(job)
  });
  function advance(ms){
    const until=time+ms;
    while(jobs.size){
      const job=[...jobs].sort((a,b)=>a.at-b.at)[0];
      if(job.at>until)break;
      jobs.delete(job);time=job.at;job.fn();
    }
    time=until;
  }
  return {ctl,player,advance,wire,events,jobs,changes:()=>changed};
}

test('all banks default to spring pitch and return exactly to MIDI centre after 90 ms',()=>{
  for(const [mode,index] of [['play',1],['helper',0],['knobs',0]]){
    const {ctl,wire,advance,events,changes,player}=setup();
    ctl.switchMode(mode);
    assert.deepEqual(ctl.slots[index],{target:'pitch',kind:'pitch',value:.5,spring:true});
    ctl.touch(index,'a',1);
    assert.deepEqual(wire.at(-1),[224,127,127]);
    ctl.end('a');
    advance(40);
    assert.ok(ctl.slots[index].value>.5&&ctl.slots[index].value<.8);
    advance(50);
    assert.equal(ctl.slots[index].value,.5);
    assert.deepEqual(wire.at(-1),[224,0,64]);
    assert.ok(wire.every(([,lo,hi],i)=>{
      if(!i)return true;
      const [,l,h]=wire[i-1];
      return lo+128*hi<l+128*h;
    }));
    assert.deepEqual(events.slice(-2).map(e=>e[1]),[.5,null]);
    assert.ok(events.every(e=>e[2]==='strip:'+mode+':'+index));
    assert.equal(player.owners.size,0);
    assert.ok(changes()>3);
  }
});

test('a second touch cancels the return, ignores stale frames and takes over until lift',()=>{
  const {ctl,advance,events,jobs}=setup();
  ctl.touch(1,'first',0);
  ctl.end('first');
  advance(20);
  assert.ok(ctl.slots[1].value>0&&ctl.slots[1].value<.5);
  const stale=[...jobs][0];
  ctl.touch(1,'1',.22);
  stale.fn();advance(200);
  assert.equal(ctl.slots[1].value,.22);
  ctl.touch(1,'2',.92);
  ctl.touch(1,'1',.27);
  assert.equal(ctl.slots[1].value,.92);
  ctl.end('2');
  assert.equal(ctl.slots[1].value,.27);
  assert.equal(jobs.size,0);
  ctl.end('1',true);
  assert.equal(ctl.slots[1].value,.5);
  assert.equal(events.at(-1)[1],null);
});

test('Keep, reset and switching back to Spring respect other physical owners',()=>{
  const {ctl,advance,player,jobs}=setup();
  player.control('pitch',.7,'trackpad');
  ctl.setSpring(1,false);ctl.touch(1,'pen',.15);ctl.end('pen');advance(200);
  assert.equal(player.controls.pitch,.15);
  ctl.reset(1);
  assert.equal(player.controls.pitch,.7);
  ctl.touch(1,'pen',.97);ctl.end('pen');
  ctl.setSpring(1,true);advance(40);
  const held=ctl.slots[1].value;
  ctl.setSpring(1,false);advance(300);
  assert.equal(ctl.slots[1].value,held);
  ctl.setSpring(1,true);advance(100);
  assert.equal(ctl.slots[1].value,.5);
  assert.equal(player.controls.pitch,.7);
  assert.equal(jobs.size,0);
});

test('pedal toggles once per overlapping gesture or sustains until the final release',()=>{
  const {ctl,wire,player}=setup();
  ctl.touch(3,'a');ctl.touch(3,'a');ctl.touch(3,'b');
  ctl.end('a');ctl.end('b');
  assert.equal(player.controls.sustain,1);
  ctl.touch(3,'b');ctl.end('b');
  assert.deepEqual(wire,[[176,64,127],[176,64,0]]);
  ctl.setSpring(3,true);
  ctl.touch(3,'a');ctl.touch(3,'b');ctl.end('a');
  assert.equal(player.controls.sustain,1);
  ctl.end('b');
  assert.equal(player.controls.sustain,0);
  player.control('sustain',1,'lid');
  ctl.touch(3,'c');ctl.end('c',true);
  assert.equal(player.controls.sustain,1);
  player.release('lid');
  assert.equal(player.controls.sustain,0);
});

test('custom knob assignments swap live targets and release both previous owners',()=>{
  const {ctl,events,advance}=setup();
  ctl.switchMode('knobs');
  assert.deepEqual(ctl.slots.slice(1,5).map(k=>k.target),['mod','expression','filter','wah']);
  ctl.setTarget(4,'cc:91');
  ctl.touch(4,'a',.22);ctl.touch(2,'b',.7);
  ctl.setTarget(2,'cc:91');
  assert.equal(ctl.slots[4].target,'expression');
  assert.equal(ctl.slots[4].value,1);
  assert.equal(ctl.slots[2].value,0);
  assert.deepEqual(events.slice(-2),[['expression',null,'strip:knobs:2'],['cc:91',null,'strip:knobs:4']]);
  assert.equal(ctl.end('a'),false);
  assert.equal(ctl.end('b'),false);
  ctl.setTarget(1,'cc:10');ctl.setSpring(1,true);
  ctl.touch(1,'c',1);ctl.end('c');advance(95);
  assert.equal(ctl.slots[1].value,64/127);
  assert.equal(events.at(-2)[1],64/127);
});

test('preset restore validates all banks atomically and never replays live values',()=>{
  const {ctl,events}=setup();
  ctl.setSpring(1,false);
  ctl.switchMode('helper');
  ctl.setTarget(1,'cc:71');ctl.setSpring(3,true);
  ctl.switchMode('knobs');ctl.setTarget(1,'cc:91');
  ctl.touch(1,1,.74);ctl.touch(5,2,1);ctl.end(2);
  const config=JSON.parse(JSON.stringify(ctl.config()));
  assert.deepEqual(config.banks.knobs[1],{target:'cc:91',spring:false});
  assert.equal(config.banks.play[1].spring,false);
  assert.equal(config.banks.helper[1].target,'cc:71');
  assert.equal(config.banks.helper[3].spring,true);
  for(const target of ['cc:120','cc:0','pitch','sustain','filter',null,'__proto__']){
    const bad=structuredClone(config);
    bad.banks.knobs[1].target=target;
    assert.equal(ctl.load(bad),false);
    assert.equal(ctl.slots[1].value,.74);
    assert.equal(ctl.slots[5].value,1);
  }
  config.banks.knobs[1].value=.9;
  assert.equal(ctl.load(config),true);
  assert.equal(ctl.slots[1].value,0);
  assert.equal(ctl.slots[5].value,0);
  assert.deepEqual(events.slice(-2).map(e=>e[1]),[null,null]);
  config.banks.knobs[1].target='wah';
  assert.equal(ctl.slots[1].target,'cc:91');
  ctl.switchMode('helper');
  assert.equal(ctl.slots[1].target,'cc:71');
});

test('mode changes and panic stop springs and clear pitch, pedals and pending owners',()=>{
  const {ctl,player,jobs,events,advance}=setup();
  ctl.touch(1,'a',1);ctl.end('a');ctl.touch(2,'b',.45);ctl.touch(3,'c');
  const prior=[...jobs][0];
  ctl.switchMode('helper');
  assert.equal(ctl.end('b'),false);
  assert.equal(player.owners.size,0);
  ctl.touch(0,'a',0);ctl.end('a');ctl.touch(2,'b',.7);
  prior.fn();advance(20);
  assert.ok(player.controls.pitch<.5);
  ctl.clear();
  assert.equal(player.controls.pitch,.5);
  assert.equal(player.controls.expression,1);
  assert.equal(jobs.size,0);
  const count=events.length;
  advance(100);ctl.clear();assert.equal(events.length,count);
  assert.equal(player.owners.size,0);
});

test('invalid input cannot claim a control or transmit unsafe channel-mode or bank messages',()=>{
  const {ctl,events}=setup();
  assert.equal(ctl.touch(0,1,0),false);
  assert.equal(ctl.switchMode('__proto__'),false);
  ctl.switchMode('helper');
  for(const target of [null,'cc:-1','cc:00','cc:01','cc:1.5','cc:7\n','cc:foo','cc:120','cc:127','cc:128',
    ...[0,1,4,6,11,32,38,64,74,96,97,98,99,100,101].map(n=>'cc:'+n)]){
    assert.equal(StripControls.validTarget(target),false);
    assert.equal(ctl.setTarget(1,target),false);
  }
  assert.ok(['mod','expression','filter','wah','cc:2','cc:119'].every(StripControls.validTarget));
  assert.equal(ctl.setTarget(0,'filter'),false);
  assert.equal(ctl.setTarget(4,'wah'),false);
  for(const value of [NaN,Infinity,-Infinity,null,'3'])assert.equal(ctl.touch(1,'a',value),false);
  assert.equal(ctl.touch(0,null,0),false);
  assert.equal(events.length,0);
});

test('knobs send one CC on the chosen channel, restore pan and clear before a routing change',()=>{
  const {ctl,player,wire}=setup();
  player.configure({channel:7});
  ctl.switchMode('knobs');
  ctl.setTarget(1,'cc:91');
  ctl.setTarget(2,'cc:10');
  ctl.touch(1,'a',.5);ctl.end('a');
  ctl.touch(2,'b',1);ctl.end('b');
  assert.deepEqual(wire,[[182,91,64],[182,10,127]]);
  player.configure({channel:12});
  ctl.clear();
  assert.deepEqual(wire.slice(2),[[182,91,0],[182,10,64]]);
  assert.equal(player.owners.size,0);
  ctl.touch(1,'a',1);ctl.end('a',true);
  assert.deepEqual(wire.slice(-2),[[187,91,127],[187,91,0]]);
});

test('a held MIDI input is shaped by the helper without echoing the incoming notes',()=>{
  const {ctl,player,wire,advance}=setup();
  ctl.switchMode('helper');
  const input=bytes=>player.event({type:'midiIn',port:'tihulu-haptic-in',bytes});
  input([145,64,90]);
  ctl.touch(0,1,.25);ctl.touch(2,2,.5);
  const v=player.voices.get('midi:1:64');
  assert.equal(player.pitch(v),63);
  assert.equal(player.level(v),.5);
  ctl.end(1);advance(90);
  assert.equal(player.pitch(v),64);
  assert.equal(player.level(v),.5);
  ctl.clear();
  assert.equal(player.level(v),1);
  input([129,64,0]);
  assert.equal(player.voices.size,0);
  assert.ok(wire.length>=4);
  assert.ok(wire.every(([s])=>(s&240)===176||(s&240)===224));
});
