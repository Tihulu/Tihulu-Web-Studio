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
let phase='app startup';
const checkpoint=value=>{phase=value;console.log('CHECK '+value);};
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

async function playControllerKicks() {
  const get=id=>document.getElementById(id);
  const wait=async(test,label)=>{
    for (let n=0;n<200;n++) {
      if (test()) return;
      await new Promise(resolve=>setTimeout(resolve,25));
    }
    throw Error('Controller kick did not reach '+label);
  };
  let pulse;
  const pad={index:0,id:'Electron test controller',connected:true,mapping:'standard',
    axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false,value:0})),timestamp:performance.now(),
    vibrationActuator:{effects:['dual-rumble'],async playEffect(type,options){pulse={type,...options};return 'complete';}}};
  Object.defineProperty(navigator,'getGamepads',{configurable:true,value:()=>[pad]});
  try {
    await wait(()=>get('connection-count').textContent.startsWith('1/4'),'controller discovery');
    get('rumble').querySelector('[name="enabled"]').click();
    const velocity=get('velocity');
    velocity.value='1';velocity.dispatchEvent(new Event('input',{bubbles:true}));
    get('start-button').click();
    await wait(()=>get('live-dot').classList.contains('active'),'playback');
    pad.buttons[0]={pressed:true,value:1};pad.timestamp=performance.now();
    await wait(()=>pulse,'the vibration actuator');
    const quiet=pulse;
    pad.buttons[0]={pressed:false,value:0};pad.timestamp=performance.now();
    await wait(()=>!document.querySelector('[data-pad="0"]').classList.contains('pressed'),'button release');
    const intensity=get('rumble').querySelector('[name="gain"]');
    intensity.value='1';intensity.dispatchEvent(new Event('change',{bubbles:true}));
    velocity.value='127';velocity.dispatchEvent(new Event('input',{bubbles:true}));
    pulse=null;
    pad.buttons[0]={pressed:true,value:1};pad.timestamp=performance.now();
    await wait(()=>pulse,'maximum musical vibration');
    return {quiet,maximum:pulse};
  } finally {
    pad.buttons[0]={pressed:false,value:0};
    if (get('live-dot').classList.contains('active')) get('start-button').click();
    delete navigator.getGamepads;
  }
}

async function playSavedDrumKit() {
  const get=id=>document.getElementById(id);
  const change=(id,value,event='change')=>{
    get(id).value=value;get(id).dispatchEvent(new Event(event,{bubbles:true}));
  };
  change('penSurface','kit');get('penEdit').click();change('zoneChoice','snare');
  change('zoneLevel','50');
  get('drumDynamics').open=true;change('drumCurve','fixed');change('drumFixedVelocity','100','input');
  change('sensitivity','6');change('motionResponse','quiet');
  get('penPresetLibrary').open=true;get('penKitName').value='Electron rehearsal';get('savePenKit').click();
  // Loading a named kit must restore its mix and enter silent edit mode.
  change('zoneLevel','120');get('loadPenKit').click();
  const loaded={level:get('zoneLevel').value,editing:get('penEdit').getAttribute('aria-pressed')};
  get('enableSound').click();
  for(let n=0;n<200 && document.querySelector('#pads button').disabled;n++)
    await new Promise(resolve=>setTimeout(resolve,25));
  if(document.querySelector('#pads button').disabled)throw Error('Air Drums sound did not become ready: '+get('soundStatus').textContent);
  get('resetDrumStats').click();
  get('zoneMute').click();get('penPlay').click();
  document.querySelector('[data-zone="snare"]').click();
  const muted=get('drumHitCount').textContent;
  get('penEdit').click();get('zoneMute').click();get('savePenKit').click();get('penPlay').click();
  document.querySelector('[data-zone="snare"]').click();
  return {loaded,muted,hits:get('drumHitCount').textContent,velocity:get('drumVelocity').value,
    kit:JSON.parse(localStorage.getItem('tihulu.airDrums.savedKits.v1'))[0],
    feel:JSON.parse(localStorage.getItem('tihulu.airDrums.feel.v1'))};
}

