// SPDX-License-Identifier: AGPL-3.0-or-later
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {createHash} = require('node:crypto');

function buildRevision(file) {
  const match = fs.readFileSync(file, 'utf8').match(/<key>NoSpeakerBuildSHA<\/key>\s*<string>([a-f0-9]{40})<\/string>/);
  assert.ok(match, 'The native bundle must identify its complete source revision');
  return match[1];
}

/** Inspect the extracted native bundle, not only the repository's catalog. */
function verifyScaleBank(nativeResources, expectedBank = path.join(__dirname, '../instruments/scale-piano')) {
  const bank = path.join(nativeResources, 'scale-piano');
  const catalog = JSON.parse(fs.readFileSync(path.join(bank, 'sound-bank.json'), 'utf8'));
  const expected = JSON.parse(fs.readFileSync(path.join(expectedBank, 'sound-bank.json'), 'utf8'));
  assert.equal(buildRevision(path.join(nativeResources, '../Info.plist')),
    buildRevision(path.join(__dirname, '../../tools/mac-studio-bridge/Info.plist')),
    'The extracted native editor must use the pinned native source');
  assert.deepEqual(catalog, expected, 'Native and Desktop Scale recipes, IDs, labels and calibrated roots must agree');
  assert.equal(catalog.schema, 1);
  assert.equal(catalog.presets.length, 50, 'Package all 50 sounds');
  assert.equal(new Set(catalog.presets.map(preset => preset.id)).size, 50, 'Preserve unique stable sound IDs');
  assert.equal(catalog.groups.length, 10, 'Package all 10 banks');
  assert.equal(catalog.presets.filter(preset => preset.group === 'turkish').length, 8, 'Package all eight Turkish instruments');
  const recordings = catalog.sampleBanks.kanun;
  assert.equal(recordings.length, 18, 'Package all 18 recorded Kanun anchors');
  assert.equal(new Set(recordings.map(recording => recording.file)).size, 18);

  const equalFile = name => {
    const actual = fs.readFileSync(path.join(bank, name));
    const reference = fs.readFileSync(path.join(expectedBank, name));
    const digest = bytes => createHash('sha256').update(bytes).digest('hex');
    assert.equal(digest(actual), digest(reference), 'Packaged Scale asset differs: ' + name);
    return actual;
  };
  for (const name of ['engine.js', 'samples.js', 'sound-bank.js', 'samples/CREDITS.md']) equalFile(name);
  for (const recording of recordings) {
    assert.match(recording.file, /^samples\/kanun-\d+\.flac$/);
    assert.ok(Number.isFinite(recording.midi) && recording.midi >= 0 && recording.midi <= 127,
      'Keep the measured fractional sample root');
    const bytes = equalFile(recording.file);
    assert.ok(bytes.length > 42 && bytes.subarray(0, 4).toString('ascii') === 'fLaC',
      'Package the real FLAC recording: ' + recording.file);
  }
  console.log('Packaged native Scale Piano: 50 sounds, 10 banks, eight Turkish instruments and 18 identical calibrated FLAC recordings verified.');
}

if (require.main === module) {
  if (!process.argv[2]) throw Error('Usage: node verify-scale-bank.cjs <native Contents/Resources> [prepared Scale bank]');
  verifyScaleBank(path.resolve(process.argv[2]), process.argv[3] && path.resolve(process.argv[3]));
}
module.exports = {verifyScaleBank};
