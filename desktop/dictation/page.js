'use strict';
const ui = Object.fromEntries([...document.querySelectorAll('[id]')].map(el => [el.id, el]));
const supported = code => Object.hasOwn(dictationStrings, code);
const initial = new URLSearchParams(location.search).get('lang');
let language = supported(initial) ? initial : 'en';
let state = { platform: '', apple: false, whisper: false, model: null };
let phase = 'idle';
let message = '';
let recorder = null;
let stream = null;
let timer = null;
let cueIndex = 0;
const t = key => dictationStrings[language][key];
ui.spoken.value = language;

function renderCue() {
  const words = ui.transcript.value.match(/\S+/gu) || [];
  cueIndex = Math.max(0, Math.min(cueIndex, words.length - 1));
  if(ui.cue.textContent !== (words[cueIndex] || '—'))ui.cue.textContent = words[cueIndex] || '—';
  ui.prev.disabled = cueIndex <= 0;
  ui.next.disabled = cueIndex >= words.length - 1;
  ui.copy.disabled = ui.transcript.value.length === 0;
}

function render() {
  const active = phase !== 'idle';
  const isApple = ui.provider.value === 'apple';
  const ready = isApple ? state.apple : state.whisper && state.model;
  document.documentElement.lang = language;
  if (!window.macPanel) document.title = t('title') + ' · Tihulu';
  document.querySelectorAll('[data-i]').forEach(el => { el.textContent = t(el.dataset.i); });
  ui.transcript.placeholder = t('placeholder');
  ui.recordLabel.textContent = t(phase === 'recording' ? 'stop' : 'record');
  ui.record.classList.toggle('recording', phase === 'recording');
  ui.record.disabled = phase === 'recording' ? false : active || !ready;
  ui.provider.disabled = active;
  ui.spoken.disabled = active;
  ui.model.disabled = active;
  ui.modelRow.hidden = isApple;
  ui.modelName.textContent = state.model || t('noModel');
  const shortcut = state.platform === 'win32' ? t('winShortcut') : state.platform === 'darwin' ? t('macShortcut') : '';
  ui.guidance.textContent = [ready ? t('clip') : t('install'), shortcut].filter(Boolean).join('\n');
  ui.status.textContent = message ? t(message) : ready ? t('ready') : '';
  renderCue();
}

async function refresh(first = false) {
  state = await window.dictation.status();
  ui.provider.options[0].disabled = !state.apple;
  if (first || (!state.apple && ui.provider.value === 'apple')) ui.provider.value = state.apple ? 'apple' : 'whisper';
  render();
}

function releaseMic() {
  if (stream) stream.getTracks().forEach(track => track.stop());
  stream = null;
  clearTimeout(timer);
  timer = null;
}

async function pcm16(blob) {
  if (blob.size > 5 * 1024 * 1024 || !blob.size) throw new Error('invalidAudio');
  const audio = await new OfflineAudioContext(1, 1, 16000).decodeAudioData(await blob.arrayBuffer());
  const length = Math.min(audio.length, 60 * 16000);
  const result = new Int16Array(length);
  const channels = Array.from({ length: audio.numberOfChannels }, (_, i) => audio.getChannelData(i));
  for (let i = 0; i < length; i++) {
    let v = 0;
    for (const channel of channels) v += channel[i];
    v = Math.max(-1, Math.min(1, v / channels.length));
    result[i] = Math.round(v < 0 ? v * 32768 : v * 32767);
  }
  return result;
}

async function finishTake(chunks, mimeType) {
  releaseMic();
  phase = 'processing';
  message = 'processing';
  render();
  try {
    const samples = await pcm16(new Blob(chunks, { type: mimeType }));
    const response = await window.dictation.transcribe(ui.provider.value, ui.spoken.value, samples);
    if (response.error) message = t(response.error) ? response.error : 'failed';
    else {
      const prefix = ui.transcript.value && !/\s$/u.test(ui.transcript.value) ? '\n' : '';
      ui.transcript.value += prefix + response.text;firstCue=true;
      message = 'done';
    }
  } catch (error) { message = error.message === 'invalidAudio' ? 'invalidAudio' : 'failed'; }
  finally { recorder = null; phase = 'idle'; render(); }
}

function stopTake() {
  if (phase !== 'recording' || !recorder || recorder.state !== 'recording') return;
  phase = 'stopping';
  recorder.stop();
  render();
}

let cancelCapture=false;
window.addEventListener('tihulu:leave-dictation',()=>{
  cancelCapture=true;
  stopTake();
});
ui.record.addEventListener('click', async () => {
  if (phase === 'recording') { stopTake(); return; }
  if (phase !== 'idle') return;
  cancelCapture=false;
  phase = 'permission';
  message = 'permission';
  render();
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1 }, video: false });
    if(cancelCapture){releaseMic();phase='idle';message='';render();return;}
    const chunks = [];
    const capture = new MediaRecorder(stream);
    recorder = capture;
    capture.addEventListener('dataavailable', event => { if (event.data.size) chunks.push(event.data); });
    capture.addEventListener('error', () => { releaseMic(); phase = 'idle'; message = 'mic'; recorder = null; render(); });
    capture.addEventListener('stop', () => { if (recorder === capture) void finishTake(chunks, capture.mimeType); }, { once: true });
    capture.start();
    timer = setTimeout(stopTake, 55000);
    phase = 'recording';
    message = 'recording';
  } catch { releaseMic(); phase = 'idle'; message = 'mic'; recorder = null; }
  render();
});

window.addEventListener('pagehide', releaseMic);
ui.model.addEventListener('click', async () => {
  try { if (await window.dictation.model()) { message = ''; await refresh(); } }
  catch { message = 'failed'; render(); }
});
ui.copy.addEventListener('click', async () => {
  try { message = await window.dictation.copy(ui.transcript.value) ? 'copied' : 'copyFailed'; }
  catch { message = 'copyFailed'; }
  render();
});
ui.transcript.addEventListener('input', renderCue);
// A local note can move a lyric cue without transferring the text to the hardware driver.
let firstCue = true;
ui.transcript.addEventListener('input',()=>{firstCue=true;});
window.addEventListener('tihulu:cue',()=>{
  if(!ui.transcript.value.trim())return;
  cueIndex=firstCue?0:cueIndex+1; firstCue=false;
  renderCue();
});
ui.prev.addEventListener('click', () => { cueIndex--; renderCue(); });
ui.next.addEventListener('click', () => { cueIndex++; renderCue(); });
ui.provider.addEventListener('change', () => { message = ''; render(); });
window.dictation.onLanguage(code => {
  if (supported(code)) { language = code; render(); }
});
refresh(true).catch(() => { message = 'failed'; render(); });
