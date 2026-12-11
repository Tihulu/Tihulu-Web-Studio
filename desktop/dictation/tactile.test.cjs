// SPDX-License-Identifier: AGPL-3.0-or-later
'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {EventEmitter} = require('node:events');
const {PassThrough} = require('node:stream');
const {registerTactile,decodeSpeech} = require('./tactile.cjs');
const {createTactile} = require('./tactile.js');
const rows=[[0,20,.9,69,.75,81,.25],[100,20,.2,66,1]];
const output=JSON.stringify({frames:rows});

test('timing changes preserve pitch, level and independently weighted speech formants',()=>{
  assert.deepEqual(decodeSpeech(output,160),{frames:rows});
  assert.deepEqual(decodeSpeech(output,200),{frames:[[0,16,.9,69,.75,81,.25],[80,16,.2,66,1]]});
  for (const frames of [[],[[0,20,.9,69]],[[0,20,.9,69,-1]],[[0,20,.9,128,1]],
    [[0,20,1.1,69,1]],[[91000,20,.9,69,.8]],[...rows].reverse()]) {
    assert.deepEqual(decodeSpeech(JSON.stringify({frames}),160),{error:'failed'});
  }
});

function backend() {
  const ipcMain=new EventEmitter(),app=new EventEmitter(),sender=new EventEmitter();
  const calls=[];
  ipcMain.handle=(name,fn)=>{assert.equal(name,'dictation:tactile');ipcMain.render=fn;};
  registerTactile({app,ipcMain,authorize:e=>e.sender===sender,execute(program,args,opts,done){
    const child={program,args,opts,done,stdin:new PassThrough(),kill(){this.terminated=true;}};
    calls.push(child);
    return child;
  }});
  return {app,sender,calls,ipcMain,render:(...args)=>ipcMain.render({sender},...args)};
}

test('tactile renderer receives only authorized local text over stdin, not arguments',async()=>{
  const {ipcMain,render,calls}=backend();
  await assert.rejects(ipcMain.render({sender:new EventEmitter()},'hello','de',160),/Forbidden/);
  for (const input of [['','tr',180],['x'.repeat(1001),'en',160],['a','-f',160],['b','de',Infinity]]) {
    assert.ok((await render(...input)).error);
  }
  assert.equal(calls.length,0);
  const value='şarkı sözü "hey" -o /tmp/none $(echo test)';
  const rendered=render(value,'tr',160);
  const child=calls[0];
  assert.deepEqual(child.args,['tr']);assert.equal(child.opts.shell,false);
  assert.equal(child.stdin.read().toString(),value);
  assert.deepEqual(await render('second','en',160),{error:'busy'});
  child.done(null,output);
  assert.deepEqual(await rendered,{frames:rows});
});

test('cancellation, reload, crash and application exit reap speech jobs and ignore late output',async()=>{
  for(const how of ['cancel','destroyed','did-start-loading','render-process-gone','quit']){
    const {app,sender,ipcMain,calls,render}=backend();
    const pending=render('hallo','de',160);
    if(how==='cancel')ipcMain.emit('dictation:cancel-tactile',{sender});
    else if(how==='quit')app.emit('will-quit');
    else sender.emit(how);
    assert.deepEqual(await pending,{error:'cancelled'});
    assert.equal(calls[0].terminated,true);
    calls[0].done(null,output);
    assert.equal(sender.listenerCount('destroyed'),0);
  }
});

test('text vibrates without microphone, speech stops on blur, hardware loss and panel switches',async t=>{
  const nodes=Object.fromEntries(['speakTouch','touchRate','touchProgress','transcript','spoken','touchStatus']
    .map(key=>[key,new EventTarget()]));
  const calls=[],commands=[];
  let armed=true;
  global.document={getElementById:id=>nodes[id],documentElement:{lang:'tr'},hasFocus:()=>true};
  global.window=new EventTarget();
  t.after(()=>{delete global.window;delete global.document;});
  window.dictation={tactile:(...args)=>{calls.push(args);return {frames:rows};}};
  nodes.transcript.value='Sözcük';
  nodes.spoken.value='tr';nodes.touchRate.value='160';
  const speech=createTactile({send:m=>commands.push(m),state:()=>({armed,dev:{musicalHaptics:true},gain:.6})});
  assert.equal(nodes.speakTouch.textContent,'Metni hisset');
  for(const event of ['blur','tihulu:leave-dictation','loss']){
    nodes.speakTouch.dispatchEvent(new Event('click'));
    await Promise.resolve();
    assert.equal(speech.active(),true);
    assert.deepEqual(calls.at(-1),['Sözcük','tr',160]);
    assert.deepEqual(commands.at(-1),{type:'hapticTone',kind:'speech',owner:'tactile:speech',
                                     notes:[69,.75,81,.25],gain:.9,velocity:127});
    if(event==='loss'){armed=false;speech.update();}
    else window.dispatchEvent(new Event(event));
    assert.equal(speech.active(),false);
    assert.deepEqual(commands.at(-1).notes,[]);
  }
  assert.equal(nodes.speakTouch.disabled,true);
});