async function checkScaleSoundBanks() {
  const get=id=>document.getElementById(id);
  for(let n=0;n<200 && !get('preset')?.options.length;n++)await new Promise(resolve=>setTimeout(resolve,25));
  const change=(id,value)=>{get(id).value=value;get(id).dispatchEvent(new Event('change',{bubbles:true}));};
  const catalog=await (await fetch('./sound-bank.json')).json();
  change('soundBank','all');
  const count=get('preset').options.length,banks=get('soundBank').options.length;
  change('soundBank','mallets');
  const selected=catalog.presets.filter(p=>p.group==='mallets').at(-1).id;
  change('preset',selected);
  const saved=JSON.parse(localStorage.getItem('tihulu-scale-piano-v1'));
  const filtered=Array.from(get('preset').options,o=>o.value);
  change('mode','midi');
  const disabled=get('preset').disabled&&get('soundBank').disabled;
  change('mode','internal');
  // Decode the real bundled recording through the desktop protocol, then render
  // it in the same engine used by on-screen/USB keys; no physical audio device.
  const {PianoEngine}=await import('../scale-piano/engine.js');
  const context=new OfflineAudioContext(1,24000,24000);
  Object.defineProperty(context,'state',{get:()=>'running'});
  const engine=new PianoEngine({createContext:()=>context});
  engine.configure({preset:'kanun-sampled'});await engine.startAudio();await engine.preloadSamples();
  engine.noteOn('desktop-test',69.25,100);
  const pcm=(await context.startRendering()).getChannelData(0);
  let energy=0,peak=0;for(const value of pcm){energy+=value*value;peak=Math.max(peak,Math.abs(value));}
  return {count,banks,selected,saved,filtered,disabled,rms:Math.sqrt(energy/pcm.length),peak};
}

