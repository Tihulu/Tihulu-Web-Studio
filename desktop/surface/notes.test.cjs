'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {tune,stripPoint,kits}=require('./notes.js');
const base={tuning:{},kits:{},root:60,scale:'demo',grid:4};
test('Pocket pitch geometry keeps 53-EDO, user cents and both endpoints over multiple octaves',()=>{
 const preset={octavePeriodic:true,steps:[0,9*12/53,31*12/53]};
 const settings=tune({...base,lower:48,upper:72,tuning:{demo:{1:-15}}},preset);
 assert.equal(settings.pitches.length,7);
 assert.equal(settings.pitches[0],48);assert.equal(settings.pitches.at(-1),72);
 assert.ok(Math.abs(settings.pitches[4]-(60+9*12/53-.15))<1e-10);
 const finite=tune({...base,lower:48,upper:90},{...preset,octavePeriodic:false});
 assert.equal(finite.pitches.length,3);
});
test('Octave starts at edited tonic, includes its tuned repeat, and offers 3 independent grids',()=>{
 const a=tune({...base,tuning:{demo:{0:10}}},{octavePeriodic:true,steps:[0,3,7]});
 assert.deepEqual(a.pitches,[60.1,63,67,72.1]);
 for(const size of [3,4,5])assert.equal(kits[size].length,size*size);
});
test('Touch Bar strip maps continuous touches across key edges and leaves controllers to their own slots',()=>{
 const on={down:true,y:.2,index:0,value:.8};
 assert.equal(stripPoint(on).key,6);assert.equal(stripPoint({...on,value:1}).key,7);
 assert.equal(stripPoint({...on,index:1}),null);
 assert.equal(stripPoint({...on,index:2}),null);
 assert.equal(stripPoint({...on,cancelled:true}),null);
 assert.equal(stripPoint({...on,down:false}),null);
});
