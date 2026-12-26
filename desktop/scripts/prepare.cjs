'use strict';
const fs=require('node:fs');
const path=require('node:path');
const os=require('node:os');
const {execFileSync}=require('node:child_process');

const root=path.join(__dirname,'..');
const revision='6b5bf81ddffafc3de20f71ffa1c0faee02bd38ec';
const repo='https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument.git';
const temporary=fs.mkdtempSync(path.join(os.tmpdir(),'tihulu-studios-'));
const git=(cwd,...args)=>execFileSync('git',['-C',cwd,...args],{stdio:['ignore','pipe','inherit'],encoding:'utf8'}).trim();
try {
  let source=temporary;
  if(process.env.TIHULU_STUDIOS_CHECKOUT)source=path.resolve(process.env.TIHULU_STUDIOS_CHECKOUT);
  else {
    git(source,'init','--quiet');
    git(source,'config','core.autocrlf','false');
    git(source,'fetch','--depth=1',repo,revision);
    git(source,'checkout','--detach','--quiet','FETCH_HEAD');
  }
  if(git(source,'rev-parse','HEAD')!==revision || git(source,'status','--porcelain','--','docs'))throw Error('Studio checkout does not match the pinned clean revision.');
  const docs=path.join(source,'docs'), dest=path.join(root,'instruments');
  fs.rmSync(dest,{recursive:true,force:true});
  const manifest=JSON.parse(fs.readFileSync(path.join(docs,'camera/source.json')));
  fs.cpSync(docs,dest,{recursive:true,filter(file){
    const rel=path.relative(docs,file).split(path.sep).join('/');
    if(rel.startsWith('camera/') && /\.[0-9a-f]{40}\./.test(rel))return Object.hasOwn(manifest.files,rel.slice(7));
    return !rel.startsWith('project-notes');
  }});
  fs.copyFileSync(path.join(source,'LICENSE'),path.join(dest,'LICENSE')); 
  // Apply the same detector to the pinned player, paired workers and native shell.
  const tracker=fs.readFileSync(path.join(__dirname,'hand-tracker.mjs'));
  const digest=require('node:crypto').createHash('sha256').update(tracker).digest('hex');
  for(const name of ['hand-tracker.mjs',manifest.versionedAssets['hand-tracker.mjs']]){
    if(!Object.hasOwn(manifest.files,name))throw Error('Missing Hand tracker '+name);
    fs.writeFileSync(path.join(dest,'camera',name),tracker);
    manifest.files[name]=digest;
  }
  fs.writeFileSync(path.join(dest,'camera/source.json'),JSON.stringify(manifest,null,2)+'\n');
  require('./localize.cjs')(dest);
  // Reproducible provenance for the four performing studios. Never fetch an
  // unpinned live page into a release: validate the exact source checkout.
  const crypto=require('node:crypto');
  const studios={pocket:'mobile-studio/index.html',gamepad:'gamepad-studio/index.html',hand:'camera/index.html',piano:'scale-piano/index.html'};
  const fingerprints={};
  for(const [name,relative] of Object.entries(studios)){
    const html=fs.readFileSync(path.join(dest,relative));
    if(html.length<300)throw Error('Missing studio entry point: '+name);
    fingerprints[name]={entry:relative,sha256:crypto.createHash('sha256').update(html).digest('hex')};
  }
  fs.writeFileSync(path.join(dest,'desktop-source-manifest.json'),JSON.stringify({
    sourceRepository:repo,sourceCommit:revision,studios:fingerprints,
    note:'Pocket, Gamepad, Hand and Scale Piano are bundled from the same immutable source revision.'
  },null,2)+'\n');


  // Build a classic, local script for the sandboxed file:// renderer.
  // Pocket and the Mac surfaces share the same fractional pitch tables.
  require('esbuild').buildSync({
    entryPoints:[path.join(dest,'shared','world-scales.js')],bundle:true,
    format:'iife',globalName:'PocketScales',platform:'browser',
    outfile:path.join(dest,'mac-scales.js')
  });
  // The Mac panel is served from surface/, outside the instrument root.
  // Bundle both libraries in one script to share the same sample cache.
  require('esbuild').buildSync({
    stdin:{contents:`export * from './camera/hand-voices.mjs';
      export {warmInstrument,installStudioSwitch} from './shared/studio-bank.mjs';
      export {prepareDrumRoom, drumTake} from './shared/drum-room.mjs';`,
      resolveDir:dest,sourcefile:'mac-instruments.js'},
    banner:{js:"globalThis.tihuluStudioAssetRoot = new URL('../instruments/shared/',document.baseURI).href;"},
    bundle:true,
    format:'iife',globalName:'MacVoices',platform:'browser',
    outfile:path.join(dest,'mac-voices.js')
  });
  const media=path.join(root,'renderer/media');
  fs.cpSync(path.join(root,'../site/media'),media,{recursive:true});
  console.log('Prepared six instruments at '+revision);
} finally {fs.rmSync(temporary,{recursive:true,force:true});}
