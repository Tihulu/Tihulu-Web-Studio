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
 return {send,commands,events,win,key,emit:panel.emit,
   blur(){focused=false;win.emit('blur');},focus(){focused=true;win.emit('focus');}};
}
test('click filter waits for live, focused hardware and never follows background MIDI',()=>{
 const {send,commands,events,emit,blur}=setup(),lock={type:'clickGuard',enabled:true};
 send(lock);send({type:'start'});send(lock);
 assert.deepEqual(commands,[{type:'start'}]);
 emit({type:'capture',active:true});
 send(lock,false);assert.equal(commands.length,1);
 send(lock);assert.deepEqual(commands.at(-1),lock);
 send({type:'background',mode:'midi'});blur();send(lock);
 assert.deepEqual(commands.at(-1),{type:'clickGuard',enabled:false});
 assert.equal(events.at(-1).reason,'inactive');
 assert.ok(!commands.some(c=>c.type==='stop'));
});
test('native hardware stays live across an app switch, including a pending start',()=>{
 const {send,commands,events,emit,blur,focus}=setup();
 send({type:'start',background:'instruments'});
 assert.deepEqual(commands,[{type:'start'}]);
 blur();
 assert.equal(events.at(-1).type,'releaseWindow');
 assert.deepEqual(commands.at(-1),{type:'clickGuard',enabled:false});
 emit({type:'devices',trackpad:true,mouse:true});
 emit({type:'capture',active:true});
 const count=events.length;
 const pad={type:'contacts',source:'trackpad',contacts:[{id:1,x:.4,y:.5}]};
 const mouse={...pad,source:'mouse'},lid={type:'lid',degrees:100},up={...pad,contacts:[]};
 emit(pad);emit(mouse);emit(lid);
 for(const type of ['touchbar','bar','sustain','expression','button'])emit({type});
 emit({...pad,via:'window'});emit(up);
 assert.deepEqual(events.slice(count),[pad,mouse,lid,up]);
 send({type:'heartbeat'});assert.equal(commands.at(-1).type,'heartbeat');
 focus();emit({type:'bar',index:1});assert.equal(events.at(-1).type,'bar');
 send({type:'source',source:'window'});blur();
 const local=events.length;
 emit(pad);emit({...pad,via:'window'});emit(mouse);
 assert.deepEqual(events.slice(local),[mouse]);
 send({type:'stop'});emit(mouse);emit(lid);
 assert.equal(events.at(-1).type,'disarmed');
});
test('MIDI-only background never enables physical gestures without focus',()=>{
 const {send,events,emit,blur,focus}=setup();
 send({type:'start',background:'instruments'});emit({type:'capture',active:true});
 send({type:'background',mode:'midi'});blur();
 assert.equal(events.at(-1).type,'releaseSurfaces');
 send({type:'background',mode:'instruments'});
 const count=events.length,midi={type:'midiIn',bytes:[144,60,80]};
 emit({type:'contacts',source:'mouse'});emit({type:'lid',degrees:90});emit(midi);
 assert.deepEqual(events.slice(count),[midi]);
 focus();send({type:'background',mode:'stop'});blur();
 assert.equal(events.at(-1).type,'disarmed');
});
test('stop on blur, invalid policies and untrusted starts fail closed',()=>{
 for(const background of ['stop',undefined,true,'invalid']){
   const {send,commands,events,emit,blur}=setup();
   send({type:'start',background:'instruments'},false);assert.equal(commands.length,0);
   send({type:'start',background});blur();
   assert.equal(commands.at(-1).type,'stop');
   emit({type:'capture',active:true});emit({type:'contacts',source:'mouse'});
   assert.equal(events.at(-1).type,'disarmed');
   send({type:'start',background:'instruments'});
   assert.equal(commands.filter(c=>c.type==='start').length,1);
 }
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
