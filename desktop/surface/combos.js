// SPDX-License-Identifier: AGPL-3.0-or-later
'use strict';
(()=>{
  // Only restore musical assignments. A scene can never start capture, change ports,
  // change a tuning, grab clicks or turn on the actuator.
  const pad=(role,xTarget='pitch',yTarget='mod')=>({role,xTarget,yTarget,areaTarget:'off'});
  const pair=(title,trackpad,mouse,lid,bank)=>({title,trackpad,mouse,lid,bank,together:true});
  const factory=[
    pair('Trackpad lead + mouse bend|Trackpad solo + fareyle bend|Trackpad-Solo + Maus-Bend',
      pad('glide'),pad('helper'),'sustain','knobs'),
    pair('Mouse lead + trackpad FX|Fareyle solo + trackpad efektleri|Maus-Solo + Trackpad-Effekte',
      pad('helper','filter','wah'),pad('fretless'),'expression','play'),
    pair('Drums + melody|Davul + melodi|Drums + Melodie',
      pad('drums'),pad('keys'),'sustain','helper'),
    pair('Two instruments|İki çalgı|Zwei Instrumente',
      pad('keys'),pad('glide'),'expression','knobs'),
    pair('Two helpers + Touch Bar keys|İki yardımcı + Touch Bar piyano|Zwei Helfer + Touch Bar-Klaviatur',
      pad('helper'),pad('helper','filter','wah'),'expression','play'),
    pair('Touch Bar solo|Touch Bar solo|Touch Bar solo',pad('off'),pad('off'),'sustain','play')
  ];
  function take({role,xTarget,yTarget,areaTarget}){return {role,xTarget,yTarget,areaTarget};}
  function snapshot(profiles,lid,bank,together){
    return {trackpad:take(profiles.trackpad),mouse:take(profiles.mouse),lid,bank,together};
  }
  function valid(scene,roles,cc){
    const has=(dict,key)=>typeof key==='string' && Object.hasOwn(dict,key);
    return !!scene && ['play','helper','knobs'].includes(scene.bank) && has(cc,scene.lid)
      && typeof scene.together==='boolean' && ['trackpad','mouse'].every(id=>{
        const p=scene[id];
        return p && has(roles,p.role) && has(cc,p.xTarget) && has(cc,p.yTarget)
          && (p.xTarget==='off'||p.xTarget!==p.yTarget)
          && ['off','expression','sustain'].includes(p.areaTarget);
      });
  }
  function apply(scene,profiles){
    for(const id of ['trackpad','mouse'])Object.assign(profiles[id],take(scene[id]));
  }
  function assign(p,key,value){
    if((key==='xTarget'||key==='yTarget') && value!=='off'){
      const other=key==='xTarget'?'yTarget':'xTarget';
      if(p[other]===value)p[other]=p[key]===value?'off':p[key];
    }
    p[key]=value;
  }
  const api={factory,snapshot,valid,apply,assign};
  if(typeof module!=='undefined')module.exports=api;
  else window.MacCombos=api;
})();
