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

// Exercise the packaged QR codec and Chromium's Web Crypto on tihulu://studio.
// Only the relay is simulated. No invitation, key or MIDI leaves this test.
async function checkPocketPairing() {
  const check=(ok,detail)=>{if(!ok)throw Error('Pocket pairing: '+detail);};
  const get=id=>document.getElementById(id);
  const backup=get('peer-backup');
  check(get('peer-quick') && !backup.open && !backup.contains(get('peer-quick')) &&
    backup.contains(get('peer-offer')),'one scan must be the primary action');
  const required=['peer-scan','peer-image','peer-image-file','peer-manual','peer-paste','peer-accept',
    'peer-bank','peer-internet','peer-monitor','peer-bank-name'];
  check(required.every(get),'missing Wi-Fi, Internet or bank controls');
  check(get('peer-bank').checked && !get('receiver-output').value,'the sound bank must work without MIDI');
  check(isSecureContext && crypto.subtle && typeof WebSocket==='function','secure APIs are unavailable');
  const codec=await import('./pairing-qr.js');
  const auto=await import('./pairing-auto.js');
  const offer='TM1.O.'+'a'.repeat(24)+'.'+btoa('v=0\r\ns=-\r\nt=0 0\r\n').replace(/=/g,'');
  const answer=offer.replace('TM1.O.','TM1.A.');
  const link=await codec.pairingLink(offer);
  check(link.startsWith(codec.PUBLIC_POCKET_URL+'#pair=TQ1.'),'the phone needs a public HTTPS link');
  const canvas=document.createElement('canvas');
  await codec.drawPairingQR(canvas,link);
  const read=await codec.decodeQRImage(canvas);
  check(read===link && await codec.readPairingCode(read)===offer,'offline QR round trip');
  let socket,topic,accepted,closed=false;
  const env={
    crypto,isSecureContext,setTimeout:window.setTimeout.bind(window),clearTimeout:window.clearTimeout.bind(window),
    WebSocket:class {
      constructor(address) {
        const url=new URL(address);
        topic=url.pathname.split('/')[1];
        check(url.origin==='wss://ntfy.sh' && url.pathname==='/'+topic+'/ws','unexpected subscription');
        socket=this;
        queueMicrotask(()=>this.onmessage({data:JSON.stringify({event:'open',topic})}));
      }
      close(){closed=true;}
    },
    async fetch(address,{method,body}) {
      const url=new URL(address);
      check(method==='POST' && url.origin==='https://ntfy.sh' && url.pathname==='/'+topic &&
        url.searchParams.get('cache')==='no' && url.searchParams.get('firebase')==='no','unexpected reply route');
      check(body.startsWith('TA1.') && !body.includes(answer),'reply must be encrypted');
      await socket.onmessage({data:JSON.stringify({event:'message',topic,message:body})});
      return {ok:true};
    },
  };
  const controller=new AbortController(),signal=controller.signal;
  try {
    const {ticket}=await auto.createAutoInvite(offer,{env,signal,onAnswer:value=>{accepted=value;},
      onFailure:reason=>{throw Error('Relay failed: '+reason);}});
    await codec.drawPairingQR(canvas,link+'&auto='+ticket);
    const scanned=await codec.decodeQRImage(canvas);
    check(auto.readAutoTicket(scanned)===ticket,'ticket was lost in the QR');
    await auto.sendAutoReply(await codec.readPairingCode(scanned),answer,auto.readAutoTicket(scanned),{env,signal});
    check(accepted===answer && closed,'reply must decrypt and close the subscription');
  } finally {controller.abort();}
  return true;
}

