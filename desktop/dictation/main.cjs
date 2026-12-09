'use strict';

const { execFile } = require('node:child_process');
const fs = require('node:fs/promises');
const { constants } = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { promisify } = require('node:util');
const exec = promisify(execFile);

const maxSamples = 16000 * 60;
const locales = Object.freeze({ en: 'en-US', tr: 'tr-TR', de: 'de-DE' });
const knownErrors = new Set(['busy', 'invalidAudio', 'invalidLocale', 'unavailable', 'denied', 'noSpeech', 'offlineUnavailable', 'wrongModel', 'timeout', 'failed']);

function failure(code) { return Object.assign(new Error(code), { code }); }

function makeWav(samples) {
  if (!(samples instanceof Int16Array) || samples.length < 1 || samples.length > maxSamples) throw failure('invalidAudio');
  const bytes = samples.length * 2;
  const wav = Buffer.alloc(44 + bytes);
  wav.write('RIFF', 0);
  wav.writeUInt32LE(36 + bytes, 4);
  wav.write('WAVEfmt ', 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(16000, 24);
  wav.writeUInt32LE(32000, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write('data', 36);
  wav.writeUInt32LE(bytes, 40);
  for (let i = 0; i < samples.length; i++) wav.writeInt16LE(samples[i], 44 + i * 2);
  return wav;
}

async function usable(file, mode = constants.R_OK) {
  try {
    if (!file || !path.isAbsolute(file) || !(await fs.stat(file)).isFile()) return false;
    await fs.access(file, mode);
    return true;
  } catch { return false; }
}

async function findWhisper() {
  const name = process.platform === 'win32' ? 'whisper-cli.exe' : 'whisper-cli';
  const dirs = (process.env.PATH || '').split(path.delimiter).filter(dir => path.isAbsolute(dir));
  if (process.platform !== 'win32') dirs.push('/usr/local/bin', '/opt/homebrew/bin', '/usr/bin');
  const files = [process.env.TIHULU_WHISPER_CLI, ...new Set(dirs.map(dir => path.join(dir, name)))];
  for (const file of files) if (await usable(file, constants.X_OK)) return file;
  return null;
}

function registerDictation({ ipcMain, dialog, BrowserWindow, app, authorize }) {
  const active = new Map();
  const preferences = path.join(app.getPath('userData'), 'dictation-model.json');
  const apple = app.isPackaged
    ? path.join(process.resourcesPath, 'dictation', 'tihulu-speech')
    : path.join(__dirname, 'bin', 'tihulu-speech');

  async function engines() {
    let model = null;
    try { model = JSON.parse(await fs.readFile(preferences, 'utf8')).model; } catch {}
    if (!(await usable(model))) model = process.env.TIHULU_WHISPER_MODEL;
    const validModel = typeof model === 'string' && model.toLowerCase().endsWith('.bin') && await usable(model);
    return {
      apple: process.platform === 'darwin' && await usable(apple, constants.X_OK),
      whisper: await findWhisper(),
      model: validModel ? model : null
    };
  }

  function handle(name, handler) {
    ipcMain.handle('dictation:' + name, async (event, ...args) => {
      if (!authorize(event)) throw new Error('Forbidden');
      return handler(event, ...args);
    });
  }

  handle('status', async () => {
    const data = await engines();
    return { platform: process.platform, apple: data.apple, whisper: Boolean(data.whisper), model: data.model && path.basename(data.model) };
  });

  handle('model', async event => {
    const result = await dialog.showOpenDialog(BrowserWindow.fromWebContents(event.sender), {
      properties: ['openFile'], filters: [{ name: 'Whisper GGML', extensions: ['bin'] }]
    });
    const file = result.filePaths[0];
    if (result.canceled || !file || !file.toLowerCase().endsWith('.bin') || !(await usable(file))) return false;
    const tmp = preferences + '.tmp';
    await fs.mkdir(path.dirname(preferences), { recursive: true });
    await fs.writeFile(tmp, JSON.stringify({ model: file }), { mode: 0o600 });
    await fs.rename(tmp, preferences);
    return true;
  });

  handle('transcribe', async (event, provider, language, samples) => {
    const sender = event.sender;
    const id = sender.id;
    if (active.has(id)) return { error: 'busy' };
    const controller = new AbortController();
    const abort = () => controller.abort();
    active.set(id, controller);
    sender.once('destroyed', abort);
    sender.once('render-process-gone', abort);
    let dir;
    try {
      if (!Object.hasOwn(locales, language)) throw failure('invalidLocale');
      const wav = makeWav(samples);
      const data = await engines();
      if (provider === 'apple') {
        if (!data.apple) throw failure('unavailable');
      } else if (provider === 'whisper') {
        if (!data.whisper || !data.model) throw failure('unavailable');
        if (language !== 'en' && /\.en(?:[-.]|$)/i.test(path.basename(data.model))) throw failure('wrongModel');
      } else throw failure('unavailable');
      dir = await fs.mkdtemp(path.join(os.tmpdir(), 'tihulu-speech-'));
      const input = path.join(dir, 'clip.wav');
      const output = path.join(dir, 'transcription');
      await fs.writeFile(input, wav, { mode: 0o600 });
      const opts = { signal: controller.signal, timeout: 180000, maxBuffer: 2 * 1024 * 1024, windowsHide: true, cwd: dir };
      let transcript;
      if (provider === 'apple') {
        const { stdout } = await exec(apple, [locales[language], input], opts);
        const result = JSON.parse(stdout);
        if (result.error) throw failure(knownErrors.has(result.error) ? result.error : 'failed');
        transcript = result.text;
      } else {
        await exec(data.whisper, ['-m', data.model, '-l', language, '-f', input, '-otxt', '-of', output], opts);
        transcript = await fs.readFile(output + '.txt', 'utf8');
      }
      if (typeof transcript !== 'string' || !transcript.trim()) throw failure('noSpeech');
      return { text: transcript.trim() };
    } catch (error) {
      return { error: knownErrors.has(error.code) ? error.code : error.killed ? 'timeout' : 'failed' };
    } finally {
      sender.removeListener('destroyed', abort);
      sender.removeListener('render-process-gone', abort);
      active.delete(id);
      if (dir) await fs.rm(dir, { recursive: true, force: true }).catch(() => {});
    }
  });

  handle('copy', (_, value) => {
    if (typeof value !== 'string' || value.length > 1024 * 1024) return false;
    require('electron').clipboard.writeText(value);
    return true;
  });
  app.once('will-quit', () => { for (const task of active.values()) task.abort(); });
}

module.exports = { makeWav, registerDictation };
