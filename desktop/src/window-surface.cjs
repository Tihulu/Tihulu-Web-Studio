// SPDX-License-Identifier: AGPL-3.0-or-later
'use strict';
const path=require('node:path');
const layouts={
  play:['keys','pitch','slider','sustain'],
  helper:['pitch','slider','slider','slider','sustain'],
  knobs:['pitch','knob','knob','knob','knob','sustain']
};
const label=s=>typeof s==='string' && s.length<=16 && !/[\p{Cc}\p{Cf}]/u.test(s);
function encodeBar(cmd){
  if (!cmd || typeof cmd.mode!=='string' || !Object.hasOwn(layouts,cmd.mode) ||
      !Array.isArray(cmd.labels) || cmd.labels.length!==8 || !Array.from(cmd.labels).every(label) ||
      !Array.isArray(cmd.keys) || cmd.keys.length>8 ||
      !Array.from(cmd.keys).every(k=>Number.isInteger(k)&&k>=0&&k<8) ||
      typeof cmd.hold!=='boolean' || !Array.isArray(cmd.slots))return null;
  const kinds=layouts[cmd.mode], slots=[];
  if(cmd.slots.length!==kinds.length)return null;
  for(const slot of cmd.slots){
    if(!slot || slot.kind!==kinds[slots.length] || !label(slot.label) ||
       !Number.isFinite(slot.value) || slot.value<0 || slot.value>1 ||
       (slot.spring!==undefined && typeof slot.spring!=='boolean'))return null;
    slots.push({kind:slot.kind,label:slot.label,value:slot.value,spring:slot.spring===true});
  }
  // Only bounded, serializable fields cross the native boundary.
  return JSON.stringify({mode:cmd.mode,labels:cmd.labels,keys:cmd.keys,hold:cmd.hold,slots});
}
function mountSurface(app,win,emit) {
  const root=app.isPackaged?path.join(process.resourcesPath,'native'):path.join(app.getAppPath(),'native','build');
  const device=require(path.join(root,'WindowSurface.node'));
  if(!device.bind(win.getNativeWindowHandle()))throw new Error('WindowSurface binding failed');
  let live=false, indirect=false, shown=false, timer=null, detached=false;
  function drain(){
    const events=device.drain();
    if(!events)return;
    for(const event of JSON.parse(events)){
      if(event.type==='touchbarPresence') {shown=event.available;emit(event);}
      else if(live&&win.isFocused()){
        if(event.type==='windowContacts'&&indirect)emit({...event,type:'contacts',source:'trackpad',via:'window'});
        if(event.type==='touchbar'||event.type==='windowReset')emit(event);
      }
    }
  }
  function mode(active,local){
    if(detached)return;
    const on=!!active&&win.isFocused();
    if(on===live&&indirect===!!local)return;
    live=on;indirect=!!local;
    if(timer)clearInterval(timer);
    device.mode(live,indirect);
    drain();
    timer=live?setInterval(drain,8):null;
  }
  function state(cmd){
    if(detached)return;
    const payload=encodeBar(cmd);
    if(payload)device.state(payload);
  }
  function report(){
    if(!detached){drain();emit({type:'touchbarPresence',available:shown,driver:'native'});}
  }
  function detach(){if(detached)return;detached=true;clearInterval(timer);device.detach();}
  return {mode,state,report,detach};
}
module.exports={mountSurface,encodeBar};
