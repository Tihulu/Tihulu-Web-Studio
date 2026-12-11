// SPDX-License-Identifier: AGPL-3.0-or-later
'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {encodeBar}=require('./window-surface.cjs');

const layouts={
  play:['keys','pitch','slider','sustain'],
  helper:['pitch','slider','slider','slider','sustain'],
  knobs:['pitch','knob','knob','knob','knob','sustain']
};
function state(mode){
  return {type:'barState',mode,labels:['C4','D4','E♭4','F4','G4','A4','B♭4','C5'],keys:[0,4],hold:true,
    slots:layouts[mode].map(kind=>({kind,label:kind,value:kind==='pitch'?.5:0,spring:kind==='pitch'}))};
}
test('Touch Bar IPC encodes play, MIDI helper and knob slots with position and spring state',()=>{
  for(const mode of Object.keys(layouts)){
    const s=state(mode);
    const encoded=JSON.parse(encodeBar({...s,extra:123}));
    assert.equal(encoded.mode,mode);
    assert.equal(encoded.extra,undefined);
    assert.deepEqual(encoded.slots,s.slots);
    assert.deepEqual(encoded.labels,s.labels);
    const bend=s.slots.find(item=>item.kind==='pitch');
    for(const n of [0,1]){
      bend.value=n;
      bend.spring=false;
      assert.deepEqual(JSON.parse(encodeBar(s)).slots.find(item=>item.kind==='pitch'),bend);
    }
  }
});
test('Touch Bar IPC drops unknown layouts, malformed values, unexpected slots and invalid labels',()=>{
  const s=state('knobs'), slot=s.slots[0];
  const invalid=[null,{...s,mode:'constructor'},{...s,mode:'helper'},{...s,keys:[8]},
    {...s,hold:'yes'},{...s,labels:Array(8)},{...s,slots:s.slots.slice(0,5)}];
  for(const bad of [{kind:'knob'},{label:'x'.repeat(17)},{label:'line\n'},{value:NaN},{value:-.01},
    {value:1.01},{value:'0'},{spring:'yes'}]){
    invalid.push({...s,slots:[{...slot,...bad},...s.slots.slice(1)]});
  }
  for(const input of invalid)assert.equal(encodeBar(input),null);
});