app.whenReady().then(async()=>{
  checkpoint('launcher ready');
  const home=await find('/renderer/index.html');
  const call=(name,...args)=>home.webContents.executeJavaScript(`window.studio[${JSON.stringify(name)}](...${JSON.stringify(args)})`);
  assert.equal((await call('state')).language,'en');
  for(const id of ['gamepad','hand','piano','pocket','drums','stage','connect','dictation']){
    checkpoint('open '+id);await call('open',id);
  }
  assert.equal((await call('state')).tools.filter(t=>t.open).length,8);
  checkpoint('embedded Stage ready');
  const stage=(await find('/?view=stage')).webContents;
  for(let n=0;n<200;n++) {
    if(await stage.executeJavaScript("document.querySelector('#studio-count')?.textContent==='4 / 4 loaded'"))break;
    await new Promise(resolve=>setTimeout(resolve,50));
  }
  assert.equal(await stage.executeJavaScript("document.querySelector('#studio-count')?.textContent"),'4 / 4 loaded');
  const instruments=stage.mainFrame.framesInSubtree.filter(frame=>frame!==stage.mainFrame);
  assert.deepEqual(instruments.map(frame=>new URL(frame.url).pathname).sort(),['/camera/','/gamepad-studio/','/mobile-studio/','/scale-piano/']);
  const piano=(await find('/scale-piano/')).webContents;
  const pianoFrame=instruments.find(frame=>new URL(frame.url).pathname==='/scale-piano/');
  for(const [label,surface] of [['dedicated',piano],['Stage',pianoFrame]]){
    checkpoint('Scale sound banks in '+label);
    const bank=await surface.executeJavaScript('('+checkScaleSoundBanks+')()',true);
    assert.equal(bank.count,50);assert.equal(bank.banks,11);assert.equal(bank.filtered.length,5);
    assert.equal(bank.saved.preset,bank.selected);assert.equal(bank.saved.soundBank,'mallets');
    assert.equal(bank.disabled,true);assert.ok(bank.rms>.0001&&bank.peak<1,'recorded kanun is bundled and audible');
  }
  checkpoint('Scale saved sound after reload');
  const pianoReloaded=new Promise(resolve=>piano.once('did-finish-load',resolve));
  piano.reload();await pianoReloaded;
  assert.equal(await piano.executeJavaScript("document.getElementById('soundBank').value"),'mallets');
  assert.equal(await piano.executeJavaScript("document.getElementById('preset').value===JSON.parse(localStorage.getItem('tihulu-scale-piano-v1')).preset"),true);
  console.log('Scale Piano: 50 sounds, 10 banks, stable saved selection, MIDI route clarity and recorded kanun rendering in dedicated window and Stage passed.');
  // Opening Air Drums from embedded Hand must not navigate away from the
  // mounted instrument, or Stage loses its readiness/language/panic bridge.
  await call('close','drums');
  const handFrame=instruments.find(frame=>new URL(frame.url).pathname==='/camera/');
  const handFrameURL=handFrame.url;
  await handFrame.executeJavaScript("setTimeout(()=>document.querySelector('a[href=\"./drums.html\"]').click(),0);true",true);
  const drums=(await find('/camera/drums.html')).webContents;
  assert.equal(handFrame.url,handFrameURL,'Air Drums opens alongside embedded Hand');
  assert.equal(await stage.executeJavaScript("document.querySelector('#studio-count')?.textContent"),'4 / 4 loaded');
  await handFrame.executeJavaScript("document.querySelector('a[href=\"./drums.html\"]').click()",true);
  await handFrame.executeJavaScript("void window.open('./drums.html','_blank')",true);
  const handWindow=BrowserWindow.getAllWindows().find(w=>w.webContents.getURL()==='tihulu://studio/camera/');
  await handWindow.webContents.executeJavaScript("document.querySelector('a[href=\"./drums.html\"]').click()",true);
  await drums.executeJavaScript("document.querySelector('header a[href=\"./\"]').click()",true);
  assert.equal(handWindow.webContents.getURL(),'tihulu://studio/camera/');
  assert.equal(drums.getURL(),'tihulu://studio/camera/drums.html');
  assert.equal(BrowserWindow.getAllWindows().filter(w=>w.webContents.getURL()==='tihulu://studio/camera/drums.html').length,1);
  const security=drums.getLastWebPreferences();
  assert.equal(security.nodeIntegration,false);assert.equal(security.contextIsolation,true);assert.equal(security.sandbox,true);
  const windowCount=BrowserWindow.getAllWindows().length;
  await handFrame.executeJavaScript("void window.open('tihulu://studio/camera/unavailable.html','_blank');void window.open('file:///etc/hosts','_blank')",true);
  const drumResult=await drums.executeJavaScript('('+playSavedDrumKit+')()',true);
  assert.deepEqual(drumResult.loaded,{level:'50',editing:'true'});
  assert.equal(drumResult.muted,'0');assert.equal(drumResult.hits,'1');assert.equal(drumResult.velocity,50);
  assert.equal(drumResult.kit.name,'Electron rehearsal');
  assert.deepEqual(drumResult.kit.kit.mixer.snare,{gain:.5,muted:false});
  assert.deepEqual(drumResult.feel,{curve:'fixed',fixed:100,sensitivity:6,response:'quiet'});
  const reloaded=new Promise(resolve=>drums.once('did-finish-load',resolve));
  drums.reload();await reloaded;
  assert.deepEqual(await drums.executeJavaScript(`(() => {
    document.getElementById('penEdit').click();
    const piece=document.getElementById('zoneChoice');piece.value='snare';piece.dispatchEvent(new Event('change'));
    const kits=document.getElementById('savedPenKit');kits.value='0';document.getElementById('loadPenKit').click();
    return {name:document.getElementById('penKitName').value,count:kits.options.length,
      level:document.getElementById('zoneLevel').value,curve:document.getElementById('drumCurve').value,
      fixed:document.getElementById('drumFixedVelocity').value,response:document.getElementById('motionResponse').value};
  })()`),{name:'Electron rehearsal',count:2,level:'50',curve:'fixed',fixed:'100',response:'quiet'});
  assert.equal(BrowserWindow.getAllWindows().length,windowCount,'Unknown internal and file popups remain blocked');
  console.log('Air Drums named kit, mix, dynamics, reload and safe Stage/window routing passed.');
  const loadZombie = `(() => {
    document.getElementById('song-presets').click();
    for (const [id, value] of [['song-collection', 'popular'], ['song-choice', 'cranberries-zombie']]) {
      const field = document.getElementById(id);
      field.value = value;
      field.dispatchEvent(new Event('change', {bubbles:true}));
    }
    document.getElementById('song-load').click();
    return Number(document.getElementById('bpm').value);
  })()`;
  const gamepad = (await find('/gamepad-studio/')).webContents;
  const {quiet:pulse,maximum}=await gamepad.executeJavaScript('('+playControllerKicks+')()',true);
  assert.equal(pulse.type,'dual-rumble');
  assert.equal(pulse.duration,94);
  assert.ok(Math.abs(pulse.strongMagnitude-.165039370)<1e-8,'Velocity 1 at 80% gain should drive the kick motor at 16.50%');
  assert.equal(maximum.type,'dual-rumble');
  assert.equal(maximum.duration,106);
  assert.equal(maximum.strongMagnitude,1);
  assert.ok(Math.abs(maximum.weakMagnitude-.6)<1e-8,'Maximum kick should drive the second motor at 60%');
  assert.equal(await gamepad.executeJavaScript(loadZombie), 83);
  const gamepadFrame = instruments.find(frame => new URL(frame.url).pathname === '/gamepad-studio/');
  assert.equal(await gamepadFrame.executeJavaScript(loadZombie), 83);
  assert.equal(await stage.executeJavaScript("Number(document.getElementById('session-bpm').value)"), 83);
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
  console.log('Eight concurrent windows, Air Drums kits, safe Stage links, four shared MIDI/preset panels in dedicated and Stage views, layout restore, three languages, Pocket routing and background camera passed.');
  app.exit(0);
}).catch(error=>{console.error('Desktop smoke failed during '+phase,error);app.exit(1);});
app.on('quit',()=>{try{fs.rmSync(profile,{recursive:true,force:true});}catch{}});
