'use strict';

const text = {
  en: {
    knobs: 'Knobs', knobsInfo: 'Four assignable MIDI knobs, pitch wheel and sustain.',
    skip: 'Skip to instruments', language: 'Language', instruments: 'Instruments', tools: 'Studio tools',
    stageInfo: 'Play Pocket, Hand, Gamepad and Scale Piano together on one stage.', launchStage: 'Open stage', focusStage: 'Show stage',
    windows: 'Open windows', empty: 'Open an instrument to manage its window here.', tile: 'Tile windows', save: 'Save layout', restore: 'Restore layout',
    mac: 'Mac instruments', macInfo: 'Mini Map · Play Trackpad, Magic Mouse, Touch Bar and lid pedal together.',
    dictation: 'Dictation', dictationInfo: 'Record speech and work with the transcript.',
    connect: 'Device setup', connectInfo: 'Connect a phone or set up controller vibration.',
    pianoInfo: 'Play makams and microtonal scales with a MIDI keyboard.',
    handInfo: 'Play notes and chords with hand gestures on camera.',
    drumsInfo: 'Play a drum kit with two pens in front of the camera.',
    gamepadInfo: 'Map drums, chords and MIDI controls to a gamepad.',
    pocketInfo: 'Play chord pads, shape sound and record loops.',
    open: 'Open', focus: 'Show', close: 'Close', pin: 'Always on top', unpin: 'Turn off always on top',
    saved: 'Window layout saved.', restored: 'Window layout restored.',
    failed: 'The desktop app could not complete this action.', disconnected: 'The desktop window manager is unavailable.',
  },
  tr: {
    knobs: 'Potansiyometreler', knobsInfo: 'Dört atanabilir MIDI kontrolü, pitch bend ve sustain.',
    skip: 'Çalgılara geç', language: 'Dil', instruments: 'Çalgılar', tools: 'Stüdyo araçları',
    stageInfo: 'Pocket, Hand, Gamepad ve Scale Piano ile aynı sahnede çal.', launchStage: 'Sahneyi aç', focusStage: 'Sahneyi göster',
    windows: 'Açık pencereler', empty: 'Bir çalgı açtığında penceresini buradan yönetebilirsin.', tile: 'Pencereleri döşe', save: 'Düzeni kaydet', restore: 'Düzeni geri yükle',
    mac: 'Mac çalgıları', macInfo: 'Mini Map · Trackpad, Magic Mouse, Touch Bar ve kapak pedalını birlikte çal.',
    dictation: 'Dikte', dictationInfo: 'Konuşmanı kaydedip metne dönüştür.',
    connect: 'Aygıt kurulumu', connectInfo: 'Telefon bağla veya oyun kolu titreşimini ayarla.',
    pianoInfo: 'MIDI klavyeyle makamları ve mikrotonal dizileri çal.',
    handInfo: 'Kamera karşısında el hareketlerinle nota ve akor çal.',
    drumsInfo: 'Kamera önünde iki kalemle davul çal.',
    gamepadInfo: 'Oyun koluna davul, akor ve MIDI kontrolleri ata.',
    pocketInfo: 'Akor padlerini çal, sesi şekillendir ve döngü kaydet.',
    open: 'Aç', focus: 'Öne getir', close: 'Kapat', pin: 'Her zaman üstte tut', unpin: 'Üstte tutmayı kapat',
    saved: 'Pencere düzeni kaydedildi.', restored: 'Pencere düzeni geri yüklendi.',
    failed: 'Masaüstü uygulaması bu işlemi tamamlayamadı.', disconnected: 'Masaüstü pencere yöneticisine erişilemiyor.',
  },
  de: {
    knobs: 'Drehregler', knobsInfo: 'Vier MIDI-Regler, Pitchbend und Sustain.',
    skip: 'Zu den Instrumenten', language: 'Sprache', instruments: 'Instrumente', tools: 'Studiowerkzeuge',
    stageInfo: 'Spiele Pocket, Hand, Gamepad und Scale Piano gemeinsam auf einer Bühne.', launchStage: 'Bühne öffnen', focusStage: 'Bühne anzeigen',
    windows: 'Offene Fenster', empty: 'Öffne ein Instrument, um sein Fenster hier zu verwalten.', tile: 'Fenster anordnen', save: 'Layout speichern', restore: 'Layout laden',
    mac: 'Mac-Instrumente', macInfo: 'Mini Map · Trackpad, Magic Mouse, Touch Bar und Deckelpedal kombinieren.',
    dictation: 'Diktat', dictationInfo: 'Sprache aufnehmen und als Text bearbeiten.',
    connect: 'Geräte einrichten', connectInfo: 'Telefon verbinden oder Controller-Vibration einstellen.',
    pianoInfo: 'Spiele Makams und mikrotonale Tonleitern mit einem MIDI-Keyboard.',
    handInfo: 'Spiele Noten und Akkorde mit Handgesten vor der Kamera.',
    drumsInfo: 'Spiele mit zwei Stiften vor der Kamera Schlagzeug.',
    gamepadInfo: 'Belege dein Gamepad mit Drums, Akkorden und MIDI-Steuerungen.',
    pocketInfo: 'Spiele Akkord-Pads, forme den Klang und nimm Loops auf.',
    open: 'Öffnen', focus: 'Anzeigen', close: 'Schließen', pin: 'Immer im Vordergrund', unpin: 'Vordergrundmodus beenden',
    saved: 'Fensterlayout gespeichert.', restored: 'Fensterlayout geladen.',
    failed: 'Die Desktop-App konnte die Aktion nicht abschließen.', disconnected: 'Die Fensterverwaltung der Desktop-App ist nicht erreichbar.',
  },
};

