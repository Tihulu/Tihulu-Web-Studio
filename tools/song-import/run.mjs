// SPDX-License-Identifier: AGPL-3.0-or-later
// GitHub Actions entry point. Source pages and issue text are always data.
import {readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {
  IMPORT_GITHUB_REPO, IMPORT_LIMITS, importRequestKey,
  normalizeChordSymbol, parseSongHTML, safeSourceURL
} from '../../shared/song-import-core.mjs';

export const RESULT_BRANCH = 'song-import-results';
export const APPROVAL_LABEL = 'song-import-approved';
export const RUN_LIMITS = Object.freeze({
  eventBytes: 1_000_000, issueBytes: 8192, seeds: 2, redirects: 3,
  sourceMs: 15_000, apiMs: 10_000, apiBytes: 350_000, resultBytes: 250_000,
  writeAttempts: 4, clockSkewMs: 60_000
});
const trustedAssociations = new Set(['OWNER', 'MEMBER', 'COLLABORATOR']);
const shaPattern = /^[a-f0-9]{40}$/;
const keyPattern = /^[a-f0-9]{64}$/;
const sourceHeaders = Object.freeze({
  Accept: 'text/html, application/xhtml+xml',
  'User-Agent': 'Tihulu-Song-Importer/1.0 (+https://github.com/Tihulu/Tihulu-Web-Studio)'
});

class ImportError extends Error {
  constructor(code, status = 'error') { super(code); this.code = code; this.resultStatus = status; }
}
function requireValue(condition, code) { if (!condition) throw new ImportError(code); }
function cancelBody(response) { void response.body?.cancel().catch(() => {}); }
const wait = milliseconds => new Promise(resolve => setTimeout(resolve, milliseconds));

export async function normalizeRequest(value) {
  requireValue(typeof value === 'string' && value.length <= 2048 && !/[\u0000-\u0020\u007f]/.test(value), 'INVALID_SOURCE');
  const url = safeSourceURL(value, {supportedOnly: true});
  requireValue(url, 'INVALID_SOURCE');
  return {url, key: await importRequestKey(url)};
}

export function authorizedIssue(event) {
  const issue = event?.issue;
  if (!issue || issue.pull_request || issue.state !== 'open') return false;
  if (!['opened', 'reopened', 'edited', 'labeled'].includes(event.action)) return false;
  if (!/^\[Song import\] [a-f0-9]{12}$/.test(issue.title ?? '')) return false;
  if (trustedAssociations.has(issue.author_association)) return true;
  // Approval belongs to this label event's body snapshot. A later author edit
  // cannot silently change the approved URL; remove/reapply the label to retry.
  return event.action === 'labeled' && event.label?.name === APPROVAL_LABEL &&
    issue.labels?.some(label => label?.name === APPROVAL_LABEL) === true;
}

export async function issueRequest(event) {
  requireValue(authorizedIssue(event), 'UNAUTHORIZED_ISSUE');
  const body = event.issue.body;
  requireValue(typeof body === 'string' && Buffer.byteLength(body) <= RUN_LIMITS.issueBytes && !/\u0000/.test(body), 'INVALID_ISSUE_BODY');
  const urls = [], keys = [];
  for (const line of body.split(/\r?\n/)) {
    const field = /^\s*(URL|Key)\s*:\s*(.*?)\s*$/i.exec(line);
    if (field) (field[1].toLowerCase() === 'url' ? urls : keys).push(field[2]);
  }
  requireValue(urls.length === 1 && keys.length === 1 && keyPattern.test(keys[0]), 'INVALID_ISSUE_FIELDS');
  const request = await normalizeRequest(urls[0]);
  requireValue(keys[0] === request.key && event.issue.title === `[Song import] ${request.key.slice(0, 12)}`, 'KEY_MISMATCH');
  return request;
}

export async function requestsForEvent({eventName, event, repository, ref}, seeds = []) {
  requireValue(repository === IMPORT_GITHUB_REPO && event?.repository?.full_name === IMPORT_GITHUB_REPO, 'WRONG_REPOSITORY');
  if (eventName === 'pull_request') return [];
  if (eventName === 'issues') return authorizedIssue(event) ? [await issueRequest(event)] : [];
  if (eventName === 'workflow_dispatch') {
    requireValue(ref === 'refs/heads/main', 'MAIN_REQUIRED');
    return [await normalizeRequest(event.inputs?.url)];
  }
  if (eventName === 'push') {
    requireValue(ref === 'refs/heads/main' && event.ref === ref && !event.deleted, 'MAIN_REQUIRED');
    requireValue(Array.isArray(seeds) && seeds.length > 0 && seeds.length <= RUN_LIMITS.seeds, 'INVALID_SEEDS');
    const requests = await Promise.all(seeds.map(normalizeRequest));
    requireValue(new Set(requests.map(request => request.key)).size === requests.length, 'DUPLICATE_SEEDS');
    return requests;
  }
  throw new ImportError('UNSUPPORTED_EVENT');
}

async function deadline(milliseconds, callback, code) {
  const controller = new AbortController();
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => { controller.abort(); reject(new ImportError(code)); }, milliseconds);
  });
  try { return await Promise.race([callback(controller.signal), timeout]); }
  catch (error) { if (controller.signal.aborted) throw new ImportError(code); throw error; }
  finally { clearTimeout(timer); }
}

