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
  contents.on('console-message',detail=>{if(detail.level==='error' && /^Uncaught/.test(detail.message))errors.push(detail.message); if(detail.level==='error')console.error('Surface renderer:',detail.message.slice(0,200));});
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
// Exercise the rendered controls without activating physical capture. All layouts
// and presets in this test are written only to the isolated userData above.
async function verifyStrip(home,panel,run){
  await run(panel,`(async()=>{
    const $=id=>document.getElementById(id), q=s=>document.querySelector(s);
    const check=(ok,message)=>{if(!ok)throw Error('Touch Bar · '+message);};
    const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
    const pressed=el=>el?.getAttribute('aria-pressed')==='true';
    const mode=name=>q('[data-bank="'+name+'"]');
    const tab=name=>q('[data-page="'+name+'"]').click();
    const count=()=>document.querySelectorAll('#pots [role=slider]').length;
    const pitch=()=>q('#pitchSlot [role=slider]');
    const cents=()=>Number(pitch()?.getAttribute('aria-valuenow')??NaN);
    const spring=()=>q('#pitchSlot .returnMode');
    const key=(node,type)=>node.dispatchEvent(new KeyboardEvent(type,{
      key:'ArrowRight',code:'ArrowRight',bubbles:true,cancelable:true
    }));
    function checkBank(name,n){
      check(!$('barPanel').hidden&&pressed(mode(name)),name+' view');
      check(count()===n,name+' control count');
      check(document.documentElement.scrollWidth<=innerWidth+2,name+' horizontal overflow');
    }
    tab('midi');$('helpStrip').click();
    checkBank('helper',3);
    check(pressed(spring())&&cents()===0,'pitch must default to centred spring');
    pitch().focus();key(pitch(),'keydown');
    await delay(40);
    check(cents()>0,'pitch key down');
    key(pitch(),'keyup');
    await delay(250);
    check(cents()===0,'spring did not return exactly to centre');

    tab('midi');$('helpKnobs').click();
    checkBank('knobs',4);
    check(pressed(spring()),'knob bank spring default');
    const knob=q('#pots [role=slider]');
    const value=()=>Number(knob.getAttribute('aria-valuenow')??NaN);
    knob.focus();key(knob,'keydown');key(knob,'keyup');await delay(150);
    check(value()===1,'first knob must keep its new CC value');
    q('#pots .unit-reset').click();await delay(40);
    check(value()===0,'individual knob reset');
    spring().click();
    check(!pressed(spring()),'Keep switch');
    pitch().focus();key(pitch(),'keydown');await delay(40);
    const moved=cents();
    key(pitch(),'keyup');await delay(250);
    check(moved>0&&cents()===moved,'Keep did not preserve bend');
    $('resetStrip').click();await delay(40);
    check(cents()===0,'Reset all did not centre pitch');

    $('stripPrefs').open=true;
    const mapping=()=>q('#assignments select');
    const assign=value=>{
      const input=mapping();
      input.value=value;
      input.dispatchEvent(new Event('change',{bubbles:true}));
      check(mapping().value===value,'custom CC assignment '+value);
    };
    const preset='Preview knobs';
    const exists=()=>[...$('stripPresets').options].some(o=>o.value===preset);
    assign('cc:91');
    $('presetName').value=preset;
    $('presetName').dispatchEvent(new Event('input',{bubbles:true}));
    $('saveStrip').click();
    check(exists(),'save preset');
    assign('cc:93');
    spring().click();
    check(pressed(spring()),'return to spring before preset recall');
    mode('play').click();
    check(pressed(mode('play'))&&$('keys').children.length===8,'keyboard layout');
    $('stripPresets').value=preset;
    $('stripPresets').dispatchEvent(new Event('change',{bubbles:true}));
    checkBank('knobs',4);
    check(mapping().value==='cc:91','preset must restore its original assignment');
    check(!pressed(spring()),'preset must restore pitch return behaviour');
    $('deleteStrip').click();
    check(!exists(),'delete preset');
    $('stripPrefs').open=false;
    mode('play').click();
    tab('trackpad');
    check(!pressed($('arm')),'controller UI must leave hardware disarmed');
  })()`);
  await run(home,"window.studio.open('mac','knobs')");
  const selected=await run(panel,`(async()=>{
    for(let n=0;n<50;n++){
      const bank=document.querySelector('[data-bank="knobs"]');
      if(!document.getElementById('barPanel').hidden&&bank?.getAttribute('aria-pressed')==='true')
        return document.getElementById('arm').getAttribute('aria-pressed')==='false';
      await new Promise(r=>setTimeout(r,40));
    }
    return false;
  })()`);
  assert.equal(selected,true,'Knobs shortcut did not select the existing unarmed panel');
  assert.equal(BrowserWindow.getAllWindows().length,2);
  console.log('Touch Bar MIDI Helper, knobs, spring and Keep pitch, CC layouts, presets and window reuse passed.');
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
    // The host allows 15 s to start on a cold machine. Ask for the same
    // port refresh available in the MIDI tab. Never synthesize a port.
    const hasHaptic=()=>$('input').querySelector('option[value="tihulu-haptic-in"]');
    const events=[];
    const done=window.macPanel.onEvent(e=>{if(events.length<16)events.push(e.type);});
    for(let n=0;n<400&&!hasHaptic();n++){
      if(n===50||n===270)$('refresh').click();
      await new Promise(r=>setTimeout(r,60));
    }
    done();
    assert(hasHaptic(),'Missing haptic input '+JSON.stringify({
      events,inputs:[...$('input').options].map(o=>o.value),
      voices:$('voice').options.length,notice:$('notice').textContent,
      bridge:$('barStatus').dataset.driver
    }));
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
    const choose=(id,val)=>{$(id).value=val;$(id).dispatchEvent(new Event('change'));};
    assert($('voice').value==='grand-piano' && $('voice').options.length>=142 && $('voice').querySelector('[value="triangle"]'),'Missing Mac sound bank or changed default');
    choose('voice','selpe-baglama');
    assert(JSON.parse(localStorage.getItem('tihulu.surface.v1')).voice==='selpe-baglama','Mac voice was not saved');
    choose('grid','5');assert($('lanes').children.length===25,'Wide layout');
    choose('role','glide');choose('scale','tr.furkans-ney');
    const ney=$('scale').selectedOptions[0];
    assert(ney?.textContent==="Furkan's Ney"&&ney.parentElement.label==='Turkish / Anatolian','Missing Ney preset or tradition');
    choose('scale','tr.rast');
    assert($('scale').options.length>100&&$('scale').value==='tr.rast','Missing Pocket scales');
    assert($('vibrato').checked&&$('velocity').value==='area','Missing touch defaults');
    assert($('barStatus').dataset.driver==='native','No AppKit bridge');
    assert($('speakTouch').textContent.length>0&&$('speakTouch').disabled,'Tactile standby');
    tab('midi');
    assert($('outputBendRange').value==='2','Existing DAW sensitivity must be the default');
    choose('outputBendRange','12');
    assert(JSON.parse(localStorage.getItem('tihulu.surface.v1')).outputBendRange===12,'Bend range was not saved');
    $('helpMouse').click();
    assert($('device').textContent==='Magic Mouse' && $('role').value==='pitch','Opening a monitor changed the mouse role');
    choose('role','helper');
    assert($('role').value==='helper'&&!$('axes').hidden,'XY helper');
    tab('map');
    const maps=[...document.querySelectorAll('.map-role')];
    assert(maps.length===2 && maps[0].value==='glide' && maps[1].value==='helper','Mini Map should mirror both devices');
    assert($('guard').disabled && $('guard').getAttribute('aria-pressed')==='false','Click guard must be inactive');
    tab('midi');$('helpPad').click();
    assert($('role').value==='glide' && $('device').textContent==='Trackpad','Opening a monitor changed the trackpad role');
    tab('trackpad');assert($('role').value==='glide','Trackpad state lost');
    assert($('tip').textContent.includes('±12'),'Incorrect sensitivity in trackpad instructions');
    $('test').click();
    const p=new SurfacePlayer(()=>{});await p.unlock();
    assert(p.ctx.state==='running','Audio did not unlock');
    assert(await MacVoices.warmInstrument(p.ctx,'grand-piano',60,90),'Offline Mac grand piano did not load');
    await MacVoices.prepareDrumRoom(p.ctx);
    assert(MacVoices.drumTake(p.ctx,36,.9)?.source?.buffer?.length,'Offline Mac drum kit did not load');
    p.configure({voice:$('voice').value});
    const meter=p.ctx.createAnalyser(),samples=new Float32Array(2048);
    p.master.connect(meter);
    p.event({type:'contacts',source:'trackpad',contacts:[{id:1,x:.2,y:.4}]});
    assert(p.voices.size===1,'Touch voice');
    const held=p.voices.values().next().value;
    assert(held.instrument?.id==='selpe-baglama','Mac sound fell back to an oscillator');
    let heard=false;
    for(let i=0;i<60&&!heard;i++){
      await new Promise(resolve=>setTimeout(resolve,16));
      meter.getFloatTimeDomainData(samples);
      heard=samples.some(v=>Math.abs(v)>.0001);
    }
    assert(heard,'Mac model produced no signal');
    p.master.disconnect(meter);
    p.event({type:'contacts',source:'trackpad',contacts:[{id:1,x:.2,y:.4},{id:2,x:.8,y:.55,size:.42}]});
    assert(p.voices.size===2,'Multitouch voice');
    p.panic();
    assert(!p.voices.size && !p.tails.size,'Panic failed');await p.ctx.close();
    // Panic resets the renderer immediately and the native host also sends a
    // final reset and capture acknowledgement over IPC. A fresh pitch gesture
    // must start after both, or the previous test can cancel it mid-sweep.
    await new Promise((resolve,reject)=>{
      let reset=false;
      const stopListening=window.macPanel.onEvent(event=>{
        if(event.type==='inputReset')reset=true;
        if(reset&&event.type==='capture'&&!event.active){
          stopListening();clearTimeout(timeout);resolve();
        }
      });
      const timeout=setTimeout(()=>{
        stopListening();reject(Error('Missing native stop acknowledgment'));
      },5000);
      $('panic').click();
    });
    return true;
  })()`);
  assert.ok(result);
  await verifyStrip(home,panel,run);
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
    assert.equal(await run(panel,'document.getElementById("voice").selectedOptions[0].textContent'),
      {en:'Bağlama · şelpe',tr:'Şelpe bağlama',de:'Bağlama · Şelpe'}[lang]);
  }
  assert.deepEqual(errors,[]);
  await run(home,"window.studio.close('mac')");
  console.log('Electron Mac instruments, CoreMIDI ports, audio, seven views, dictation, lyric cues, EN/TR/DE passed.');
  app.quit();
})().catch(error=>{console.error(error,errors);app.exit(1);});
