'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { germanText } = require('../src/studio-language.js');

test('German covers each instrument’s primary play control and live status', () => {
  for (const [source, german] of Object.entries({
    'Start camera':'Kamera starten', 'Start pen camera':'Stiftkamera starten', 'Start audio':'Audio starten',
    'Start playing':'Wiedergabe starten', 'All notes off':'Alle Noten aus', Workspace:'Arbeitsbereich',
    'Playing · bar 2 of 8':'Wiedergabe · Takt 2 von 8',
    'Video frames: 14 · Hand checks: 5':'Videobilder: 14 · Handmessungen: 5',
    '0/4 connected':'0/4 verbunden', 'Rast · 53-comma':'Rast · 53-comma'
  })) assert.equal(germanText(source), german);
});

test('German drum-kit controls distinguish a factory action from a user-supplied kit name', () => {
  assert.equal(germanText('Drum pad preset'), 'Drum-Pad-Belegung');
  assert.equal(germanText('This player’s kits'), 'Kits dieses Spielers');
  assert.equal(germanText('Save kit…'), 'Kit speichern…');
  assert.equal(germanText('Turkish darbuka & tambourine'), 'Türkische Darbuka und Tamburin');
  assert.equal(germanText('Kit saved · House · Save kit'), 'Kit gespeichert · House · Save kit');
});

test('Pocket pairing describes both network choices and playing without MIDI', () => {
  assert.equal(germanText('Pair phone · Wi-Fi / Internet QR'), 'Telefon koppeln · WLAN- oder Internet-QR');
  assert.equal(germanText('Connect MIDI and choose an output or enable the computer’s sound bank.'),
    'Verbinde MIDI und wähle einen Ausgang oder aktiviere die Klangbank des Computers.');
});
