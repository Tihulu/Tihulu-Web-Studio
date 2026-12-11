'use strict';

const {build} = require('esbuild');
const fs = require('node:fs/promises');
const path = require('node:path');

// Keep the original local server's exact resource allowlist. Bundle the newer
// Gamepad Studio module graph into its two existing entry points.
async function bundleGamepad(source, output) {
  const html = await fs.readFile(path.join(source, 'index.html'), 'utf8');
  if (!html.includes('id="rumble"')) throw new Error('Prepare the current desktop Gamepad Studio first.');
  const entry = /(<script type="module" src="\.\/app\.js)(?:\?[^"]*)?("><\/script>)/;
  if (!entry.test(html)) throw new Error('Missing Gamepad Studio entry point');
  await fs.mkdir(output, {recursive:true});
  const panelStyle = /<link rel="stylesheet" href="\.\.\/mobile-studio\/midi-panel\.css(?:\?[^"\s]*)?">/;
  const setStyle = /<link rel="stylesheet" href="\.\.\/camera\/song-sets\.css(?:\?[^"\s]*)?">/;
  const meterStyle = /<link rel="stylesheet" href="\.\.\/camera\/meter\.css(?:\?[^"\s]*)?">/;
  if (!panelStyle.test(html)) throw new Error('Missing shared MIDI panel stylesheet');
  await fs.writeFile(path.join(output, 'index.html'), html.replace(entry, '$1$2')
    .replace(/<script type="importmap">[\s\S]*?<\/script>/,'')
    .replace(/(href="\.\/[^"\s]+\.css)\?[^"\s]+(")/g, '$1$2').replace(panelStyle,'').replace(meterStyle,'').replace(setStyle,''));
  for (const asset of ['styles.css','calibration.css','live-window.css','favicon.svg','LICENSE.txt','performance-timers.mjs']) {
    await fs.copyFile(path.join(source,asset), path.join(output,asset));
  }
  // The pinned native server only serves its existing Gamepad asset names.
  // Include shared styling in the already allowed stylesheet, as with the JS graph.
  await fs.appendFile(path.join(output,'styles.css'),'\n'+await fs.readFile(path.join(source,'..','mobile-studio','midi-panel.css'),'utf8'));
  if (meterStyle.test(html)) await fs.appendFile(path.join(output,'styles.css'),'\n'+await fs.readFile(path.join(source,'..','camera','meter.css'),'utf8'));
  if (setStyle.test(html)) await fs.appendFile(path.join(output,'styles.css'),'\n'+await fs.readFile(path.join(source,'..','camera','song-sets.css'),'utf8'));
  await build({
    entryPoints:['app.js','gamepad-polling.js'].map(name=>path.join(source,name)),
    // The timer module starts a worker from its own URL while the window is hidden.
    external:['./performance-timers.mjs','../shared/song-import.mjs','../shared/song-search.mjs'],
    bundle:true, format:'esm', target:'safari16', outdir:output
  });
  const locale = await fs.readFile(path.join(__dirname,'..','src','studio-language.js'),'utf8');
  await fs.appendFile(path.join(output,'app.js'),'\n'+locale+'\n');
}
if (require.main === module) bundleGamepad(process.argv[2],process.argv[3]).catch(error=>{console.error(error);process.exitCode=1;});
module.exports = {bundleGamepad};
