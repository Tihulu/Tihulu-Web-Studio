// Run with Electron from desktop/. Uses normal launcher IPC and bundled studio URLs.
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {app,BrowserWindow}=require('electron');
const {bankIDs, verifyScaleCatalog}=require('./verify-scale.cjs');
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
  const {SOUND_BANK}=await import('./sound-bank.js');
  if(JSON.stringify(catalog)!==JSON.stringify(SOUND_BANK))throw Error('Installed engine and sound recipes disagree');
  change('soundBank','all');
  const choices=()=>Array.from(get('preset').options,o=>o.value);
  const all=choices(),banks=Array.from(get('soundBank').options,o=>o.value);
  const chords=Array.from(get('chordInstrument').options,o=>o.value);
  change('chordInstrument','kaval');
  const filtered={};
  for(const {id} of catalog.groups) {
    change('soundBank',id);filtered[id]=choices();
  }
  change('soundBank','mallets');
  const selected=catalog.presets.filter(p=>p.group==='mallets').at(-1).id;
  change('preset',selected);
  const saved=JSON.parse(localStorage.getItem('tihulu-scale-piano-v1'));
  change('mode','midi');
  const disabled=get('preset').disabled&&get('soundBank').disabled&&get('openSoundFinder').disabled&&get('chordInstrument').disabled;
  change('mode','internal');
  // Decode the real recording through the desktop protocol and render a new
  // Turkish model plus one sound in each added bank at a fractional pitch.
  const {PianoEngine}=await import('./engine.js');
  const levels={};
  for(const id of ['kanun-sampled','cumbus','koto','jazz-guitar','choir-ah','music-box']){
    const context=new OfflineAudioContext(1,24000,24000);
    Object.defineProperty(context,'state',{get:()=>'running'});
    const engine=new PianoEngine({createContext:()=>context});
    engine.configure({preset:id});await engine.startAudio();
    if(id==='kanun-sampled')await engine.preloadSamples();
    engine.noteOn('desktop-test',69.25,100);
    const pcm=(await context.startRendering()).getChannelData(0);
    let energy=0,peak=0;for(const value of pcm){energy+=value*value;peak=Math.max(peak,Math.abs(value));}
    levels[id]={rms:Math.sqrt(energy/pcm.length),peak};
  }
  return {catalog,all,banks,chords,selected,saved,filtered,disabled,levels};
}

async function checkScaleFinder() {
  const get=id=>document.getElementById(id);
  const saved=()=>JSON.parse(localStorage.getItem('tihulu-scale-piano-v1'));
  const check=(ok,message)=>{if(!ok)throw Error('Scale finder: '+message);};
  const query=value=>{get('soundSearch').value=value;get('soundSearch').dispatchEvent(new Event('input',{bubbles:true}));};
  // Standalone and Stage may still have different selections in memory.
  const before=get('preset').value,stored=saved().preset;
  get('openSoundFinder').click();
  check(get('soundFinder').open&&document.querySelectorAll('.sound-choice').length===96,'all banks available from a filtered list');
  query('CUMBUS');
  const star=document.querySelector('[data-favorite="cumbus"]');
  const preview=document.querySelector('[data-preview="cumbus"]');
  check(star&&preview,'accent-insensitive Turkish match');
  preview.click();
  check(preview.getAttribute('aria-pressed')==='true'&&get('preset').value===before&&saved().preset===stored,'preview leaves previous selection intact');
  preview.click();
  check(preview.getAttribute('aria-pressed')==='false','stop preview');
  if(star.getAttribute('aria-pressed')!=='true')star.click();
  check(saved().favoriteSounds.includes('cumbus')&&saved().preset===before,'favorite leaves previous selection intact');
  query('');get('favoriteFilter').click();
  const favorite=document.querySelector('.sound-choice[data-sound="cumbus"]');
  check(favorite&&document.querySelectorAll('.sound-choice').length===1,'favorite filter');
  favorite.click();
  check(!get('soundFinder').open&&get('preset').value==='cumbus'&&get('soundBank').value==='turkish','cross-bank selection');
  return saved();
}

