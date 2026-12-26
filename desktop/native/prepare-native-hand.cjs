'use strict';

const {build} = require('esbuild');
const fs = require('node:fs/promises');
const path = require('node:path');

// Reuse the pinned native camera shell and its resource allowlist. The newer
// Hand player and shared MIDI panel are one module; camera worker/model loading
// stays on the native player's existing relative URLs.
async function bundleHand(source, output) {
  await fs.copyFile(path.join(source,'hand-tracker.mjs'),path.join(output,'hand-tracker.mjs'));
  const html = await fs.readFile(path.join(output,'index.html'),'utf8');
  if (!html.includes('src="./player.mjs"') || !html.includes('class="workspace"')) {
    throw new Error('The original native Hand player shell has changed.');
  }
  const publicHTML = await fs.readFile(path.join(source,'index.html'),'utf8');
  // The pinned server exposes style.css, which includes the panel stylesheet
  // below. The standalone native app also links a separate copy.
  let nativeHTML = html.replace('<link rel="stylesheet" href="./midi-panel.css">','');
  // The native drum archive also supplies the Hand shell. Its sound picker
  // and the public player must ship together on the Mac's loopback route.
  const outputLabel = 'MIDI · DAW or hardware instrument';
  for (const marker of [outputLabel,'id="toneSearch"','id="tone"','id="previewChord"','id="accompanimentKit"']) {
    if (!publicHTML.includes(marker) || !nativeHTML.includes(marker)) {
      throw new Error('Review the native Hand sound controls: '+marker);
    }
  }
  // Keep the native header, routes and camera shell while bringing the search,
  // import and performance controls along with their updated player module.
  for (const section of [/<dialog id="presetDialog"[\s\S]*?<\/dialog>/,
    /<section id="repertoireStage"[\s\S]*?(?=<div class="workspace">)/,
    // Meter and transition controls must travel with the current player.
    /<details id="cameraAccompaniment"[\s\S]*?<\/details>/,
    // The live finger bank lives outside the stage. Its controls must come
    // from the same snapshot as mountFingerSets, also when re-bundling.
    /<section class="performance"[^>]*>[\s\S]*?(?=<div class="outputStrip">)/]) {
    const updated = publicHTML.match(section)?.[0];
    if (!updated || !section.test(nativeHTML)) throw new Error('Missing native Hand repertoire controls.');
    nativeHTML = nativeHTML.replace(section,() => updated);
  }
  if (!nativeHTML.includes('id="presetSearch"') || !nativeHTML.includes('id="presetImport"')) {
    throw new Error('Prepare the shared song library before bundling native Hand Studio.');
  }
  for (const id of ['fingerSongSets','stageSongSets','accompanimentMeter','accompanimentSmoothLabel','accompanimentRetrigger']) {
    if (nativeHTML.split('id="'+id+'"').length!==2) throw new Error('Expected one native Hand song control: '+id);
  }
  await fs.writeFile(path.join(output,'index.html'),nativeHTML);
  const entry = await fs.readFile(path.join(source,'player.mjs'),'utf8');
  if (!entry.includes('mountMidiPanel')) throw new Error('Prepare the current desktop Hand Studio first.');
  const camera = path.resolve(source) + path.sep;
  const result = await build({
    entryPoints:[path.join(source,'player.mjs')],
    outfile:path.join(output,'player.mjs'),
    bundle:true, format:'esm', target:'safari16', metafile:true,
    external:['./performance-timers.mjs','./hand-tracker.mjs','../shared/song-import.mjs','../shared/song-search.mjs'],
    plugins:[{
      name:'native-camera-asset-names',
      setup(builder) {
        builder.onLoad({filter:/\.(?:mjs|js)$/}, async args => {
          if (!args.path.startsWith(camera)) return;
          // Public immutable camera URLs are not names in the native server.
          const contents = (await fs.readFile(args.path,'utf8'))
            .replace(/\.[a-f0-9]{40}(?=\.(?:mjs|js|css))/g,'')
            .replace(/(["'])\.\/song-(import|search)\.mjs\1/g,'$1../shared/song-$2.mjs$1');
          return {contents,loader:'js'};
        });
      }
    }]
  });
  // The paired Air Drums and pen-camera shells request /gesture/drums.mjs
  // directly. Its dependencies need to use the same local sample loader.
  await build({
    entryPoints:[path.join(source,'drums.mjs')],
    outfile:path.join(output,'drums.mjs'),bundle:true,format:'esm',target:'safari16'
  });
  // This older Swift server only exposes an allowlist of resource URLs.
  // The voice library and free assignment editor must travel inside player.mjs.
  const bundle = Object.values(result.metafile.outputs)[0];
  for (const name of ['hand-voices.mjs','free-assign.mjs','free-pitches.mjs']) {
    if (!Object.entries(bundle.inputs).some(([file, entry]) =>
        path.basename(file) === name && entry.bytesInOutput > 0)) {
      throw new Error('The native Hand player is missing '+name);
    }
  }
  // Keep the transport reachable on short desktop screens when the shared
  // panel adds controls above the camera. The native HTML uses the same classes.
  await fs.copyFile(path.join(source,'style.css'),path.join(output,'style.css'));
  // Shared import/search modules request this unbundled catalogue through the
  // native server. It must match the new player instead of the Air Drums archive.
  await fs.copyFile(path.join(source,'scale-catalog.mjs'),path.join(output,'scale-catalog.mjs'));
  await fs.appendFile(path.join(output,'style.css'),'\n'+await fs.readFile(path.join(source,'meter.css'),'utf8'));
  await fs.appendFile(path.join(output,'style.css'),'\n'+await fs.readFile(path.join(source,'song-sets.css'),'utf8'));
  const panelCSS = await fs.readFile(path.join(source,'..','mobile-studio','midi-panel.css'),'utf8');
  await fs.appendFile(path.join(output,'style.css'),'\n/* Shared instrument MIDI panel */\n'+panelCSS);
}
if (require.main === module) bundleHand(process.argv[2],process.argv[3]).catch(error=>{console.error(error);process.exitCode=1;});
module.exports = {bundleHand};
