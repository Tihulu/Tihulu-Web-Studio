'use strict';
const {spawn}=require('node:child_process');
const {join}=require('node:path');
const {createInterface}=require('node:readline');

function createDawPairing({app,shell,platform=process.platform,start=spawn,resources=process.resourcesPath,desktop=process.env.XDG_CURRENT_DESKTOP||''}) {
  let macPanel;
  function openMac() {
    if(macPanel){
      if(macPanel.child.stdin.writable)macPanel.child.stdin.write('focus\n');
      return macPanel.ready;
    }
    const root=app.isPackaged?join(resources,'native'):join(app.getAppPath(),'native','build');
    const executable=join(root,'Tihulu Mac Studio.app','Contents','MacOS','TihuluMacStudio');
    const child=start(executable,['--bluetooth-midi-panel'],{stdio:['pipe','pipe','ignore']});
    const owner={child};
    macPanel=owner;
    owner.ready=new Promise((resolve,reject)=>{
      const lines=createInterface({input:child.stdout});
      const timeout=setTimeout(()=>{child.kill();reject(new Error('Bluetooth MIDI window did not open'));},12000);
      timeout.unref?.();
      lines.on('line',line=>{if(line==='bluetooth-midi-panel-ready'){clearTimeout(timeout);resolve();}});
      child.stdin.on('error',()=>{});
      function done(error){
        clearTimeout(timeout);lines.close();
        if(macPanel===owner)macPanel=undefined;
        reject(error instanceof Error?error:new Error('Bluetooth MIDI window closed'));
      }
      child.once('error',done);child.once('close',done);
    });
    return owner.ready;
  }
  async function openLinux() {
    const cosmic=['cosmic-settings',['bluetooth']], gnome=['gnome-control-center',['bluetooth']];
    const kde=['systemsettings',['kcm_bluetooth']], blueman=['blueman-manager',[]];
    const candidates=/cosmic/i.test(desktop)?[cosmic,gnome,blueman,kde]:
      /kde/i.test(desktop)?[kde,blueman,gnome,cosmic]:[gnome,blueman,cosmic,kde];
    for(const [command,args] of candidates){
      const opened=await new Promise(resolve=>{
        const child=start(command,args,{detached:true,stdio:'ignore'});
        child.once('error',()=>resolve(false));
        child.once('spawn',()=>{child.unref();resolve(true);});
      });
      if(opened)return;
    }
    throw new Error('No system Bluetooth settings application found');
  }
  return {
    async open(){
      if(platform==='darwin')return openMac();
      if(platform==='win32')return shell.openExternal('ms-settings:bluetooth');
      if(platform==='linux')return openLinux();
      throw new Error('System Bluetooth settings are unavailable');
    },
    close(){if(macPanel && !macPanel.child.stdin.destroyed)macPanel.child.stdin.end();}
  };
}
module.exports={createDawPairing};
