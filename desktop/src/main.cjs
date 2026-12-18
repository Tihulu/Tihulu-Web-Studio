'use strict';
const {app,BrowserWindow,screen,session,protocol,net,ipcMain,Menu,dialog,shell,TouchBar}=require('electron');
const fs=require('node:fs');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {registerPanel}=require('./panel.cjs');
const {registerDictation}=require('../dictation/main.cjs');
const {deviceChooser,pairing}=require('./bluetooth.cjs');
const {createDawPairing}=require('./daw-pairing.cjs');
const {origin,install}=require('./protocol.cjs');
const {allowInstrumentMidi}=require('./midi-permissions.cjs');
const {externalLink}=require('./external-links.cjs');
const {paths,ids,names,normalizePrefs,fit,tileRects}=require('./workspace.cjs');

const root=path.join(__dirname,'..');
const wins=new Map();
const files={home:'renderer/index.html',mac:'surface/index.html',dictation:'dictation/index.html',connect:'connect/index.html'};
const homeURL=id=>pathToFileURL(path.join(root,files[id])).href;
const correctFile=(id,url)=>url?.split(/[?#]/)[0]===homeURL(id);
const studioURL=url=>{try {const u=new URL(url);return u.protocol==='tihulu:' && u.host==='studio';}catch{return false;}};
const cameraWindows=new Map([[origin+'/'+paths.hand,'hand'],[origin+'/camera/index.html','hand'],[origin+'/'+paths.drums,'drums']]);
protocol.registerSchemesAsPrivileged([{scheme:'tihulu',privileges:{standard:true,secure:true,supportFetchAPI:true,corsEnabled:true,stream:true,codeCache:true}}]);
if(process.platform==='linux')app.commandLine.appendSwitch('enable-features','WebBluetooth');
const mac=registerPanel({app,ipcMain,TouchBar,screen,trusted,windowFor:()=>wins.get('mac')});
const dawPairing=createDawPairing({app,shell});
let prefs,settingsPath,quitting=false;

function state(){
  return {platform:process.platform,language:prefs.language,hasLayout:Array.isArray(prefs.layout),tools:ids.map(id=>{
    const w=wins.get(id);
    return {id,open:!!w,focused:w?.isFocused()??false,pinned:w?.requestedPin??false,available:id!=='mac'||mac.available()};
  })};
}
function publish(){
  if(!prefs || quitting)return;
  for(const id of ['home','connect']) {
    const w=wins.get(id);
    if(w && !w.isDestroyed())w.webContents.send('desk:state',state());
  }
}
function persist(){
  const tmp=settingsPath+'.tmp';
  fs.writeFileSync(tmp,JSON.stringify(prefs),'utf8');fs.renameSync(tmp,settingsPath);
}
function showWindow(w){if(w.isMinimized())w.restore();w.show();w.focus();}
function trusted(id,e){
  const w=wins.get(id);
  return !!w && w.webContents===e.sender && e.senderFrame===e.sender.mainFrame && correctFile(id,e.senderFrame.url);
}
function section(id,part,w) {
  const selector=({pocket:{pairing:'#pairing',internet:'#pairing',bluetooth:'#daw-pairing'},gamepad:{rumble:'#rumble',routing:'[data-view="routing"]'}})[id]?.[part];
  if(!selector || w.isDestroyed())return;
  const js=id==='pocket' ? "if(!document.querySelector('#mixer')?.open)document.querySelector('#mixer-open')?.click();" : '';
  const route=part==='routing' ? 'e?.click();' : '';
  // Show the relevant control without starting audio or contacting a relay.
  // A pending invitation must survive reopening the mixer from Connections.
  const button=part==='internet'?'#peer-internet':'#peer-quick';
  const focus=selector==='#pairing'
    ? `const qr=e?.querySelector('#peer-qr-card:not([hidden])');
       const target=qr?.querySelector('#peer-link') || e?.querySelector('${button}:enabled') || e?.querySelector('summary');
       (qr || e)?.scrollIntoView({block:qr?'center':'start'});
       target?.focus({preventScroll:true});
       if(!qr)target?.scrollIntoView({block:'nearest'});`
    : "e?.scrollIntoView({block:'center'});e?.focus();";
  w.webContents.executeJavaScript(`(()=>{${js}const e=document.querySelector(${JSON.stringify(selector)});if(e?.tagName==='DETAILS')e.open=true;${route}${focus}})()`).catch(()=>{});
}
function protect(w,id) {
  function cameraLink(target) {
    if(!['hand','drums','stage'].includes(id) || !studioURL(w.webContents.getURL()))return null;
    const tool=cameraWindows.get(target);
    return tool && tool!==id ? tool : null;
  }
  function openCamera(tool) {
    open(tool).catch(error=>dialog.showErrorBox(names[tool],error.message));
  }
  const isExternal=url=>externalLink(url,!files[id]);
  function navigation(e,target) {
    const camera=cameraLink(target);
    if(camera){e.preventDefault();openCamera(camera);return;}
    if((files[id] && correctFile(id,target)) || (!files[id] && studioURL(target)))return;
    e.preventDefault();
    if(isExternal(target))shell.openExternal(target).catch(()=>{});
  }
  w.webContents.on('will-navigate',navigation);
  w.webContents.on('will-redirect',navigation);
  w.webContents.on('will-frame-navigate',event=>{
    if(event.isMainFrame || event.url==='about:blank')return;
    // The public embed redirects http(s) links into another browser tab. Its
    // bundled tihulu: links must also leave the mounted Hand frame in place.
    // Only intercept a camera frame already loaded; initial Stage mounts and
    // same-instrument reloads still navigate normally.
    const current=cameraWindows.get(event.frame?.url?.split(/[?#]/)[0]);
    const camera=id==='stage' && current && cameraLink(event.url);
    if(camera && camera!==current){event.preventDefault();openCamera(camera);return;}
    if(files[id] || !studioURL(event.url))event.preventDefault();
  });
  w.webContents.setWindowOpenHandler(({url})=>{
    const camera=cameraLink(url);
    // Reuse a managed, sandboxed instrument window; never grant a raw popup
    // arbitrary tihulu: destinations or renderer-supplied window preferences.
    if(camera){openCamera(camera);return {action:'deny'};}
    if(!files[id] && (id==='gamepad'||id==='stage') && url==='about:blank')
      return {action:'allow',overrideBrowserWindowOptions:{webPreferences:{nodeIntegration:false,contextIsolation:true,sandbox:true,backgroundThrottling:false}}};
    if(isExternal(url))shell.openExternal(url).catch(()=>{});
    return {action:'deny'};
  });
  w.webContents.on('did-create-window',child=>{
    child.webContents.on('will-navigate',(e,url)=>{if(url!=='about:blank')e.preventDefault();});
    child.webContents.setWindowOpenHandler(()=>({action:'deny'}));
  });
}
async function open(id,part,layout) {
  if(id==='dictation'&&mac.available()){id='mac';part='dictation';}
  if(id==='mac'&&!mac.available())throw Error('Mac instruments require macOS');
  if(id!=='home' && !ids.includes(id))throw Error('Unknown studio');
  const existing=wins.get(id);
  if(existing){showWindow(existing);if(id==='mac')mac.page(part);else section(id,part,existing);return;}
  const owner=wins.get('home');
  const area=(layout?.bounds && Number.isFinite(layout.bounds.x) && Number.isFinite(layout.bounds.y)?
    screen.getDisplayNearestPoint({x:Math.round(layout.bounds.x),y:Math.round(layout.bounds.y)}):
    owner?screen.getDisplayMatching(owner.getBounds()):screen.getPrimaryDisplay()).workArea;
  const bounds=fit(layout?.bounds ?? (id==='home'?{width:1280,height:840}:null),area);
  const local=Object.hasOwn(files,id);
  const preload=id==='mac'?'surface/preload.cjs':id==='dictation'?'dictation/preload.cjs':'src/preload.cjs';
  const w=new BrowserWindow({...bounds,minWidth:340,minHeight:260,title:names[id]||'Tihulu Desktop Studio',show:false,
    backgroundColor:'#191a18',...(process.platform==='linux'?{icon:path.join(root,'renderer/tihulu.png')}:{}),alwaysOnTop:layout?.pinned===true,
    webPreferences:{sandbox:true,nodeIntegration:false,contextIsolation:true,backgroundThrottling:false,
      ...(local?{preload:path.join(root,preload)}:{partition:'persist:tihulu-instruments'})}});
  w.requestedPin=layout?.pinned===true;
  wins.set(id,w);protect(w,id);if(id==='mac')mac.bind(w);
  if(id==='pocket'||id==='stage')deviceChooser(w,dialog,()=>prefs.language);
  w.on('closed',()=>{
    if(wins.get(id)===w)wins.delete(id);
    publish();
    if(id==='home' && !quitting && !wins.size)app.quit();
  });
  w.on('focus',publish);w.on('blur',publish);
  w.on('always-on-top-changed',(_event,pinned)=>{w.requestedPin=pinned;publish();});
  try {
    if(local)await w.loadFile(path.join(root,files[id]),{query:{lang:prefs.language}});
    else await w.loadURL(origin+'/'+paths[id]);
    if(w.isDestroyed())return;
    if(id==='dictation')w.webContents.send('dictation:language',prefs.language);
    showWindow(w);if(id==='mac')mac.page(part);else section(id,part,w);publish();
  } catch(error){if(!w.isDestroyed())w.destroy();throw error;}
}
function safeAction(action,fn) {
  ipcMain.handle('desk:'+action,async(e,...args)=>{
    if(!trusted('home',e) && !trusted('connect',e))throw Error('Untrusted window');
    await fn(...args);publish();return state();
  });
}
function wireActions(){
  ipcMain.handle('desk:state',e=>{if(!trusted('home',e) && !trusted('connect',e))throw Error('Untrusted window');return state();});
  safeAction('open',(id,part)=>{if(!ids.includes(id))throw Error('Unknown tool');return open(id,part);});
  safeAction('focus',id=>{if(wins.has(id))showWindow(wins.get(id));});
  safeAction('close',id=>{if(!ids.includes(id))return;const w=wins.get(id);if(w)return new Promise(resolve=>{w.once('closed',resolve);w.close();});});
  safeAction('pin',(id,enabled)=>{const w=wins.get(id);if(w && ids.includes(id) && typeof enabled==='boolean'){w.setAlwaysOnTop(enabled);w.requestedPin=enabled;}});
  safeAction('tile',()=>{
    const tools=[...wins.entries()].filter(([id])=>id!=='home').map(([,w])=>w);
    const home=wins.get('home') || tools[0];
    if(!home)return;
    const rects=tileRects(tools.length,screen.getDisplayMatching(home.getBounds()).workArea);
    tools.forEach((w,i)=>{if(w.isMinimized())w.restore();if(w.isMaximized())w.unmaximize();w.setBounds(rects[i]);w.showInactive();});
  });
  safeAction('saveLayout',()=>{
    prefs.layout=ids.filter(id=>wins.has(id)).map(id=>{
      const w=wins.get(id);return w?{id,bounds:w.getNormalBounds(),pinned:w.requestedPin}:{id};
    });persist();
  });
  safeAction('restoreLayout',async()=>{
    for(const entry of prefs.layout || []){
      if(entry.id==='mac' && !mac.available())continue;
      if(!wins.has(entry.id)){await open(entry.id,undefined,entry);continue;}
      const w=wins.get(entry.id);
      if(w.isMinimized())w.restore();
      if(w.isMaximized())w.unmaximize();
      if(entry.bounds)w.setBounds(fit(entry.bounds,screen.getDisplayMatching(entry.bounds).workArea));
      w.setAlwaysOnTop(entry.pinned);w.requestedPin=entry.pinned;w.showInactive();
    }
  });
  safeAction('language',async code=>{
    if(!['en','tr','de'].includes(code))throw Error('Unknown language');
    prefs.language=code;persist();menu();
    wins.get('dictation')?.webContents.send('dictation:language',code);
    wins.get('mac')?.webContents.send('dictation:language',code);mac.emit({type:'language',code});
    const js=`localStorage.setItem('tihulu.desktop.language',${JSON.stringify(code)});window.dispatchEvent(new CustomEvent('tihulu-desktop-language',{detail:${JSON.stringify(code)}}))`;
    for (const [id,w] of wins) {
      if (!paths[id] || w.isDestroyed() || w.webContents.isCrashed()) continue;
      const mainFrame = w.webContents.mainFrame;
      if (mainFrame.isDestroyed() || mainFrame.detached) continue;
      for (const frame of mainFrame.framesInSubtree) {
        if (!frame.isDestroyed() && !frame.detached && studioURL(frame.url))
          frame.executeJavaScript(js).catch(()=>{});
      }
    }
  });
}
function menu() {
  const labels=({en:['Workspace','Show workspace','Window'],tr:['Çalışma alanı','Çalışma alanını göster','Pencere'],de:['Arbeitsbereich','Arbeitsbereich zeigen','Fenster']})[prefs.language];
  const items=[{label:labels[0],submenu:[{label:labels[1],accelerator:'CmdOrCtrl+Shift+0',click:()=>open('home')},{type:'separator'},
    ...ids.filter(id=>id!=='mac'||mac.available()).map(id=>({label:names[id],click:()=>open(id).catch(e=>dialog.showErrorBox(names[id],e.message))})),{type:'separator'},{role:'quit'}]},
    {role:'editMenu'},{label:labels[2],role:'windowMenu'}];
  if(process.platform==='darwin')items.unshift({role:'appMenu'});
  Menu.setApplicationMenu(Menu.buildFromTemplate(items));
}
function setPermissions(s,instruments) {
  function allow(w,perm,url,detail) {
    if(!w)return false;
    if(instruments) {
      if(!studioURL(url)||!studioURL(w.getURL()))return false;
      if(perm==='media'){
        const pathname=new URL(url).pathname;
        return (pathname.startsWith('/camera/') || pathname.startsWith('/mobile-studio/') || pathname==='/') &&
          !(detail.mediaTypes||[]).includes('audio') && detail.mediaType!=='audio';
      }
      if(perm==='midi' || perm==='midiSysex') return allowInstrumentMidi(url,w.getURL(),detail.embeddingOrigin);
      return ['clipboard-sanitized-write','fullscreen','sensors','bluetooth'].includes(perm);
    }
    if(perm==='clipboard-sanitized-write' && wins.get('connect')?.webContents===w && correctFile('connect',url))return true;
    const isPanel=wins.get('mac')?.webContents===w;
    if(isPanel)return correctFile('mac',url) && (perm==='clipboard-sanitized-write'||perm==='media'&&!(detail.mediaTypes||[]).includes('video')&&detail.mediaType!=='video');
    const dict=wins.get('dictation');
    return dict?.webContents===w && correctFile('dictation',url) &&
      (perm==='clipboard-sanitized-write' || perm==='media' && !(detail.mediaTypes||[]).includes('video') && detail.mediaType!=='video');
  }
  s.setPermissionCheckHandler((w,perm,requestingOrigin,detail)=>allow(w,perm,detail.requestingUrl||w?.getURL()||requestingOrigin,detail));
  s.setPermissionRequestHandler((w,perm,cb,detail)=>cb(allow(w,perm,detail.requestingUrl||w?.getURL(),detail)));
}
app.whenReady().then(async()=>{
  settingsPath=path.join(app.getPath('userData'),'desktop-workspace.json');
  try{prefs=normalizePrefs(JSON.parse(fs.readFileSync(settingsPath,'utf8')));}catch{prefs=normalizePrefs();}
  const instruments=session.fromPartition('persist:tihulu-instruments');
  await install(instruments.protocol,net,path.join(root,'instruments'),()=>prefs.language,()=>dawPairing.open());
  setPermissions(instruments,true);setPermissions(session.defaultSession,false);
  pairing(instruments,dialog,()=>wins.get('pocket')||wins.get('stage'),()=>prefs.language);
  require('../dictation/tactile.cjs').registerTactile({ipcMain,app,authorize:e=>trusted('mac',e)});
  registerDictation({ipcMain,dialog,BrowserWindow,app,authorize:e=>trusted('dictation',e)||trusted('mac',e)});
  wireActions();menu();await open('home');
}).catch(error=>{console.error(error);app.exit(1);});
app.on('activate',()=>{if(prefs)open('home').catch(console.error);});
app.on('before-quit',()=>{quitting=true;dawPairing.close();mac.close();});
app.on('window-all-closed',()=>{app.quit();});
