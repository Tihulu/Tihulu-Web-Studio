// SPDX-License-Identifier: AGPL-3.0-or-later
'use strict';
const {execFile} = require('node:child_process');
const {join} = require('node:path');

function decodeSpeech(output, rate) {
  const {frames,error} = JSON.parse(output);
  if (error) return {error:['empty','voice','length'].includes(error) ? error : 'failed'};
  if (!Array.isArray(frames) || !frames.length || frames.length>10000) return {error:'failed'};
  let previous = 0;
  for (const row of frames) {
    if (!Array.isArray(row) || row.length<5 || row.length>15 || row.length%2===0 ||
        !row.every(Number.isFinite)) return {error:'failed'};
    const [time, duration, level] = row;
    if (time<previous || time>90000 || duration<=0 || duration>120 || level<=0 || level>1) return {error:'failed'};
    for (let i=3; i<row.length; i+=2) {
      if (row[i]<0 || row[i]>127 || row[i+1]<=0 || row[i+1]>1) return {error:'failed'};
    }
    previous = time;
    row[0]=time*160/rate;
    row[1]=duration*160/rate;
  }
  return {frames};
}

function registerTactile({app,ipcMain,authorize,execute=execFile}) {
  const program = app.isPackaged ? join(process.resourcesPath,'dictation','tihulu-tactile') :
    join(__dirname,'bin','tihulu-tactile');
  const pending = new Map();

  ipcMain.on('dictation:cancel-tactile',event=>{
    if (authorize(event)) pending.get(event.sender)?.();
  });
  app.once('will-quit',()=>{ for(const abort of pending.values())abort(); });
  ipcMain.handle('dictation:tactile',async(event,text,language,rate)=>{
    if (!authorize(event)) throw Error('Forbidden');
    if (typeof text!=='string'||!text.trim())return {error:'empty'};
    if (text.length>1000||Buffer.byteLength(text)>4096)return {error:'length'};
    if (!['en','tr','de'].includes(language)||!Number.isInteger(rate)||rate<100||rate>240)return {error:'failed'};
    const owner=event.sender;
    if (pending.has(owner))return {error:'busy'};
    return new Promise(resolve=>{
      let child,settled=false;
      function finish(result) {
        if(settled)return;
        settled=true;
        pending.delete(owner);
        for(const name of ['destroyed','render-process-gone','did-start-loading'])owner.removeListener(name,abort);
        resolve(result);
      }
      function abort(){
        finish({error:'cancelled'});
        child?.kill('SIGKILL');
      }
      pending.set(owner,abort);
      for(const name of ['destroyed','render-process-gone','did-start-loading'])owner.once(name,abort);
      try {
        // The only argument is a language code. User text never appears in a command line.
        child=execute(program,[language],{timeout:45000,killSignal:'SIGKILL',maxBuffer:4*1024*1024,encoding:'utf8',shell:false},(error,stdout)=>{
          if(settled)return;
          if(error)return finish({error:error.killed?'timeout':'failed'});
          try { finish(decodeSpeech(stdout,rate)); }
          catch { finish({error:'failed'}); }
        });
        child.stdin.on('error',()=>{ if(!settled){ finish({error:'failed'});child.kill('SIGKILL'); } });
        child.stdin.end(text,'utf8');
      } catch { finish({error:'failed'});child?.kill('SIGKILL'); }
    });
  });
}
module.exports={registerTactile,decodeSpeech};
