'use strict';
const fs = require('node:fs');
const path = require('node:path');

// Enable the instrument's existing, held-pad-aware language event both in the
// performance iframe and in its dedicated desktop window.
module.exports = function localize(rootPathToInstruments) {
  const file = path.join(rootPathToInstruments, 'gamepad-studio', 'app.js');
  const source = fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
  const prefix = "if (window.parent !== window && new URLSearchParams(location.search).get('performance') === '1') {";
  const suffix = "\n  window.addEventListener('tihulu-performance-language'";
  const before = prefix + suffix;
  const after = '{ // Desktop and Performance Studio language updates.' + suffix;
  if (source.includes(after)) return;
  if (source.split(before).length !== 2) throw new Error('Review Gamepad Studio language registration after changing the instrument revision.');
  fs.writeFileSync(file, source.replace(before, after));
};
