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
  const pocket=(await find('/mobile-studio/')).webContents;
  assert.equal(await pocket.executeJavaScript(`document.querySelector('#mixer').open &&
    document.querySelector('#daw-pairing').open && !document.querySelector('#daw-system-pair').hidden &&
    typeof window.TihuluPocketDaw?.openBluetoothSetup === 'function'`),true);
  assert.equal(await pocket.executeJavaScript(`(() => {
    document.getElementById('mixer-close').click();
    const panel = document.getElementById('pocket-midi-panel');
    if (!panel.open) panel.querySelector('summary').click();
    const pedal = panel.querySelector('#panel-sustain');
    const lock = panel.querySelector('#panel-lock');
    pedal.dispatchEvent(new KeyboardEvent('keydown', {key:' '}));
    const held = pedal.getAttribute('aria-pressed') === 'true';
    pedal.dispatchEvent(new KeyboardEvent('keyup', {key:' '}));
    const released = pedal.getAttribute('aria-pressed') === 'false';
    pedal.dispatchEvent(new WheelEvent('wheel', {deltaY:50, cancelable:true}));
    const latched = lock.getAttribute('aria-pressed') === 'true';
    lock.click();
    return panel.open && held && released && latched && lock.getAttribute('aria-pressed') === 'false'
      && Boolean(panel.querySelector('#panel-pitch'));
  })()`,true),true);
  // Exercise the same parameter and reset implementation in the standalone
  // Pocket window and the embedded Performance Studio instrument.
  const checkInstrumentPanel = async frame => frame.executeJavaScript(`(() => {
    const panel = document.getElementById('pocket-midi-panel');
    if (!panel.open) panel.querySelector('summary').click();
    const group = panel.querySelector('#panel-group');
    const select = id => { group.value = id; group.dispatchEvent(new Event('change')); };
    const slider = action => panel.querySelector('#panel-' + action);
    const set = (action, value) => {
      const field = slider(action);
      field.value = value;
      field.dispatchEvent(new Event('input'));
    };
    select('strings');
    set('bowPressure', 88);
    set('bowPosition', 56);
    panel.querySelector('#panel-reset-bowPressure').click();
    const isolated = slider('bowPressure').value === '0' && slider('bowPosition').value === '56';
    select('winds');
    set('breath', 26);
    panel.querySelector('#panel-reset-breath').click();
    const breath = slider('breath').value === '127';
    select('synth');
    const synth = Boolean(slider('filterLfo') && slider('subOsc'));
    select('mellotron');
    set('tapeFlute', 81);
    set('tapeStrings', 46);
    panel.querySelector('#panel-reset-tapeFlute').click();
    const tape = slider('tapeFlute').value === '0' && slider('tapeStrings').value === '46';
    select('follow');
    const status = panel.querySelector('#panel-profile-status');
    const waiting = !status.hidden && status.textContent.startsWith('Waiting for an instrument set')
      && group.value === 'follow' && Boolean(slider('pitch'));
    select('mellotron');
    const restored = slider('tapeStrings').value === '46' && slider('tapeFlute').value === '0';
    select('play');
    return isolated && breath && synth && tape && waiting && restored && Boolean(slider('pitch'));
  })()`, true);
  assert.ok(await checkInstrumentPanel(pocket));
  const pocketFrame = instruments.find(frame => new URL(frame.url).pathname === '/mobile-studio/');
  assert.ok(await checkInstrumentPanel(pocketFrame));
  const checkPresetPanel = (frame, name) => frame.executeJavaScript(`(async () => {
    for (let n=0;n<100 && !document.querySelector('#panel-pitch-mode');n++)
      await new Promise(resolve=>setTimeout(resolve,20));
    const root=document.querySelector('#pocket-midi-panel');
    if(!root || !root.querySelector('#panel-lowest') || !root.querySelector('#panel-highest'))return false;
    root.open=true;root.querySelector('.panel-presets').open=true;
    const field=id=>root.querySelector('#panel-'+id);
    const mode=value=>{field('pitch-mode').value=value;field('pitch-mode').dispatchEvent(new Event('change'));};
    if(field('pitch-mode').value!=='spring')return false;
    mode('keep');field('preset-name').value=${JSON.stringify(name)};field('preset-save').click();
    const saved=field('presets').selectedOptions[0];
    if(!saved || saved.text!==${JSON.stringify(name)})return false;
    mode('spring');field('preset-load').click();
    const recalled=field('pitch-mode').value==='keep';
    field('preset-delete').click();mode('spring');
    const readable=getComputedStyle(field('guide')).backgroundColor==='rgba(0, 0, 0, 0)';
    return recalled && readable && !!field('preset-export') && !!field('preset-import');
  })()`,true);
  for(const [pathname,id] of [['/mobile-studio/','pocket'],['/gamepad-studio/','controller'],['/camera/','hand'],['/scale-piano/','scale']]) {
    const dedicated=BrowserWindow.getAllWindows().find(w=>w.webContents.getURL()==='tihulu://studio'+pathname)?.webContents;
    assert.ok(dedicated,'Dedicated '+id+' window');
    assert.ok(await checkPresetPanel(dedicated,'Desktop '+id),'Saved panel mode in dedicated '+id);
    const embedded=instruments.find(frame=>new URL(frame.url).pathname===pathname);
    assert.ok(await checkPresetPanel(embedded,'Stage '+id),'Saved panel mode in embedded '+id);
  }
  assert.equal(await stage.executeJavaScript(`(() => {
    const frame = document.querySelector('iframe[data-studio="pocket"]');
    const doc = frame.contentDocument;
    doc.querySelector('#mixer-open').click();
    const daw = doc.querySelector('#daw-pairing');
    if (!daw.open) daw.querySelector('summary').click();
    if (!daw.open || doc.querySelector('#daw-system-pair').hidden ||
        typeof frame.contentWindow.TihuluPocketDaw?.openBluetoothSetup !== 'function') return false;
    doc.querySelector('#mixer-close').click();
    const panel = doc.querySelector('#pocket-midi-panel');
    if (!panel.open) panel.querySelector('summary').click();
    return panel.open && Boolean(panel.querySelector('#panel-sustain'));
  })()`),true);
  await call('open','gamepad','rumble');
  assert.equal(await (await find('/gamepad-studio/')).webContents.executeJavaScript("document.querySelector('#rumble').open"),true);
  await call('tile');await call('pin','piano',true);await call('saveLayout');await call('close','piano');await call('restoreLayout');
  assert.equal((await call('state')).tools.find(t=>t.id==='piano').pinned,true);
  for (const [language, pitchLabel] of [['tr','Perde bükme'], ['de','Pitchbend'], ['en','Pitch bend'], ['de','Pitchbend']]) {
    await call('language',language);
    const changed = await pocket.executeJavaScript(`(async () => {
      for (let n = 0; n < 100; n++) {
        const panel = document.getElementById('pocket-midi-panel');
        if (panel.open && panel.textContent.includes(${JSON.stringify(pitchLabel)})) return true;
        await new Promise(resolve => setTimeout(resolve, 20));
      }
      return false;
    })()`);
    assert.ok(changed,'Open Pocket MIDI panel follows desktop language ' + language);
  }
  assert.equal((await call('state')).language,'de');
  assert.equal(await hand.executeJavaScript("smokeStream.getVideoTracks()[0].readyState"),'live');
  await hand.executeJavaScript("smokeStream.getTracks().forEach(t=>t.stop())");
  assert.deepEqual(errors,[]);
  console.log('Eight concurrent windows, four shared MIDI/preset panels in dedicated and Stage views, layout restore, three languages, Pocket routing and background camera passed.');
  app.exit(0);
}).catch(error=>{console.error(error);app.exit(1);});
app.on('quit',()=>{try{fs.rmSync(profile,{recursive:true,force:true});}catch{}});