const names = {stage: 'Performance Studio', piano: 'Scale Piano', gamepad: 'Gamepad Studio', hand: 'Hand Studio', pocket: 'Pocket Studio', drums: 'Air Drums'};
const cards = [
  ['hand', 'hand'], ['piano', 'scale'], ['drums', 'drums'], ['gamepad', 'gamepad'], ['pocket', 'pocket'],
];
const desktopTools = ['mac', 'dictation', 'connect'];
const api = window.studio;
const byId = id => document.getElementById(id);
let language = 'en';
let state = {platform: '', tools: []};
let statusTimer;
let stateVersion = 0;
const t = key => text[language][key];
const titleFor = id => names[id] || t(id);
const toolState = id => state.tools.find(tool => tool.id === id);

function element(tag, className) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  return node;
}

function icon(id, extraClass) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('class', extraClass ? 'icon ' + extraClass : 'icon');
  svg.setAttribute('aria-hidden', 'true');
  const use = document.createElementNS(ns, 'use');
  use.setAttribute('href', '#i-' + id);
  svg.append(use);
  return svg;
}

function actionButton(action, id, className) {
  const node = element('button', className);
  node.type = 'button';
  node.dataset.action = action;
  node.dataset.id = id;
  return node;
}

function label(node, action, id) {
  const value = t(action) + ' · ' + titleFor(id);
  node.setAttribute('aria-label', value);
  node.title = value;
}

function populate() {
  for (const [id, image] of cards) {
    const card = actionButton('activate', id, 'card');
    const picture = element('img');
    picture.src = './media/' + image + '.webp';
    picture.alt = '';
    picture.width = 600;
    picture.height = 300;
    const copy = element('span', 'card-copy');
    const heading = element('span', 'card-title');
    heading.append(titleFor(id), icon('open'));
    const description = element('span', 'card-info');
    description.id = id + '-info';
    description.dataset.label = id + 'Info';
    card.setAttribute('aria-describedby', description.id);
    copy.append(heading, description);
    card.append(picture, copy);
    byId('cards').append(card);
  }
  for (const id of ['mac','knobs','dictation','connect']) {
    const button = actionButton('activate', id, 'tool');
    const image = element('span', 'tool-icon');
    image.append(icon(id));
    const copy = element('span');
    const heading = element('span', 'tool-title');
    heading.dataset.label = id;
    const description = element('span', 'tool-info');
    description.dataset.label = id + 'Info';
    description.id = id + '-info';
    button.setAttribute('aria-describedby', description.id);
    copy.append(heading, description);
    button.append(image, copy, icon('open', 'tool-arrow'));
    byId('tools').append(button);
  }
}

function windowRow(id) {
  const row = element('li', 'window-row');
  row.dataset.id = id;
  const focus = actionButton('focus', id, 'window-focus');
  focus.append(icon('window'), element('span'));
  row.append(focus);
  const actions = ['pin', 'close'];
  for (const action of actions) {
    const button = actionButton(action, id, 'window-command');
    button.append(icon(action));
    row.append(button);
  }
  return row;
}

