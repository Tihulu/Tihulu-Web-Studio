'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const os=require('node:os');
const path=require('node:path');
const {EventEmitter}=require('node:events');
const {PassThrough}=require('node:stream');
const {install}=require('../src/protocol.cjs');
const {createDawPairing}=require('../src/daw-pairing.cjs');

test('only the packaged Pocket document receives the session for opening system MIDI settings',async t=>{
  const root=await fs.mkdtemp(path.join(os.tmpdir(),'tihulu-daw-pairing-'));
  t.after(()=>fs.rm(root,{recursive:true,force:true}));
  for(const name of ['mobile-studio','gamepad-studio']){
    await fs.mkdir(path.join(root,name));
    await fs.writeFile(path.join(root,name,'index.html'),'<html><head></head><body></body></html>');
  }
  let handle,calls=0;
  await install({handle:(_scheme,handler)=>{handle=handler;}},null,root,()=> 'en',async()=>{calls++;});
  const read=(route,method='GET',session='')=>handle(new Request('tihulu://studio'+route,
    {method,headers:{'X-Tihulu-Pairing':session}}));
  const html=await (await read('/mobile-studio/index.html')).text();
  const token=html.match(/daw-pairing\.js" data-session="([0-9a-f]{48})"/)?.[1];
  assert.ok(token);
  assert.ok(!(await (await read('/gamepad-studio/')).text()).includes(token));
  assert.equal((await read('/_desktop/bluetooth-midi')).status,403);
  assert.equal((await read('/_desktop/bluetooth-midi','POST','wrong')).status,403);
  assert.equal(calls,0);
  assert.equal((await read('/_desktop/bluetooth-midi','POST',token)).status,204);
  assert.equal(calls,1);
});

test('one CoreAudioKit panel serves repeated requests and closes on app exit',async()=>{
  let spawned=0,child;
  const factory=createDawPairing({platform:'darwin',app:{isPackaged:true},resources:'/bundle',start:(file,args)=>{
    assert.match(file,/Tihulu Mac Studio\.app.*TihuluMacStudio$/);
    assert.deepEqual(args,['--bluetooth-midi-panel']);
    spawned++;child=new EventEmitter();
    child.stdin=new PassThrough();child.stdout=new PassThrough();child.kill=()=>{};
    return child;
  }});
  const a=factory.open(),b=factory.open();
  assert.equal(spawned,1);
  child.stdout.write('bluetooth-midi-panel-ready\n');
  await Promise.all([a,b]);
  assert.match(child.stdin.read().toString(),/focus/);
  factory.close();assert.ok(child.stdin.writableEnded);
  child.emit('close',0);
});

test('the Windows host opens only the system Bluetooth settings URI',async()=>{
  let address;
  const host=createDawPairing({platform:'win32',app:{},shell:{openExternal:async u=>{address=u;}}});
  await host.open();
  assert.equal(address,'ms-settings:bluetooth');
});
