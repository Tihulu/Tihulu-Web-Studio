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

test('Scale Piano translates factory labels, sound counts and nested actions without renaming musician data', () => {
  for (const [source, german] of Object.entries({
    'Find a sound':'Klang suchen', 'Search all sounds':'Alle Klänge durchsuchen',
    'All sounds · 96':'Alle Klänge · 96', 'Turkish instruments · 16':'Türkische Instrumente · 16',
    'Electric guitars · 6':'E-Gitarren · 6', 'World strings · 8':'Saiteninstrumente der Welt · 8',
    'Voices & choirs · 5':'Stimmen und Chöre · 5', 'Tuned percussion · 6':'Gestimmte Schlaginstrumente · 6',
    'Preview · Kanun · recorded':'Anhören · Kanun · Aufnahme',
    'Stop preview · Choir · Oo':'Wiedergabe stoppen · Chor · Uh',
    'Add to favorites · Music box':'Zu Favoriten hinzufügen · Spieluhr',
    'Remove from favorites · Cümbüş':'Aus Favoriten entfernen · Cümbüş',
    'Cura':'Cura', 'Yaylı tanbur':'Yaylı tanbur', 'No matching sounds.':'Keine passenden Klänge gefunden.'
  })) assert.equal(germanText(source, true), german);
  assert.equal(germanText('Music box'), 'Music box');
  assert.equal(germanText('Kit saved · Choir · Oo'), 'Kit gespeichert · Choir · Oo');
});
