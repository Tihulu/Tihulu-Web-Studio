// SPDX-License-Identifier: AGPL-3.0-or-later
// Run with Electron from desktop/. Exercise real Chromium pointer input in the
// prepared offline instruments and their Performance Studio iframe views.
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {app,BrowserWindow}=require('electron');
const profile=fs.mkdtempSync(path.join(os.tmpdir(),'tihulu-pitch-spring-'));
app.setPath('userData',profile);
const errors=[];
app.on('web-contents-created',(_event,contents)=>{
  contents.on('render-process-gone',(_event,details)=>{if(details.reason!=='clean-exit')errors.push(details.reason);});
  contents.on('console-message',detail=>{if(detail.level==='error'&&/^Uncaught/.test(detail.message))errors.push(detail.message);});
});
require('../src/main.cjs');
const delay=milliseconds=>new Promise(resolve=>setTimeout(resolve,milliseconds));
async function find(fragment){
  for(let n=0;n<200;n++){
    const win=BrowserWindow.getAllWindows().find(w=>w.webContents.getURL().includes(fragment));
    if(win&&!win.webContents.isLoadingMainFrame())return win;
    await delay(50);
  }
  throw Error('Window did not load '+fragment);
}
async function execute(frame,fn,...args){
  let timer;
  try{
    return await Promise.race([frame.executeJavaScript(`(${fn})(...${JSON.stringify(args)})`,true),
      new Promise((_resolve,reject)=>{timer=setTimeout(()=>reject(Error('Renderer wait timed out: '+String(fn).slice(0,160))),8000);})]);
  }finally{clearTimeout(timer);}
}
const settle=frame=>execute(frame,()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
const read=frame=>execute(frame,()=>({
  value:document.getElementById('panel-pitch').value,
  output:document.getElementById('panel-pitch').parentElement.querySelector('output').value,
  mode:document.getElementById('panel-pitch-mode').value,
  events:window.springSmokeEvents
}));
async function select(frame,id,value){
  await execute(frame,(id,value)=>{
    const field=document.getElementById('panel-'+id);field.value=value;field.dispatchEvent(new Event('change'));
  },id,value);
}
async function point(win,frame,studio){
  const bounds=await execute(frame,async()=>{
    const input=document.getElementById('panel-pitch');input.scrollIntoView({block:'center'});
    await new Promise(resolve=>requestAnimationFrame(resolve));
    const box=input.getBoundingClientRect();return {x:box.x,y:box.y,width:box.width,height:box.height};
  });
  const offset=studio?await execute(win.webContents,key=>{
    const box=document.querySelector('iframe[data-studio="'+key+'"]').getBoundingClientRect();
    return {x:box.x,y:box.y};
  },studio):{x:0,y:0};
  return {x:f=>Math.round(offset.x+bounds.x+bounds.width*f),y:Math.round(offset.y+bounds.y+bounds.height/2)};
}
async function drag(win,frame,studio,outside=false){
  const p=await point(win,frame,studio),contents=win.webContents;
  contents.sendInputEvent({type:'mouseMove',x:p.x(.5),y:p.y});
  contents.sendInputEvent({type:'mouseDown',x:p.x(.5),y:p.y,button:'left',clickCount:1});
  for(const fraction of [.6,.7,.8,.85]){
    contents.sendInputEvent({type:'mouseMove',x:p.x(fraction),y:p.y,modifiers:['leftButtonDown']});
    await settle(frame);
  }
  const held=await read(frame);assert.ok(Number(held.value)>2500,'trusted pointer movement bends pitch');
  assert.ok(held.events.some(event=>event.type==='pointerdown'&&event.trusted),'Chromium delivered a trusted pointerdown');
  const x=outside?p.x(1.2):p.x(.85),y=outside?p.y-55:p.y;
  if(outside){contents.sendInputEvent({type:'mouseMove',x,y,modifiers:['leftButtonDown']});await settle(frame);}
  contents.sendInputEvent({type:'mouseUp',x,y,button:'left',clickCount:1});
  await settle(frame);return {held,p};
}
async function centered(frame){
  const state=await read(frame);assert.equal(state.value,'0','spring release centres the slider');
  assert.equal(state.output,'0','spring release centres the value feedback');
}
async function check(win,frame,key,embedded=false){
  const label=(embedded?'Stage ':'Window ')+key;
  console.log('CHECK '+label);
  win.setBounds({x:0,y:0,width:1280,height:950});win.show();win.focus();win.webContents.focus();
  if(embedded){
    await execute(win.webContents,key=>{
      document.getElementById('layout-focus').click();
      const field=document.getElementById('focus-instrument');field.value=key;field.dispatchEvent(new Event('change'));
      document.querySelector('iframe[data-studio="'+key+'"]').scrollIntoView({block:'center'});
    },key);
    await settle(win.webContents.mainFrame);
  }
  await execute(frame,async key=>{
    for(let n=0;n<120&&!document.getElementById('panel-pitch-mode');n++)await new Promise(resolve=>setTimeout(resolve,25));
    const root=document.getElementById('pocket-midi-panel');root.open=true;
    if(key==='gamepad'){
      const part=root.querySelector('#panel-part');part.value='player1';part.dispatchEvent(new Event('change'));
    }
    const group=root.querySelector('#panel-group');group.value='play';group.dispatchEvent(new Event('change'));
    window.springSmokeEvents=[];
    for(const type of ['pointerdown','pointerup'])root.addEventListener(type,event=>{
      if(event.target.id==='panel-pitch')window.springSmokeEvents.push({type,trusted:event.isTrusted});
    },true);
  },key);
  assert.equal((await read(frame)).mode,'spring',label+' defaults to spring');
  const appearance=await execute(frame,()=>{
    const input=document.getElementById('panel-pitch'),style=getComputedStyle(input);
    return {enabled:!input.disabled,appearance:style.appearance,thumb:style.getPropertyValue('--pitch-thumb-size').trim()};
  });
  assert.deepEqual(appearance,{enabled:true,appearance:'none',thumb:'18px'},label+' loads the updated JS and CSS');
  const studio=embedded?key:null;
  const first=await drag(win,frame,studio);await centered(frame);
  assert.ok((await read(frame)).events.some(event=>event.type==='pointerup'&&event.trusted),label+' receives trusted release');
  win.webContents.sendInputEvent({type:'mouseMove',x:first.p.x(.2),y:first.p.y});await settle(frame);await centered(frame);
  await drag(win,frame,studio,true);await centered(frame);
  await select(frame,'pitch-mode','keep');
  const {held}=await drag(win,frame,studio);assert.equal((await read(frame)).value,held.value,label+' keeps the chosen bend');
  // Save the bend through the actual preset UI, then switch to spring and
  // recall it. This exercises the packaged preset module beside the new drag.
  const saved=await execute(frame,name=>{
    const root=document.getElementById('pocket-midi-panel');root.querySelector('.panel-presets').open=true;
    root.querySelector('#panel-preset-name').value=name;root.querySelector('#panel-preset-save').click();
    return {id:root.querySelector('#panel-presets').value,name:root.querySelector('#panel-presets').selectedOptions[0]?.text};
  },label+' spring check');
  assert.ok(saved.id);assert.equal(saved.name,label+' spring check');
  await select(frame,'pitch-mode','spring');await centered(frame);
  await execute(frame,()=>document.getElementById('panel-preset-load').click());await settle(frame);
  const recalled=await read(frame);assert.equal(recalled.mode,'keep');assert.equal(recalled.value,held.value,label+' recalls kept pitch');
  await execute(frame,()=>document.getElementById('panel-reset-pitch').click());await centered(frame);
  await execute(frame,()=>document.getElementById('panel-preset-delete').click());
  await select(frame,'pitch-mode','spring');
  console.log('PASS '+label+': trusted drag, outside release, hover, keep, reset and preset recall');
}
let currentWindow;
app.whenReady().then(async()=>{
  const home=await find('/renderer/index.html');
  const call=(name,...args)=>home.webContents.executeJavaScript(`window.studio[${JSON.stringify(name)}](...${JSON.stringify(args)})`);
  const studios=[['pocket','/mobile-studio/'],['gamepad','/gamepad-studio/'],['hand','/camera/'],['piano','/scale-piano/']];
  // The separate concurrency smoke owns the eight-window stress gate. This
  // targeted regression closes each dedicated view before testing the next.
  for(const [key,pathname] of studios){
    await call('open',key);
    currentWindow=BrowserWindow.getAllWindows().find(w=>w.webContents.getURL()==='tihulu://studio'+pathname);
    assert.ok(currentWindow,'Dedicated '+key+' window');
    await check(currentWindow,currentWindow.webContents.mainFrame,key);
    await call('close',key);
  }
  await call('open','stage');
  const stage=await find('/?view=stage');
  for(let n=0;n<200;n++){
    if(await stage.webContents.executeJavaScript("document.querySelector('#studio-count')?.textContent==='4 / 4 loaded'"))break;
    await delay(50);
  }
  assert.equal(await stage.webContents.executeJavaScript("document.querySelector('#studio-count')?.textContent"),'4 / 4 loaded');
  for(const [key,pathname] of studios){
    const frame=stage.webContents.mainFrame.framesInSubtree.find(frame=>new URL(frame.url).pathname===pathname);
    assert.ok(frame,'Embedded '+key+' frame');currentWindow=stage;await check(stage,frame,key,true);
  }
  assert.deepEqual(errors,[]);
  console.log('Four dedicated and four embedded offline instruments passed spring pitch and preset smoke.');
  app.exit(0);
}).catch(async error=>{
  console.error(error);
  if(currentWindow&&!currentWindow.isDestroyed()){
    try{console.error(JSON.stringify(await execute(currentWindow.webContents,()=>({layout:document.body.dataset.layout,
      focus:document.getElementById('focus-instrument')?.value,frames:[...document.querySelectorAll('iframe')].map(frame=>({key:frame.dataset.studio,
        bounds:frame.getBoundingClientRect().toJSON()}))}))));}catch{}
    let timer;
    try{
      const picture=await Promise.race([currentWindow.webContents.capturePage(),
        new Promise((_resolve,reject)=>{timer=setTimeout(()=>reject(Error('Capture timed out')),2000);})]);
      fs.writeFileSync(path.join(os.tmpdir(),'tihulu-pitch-spring-failure.png'),picture.toPNG());
    }catch{}finally{clearTimeout(timer);}
  }
  app.exit(1);
});
app.on('quit',()=>{try{fs.rmSync(profile,{recursive:true,force:true});}catch{}});
