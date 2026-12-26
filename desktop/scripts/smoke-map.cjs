// SPDX-License-Identifier: AGPL-3.0-or-later
// Run with Electron from desktop/. No native process, MIDI ports, motor or input tap.
'use strict';
const assert = require('node:assert/strict');
const {mkdtempSync} = require('node:fs');
const {tmpdir} = require('node:os');
const {join} = require('node:path');
const {setTimeout: delay} = require('node:timers/promises');
const {app, BrowserWindow, ipcMain, screen} = require('electron');
const {registerPanel} = require('../src/panel.cjs');

app.setPath('userData', mkdtempSync(join(tmpdir(), 'tihulu-map-')));
const commands = [], errors = [];
let active = false, guarded = false, denyClicks = true;
function makeHost({emit}) {
  function report() {
    emit({type:'devices', trackpad:active, mouse:active, lid:active, haptics:active, musicalHaptics:active,
      trackpadReason:active?'ready':'idle', mouseReason:active?'ready':'idle'});
    emit({type:'ports', inputs:[{id:'tihulu-haptic-in',name:'Test input'}],
      outputs:[{id:'tihulu-virtual-source',name:'Test output'}]});
    emit({type:'capture',active});
  }
  return {
    available:()=>true, async open(){emit({type:'ready'});}, async close(){},
    send(c) {
      commands.push(c);
      // Acknowledge asynchronously, as the real helper does across its pipe.
      setImmediate(()=>{
        if (c.type==='start') active=true;
        if (c.type==='stop') {active=guarded=false; emit({type:'inputReset'});}
        if (['start','stop','status'].includes(c.type)) report();
        if (c.type==='clickGuard') {
          guarded=active && !denyClicks && c.enabled;
          emit({type:'clickGuard', enabled:guarded, reason:guarded?'on':c.enabled?'permission':'off'});
        }
      });
      return true;
    }
  };
}
async function until(check, label) {
  const end=Date.now()+5000;
  while (Date.now()<end) {
    if (errors.length) throw Error(errors.join('\n'));
    if (await check()) return;
    await delay(25);
  }
  throw Error('Timed out waiting for '+label);
}
async function exercise() {
  await app.whenReady();
  const win=new BrowserWindow({width:980,height:740,webPreferences:{
    // Ozone headless needs an offscreen compositor for animation frames.
    offscreen:app.commandLine.getSwitchValue('ozone-platform')==='headless',
    sandbox:true,contextIsolation:true,nodeIntegration:false,backgroundThrottling:false,
    preload:join(__dirname,'../surface/preload.cjs')
  }});
  win.webContents.on('console-message',d=>{if(d.level==='error' && /Uncaught/.test(d.message))errors.push(d.message);});
  ipcMain.handle('dictation:status',()=>({apple:false,whisper:false}));
  const panel=registerPanel({app,ipcMain,screen,windowFor:()=>win,makeHost,
    trusted:(id,e)=>id==='mac' && e.sender===win.webContents && e.senderFrame===win.webContents.mainFrame,
    mount:(_app,_win,emit)=>({mode(){},state(){},detach(){},
      report(){emit({type:'touchbarPresence',driver:'native',available:true});}})
  });
  panel.bind(win);
  const run=fn=>win.webContents.executeJavaScript('('+fn.toString()+')()',true);
  await win.loadFile(join(__dirname,'../surface/index.html'));
  win.focus();
  panel.page('map');
  await until(()=>run(()=>document.hasFocus() && !document.querySelector('#miniMap').hidden &&
    document.querySelectorAll('.map-device').length===2 && document.querySelector('#output').value),
    'Mini Map, IPC and simulated ports');
  const compact=()=>run(()=>document.querySelector('#compact').click());
  await compact();
  await until(()=>run(()=>document.body.classList.contains('compact')),'compact map');
  await compact();
  await until(()=>run(()=>!document.body.classList.contains('compact') && document.hasFocus()),'restored map');
  await run(()=>{
    const $=id=>document.getElementById(id);
    const device=i=>document.querySelectorAll('#mapDevices .map-device')[i];
    const change=(input,value,type='change')=>{
      input.value=value;
      input.dispatchEvent(new Event(type,{bubbles:true}));
    };
    const check=(ok,message)=>{if(!ok)throw Error(message);};
    const roles=()=>[...document.querySelectorAll('.map-role')].map(e=>e.value).join(',');
    check($('guard').disabled && !$('mapFeel').checked,'Unsafe defaults');
    check($('background').value==='instruments','Default background mode');
    const pairs=['glide,helper','helper,fretless','drums,keys','keys,glide','helper,helper','off,off'];
    pairs.forEach((pair,i)=>{
      change($('combo'),'f'+i);
      check(roles()===pair,'Preset '+i+' gave '+roles());
    });
    change($('combo'),'f0');
    $('swap').click();
    check(roles()==='helper,glide','Swap');
    change(device(0).querySelector('.map-x'),'mod');
    check(device(0).querySelector('.map-y').value==='pitch','Duplicate axes');
    change(device(1).querySelector('.map-role'),'drums');
    device(1).querySelector('.edit-device').click();
    check($('role').value==='drums' && $('device').textContent==='Magic Mouse','Device editor');
    document.querySelector('[data-page="map"]').click();
    change($('combo'),'f0');
    change($('mapStrip'),'play');
    change($('mapLid'),'expression');
    $('comboEditor').open=true;
    change($('comboName'),'Map rehearsal','input');
    $('comboSave').click();
    const saved=[...$('combo').options].find(o=>o.textContent.includes('Map rehearsal'));
    check(saved,'Save roles');
    change($('combo'),'f5');
    change($('combo'),saved.value);
    check(roles()==='glide,helper' && $('lid').value==='expression' && $('mapStrip').value==='play','Recall roles');
    change($('mapLid'),'sustain');
    $('comboSave').click();
    change($('combo'),'f3');
    change($('combo'),saved.value);
    check($('mapLid').value==='sustain','Update previously selected roles');
    $('comboDelete').click();
    check(![...$('combo').options].some(o=>o.value===saved.value),'Delete roles');
    $('comboEditor').open=false;
    change($('mapLid'),'expression');
    change($('route'),'midi');
    $('mapFeel').click();
    change($('mapGain'),'.61','input');
    check($('haptic').checked && Number($('gain').value)===.61,'Haptic control sync');
    $('arm').click();
  });
  await until(()=>run(()=>!document.querySelector('#guard').disabled),'capture acknowledgement');
  assert.equal(commands.filter(c=>c.type==='start').length,1);
  assert(!commands.some(c=>c.type==='clickGuard'&&c.enabled),'A preset locked clicks');
  assert(commands.some(c=>c.type==='hapticGain' && c.value===.61),'Gain missing from start');
  const contact=(source,down)=>panel.emit({type:'contacts',source,contacts:down?[{id:7,x:.75,y:.25,size:.55}]:[]});
  const bar=down=>panel.emit({type:'touchbar',mode:'play',index:0,owner:'test',value:.2,y:.5,down});
  const tone=(owner,on)=>commands.some(c=>c.type==='hapticTone' && c.owner===owner && !!c.notes.length===on);
  const cc=(key,n,from=0)=>commands.slice(from).some(c=>c.type==='midi' && c.bytes[0]===176 && c.bytes[1]===key && c.bytes[2]===n);
  const readouts=()=>run(()=>[...document.querySelectorAll('.map-readout')].map(n=>n.textContent));
  await until(async()=>(await readouts()).every(Boolean),'initial readouts');
  const click=()=>run(()=>document.querySelector('#guard').click());
  await click();
  await until(()=>run(()=>!document.querySelector('#guardInfo').hidden &&
    document.querySelector('#guard').getAttribute('aria-pressed')==='false'), 'accessibility refusal');
  assert.equal(guarded,false);
  denyClicks=false;
  await click();
  await until(()=>guarded && run(()=>document.querySelector('#guard').getAttribute('aria-pressed')==='true'),'explicit click lock');
  const idle=await readouts();
  contact('trackpad',true);
  contact('mouse',true);
  panel.emit({type:'lid',degrees:95});
  bar(true);
  await until(()=>tone('trackpad:7',true) && tone('bar:1',true) && cc(1,95) && cc(11,64),'simultaneous notes, helper and lid CC');
  await until(async()=>(await readouts()).every((v,i)=>v && v!==idle[i]),'both live readouts');
  assert(await run(()=>document.querySelector('#mapDegrees').textContent.includes('95')));
  assert(commands.some(c=>c.type==='midi' && c.bytes[0]===224 && c.bytes[2]>64),'No helper pitch');

  // Headless Electron can report a focused BrowserWindow even after the
  // renderer has blurred. Simulate the app switch at both ends of IPC.
  const beforeBlur=commands.length;
  const noteEvents=()=>commands.slice(beforeBlur).filter(c=>c.type==='midi' &&
    [128,144].includes(c.bytes[0]&240)).map(c=>c.bytes[0]&240);
  const focused=win.isFocused;
  win.isFocused=()=>false;
  win.emit('blur');
  await run(()=>{
    document.hasFocus=()=>false;
    window.dispatchEvent(new Event('blur'));
  });
  await until(()=>!guarded && tone('bar:1',false),'click lock and Touch Bar release');
  assert(active && !tone('trackpad:7',false),'Switching apps cut the held trackpad note');
  contact('trackpad',true); // same finger, no second attack
  bar(true); // window-only input
  panel.emit({type:'lid',degrees:110});
  contact('mouse',false);
  await until(()=>cc(11,102,beforeBlur) && cc(1,0,beforeBlur),'background lid and helper');
  assert.deepEqual(noteEvents(),[128],'Only the Touch Bar should release on blur');
  contact('trackpad',false);
  await until(()=>tone('trackpad:7',false),'background trackpad release');
  contact('mouse',true);
  contact('trackpad',true);
  await until(()=>cc(1,95,beforeBlur) && noteEvents().length>=3,'background helper and new note');
  win.isFocused=focused;
  win.emit('focus');
  await run(()=>{
    delete document.hasFocus;
    window.dispatchEvent(new Event('focus'));
  });
  contact('trackpad',true);
  contact('mouse',false);
  contact('trackpad',false);
  await until(()=>noteEvents().length>=4,'release after returning');
  assert.deepEqual(noteEvents(),[128,128,144,128],'Focus changes cut or retriggered notes');
  assert.equal(commands.filter(c=>c.type==='start').length,1);
  assert(!guarded,'Returning to the app relocked clicks');

  await run(()=>{
    const combo=document.getElementById('combo');
    combo.value='f3';
    combo.dispatchEvent(new Event('change'));
    document.querySelector('[data-feel="mouse"]').click();
  });
  const start=commands.length;
  contact('trackpad',true);
  contact('mouse',true);
  const hits=()=>commands.slice(start).filter(c=>c.type==='midi' && (c.bytes[0]&240)===144 && c.bytes[2]>0);
  await until(()=>hits().length>=2,'two independent instrument attacks');
  const pulses=commands.slice(start).filter(c=>c.type==='hapticTone' && c.notes.length);
  assert(pulses.some(c=>c.owner==='trackpad:7'),'Missing trackpad haptic');
  assert(!pulses.some(c=>c.owner==='mouse:7'),'Muted mouse still vibrating');
  await run(()=>document.querySelector('[data-feel="mouse"]').click());
  await until(()=>tone('mouse:7',true),'restored mouse haptic');
  assert.equal(hits().length,2,'Haptic toggle retriggered notes');
  contact('trackpad',false);
  contact('mouse',false);
  await until(()=>tone('mouse:7',false),'mouse haptic stop');
  await click();
  await until(()=>guarded,'click lock after returning');
  win.webContents.sendInputEvent({type:'keyDown',keyCode:'Escape'});
  win.webContents.sendInputEvent({type:'keyUp',keyCode:'Escape'});
  await until(()=>!active && !guarded && run(()=>document.querySelector('#guard').disabled &&
    document.querySelector('#arm').getAttribute('aria-pressed')==='false'),'Escape and disarm');
  assert.deepEqual(errors,[]);
  console.log('Mini Map presets, simultaneous sensor events, background playback, MIDI, haptic commands and click recovery passed in Electron with simulated Mac hardware.');
  win.destroy();
}
setTimeout(()=>{console.error('Mini Map smoke test timeout');app.exit(1);},45000).unref();
exercise().then(()=>app.quit()).catch(error=>{console.error(error);app.exit(1);});
