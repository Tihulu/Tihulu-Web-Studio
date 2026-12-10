// SPDX-License-Identifier: AGPL-3.0-or-later
'use strict';
const assert = require('node:assert/strict');

// Independent of the pinned snapshot. Do not regenerate these expectations from
// the package under test. Saved projects identify a sound by its original ID.
const legacyIDs = `
  grand-piano electric-piano drawbar-organ baglama oud kanun-sampled kanun ney tanbur kemence mey
  analog-lead warm-pad pulse-keys sub-bass bright-piano upright-piano reed-electric-piano clavinet
  harpsichord church-organ reed-organ accordion nylon-guitar steel-guitar muted-guitar harp mandolin
  violin viola cello string-ensemble flute clarinet oboe bassoon trumpet french-horn trombone marimba
  vibraphone glockenspiel tubular-bell celesta finger-bass picked-bass acoustic-bass glass-pad soft-lead saw-pad
`.trim().split(/\s+/);
const groups = {
  keys: 'grand-piano electric-piano bright-piano upright-piano reed-electric-piano clavinet harpsichord felt-grand tack-piano fm-keys',
  organs: 'drawbar-organ church-organ reed-organ accordion harmonica bandoneon',
  turkish: 'baglama oud kanun-sampled kanun ney tanbur kemence mey cura divan-sazi cumbus kabak-kemane yayli-tanbur kaval zurna tulum',
  plucked: 'nylon-guitar steel-guitar muted-guitar harp mandolin',
  strings: 'violin viola cello string-ensemble pizzicato double-bass',
  winds: 'flute clarinet oboe bassoon piccolo alto-sax tenor-sax bass-clarinet',
  brass: 'trumpet french-horn trombone muted-trumpet tuba',
  mallets: 'marimba vibraphone glockenspiel tubular-bell celesta',
  bass: 'sub-bass finger-bass picked-bass acoustic-bass',
  synth: 'analog-lead warm-pad pulse-keys glass-pad soft-lead saw-pad',
  'world-strings': 'sitar sarod bouzouki-warm charango koto shamisen balalaika santur',
  'electric-guitars': 'clean-electric jazz-guitar funk-guitar chorus-guitar overdrive-guitar fuzz-guitar',
  voices: 'choir-ah choir-oo chamber-choir vocal-air vocoder',
  percussion: 'kalimba-bright handpan steel-pan music-box wood-block crystal-bowl'
};
const bankIDs = Object.fromEntries(Object.entries(groups).map(([group, ids]) => [group, ids.split(' ')]));

function verifyScaleCatalog(catalog) {
  assert.equal(catalog.schema, 1);
  const ids = catalog.presets.map(p => p.id);
  assert.equal(ids.length, 96, 'Package all 96 sounds');
  assert.equal(new Set(ids).size, 96, 'Preserve unique stable sound IDs');
  assert.deepEqual(ids.slice(0, 50), legacyIDs, 'Keep all previous sound IDs in order');
  assert.deepEqual(catalog.groups.map(g => g.id), Object.keys(bankIDs), 'Expose all 14 sound banks');
  for (const [group, expected] of Object.entries(bankIDs)) {
    const actual = catalog.presets.filter(p => p.group === group).map(p => p.id);
    assert.deepEqual(actual, expected, 'Missing or misplaced Scale sound in ' + group);
  }
  assert.deepEqual(catalog.presets.filter(p => p.kind === 'sample' || p.sampleBank).map(p => [p.id,p.sampleBank,p.kind]),
    [['kanun-sampled', 'kanun', 'sample']], 'Keep recorded and modeled Kanun distinct');
  assert.equal(catalog.sampleBanks.kanun.length, 18, 'Keep all calibrated Kanun roots');
}

module.exports = {bankIDs, verifyScaleCatalog};
