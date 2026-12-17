const {contextBridge,ipcRenderer}=require('electron');
const api={};
for(const name of ['state','open','focus','close','pin','tile','saveLayout','restoreLayout','language'])
  api[name]=(...args)=>ipcRenderer.invoke('desk:'+name,...args);
api.onState=fn=>{
  const listener=(_event,state)=>fn(state);
  ipcRenderer.on('desk:state',listener);
  return ()=>ipcRenderer.removeListener('desk:state',listener);
};
contextBridge.exposeInMainWorld('studio',Object.freeze(api));