function renderWindows() {
  const open = state.tools.filter(tool => tool.open && (Object.hasOwn(names, tool.id) || desktopTools.includes(tool.id)));
  const list = byId('windows');
  for (const row of Array.from(list.children)) {
    if (!open.some(tool => tool.id === row.dataset.id)) {
      if (row.contains(document.activeElement)) {
        document.querySelector('[data-action="activate"][data-id="' + row.dataset.id + '"]')?.focus();
      }
      row.remove();
    }
  }
  for (const tool of open) {
    let row = Array.from(list.children).find(item => item.dataset.id === tool.id);
    if (!row) {
      row = windowRow(tool.id);
      list.append(row);
    }
    row.dataset.focused = String(Boolean(tool.focused));
    row.querySelector('.window-focus span').textContent = titleFor(tool.id);
    for (const button of row.querySelectorAll('button')) {
      const action = button.dataset.action;
      if (action === 'pin') button.setAttribute('aria-pressed', String(Boolean(tool.pinned)));
      label(button, action === 'pin' && tool.pinned ? 'unpin' : action, tool.id);
    }
  }
  byId('count').textContent = open.length;
  byId('empty').hidden = open.length > 0;
  const managed = open;
  document.querySelector('[data-action=tile]').disabled = !api || !managed.length;
  document.querySelector('[data-action=saveLayout]').disabled = !api || !open.length;
  document.querySelector('[data-action=restoreLayout]').disabled = !api || state.hasLayout === false;
}

function render() {
  language = Object.hasOwn(text, state.language) ? state.language : 'en';
  document.documentElement.lang = language;
  byId('language').value = language;
  document.querySelector('#stage-launch span').dataset.label = toolState('stage')?.open ? 'focusStage' : 'launchStage';
  for (const node of document.querySelectorAll('[data-label]')) node.textContent = t(node.dataset.label);
  for (const node of document.querySelectorAll('[data-action=activate]')) {
    const id = node.dataset.id;
    const tool = toolState(id);
    node.hidden = (id === 'mac'||id === 'knobs') && state.platform !== 'darwin';
    node.disabled = !api || tool?.available === false;
    label(node, tool?.open ? 'focus' : 'open', id);
  }
  renderWindows();
}

function announce(key) {
  clearTimeout(statusTimer);
  byId('status').textContent = t(key);
  statusTimer = setTimeout(() => { byId('status').textContent = ''; }, 6000);
}

function acceptState(snapshot) {
  if (!snapshot || !Array.isArray(snapshot.tools)) return;
  stateVersion++;
  state = snapshot;
  render();
}

async function refresh() {
  const atRequest = stateVersion;
  const latest = await api.state();
  if (atRequest === stateVersion) acceptState(latest);
}

async function perform(node) {
  const {action, id} = node.dataset;
  if (!api || node.disabled || node.dataset.pending) return;
  node.dataset.pending = 'true';
  try {
    let result;
    if(action==='activate' && id==='knobs' && state.platform==='darwin') result=await api.open('mac','knobs');
    else if (action === 'activate' && state.platform === 'darwin' && id === 'mac') result = await api.open('mac','map');
    else if (action === 'activate') result = await (toolState(id)?.open ? api.focus(id) : api.open(id));
    else if (action === 'pin') result = await api.pin(id, !toolState(id)?.pinned);
    else if (action === 'focus') result = await api.focus(id);
    else if (action === 'close') result = await api.close(id);
    else if (action === 'tile') result = await api.tile();
    else if (action === 'saveLayout') result = await api.saveLayout();
    else if (action === 'restoreLayout') result = await api.restoreLayout();
    if (result === false || result?.ok === false) throw new Error();
    await refresh();
    if (action === 'saveLayout') announce('saved');
    if (action === 'restoreLayout') announce('restored');
  } catch {
    announce('failed');
  } finally {
    delete node.dataset.pending;
  }
}

populate();
render();
document.addEventListener('click', event => {
  const node = event.target.closest('button[data-action]');
  if (node) perform(node);
});
byId('language').addEventListener('change', async event => {
  if (!api) return;
  try {
    await api.language(event.target.value);
    await refresh();
  } catch {
    render();
    announce('failed');
  }
});
if (api) {
  api.onState(snapshot => {
    if (snapshot && Array.isArray(snapshot.tools)) acceptState(snapshot);
    else refresh().catch(() => announce('failed'));
  });
  refresh().catch(() => announce('disconnected'));
} else {
  announce('disconnected');
}
