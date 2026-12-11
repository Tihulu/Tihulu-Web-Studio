// SPDX-License-Identifier: AGPL-3.0-or-later
'use strict';
const path=require('node:path');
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
    if(detached || !Array.isArray(cmd.labels)||cmd.labels.length!==8||
      !cmd.labels.every(s=>typeof s==='string'&&s.length<=12)||
      !Array.isArray(cmd.keys)||cmd.keys.length>8||!cmd.keys.every(k=>Number.isInteger(k)&&k>=0&&k<8)||
      !Number.isFinite(cmd.expression)||cmd.expression<0||cmd.expression>1)return;
    device.state(JSON.stringify({labels:cmd.labels,pedal:!!cmd.hold,positions:[null,cmd.expression,null],
      activeKeys:cmd.keys.map(cell=>({index:0,cell}))}));
  }
  function report(){
    if(!detached){drain();emit({type:'touchbarPresence',available:shown,driver:'native'});}
  }
  function detach(){if(detached)return;detached=true;clearInterval(timer);device.detach();}
  return {mode,state,report,detach};
}
module.exports={mountSurface};
