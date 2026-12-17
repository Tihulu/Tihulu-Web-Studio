'use strict';

const {paths} = require('./workspace.cjs');
const instrumentPages = new Set(Object.values(paths).map(route => new URL(route, 'tihulu://studio/').pathname));

function trustedStudio(url) {
  try {
    const page = new URL(url);
    if (page.protocol === 'tihulu:' && page.host === 'studio' && !page.username && !page.password) return page;
  } catch {}
  return null;
}

function isInstrumentPage(url) {
  const page = trustedStudio(url);
  return Boolean(page && instrumentPages.has(page.pathname.replace(/\/index\.html$/, '/')));
}

// In Electron 45 the normal Web MIDI request with {sysex:false} also reports
// permission type "midiSysex". Only bundled instrument documents may request it.
function allowInstrumentMidi(requestingUrl, topUrl, embeddingOrigin) {
  return isInstrumentPage(requestingUrl) && isInstrumentPage(topUrl) &&
    (!embeddingOrigin || Boolean(trustedStudio(embeddingOrigin)));
}

module.exports = {allowInstrumentMidi};
