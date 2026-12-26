'use strict';
const {createSurfaceHost}=require('./surface-host.cjs');
const {mountSurface}=require('./window-surface.cjs');
const pages=['map','trackpad','mouse','lid','touchbar','midi','dictation','knobs','helper'];
const backgroundMode=value=>['instruments','midi'].includes(value)?value:'stop';
function registerPanel({app,ipcMain,TouchBar,trusted,windowFor,screen,makeHost=createSurfaceHost,mount=mountSurface}) {
  let armed=false, background='stop', awaitingStart=false, strip, source='auto', mt=false, usingWindow=false;
  function route(){
    const next=!!strip && (source==='window'||source==='auto'&&!mt);
    if(next!==usingWindow){
      usingWindow=next;
      emit({type:'surfaceRoute',via:next?'window':'native'});
    }
    strip?.mode(armed&&!awaitingStart,usingWindow);
  }
  function emit(event){
    const win=windowFor();
    if(!win || win.isDestroyed() || win.webContents.isDestroyed())return;
    if(event.type==='disconnected'){armed=false;awaitingStart=false;route();}
    if(event.type==='devices'){mt=!!event.trackpad;route();}
    if(event.type==='capture'){
      if(awaitingStart&&!event.active)return;
      if(event.active&&!armed){host.send({type:'stop'});return;}
      if(!event.active)armed=false;
      awaitingStart=false; route();strip?.report();
    }
    if(event.type==='contacts'||event.type==='lid'){
      // Only the native device stream can deliver matching releases outside the window.
      if(!armed||(!win.isFocused()&&(background!=='instruments'||event.via==='window')))return;
    }
    if(['button','touchbar','bar','expression','sustain'].includes(event.type)&&(!armed||!win.isFocused()))return;
    // One owner per finger. No duplicate notes from the AppKit fallback.
    if(event.type==='contacts'&&event.source==='trackpad'&&usingWindow!==(event.via==='window'))return;
    if(event.type==='midiIn'&&!armed)return;
    win.webContents.send('surface:event',event);
  }
  const host=makeHost({app,emit});
  let normal;
  function compact(win,enabled){
    if(enabled && !normal && !win.isFullScreen() && !win.isMaximized()){
      normal={bounds:win.getBounds(),pinned:win.isAlwaysOnTop()};
      const area=screen.getDisplayMatching(normal.bounds).workArea;
      const width=Math.min(area.width,610),height=Math.min(area.height,395);
      const x=Math.min(normal.bounds.x,area.x+area.width-width);
      const y=Math.min(normal.bounds.y,area.y+area.height-height);
      win.setBounds({width,height,x:Math.max(area.x,x),y:Math.max(area.y,y)});
      win.setAlwaysOnTop(true);
    }else if(!enabled && normal){
      const {bounds,pinned}=normal;
      normal=undefined;
      if(!win.isFullScreen())win.setBounds(bounds);
      win.setAlwaysOnTop(pinned);
    }
    emit({type:'compact',enabled:!!normal,blocked:enabled&&!normal});
  }
  const restoreClicks=()=>host.send({type:'clickGuard',enabled:false});
  function stop() {
    armed=false;background='stop';awaitingStart=false;route();
    host.send({type:'stop'});
    emit({type:'disarmed'});
  }
  ipcMain.handle('surface:connect',async e=>{
    if(!trusted('mac',e)||!host.available())return false;
    try{
      await host.open();
      if(!trusted('mac',e))return false;
      if(strip)strip.report();else emit({type:'touchbarPresence',available:false,driver:'buttons'});
      return host.send({type:'status'});
    }catch{return false;}
  });
  ipcMain.on('surface:command',(e,cmd)=>{
    if(!trusted('mac',e)||!cmd||typeof cmd.type!=='string')return;
    if(cmd.type==='stop'){stop();return;}
    if(cmd.type==='compact'){
      if(typeof cmd.enabled==='boolean' && (!cmd.enabled||windowFor().isFocused()))compact(windowFor(),cmd.enabled);
      return;
    }
    if(cmd.type==='clickGuard'){
      if(cmd.enabled===false){restoreClicks();return;}
      if(cmd.enabled!==true||!armed||awaitingStart||!windowFor().isFocused()){
        emit({type:'clickGuard',enabled:false,reason:'inactive'});return;
      }
    }
    if(cmd.type==='barState'){strip?.state(cmd);return;}
    if(cmd.type==='source'){
      if(['auto','native','window'].includes(cmd.source)){
        source=cmd.source;route();
        emit({type:'surfaceRoute',via:usingWindow?'window':'native',available:!!strip});
      }
      return;
    }
    if(cmd.type==='background'){
      if(armed&&windowFor().isFocused())background=backgroundMode(cmd.mode);
      return;
    }
    if(cmd.type==='start'){
      if(!windowFor().isFocused()){if(!armed)emit({type:'disarmed'});return;}
      // Commit the policy before the asynchronous capture acknowledgement.
      background=backgroundMode(cmd.background);
      armed=host.send({type:'start'});awaitingStart=armed;
      if(!armed)emit({type:'disconnected'});
      return;
    }
    if(!armed&&!['status','panic'].includes(cmd.type))return;
    if(!host.send(cmd)&&armed){stop();emit({type:'sendFailed'});}
  });
  function page(section){if(pages.includes(section))emit({type:'page',section});}
  function bind(win){
    // Keep recovery keys independent of renderer focus and form controls.
    win.webContents.on('before-input-event',(event,key)=>{
      if(key.type!=='keyDown'||!win.isFocused()||!armed)return;
      if(key.key==='Escape')stop();
      if(key.meta&&key.shift&&key.code==='KeyL'){
        event.preventDefault();restoreClicks();
      }
    });
    win.on('blur',()=>{
      restoreClicks();
      if(armed&&background==='stop'){stop();return;}
      strip?.mode(false,false);
      emit({type:armed&&background==='instruments'?'releaseWindow':'releaseSurfaces'});
    });
    win.on('focus',()=>{route();strip?.report();});
    win.on('unresponsive',stop);
    win.webContents.on('did-start-loading',()=>{stop();if(normal)compact(win,false);});
    win.webContents.on('render-process-gone',stop);
    win.on('closed',()=>{
      normal=undefined;strip?.detach();strip=undefined;armed=false;awaitingStart=false;background='stop';
      mt=false;source='auto';usingWindow=false;void host.close();
    });
    try{strip=mount(app,win,emit);return;}
    catch(error){console.warn('Window surface unavailable',error.message);}
    if(!TouchBar||!win.setTouchBar)return;
    try{
      const {TouchBarButton,TouchBarSlider}=TouchBar;
      const button=(label,fn)=>new TouchBarButton({label,click:()=>{if(win.isFocused())fn();}});
      const items=Array.from({length:8},(_,index)=>button(String(index+1),()=>emit({type:'bar',index})));
      items.push(new TouchBarSlider({label:'CC11',minValue:0,maxValue:127,value:127,change:value=>emit({type:'expression',value})}));
      items.push(button('Hold',()=>emit({type:'sustain'})),button('Stop',stop));
      win.setTouchBar(new TouchBar({items}));
    }catch(error){console.warn('Touch Bar is unavailable',error.message);}
  }
  return {bind,page,emit,available:()=>process.platform==='darwin',close:()=>host.close()};
}
module.exports={registerPanel};
