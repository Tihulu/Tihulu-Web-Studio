'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {allowInstrumentMidi} = require('../src/midi-permissions.cjs');
const {paths} = require('../src/workspace.cjs');
const origin = 'tihulu://studio/';
const stage = origin + '?view=stage';
const pocket = origin + 'mobile-studio/';

test('normal MIDI access works for each bundled page and the Performance Studio subframes', () => {
  for (const route of Object.values(paths)) {
    const page = new URL(route, origin).href;
    assert.equal(allowInstrumentMidi(page, page), true);
    assert.equal(allowInstrumentMidi(page, stage, origin), true);
  }
  assert.equal(allowInstrumentMidi(pocket + 'index.html?performance=1', stage, origin), true);
});

test('rejects unknown pages, foreign frames and untrusted parents', () => {
  for (const bad of [undefined, 'file:///tmp/index.html', 'https://tihulu.github.io/', 'tihulu://other/mobile-studio/',
    'tihulu://user@studio/mobile-studio/', 'tihulu://studio:123/mobile-studio/', origin + 'camera/guide.html', origin + 'other/']) {
    assert.equal(allowInstrumentMidi(bad, stage, origin), false);
    assert.equal(allowInstrumentMidi(pocket, bad, origin), false);
  }
  assert.equal(allowInstrumentMidi(pocket, stage, 'https://external.example/'), false);
});
