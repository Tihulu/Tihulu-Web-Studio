// SPDX-License-Identifier: AGPL-3.0-or-later
'use strict';
(()=>{
const $=id=>document.getElementById(id);
window.createMacMap=({api,profiles,s,roleLabels,cc,strip,player,note,drumLabels,open,tr,apply,redraw,plot,fingers})=>{
 const {factory,snapshot,valid,assign}=MacCombos;
 const storage='tihulu.surface.assignments.v1';
 const ids=['trackpad','mouse'],names={trackpad:'Trackpad',mouse:'Magic Mouse'};
 const roles={play:'Keys|Piyano|Klaviatur',helper:'MIDI Helper',knobs:'Knobs|Düğmeler|Drehregler'};
 const scenes=new Map(),devices={};
 let editing='',comboKey='',compact=false,guarded=false,guardReason='',lastShape='';
 try{
   const list=JSON.parse(localStorage.getItem(storage));
   if(Array.isArray(list))for(const item of list){
     if(!Array.isArray(item))continue;
     const [name,scene]=item;
     if(typeof name==='string' && name.trim() && name.length<=40 && valid(scene,roleLabels,cc))scenes.set(name,scene);
   }
 }catch{}
 const current=()=>snapshot(profiles,s.lid,strip.current,$('alsoSurfaces').checked);
 const sceneFor=key=>key.startsWith('u')?scenes.get(key.slice(1)):factory[Number(key.slice(1))];
 function comboList(){
   $('combo').replaceChildren(new Option(tr('Custom setup|Özel düzen|Eigene Belegung'),''),
     ...factory.map((v,i)=>new Option(tr(v.title),'f'+i)),
     ...[...scenes.keys()].map(n=>new Option(n,'u'+n)));
   $('combo').options[0].disabled=true;
 }
 function syncCombo(){
   const scene=current();
   const same=v=>v && JSON.stringify(snapshot(v,v.lid,v.bank,v.together))===JSON.stringify(scene);
   if(!comboKey || !same(sceneFor(comboKey)))comboKey=[...$('combo').options].find(o=>o.value&&same(sceneFor(o.value)))?.value||'';
   $('combo').value=comboKey;
   $('comboDelete').disabled=!comboKey.startsWith('u');
 }
 function persist(){
   try{localStorage.setItem(storage,JSON.stringify([...scenes]));}
   catch{$('comboMessage').textContent=tr('Could not save on this Mac.|Bu Mac’e kaydedilemedi.|Speichern fehlgeschlagen.');return false;}
   $('comboMessage').textContent='';comboList();syncCombo();return true;
 }
 function use(scene){
   if(!valid(scene,roleLabels,cc))return;
   MacCombos.apply(scene,profiles);
   s.lid=scene.lid;$('lid').value=s.lid;
   $('alsoSurfaces').checked=scene.together;
   $('alsoSurfaces').dispatchEvent(new Event('change'));
   strip.mode(scene.bank);
   apply();
 }
 $('combo').onchange=()=>{
   comboKey=$('combo').value;
   if(!comboKey)return;
   $('comboName').value=editing=comboKey.startsWith('u')?comboKey.slice(1):'';
   $('comboMessage').textContent='';use(sceneFor(comboKey));
 };
 $('comboSave').onclick=()=>{
   const key=$('comboName').value.trim();
   if(!key){$('comboName').focus();return;}
   const prior=scenes.get(key);
   if(prior&&comboKey!=='u'+key&&editing!==key){
     $('comboMessage').textContent=tr('Select that preset first to update it.|Güncellemek için önce o ayarı seç.|Zum Ändern zuerst dieses Preset wählen.');return;
   }
   scenes.set(key,current());comboKey='u'+key;
   if(persist()){editing=key;$('comboMessage').textContent=tr('Saved|Kaydedildi|Gespeichert')+' · '+key;}
   else {if(prior)scenes.set(key,prior);else scenes.delete(key);syncCombo();}
 };
 $('comboDelete').onclick=()=>{
   if(!comboKey.startsWith('u'))return;
   const key=comboKey.slice(1),value=scenes.get(key);
   scenes.delete(key);comboKey='';
   if(persist())$('comboName').value=editing='';else{scenes.set(key,value);syncCombo();}
 };
 $('swap').onclick=()=>{const v=current();use({...v,mouse:v.trackpad,trackpad:v.mouse});};
 const mirror=(from,to,type)=>$(from).addEventListener(type,()=>{
   if($(to).type==='checkbox')$(to).checked=$(from).checked;
   else $(to).value=$(from).value;
   $(to).dispatchEvent(new Event(type));
 });
 mirror('mapLid','lid','change');mirror('mapFeel','haptic','change');
 mirror('mapGain','gain','input');mirror('mapTogether','alsoSurfaces','change');
 $('mapTogether').addEventListener('change',syncCombo);
 $('mapStrip').onchange=()=>{strip.mode($('mapStrip').value);syncCombo();redraw();};
 $('mapPulse').onclick=()=>$('pulse').click();
 $('mapAngle').onclick=()=>open('lid');$('mapKeys').onclick=()=>open('touchbar');
 $('mapMidi').onclick=()=>open('midi');
 $('compact').onclick=()=>api.send({type:'compact',enabled:!compact});
 function setCompact(enabled){
   compact=enabled;document.body.classList.toggle('compact',enabled);
   $('compact').setAttribute('aria-pressed',String(enabled));
   $('compact').textContent=tr(enabled?'Expand|Genişlet|Vergrößern':'Float on top|Üstte küçük pencere|Schwebendes Fenster');
   redraw();
 }
 const guardHint='All mice · left and right clicks paused. ⌘⇧L restores clicks. Esc stops playback.|Tüm farelerde sol ve sağ tıklama kapalı. ⌘⇧L ile aç. Esc çalmayı durdurur.|Alle Mäuse · Links- und Rechtsklick gesperrt. ⌘⇧L gibt Klicks frei. Esc stoppt die Wiedergabe.';
 function guardUI(){
   $('guard').setAttribute('aria-pressed',String(guarded));
   $('guard').textContent=tr(guarded?'Unlock · ⌘⇧L|Kilidi aç · ⌘⇧L|Freigeben · ⌘⇧L':'Block clicks|Tıklamayı kilitle|Klicks sperren');
   $('guard').title=tr('Blocks left and right clicks on all pointing devices while this window is active. ⌘⇧L to unlock.|Pencere etkinken tüm aygıtların sol ve sağ tıklamasını kapatır. ⌘⇧L ile aç.|Sperrt Links- und Rechtsklick aller Zeigegeräte im aktiven Fenster. ⌘⇧L zum Freigeben.');
   const info=$('guardInfo');
   info.dataset.on=String(guarded);
   info.textContent=tr(guarded?guardHint:guardReason==='permission'?
     'Clicks are active. Allow Accessibility in System Settings → Privacy & Security, then try again.|Tıklamalar açık. Sistem Ayarları → Gizlilik ve Güvenlik → Erişilebilirlik izni verip tekrar dene.|Klicks aktiv. Unter Datenschutz & Sicherheit → Bedienungshilfen Zugriff erlauben und erneut versuchen.':
     ['unavailable','timeout','inactive'].includes(guardReason)?
     'Click lock unavailable. Clicks are active.|Kilit kullanılamıyor. Tıklamalar açık.|Sperre nicht verfügbar. Klicks sind aktiv.':'');
   info.hidden=!info.textContent;
 }
 $('guard').onclick=()=>api.send({type:'clickGuard',enabled:!guarded});
 function event(e){
   if(e.type==='compact'){
     setCompact(e.enabled);window.scrollTo(0,0);
     if(e.blocked)$('notice').textContent=tr('Leave full screen or unzoom the window first.|Önce tam ekrandan çık veya pencereyi küçült.|Zuerst den Vollbildmodus beenden oder das Fenster verkleinern.');
   }else if(e.type==='clickGuard'){
     guarded=!!e.enabled;guardReason=e.reason;guardUI();
   }
 }
 function options(el,dict){el.replaceChildren(...Object.entries(dict).map(([v,l])=>new Option(tr(l),v)));}
 for(const id of ids){
   const el=$('miniDevice').content.firstElementChild.cloneNode(true),q=sel=>el.querySelector(sel);
   const d=devices[id]={el,title:q('.edit-device'),role:q('.map-role'),x:q('.map-x'),y:q('.map-y'),light:q('.light'),
     tuning:q('.map-tuning'),canvas:q('canvas'),guide:q('.map-guide'),read:q('.map-readout')};
   el.dataset.device=id;d.canvas.id=id+'Live';d.title.textContent=names[id];d.title.onclick=()=>open(id);
   for(const [field,k] of [[d.role,'role'],[d.x,'xTarget'],[d.y,'yTarget']]){
     field.onchange=()=>{assign(profiles[id],k,field.value);apply();};
   }
   $('mapDevices').append(el);
   new ResizeObserver(redraw).observe(d.canvas);
 }
 function render(){
   comboList();options($('mapLid'),cc);options($('mapStrip'),roles);
   for(const id of ids){
     const d=devices[id];
     options(d.role,roleLabels);options(d.x,cc);options(d.y,cc);
     for(const [field,text] of [[d.role,tr('Play mode|Çalım biçimi|Spielweise')],[d.x,'X'],[d.y,'Y']])field.setAttribute('aria-label',names[id]+' · '+text);
   }
   lastShape='';guardUI();setCompact(compact);
 }
 function guide(id){
   const d=devices[id],p=profiles[id],g=d.guide,b=player.profiles[id];
   const kit=p.role==='drums',tuned=['glide','keys','fretless'].includes(p.role),helper=p.role==='helper';
   d.role.value=p.role;d.x.value=p.xTarget;d.y.value=p.yTarget;
   d.x.parentNode.hidden=d.y.parentNode.hidden=!helper;
   d.tuning.hidden=helper;
   d.tuning.textContent=tuned?note(p.root,true)+' · '+PocketScales.scaleLabel(PocketScales.getScale(p.scale),document.documentElement.lang):
     kit?p.grid+' × '+p.grid+' · Ch 10':p.role==='off'?'':tr(roleLabels[p.role]);
   d.tuning.title=d.tuning.textContent;
   g.className='map-guide '+(!kit&&!tuned?'axes':p.role);
   g.style.gridTemplateColumns=g.style.gridTemplateRows=kit?'repeat('+p.grid+',minmax(0,1fr))':'';
   const cells=kit?b.drumNotes.map(n=>drumLabels[n]||String(n)):tuned?b.pitches.map(n=>note(n,true)):
     helper?['↑ '+tr(cc[p.yTarget]),tr(cc[p.xTarget])+' →']:[tr(roleLabels[p.role])];
   g.replaceChildren(...cells.map((label,i)=>{
     const span=document.createElement('span');
     span.textContent=tuned&&i%Math.ceil(cells.length/10)!==0?'':label;
     if(tuned&&Math.abs((b.pitches[i]-p.root)%12)<.001)span.className='root';
     if(p.role==='fretless')span.style.left=100*(b.pitches[i]-b.low)/(b.high-b.low||1)+'%';
     return span;
   }));
 }
 function update({armed,lights}){
   $('guard').disabled=!armed;
   if(!armed&&guarded){guarded=false;guardReason='';guardUI();}
   for(const id of ids){
     const d=devices[id],v=lights[id];
     d.light.textContent=v.text;d.light.dataset.on=String(armed&&v.ok);
   }
   $('mapLid').value=s.lid;$('mapStrip').value=strip.current;
   $('mapTogether').checked=$('alsoSurfaces').checked;
   $('mapPulse').disabled=$('pulse').disabled;$('mapGain').disabled=$('gain').disabled;
   $('mapFeel').checked=s.haptic;$('mapGain').value=s.gain;
   $('mapLevel').textContent=Math.round(100*s.gain)+'%';
   $('mapPulse').title=$('motor').textContent;
   const shape=JSON.stringify(ids.map(id=>[profiles[id].role,profiles[id].scale,profiles[id].root,player.profiles[id]]));
   if(lastShape!==shape){lastShape=shape;ids.forEach(guide);}
   syncCombo();
 }
 function draw(){
   for(const id of ids){
     const d=devices[id],p=profiles[id],pts=fingers[id],grid=p.grid;
     plot(d.canvas.id,id);
     const cells=d.guide.children,n=cells.length;
     const hits=new Set();
     const values=pts.map(pt=>{
       if(p.role==='drums')hits.add(Math.min(grid-1,Math.floor(pt.y*grid))*grid+Math.min(grid-1,Math.floor(pt.x*grid)));
       if(['keys','glide'].includes(p.role))hits.add(Math.min(n-1,Math.floor(n*pt.x)));
       const voice=player.voices.get(id+':'+pt.id);
       return voice?note(player.pitch(voice)):'X '+Math.round(pt.x*100)+'  Y '+Math.round((1-pt.y)*100);
     });
     for(let i=0;i<n;i++)cells[i].classList.toggle('played',hits.has(i));
     d.read.textContent=(compact?tr(roleLabels[p.role])+' · ':'')+(values.length?values.join('  /  '):tr('No contact|Temas yok|Kein Kontakt'));
   }
   $('mapDegrees').textContent=$('angle').textContent+' · '+Math.round($('meter').value*127);
   $('mapAngle').title=$('lidStatus').textContent;
   $('mapMeter').value=$('meter').value;
   const mode=strip.current,keys=mode==='play'?[...$('keys').children]:[...$('pots').querySelectorAll('[role=slider]')];
   let bars=$('miniBar').children;
   if(bars.length!==keys.length)$('miniBar').replaceChildren(...keys.map(()=>document.createElement('i')));
   keys.forEach((key,i)=>{
     bars[i].classList.toggle('on',key.classList.contains('played')||key.dataset.live==='true');
     bars[i].style.opacity=mode==='play'?'1':String(.35+.65*Number(key.getAttribute('aria-valuenow'))/127);
   });
   $('miniBank').textContent=$('barStatus').textContent;
   $('mapKeys').title=$('barNotes').textContent;
   const c=player.controls;
   $('liveMix').textContent='Pitch '+Math.round((c.pitch-.5)*400)+'¢     ·     CC1 '+Math.round(c.mod*127)+'     ·     CC11 '+Math.round(c.expression*127)+'     ·     CC64 '+Math.round(c.sustain*127)+'     ·     CC74 '+Math.round(c.filter*127)+'     ·     CC4 '+Math.round(c.wah*127);
 }
 return {event,render,update,draw,expand(){if(compact)api.send({type:'compact',enabled:false});}};
};
})();