async function boundedText(response, maxBytes, signal) {
  const declared = Number(response.headers.get('content-length'));
  if (Number.isFinite(declared) && declared > maxBytes) { cancelBody(response); throw new ImportError('RESPONSE_TOO_LARGE'); }
  if (!response.body) return '';
  const reader = response.body.getReader(), chunks = [];
  let bytes = 0;
  const cancel = () => { void reader.cancel().catch(() => {}); };
  signal.addEventListener('abort', cancel, {once: true});
  try {
    for (;;) {
      signal.throwIfAborted();
      const {done, value} = await reader.read();
      signal.throwIfAborted();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > maxBytes) { cancel(); throw new ImportError('RESPONSE_TOO_LARGE'); }
      chunks.push(value);
    }
    return Buffer.concat(chunks, bytes).toString('utf8');
  } finally { signal.removeEventListener('abort', cancel); reader.releaseLock(); }
}

const shortText = (value, length) => String(value ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, length);
function publicSong(parsed) {
  const sequence = parsed.sequence.slice(0, IMPORT_LIMITS.sequence).map(normalizeChordSymbol).filter(Boolean);
  // Do not copy arbitrary parser/page fields into a public result. In
  // particular, source HTML, lyrics and structured page objects stay in memory.
  return {
    title: shortText(parsed.title, 160), artist: shortText(parsed.artist, 120),
    url: safeSourceURL(parsed.url, {supportedOnly: true}), sequence, uniqueChords: [...new Set(sequence)],
    bpm: Number.isFinite(parsed.bpm) && parsed.bpm >= 20 && parsed.bpm <= 300 ? parsed.bpm : null,
    key: shortText(parsed.key, 40), capo: Number.isInteger(parsed.capo) && parsed.capo >= 0 && parsed.capo <= 12 ? parsed.capo : 0,
    meter: shortText(parsed.meter, 80), rhythm: shortText(parsed.rhythm, 240), warnings: []
  };
}