async function checkGermanScaleFinder() {
  const get=id=>document.getElementById(id);
  for(let n=0;n<100 && !get('openSoundFinder')?.textContent.includes('Klang suchen');n++)
    await new Promise(resolve=>setTimeout(resolve,25));
  const before=get('preset').value;
  get('openSoundFinder').click();
  get('soundSearch').value='Spieluhr';
  get('soundSearch').dispatchEvent(new Event('input',{bubbles:true}));
  await Promise.resolve(); // Allow the desktop language observer to localize the new rows.
  const choice=document.querySelector('.sound-choice[data-sound="music-box"]');
  const label=choice?.querySelector('strong')?.textContent;
  const preview=document.querySelector('[data-preview="music-box"]')?.getAttribute('aria-label');
  get('closeSoundFinder').click();
  return {label,preview,unchanged:before===get('preset').value};
}

async function checkSharedPads(gamepad) {
  const get=id=>document.getElementById(id);
  const change=(id,value)=>{get(id).value=value;get(id).dispatchEvent(new Event('change',{bubbles:true}));};
  if(gamepad)document.querySelector('[data-select-player="3"]').click();
  else document.querySelector('[data-tab="chords"]').click();
  const fields=gamepad?['note-sound-3','chord-sound-3']:['chord-sound','arp-sound','bass-sound'];
  const previous=fields.map(id=>get(id).value);
  try {
    for(const [index,id] of fields.entries()) {
      const menu=get(id), ids=Array.from(menu.options,o=>o.value).filter(Boolean);
      const mustInclude=['felt-piano','felt-grand','bouzouki','bouzouki-warm','kalimba','kalimba-bright',
        'baglama','cumbus','kaval','tulum','music-box','choir-ah','clean-electric'];
      if(menu.querySelectorAll('optgroup').length!==16 || ids.length!==110 || new Set(ids).size!==110 ||
         ids.includes('kanun-sampled') || !mustInclude.every(value=>ids.includes(value)))throw Error('Invalid shared bank in '+id);
      change(id,['kaval','kalimba-bright','tulum'][index]);
    }
    return fields.map(id=>get(id).value);
  } finally {
    fields.forEach((id,index)=>change(id,previous[index]));
    if(gamepad)document.querySelector('[data-select-player="0"]').click();
  }
}

