'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const os=require('node:os');
const {pathToFileURL}=require('node:url');
const {execFileSync}=require('node:child_process');

test('offline sources include every velocity layer with readable FLAC offsets',async t=>{
  const root=path.join(__dirname,'../instruments/shared');
  const index=path.join(root,'studio-map.mjs');
  if(!fs.existsSync(index)&&!process.env.CI)return t.skip('Run npm run prepare:studios first');
  const {banks}=await import(pathToFileURL(index).href);
  const piano=banks['grand-piano'].zones;
  assert.ok(new Set(piano.map(z=>z.layer)).size>=3);
  assert.ok(banks.baglama.zones.length>=6);
  assert.ok(banks.kanun.zones.length>=12);
  for(const [id,{zones}] of Object.entries(banks)){
    assert.ok(zones.length>0,id);
    let previous,buffer;
    for(const z of zones){
      assert.match(z.file,/^[a-zA-Z0-9._-]+[.]bin$/);
      if(previous!==z.file){
        buffer=fs.readFileSync(path.join(root,'samples-pro',z.file));
        previous=z.file;
      }
      assert.ok(Number.isFinite(z.midi) && z.offset>=0 && z.size>16 && z.offset+z.size<=buffer.length,id);
      assert.equal(buffer.toString('ascii',z.offset,z.offset+4),'fLaC',id);
    }
  }
  assert.ok(fs.readdirSync(path.join(root,'drum-samples')).some(file=>file.endsWith('.flac')));
});

test('native studio serves a fixed list of sample paths with the existing HTTP checks',t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'tihulu-native-samples-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const write=(file,contents)=>{
    const dest=path.join(dir,file);
    fs.mkdirSync(path.dirname(dest),{recursive:true});
    fs.writeFileSync(dest,contents);
    return dest;
  };
  write('shared/samples-pro/grand-1.bin','fLaC');
  write('shared/drum-samples/toms.flac','fLaC');
  write('shared/samples-pro/SOURCES.tsv','local attribution');
  write('shared/samples-pro/unsupported.js','unrelated source');
  const server=write('Sources/NoSpeakerMac/RemoteLoopbackPageServer.swift','            case .studioWorldScales:');
  const router=write('Sources/NoSpeakerCore/RemotePageRequest.swift',[
    'studioWorldScales, studioSharedSong(String), rejected','    public static let maximumBytes = 8192',
    '            if fields[1].hasPrefix("/gesture/"),','        return hosts == [authority] ? asset : .rejected'
  ].join('\n'));
  const py=process.env.PYTHON || (process.platform==='win32'?'python':'python3');
  execFileSync(py,[path.join(__dirname,'../native/prepare-bank.py'),dir,server]);
  const text=fs.readFileSync(router,'utf8');
  assert.match(text,/"\/shared\/samples-pro\/grand-1.bin"/);
  assert.match(text,/"\/shared\/drum-samples\/toms.flac"/);
  assert.doesNotMatch(text,/unsupported|SOURCES.tsv/);
  assert.ok(text.includes('hosts == [authority] ? asset : .rejected'));
  assert.ok(fs.readFileSync(server,'utf8').includes('Bundle.main.resourceURL'));
});
