'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {EventEmitter}=require('node:events');
const {registerPanel}=require('./panel.cjs');
function setup(){
 const win=new EventEmitter(),ipcMain=new EventEmitter(),channel='surface:command';
 const commands=[],events=[];
 let focused=true,pinned=false,bounds={x:590,y:200,width:800,height:700};
 win.webContents=Object.assign(new EventEmitter(),{send:(name,e)=>events.push(e),isDestroyed:()=>false});
 Object.assign(win,{isDestroyed:()=>false,isFocused:()=>focused,isMaximized:()=>false,isFullScreen:()=>false,
  isAlwaysOnTop:()=>pinned,setAlwaysOnTop:v=>pinned=v,getBounds:()=>bounds,setBounds:b=>bounds=b});
 ipcMain.handle=()=>{};
 const panel=registerPanel({ipcMain,screen:{getDisplayMatching:()=>({workArea:{x:0,y:0,width:1060,height:800}})},
  trusted:(_,e)=>e.trusted,windowFor:()=>win,makeHost:()=>({send:c=>{commands.push(c);return true;},close(){}}),
  mount:()=>({mode(){},report(){},detach(){}})});
 panel.bind(win);
 const send=(cmd,trusted=true)=>ipcMain.emit(channel,{trusted},cmd);
 const key=info=>win.webContents.emit('before-input-event',{preventDefault(){}},{type:'keyDown',...info});
 return {send,commands,events,win,key,emit:panel.emit,blur(){focused=false;win.emit('blur');}};
}
test('click filter waits for live, focused hardware and never follows background MIDI',()=>{
 const {send,commands,events,emit,blur}=setup(),lock={type:'clickGuard',enabled:true};
 send(lock);send({type:'start'});send(lock);
 assert.deepEqual(commands,[{type:'start'}]);
 emit({type:'capture',active:true});
 send(lock,false);assert.equal(commands.length,1);
 send(lock);assert.deepEqual(commands.at(-1),lock);
 send({type:'background',enabled:true});blur();send(lock);
 assert.deepEqual(commands.at(-1),{type:'clickGuard',enabled:false});
 assert.equal(events.at(-1).reason,'inactive');
 assert.ok(!commands.some(c=>c.type==='stop'));
});
test('unlock works without stopping notes, Escape disarms in the main process',()=>{
 const {send,commands,key,emit}=setup();
 send({type:'start'});emit({type:'capture',active:true});send({type:'clickGuard',enabled:true});
 key({meta:true,shift:true,code:'KeyL'});
 assert.deepEqual(commands.at(-1),{type:'clickGuard',enabled:false});
 key({key:'Escape'});assert.equal(commands.at(-1).type,'stop');
});
test('compact mode keeps one session, fits the screen and restores size and pin',()=>{
 const {win,commands,send,events}=setup(),bounds=win.getBounds();
 send({type:'compact',enabled:true},false);assert.equal(win.isAlwaysOnTop(),false);
 for(let i=0;i<2;i++)send({type:'compact',enabled:true});
 assert.equal(win.isAlwaysOnTop(),true);assert.equal(events.at(-1).enabled,true);
 const b=win.getBounds();assert.ok(b.x+b.width<=1060 && b.y+b.height<=800);
 send({type:'compact',enabled:false});
 assert.equal(win.isAlwaysOnTop(),false);assert.deepEqual(win.getBounds(),bounds);assert.deepEqual(commands,[]);
});