function exactKeys(value, keys) {
  return value !== null && typeof value === 'object' && !Array.isArray(value) &&
    Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key));
}
function timestamp(value) {
  if (typeof value !== 'string' || value.length !== 24 || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value)) return NaN;
  const time = Date.parse(value);
  return Number.isFinite(time) && new Date(time).toISOString() === value ? time : NaN;
}
function validPublicSong(song) {
  if (!exactKeys(song, ['title', 'artist', 'url', 'sequence', 'uniqueChords', 'bpm', 'key', 'capo', 'meter', 'rhythm', 'warnings'])) return false;
  for (const [field, length] of [['title', 160], ['artist', 120], ['key', 40], ['meter', 80], ['rhythm', 240]]) {
    if (typeof song[field] !== 'string' || song[field].length > length || shortText(song[field], length) !== song[field]) return false;
  }
  if (typeof song.url !== 'string' || !song.url || song.url.length > 2048 || safeSourceURL(song.url, {supportedOnly: true}) !== song.url) return false;
  if (!Array.isArray(song.sequence) || !song.sequence.length || song.sequence.length > IMPORT_LIMITS.sequence ||
      !song.sequence.every(chord => typeof chord === 'string' && chord.length <= 64 && normalizeChordSymbol(chord) === chord)) return false;
  const unique = [...new Set(song.sequence)];
  if (!Array.isArray(song.uniqueChords) || song.uniqueChords.length !== unique.length || !unique.every((chord, i) => song.uniqueChords[i] === chord)) return false;
  return (song.bpm === null || Number.isFinite(song.bpm) && song.bpm >= 20 && song.bpm <= 300) &&
    Number.isInteger(song.capo) && song.capo >= 0 && song.capo <= 12 &&
    Array.isArray(song.warnings) && song.warnings.length === 0;
}
const failureStatus = Object.freeze({
  NO_CHORDS: 'no-chords', SOURCE_BLOCKED: 'blocked', SOURCE_REDIRECT_LIMIT: 'blocked',
  SOURCE_REDIRECT_BLOCKED: 'blocked', SOURCE_NOT_HTML: 'blocked', SOURCE_HTTP_ERROR: 'error',
  SOURCE_TIMEOUT: 'error', RESPONSE_TOO_LARGE: 'error', SOURCE_CHORDS_TOO_LARGE: 'error', SOURCE_READ_FAILED: 'error'
});

function newerStoredResult(data, request, incomingTime, observedTime) {
  // The Contents API carries line-wrapped base64. Invalid old metadata must
  // never pin a result forever or prevent an otherwise valid replacement.
  if (data?.type !== 'file' || data.encoding !== 'base64' || typeof data.content !== 'string' ||
      data.content.length > RUN_LIMITS.apiBytes || !Number.isInteger(data.size) || data.size <= 0 || data.size > RUN_LIMITS.resultBytes) return null;
  const encoded = data.content.replace(/[ \t\r\n]/g, '');
  if (encoded.length > 4 * Math.ceil(RUN_LIMITS.resultBytes / 3)) return null;
  const decoded = Buffer.from(encoded, 'base64');
  if (decoded.byteLength !== data.size || decoded.toString('base64') !== encoded) return null;
  const text = decoded.toString('utf8');
  if (!Buffer.from(text, 'utf8').equals(decoded)) return null;
  let stored;
  try { stored = JSON.parse(text); } catch { return null; }
  const payload = stored?.status === 'ready' ? 'song' : 'error';
  if (!exactKeys(stored, ['version', 'url', 'key', 'updatedAt', 'status', payload]) || stored.version !== 1 ||
      stored.url !== request.url || stored.key !== request.key) return null;
  const storedTime = timestamp(stored.updatedAt);
  if (!Number.isFinite(storedTime) || !Number.isFinite(observedTime) || storedTime <= incomingTime ||
      storedTime > observedTime + RUN_LIMITS.clockSkewMs) return null;
  if (payload === 'song' ? !validPublicSong(stored.song) : typeof stored.error !== 'string' ||
      !Object.hasOwn(failureStatus, stored.error) || failureStatus[stored.error] !== stored.status) return null;
  return stored;
}

