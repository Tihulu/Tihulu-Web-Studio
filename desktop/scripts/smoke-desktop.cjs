// Run with Electron from desktop/. Uses normal launcher IPC and bundled studio URLs.
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {app,BrowserWindow}=require('electron');
const profile=fs.mkdtempSync(path.join(os.tmpdir(),'tihulu-desktop-smoke-'));
app.setPath('userData',profile);
app.commandLine.appendSwitch('use-fake-device-for-media-stream');
app.commandLine.appendSwitch('use-fake-ui-for-media-stream');
const errors=[];
app.on('web-contents-created',(_event,contents)=>{
  contents.on('render-process-gone',(_event,details)=>{if(details.reason!=='clean-exit')errors.push(details.reason);});
  contents.on('console-message',detail=>{if(detail.level==='error' && /^Uncaught/.test(detail.message))errors.push(detail.message);});
});
require('../src/main.cjs');
async function find(fragment) {
  for(let n=0;n<200;n++) {
    const win=BrowserWindow.getAllWindows().find(w=>w.webContents.getURL().includes(fragment));
    if(win && !win.webContents.isLoadingMainFrame())return win;
    await new Promise(resolve=>setTimeout(resolve,50));
  }
  throw Error('Window did not load '+fragment);
}
app.whenReady().then(async()=>{
  const home=await find('/renderer/index.html');
  const call=(name,...args)=>home.webContents.executeJavaScript(`window.studio[${JSON.stringify(name)}](...${JSON.stringify(args)})`);
  assert.equal((await call('state')).language,'en');
  for(const id of ['gamepad','hand','piano','pocket','drums','stage','connect','dictation'])await call('open',id);
  assert.equal((await call('state')).tools.filter(t=>t.open).length,8);
  const stage=(await find('/?view=stage')).webContents;
  for(let n=0;n<200;n++) {
    if(await stage.executeJavaScript("document.querySelector('#studio-count')?.textContent==='4 / 4 loaded'"))break;
    await new Promise(resolve=>setTimeout(resolve,50));
  }
  assert.equal(await stage.executeJavaScript("document.querySelector('#studio-count')?.textContent"),'4 / 4 loaded');
  const instruments=stage.mainFrame.framesInSubtree.filter(frame=>frame!==stage.mainFrame);
  assert.deepEqual(instruments.map(frame=>new URL(frame.url).pathname).sort(),['/camera/','/gamepad-studio/','/mobile-studio/','/scale-piano/']);
  // Match the dedicated camera page even if the drum camera was opened more recently.
  const hand=BrowserWindow.getAllWindows().find(w=>w.webContents.getURL()==='tihulu://studio/camera/').webContents;
  await hand.executeJavaScript("navigator.mediaDevices.getUserMedia({video:true}).then(s=>{window.smokeStream=s;})");
  await call('open','pocket','bluetooth');
  assert.equal(await (await find('/mobile-studio/')).webContents.executeJavaScript("document.querySelector('#mixer').open"),true);
  await call('open','gamepad','rumble');
  assert.equal(await (await find('/gamepad-studio/')).webContents.executeJavaScript("document.querySelector('#rumble').open"),true);
  await call('tile');await call('pin','piano',true);await call('saveLayout');await call('close','piano');await call('restoreLayout');
  assert.equal((await call('state')).tools.find(t=>t.id==='piano').pinned,true);
  await call('language','tr');await call('language','de');
  assert.equal((await call('state')).language,'de');
  assert.equal(await hand.executeJavaScript("smokeStream.getVideoTracks()[0].readyState"),'live');
  await hand.executeJavaScript("smokeStream.getTracks().forEach(t=>t.stop())");
  assert.deepEqual(errors,[]);
  console.log('Eight concurrent windows, layout restore, three languages, Pocket routing and background camera passed.');
  app.exit(0);
}).catch(error=>{console.error(error);app.exit(1);});
app.on('quit',()=>{try{fs.rmSync(profile,{recursive:true,force:true});}catch{}});
