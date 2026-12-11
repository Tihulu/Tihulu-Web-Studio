// SPDX-License-Identifier: AGPL-3.0-or-later
'use strict';
(()=>{
const $=id=>document.getElementById(id);
const create=(tag,cls='',text='')=>{
 const node=document.createElement(tag);node.className=cls;node.textContent=text;return node;
};
const short={pitch:'Pitch',expression:'Expr',filter:'Cutoff',mod:'Vibrato',wah:'Wah',sustain:'Sustain'};
const numbers={mod:1,expression:11,filter:74,wah:4};
const ccNames={2:'Breath',5:'Portamento',7:'Volume',8:'Balance',10:'Pan',12:'FX 1',13:'FX 2',
 65:'Portamento',66:'Sostenuto',67:'Soft pedal',71:'Resonance',72:'Release',73:'Attack',
 75:'Decay',76:'Vibrato rate',77:'Vibrato depth',78:'Vibrato delay',91:'Reverb',92:'Tremolo',93:'Chorus',94:'Detune',95:'Phaser'};
const name=t=>short[t]||(t?'CC'+t.slice(3):'Keys');
const full=t=>({pitch:'Pitch bend',expression:'Expression'}[t]||short[t]||ccNames[t.slice(3)]||name(t));
const ccName=t=>numbers[t]?'CC'+numbers[t]:name(t);
const numberText=(s,v)=>s.kind==='pitch'?(v>0?'+':'')+v+'¢':String(v);
const storage='tihulu.touchbar.v1';
const banks=()=>document.querySelectorAll('[data-bank]');
const snap=(s,v)=>s.kind==='pitch'&&Math.abs(v-.5)<.014?.5:v;

window.createStripUI=({player,api,tr,labels,refresh,releaseKeys,open,guardSurfaces})=>{
 let state={};
 try{state=JSON.parse(localStorage.getItem(storage))||{};}catch{}
 const presets=new Map(),widgets=new Map(),gestures=new Map();
 const ctl=new StripControls({onValue:(target,value,owner)=>player.control(target,value,owner),onChange:refresh});
 ctl.load(state.current);
 if(Array.isArray(state.presets))for(const saved of state.presets){
   if(Array.isArray(saved)&&typeof saved[0]==='string'&&saved[0].length<=42&&saved[0].trim()&&new StripControls().load(saved[1]))
     presets.set(saved[0],saved[1]);
 }
 $('alsoSurfaces').checked=state.alsoSurfaces===true;
 function save(){
   try{
    localStorage.setItem(storage,JSON.stringify({current:ctl.config(),presets:[...presets],alsoSurfaces:$('alsoSurfaces').checked}));
    return true;
   }catch{$('presetMessage').textContent=tr('Could not save on this Mac.|Bu Mac’e kaydedilemedi.|Speichern fehlgeschlagen.');return false;}
 }
 function list(selected=''){
   const list=$('stripPresets');
   list.replaceChildren(new Option(tr('Custom|Özel|Eigene'),''),...[...presets.keys()].map(n=>new Option(n,n)));
   list.value=presets.has(selected)?selected:'';
   $('deleteStrip').disabled=!list.value;
 }
 function changed(){
   $('presetMessage').textContent='';list();save();
 }
 function mode(next){
   if(ctl.mode===next)return;
   clear();ctl.switchMode(next);render();changed();
 }
 function clear(){
   gestures.clear();releaseKeys();ctl.clear();
 }
 function returnButton(b,i){
   const s=ctl.slots[i],pedal=s.kind==='sustain';
   b.textContent=tr(pedal?(s.spring?'Momentary|Basılı tut|Halten':'Latch|Kilitle|Einrasten'):
    (s.spring?'Spring|Yay|Feder':'Keep|Koru|Fixiert'));
   b.setAttribute('aria-pressed',String(s.spring));
   b.setAttribute('aria-label',full(s.target)+' · '+b.textContent);
   b.title=tr(pedal?'Switch between momentary and latch|Basılı tutma ve kilit arasında geç|Halten oder einrasten':
     'Return on release or keep the last value|Bırakınca geri dön veya son değeri koru|Zurückfedern oder Wert behalten');
   b.onclick=()=>{ctl.setSpring(i,!s.spring);returnButton(b,i);changed();};
 }
 function paint(keys){
   const notes=labels(),hold=!!ctl.slots.at(-1).value;
   $('hold').setAttribute('aria-pressed',String(hold));
   const pitch=Math.round((ctl.slots.find(s=>s.kind==='pitch').value-.5)*400);
   $('barNotes').textContent=(ctl.mode==='play'?(keys.map(i=>notes[i]).join(' · ')||tr('Keys|Piyano|Klaviatur')):
     ctl.mode==='helper'?'MIDI Helper':tr('Knobs|Potansiyometreler|Drehregler'))+'    /    '+(pitch>0?'+':'')+pitch+'¢'+(hold?'    /    Sustain':'');
   for(const [i,w] of widgets){
    const s=ctl.slots[i];
    if(w.slot!==s)continue;
    const v=s.kind==='pitch'?pitch:Math.round(s.value*127);
    w.read.textContent=numberText(s,v);
    w.control.setAttribute('aria-valuenow',String(v));
    w.control.setAttribute('aria-valuetext',w.read.textContent);
    w.control.style.setProperty('--value',String(s.value));
    w.control.dataset.live=String(ctl.active.has(i));
   }
   api.send({type:'barState',mode:ctl.mode,labels:notes,keys,hold,slots:ctl.slots.map(s=>({
     kind:s.kind,value:s.value,spring:s.spring,label:name(s.target)
   }))});
 }
 function drag(control,i){
   const s=ctl.slots[i],knob=s.kind==='knob',pedal=s.kind==='sustain',pitch=s.kind==='pitch';
   const keyboard='keyboard:'+i;
   const move=e=>{
     const id='pointer:'+e.pointerId, g=gestures.get(id);
     if(!g||g.node!==control||pedal)return;
     const rect=control.getBoundingClientRect();
     const v=knob?g.value+(g.y-e.clientY)/(e.shiftKey?720:150):
       e.shiftKey?g.value+(e.clientX-g.x)/Math.max(1,rect.width*5):
       (e.clientX-rect.left-10)/Math.max(1,rect.width-20);
     ctl.touch(i,id,snap(s,v));
   };
   control.onpointerdown=e=>{
    if(e.button!==0)return;
    const id='pointer:'+e.pointerId;
    control.focus({preventScroll:true});
    control.setPointerCapture(e.pointerId);
    gestures.set(id,{node:control,y:e.clientY,x:e.clientX,value:s.value});
    if(pedal)ctl.touch(i,id,1);else move(e);
   };
   control.onpointermove=move;
   const end=(e,cancelled)=>{
     const id='pointer:'+e.pointerId;
     if(gestures.get(id)?.node!==control)return;
     gestures.delete(id);ctl.end(id,cancelled);
   };
   control.onpointerup=e=>end(e,false);
   control.onlostpointercapture=control.onpointercancel=e=>end(e,true);
   if(!pedal)control.ondblclick=()=>ctl.reset(i);
   const keys=pedal?[' ','Enter']:['ArrowUp','ArrowRight','ArrowDown','ArrowLeft','Home','End'];
   control.onkeydown=e=>{
     if(!keys.includes(e.key))return;
     e.preventDefault();
     if(pedal){if(!e.repeat)ctl.touch(i,keyboard,1);return;}
     const sign=['ArrowRight','ArrowUp'].includes(e.key)?1:-1;
     const change=(e.shiftKey?10:1)/(pitch?400:127);
     ctl.touch(i,keyboard,e.key==='Home'?0:e.key==='End'?1:s.value+sign*change);
   };
   control.onkeyup=e=>{if(keys.includes(e.key)){e.preventDefault();ctl.end(keyboard);}};
   control.onblur=()=>ctl.end(keyboard,true);
   if(pedal)control.onclick=e=>{if(!e.detail){ctl.touch(i,keyboard,1);ctl.end(keyboard);}};
 }
 function widget(s,i){
   const isPitch=s.kind==='pitch',isKnob=s.kind==='knob';
   const container=create('div','strip-unit '+s.kind);
   const title=create('div','unit-title'),read=create('output','reading');
   const titleText=full(s.target);
   title.append(create('strong','',titleText),read);
   const control=create('div',isKnob?'dial':'rail');
   control.tabIndex=0;control.setAttribute('role','slider');
   control.setAttribute('aria-label',titleText);
   control.setAttribute('aria-valuemin',isPitch?'-200':'0');
   control.setAttribute('aria-valuemax',isPitch?'200':'127');
   control.setAttribute('aria-orientation',isKnob?'vertical':'horizontal');
   control.append(create('i'));
   if(!isPitch)control.append(create('span','cc-id',titleText===ccName(s.target)?'MIDI':ccName(s.target)));
   const actions=create('div','unit-actions');
   const spring=create('button','returnMode'),reset=create('button','unit-reset','↺');
   reset.title=tr('Reset|Sıfırla|Zurücksetzen')+' · '+titleText;reset.setAttribute('aria-label',reset.title);
   reset.onclick=()=>ctl.reset(i);
   returnButton(spring,i);drag(control,i);
   actions.append(spring,reset);container.append(title,control,actions);
   widgets.set(i,{slot:s,control,read});return container;
 }
 function assignment(s,i){
   const label=create('label'),select=create('select');
   label.append(create('span','',tr(ctl.mode==='knobs'?'Knob|Potansiyometre|Regler':'Slider|Sürgü|Schieber')+' '+i),select);
   for(const t of StripControls.targets){
    const title=full(t),num=ccName(t);
    select.append(new Option(title===num?num:title+' · '+num,t));
   }
   select.value=s.target;
   select.onchange=()=>{
     if(!ctl.setTarget(i,select.value))return;
     render();changed();
     $('assignments').querySelectorAll('select')[i-1].focus({preventScroll:true});
   };
   return label;
 }
 function render(){
   const isPlay=ctl.mode==='play',isKnobs=ctl.mode==='knobs';
   for(const b of banks())b.setAttribute('aria-pressed',String(b.dataset.bank===ctl.mode));
   $('deck').dataset.mode=ctl.mode;
   $('stripHint').textContent=tr(isPlay?
     'Slide across the Touch Bar keys. Pitch spans ±2 semitones.|Touch Bar tuşlarında kaydır. Pitch aralığı ±2 yarım ses.|Über die Tasten gleiten. Pitch umfasst ±2 Halbtöne.':
     isKnobs?'Drag up or down on screen. Slide sideways on the Touch Bar. Hold Shift for fine adjustments on screen.|Ekranda yukarı aşağı, Touch Bar’da sağa sola sürükle. Ekranda ince ayar için Shift’i basılı tut.|Am Bildschirm vertikal ziehen, auf der Touch Bar horizontal. Umschalttaste für Feineinstellungen am Bildschirm.':
     'Shape held notes with these sliders. Double-click a control to reset it.|Basılı notaları sürgülerle şekillendir. Sıfırlamak için bir kontrole çift tıkla.|Gehaltene Noten mit den Schiebern formen. Doppelklick setzt einen Regler zurück.');
   $('keys').hidden=!isPlay;$('assignments').hidden=$('ccHint').hidden=isPlay;
   $('pots').replaceChildren();$('pitchSlot').replaceChildren();$('assignments').replaceChildren();
   widgets.clear();
   ctl.slots.forEach((s,i)=>{
    if(s.kind==='keys')return;
    if(s.kind==='sustain'){drag($('hold'),i);returnButton($('sustainMode'),i);return;}
    (s.kind==='pitch'?$('pitchSlot'):$('pots')).append(widget(s,i));
    if(!isPlay&&s.kind!=='pitch')$('assignments').append(assignment(s,i));
   });
   list($('stripPresets').value);
   refresh();
 }
 function route(armed,settings,routeText){
   const port=id=>$(id).selectedOptions[0]?.textContent||'—';
   $('stripRouting').textContent=(armed?tr('Live|Canlı|Aktiv'):tr('Standby|Beklemede|Bereit'))+'  ·  '+routeText+
     '  ·  In  '+port('input')+(settings.route==='audio'?'':'  ·  Out  '+port('output')+'  ·  Ch '+settings.channel);
 }
 for(const b of banks())b.onclick=()=>mode(b.dataset.bank);
 $('goMidi').onclick=()=>open('midi');
 $('helpStrip').onclick=()=>open('helper');$('helpKnobs').onclick=()=>open('knobs');
 $('resetStrip').onclick=clear;
 $('alsoSurfaces').onchange=()=>{guardSurfaces();save();};
 $('saveStrip').onclick=()=>{
   const key=$('presetName').value.trim();
   if(!key){$('presetName').focus();$('presetMessage').textContent=tr('Name your layout.|Düzene ad ver.|Name eingeben.');return;}
   presets.set(key,ctl.config());list(key);
   if(save())$('presetMessage').textContent=tr('Saved|Kaydedildi|Gespeichert')+' · '+key;
 };
 $('stripPresets').onchange=e=>{
   const key=e.target.value;
   $('presetName').value=key;$('deleteStrip').disabled=!key;$('presetMessage').textContent='';
   if(presets.has(key)){clear();ctl.load(presets.get(key));render();save();}
 };
 $('deleteStrip').onclick=()=>{
   if(!presets.delete($('stripPresets').value))return;
   $('presetName').value='';changed();
 };
 function handle(e){
   if(e.mode!==ctl.mode||!Number.isInteger(e.index)||!ctl.slots[e.index])return;
   if(e.down&&!e.cancelled)ctl.touch(e.index,e.owner,snap(ctl.slots[e.index],e.value));
   else ctl.end(e.owner,e.cancelled);
 }
 function legacy(index,value){
   if(ctl.mode!=='play')return;
   ctl.touch(index,'legacy',value);ctl.end('legacy');
 }
 return {mode,render,paint,route,clear,handle,legacy,get current(){return ctl.mode;}};
};
})();