export async function fetchSongResult(request, {fetchImpl = globalThis.fetch, now = () => new Date(), timeoutMs = RUN_LIMITS.sourceMs} = {}) {
  const normalized = await normalizeRequest(request.url);
  requireValue(normalized.key === request.key, 'KEY_MISMATCH');
  const base = {version: 1, url: normalized.url, key: normalized.key, updatedAt: now().toISOString()};
  try {
    const song = await deadline(timeoutMs, async signal => {
      let url = normalized.url;
      for (let redirects = 0; ; redirects++) {
        const response = await fetchImpl(url, {headers: sourceHeaders, redirect: 'manual', credentials: 'omit', signal});
        if ([301, 302, 303, 307, 308].includes(response.status)) {
          const location = response.headers.get('location');
          cancelBody(response);
          if (!location || redirects >= RUN_LIMITS.redirects) throw new ImportError('SOURCE_REDIRECT_LIMIT', 'blocked');
          let next = '';
          try { next = safeSourceURL(new URL(location, url).href, {supportedOnly: true}); } catch {}
          if (!next) throw new ImportError('SOURCE_REDIRECT_BLOCKED', 'blocked');
          url = next;
          continue;
        }
        if ([401, 403, 429, 451].includes(response.status)) { cancelBody(response); throw new ImportError('SOURCE_BLOCKED', 'blocked'); }
        if (!response.ok) { cancelBody(response); throw new ImportError('SOURCE_HTTP_ERROR'); }
        const type = response.headers.get('content-type')?.split(';')[0].trim().toLowerCase();
        if (!['text/html', 'application/xhtml+xml'].includes(type)) { cancelBody(response); throw new ImportError('SOURCE_NOT_HTML', 'blocked'); }
        const html = await boundedText(response, IMPORT_LIMITS.html, signal);
        return publicSong(parseSongHTML(html, {url}));
      }
    }, 'SOURCE_TIMEOUT');
    if (!song.sequence.length) return {...base, status: 'no-chords', error: 'NO_CHORDS'};
    const result = {...base, status: 'ready', song};
    if (Buffer.byteLength(JSON.stringify(result) + '\n') > RUN_LIMITS.resultBytes) throw new ImportError('SOURCE_CHORDS_TOO_LARGE');
    return result;
  } catch (error) {
    // Error strings are a small fixed vocabulary, never a remote response,
    // request credentials, full exception or source content.
    if (error instanceof ImportError) return {...base, status: error.resultStatus, error: error.code};
    return {...base, status: 'error', error: 'SOURCE_READ_FAILED'};
  }
}

export function githubClient(token, {fetchImpl = globalThis.fetch, timeoutMs = RUN_LIMITS.apiMs} = {}) {
  requireValue(typeof token === 'string' && token.length > 0, 'MISSING_GITHUB_TOKEN');
  return async function api(path, {method = 'GET', body} = {}) {
    // All paths are generated locally; this guard also prevents accidental
    // authenticated requests to a source host or a caller-selected repository.
    requireValue(/^\/(?:git\/(?:ref\/heads\/(?:main|song-import-results)|refs)|contents\/[a-f0-9]{64}\.json(?:\?ref=song-import-results)?)$/.test(path), 'INVALID_API_PATH');
    return deadline(timeoutMs, async signal => {
      const response = await fetchImpl(`https://api.github.com/repos/${IMPORT_GITHUB_REPO}${path}`, {
        method, redirect: 'error', signal,
        headers: {
          Accept: 'application/vnd.github+json', Authorization: `Bearer ${token}`,
          'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': 'Tihulu-Song-Importer/1.0',
          ...(body === undefined ? {} : {'Content-Type': 'application/json'})
        },
        ...(body === undefined ? {} : {body: JSON.stringify(body)})
      });
      const text = await boundedText(response, RUN_LIMITS.apiBytes, signal);
      let data = null;
      if (text) { try { data = JSON.parse(text); } catch { throw new ImportError('INVALID_GITHUB_RESPONSE'); } }
      return {status: response.status, data};
    }, 'GITHUB_TIMEOUT');
  };
}

export async function ensureResultBranch(api) {
  const existing = await api(`/git/ref/heads/${RESULT_BRANCH}`);
  if (existing.status === 200) { requireValue(shaPattern.test(existing.data?.object?.sha ?? ''), 'INVALID_BRANCH_SHA'); return; }
  requireValue(existing.status === 404, 'GITHUB_BRANCH_READ_FAILED');
  const main = await api('/git/ref/heads/main');
  requireValue(main.status === 200 && shaPattern.test(main.data?.object?.sha ?? ''), 'GITHUB_MAIN_READ_FAILED');
  const created = await api('/git/refs', {method: 'POST', body: {ref: `refs/heads/${RESULT_BRANCH}`, sha: main.data.object.sha}});
  if (created.status === 201) return;
  // Another request may have created the branch after our initial read.
  if ([409, 422].includes(created.status)) {
    const raced = await api(`/git/ref/heads/${RESULT_BRANCH}`);
    if (raced.status === 200 && shaPattern.test(raced.data?.object?.sha ?? '')) return;
  }
  throw new ImportError('GITHUB_BRANCH_CREATE_FAILED');
}