async function checkSongLibrary(kind, importedID) {
  const config={
    gamepad:['song-presets','song-search','song-collection','song-choice','song-load','bpm'],
    pocket:['open-pad-library','library-search','library-family','library-item','library-load','tempo'],
    hand:['openPresets','presetSearch','presetGroup','presetChoice','loadPreset','accompanimentBpm'],
    piano:['openSongs','songSearch','songCollection','songChoice','loadSong',null]
  }[kind];
  const get=id=>document.getElementById(id);
  const check=(ok,message)=>{if(!ok)throw Error(kind+': '+message);};
  const wait=async(test,label)=>{
    for(let n=0;n<200;n++) {if(test())return;await new Promise(resolve=>setTimeout(resolve,25));}
    throw Error(kind+': '+label);
  };
  const set=(id,value,event='change')=>{get(id).value=value;get(id).dispatchEvent(new Event(event,{bubbles:true}));};
  const open=async()=>{
    if(kind==='pocket') document.querySelector('[data-tab="chords"]').click();
    await wait(()=>kind==='hand' ? get('presetTradition')?.options.length>1
      : kind==='gamepad' ? !!get(config[0]) : typeof get(config[0])?.onclick==='function','song controls did not become ready');
    get(config[0]).click();
    await wait(()=>get(config[1])?.closest('dialog')?.open && get(config[2])?.options.length>1,'song library did not mount');
    set(config[2],'all');
  };
  await open();
  set(config[1],'GULNIHAL','input');
  check([...get(config[3]).options].some(o=>o.value==='yine-bir-gulnihal'),'accent-insensitive catalogue search failed');
  let id=importedID;
  if(!id) {
    document.querySelector('[data-song-import-open]').click();
    const modal=document.querySelector('.song-import-dialog');
    check(modal?.open,'shared importer did not open');
    const field=name=>modal.querySelector('[data-song-import="'+name+'"]');
    field('url').value='https://akorlar.com/desktop-fixture';
    field('text').value='{title: Desktop import fixture}\n{artist: Ali Sen}\n{key: G}\n{tempo: 91}\n{time: 7/8}\n{rhythm: D DU UDU}\n[G] [C] [D] [Am] [Em]';
    const button=text=>[...modal.querySelectorAll('button')].find(item=>item.textContent===text);
    button('Read text').click();
    for(const [name,value] of [['scale','tr.rast'],['root','55']]) {
      field(name).value=value;field(name).dispatchEvent(new Event('change',{bubbles:true}));
    }
    field('tune').click();
    check(modal.querySelectorAll('.song-import-pads li').length===5,'import did not preview five pads');
    check(!button('Save this bank').disabled,'valid imported bank is not saveable');
    button('Save this bank').click();
    check(!document.querySelector('.song-import-dialog'),'import dialog stayed open after saving');
    id=get(config[3]).value;
    const record=JSON.parse(localStorage.getItem('tihulu.songImport.v1.'+id));
    check(record?.bpm===91 && record.meter==='7/8' && record.importData.rhythm==='D DU UDU','import metadata was lost');
    check(record.chords.some(chord=>chord.notes.some(note=>Math.abs(note.cents)>.01)),'import rounded the makam tuning');
  }
  for(const [song,query,bpm] of [[id,'Desktop import fixture',91],['cranberries-zombie','Zombie',83]]) {
    set(config[2],'all');set(config[1],query,'input');
    check([...get(config[3]).options].some(o=>o.value===song),'shared song missing from search: '+song);
    set(config[3],song);
    check(!get(config[4]).disabled,'selected song could not load');
    const tempos=[];const listener=event=>tempos.push(event.detail.bpm);
    addEventListener('tihulu-song-tempo',listener);
    try {get(config[4]).click();await wait(()=>tempos.includes(bpm),'Load did not apply source tempo '+bpm);}
    finally {removeEventListener('tihulu-song-tempo',listener);}
    if(config[5])check(Number(get(config[5]).value)===bpm,'tempo field disagrees with loaded song');
    if(kind==='piano')check(document.querySelectorAll('#songPads button').length===5,'Piano did not expose five playable pads');
    if(song!== 'cranberries-zombie')await open();
  }
  return id;
}

