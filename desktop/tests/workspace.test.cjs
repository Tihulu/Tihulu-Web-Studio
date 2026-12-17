const test=require('node:test');
const assert=require('node:assert/strict');
const path=require('node:path');
const {normalizePrefs,fit,tileRects}=require('../src/workspace.cjs');
const {resolveStudio}=require('../src/protocol.cjs');
test('first launch uses English; malformed layouts and duplicate tool ids are filtered',()=>{
  assert.deepEqual(normalizePrefs(null),{language:'en',layout:null});
  const result=normalizePrefs({language:'de',layout:[null,{id:'piano',pinned:true},{id:'invalid'},{id:'piano'}]});
  assert.equal(result.language,'de');assert.deepEqual(result.layout,[{id:'piano',bounds:undefined,pinned:true}]);
});
test('saved windows fit after removing a display; nonzero display origins are preserved',()=>{
  const area={x:-1280,y:100,width:1280,height:800};
  assert.deepEqual(fit({x:9000,y:-800,width:1500,height:510},area),{x:-1280,y:100,width:1280,height:510});
  for(let n=1;n<9;n++){
    const cells=tileRects(n,area);
    assert.equal(cells.length,n);
    assert.equal(cells.reduce((sum,c)=>sum+c.width*c.height,0),area.width*area.height);
    assert.ok(cells.every(c=>c.x>=area.x && c.y>=area.y && c.x+c.width<=area.x+area.width && c.y+c.height<=area.y+area.height));
  }
});
test('studio protocol only resolves assets inside the bundled instrument directory',()=>{
  const root=path.resolve('instruments');
  assert.equal(resolveStudio('tihulu://studio/mobile-studio/?layout=two',root),path.join(root,'mobile-studio/index.html'));
  for(const url of ['tihulu://foreign/app.js','https://studio/entry.js','tihulu://studio/foo/%2e%2e%2fother','tihulu://studio/%00'])assert.equal(resolveStudio(url,root),null);
});
