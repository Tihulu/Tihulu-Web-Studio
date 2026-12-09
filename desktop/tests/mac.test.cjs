const test = require('node:test');
const assert = require('node:assert/strict');
const {EventEmitter} = require('node:events');
const {PassThrough} = require('node:stream');
const {createMacHost} = require('../src/mac.cjs');

function fakeHost() {
  const calls = [];
  let closes = 0;
  const host = createMacHost({app:{isPackaged:true}, platform:'darwin', resources:'/app/Resources',
    exists:() => true, onClose:() => { closes++; },
    spawnProcess:(file,args) => {
      const child = new EventEmitter();
      Object.assign(child, {stdin:new PassThrough(), stdout:new PassThrough(), kill:() => child.emit('close',1)});
      calls.push({file,args,child});
      return child;
    }});
  return {host,calls,closes:() => closes};
}

test('repeated open shares the physical device session, reacts to native ready, closes on EOF', async () => {
  const {host,calls,closes} = fakeHost();
  const first = host.open('de','lid');
  const second = host.open('tr','mouse');
  assert.equal(calls.length,1);
  const {child,file,args} = calls[0];
  assert.ok(file.endsWith(require('node:path').join('native','Tihulu Mac Studio.app','Contents','MacOS','TihuluMacStudio')));
  assert.deepEqual(args,['-StudioLanguage','de','-StudioDevice','lid']);
  child.stdout.write('studio-ready\n');
  await Promise.all([first,second]);
  assert.deepEqual(JSON.parse(child.stdin.read().toString()),{action:'focus',language:'tr',section:'mouse'});
  assert.equal(host.isOpen(),true);
  const closing = host.close();
  assert.equal(child.stdin.writableEnded,true);
  const next = host.open('en');
  assert.equal(calls.length,1);
  child.emit('close',0);
  await closing;
  assert.equal(closes(),1);
  calls[1].child.stdout.write('studio-ready\n');
  await next;
  calls[1].child.emit('close',0);
  assert.equal(host.isOpen(),false);
});

test('native startup failure is reported and the user can retry', async () => {
  const {host,calls,closes} = fakeHost();
  await assert.rejects(host.open('nl'));
  await assert.rejects(host.open('de','unknown'));
  assert.equal(calls.length,0);
  const opening = host.open();
  calls[0].child.emit('error',new Error('cannot launch'));
  calls[0].child.emit('close',-2);
  await assert.rejects(opening,/cannot launch/);
  assert.equal(host.isOpen(),false);
  assert.equal(closes(),1);
  const next = host.open();
  calls[1].child.stdout.write('studio-ready\n');
  await next;
  calls[1].child.emit('close',0);
});
