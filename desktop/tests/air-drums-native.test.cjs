'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {execFileSync} = require('node:child_process');

const native = path.join(__dirname, '../native');
const python = process.env.PYTHON || (process.platform === 'win32' ? 'python' : 'python3');
const beforeBody = String.raw`page.replacingOccurrences(of: "<body>", with: "<body data-hand-studio=\"true\">")`;
const afterBody = String.raw`page.replacingOccurrences(of: "<body>", with: "<body data-hand-studio=\"true\" data-air-drums=\"\(drumsAvailable)\">")`;
const page = '<select id="airStickSensitivity"></select><select id="airStickResponse"><option>Natural rebound</option><option>Quiet reset</option></select>';
const script = `const origin="__REMOTE_ORIGIN__",socket="__REMOTE_SOCKET__",group="__GROUP_NEUTRAL__";
const sharedStickGesture=document.body?.dataset?.airDrums==="true";
async function startStick(){const {AirDrumGesture}=await import("/gesture/drums.mjs");
  return new AirDrumGesture(stickThreshold,{response:stickResponse});}
function onStroke(now){const coolingDown=now-stickLast<150||drumBusy();return coolingDown;}
function tick(now){if(now-stickPulseAt>=80)release();}`;
const literal = (name, body) => `    private static let ${name} = #"""\n${body}\n"""#`;
const source = [literal('page',page),literal('script',script)].join('\n');
const target = `// Native host: desktop controller and Pocket routing must survive.\nlet pocketBluetoothPanel = true\n${beforeBody}\n${literal('page','OLD PAGE')}\nlet controllerMotorIdentity = "retained"\n${literal('script','OLD SCRIPT')}\n// Native cleanup\n`;

function directory(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(),'tihulu-air-native-'));
  t.after(() => fs.rmSync(root,{recursive:true,force:true}));
  return root;
}
function patch(file, input=source) {
  return execFileSync(python,[path.join(native,'prepare-air-drums.py'),file],{input,encoding:'utf8',stdio:['pipe','pipe','pipe']});
}

for(const [hostEnding,hostNewline] of [['LF','\n'],['CRLF','\r\n']]) {
  for(const [sourceEnding,sourceNewline] of [['LF','\n'],['CRLF','\r\n']]) {
    test(`native Air Stick templates preserve the ${hostEnding} host with ${sourceEnding} input`,t=>{
      const file=path.join(directory(t),'RemoteLoopbackPageServer.swift');
      fs.writeFileSync(file,target.replaceAll('\n',hostNewline));
      const input=source.replaceAll('\n',sourceNewline);
      patch(file,input);
      const expected=target.replace(literal('page','OLD PAGE'),literal('page',page))
        .replace(literal('script','OLD SCRIPT'),literal('script',script)).replace(beforeBody,afterBody)
        .replaceAll('\n',hostNewline);
      assert.equal(fs.readFileSync(file,'utf8'),expected,'Native transport, controller and Pocket wrappers must stay byte-for-byte unchanged.');
      patch(file,input);assert.equal(fs.readFileSync(file,'utf8'),expected,'Preparing an already updated build is idempotent.');
    });
  }
}

test('an incompatible detector or target server fails before changing the copied native host',t=>{
  const root=directory(t),file=path.join(root,'RemoteLoopbackPageServer.swift');
  for(const [input,body] of [
    [source.replace('now-stickLast<150','now-stickLast<75'),target],
    [source.replace('await import("/gesture/drums.mjs")','await import("/new-path.mjs")'),target],
    [literal('page',page),target],
    [source,target.replace(beforeBody,'unrecognizedHost()')],
    [source,target+'\n'+literal('page','DUPLICATE')]
  ]){
    fs.writeFileSync(file,body);
    assert.throws(()=>patch(file,input));assert.equal(fs.readFileSync(file,'utf8'),body);
  }
});

test('the Hand manifest supplies both committed assets and paired templates without replacing other native adapters',
  {skip:process.platform==='win32'},t=>{
  const root=directory(t),repo=path.join(root,'source'),work=path.join(root,'copied-studio');
  const resource=path.join(repo,'studio/Resources/gesture-player');
  const serverPath='studio/Sources/NoSpeakerMac/RemoteLoopbackPageServer.swift';
  fs.mkdirSync(resource,{recursive:true});fs.mkdirSync(path.dirname(path.join(repo,serverPath)),{recursive:true});
  fs.writeFileSync(path.join(repo,serverPath),source);fs.writeFileSync(path.join(resource,'drums.mjs'),'export class AirDrumGesture {}\n');
  const git=(...args)=>execFileSync('git',['-C',repo,...args],{encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
  git('init','--quiet');git('config','core.autocrlf','false');git('add','.');
  git('-c','user.name=Air Drums test','-c','user.email=air-drums@example.invalid','commit','--quiet','-m','Pin the fixture player');
  const revision=git('rev-parse','HEAD');
  // The packager must read the exact manifest revision, never dirty live inputs.
  fs.writeFileSync(path.join(repo,serverPath),'UNCOMMITTED SERVER');fs.writeFileSync(path.join(resource,'drums.mjs'),'UNCOMMITTED GESTURE');
  const camera=path.join(root,'instruments/camera'),vendor=path.join(camera,'vendor');fs.mkdirSync(vendor,{recursive:true});
  fs.writeFileSync(path.join(camera,'source.json'),JSON.stringify({sourceRevision:revision}));fs.writeFileSync(path.join(vendor,'fixture.wasm'),'offline model fixture');
  const copied=path.join(work,'Sources/NoSpeakerMac/RemoteLoopbackPageServer.swift');fs.mkdirSync(path.dirname(copied),{recursive:true});fs.writeFileSync(copied,target);
  const studio=path.join(work,'Sources/NoSpeakerStudio');fs.mkdirSync(studio,{recursive:true});
  for(const name of ['StudioControllerMotor.swift','PocketDAWPanel.swift'])fs.writeFileSync(path.join(studio,name),'KEEP '+name);
  const output=path.join(work,'Resources/gesture-player');
  execFileSync('bash',[path.join(native,'prepare-native-hand.sh'),path.join(camera,'source.json'),output,copied],{
    env:{...process.env,TIHULU_MAC_EDITOR_SOURCE:repo},stdio:['ignore','pipe','pipe']});
  assert.equal(fs.readFileSync(path.join(output,'drums.mjs'),'utf8'),'export class AirDrumGesture {}\n');
  assert.equal(fs.readFileSync(path.join(output,'vendor/fixture.wasm'),'utf8'),'offline model fixture');
  const prepared=fs.readFileSync(copied,'utf8');assert.ok(prepared.includes(script));assert.ok(prepared.includes(afterBody));
  assert.equal(prepared.includes('UNCOMMITTED'),false);
  for(const name of ['StudioControllerMotor.swift','PocketDAWPanel.swift'])assert.equal(fs.readFileSync(path.join(studio,name),'utf8'),'KEEP '+name);
});
