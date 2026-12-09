'use strict';

const {build} = require('esbuild');
const fs = require('node:fs/promises');
const path = require('node:path');

// Reuse the pinned native camera shell and its resource allowlist. The newer
// Hand player and shared MIDI panel are one module; camera worker/model loading
// stays on the native player's existing relative URLs.
async function bundleHand(source, output) {
  const html = await fs.readFile(path.join(output,'index.html'),'utf8');
  if (!html.includes('src="./player.mjs"') || !html.includes('class="workspace"')) {
    throw new Error('The original native Hand player shell has changed.');
  }
  const entry = await fs.readFile(path.join(source,'player.mjs'),'utf8');
  if (!entry.includes('mountMidiPanel')) throw new Error('Prepare the current desktop Hand Studio first.');
  const camera = path.resolve(source) + path.sep;
  await build({
    entryPoints:[path.join(source,'player.mjs')],
    outfile:path.join(output,'player.mjs'),
    bundle:true, format:'esm', target:'safari16',
    external:['./performance-timers.mjs','./hand-tracker.mjs'],
    plugins:[{
      name:'native-camera-asset-names',
      setup(builder) {
        builder.onLoad({filter:/\.(?:mjs|js)$/}, async args => {
          if (!args.path.startsWith(camera)) return;
          // Public immutable camera URLs are not names in the native server.
          const contents = (await fs.readFile(args.path,'utf8')).replace(/\.[a-f0-9]{40}(?=\.(?:mjs|js|css))/g,'');
          return {contents,loader:'js'};
        });
      }
    }]
  });
  // Keep the transport reachable on short desktop screens when the shared
  // panel adds controls above the camera. The native HTML uses the same classes.
  await fs.copyFile(path.join(source,'style.css'),path.join(output,'style.css'));
  const panelCSS = await fs.readFile(path.join(source,'..','mobile-studio','midi-panel.css'),'utf8');
  await fs.appendFile(path.join(output,'style.css'),'\n/* Shared instrument MIDI panel */\n'+panelCSS);
}
if (require.main === module) bundleHand(process.argv[2],process.argv[3]).catch(error=>{console.error(error);process.exitCode=1;});
module.exports = {bundleHand};
