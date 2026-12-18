'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {factory,apply,assign,snapshot,valid}=require('./combos.js');
const roles={keys:1,fretless:1,glide:1,helper:1,off:1,drums:1};
const cc={off:1,mod:1,pitch:1,filter:1,wah:1,expression:1,sustain:1};
test('macOS scenes cover both directions and never bring back device access or overwrite tuning',()=>{
  const profiles={trackpad:{root:63,tuning:{foo:[12]}},mouse:{root:40}};
  for(const scene of factory){
    assert.ok(valid(scene,roles,cc));
    apply({...scene,trackpad:{...scene.trackpad,root:12,clickGuard:true,armed:true}},profiles);
    assert.deepEqual(profiles.trackpad.tuning,{foo:[12]});
    assert.equal(profiles.trackpad.root,63);assert.equal(profiles.mouse.root,40);
    assert.equal(profiles.trackpad.clickGuard,undefined);assert.equal(profiles.trackpad.armed,undefined);
    assert.equal(profiles.mouse.role,scene.mouse.role);
    const saved=snapshot(profiles,scene.lid,scene.bank,scene.together);
    const {title,...expected}=scene;
    assert.deepEqual(saved,expected);
    assert.notEqual(saved.mouse,scene.mouse);
  }
  const pair=(a,b)=>factory.some(s=>s.trackpad.role===a&&s.mouse.role===b);
  assert.ok(pair('glide','helper')&&pair('helper','fretless')&&pair('helper','helper')&&pair('keys','glide'));
});
test('invalid saved scenes and prototype names never become controls',()=>{
  for(const bad of [null,{}, {bank:'midi'},{lid:'constructor'},{together:1},{mouse:null},
    {trackpad:{...factory[0].trackpad,role:'__proto__'}},{mouse:{...factory[0].mouse,xTarget:'mod'}}]){
    assert.equal(valid(!bad||!Object.keys(bad).length?bad:{...factory[0],...bad},roles,cc),false);
  }
});
test('duplicate XY assignments swap the axes and both axes can be disabled',()=>{
  const p={xTarget:'pitch',yTarget:'mod'};
  assign(p,'yTarget','pitch');assert.deepEqual(p,{xTarget:'mod',yTarget:'pitch'});
  assign(p,'xTarget','off');assign(p,'yTarget','off');
  assert.deepEqual(p,{xTarget:'off',yTarget:'off'});
});
