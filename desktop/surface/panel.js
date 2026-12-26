// SPDX-License-Identifier: AGPL-3.0-or-later
'use strict';
(()=>{
const $=id=>document.getElementById(id), api=window.macPanel;
const {tune,stripPoint,kits,clamp}=TouchNotes;
let lang=new URLSearchParams(location.search).get('lang')||'en';
const tr=s=>s.split('|')[['en','tr','de'].indexOf(lang)]||s.split('|')[0];
const names=['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'];
function note(p,short=false){
 const n=Math.round(p),d=Math.round((p-n)*1000)/10;
 return names[((n%12)+12)%12]+(Math.floor(n/12)-1)+(!d||short?'':(d>0?' +':' ')+d+'¢');
}
const roleLabels={off:'Off|Kapalı|Aus',keys:'Fretted|Perdeli|Mit Bünden',glide:'Scale glide|Dizide kaydır|Skalengleiten',fretless:'Fretless|Perdesiz|Bundlos',drums:'Drum pads|Davul padleri|Drumpads',helper:'MIDI Helper',
 pitch:'Pitch bend',mod:'Vibrato · CC1',expression:'Expression · CC11',sustain:'Sustain · CC64'};
const cc={off:roleLabels.off,expression:roleLabels.expression,mod:roleLabels.mod,pitch:roleLabels.pitch,sustain:roleLabels.sustain,wah:'Wah · CC4',filter:'Filter · CC74'};
const choices=(start,count,label=n=>String(n))=>Object.fromEntries(Array.from({length:count},(_,i)=>[i+start,label(i+start)]));
const voiceLabel=name=>[name.en,name.tr||name.en,name.de||name.en].join('|');
const voiceNames={triangle:'Warm|Sıcak|Warm',sine:'Pure|Saf|Klar',sawtooth:'Bright|Parlak|Hell'};
for(const tone of MacVoices.handTones)if(tone.kind!=='wave')voiceNames[tone.id]=voiceLabel(tone.name);
const options={
 background:{instruments:'Instruments + MIDI|Çalgılar + MIDI|Instrumente + MIDI',midi:'MIDI In only|Yalnızca MIDI girişi|Nur MIDI-Eingang',stop:'Stop|Durdur|Stoppen'},
 route:{audio:'Built-in|Dahili|Intern',midi:'MIDI',both:'Both|İkisi|Beides'},
 outputBendRange:{2:'±2 semitones|±2 yarım ses|±2 Halbtöne',12:'±12 semitones|±12 yarım ses|±12 Halbtöne'},
 voice:voiceNames,
 lid:cc,channel:choices(1,16)};
const mapOpts={root:choices(0,109,n=>note(n)),lower:choices(0,127,n=>note(n)),upper:choices(1,127,n=>note(n)),
 areaTarget:{off:cc.off,expression:cc.expression,sustain:cc.sustain},
 velocity:{area:'Contact area|Temas alanı|Kontaktfläche',y:'Height · Y|Yükseklik · Y|Höhe · Y',fixed:'Fixed|Sabit|Fest'},
 grid:{3:'3 × 3',4:'4 × 4',5:'5 × 5'},xTarget:cc,yTarget:cc};
const modes={auto:'Automatic|Otomatik|Automatisch',native:'Multitouch',window:'AppKit · window|AppKit · pencere|AppKit · Fenster'};
const optionsFor=selector=>[...document.querySelectorAll(selector)];
const nodes=optionsFor('[data-setting]'),maps=optionsFor('[data-map]'),buttons=optionsFor('[data-page]');
const views={map:'miniMap',trackpad:'surfaces',mouse:'surfaces',midi:'midiPanel',touchbar:'barPanel',lid:'lidPanel',dictation:'dictationPanel'};
const prefs='tihulu.surface.v1';
let strip,mini;
let view='map',armed=false,linked=false,pending=false,dev={},ports={inputs:[],outputs:[]},timers=[],ins=0,outs=0;
let source='auto',driver='native',windowRoute=true,windowSeen=false,barReady=false,barDriver='',angle=null,raf=0;
const fingers={trackpad:[],mouse:[]}, usedBar=new Map(), labels=()=>[...$('keys').children].map(n=>n.textContent);
const s={background:'instruments',voice:'grand-piano',route:'audio',volume:.5,lid:'off',low:70,high:120,invert:false,input:'',output:'tihulu-virtual-source',channel:1,outputBendRange:2,haptic:false,gain:.35,musicalHaptics:false};
let saved={};
try{saved=JSON.parse(localStorage.getItem(prefs)||'{}')||{};}catch{}
if(Object.hasOwn(views,saved.view))view=saved.view;
if(Object.hasOwn(modes,saved.source))source=saved.source;
for(const key of Object.keys(options))if(Object.hasOwn(options[key],saved[key])&&typeof saved[key]===typeof s[key])s[key]=saved[key];
for(const key of ['volume','gain'])if(Number.isFinite(saved[key])&&saved[key]>=0&&saved[key]<=1)s[key]=saved[key];
if(Number.isInteger(saved.low)&&Number.isInteger(saved.high)&&saved.low>=5&&saved.high<=175&&saved.high>saved.low){s.low=saved.low;s.high=saved.high;}
for(const key of ['invert','haptic'])s[key]=saved[key]===true;
s.hapticSources={};
for(const box of optionsFor('[data-feel]')){
 const id=box.dataset.feel;
 box.checked=s.hapticSources[id]=saved.hapticSources?.[id]!==false;
 box.onchange=()=>{s.hapticSources[id]=box.checked;apply();};
}
if(typeof saved.input==='string'&&/^(tihulu-haptic-in|-?\d{1,10})$/.test(saved.input))s.input=saved.input;
if(typeof saved.output==='string'&&/^-?\d{1,10}$/.test(saved.output))s.output=saved.output;
function defaults(id){
 const p={role:id==='trackpad'?'keys':'helper',root:60,scale:'classical.Major',lower:null,upper:null,
   velocity:'area',fixedVelocity:96,areaMax:1,areaTarget:'off',threshold:.55,vibrato:true,depth:50,rate:5.6,
   xTarget:'pitch',yTarget:'mod',tuning:{},grid:4,kits:{}};
 const a=saved.profiles?.[id]||{role:saved[id],root:saved.root,scale:saved.scale};
 if(Object.hasOwn(roleLabels,a.role))p.role=a.role;
 const scale=PocketScales.getScale(a.scale);
 if(scale)p.scale=scale.id;
 for(const k of Object.keys(mapOpts))if(Object.hasOwn(mapOpts[k],a[k])&&typeof p[k]===typeof a[k])p[k]=a[k];
 if(Number.isInteger(a.lower)&&Number.isInteger(a.upper)&&a.lower>=0&&a.upper<=127&&a.lower<a.upper){p.lower=a.lower;p.upper=a.upper;}
 for(const n of maps)if(n.type==='number'&&Number.isFinite(a[n.id])&&a[n.id]>=Number(n.min)&&a[n.id]<=Number(n.max))p[n.id]=a[n.id];
 if(typeof a.vibrato==='boolean')p.vibrato=a.vibrato;
 for(const [key,edits] of Object.entries(a.tuning||{}))if(PocketScales.getScale(key)&&edits&&typeof edits==='object')p.tuning[key]=edits;
 for(const n of [3,4,5])if(a.kits?.[n]?.length===n*n&&Array.isArray(a.kits[n])&&a.kits[n].every(v=>Number.isInteger(v)&&v>=0&&v<128))p.kits[n]=a.kits[n];
 if(p.xTarget===p.yTarget)p.xTarget='off';
 return p;
}
const profiles={trackpad:defaults('trackpad'),mouse:defaults('mouse')};
const store=()=>{try{localStorage.setItem(prefs,JSON.stringify({...s,profiles,source,view}));}catch{}};
const profile=id=>tune(profiles[id],PocketScales.getScale(profiles[id].scale));
function monitor(){
 $('monitor').textContent='MIDI In  '+ins+'     /     MIDI Out  '+outs;
 if(view==='midi')redraw();
}
function send(cmd){
 if(!armed)return;
 if(cmd.type==='midi'){outs++;monitor();}
 api.send(cmd);
}
const player=new SurfacePlayer(send);
MacVoices.installStudioSwitch($('voice'));
const tactile=window.createTactile({send,state:()=>({armed,dev,gain:s.gain}),onStart:()=>player.release('trackpad',true)});
function configure(){
 const trackpad=profile('trackpad'),mouse=profile('mouse');
 if(player.settings.root!==trackpad.root || JSON.stringify(player.barSteps)!==JSON.stringify(trackpad.steps))releaseKeys();
 player.configure({...s,profiles:{trackpad,mouse},root:trackpad.root,steps:trackpad.steps});
}
configure();
function notice(msg){$('notice').textContent=tr(msg);}
const diag={
 idle:'Standby|Beklemede|Bereit',
 ready:'Live|Canlı|Aktiv',
 waiting:'Waiting for touch|Dokunuş bekleniyor|Berührung erwartet',
 empty:'No touch devices returned|Dokunmatik aygıt bulunamadı|Keine Geräte gemeldet',
 framework:'Multitouch unavailable|Multitouch kullanılamıyor|Multitouch fehlt',
 symbols:'Driver unavailable|Sürücüye erişilemiyor|Treiber fehlt',
 permission:'Access denied|Erişim reddedildi|Zugriff verweigert',
 ambiguous:'Multiple devices match|Birden fazla aygıt eşleşiyor|Mehrdeutige Geräte',
 readError:'Read failed|Okuma hatası|Lesefehler',
 notFound:'No matching device|Eşleşen aygıt yok|Kein passendes Gerät'};
function light(id,ok,label){$(id).dataset.on=String(ok);$(id).textContent=tr(armed?label:diag.idle);}
function update(){
 $('arm').textContent=tr(armed?'Stop|Durdur|Stoppen':pending?'Connecting…|Bağlanıyor…|Verbinden…':'Start hardware|Donanımı başlat|Hardware starten');
 $('arm').setAttribute('aria-pressed',String(armed));$('arm').disabled=pending;
 $('scan').disabled=!armed;$('pulse').disabled=!armed||!dev.haptics;
 $('gain').disabled=armed&&!dev.musicalHaptics;
 $('manual').disabled=!!dev.lid||s.lid==='off';$('test').disabled=!armed&&s.route==='midi';
 const local=view==='trackpad'&&driver==='window',reason=dev[view+'Reason']||'notFound';
 const ok=local?windowSeen:reason==='ready';
 light('detected',ok,local?'AppKit · '+tr(ok?diag.ready:diag.waiting):diag[reason]||diag.notFound);
 light('motor',!!dev.haptics,dev.musicalHaptics?'Force Touch':dev.haptics?'Pulse only|Yalnızca vuruş|Nur Impuls':dev.actuator==='failed'?diag.readError:diag.notFound);
 light('lidStatus',!!dev.lid,dev.lid?diag.ready:dev.lidReason==='waiting'?'Waiting for angle|Açı bekleniyor|Warte auf Winkel':diag[dev.lidReason]||diag.notFound);
 $('lidWhy').textContent=armed&&!dev.lid?tr('No valid angle yet. Use the manual pedal below.|Henüz geçerli bir açı okunmadı. Alttaki elle kontrolü kullanabilirsin.|Noch kein Winkel. Nutze das manuelle Pedal.'):'';
 $('driver').textContent=!armed?'':local?tr('Keep the pointer in this window. AppKit supplies position only.|İmleci bu pencerede tut. AppKit yalnızca konumu verir.|Zeiger im Fenster lassen. AppKit liefert nur Positionen.'):
 !dev[view]?tr('Check the connection and rescan. Devices found|Bağlantıyı kontrol edip yeniden tara. Bulunan aygıt|Verbindung prüfen und neu suchen. Geräte')+' · '+(dev.deviceCount??0):
 reason==='waiting'&&view==='trackpad'?tr('Touch the pad. If no dots appear, choose AppKit below.|Trackpad’e dokun. Nokta görünmezse aşağıdan AppKit’i seç.|Trackpad berühren. Bei fehlenden Punkten unten AppKit wählen.'):'';
 $('barStatus').textContent=tr(barReady?'Touch Bar connected|Touch Bar bağlı|Touch Bar verbunden':barDriver==='buttons'?'Button mode|Tuş modu|Tastenmodus':'On-screen controls|Ekran kontrolleri|Bildschirmregler');
 $('barStatus').dataset.driver=barDriver;
 strip?.route(armed,s,tr(options.route[s.route]));
 if(!dev.lid){angle=null;$('angle').textContent='—°';const u=Number($('manual').value)/127;$('meter').value=s.invert?1-u:u;}
 if(!linked&&!pending)notice('Hardware offline. Start to retry.|Donanım çevrimdışı. Tekrar başlatabilirsin.|Hardware offline. Erneut starten.');
 else if(!armed)notice('Start hardware and touch anywhere on the device. No click needed.|Donanımı başlat ve aygıtın herhangi bir yerine dokun. Tıklamana gerek yok.|Hardware starten und Fläche berühren. Kein Klick nötig.');
 else if(s.route!=='audio'&&!ports.outputs.some(p=>p.id===s.output))notice('Choose a connected MIDI output.|Bağlı bir MIDI çıkışı seç.|Einen verfügbaren MIDI-Ausgang wählen.');
 else if(s.background==='instruments')notice(driver==='window'?
   'Live · AppKit trackpad and Touch Bar need this window. Other inputs stay active.|Etkin · AppKit trackpad ve Touch Bar için bu pencere önde olmalı. Diğer girişler açık kalır.|Aktiv · AppKit-Trackpad und Touch Bar brauchen dieses Fenster. Andere Eingänge bleiben aktiv.':
   'Live · Trackpad, Magic Mouse, lid and MIDI stay active in other apps.|Etkin · Trackpad, Magic Mouse, kapak ve MIDI diğer uygulamalarda da çalışır.|Aktiv · Trackpad, Magic Mouse, Deckel und MIDI bleiben in anderen Apps aktiv.');
 else notice(s.background==='midi'?'Live · Only MIDI In stays active in other apps.|Etkin · Diğer uygulamalarda yalnızca MIDI girişi açık kalır.|Aktiv · Nur der MIDI-Eingang bleibt in anderen Apps aktiv.':'Live · Switching windows stops capture. Esc stops all notes.|Etkin · Pencere değiştirince algılama durur. Esc tüm notaları keser.|Aktiv · Fensterwechsel stoppt Aufnahme. Esc beendet alle Noten.');
 const lights={};
 for(const id of ['trackpad','mouse']){
   const appkit=id==='trackpad'&&driver==='window';
   const why=appkit?(windowSeen?'ready':'waiting'):dev[id+'Reason']||'notFound';
   lights[id]={ok:why==='ready',text:tr(!armed?diag.idle:diag[why]||diag.notFound)};
 }
 mini?.update({armed,lights});learnAngles();tactile.update();redraw();
}
function select(id,opts,value){
 if(id==='voice'){
   const groups=MacVoices.handToneGroups.map(group=>{
     const section=document.createElement('optgroup');
     section.label=tr(voiceLabel(group.name));
     for(const tone of MacVoices.handTones)if(tone.group===group.id)
       section.append(new Option(tr(opts[tone.id]),tone.id));
     return section;
   });
   $(id).replaceChildren(...groups);$(id).value=value;
   return;
 }
 $(id).replaceChildren(...Object.entries(opts).map(([v,label])=>new Option(tr(label),v)));$(id).value=String(value);
}
function listPorts(){
 for(const id of ['input','output']){
   const portList=ports[id+'s'].map(p=>new Option(p.name,p.id));
   if(id==='input')portList.unshift(new Option(tr(roleLabels.off),''));
   if(s[id]&&!portList.some(o=>o.value===s[id]))portList.push(new Option(tr('Disconnected|Bağlı değil|Getrennt')+' · '+s[id],s[id]));
   $(id).replaceChildren(...portList);$(id).value=s[id];
 }
}
const drumLabels={35:'Kick 2',36:'Kick',37:'Rim',38:'Snare',39:'Clap',40:'Snare 2',41:'Low',42:'Hi-hat',43:'Tom 4',44:'Pedal',45:'Tom 3',46:'Open',47:'Tom 2',48:'Tom 1',49:'Crash',50:'High',51:'Ride',52:'China',53:'Bell',54:'Tamb.',55:'Splash',56:'Cowbell',57:'Crash 2',58:'Vibra',59:'Ride 2'};
function layout(){
 if(!profiles[view])return;
 const p=profiles[view],mode=p.role,kit=mode==='drums',helper=mode==='helper',tuned=['keys','glide','fretless'].includes(mode),bank=profile(view);
 $('device').textContent=view==='trackpad'?'Trackpad':'Magic Mouse';
 $('pad').classList.toggle('mouse',view==='mouse');
 select('role',roleLabels,mode);
 select('source',modes,source);$('source').querySelector('[value=window]').disabled=!windowRoute;
 $('sourceLine').hidden=view!=='trackpad';
 for(const n of maps){
  if(mapOpts[n.id])select(n.id,mapOpts[n.id],p[n.id]??(n.id==='lower'?Math.floor(bank.low):Math.ceil(bank.high)));
  else if(n.type==='checkbox')n.checked=p[n.id];
  else if(n.id!=='scale')n.value=p[n.id];
 }
 const groups=new Map();
 for(const scale of PocketScales.WORLD_SCALES){
  let g=groups.get(scale.group);
  if(!g){g=document.createElement('optgroup');g.label=scale.group;groups.set(scale.group,g);}
  g.append(new Option(PocketScales.scaleLabel(scale,lang),scale.id));
 }
 $('scale').replaceChildren(...groups.values());$('scale').value=p.scale;
 for(const e of optionsFor('.tuning'))e.hidden=!tuned;
 $('axes').hidden=!helper;$('gridLine').hidden=!kit;
 $('vibLine').hidden=$('rangeFields').hidden=!tuned;
 $('depthLine').hidden=$('rateLine').hidden=!tuned||!p.vibrato;
 $('thresholdLine').hidden=p.areaTarget!=='sustain';
 $('attack').hidden=!kit&&!tuned;$('fixedLine').hidden=!tuned&&!kit||p.velocity==='y';
 $('offsets').replaceChildren();
 if(kit||tuned){
   const offsets=kit?bank.drumNotes:PocketScales.getScale(p.scale).steps;
   offsets.forEach((step,i)=>{
     const field=document.createElement('label'),l=document.createElement('span'),v=document.createElement('input');
     v.type='number';v.min=kit?0:-50;v.max=kit?127:50;v.step=kit?1:.01;
     l.textContent=kit?'Pad '+(i+1):note(p.root+step,true)+' · ¢';
     v.value=kit?step:p.tuning[p.scale]?.[i]||0;
     v.onchange=()=>{
       if(!v.value||!v.validity.valid){layout();return;}
       if(kit){p.kits[p.grid]=[...bank.drumNotes];p.kits[p.grid][i]=Number(v.value);}
       else{p.tuning[p.scale]??={};p.tuning[p.scale][i]=Number(v.value);}
       changeMap();
     };
     field.append(l,v);$('offsets').append(field);
   });
   const reset=document.createElement('button');reset.className='small';reset.textContent=tr('Reset|Sıfırla|Zurücksetzen');
   reset.onclick=()=>{if(kit)delete p.kits[p.grid];else delete p.tuning[p.scale];changeMap();};
   $('offsets').append(reset);
 }
 const pitches=bank.pitches;
 const cells=kit?bank.drumNotes.map(n=>drumLabels[n]||String(n)):tuned?pitches.map(n=>note(n,true)):
   [helper?'X · '+tr(cc[p.xTarget])+'     Y · '+tr(cc[p.yTarget]):tr(roleLabels[mode])];
 const lanes=$('lanes');
 lanes.className=mode+(cells.length>12?' dense':'');
 lanes.style.gridTemplateColumns=kit?'repeat('+p.grid+',1fr)':'';
 lanes.style.gridTemplateRows=kit?'repeat('+p.grid+',1fr)':'';
 const maxLabels=view==='mouse'?6:18;
 lanes.replaceChildren(...cells.map((txt,i)=>{
   const el=document.createElement('span');el.textContent=kit||i%Math.ceil(cells.length/maxLabels)===0?txt:'';
   if(tuned)el.title=note(pitches[i]);
   if(mode==='fretless'){el.style.left=(pitches[i]-bank.low)*100/(bank.high-bank.low||1)+'%';}
   return el;
 }));
 $('tip').textContent=tr(kit?'MIDI channel 10 · Edit pad notes below.|MIDI kanalı 10 · Pad notalarını aşağıda düzenleyebilirsin.|MIDI-Kanal 10 · Pad-Noten unten bearbeiten.':
 mode==='off'?'Choose a play mode.|Bir çalım biçimi seç.|Spielweise auswählen.':
 !tuned?'Touch to control held notes. Lift to reset.|Basılı notaları değiştirmek için dokun. Bırakınca sıfırlanır.|Gehaltene Noten steuern. Loslassen setzt zurück.':
 !pitches.length&&mode!=='fretless'?'No notes in range|Aralıkta nota yok|Keine Noten im Bereich':
 p.vibrato?`Slide up for vibrato. Receive all channels at ±${s.outputBendRange} semitones.|Vibrato için yukarı kaydır. Tüm kanalları ±${s.outputBendRange} yarım sesle dinle.|Für Vibrato nach oben gleiten. Alle Kanäle mit ±${s.outputBendRange} Halbtönen empfangen.`:
 'Touch with several fingers to play chords.|Akor için birden fazla parmakla dokun.|Für Akkorde mehrere Finger auflegen.');
 redraw();
}
function redraw(){if(!raf)raf=requestAnimationFrame(draw);}
const colors=['#ff995a','#87d9f2','#eed780','#d4b4ff','#9be4bb','#f5bcd5'];
function plot(id,device,full=false){
 const pad=$(id),w=pad.clientWidth,h=pad.clientHeight;
 if(!w||!h)return;
 const scale=devicePixelRatio||1;
 if(pad.width!==Math.round(w*scale)||pad.height!==Math.round(h*scale)){pad.width=Math.round(w*scale);pad.height=Math.round(h*scale);}
 const c=pad.getContext('2d');c.setTransform(scale,0,0,scale,0,0);c.clearRect(0,0,w,h);
 const p=profiles[device],pts=fingers[device],items=full?[...$('lanes').children]:[];
 const active=new Set(), tags=[];
 c.lineWidth=1;
 if((!full && !['keys','glide','fretless','drums'].includes(p.role))||p.role==='helper'){
   c.strokeStyle='#ffffff55';c.beginPath();c.moveTo(w/2,0);c.lineTo(w/2,h);c.moveTo(0,h/2);c.lineTo(w,h/2);c.stroke();
 }
 for(const point of pts){
   const x=point.x*w,y=point.y*h,area=Number.isFinite(point.size)?clamp(point.size/p.areaMax,0,1):null;
   const v=player.voices.get(device+':'+point.id);
   const color=colors[Math.abs(point.id)%colors.length];
   const radius=full?(area===null?11:8+area*25):7+8*(area||0);
   const aspect=point.major&&point.minor?clamp(point.major/point.minor,1,2):1;
   if(p.role==='drums')active.add(Math.min(p.grid-1,Math.floor(p.grid*point.x))+p.grid*Math.min(p.grid-1,Math.floor(p.grid*point.y)));
   else if(p.role==='keys'||p.role==='glide')active.add(Math.min(items.length-1,Math.floor(items.length*point.x)));
   if(full){
     c.beginPath();c.moveTo(x,0);c.lineTo(x,h);c.moveTo(0,y);c.lineTo(w,y);c.strokeStyle=color+'77';c.stroke();
     if(v?.depth){c.beginPath();c.arc(x,y,radius+6+v.depth*.22,0,2*Math.PI);c.strokeStyle=color;c.stroke();}
   }
   c.beginPath();c.ellipse(x,y,radius*Math.sqrt(aspect),radius/Math.sqrt(aspect),-(point.angle||0),0,2*Math.PI);
   c.fillStyle=color+'d9';c.fill();c.strokeStyle='white';c.stroke();
   c.fillStyle='#193328';c.beginPath();c.arc(x,y,3,0,Math.PI*2);c.fill();
   if(full){
    const item=document.createElement('b');
    item.style.setProperty('--finger',color);
    item.textContent=(v?note(v.pitch)+'  ·  ':'')+'X '+Math.round(point.x*100)+'  Y '+Math.round((1-point.y)*100)+'  ·  '+
      tr('Area|Alan|Fläche')+' '+(area===null?'—':Math.round(area*100)+'%')+(v?.depth?'  ∿ '+Math.round(v.depth)+'¢':'');
    tags.push(item);
   }
 }
 if(!full)return;
 items.forEach((el,i)=>el.classList.toggle('played',active.has(i)));
 if(!tags.length)tags.push(tr(armed?'Waiting for fingers|Parmak bekleniyor|Warte auf Berührung':'Touch monitor|Dokunma görünümü|Berührungsanzeige'));
 $('readout').replaceChildren(...tags);
}
function draw(){
 raf=0;
 if(profiles[view])plot('points',view,true);
 if(view==='map')mini.draw();
 if(view==='midi'){
   for(const [device,tag] of [['trackpad','pad'],['mouse','mouse']]){
     plot(tag+'Mini',device);
     const pts=fingers[device],p=profiles[device];
     $(tag+'Values').textContent=(p.role==='helper'?'X '+tr(cc[p.xTarget])+' · Y '+tr(cc[p.yTarget]):tr(roleLabels[p.role]))+' · '+pts.length;
   }
   const vals=player.controls;
   $('midiValues').textContent='Pitch '+Math.round((vals.pitch-.5)*400)+'¢    CC1 '+Math.round(vals.mod*127)+'    CC11 '+Math.round(vals.expression*127)+'    CC64 '+Math.round(vals.sustain*127)+'   ·   '+
   [...player.voices.values()].filter(v=>v.source==='midi').map(v=>note(player.pitch(v))).join(' ');
 }
 if(view==='lid'){
   const ctx=$('hinge').getContext('2d');ctx.clearRect(0,0,160,120);
   ctx.lineCap='round';ctx.lineWidth=6;ctx.strokeStyle='#fffef9';
   ctx.beginPath();ctx.moveTo(79,98);ctx.lineTo(151,98);ctx.stroke();
   if(angle!==null){
    const r=angle*Math.PI/180;ctx.strokeStyle='#c1e998';ctx.beginPath();ctx.moveTo(79,98);ctx.lineTo(79+74*Math.cos(r),98-74*Math.sin(r));ctx.stroke();
    ctx.lineWidth=2;ctx.beginPath();ctx.arc(79,98,28,-r,0);ctx.stroke();
   }
 }
}
function updateBar(){
 const down=[...usedBar.values()].filter(k=>k.key!==undefined);
 const keys=[...new Set(down.map(k=>k.key))];
 [...$('keys').children].forEach((b,i)=>{
   b.classList.toggle('played',keys.includes(i));const touch=down.find(k=>k.key===i);
   b.style.setProperty('--x',touch?.x===undefined?'50%':clamp(touch.x*8-i,0,1)*100+'%');
   b.style.setProperty('--y',touch?.y===undefined?'50%':touch.y*100+'%');
 });
 strip?.paint(keys);
 if(view==='map')redraw();
}
function barEvent(owner,next){
 const prev=usedBar.get(owner);
 usedBar.delete(owner);
 if(next)usedBar.set(owner,next);
 const others=key=>[...usedBar].some(([other,p])=>owner!==other&&p.key===key);
 if(prev?.key!==next?.key){
  if(prev?.key!==undefined&&!others(prev.key))player.bar(prev.key,false);
  if(next?.key!==undefined&&!others(next.key)){void player.unlock();player.bar(next.key,true);}
 }
 updateBar();
}
function releaseKeys(){
 timers.forEach(clearTimeout);timers=[];
 usedBar.clear();player.release('bar',true);
}
function guardSurfaces(){
 if(view!=='touchbar'||$('alsoSurfaces').checked)return;
 for(const id of ['trackpad','mouse']){player.release(id,true);fingers[id]=[];}
}
function barLabels(){
 const a=player.barSteps;
 [...$('keys').children].forEach((b,i)=>b.textContent=note(profiles.trackpad.root+a[i%a.length]+12*Math.floor(i/a.length),true));
 updateBar();
}
function clearTouches(){
 fingers.trackpad=[];fingers.mouse=[];windowSeen=false;
 strip?.clear();$('manual').value=0;
 redraw();
}
function releaseWindow(){
 // AppKit and the strip cannot send finger-up after focus moves to another app.
 // Native contacts and the lid sensor keep their own note and controller state.
 strip.clear();
 if(driver==='window'){
   player.release('trackpad',true);fingers.trackpad=[];windowSeen=false;
 }
 if(player.manualPedal){player.release('lid');$('manual').value=0;}
 player.release('test',true);
 updateBar();redraw();
}
function page(which){
 if(which==='knobs'||which==='helper'){
   strip.mode(which);which='touchbar';
 }
 if(!Object.hasOwn(views,which))return;
 if(view==='dictation'&&which!==view)window.dispatchEvent(new Event('tihulu:leave-dictation'));
 if(which==='dictation')player.release('trackpad',true);
 if(view==='touchbar'&&which!==view&&!$('alsoSurfaces').checked)strip.clear();
 if(which!=='map')mini?.expand();
 view=which;guardSurfaces();
 for(const b of buttons)b.setAttribute('aria-current',b.dataset.page===view?'page':'false');
 for(const panel of optionsFor('main>.sheet'))panel.hidden=panel.id!==views[view];
 $('mix').hidden=view==='dictation';
 if(view==='dictation'&&$('follow').checked)$('lyrics').open=true;
 layout();update();store();
}
function render(){
 document.documentElement.lang=lang;
 for(const node of optionsFor('[data-t]'))node.textContent=tr(node.dataset.t);
 for(const [k,choices] of Object.entries(options))select(k,choices,s[k]);
 listPorts();
 for(const n of nodes){if(n.type==='checkbox')n.checked=s[n.id];else n.value=s[n.id];}
 strip.render();mini.render();barLabels();page(view);
}
function halt(){
 armed=false;pending=false;player.panic();clearTouches();dev={};update();
}
function panic(){api.send({type:'stop'});halt();}
function apply(){
 configure();
 store();update();
}
function changeMap(){
 apply();layout();barLabels();
}
async function connect(){
 try{linked=await api.connect();}catch{linked=false;}
 if(linked)api.send({type:'source',source});
 update();return linked;
}
api.onEvent(e=>{
 switch(e.type){
 case 'ready':linked=true;break;
 case 'compact':case 'clickGuard':mini.event(e);break;
 case 'page':page(e.section);break;
 case 'language':lang=e.code;render();break;
 case 'surfaceRoute':
   if(driver!==e.via){windowSeen=false;player.release('trackpad',true);fingers.trackpad=[];}
   driver=e.via;windowRoute=e.available??windowRoute;update();break;
 case 'devices':
   dev=e;s.musicalHaptics=!!e.musicalHaptics;
   for(const id of ['trackpad','mouse'])if(e[id]===false&&!(id==='trackpad'&&driver==='window'))fingers[id]=[];
   player.event({...e,trackpad:e.trackpad||driver==='window'});apply();break;
 case 'ports':
   ports=e;
   if(armed&&[s.input,s.output].some((id,i)=>id&&!e[i?'outputs':'inputs'].some(p=>p.id===id))){player.panic();clearTouches();}
   listPorts();update();break;
 case 'capture':
   if(!e.active){if(!pending)halt();break;}
   if(!pending&&!armed){api.send({type:'stop'});break;}
   if(!armed){
     pending=false;armed=true;
     send({type:'midiInput',port:s.input});send({type:'hapticGain',value:s.gain});
   }
   update();break;
 case 'disconnected':case 'sendFailed':linked=false;halt();break;
 case 'disarmed':halt();break;
 case 'releaseSurfaces':player.releaseSurfaces();clearTouches();break;
 case 'releaseWindow':case 'windowReset':releaseWindow();break;
 case 'status':notice(e.message);break;
 case 'contacts':
   if(!armed||!Object.hasOwn(fingers,e.source))break;
   if(!document.hasFocus()&&(s.background!=='instruments'||e.via==='window'))break;
   if(e.via==='window'&&!windowSeen&&e.contacts.length){windowSeen=true;update();}
   if(view==='touchbar'&&!$('alsoSurfaces').checked)break;
   fingers[e.source]=e.contacts;
   if(e.source!=='trackpad'||view!=='dictation'&&!tactile.active())player.event(e);
   redraw();break;
 case 'inputReset':player.event(e);tactile.stop();clearTouches();break;
 case 'lid':
   if(!armed||(!document.hasFocus()&&s.background!=='instruments'))break;
   angle=e.degrees;$('angle').textContent=angle+'°';learnAngles();player.event(e);
   {const pos=clamp((angle-s.low)/(s.high-s.low),0,1);$('meter').value=s.invert?1-pos:pos;}
   redraw();break;
 case 'midiIn':
   if(!armed||e.port!==s.input)break;
   ins++;monitor();player.event(e);if(view==='map')redraw();
   if($('follow').checked&&(e.bytes[0]&240)===144&&e.bytes[2])window.dispatchEvent(new Event('tihulu:cue'));
   break;
 case 'touchbarPresence':
   if(barReady&&!e.available)strip.clear();
   barReady=e.available;barDriver=e.driver||barDriver;update();break;
 case 'touchbar':
   if(!armed||!document.hasFocus()||e.mode!==strip.current)break;
   if(e.mode==='play'&&e.index===0)barEvent(e.owner,stripPoint(e));
   else strip.handle(e);
   break;
 case 'bar':
   if(strip.current!=='play')break;
   clearTimeout(timers[e.index]);barEvent('button'+e.index,{key:e.index});
   timers[e.index]=setTimeout(()=>barEvent('button'+e.index,null),240);break;
 case 'sustain':strip.legacy(3,1);break;
 case 'expression':strip.legacy(2,e.value/127);break;
 }
});
for(const btn of buttons)btn.onclick=()=>page(btn.dataset.page);
$('arm').onclick=async()=>{
 if(armed){panic();return;}
 if(pending)return;
 pending=true;update();
 try{await player.unlock();}catch{notice('Audio unavailable');}
 if(!linked&&!await connect()){pending=false;update();return;}
 if(!pending||!document.hasFocus()){halt();return;}
 player.panic();clearTouches();
 api.send({type:'start',background:s.background});
 setTimeout(()=>{if(pending){panic();notice('Start timed out|Başlatma zaman aşımına uğradı|Zeitüberschreitung');}},5000);
};
setInterval(()=>{if(armed)send({type:'heartbeat'});},1000);
$('panic').onclick=panic;
window.addEventListener('keydown',e=>{
 if(e.key==='Escape'){e.preventDefault();window.dispatchEvent(new Event('tihulu:leave-dictation'));panic();}
 else if(e.code==='Space'&&!e.repeat&&!e.defaultPrevented&&!e.target.closest('button,summary,textarea,input,select,[role=slider]')){e.preventDefault();$('arm').click();}
});
window.addEventListener('blur',()=>{
 if((!armed&&!pending)||s.background==='stop')panic();
 else if(s.background==='instruments')releaseWindow();
 else {player.releaseSurfaces();clearTouches();}
});
window.addEventListener('pagehide',panic);
$('role').onchange=e=>{profiles[view].role=e.target.value;changeMap();};
$('source').onchange=e=>{source=e.target.value;api.send({type:'source',source});store();};
$('scan').onclick=()=>{tactile.stop();player.panic();clearTouches();send({type:'rescan'});};
$('followRoot').onclick=()=>{profiles[view].lower=profiles[view].upper=null;changeMap();};
for(const n of maps)n.onchange=()=>{
 const p=profiles[view],k=n.id;
 if(!p||!n.validity.valid||n.value===''){layout();return;}
 if(k==='lower'||k==='upper'){
   const lo=Number($('lower').value),hi=Number($('upper').value);
   if(!(lo<hi)){layout();return;}
   p.lower=lo;p.upper=hi;
 }else MacCombos.assign(p,k,n.type==='checkbox'?n.checked:typeof p[k]==='number'?Number(n.value):n.value);
 changeMap();
};
for(const [button,id] of [['helpPad','trackpad'],['helpMouse','mouse']])$(button).onclick=()=>{
 page(id);
};
for(const n of nodes)n.addEventListener(n.type==='range'?'input':'change',()=>{
 const k=n.id,v=n.type==='checkbox'?n.checked:typeof s[k]==='number'?Number(n.value):n.value;
 if(!n.validity.valid||n.value===''&&n.type==='number'||k==='low'&&v>=s.high||k==='high'&&v<=s.low){n.value=s[k];return;}
 if(s[k]!==v&&['channel','route','input','output','outputBendRange'].includes(k))strip.clear();
 s[k]=v;apply();
 if(k==='input')send({type:'midiInput',port:s.input});
 if(k==='background'&&(armed||pending))api.send({type:'background',mode:s.background});
});
$('refresh').onclick=()=>{if(linked)api.send({type:'status'});else void connect();};
$('test').onclick=async()=>{await player.unlock();player.test();};
$('pulse').onclick=()=>player.testHaptic();
function learnAngles(){
 const valid=armed&&dev.lid&&Number.isInteger(angle);
 $('learnLow').disabled=!valid||angle<5||angle>=s.high;
 $('learnHigh').disabled=!valid||angle>175||angle<=s.low;
}
for(const [id,key] of [['learnLow','low'],['learnHigh','high']])$(id).onclick=()=>{
 if($(id).disabled||angle===null)return;
 $(key).value=angle;$(key).dispatchEvent(new Event('change'));
};
$('manual').oninput=e=>{const value=Number(e.target.value)/127,u=s.invert?1-value:value;$('meter').value=u;player.pedal(u);redraw();};
$('follow').onchange=()=>{$('lyrics').open=true;};
new MutationObserver(()=>{if(armed&&!tactile.active()&&$('feelWords').checked&&dev.haptics&&$('cue').textContent!=='—'&&$('lyrics').open)send({type:'haptic',pattern:'generic'});}).observe($('cue'),{childList:true});
for(let i=0;i<8;i++){
 const b=document.createElement('button');b.type='button';
 b.onpointerdown=e=>{if(e.button!==0)return;b.setPointerCapture(e.pointerId);barEvent('screen'+e.pointerId,{key:i});};
 b.onlostpointercapture=e=>barEvent('screen'+e.pointerId,null);
 b.onkeydown=e=>{if(!e.repeat&&[' ','Enter'].includes(e.key))barEvent('screenKey'+i,{key:i});};
 b.onkeyup=e=>{if([' ','Enter'].includes(e.key))barEvent('screenKey'+i,null);};
 b.onblur=()=>barEvent('screenKey'+i,null);$('keys').append(b);
}
strip=window.createStripUI({player,api,tr,labels,refresh:updateBar,releaseKeys,open:page,guardSurfaces});
mini=window.createMacMap({api,profiles,s,roleLabels,cc,strip,player,note,drumLabels,open:page,tr,apply,redraw,plot,fingers});
new ResizeObserver(redraw).observe($('pad'));
render();void connect();
})();
