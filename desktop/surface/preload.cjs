'use strict';
const {contextBridge,ipcRenderer}=require('electron');
const listen=(channel,fn)=>{
  const handle=(_event,data)=>fn(data);
  ipcRenderer.on(channel,handle);
  return ()=>ipcRenderer.removeListener(channel,handle);
};
contextBridge.exposeInMainWorld('macPanel',{
  connect:()=>ipcRenderer.invoke('surface:connect'),
  send:message=>ipcRenderer.send('surface:command',message),
  onEvent:fn=>listen('surface:event',fn)
});
contextBridge.exposeInMainWorld('dictation',{
  tactile:(text,language,rate)=>ipcRenderer.invoke('dictation:tactile',text,language,rate),
  cancelTactile:()=>ipcRenderer.send('dictation:cancel-tactile'),
  status:()=>ipcRenderer.invoke('dictation:status'),
  model:()=>ipcRenderer.invoke('dictation:model'),
  transcribe:(provider,language,samples)=>ipcRenderer.invoke('dictation:transcribe',provider,language,samples),
  copy:text=>ipcRenderer.invoke('dictation:copy',text),
  onLanguage:fn=>listen('dictation:language',fn)
});