// Exercise the factory selection and the controls populated from it. These
// expectations come from the cited SymbTr Koma53 positions, not a second import
// of the bundled song catalogue: a stale 12-TET default must fail this check.
async function checkAyriliq(kind, load) {
  const config={
    gamepad:['song-presets','song-search','song-collection','song-choice','song-load','bpm'],
    pocket:['open-pad-library','library-search','library-family','library-item','library-load','tempo'],
    hand:['openPresets','presetSearch','presetGroup','presetChoice','loadPreset','accompanimentBpm'],
    piano:['openSongs','songSearch','songCollection','songChoice','loadSong',null]
  }[kind];
  const get=id=>document.getElementById(id);
  const check=(ok,message)=>{if(!ok)throw Error(kind+' Ayriliq: '+message);};
  const wait=async(test,label)=>{
    for(let n=0;n<200;n++) {if(test())return;await new Promise(resolve=>setTimeout(resolve,25));}
    throw Error(kind+' Ayriliq: '+label);
  };
  const set=(id,value,event='change')=>{get(id).value=value;get(id).dispatchEvent(new Event(event,{bubbles:true}));};
  await wait(()=>kind==='hand' ? get('presetGroup')?.options.length>1 : kind==='gamepad'
    ? Boolean(get(config[0])) : typeof get(config[0])?.onclick==='function','instrument did not initialize');
  if(kind==='pocket')document.querySelector('[data-tab="chords"]').click();
  if(load) {
    get(config[0]).click();
    await wait(()=>get(config[1])?.closest('dialog')?.open && get(config[2])?.options.length>1,'song dialog did not open');
    set(config[2],'all');set(config[1],'ayrilik','input');
    const ids=[...get(config[3]).options].map(option=>option.value);
    for(const id of ['ayriliq','ayriliq-buselik-score53','ayriliq-bayati-shiraz-12tet'])
      check(ids.includes(id),'missing searchable score/comparison bank '+id);
    set(config[3],'ayriliq');
    check(!get(config[4]).disabled,'main factory song could not load');
    const tempos=[];const listener=event=>tempos.push(event.detail.bpm);
    addEventListener('tihulu-song-tempo',listener);
    try {get(config[4]).click();await wait(()=>tempos.includes(132),'score tempo was not applied');}
    finally {removeEventListener('tihulu-song-tempo',listener);}
  }
  if(config[5] && load)check(Number(get(config[5]).value)===132,'displayed score tempo differs');
  const scale='az.ayriliq-symbtr53';
  const expected=[[0,31],[0,13,31],[22,53],[31,48,62],[0,17,31]]
    .map(chord=>chord.map(koma=>57+12*koma/53));
  const checkNotes=chords=>{
    check(Array.isArray(chords) && chords.length===5,'five saved assignments were not retained');
    chords.forEach((notes,pad)=>{
      check(Array.isArray(notes) && notes.length===expected[pad].length,'voice count differs on pad '+(pad+1));
      notes.forEach((pitch,voice)=>check(Number.isFinite(pitch) && Math.abs(pitch-expected[pad][voice])<1e-7,
        'score pitch changed on pad '+(pad+1)+', voice '+(voice+1)+': '+pitch));
    });
  };
  const saved=key=>JSON.parse(localStorage.getItem(key));
  if(kind==='piano') {
    const state=saved('tihulu-scale-piano-v1');
    check(state.songId==='ayriliq' && state.scale===scale && state.tonic===57,'saved song and keyboard scale disagree');
    check(get('scale').value===scale && get('tonic').value==='57','keyboard did not restore the score tuning');
    check(get('songPads').children.length===5,'song pads did not restore');
    const labels=[...get('songPads').querySelectorAll('small')].map(node=>node.textContent).join(' ');
    check(labels.includes('−15.094') && labels.includes('−13.208'),'song pads do not display the C-sharp and G-sharp offsets');
    for(const [pitchClass,cents] of [[1,'−15.094'],[8,'−13.208']]) {
      // Arrange windows can leave the keyboard at its one-octave layout.
      const key=[...get('keys').children].find(button=>Number(button.dataset.note)%12===pitchClass);
      check(key?.getAttribute('aria-label').includes(cents),
        'keyboard cents differ from the song: '+(key?.getAttribute('aria-label') ?? 'missing pitch class '+pitchClass));
    }
  } else if(kind==='pocket') {
    const state=saved('tihulu-pocket-instrument-v1');
    check(state.scale===scale && state.activeBank.scale===scale && state.activeBank.tonic===57,'saved pad scale differs');
    check(get('scale').value===scale,'rendered chord bank did not restore the score scale');
    checkNotes(expected.map((_,index)=>state.activeBank.pads[index]?.notes));
    // The normal pad editor reads the active performance bank after reload.
    get('pad-edit').click();
    for(const [pad,cents] of [[4,-15.09],[3,-13.21]]) {
      set('pad-slot',String(pad));
      const inputs=[...get('voice-rows').querySelectorAll('input')].map(field=>Number(field.value));
      check(inputs.includes(cents),'pad editor lost the displayed offset '+cents);
    }
    get('pad-editor-close').click();
  } else if(kind==='gamepad') {
    const state=saved('tihulu-gamepad-studio-v1'),player=state.players[state.selected];
    check(player.worldBank.scale===scale && player.worldBank.tonic===57,'saved player tuning differs');
    check(get('world-scale').value===scale,'rendered player bank did not restore the score scale');
    checkNotes(expected.map((_,index)=>player.buttons[index]?.notes));
    for(const [pad,pitch] of [[4,expected[4][1]],[3,expected[3][1]]])
      check(document.querySelector('[data-pad="'+pad+'"] .pad-bottom')?.textContent.includes(String(Number(pitch.toFixed(4)))),
        'visible player assignment rounded the score pitch on pad '+(pad+1));
  } else {
    const state=saved('tihulu.handStudio.fingerBank.v1');
    check(state.scale===scale && state.root===57 && state.bank==='custom','saved finger-bank tuning differs');
    check(get('scale').value===scale,'rendered finger bank did not restore the score scale');
    checkNotes(state.definitions.map(chord=>chord.notes.map(note=>note.midi+note.cents/100)));
    const cents=[...document.querySelectorAll('input[aria-label$=" cents"]')].map(field=>Number(field.value));
    for(const pitch of [expected[4][1],expected[3][1]])
      check(cents.some(value=>Math.abs(value-(pitch-Math.round(pitch))*100)<1e-6),'finger editor lost a contextual sharp offset');
  }
  return true;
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
    verifyScaleCatalog(bank.catalog);
    assert.deepEqual(bank.banks,['all',...Object.keys(bankIDs)]);
    assert.deepEqual(bank.all,Object.values(bankIDs).flat());
    assert.deepEqual(bank.filtered,bankIDs);
    assert.equal(bank.chords.length,108);assert.equal(new Set(bank.chords).size,108);
    assert.ok(['','felt-piano','felt-grand','bouzouki','bouzouki-warm','kalimba','kalimba-bright','kanun-sampled','tulum']
      .every(id=>bank.chords.includes(id)),'Chord colors and keyboard choices coexist');
    assert.equal(bank.saved.chordInstrument,'kaval');
    assert.equal(bank.saved.preset,bank.selected);assert.equal(bank.saved.soundBank,'mallets');
    assert.equal(bank.disabled,true);
    for(const [id,level] of Object.entries(bank.levels))assert.ok(level.rms>.0001&&level.peak<1,'audible bundled '+id);
  }
  const reloadScale=async(group,id)=>{
    checkpoint('Scale saved sound after reload: '+id);
    const pianoReloaded=new Promise(resolve=>piano.once('did-finish-load',resolve));
    piano.reload();await pianoReloaded;
    assert.equal(await piano.executeJavaScript("document.getElementById('soundBank').value"),group);
    assert.equal(await piano.executeJavaScript("document.getElementById('preset').value"),id);
    assert.equal(await piano.executeJavaScript("document.getElementById('preset').value===JSON.parse(localStorage.getItem('tihulu-scale-piano-v1')).preset"),true);
  };
  await reloadScale('mallets','celesta');
  for(const [label,surface] of [['dedicated',piano],['Stage',pianoFrame]]){
    checkpoint('Scale search, preview and favorite in '+label);
    const choice=await surface.executeJavaScript('('+checkScaleFinder+')()',true);
    assert.equal(choice.preset,'cumbus');assert.equal(choice.soundBank,'turkish');assert.equal(choice.chordInstrument,'kaval');
  }
  await reloadScale('turkish','cumbus');
  assert.equal(await piano.executeJavaScript("JSON.parse(localStorage.getItem('tihulu-scale-piano-v1')).favoriteSounds.includes('cumbus')"),true);
  console.log('Scale Piano: 96 sounds, 14 banks, 50 previous IDs, search, favorites, MIDI routing and audio in dedicated window and Stage passed.');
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
  const gamepadFrame = instruments.find(frame => new URL(frame.url).pathname === '/gamepad-studio/');
  checkpoint('Gamepad note and chord banks');
  for(const surface of [gamepad,gamepadFrame]){
    assert.deepEqual(await surface.executeJavaScript('('+checkSharedPads+')(true)',true),['kaval','kalimba-bright']);
  }
  const {quiet:pulse,maximum}=await gamepad.executeJavaScript('('+playControllerKicks+')()',true);
  assert.equal(pulse.type,'dual-rumble');
  assert.equal(pulse.duration,94);
  assert.ok(Math.abs(pulse.strongMagnitude-.165039370)<1e-8,'Velocity 1 at 80% gain should drive the kick motor at 16.50%');
  assert.equal(maximum.type,'dual-rumble');
  assert.equal(maximum.duration,106);
  assert.equal(maximum.strongMagnitude,1);
  assert.ok(Math.abs(maximum.weakMagnitude-.6)<1e-8,'Maximum kick should drive the second motor at 60%');
  assert.equal(await gamepad.executeJavaScript(loadZombie), 83);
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
  checkpoint('Pocket chord, arpeggio and bass banks');
  for(const surface of [pocket,pocketFrame]){
    assert.deepEqual(await surface.executeJavaScript('('+checkSharedPads+')(false)',true),['kaval','kalimba-bright','tulum']);
  }
  // The custom desktop protocol must serve all three lazy QR dependencies,
  // including when Pocket runs inside Stage. No camera or network is required.
  const checkOfflinePairing = frame => frame.executeJavaScript(`(async () => {
    const required = ['peer-scan','peer-image','peer-image-file','peer-manual','peer-paste','peer-accept'];
    if (!required.every(id => document.getElementById(id))) return false;
    const codec = await import('./pairing-qr.js');
    const signal = 'TM1.O.' + 'a'.repeat(24) + '.' + btoa(['v=0','s=-','t=0 0',''].join(String.fromCharCode(13,10))).replace(/=/g,'');
    const link = await codec.pairingLink(signal);
    const canvas = document.createElement('canvas');
    await codec.drawPairingQR(canvas,link);
    const read = await codec.decodeQRImage(canvas);
    return read === link && await codec.readPairingCode(read) === signal;
  })()`);
  assert.ok(await checkOfflinePairing(pocket));
  assert.ok(await checkOfflinePairing(pocketFrame));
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
  // Use the normal dialogs and shared project origin in standalone windows and
  // in every Performance Studio frame. The importer stays offline in this check.
  const library=(frame,kind,id)=>frame.executeJavaScript('('+checkSongLibrary+')('+JSON.stringify(kind)+','+JSON.stringify(id??null)+')',true);
  const importedID=await library(piano,'piano');
  for(const [kind,contents] of [['gamepad',gamepad],['pocket',pocket],['hand',hand]]) {
    assert.equal(await library(contents,kind,importedID),importedID);
  }
  for(const [kind,pathname] of [['gamepad','/gamepad-studio/'],['pocket','/mobile-studio/'],['hand','/camera/'],['piano','/scale-piano/']]) {
    const frame=instruments.find(item=>new URL(item.url).pathname===pathname);
    assert.equal(await library(frame,kind,importedID),importedID);
  }
  assert.equal(await stage.executeJavaScript("Number(document.getElementById('session-bpm').value)"),83);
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
  checkpoint('German Scale sound search');
  for(const surface of [(await find('/scale-piano/')).webContents,pianoFrame]){
    const result=await surface.executeJavaScript('('+checkGermanScaleFinder+')()',true);
    assert.deepEqual(result,{label:'Spieluhr',preview:'Anhören · Spieluhr',unchanged:true});
  }
  assert.equal(await hand.executeJavaScript("smokeStream.getVideoTracks()[0].readyState"),'live');
  await hand.executeJavaScript("smokeStream.getTracks().forEach(t=>t.stop())");
  // Reload after the background-camera check, so its intentionally live stream
  // is not destroyed before that separate assertion. The restored Piano window
  // is looked up again because the layout exercise replaced its WebContents.
  await call('language','en');
  for(const [kind,pathname] of [['piano','/scale-piano/'],['pocket','/mobile-studio/'],['gamepad','/gamepad-studio/'],['hand','/camera/']]) {
    const contents=BrowserWindow.getAllWindows().find(window=>window.webContents.getURL()==='tihulu://studio'+pathname)?.webContents;
    assert.ok(contents,'Dedicated Ayriliq instrument '+kind);
    const probe=load=>contents.executeJavaScript('('+checkAyriliq+')('+JSON.stringify(kind)+','+load+')',true);
    assert.ok(await probe(true),'Factory Ayriliq loads its score tuning in '+kind);
    const reloaded=new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>reject(Error('Ayriliq reload timed out in '+kind)),10000);
      contents.once('did-finish-load',()=>{clearTimeout(timer);resolve();});
    });
    contents.reload();await reloaded;
    assert.ok(await probe(false),'Factory Ayriliq retains its exact cents after '+kind+' reload');
  }
  console.log('Ayriliq source-derived pitches, contextual C-sharp/G-sharp cents and reload passed in all four instruments.');
  assert.deepEqual(errors,[]);
  console.log('Eight concurrent windows, Air Drums kits, safe Stage links, MIDI/preset panels, shared song imports/search, exact tuning, reference tempos, layout restore, three languages, Pocket routing and background camera passed.');
  app.exit(0);
}).catch(error=>{console.error('Desktop smoke failed during '+phase,error);app.exit(1);});
app.on('quit',()=>{try{fs.rmSync(profile,{recursive:true,force:true});}catch{}});
