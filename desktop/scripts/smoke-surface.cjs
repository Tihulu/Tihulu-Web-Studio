'use strict';
// Real Electron main process, isolated settings and native ports. No hardware capture.
const assert = require('node:assert/strict');
const {app,BrowserWindow} = require('electron');
const {mkdtempSync} = require('node:fs');
const {tmpdir} = require('node:os');
const path = require('node:path');
const {setTimeout:delay} = require('node:timers/promises');
app.setPath('userData',mkdtempSync(path.join(tmpdir(),'tihulu-surface-')));
app.getAppPath=()=>path.resolve(__dirname,'..');
const errors=[];
app.on('web-contents-created',(_event,contents)=>{
  contents.on('console-message',detail=>{if(detail.level==='error' && /^Uncaught/.test(detail.message))errors.push(detail.message);});
});
require('../src/main.cjs');
async function find(part){
  for(let n=0;n<250;n++){
    const w=BrowserWindow.getAllWindows().find(w=>w.webContents.getURL().includes(part));
    if(w&&!w.webContents.isLoadingMainFrame())return w;
    await delay(50);
  }
  throw Error('Missing window '+part);
}
setTimeout(()=>{console.error('Surface test timed out');app.exit(1);},50000).unref();
(async()=>{
  await app.whenReady();
  const home=await find('/renderer/index.html');
  const run=(w,source)=>w.webContents.executeJavaScript(source,true);
  await run(home,"window.studio.open('mac','trackpad')");
  const panel=await find('/surface/index.html');
  const result=await run(panel,`(async()=>{
    const $=id=>document.getElementById(id);
    const assert=(ok,msg)=>{if(!ok)throw Error(msg);};
    for(let n=0;n<180&&!$('input').querySelector('option[value="tihulu-haptic-in"]');n++)await new Promise(r=>setTimeout(r,60));
    assert($('input').querySelector('option[value="tihulu-haptic-in"]'),'Missing haptic input');
    assert($('output').value==='tihulu-virtual-source','Missing virtual output');
    assert($('arm').getAttribute('aria-pressed')==='false','Capture on at launch');
    for(const b of document.querySelectorAll('[data-page]')){
      b.click();
      assert(document.querySelectorAll('main>.sheet:not([hidden])').length===1,'Tab layout');
      assert(document.documentElement.scrollWidth<=innerWidth+2,'Horizontal overflow '+b.dataset.page);
    }
    const tab=id=>document.querySelector('[data-page="'+id+'"]').click();
    tab('mouse');$('role').value='pitch';$('role').dispatchEvent(new Event('change'));
    tab('trackpad');assert($('role').value==='keys','Mappings not independent');
    $('role').value='drums';$('role').dispatchEvent(new Event('change'));
    assert($('lanes').children.length===16,'Drum layout');
    $('test').click();
    const p=new SurfacePlayer(()=>{});await p.unlock();
    assert(p.ctx.state==='running','Audio did not unlock');
    p.event({type:'contacts',source:'trackpad',contacts:[{id:1,x:.2,y:.4}]});
    assert(p.voices.size===1,'Touch voice');p.panic();
    assert(!p.voices.size,'Panic failed');await p.ctx.close();
    $('panic').click();
    return true;
  })()`);
  assert.ok(result);
  await run(home,"window.studio.open('dictation')");
  await delay(250);
  assert.equal(BrowserWindow.getAllWindows().length,2);
  assert.ok(await run(panel,`(async()=>{
    if(document.getElementById('dictationPanel').hidden || !(await window.dictation.status()).apple)return false;
    const area=document.getElementById('transcript');
    area.value='sol la';area.dispatchEvent(new Event('input'));document.getElementById('next').click();
    return document.getElementById('cue').textContent==='la';
  })()`));
  for(const lang of ['tr','de','en']){
    await run(home,"window.studio.language('"+lang+"')");
    await delay(100);
    assert.equal(await run(panel,'document.documentElement.lang'),lang);
  }
  assert.deepEqual(errors,[]);
  await run(home,"window.studio.close('mac')");
  console.log('Electron Mac instruments, CoreMIDI ports, audio, six views, dictation, lyric cues, EN/TR/DE passed.');
  app.quit();
})().catch(error=>{console.error(error,errors);app.exit(1);});
