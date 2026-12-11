// SPDX-License-Identifier: AGPL-3.0-or-later
'use strict';
(()=>{
const $=id=>document.getElementById(id);
const api=window.macPanel;
let lang=new URLSearchParams(location.search).get('lang')||'en';
const tr=s=>s.split('|')[['en','tr','de'].indexOf(lang)]||s.split('|')[0];
const names=['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'];
const note=n=>names[n%12]+(Math.floor(n/12)-1);
const scales={major:[0,2,4,5,7,9,11],minor:[0,2,3,5,7,8,10],pentatonic:[0,2,4,7,9],chromatic:Array.from({length:12},(_,i)=>i)};
const roles={off:'Off|Kapalı|Aus',keys:'Fretted|Perdeli|Mit Bünden',fretless:'Fretless|Perdesiz|Bundlos',drums:'Drum pads|Davul padleri|Drumpads',
 pitch:'Pitch bend',mod:'Vibrato · CC1',expression:'Expression · CC11',sustain:'Sustain · CC64'};
const options={scale:{major:'Major|Majör|Dur',minor:'Minor|Minör|Moll',pentatonic:'Pentatonic|Pentatonik|Pentatonisch',chromatic:'Chromatic|Kromatik|Chromatisch'},
 route:{audio:'Built-in|Dahili|Intern',midi:'MIDI',both:'Both|İkisi|Beides'},
 voice:{triangle:'Warm|Sıcak|Warm',sine:'Pure|Saf|Klar',sawtooth:'Bright|Parlak|Hell'},
 lid:{off:roles.off,expression:roles.expression,mod:roles.mod,pitch:roles.pitch,sustain:roles.sustain,wah:'Wah · CC4',filter:'Filter · CC74'},
 channel:Object.fromEntries(Array.from({length:16},(_,i)=>[i+1,i+1+''])),
 root:Object.fromEntries(Array.from({length:73},(_,i)=>[24+i,note(24+i)]))};
const s={trackpad:'keys',mouse:'off',root:60,scale:'major',voice:'triangle',route:'audio',volume:.5,
 lid:'off',low:70,high:120,invert:false,input:'',output:'tihulu-virtual-source',channel:1,haptic:false,gain:.35,musicalHaptics:false};
const prefs='tihulu.surface.v1';
let view='trackpad',armed=false,linked=false,pending=false,dev={},ports={inputs:[],outputs:[]},touches=[],timers=[],ins=0,outs=0;
const nodes=[...document.querySelectorAll('[data-setting]')];
const buttons=[...document.querySelectorAll('[data-page]')];
const views={trackpad:'surfaces',mouse:'surfaces',midi:'midiPanel',touchbar:'barPanel',lid:'lidPanel',dictation:'dictationPanel'};
const store=()=>{try{localStorage.setItem(prefs,JSON.stringify({...s,view}));}catch{}};
try{
 const saved=JSON.parse(localStorage.getItem(prefs)||'{}');
 if(Object.hasOwn(views,saved.view))view=saved.view;
 for(const key of ['trackpad','mouse'])if(Object.hasOwn(roles,saved[key]))s[key]=saved[key];
 for(const key of Object.keys(options))if(Object.hasOwn(options[key],saved[key])&&typeof saved[key]===typeof s[key])s[key]=saved[key];
 for(const key of ['volume','gain'])if(Number.isFinite(saved[key])&&saved[key]>=0&&saved[key]<=1)s[key]=saved[key];
 if(Number.isInteger(saved.low)&&Number.isInteger(saved.high)&&saved.low>=5&&saved.high<=175&&saved.high>saved.low){s.low=saved.low;s.high=saved.high;}
 for(const key of ['invert','haptic'])s[key]=saved[key]===true;
 if(typeof saved.input==='string'&&/^(tihulu-haptic-in|-?\d{1,10})$/.test(saved.input))s.input=saved.input;
 if(typeof saved.output==='string'&&/^-?\d{1,10}$/.test(saved.output))s.output=saved.output;
}catch{}
const monitor=()=>{$('monitor').textContent='MIDI In  '+ins+'     /     MIDI Out  '+outs;};
function send(cmd){
 if(!armed)return;
 if(cmd.type==='midi'){outs++;monitor();}
 api.send(cmd);
}
const player=new SurfacePlayer(send);
player.configure(s);
function notice(msg){$('notice').textContent=tr(msg);}
function update(){
 $('arm').textContent=tr(armed?'Stop|Durdur|Stoppen':pending?'Connecting…|Bağlanıyor…|Verbinden…':'Start hardware|Donanımı başlat|Hardware starten');
 $('arm').setAttribute('aria-pressed',String(armed));
 $('arm').disabled=pending;
 $('pulse').disabled=!armed||!dev.haptics;
 $('gain').disabled=armed&&!dev.musicalHaptics;
 $('manual').disabled=!!dev.lid||s.lid==='off';
 $('test').disabled=!armed&&s.route==='midi';
 for(const [id,key] of [['detected',view],['motor','haptics'],['lidStatus','lid']]){
   const ok=armed&&!!dev[key];
   $(id).dataset.on=String(ok);
   $(id).textContent=tr(!armed?'Standby|Beklemede|Bereit':ok?(key==='haptics'&&!dev.musicalHaptics?'Pulse only|Yalnızca vuruş|Nur Impuls':'Detected|Algılandı|Erkannt'):'Not detected|Algılanmadı|Nicht erkannt');
 }
 if(!dev.lid){$('angle').textContent='—°';const u=Number($('manual').value)/127;$('meter').value=s.invert?1-u:u;}
 if(!linked&&!pending)notice('Hardware offline. Start to retry. The screen instrument and dictation still work.|Donanım çevrimdışı. Yeniden başlatmayı dene. Ekran çalgısı ve dikte çalışır.|Hardware offline. Erneut starten. Bildschirm und Diktat bleiben verfügbar.');
 else if(!armed)notice('Play on screen or start hardware for physical controls, MIDI and vibration.|Ekrandan çalabilir veya aygıtlar, MIDI ve titreşim için donanımı başlatabilirsin.|Am Bildschirm spielen oder für Sensoren, MIDI und Vibration die Hardware starten.');
 else if(s.route!=='audio'&&!ports.outputs.some(p=>p.id===s.output))notice('Choose a connected MIDI output.|Bağlı bir MIDI çıkışı seç.|Einen verfügbaren MIDI-Ausgang wählen.');
 else notice($('background').checked?'Live · MIDI input stays active when you switch windows.|Etkin · Pencere değiştirirken MIDI girişi açık kalır.|Aktiv · MIDI-Eingang bleibt beim Fensterwechsel aktiv.':'Live · Switching windows stops hardware. Esc stops all notes here.|Etkin · Pencere değiştirirken donanım durur. Esc buradaki tüm notaları keser.|Aktiv · Fensterwechsel stoppt Hardware. Esc beendet hier alle Noten.');
}
function select(id,choices,value){
 $(id).replaceChildren(...Object.entries(choices).map(([v,label])=>new Option(tr(label),v)));
 $(id).value=String(value);
}
function listPorts(){
 for(const id of ['input','output']){
   const portList=ports[id+'s'].map(p=>new Option(p.name,p.id));
   if(id==='input')portList.unshift(new Option(tr(roles.off),''));
   if(s[id]&&!portList.some(o=>o.value===s[id]))portList.push(new Option(tr('Disconnected|Bağlı değil|Getrennt')+' · '+s[id],s[id]));
   $(id).replaceChildren(...portList);$(id).value=s[id];
 }
}
const panelPitch=i=>{const a=scales[s.scale];return s.root+a[i%a.length]+12*Math.floor(i/a.length);};
function draw(){
 const pad=$('points'),w=pad.clientWidth,h=pad.clientHeight;
 if(!w||!h)return;
 const scale=devicePixelRatio||1;
 if(pad.width!==Math.round(w*scale)||pad.height!==Math.round(h*scale)){pad.width=Math.round(w*scale);pad.height=Math.round(h*scale);}
 const c=pad.getContext('2d');c.setTransform(scale,0,0,scale,0,0);c.clearRect(0,0,w,h);
 const cells=[...$('lanes').children],drums=s[view]==='drums';
 const active=new Set(touches.map(p=>drums?Math.min(3,Math.floor(4*p.x))+4*Math.min(3,Math.floor(4*p.y)):Math.min(cells.length-1,Math.floor(cells.length*p.x))));
 cells.forEach((cell,i)=>cell.classList.toggle('played',active.has(i)));
 for(const p of touches){c.beginPath();c.arc(p.x*w,p.y*h,10,0,Math.PI*2);c.fillStyle='#ff955d';c.fill();c.strokeStyle='white';c.lineWidth=2;c.stroke();}
}
function layout(){
 if(!['trackpad','mouse'].includes(view))return;
 const mode=s[view];
 $('device').textContent=view==='trackpad'?'Trackpad':'Magic Mouse';
 select('role',roles,mode);
 for(const e of document.querySelectorAll('.tuning'))e.hidden=e.querySelector('select').id==='root'?!['keys','fretless'].includes(mode):mode!=='keys';
 const cells=mode==='keys'?[...scales[s.scale],12].map(n=>note(s.root+n)):mode==='drums'?
 ['Crash','Ride','Tamb.','Bell','Tom 1','Tom 2','Tom 3','Tom 4','Rim','Clap','Hi-hat','Open','Kick','Snare','Pedal','Low']:
 mode==='fretless'?[note(s.root),note(s.root+6),note(s.root+12)]:[tr(roles[mode])];
 $('lanes').className=mode;
 $('lanes').replaceChildren(...cells.map(txt=>{const el=document.createElement('span');el.textContent=txt;return el;}));
 $('tip').textContent=tr(mode==='fretless'?'Glide across one octave. Set the receiver to ±2 semitones and all channels.|Bir oktavda kaydır. Alıcıyı ±2 yarım sese ve tüm kanallara ayarla.|Über eine Oktave gleiten. Empfänger auf ±2 Halbtöne und alle Kanäle einstellen.':
 mode==='drums'?'16 pads · MIDI channel 10|16 pad · MIDI kanalı 10|16 Pads · MIDI-Kanal 10':
 mode==='off'?'Select a mode to use this surface.|Bu yüzey için bir çalım biçimi seç.|Eine Spielweise auswählen.':
 mode==='keys'?'Move up for a stronger attack. Both surfaces keep their assignments.|Daha güçlü vuruş için yukarı dokun. İki yüzey kendi atamasını korur.|Oben kräftiger anschlagen. Beide Flächen behalten ihre Belegung.':
 mode==='sustain'?'Hold to sustain. Lift to release.|Uzatmak için basılı tut, bitirmek için bırak.|Zum Halten berühren, dann loslassen.':
 mode==='pitch'?'Move left or right. Lift to return to centre.|Sağa veya sola kaydır. Bırakınca merkeze döner.|Seitlich bewegen. Loslassen stellt die Mitte wieder her.':
 'Move up or down to control held notes.|Tutulan notaları kontrol etmek için yukarı veya aşağı kaydır.|Für gehaltene Noten auf und ab bewegen.');
 draw();
}
const simulated=new Map();
function clearTouches(){
 simulated.clear();touches=[];draw();
 timers.forEach(clearTimeout);timers=[];
 for(const btn of $('keys').children)btn.classList.remove('played');
 $('hold').setAttribute('aria-pressed','false');$('expression').value=127;$('manual').value=0;
}
function page(which){
 if(!Object.hasOwn(views,which))return;
 if(view==='dictation'&&which!==view)window.dispatchEvent(new Event('tihulu:leave-dictation'));
 if(simulated.size)player.release(view);
 if(view==='touchbar'&&which!==view)player.release('bar');
 simulated.clear();touches=[];view=which;
 for(const b of buttons)b.setAttribute('aria-current',b.dataset.page===view?'page':'false');
 for(const panel of document.querySelectorAll('main>.sheet'))panel.hidden=panel.id!==views[view];
 $('mix').hidden=view==='dictation';
 if(view==='dictation'&&$('follow').checked)$('lyrics').open=true;
 layout();update();store();
}
function render(){
 document.documentElement.lang=lang;
 for(const node of document.querySelectorAll('[data-t]'))node.textContent=tr(node.dataset.t);
 for(const [k,choices] of Object.entries(options))select(k,choices,s[k]);
 listPorts();
 for(const n of nodes){if(n.type==='checkbox')n.checked=s[n.id];else n.value=s[n.id];}
 [...$('keys').children].forEach((b,i)=>b.textContent=note(panelPitch(i)));
 page(view);
}
function halt(){
 armed=false;pending=false;player.panic();clearTouches();dev={};update();
}
function panic(){api.send({type:'stop'});halt();}
function apply(){
 player.configure(s);
 if(!player.controls.sustain)$('hold').setAttribute('aria-pressed','false');
 store();update();
}
function bar(i,down){
 if(down)void player.unlock();
 $('keys').children[i].classList.toggle('played',down);
 player.bar(i,down);
}
function toggleHold(){
 const on=$('hold').getAttribute('aria-pressed')!=='true';
 $('hold').setAttribute('aria-pressed',String(on));player.control('sustain',on?1:0);
}
async function connect(){
 try{linked=await api.connect();}catch{linked=false;}
 update();return linked;
}
api.onEvent(e=>{
 switch(e.type){
 case 'ready':linked=true;break;
 case 'page':page(e.section);break;
 case 'language':lang=e.code;render();break;
 case 'devices':dev=e;s.musicalHaptics=!!e.musicalHaptics;apply();player.event(e);break;
 case 'ports':
   ports=e;
   if(armed&&[s.input,s.output].some((id,i)=>id&&!e[i?'outputs':'inputs'].some(p=>p.id===id)))player.panic();
   listPorts();update();break;
 case 'capture':
   if(!e.active){if(!pending)halt();break;}
   if(!pending&&!armed){api.send({type:'stop'});break;}
   if(!armed){
     pending=false;armed=true;
     send({type:'midiInput',port:s.input});send({type:'hapticGain',value:s.gain});
     send({type:'background',enabled:$('background').checked});
   }
   update();break;
 case 'disconnected':case 'sendFailed':linked=false;halt();break;
 case 'disarmed':halt();break;
 case 'releaseSurfaces':player.releaseSurfaces();clearTouches();break;
 case 'status':notice(e.message);break;
 case 'contacts':
   if(!armed||!document.hasFocus()||simulated.size&&e.source===view)break;
   player.event(e);if(e.source===view){touches=e.contacts;draw();}break;
 case 'inputReset':player.event(e);clearTouches();break;
 case 'lid':
   if(!armed||!document.hasFocus())break;
   $('angle').textContent=e.degrees+'°';player.event(e);
   {const pos=(e.degrees-s.low)/(s.high-s.low);$('meter').value=s.invert?1-pos:pos;}break;
 case 'midiIn':
   if(!armed||e.port!==s.input)break;
   ins++;monitor();player.event(e);
   if($('follow').checked&&(e.bytes[0]&240)===144&&e.bytes[2])window.dispatchEvent(new Event('tihulu:cue'));
   break;
 case 'bar':clearTimeout(timers[e.index]);bar(e.index,true);timers[e.index]=setTimeout(()=>bar(e.index,false),240);break;
 case 'sustain':toggleHold();break;
 case 'expression':$('expression').value=e.value;player.control('expression',e.value/127);break;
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
 api.send({type:'start'});
 setTimeout(()=>{if(pending){panic();notice('Start timed out|Başlatma zaman aşımına uğradı|Zeitüberschreitung');}},5000);
};
setInterval(()=>{if(armed)send({type:'heartbeat'});},1000);
$('panic').onclick=panic;
window.addEventListener('keydown',e=>{
 if(e.key==='Escape'){e.preventDefault();window.dispatchEvent(new Event('tihulu:leave-dictation'));panic();}
 else if(e.code==='Space'&&!e.repeat&&!e.target.closest('button,summary,textarea,input,select')){e.preventDefault();$('arm').click();}
});
window.addEventListener('blur',()=>{if(!armed||!$('background').checked)panic();else{player.releaseSurfaces();clearTouches();}});
window.addEventListener('pagehide',panic);
$('role').onchange=e=>{s[view]=e.target.value;apply();layout();};
for(const n of nodes)n.addEventListener(n.type==='range'?'input':'change',()=>{
 const k=n.id,v=n.type==='checkbox'?n.checked:typeof s[k]==='number'?Number(n.value):n.value;
 if(!n.validity.valid||n.value===''&&n.type==='number'||k==='low'&&v>=s.high||k==='high'&&v<=s.low){n.value=s[k];return;}
 s[k]=v;apply();
 if(k==='input')send({type:'midiInput',port:s.input});
 if(k==='root'||k==='scale')render();
});
$('refresh').onclick=()=>{if(linked)api.send({type:'status'});else void connect();};
$('background').onchange=()=>{send({type:'background',enabled:$('background').checked});update();};
$('test').onclick=async()=>{await player.unlock();player.test();};
$('pulse').onclick=()=>player.testHaptic();
$('hold').onclick=toggleHold;
$('expression').oninput=e=>player.control('expression',Number(e.target.value)/127);
$('manual').oninput=e=>{const value=Number(e.target.value)/127,u=s.invert?1-value:value;$('meter').value=u;player.pedal(u);};
$('follow').onchange=()=>{$('lyrics').open=true;};
new MutationObserver(()=>{if(armed&&$('feelWords').checked&&dev.haptics&&$('cue').textContent!=='—'&&$('lyrics').open)send({type:'haptic',pattern:'generic'});}).observe($('cue'),{childList:true});
function pointer(node,fn){
 node.addEventListener('pointerdown',e=>{if(e.button!==0)return;node.setPointerCapture(e.pointerId);void player.unlock();fn(e,true);});
 node.addEventListener('lostpointercapture',e=>fn(e,false));
}
for(let i=0;i<8;i++){
 const b=document.createElement('button');b.type='button';
 pointer(b,(_,down)=>bar(i,down));b.onkeydown=e=>{if(!e.repeat&&[' ','Enter'].includes(e.key))bar(i,true);};
 b.onkeyup=e=>{if([' ','Enter'].includes(e.key))bar(i,false);};
 b.onblur=()=>bar(i,false);$('keys').append(b);
}
function gesture(e,down){
 if(view!=='trackpad'&&view!=='mouse')return;
 const r=$('pad').getBoundingClientRect();
 if(down)simulated.set(e.pointerId,{id:-e.pointerId,x:(e.clientX-r.left)/r.width,y:(e.clientY-r.top)/r.height});
 else simulated.delete(e.pointerId);
 touches=[...simulated.values()];player.event({type:'contacts',source:view,contacts:touches});draw();
}
pointer($('pad'),gesture);$('pad').onpointermove=e=>{if(simulated.has(e.pointerId))gesture(e,true);};
new ResizeObserver(draw).observe($('pad'));
render();void connect();
})();