// Two isolated Pocket engines on the packaged origin. The simulated MQTT
// transport forwards only the encrypted wire frames and never leaves the test.
async function checkInternetSound() {
  const check=(v,message)=>{if(!v)throw Error('Internet QR: '+message);};
  const [network,codec,{PeerSound},{MusicEngine},{MidiPeer}]=await Promise.all([
    import('./pairing-internet.js'),import('./pairing-qr.js'),import('./peer-sound.js'),import('./music.js'),import('./peer.js'),
  ]);
  const sockets=new Set(),failures=[];
  const env={
    crypto,isSecureContext,setTimeout:window.setTimeout.bind(window),clearTimeout:window.clearTimeout.bind(window),
    setInterval:window.setInterval.bind(window),clearInterval:window.clearInterval.bind(window),
    WebSocket:class {
      readyState=1; bufferedAmount=0;
      constructor(url,protocol) {
        check(url==='wss://broker.emqx.io:8084/mqtt' && protocol==='mqtt','unexpected endpoint');
        sockets.add(this);queueMicrotask(()=>this.onopen?.());
      }
      deliver(bytes){queueMicrotask(()=>this.onmessage?.({data:Uint8Array.from(bytes).buffer}));}
      send(bytes) {
        if(bytes[0]===16)return this.deliver([32,2,0,0]);
        if(bytes[0]===130)return this.deliver([144,3,0,1,0]);
        if(bytes[0]===192)return this.deliver([208,0]);
        check(bytes[0]===48,'unexpected MQTT publish flags');
        const wire=new TextDecoder().decode(bytes);
        check(!['felt-piano','bouzouki','selpe-baglama','chords','TI1.'].some(token=>wire.includes(token)),'unencrypted performance data');
        for(const socket of sockets)if(socket!==this)socket.deliver(bytes);
      }
      close(){sockets.delete(this);}
    },
  };
  const wait=async(condition,detail)=>{
    for(let n=0;n<200;n++) {
      check(!failures.length,failures[0]);
      if(condition())return;
      await new Promise(resolve=>setTimeout(resolve,15));
    }
    throw Error('Internet QR timeout: '+detail);
  };
  const computer=new MusicEngine(),phone=new MusicEngine();
  const receiver=new PeerSound(computer),sender=new PeerSound(phone);
  const opts={env,onState:state=>{if(state==='failed')failures.push(state);}};
  const host=new MidiPeer({...opts,onSound:data=>receiver.receive(data),onClose:()=>receiver.close()});
  const client=new MidiPeer({...opts,onBank:enabled=>sender.sendTo(enabled?event=>client.sendSound(event):null)});
  try {
    check(await receiver.start() && await phone.start(),'Web Audio is unavailable');
    host.setBank(true);
    const invite=await host.internet();
    const canvas=document.createElement('canvas');
    await codec.drawPairingQR(canvas,network.internetLink(invite));
    const link=await codec.decodeQRImage(canvas);
    check(link?.startsWith(codec.PUBLIC_POCKET_URL+'#internet='),'expected a public mobile link');
    const ticket=network.readInternetTicket(link);
    check(ticket===invite,'invalid QR');
    await client.internet(ticket);
    await wait(()=>host.state==='connected' && client.state==='connected' && receiver.current,'connection and sound bank');
    sender.setMonitor(false);
    const pitches=[60.125,63.875,67];
    const held=()=>[...computer.remoteAudio._players[0].keys.values()];
    const matches=patch=>receiver.current?.id===patch && held().length===3 &&
      held().every(voice=>voice.sound.id===patch && pitches.includes(voice.note));
    phone.setPartSound('chords','felt-piano');
    phone.chordOn('desktop-qr',pitches);
    await wait(()=>matches('felt-piano') && computer.remoteAudio.getLevel()>0,'receiver sound');
    phone.setPartSound('chords','bouzouki');
    await wait(()=>matches('bouzouki'),'change held instrument');
    phone.setPartSound('chords','selpe-baglama');
    await wait(()=>matches('selpe-baglama'),'new desktop voice kept all three microtonal pitches');
    phone.chordOff('desktop-qr');
    await wait(()=>!held().length,'note release');
    phone.chordOn('disconnect-test',[61.25]);
    await wait(()=>held().length===1,'held note before disconnect');
    client.close();
    await wait(()=>host.state==='closed' && !receiver.activeVoiceCount && !computer.remoteAudio,'disconnect');
  } finally {
    client.close();host.close();sender.close();receiver.close();
    phone.panic();phone.seq.stop();
    await phone.audio.context?.close();
  }
  return true;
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
    for(const field of ['drum-kit-select','kit-select']) {
      const kits=new Set(Array.from(get(field).options,o=>o.value));
      if(!kits.has('kasik') || !kits.has('glitch'))throw Error('Missing Gamepad drum banks in '+field);
    }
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
  const styles=new Set([...get('penKitSound').options].map(option=>option.value));
  if(styles.size<20)throw Error('Air Drums kit bank is incomplete');
  for(const style of ['studio','house','jazz','hand','brushes','analog808','darbuka','davul','bendir','samba']) {
    if(!styles.has(style))throw Error('Missing Air Drums kit: '+style);
  }
  change('penSurface','kit');change('penKitSound','darbuka');get('penEdit').click();change('zoneChoice','snare');
  if(new Set([...get('zoneSound').options].map(option=>option.value)).size<80)
    throw Error('Air Drums percussion library is incomplete');
  change('zoneLevel','50');
  get('drumDynamics').open=true;change('drumCurve','fixed');change('drumFixedVelocity','100','input');
  change('sensitivity','6');change('motionResponse','quiet');
  get('penPresetLibrary').open=true;get('penKitName').value='Electron rehearsal';get('savePenKit').click();
  // Loading a named kit must restore its mix and enter silent edit mode.
  change('zoneLevel','120');change('penKitSound','studio');get('loadPenKit').click();
  const loaded={level:get('zoneLevel').value,editing:get('penEdit').getAttribute('aria-pressed'),
    kit:get('penKitSound').value,sound:get('zoneSound').value,kick:document.querySelector('#pads .pad').dataset.sound};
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

async function playHandChord() {
  const get=id=>document.getElementById(id);
  const change=(id,value,type='change')=>{
    get(id).value=value;get(id).dispatchEvent(new Event(type,{bubbles:true}));
  };
  if(!get('freeAssignments') || !get('freeValue') || !get('freeApply'))
    throw Error('Hand note and chord assignment controls are missing');
  const voices=new Set([...get('tone').options].map(option=>option.value));
  if(voices.size<142 || get('tone').querySelectorAll('optgroup').length<15)
    throw Error('Hand sound bank is incomplete');
  if(new Set([...get('accompanimentKit').options].map(option=>option.value)).size<22)
    throw Error('Hand drum kit bank is incomplete');
  for(const id of ['triangle','sine','sawtooth','baglama','kanun','ney','grand-piano','warm-pad']) {
    if(!voices.has(id))throw Error('Hand instrument missing: '+id);
  }
  change('toneSearch','kanun','input');
  const result=get('toneMatches').querySelector('button[data-tone="kanun"]');
  if(!result || get('toneMatches').hidden)throw Error('Hand sound search did not find Kanun');
  result.click();
  change('accompanimentKit','darbuka');
  if(get('tone').value!=='kanun' || get('previewChord').disabled)throw Error('Cannot preview the selected Hand sound');
  // Tap the final output in parallel. A mounted picker and a successful click
  // alone would not catch a bundled voice that silently fails to sound.
  const connect=AudioNode.prototype.connect,meters=[];
  AudioNode.prototype.connect=function(destination,...args) {
    const result=connect.call(this,destination,...args);
    if(destination===this.context.destination) {
      const meter=this.context.createAnalyser();
      connect.call(this,meter);meters.push(meter);
    }
    return result;
  };
  let heard=false,chord=false;
  try {
    get('previewChord').click();
    const samples=new Float32Array(2048);
    for(let n=0;n<200;n++) {
      await new Promise(resolve=>setTimeout(resolve,25));
      for(const meter of meters) {
        meter.getFloatTimeDomainData(samples);
        if(samples.some(value=>Math.abs(value)>0.0001))heard=true;
      }
      if(get('tonePreviewNotes').textContent.includes(' · '))chord=true;
      if(heard && chord && !get('start').disabled && !get('previewChord').disabled)return true;
    }
    throw Error(!heard?'Hand chord preview was silent':!chord?'Hand preview lacked a chord':'Hand chord did not release');
  } finally {
    AudioNode.prototype.connect=connect;
    for(const meter of meters)meter.disconnect();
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
  // The ordered pads begin with chord 2, the D and C passing tones and
  // chord 4. The original palette (including C sharp) remains on Scale Piano.
  // SymbTr buselik--turku--semai--fikrimden_geceler-- rows 697–725.
  const expected=[[0,13,31],[22],[0,13,31],[31,48,62],[13]]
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
    for(const [pad,cents] of [[4,-5.66],[1,-1.89],[3,-13.21]]) {
      set('pad-slot',String(pad));
      const inputs=[...get('voice-rows').querySelectorAll('input')].map(field=>Number(field.value));
      check(inputs.includes(cents),'pad editor lost the displayed offset '+cents);
    }
    get('pad-editor-close').click();
  } else if(kind==='gamepad') {
    const state=saved('tihulu-gamepad-studio-v1'),player=state.players[state.selected];
    check(player.worldBank.scale===scale && player.worldBank.tonic===57,'saved player tuning differs');
    check(get('world-scale').value===scale,'rendered player bank did not restore the score scale');
    checkNotes(expected.map((_,index)=>player.buttons[index]?.type==='note'?[player.buttons[index].note]:player.buttons[index]?.notes));
    for(const [pad,pitch] of [[4,expected[4][0]],[1,expected[1][0]],[3,expected[3][1]]])
      check(document.querySelector('[data-pad="'+pad+'"] .pad-bottom')?.textContent.includes(String(Number(pitch.toFixed(4)))),
        'visible player assignment rounded the score pitch on pad '+(pad+1));
  } else {
    const state=saved('tihulu.handStudio.fingerBank.v1');
    check(get('tone').value==='kanun' && localStorage.getItem('tihulu.handStudio.tone.v1')==='kanun',
      'song load or reload lost the selected Hand instrument');
    check(get('accompanimentKit').value==='darbuka' && saved('tihulu.handStudio.accompaniment.v1')?.kit==='darbuka',
      'song load or reload lost the selected accompaniment kit');
    check(state.scale===scale && state.root===57 && state.bank==='custom','saved finger-bank tuning differs');
    check(get('scale').value===scale,'rendered finger bank did not restore the score scale');
    checkNotes(state.definitions.map(chord=>chord.notes.map(note=>note.midi+note.cents/100)));
    const cents=[...document.querySelectorAll('input[aria-label$=" cents"]')].map(field=>Number(field.value));
    for(const pitch of [expected[4][0],expected[1][0],expected[3][1]])
      check(cents.some(value=>Math.abs(value-(pitch-Math.round(pitch))*100)<1e-6),'finger editor lost a score pitch offset');
  }
  return true;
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
  assert.deepEqual(drumResult.loaded,{level:'50',editing:'true',kit:'darbuka',sound:'darbukaTek',kick:'darbukaDum'});
  assert.equal(drumResult.muted,'0');assert.equal(drumResult.hits,'1');assert.equal(drumResult.velocity,50);
  assert.equal(drumResult.kit.name,'Electron rehearsal');
  assert.equal(drumResult.kit.kit.voicing,'darbuka');
  assert.deepEqual(drumResult.kit.kit.mixer.snare,{gain:.5,muted:false});
  assert.deepEqual(drumResult.feel,{curve:'fixed',fixed:100,sensitivity:6,response:'quiet'});
  const reloaded=new Promise(resolve=>drums.once('did-finish-load',resolve));
  drums.reload();await reloaded;
  assert.deepEqual(await drums.executeJavaScript(`(() => {
    const restoredSound=document.getElementById('penKitSound').value;
    document.getElementById('penEdit').click();
    const piece=document.getElementById('zoneChoice');piece.value='snare';piece.dispatchEvent(new Event('change'));
    const kits=document.getElementById('savedPenKit');kits.value='0';document.getElementById('loadPenKit').click();
    return {restoredSound,stroke:document.getElementById('zoneSound').value,
      name:document.getElementById('penKitName').value,count:kits.options.length,
      level:document.getElementById('zoneLevel').value,curve:document.getElementById('drumCurve').value,
      fixed:document.getElementById('drumFixedVelocity').value,response:document.getElementById('motionResponse').value};
  })()`),{restoredSound:'darbuka',stroke:'darbukaTek',name:'Electron rehearsal',count:2,level:'50',curve:'fixed',fixed:'100',response:'quiet'});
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
  const setup=(await find('/connect/index.html')).webContents;
  assert.ok(await setup.executeJavaScript(`(() => {
    const get=id=>document.getElementById(id);
    if(!get('phone').hidden)return false;
    get('tab-ble').click();
    if(get('phone').hidden || !get('phone-url').value.endsWith('#daw-pairing'))return false;
    get('tab-wifi').click();
    get('open').click();
    return get('phone').hidden;
  })()`,true),'Only Bluetooth shows a static launcher QR');
  assert.ok(await pocket.executeJavaScript(`(async () => {
    for(let n=0;n<100;n++) {
      if(document.getElementById('mixer').open && document.getElementById('pairing').open) {
        const visible=document.getElementById('peer-quick').getClientRects().length>0;
        document.getElementById('mixer-close').click();
        return visible;
      }
      await new Promise(resolve=>setTimeout(resolve,20));
    }
    return false;
  })()`),'Wi-Fi setup must open the receiving Mixer directly');
  assert.ok(await setup.executeJavaScript(`(() => {
    const get=id=>document.getElementById(id);
    get('tab-internet').click();
    if(!get('phone').hidden || !get('route').textContent.includes('EMQX'))return false;
    get('open').click();
    return true;
  })()`,true),'Internet QR explains relay usage and issues no static invitation');
  assert.ok(await pocket.executeJavaScript(`(async () => {
    for(let n=0;n<100;n++) {
      if(document.getElementById('mixer').open && document.activeElement?.id==='peer-internet') {
        const idle=document.getElementById('peer-close').disabled && document.getElementById('peer-qr-card').hidden;
        document.getElementById('mixer-close').click();
        return idle;
      }
      await new Promise(resolve=>setTimeout(resolve,20));
    }
    return false;
  })()`),'Opening Internet QR focuses its button without starting a connection');
  for(const frame of [pocket,pocketFrame]) {
    assert.ok(await frame.executeJavaScript('('+checkPocketPairing+')()'));
    assert.ok(await frame.executeJavaScript('('+checkInternetSound+')()',true));
  }
  console.log('Pocket and Stage passed one-scan encrypted replies using a simulated relay and offline QR round trips.');
  console.log('Pocket and Stage passed Internet QR with simulated MQTT, live sound-bank switching and microtonal note release.');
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
  // Both renderers must actually show the bank. Hand loads revisioned URLs,
  // while Pocket and Gamepad share the same modeled instrument definitions.
  const banks={pocket:['#chord-sound',154],controller:['[data-field="noteSound"]',154],
    hand:['#tone',142],scale:['#preset',140]};
  for(const [pathname,id] of [['/mobile-studio/','pocket'],['/gamepad-studio/','controller'],['/camera/','hand'],['/scale-piano/','scale']]) {
    const dedicated=BrowserWindow.getAllWindows().find(w=>w.webContents.getURL()==='tihulu://studio'+pathname)?.webContents;
    assert.ok(dedicated,'Dedicated '+id+' window');
    assert.ok(await checkPresetPanel(dedicated,'Desktop '+id),'Saved panel mode in dedicated '+id);
    const embedded=instruments.find(frame=>new URL(frame.url).pathname===pathname);
    assert.ok(await checkPresetPanel(embedded,'Stage '+id),'Saved panel mode in embedded '+id);
    const [selector,minimum]=banks[id];
    for(const [host,frame] of [['Desktop',dedicated],['Stage',embedded]]) {
      // Stage can open Pocket on a non-pitched surface. Mount the actual
      // chord tab before inspecting its lazily populated select.
      const voices=await frame.executeJavaScript(`(() => {
        const studio=${JSON.stringify(id)}, selector=${JSON.stringify(selector)};
        if(studio==='pocket')document.querySelector('[data-tab="chords"]').click();
        if(studio==='controller'&&!document.querySelector(selector))
          document.querySelector('[data-select-player="3"]').click();
        if(studio==='scale'){
          const bank=document.getElementById('soundBank');
          if(bank.value!=='all'){bank.value='all';bank.dispatchEvent(new Event('change',{bubbles:true}));}
        }
        return Array.from(document.querySelector(selector).options,o=>o.value).filter(Boolean);
      })()`,true);
      assert.equal(new Set(voices).size,voices.length,host+' '+id+' duplicate sound ID');
      assert.ok(voices.length>=minimum && voices.includes('selpe-baglama'),host+' '+id+' sound bank incomplete: '+voices.length+' options, first '+voices.slice(0,4));
    }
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
  const piano=(await find('/scale-piano/')).webContents;
  // Decode the packaged recordings through tihulu://studio. This catches
  // a missing binary or a broken custom protocol before producing installers.
  await piano.executeJavaScript(`(async()=>{
    const {warmInstrument,studioSample,studioEnabled}=await import('../shared/studio-bank.mjs');
    const {prepareDrumRoom,drumTake}=await import('../shared/drum-room.mjs');
    const ctx=new OfflineAudioContext(1,44100,44100);
    if(!studioEnabled())throw Error('Studio sounds must be the initial bank');
    for(const id of ['grand-piano','baglama','kanun']){
      if(!await warmInstrument(ctx,id,62,86)||!studioSample(ctx,id,62,86)?.buffer?.length)
        throw Error('Could not decode the offline '+id+' recording.');
    }
    await prepareDrumRoom(ctx);
    for(const n of [36,38,42,46,51])if(!drumTake(ctx,n,.8)?.source?.buffer?.length)
      throw Error('Missing recorded drum '+n);
  })()`,true);
  console.log('Offline piano, bağlama, kanun and acoustic kit recordings decoded through the desktop protocol.');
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
  for (const [language, pitchLabel, connectLabel] of [['tr','Perde bükme','Telefon bağla'], ['de','Pitchbend','Telefon verbinden'], ['en','Pitch bend','Connect phone'], ['de','Pitchbend','Telefon verbinden']]) {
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
    const internetLabel={tr:'İnternet QR',de:'Internet-QR',en:'Internet QR'}[language];
    const bankLabel={tr:'ses bankası',de:'Klangbank',en:'sound bank'}[language];
    const localized=await Promise.all([pocket,pocketFrame].map(frame=>frame.executeJavaScript(`(async () => {
      for(let n=0;n<100;n++) {
        if(document.getElementById('peer-quick').textContent.trim()===${JSON.stringify(connectLabel)} &&
           document.getElementById('peer-internet').textContent.includes(${JSON.stringify(internetLabel)}) &&
           document.querySelector('[data-qr-t="bank"]').textContent.includes(${JSON.stringify(bankLabel)}))return true;
        await new Promise(resolve=>setTimeout(resolve,20));
      }
      return false;
    })()`)));
    assert.deepEqual(localized,[true,true],'Pocket and Stage pairing follow desktop language '+language);
    const searchLabel={tr:'Enstrüman ara',de:'Instrumente suchen',en:'Search instruments'}[language];
    assert.equal(await hand.executeJavaScript("document.getElementById('toneSearch').placeholder"),searchLabel,
      'Hand instrument search follows desktop language '+language);
  }
  assert.equal((await call('state')).language,'de');
  assert.equal(await hand.executeJavaScript("smokeStream.getVideoTracks()[0].readyState"),'live');
  await hand.executeJavaScript("smokeStream.getTracks().forEach(t=>t.stop())");
  // Reload after the background-camera check, so its intentionally live stream
  // is not destroyed before that separate assertion. The restored Piano window
  // is looked up again because the layout exercise replaced its WebContents.
  await call('language','en');
  assert.ok(await hand.executeJavaScript('('+playHandChord+')()',true));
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
  console.log('Hand kanun chord audio, accompaniment, Air Drums darbuka assignments and reload passed.');
  console.log('Ayriliq source-derived pitches, contextual C-sharp/G-sharp cents and reload passed in all four instruments.');
  assert.deepEqual(errors,[]);
  console.log('Eight concurrent windows, Air Drums kits, safe Stage links, MIDI/preset panels, shared song imports/search, exact tuning, reference tempos, layout restore, three languages, Pocket routing and background camera passed.');
  app.exit(0);
}).catch(error=>{console.error(error);app.exit(1);});
app.on('quit',()=>{try{fs.rmSync(profile,{recursive:true,force:true});}catch{}});
