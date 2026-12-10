// SPDX-License-Identifier: AGPL-3.0-or-later
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const test = require('node:test');
const {verifyScaleCatalog} = require('../scripts/verify-scale.cjs');
const {germanText} = require('../src/studio-language.js');

test('the Mac build, native metadata and World catalogue target the same editor revision', () => {
  const bridge = path.join(__dirname, '../../tools/mac-studio-bridge');
  const revision = require('../native/world-tuning-source.json').hostRevision;
  assert.match(revision,/^[0-9a-f]{40}$/);
  assert.ok(fs.readFileSync(path.join(bridge,'build-native-editor.sh'),'utf8').split(/\r?\n/).includes('ref='+revision));
  assert.ok(fs.readFileSync(path.join(bridge,'Info.plist'),'utf8').includes('<key>NoSpeakerBuildSHA</key><string>'+revision+'</string>'));
});

// The tracked project fetches the pinned instrument tree before npm test in CI.
const assets = path.join(__dirname,'../instruments');
const prepared = {skip: !process.env.CI && !fs.existsSync(assets) && 'Run npm run prepare:studios to test installed instruments'};
const load = file => import(pathToFileURL(path.join(assets,file)).href);
test('the prepared keyboard, chord picker and two pad hosts expose distinct stable IDs and German labels', prepared, async () => {
  const [{SOUND_BANK}, {CHORD_PRESETS}, {PAD_SOUNDS, PAD_SOUND_GROUPS, CHORD_PATCHES, padModel}] = await Promise.all([
    load('scale-piano/sound-bank.js'), load('scale-piano/engine.js'), load('mobile-studio/pad-sounds.js')
  ]);
  verifyScaleCatalog(SOUND_BANK);
  assert.deepEqual(SOUND_BANK,JSON.parse(fs.readFileSync(path.join(assets,'scale-piano/sound-bank.json'),'utf8')));
  assert.equal(CHORD_PATCHES.length,11);
  assert.equal(CHORD_PRESETS.length,107);
  assert.equal(new Set(CHORD_PRESETS.map(p=>p.id)).size,107);
  assert.equal(PAD_SOUND_GROUPS.length,16);
  assert.equal(PAD_SOUNDS.length,110);
  assert.equal(new Set(PAD_SOUNDS.map(p=>p.id)).size,110);
  assert.ok(!PAD_SOUNDS.some(p=>p.id==='kanun-sampled'));
  for (const sound of [...SOUND_BANK.presets,...CHORD_PATCHES]) {
    if(sound.kind!=='sample') assert.deepEqual(padModel(sound.id),sound,'Wrong shared pad model: '+sound.id);
  }
  for (const item of [...PAD_SOUND_GROUPS,...PAD_SOUNDS]) {
    assert.equal(germanText(item.name.en,true),item.name.de,'German instrument mismatch: '+item.id);
  }
  for (const language of ['en','tr','de']) {
    assert.equal(new Set(PAD_SOUNDS.map(p=>p.name[language])).size,110,'Ambiguous instrument name in '+language);
  }
});

test('same-sized catalogs with changed legacy ordering, wrong groups or switched Kanun voices fail verification', prepared, async () => {
  const {SOUND_BANK} = await load('scale-piano/sound-bank.js');
  for (const change of [
    presets => { [presets[0],presets[1]] = [presets[1],presets[0]]; },
    presets => { presets.find(p=>p.id==='kaval').group='winds'; },
    presets => { presets.find(p=>p.id==='kanun').sampleBank='kanun'; },
    presets => { presets.find(p=>p.id==='felt-grand').id='felt-piano'; }
  ]) {
    const copy=structuredClone(SOUND_BANK);
    change(copy.presets);
    assert.throws(()=>verifyScaleCatalog(copy),assert.AssertionError);
  }
});