export async function writeResult(api, result, {sleep = wait, now = () => new Date()} = {}) {
  requireValue(result?.version === 1 && ['ready', 'blocked', 'no-chords', 'error'].includes(result.status), 'INVALID_RESULT');
  const normalized = await normalizeRequest(result.url);
  requireValue(keyPattern.test(result.key ?? '') && result.key === normalized.key && result.url === normalized.url, 'INVALID_RESULT_KEY');
  const incomingTime = timestamp(result.updatedAt);
  requireValue(Number.isFinite(incomingTime), 'INVALID_RESULT_TIMESTAMP');
  const serialized = JSON.stringify(result) + '\n';
  requireValue(Buffer.byteLength(serialized) <= RUN_LIMITS.resultBytes, 'RESULT_TOO_LARGE');
  const path = `/contents/${result.key}.json`;
  for (let attempt = 0; attempt < RUN_LIMITS.writeAttempts; attempt++) {
    const existing = await api(`${path}?ref=${RESULT_BRANCH}`);
    requireValue(existing.status === 200 || existing.status === 404, 'GITHUB_RESULT_READ_FAILED');
    const sha = existing.status === 200 ? existing.data?.sha : undefined;
    requireValue(sha === undefined && existing.status === 404 || shaPattern.test(sha ?? ''), 'INVALID_RESULT_SHA');
    const newer = existing.status === 200 ? newerStoredResult(existing.data, normalized, incomingTime, now().getTime()) : null;
    if (newer) return newer;
    const response = await api(path, {method: 'PUT', body: {
      message: `Update song import ${result.key.slice(0, 12)}`,
      content: Buffer.from(serialized).toString('base64'), branch: RESULT_BRANCH,
      ...(sha === undefined ? {} : {sha})
    }});
    if ([200, 201].includes(response.status)) return result;
    if (![409, 422, 500, 502, 503, 504].includes(response.status) || attempt + 1 === RUN_LIMITS.writeAttempts) throw new ImportError('GITHUB_RESULT_WRITE_FAILED');
    await sleep(250 * 2 ** attempt);
    // Every retry rechecks both the current SHA and the stored result's age.
  }
}

export async function runImports(context, {seeds = [], token, fetchImpl = globalThis.fetch, now, sleep} = {}) {
  const requests = await requestsForEvent(context, seeds);
  if (!requests.length) return [];
  const api = githubClient(token, {fetchImpl});
  await ensureResultBranch(api);
  const results = [];
  // Serial writes avoid needless branch-head conflicts between seed requests.
  for (const request of requests) {
    const result = await fetchSongResult(request, {fetchImpl, now});
    const published = await writeResult(api, result, {sleep, now});
    results.push({key: published.key, status: published.status});
  }
  return results;
}

async function main() {
  const filename = process.env.GITHUB_EVENT_PATH;
  requireValue(typeof filename === 'string' && filename.length > 0, 'MISSING_GITHUB_EVENT');
  const raw = await readFile(filename);
  requireValue(raw.byteLength <= RUN_LIMITS.eventBytes, 'EVENT_TOO_LARGE');
  let event;
  try { event = JSON.parse(raw.toString('utf8')); } catch { throw new ImportError('INVALID_EVENT_JSON'); }
  const context = {eventName: process.env.GITHUB_EVENT_NAME, event, repository: process.env.GITHUB_REPOSITORY, ref: process.env.GITHUB_REF};
  const seeds = context.eventName === 'push' ? JSON.parse(await readFile(new URL('./seed-urls.json', import.meta.url), 'utf8')) : [];
  const results = await runImports(context, {seeds, token: process.env.GH_TOKEN});
  for (const result of results) console.log(`${result.key.slice(0, 12)}: ${result.status}`);
  if (!results.length) console.log('No authorized song import request.');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(error => {
    console.error(error instanceof ImportError ? error.code : 'IMPORT_RUN_FAILED');
    process.exitCode = 1;
  });
}
