// The shared hardware editor supplies English and Turkish. Desktop adds German
// to the same controls, including regenerated options and hardware status.
const translations = new Map(Object.entries({
  'Native Gamepad Studio':'Natives Gamepad-Studio','Guide':'Anleitung','Start audio':'Audio starten','Stop all':'Alles stoppen','Devices':'Geräte',
  'MIDI Helper':'MIDI-Helfer','Lid pedal':'Deckelpedal','Mac hardware':'Mac-Hardware',
  'Hold a note and slide sideways to change its pitch.':'Halte einen Ton und gleite seitlich, um seine Höhe zu verändern.',
  'Fretted':'Mit Bünden','Fretless':'Bundlos','Drums':'Schlagzeug','Playing surface':'Spielfläche',
  'Play by scrolling':'Durch Scrollen spielen','Point at a note. Scroll with two fingers on a trackpad or one on Magic Mouse.':'Zeige auf einen Ton und scrolle mit zwei Fingern auf dem Trackpad oder einem Finger auf der Magic Mouse.',
  'Set Play on to Contact to play by scrolling.':'Wähle Berührung als Auslöser, um durch Scrollen zu spielen.',
  'Play with Force Click':'Mit kräftigem Klick spielen','Set Play on to Contact, Physical click or Measured pressure to use Force Click.':'Wähle als Auslöser Berührung, physischer Klick oder gemessener Druck.',
  'On a Force Touch trackpad, point at a note or pad and press through the second click to play. Ease the pressure to release the note.':'Zeige mit dem Force Touch Trackpad auf einen Ton oder ein Pad und drücke bis zum zweiten Klick. Lasse zum Beenden den Druck nach.',
  'Touch or click and drag to play. Use multiple fingers on a touchscreen.':'Berühre die Fläche oder klicke und ziehe. Auf einem Touchscreen kannst du mehrere Finger verwenden.',
  'Hold Space or Enter to play. Move with the arrow keys.':'Halte die Leer- oder Eingabetaste zum Spielen. Mit den Pfeiltasten änderst du die Position.',
  'Root':'Grundton','Scale':'Tonleiter','Major':'Dur','Minor':'Moll','Octave':'Oktave','Drum kit':'Schlagzeug-Set','Studio kit':'Studio-Set',
  'Y vibrato':'Vibrato auf Y','Control surface':'Steuerfläche','XY control surface':'XY-Steuerfläche','Assign each axis in the Mappings panel.':'Ordne die Achsen im Bereich Zuweisungen zu.',
  'Sustain only':'Nur Sustain','Pedal gesture':'Pedalgeste','Off':'Aus','Touch hold':'Berührung halten','Tap to toggle':'Zum Umschalten tippen',
  'Contact size threshold':'Schwelle für Kontaktfläche','Click pressure (experimental)':'Klickdruck (experimentell)','Physical click hold':'Klick halten','Physical click toggle':'Durch Klicken umschalten',
  'Threshold (%)':'Schwelle (%)','Use axes while pedaling':'Achsen bei betätigtem Pedal nutzen','Hold sustain':'Sustain halten','Sustain lock':'Sustain einrasten',
  'Lid angle':'Deckelwinkel','Preview angle in browser':'Winkelvorschau','Wah preset':'Wah-Voreinstellung','Return to neutral':'In Neutralstellung',
  'Low angle (°)':'Unterer Winkel (°)','Capture low':'Unteren Winkel erfassen','High angle (°)':'Oberer Winkel (°)','Capture high':'Oberen Winkel erfassen',
  'Pedal input':'Pedaleingang','Preview only':'Nur Vorschau','On-screen pedal':'Bildschirmpedal','Lid sensor':'Deckelsensor','Pedal mode':'Pedalmodus',
  'Continuous':'Stufenlos','Switch':'Schalter','Target':'Ziel','Switch behavior':'Schaltverhalten','Momentary':'Tastend','Lock':'Einrasten',
  'Response curve':'Kennlinie','Soft start':'Sanfter Anstieg','Fast start':'Schneller Anstieg','Smoothing':'Glättung','Invert direction':'Richtung umkehren',
  'Playable strip':'Spielbare Leiste','Hold Sustain, or slide to the right edge and release to lock. Tap again to unlock. With the slot focused, hold Space or press L to toggle the lock.':'Halte Sustain oder gleite zum rechten Rand und lasse zum Einrasten los. Erneut antippen zum Lösen. Auf der Tastatur hält die Leertaste das Pedal, L schaltet die Sperre.',
  'Play with F1–F8':'Mit F1–F8 spielen','Focus the strip. On Mac, hold Fn and tap F1–F8 on the Touch Bar. Some keys may be reserved by the system or browser.':'Wähle die Leiste aus. Halte auf dem Mac Fn und tippe F1–F8 auf der Touch Bar. Manche Tasten sind vom System belegt.',
  'Preview continuous control':'Stufenlose Steuerung testen','Slot editor':'Feld bearbeiten','Slot':'Feld','Label':'Beschriftung','Action':'Aktion','Drum':'Schlagzeug',
  'Note / CC number':'Note / CC-Nummer','On release':'Beim Loslassen','Spring back':'Zurückspringen','Keep value':'Wert halten','Hold · slide right to lock':'Halten · nach rechts gleiten zum Einrasten',
  'Save slot':'Feld speichern','Inspector':'Einstellungen','Sound & MIDI':'Klang & MIDI','Output':'Ausgang','Built-in audio':'Interner Klang','Built-in + MIDI':'Interner Klang + MIDI',
  'Master volume':'Gesamtlautstärke','Connect MIDI':'MIDI verbinden','MIDI output port':'MIDI-Ausgang','Choose output':'Ausgang wählen','Channel':'Kanal','Per-note bend':'Pitchbend je Note',
  'MIDI input':'MIDI-Eingang','Choose input':'Eingang wählen','Mappings':'Zuweisungen','Hardware role':'Gerätefunktion','Gesture':'Geste','X position':'X-Position','Y position':'Y-Position',
  'Pressure':'Druck','Contact size':'Kontaktfläche','Contact':'Berührung','Response':'Reaktion','Absolute':'Absolut','Relative':'Relativ',
  'Starting value (%)':'Startwert (%)','Movement gain':'Bewegungsverstärkung','Smoothing (ms)':'Glättung (ms)','Save mapping':'Zuweisung speichern',
  'Haptics':'Haptik','Enable haptics':'Haptik aktivieren','Pattern':'Muster','Generic':'Standard','Alignment':'Ausrichtung','Level change':'Stufenwechsel','Trigger':'Auslöser',
  'Note attack':'Notenbeginn','Fret change':'Bundwechsel','Drum hit':'Schlagzeuganschlag','All':'Alle','Test haptic':'Haptik testen','Connect your Mac for haptics':'Mac für Haptik verbinden',
  'Saved setups':'Gespeicherte Konfigurationen','Setup name':'Name der Konfiguration','Save setup':'Konfiguration speichern','Saved setup':'Gespeicherte Konfiguration','Load setup':'Konfiguration laden',
  'Export':'Exportieren','Import':'Importieren','Enable hardware':'Hardware aktivieren','Stop hardware':'Hardware stoppen','Lock pointer while playing (Esc to release)':'Mauszeiger beim Spielen sperren (Esc zum Freigeben)',
  'Companion ready':'Mac-Hardware bereit','Capture on':'Erfassung aktiv','Enable hardware, then touch the device you want to play.':'Aktiviere die Hardware und berühre das Gerät, das du spielen möchtest.',
  'Open original Mac editor':'Ursprünglichen Mac-Editor öffnen','Audio ready':'Audio bereit','Input off':'Eingang aus','Audio could not start. Press Start audio.':'Audio konnte nicht starten. Wähle „Audio starten“.',
  'All notes and controls released.':'Alle Noten und Bedienelemente freigegeben.','Connect MIDI and choose an output port.':'Verbinde MIDI und wähle einen Ausgang.',
  'Play the surface with a pointer or a connected Magic Mouse.':'Spiele mit dem Mauszeiger oder einer verbundenen Magic Mouse.',
  'Set Hardware role to MIDI Helper to use the physical device.':'Wähle unter Gerätefunktion den MIDI-Helfer aus.',
  'Capture two comfortable lid angles, then choose what the pedal controls.':'Erfasse zwei bequeme Deckelwinkel und wähle das Steuerziel des Pedals.',
  'Play piano, chords and controller strips, or assign eight custom slots.':'Spiele Klavier, Akkorde und Reglerleisten oder belege acht eigene Felder.',
  'New mapping':'Neue Zuweisung','Edit mapping':'Zuweisung bearbeiten','Mapping saved.':'Zuweisung gespeichert.','Setup imported.':'Konfiguration importiert.',
  'Setup exported.':'Konfiguration exportiert.','Setup saved.':'Konfiguration gespeichert.','Touch Bar slot saved.':'Touch-Bar-Feld gespeichert.',
  'Spring':'Zurückspringen','Hold':'Halten','Held':'Gehalten','Locked':'Eingerastet','Hold while pressed':'Während des Drückens halten','Tap':'Tippen','Tap to latch':'Zum Einrasten tippen',
  'Chord pads':'Akkord-Pads','Drum pads':'Schlagzeug-Pads','Melody':'Melodie','Chords':'Akkorde','Strings':'Saiten','Presets':'Voreinstellungen',
  'Pressure threshold':'Druckschwelle','Measured pressure':'Gemessener Druck','Physical click':'Physischer Klick','Drums on channel 10':'Schlagzeug auf Kanal 10',
  'MIDI connected.':'MIDI verbunden.','Check the MIDI port and channel configuration.':'Prüfe MIDI-Anschluss und Kanal.',
  'Preview':'Vorschau','Slot assignments':'Feldzuweisungen','Current notes':'Aktuelle Noten','Play the instrument':'Instrument spielen','Playing mode':'Spielmodus'
}));
let observer;
const originals = new WeakMap();
function translateNode(node) {
  if (node.nodeType === Node.TEXT_NODE) {
    const raw = node.nodeValue;
    let value = translations.get(raw.trim());
    if (!value && raw.startsWith('Detected · ')) {
      value = raw.replace('Detected · ', 'Erkannt · ').replace('lid angle','Deckelwinkel').replace('haptics','Haptik');
    }
    if (value && value !== raw.trim()) {
      const replacement = raw.replace(raw.trim(), value);
      originals.set(node, [raw, replacement]);
      node.nodeValue = replacement;
    }
  } else if (node.nodeType === Node.ELEMENT_NODE && !['SCRIPT','STYLE','SVG'].includes(node.tagName)) {
    for (const child of node.childNodes) translateNode(child);
  }
}
window.studioSetGerman = enabled => {
  observer?.disconnect();
  if (!enabled) {
    if (observer) {
      const nodes = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      while (nodes.nextNode()) {
        const node = nodes.currentNode;
        const pair = originals.get(node);
        if (pair && pair[1] === node.nodeValue) node.nodeValue = pair[0];
      }
    }
    observer = null;
    return;
  }
  document.documentElement.lang = 'de';
  translateNode(document.body);
  observer = new MutationObserver(changes => {
    for (const change of changes) {
      if (change.type === 'characterData') translateNode(change.target);
      for (const node of change.addedNodes) translateNode(node);
    }
    if (document.documentElement.lang !== 'de') document.documentElement.lang = 'de';
  });
  observer.observe(document.body, {subtree:true, childList:true, characterData:true});
};
