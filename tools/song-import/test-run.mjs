// SPDX-License-Identifier: AGPL-3.0-or-later
import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {
  APPROVAL_LABEL, RESULT_BRANCH, RUN_LIMITS, authorizedIssue, ensureResultBranch,
  fetchSongResult, githubClient, issueRequest, normalizeRequest, requestsForEvent,
  runImports, writeResult
} from './run.mjs';
import {IMPORT_GITHUB_REPO, IMPORT_LIMITS} from '../../shared/song-import-core.mjs';

const source = 'https://akorlar.com/mor-ve-otesi-bir-derdim-var';
const source2 = 'https://ns2.akorlar.com/anonim-turkuler-ah-bir-ates-ver';
const request = await normalizeRequest(source);
const mainSha = 'a'.repeat(40), oldSha = 'b'.repeat(40), newSha = 'c'.repeat(40);
const now = () => new Date('2026-12-09T12:00:00.000Z');
const html = body => new Response(body, {headers: {'Content-Type': 'text/html; charset=utf-8'}});
const json = (body, status = 200) => new Response(JSON.stringify(body), {status, headers: {'Content-Type': 'application/json'}});
const repository = {full_name: IMPORT_GITHUB_REPO};
const tick = () => Promise.resolve();
function issue(overrides = {}, event = {}) {
  return {
    repository, action: 'opened',
    issue: {
      state: 'open', number: 42, author_association: 'OWNER',
      title: `[Song import] ${request.key.slice(0, 12)}`,
      body: `Tihulu song import request\n\nURL: ${source}\nKey: ${request.key}\n`,
      labels: [], ...overrides
    }, ...event
  };
}
const context = (eventName, event, extra = {}) => ({eventName, event, repository: IMPORT_GITHUB_REPO, ref: 'refs/heads/main', ...extra});
const ready = {...request, version: 1, status: 'ready', updatedAt: now().toISOString(), song: {
  title: 'Test', artist: '', url: source, sequence: ['Am', 'G'], uniqueChords: ['Am', 'G'],
  bpm: null, key: '', capo: 0, meter: '', rhythm: '', warnings: []
}};
function contentsRecord(value, sha = newSha) {
  const text = JSON.stringify(value) + '\n';
  return {type: 'file', encoding: 'base64', size: Buffer.byteLength(text), sha,
    content: Buffer.from(text).toString('base64').match(/.{1,60}/g).join('\n') + '\n'};
}

test('normalization and SHA-256 match the browser contract, including supported mirror hosts', async () => {
  const normalized = await normalizeRequest(source + '?utm_source=mail&x=1&token=secret#lyrics');
  assert.equal(normalized.url, source + '?x=1');
  assert.equal(normalized.key, createHash('sha256').update(normalized.url).digest('hex'));
  assert.deepEqual(await normalizeRequest(source2 + '#top'), await normalizeRequest(source2));
  assert.equal((await normalizeRequest('https://ns1.akorlar.com/example')).url, 'https://ns1.akorlar.com/example');
  assert.equal((await normalizeRequest('https://tabs.ultimate-guitar.com/tab/example')).url, 'https://tabs.ultimate-guitar.com/tab/example');
});

test('unsupported protocols, hosts, credentials, ports and raw control characters are rejected', async () => {
  for (const url of [
    'http://akorlar.com/test', 'file:///etc/passwd', 'javascript:alert(1)',
    'https://127.0.0.1/test', 'https://[::1]/test', 'https://example.com/test',
    'https://akorlar.com.evil.example/test', 'https://akorlar.com@evil.example/test',
    'https://user:pass@akorlar.com/test', 'https://akorlar.com:444/test',
    'https://akorlar.com/has space', 'https://akorlar.com/\npath',
    'https://akorlar.com/' + 'a'.repeat(2048), null, {}
  ]) await assert.rejects(normalizeRequest(url), /INVALID_SOURCE/);
});

test('the actual studio issue shape validates its URL, full key and title prefix', async () => {
  assert.deepEqual(await issueRequest(issue()), request);
  for (const association of ['OWNER', 'MEMBER', 'COLLABORATOR']) {
    for (const action of ['opened', 'reopened', 'edited']) {
      assert.equal(authorizedIssue(issue({author_association: association}, {action})), true);
    }
  }
  const mismatch = issue({body: `URL: ${source2}\nKey: ${request.key}`});
  await assert.rejects(issueRequest(mismatch), /KEY_MISMATCH/);
  await assert.rejects(issueRequest(issue({title: '[Song import] ' + '0'.repeat(12)})), /KEY_MISMATCH/);
  for (const body of [
    `URL: ${source}\nURL: ${source2}\nKey: ${request.key}`,
    `URL: ${source}\nKey: ${request.key}\nkey: ${request.key}`,
    `URL: ${source}`, `Key: ${request.key}`, `URL: ${source}\nKey: ../../main`,
    `URL: ${source}\nKey: ${request.key}\n` + 'ş'.repeat(5000)
  ]) await assert.rejects(issueRequest(issue({body})), /INVALID_ISSUE/);
});

test('outside users need an explicit label event; editing cannot reuse old approval', async () => {
  const outside = {author_association: 'NONE', labels: [{name: APPROVAL_LABEL}]};
  for (const action of ['opened', 'reopened', 'edited', 'closed', 'assigned']) {
    assert.equal(authorizedIssue(issue(outside, {action, label: {name: APPROVAL_LABEL}})), false);
  }
  assert.equal(authorizedIssue(issue(outside, {action: 'labeled', label: {name: APPROVAL_LABEL}})), true);
  assert.equal(authorizedIssue(issue(outside, {action: 'labeled', label: {name: 'bug'}})), false);
  assert.equal(authorizedIssue(issue({...outside, labels: []}, {action: 'labeled', label: {name: APPROVAL_LABEL}})), false);
  assert.equal(authorizedIssue(issue({state: 'closed'})), false);
  assert.equal(authorizedIssue(issue({pull_request: {}})), false);
  assert.equal(authorizedIssue(issue({title: '[Song import] $(echo unsafe)'})), false);
});

test('event routing allows only repository main dispatch/seeds and authorized issues; PRs are read-only', async () => {
  assert.deepEqual(await requestsForEvent(context('issues', issue())), [request]);
  assert.deepEqual(await requestsForEvent(context('issues', issue({author_association: 'NONE'}))), []);
  assert.deepEqual(await requestsForEvent(context('pull_request', {repository})), []);
  assert.deepEqual(await requestsForEvent(context('workflow_dispatch', {repository, inputs: {url: source}})), [request]);
  await assert.rejects(requestsForEvent(context('workflow_dispatch', {repository, inputs: {url: source}}, {ref: 'refs/heads/untrusted'})), /MAIN_REQUIRED/);
  await assert.rejects(requestsForEvent(context('issues', issue(), {repository: 'attacker/fork'})), /WRONG_REPOSITORY/);
  const push = context('push', {repository, ref: 'refs/heads/main'});
  const seeds = JSON.parse(await readFile(new URL('./seed-urls.json', import.meta.url), 'utf8'));
  assert.deepEqual((await requestsForEvent(push, seeds)).map(entry => entry.url), [source2, source]);
  await assert.rejects(requestsForEvent(push, [source, source]), /DUPLICATE_SEEDS/);
  await assert.rejects(requestsForEvent(push, [source, source2, source]), /INVALID_SEEDS/);
  await assert.rejects(requestsForEvent(context('push', {repository, ref: 'refs/heads/main', deleted: true}), seeds), /MAIN_REQUIRED/);
  await assert.rejects(requestsForEvent(context('issue_comment', {repository})), /UNSUPPORTED_EVENT/);
  let fetched = false;
  const result = await runImports(context('issues', issue({author_association: 'NONE'})), {fetchImpl: async () => { fetched = true; throw Error('Must not fetch'); }});
  assert.deepEqual(result, []);
  assert.equal(fetched, false);
});

test('real HTML parsing retains chord quality, tempo, capo and chart metadata without lyrics or page objects', async () => {
  const structured = {
    store: {page: {data: {
      tab: {song_name: 'Actual song', artist_name: 'Actual artist'},
      tab_view: {wiki_tab: {content: '[ch]C69[/ch] private lyric [ch]Dbmin7[/ch]\n[ch]F/G[/ch]'}, meta: {tempo: 111, tonality_name: 'C', capo: 2, time_signature: '7/8', rhythm: 'D DU'}},
      recommendations: [{song_name: 'Wrong song', artist_name: 'Wrong artist', tempo: 222}]
    }}}
  };
  const page = `<html><h1>Wrong heading</h1><div data-content='${JSON.stringify(structured)}'></div><script>window.secret="not persisted"</script></html>`;
  const result = await fetchSongResult(request, {fetchImpl: async () => html(page), now});
  assert.equal(result.status, 'ready');
  assert.equal(result.updatedAt, now().toISOString());
  assert.equal(result.song.title, 'Actual song');
  assert.equal(result.song.artist, 'Actual artist');
  assert.deepEqual(result.song.sequence, ['C6add9', 'Dbm7', 'F/G']);
  assert.equal(result.song.bpm, 111);
  assert.equal(result.song.key, 'C');
  assert.equal(result.song.capo, 2);
  assert.equal(result.song.meter, '7/8');
  assert.equal(result.song.rhythm, 'D DU');
  assert.doesNotMatch(JSON.stringify(result), /private lyric|window.secret|Wrong song|wiki_tab|<html>/);
});

test('missing tempo stays unknown and no-chord, blocked and source errors produce bounded fixed messages', async () => {
  const unknown = await fetchSongResult(request, {fetchImpl: async () => html('<h1>Test</h1><pre>Am G F E</pre>'), now});
  assert.equal(unknown.song.bpm, null);
  const empty = await fetchSongResult(request, {fetchImpl: async () => html('<h1>No chart</h1><p>Private lyric here.</p>'), now});
  assert.equal(empty.status, 'no-chords');
  assert.equal(empty.error, 'NO_CHORDS');
  assert.equal('song' in empty, false);
  for (const status of [401, 403, 429, 451]) {
    const result = await fetchSongResult(request, {fetchImpl: async () => new Response('private response', {status}), now});
    assert.equal(result.status, 'blocked');
    assert.equal(result.error, 'SOURCE_BLOCKED');
  }
  const missing = await fetchSongResult(request, {fetchImpl: async () => new Response('secret 404', {status: 404}), now});
  assert.equal(missing.error, 'SOURCE_HTTP_ERROR');
  const binary = await fetchSongResult(request, {fetchImpl: async () => new Response('Am G', {headers: {'Content-Type': 'application/octet-stream'}}), now});
  assert.equal(binary.error, 'SOURCE_NOT_HTML');
  const failed = await fetchSongResult(request, {fetchImpl: async () => { throw Error('Secret token in network exception'); }, now});
  assert.equal(failed.error, 'SOURCE_READ_FAILED');
  assert.doesNotMatch(JSON.stringify([empty, missing, failed]), /Private lyric|secret|Secret token/);
});

test('allowlisted redirects preserve the request identity and send no token or cookies to source hosts', async () => {
  const calls = [];
  const result = await fetchSongResult(request, {fetchImpl: async (url, options) => {
    calls.push({url, options});
    return calls.length === 1 ? new Response(null, {status: 302, headers: {Location: source2}}) : html('<pre>Am G</pre>');
  }, now});
  assert.equal(result.status, 'ready');
  assert.equal(result.url, source);
  assert.equal(result.key, request.key);
  assert.equal(result.song.url, source2);
  assert.deepEqual(calls.map(call => call.url), [source, source2]);
  for (const {options} of calls) {
    assert.equal(options.redirect, 'manual');
    assert.equal(options.credentials, 'omit');
    assert.equal(new Headers(options.headers).has('authorization'), false);
    assert.equal(new Headers(options.headers).has('cookie'), false);
  }
});

test('redirects to private, credentialed, unsupported or HTTP addresses stop before the next fetch', async () => {
  for (const location of ['http://akorlar.com/test', 'https://127.0.0.1/', 'https://evil.example/', 'https://user:pass@akorlar.com/test']) {
    let count = 0;
    const result = await fetchSongResult(request, {fetchImpl: async () => { count++; return new Response(null, {status: 302, headers: {Location: location}}); }, now});
    assert.equal(count, 1);
    assert.equal(result.error, 'SOURCE_REDIRECT_BLOCKED');
  }
  let count = 0;
  const cycle = await fetchSongResult(request, {fetchImpl: async () => { count++; return new Response(null, {status: 301, headers: {Location: '/redirect-loop'}}); }, now});
  assert.equal(count, RUN_LIMITS.redirects + 1);
  assert.equal(cycle.error, 'SOURCE_REDIRECT_LIMIT');
});

test('decoded response bodies are bounded with or without Content-Length and source fetches time out', async () => {
  const declared = await fetchSongResult(request, {fetchImpl: async () => new Response('<pre>Am G</pre>', {headers: {'Content-Type': 'text/html', 'Content-Length': String(IMPORT_LIMITS.html + 1)}}), now});
  assert.equal(declared.error, 'RESPONSE_TOO_LARGE');
  const streamed = await fetchSongResult(request, {fetchImpl: async () => html('ş'.repeat(Math.floor(IMPORT_LIMITS.html / 2) + 1)), now});
  assert.equal(streamed.error, 'RESPONSE_TOO_LARGE');
  let aborted = false;
  const stalled = await fetchSongResult(request, {fetchImpl: async (_url, {signal}) => new Promise((_, reject) => {
    signal.addEventListener('abort', () => { aborted = true; reject(Error('aborted private request')); }, {once: true});
  }), now, timeoutMs: 15});
  assert.equal(stalled.error, 'SOURCE_TIMEOUT');
  assert.equal(aborted, true);
  let bodyCancelled = false;
  const slowBody = await fetchSongResult(request, {fetchImpl: async () => new Response(new ReadableStream({
    pull() { return new Promise(() => {}); },
    cancel() { bodyCancelled = true; }
  }), {headers: {'Content-Type': 'text/html'}}), now, timeoutMs: 15});
  assert.equal(slowBody.error, 'SOURCE_TIMEOUT');
  assert.equal(bodyCancelled, true);
});

test('authenticated API requests are fixed to this repository, do not redirect, and have bounded responses', async () => {
  let calls = 0;
  const api = githubClient('test-token', {fetchImpl: async (url, options) => {
    calls++;
    assert.equal(url, `https://api.github.com/repos/${IMPORT_GITHUB_REPO}/git/ref/heads/main`);
    assert.equal(options.redirect, 'error');
    assert.equal(options.headers.Authorization, 'Bearer test-token');
    return json({object: {sha: mainSha}});
  }});
  assert.equal((await api('/git/ref/heads/main')).status, 200);
  for (const path of ['https://evil.example/', '/issues/1/comments', '/contents/README.md', '/contents/../main', '/git/ref/heads/main?token=leak']) {
    await assert.rejects(api(path), /INVALID_API_PATH/);
  }
  assert.equal(calls, 1);
  const oversized = githubClient('test-token', {fetchImpl: async () => new Response('x'.repeat(RUN_LIMITS.apiBytes + 1))});
  await assert.rejects(oversized('/git/ref/heads/main'), /RESPONSE_TOO_LARGE/);
  const stalled = githubClient('test-token', {fetchImpl: async () => new Promise(() => {}), timeoutMs: 15});
  await assert.rejects(stalled('/git/ref/heads/main'), /GITHUB_TIMEOUT/);
});

test('a missing results branch is created from main, with safe recovery from a simultaneous creation', async () => {
  for (const createStatus of [201, 422]) {
    const calls = [];
    let reads = 0;
    await ensureResultBranch(async (path, options = {}) => {
      calls.push({path, options});
      if (path === `/git/ref/heads/${RESULT_BRANCH}`) return ++reads === 1 ? {status: 404} : {status: 200, data: {object: {sha: mainSha}}};
      if (path === '/git/ref/heads/main') return {status: 200, data: {object: {sha: mainSha}}};
      assert.equal(path, '/git/refs');
      assert.equal(options.method, 'POST');
      assert.deepEqual(options.body, {ref: 'refs/heads/song-import-results', sha: mainSha});
      return {status: createStatus};
    });
    assert.equal(calls.filter(call => call.options.method === 'POST').length, 1);
    assert.equal(reads, createStatus === 422 ? 2 : 1);
  }
  let calls = 0;
  await ensureResultBranch(async () => { calls++; return {status: 200, data: {object: {sha: mainSha}}}; });
  assert.equal(calls, 1);
  await assert.rejects(ensureResultBranch(async () => ({status: 403})), /GITHUB_BRANCH_READ_FAILED/);
  await assert.rejects(ensureResultBranch(async () => ({status: 200, data: {object: {sha: '../../main'}}})), /INVALID_BRANCH_SHA/);
});

test('new and existing results use only the hash path and dedicated branch with the expected blob SHA', async () => {
  for (const exists of [false, true]) {
    let puts = 0;
    await writeResult(async (path, options = {}) => {
      if (!options.method) {
        assert.equal(path, `/contents/${request.key}.json?ref=${RESULT_BRANCH}`);
        return exists ? {status: 200, data: {sha: oldSha}} : {status: 404};
      }
      puts++;
      assert.equal(path, `/contents/${request.key}.json`);
      assert.equal(options.method, 'PUT');
      assert.equal(options.body.branch, RESULT_BRANCH);
      assert.equal(options.body.sha, exists ? oldSha : undefined);
      assert.equal(options.body.message, `Update song import ${request.key.slice(0, 12)}`);
      assert.deepEqual(JSON.parse(Buffer.from(options.body.content, 'base64').toString('utf8')), ready);
      return {status: exists ? 200 : 201};
    }, ready);
    assert.equal(puts, 1);
  }
});

test('conflicts refresh the expected SHA, retries are finite, and permission failures are not retried', async () => {
  let reads = 0, puts = 0;
  const delays = [];
  await writeResult(async (_path, options = {}) => {
    if (!options.method) return {status: 200, data: {sha: ++reads === 1 ? oldSha : newSha}};
    puts++;
    assert.equal(options.body.sha, puts === 1 ? oldSha : newSha);
    return {status: puts === 1 ? 409 : 200};
  }, ready, {sleep: async delay => { delays.push(delay); }});
  assert.equal(reads, 2);
  assert.deepEqual(delays, [250]);
  for (const failure of [422, 403]) {
    puts = 0;
    await assert.rejects(writeResult(async (_path, options = {}) => {
      if (!options.method) return {status: 404};
      puts++;
      return {status: failure};
    }, ready, {sleep: tick}), /GITHUB_RESULT_WRITE_FAILED/);
    assert.equal(puts, failure === 422 ? RUN_LIMITS.writeAttempts : 1);
  }
  let called = false;
  await assert.rejects(writeResult(async () => { called = true; }, {...ready, key: 'd'.repeat(64)}), /INVALID_RESULT_KEY/);
  assert.equal(called, false);
});

test('an older import cannot replace a newer valid ready or failed result for the same URL', async () => {
  const observed = () => new Date('2026-12-09T12:00:20.000Z');
  const newerReady = {...ready, updatedAt: '2026-12-09T12:00:10.000Z'};
  const newerBlocked = {...request, version: 1, status: 'blocked', error: 'SOURCE_BLOCKED', updatedAt: newerReady.updatedAt};
  const olderBlocked = {...newerBlocked, updatedAt: ready.updatedAt};
  for (const [incoming, stored] of [[olderBlocked, newerReady], [ready, newerReady], [ready, newerBlocked]]) {
    let reads = 0;
    const published = await writeResult(async (_path, options = {}) => {
      assert.equal(options.method, undefined, 'newer data must survive without any PUT');
      reads++;
      return {status: 200, data: contentsRecord(stored)};
    }, incoming, {now: observed});
    assert.equal(reads, 1);
    assert.deepEqual(published, stored);
  }
});

test('a conflict retry preserves the newer result that won the intervening write', async () => {
  const old = {...ready, updatedAt: '2026-12-09T11:59:50.000Z'};
  const newer = {...ready, updatedAt: '2026-12-09T12:00:10.000Z'};
  let reads = 0, puts = 0;
  const published = await writeResult(async (_path, options = {}) => {
    if (!options.method) return {status: 200, data: contentsRecord(++reads === 1 ? old : newer, reads === 1 ? oldSha : newSha)};
    puts++;
    assert.equal(options.body.sha, oldSha);
    return {status: 409};
  }, ready, {sleep: tick, now: () => new Date('2026-12-09T12:00:20.000Z')});
  assert.equal(reads, 2);
  assert.equal(puts, 1);
  assert.deepEqual(published, newer);
});

test('malformed, mismatched, oversized and future-dated stored metadata cannot prevent a valid replacement', async () => {
  const newer = {...ready, updatedAt: '2026-12-09T12:00:10.000Z'};
  const blocked = {...request, version: 1, status: 'blocked', error: 'SOURCE_BLOCKED', updatedAt: newer.updatedAt};
  const validContents = contentsRecord(newer);
  const badRecords = [
    {...newer, version: 2}, {...newer, key: 'd'.repeat(64)}, {...newer, url: source + '#fragment'},
    {...newer, updatedAt: '2026-12-09T12:00:10Z'}, {...newer, updatedAt: '2026-02-30T12:00:10.000Z'},
    {...newer, updatedAt: '2099-12-09T12:00:10.000Z'}, {...newer, updatedAt: null},
    {...newer, status: 'unknown'}, {...newer, song: {}}, {...newer, extra: 'unexpected schema'},
    {...newer, song: {...newer.song, sequence: []}},
    {...newer, song: {...newer.song, sequence: ['Am', 'private lyric']}},
    {...newer, song: {...newer.song, uniqueChords: ['G', 'Am']}},
    {...newer, song: {...newer.song, bpm: 999}},
    {...newer, song: {...newer.song, url: 'https://evil.example/'}},
    {...blocked, error: 'UNKNOWN_ERROR'}, {...blocked, status: 'no-chords'},
    {...blocked, error: {toString: null, valueOf: null}}
  ].map(value => contentsRecord(value));
  badRecords.push(
    {...validContents, type: 'directory'}, {...validContents, encoding: 'utf8'},
    {...validContents, content: '!invalid-base64!'}, {...validContents, content: 'x'.repeat(RUN_LIMITS.apiBytes + 1)},
    {...validContents, size: validContents.size + 1}, {...validContents, size: RUN_LIMITS.resultBytes + 1},
    {...validContents, content: Buffer.from('{broken json').toString('base64'), size: 12}
  );
  for (const data of badRecords) {
    let puts = 0;
    const published = await writeResult(async (_path, options = {}) => {
      if (!options.method) return {status: 200, data};
      puts++;
      assert.equal(options.body.sha, newSha);
      return {status: 200};
    }, ready, {now: () => new Date('2026-12-09T12:00:20.000Z')});
    assert.equal(puts, 1);
    assert.deepEqual(published, ready);
  }
  let called = false;
  await assert.rejects(writeResult(async () => { called = true; }, {...ready, updatedAt: 'not a timestamp'}), /INVALID_RESULT_TIMESTAMP/);
  assert.equal(called, false);
});

test('the complete seed run publishes two parsed records, never writes main/issues and never sends its token to a source', async () => {
  const sourceCalls = [], mutations = [], published = new Map();
  let branchExists = false;
  const fetchImpl = async (url, options) => {
    if (!url.startsWith('https://api.github.com/')) {
      sourceCalls.push(url);
      assert.equal(new Headers(options.headers).has('authorization'), false);
      return html('<h1>Example</h1><pre>BPM: 83\nCapo: 2\nAm G F E\nprivate lyrics here</pre>');
    }
    assert.equal(options.headers.Authorization, 'Bearer test-token');
    const path = new URL(url).pathname.replace(`/repos/${IMPORT_GITHUB_REPO}`, '');
    const body = options.body && JSON.parse(options.body);
    if (options.method !== 'GET') mutations.push({path, body});
    if (path === `/git/ref/heads/${RESULT_BRANCH}`) return branchExists ? json({object: {sha: mainSha}}) : json({}, 404);
    if (path === '/git/ref/heads/main') return json({object: {sha: mainSha}});
    if (path === '/git/refs') { branchExists = true; return json({ref: body.ref}, 201); }
    if (options.method === 'GET') return json({}, 404);
    assert.match(path, /^\/contents\/[a-f0-9]{64}\.json$/);
    assert.equal(body.branch, RESULT_BRANCH);
    published.set(path, JSON.parse(Buffer.from(body.content, 'base64').toString('utf8')));
    return json({}, 201);
  };
  const results = await runImports(context('push', {repository, ref: 'refs/heads/main'}), {seeds: [source2, source], token: 'test-token', fetchImpl, now, sleep: tick});
  assert.deepEqual(results.map(result => result.status), ['ready', 'ready']);
  assert.deepEqual(sourceCalls, [source2, source]);
  assert.equal(mutations.length, 3);
  assert.equal(published.size, 2);
  for (const value of published.values()) {
    assert.equal(value.song.bpm, 83);
    assert.equal(value.song.capo, 2);
    assert.doesNotMatch(JSON.stringify(value), /private lyrics|test-token|<pre>/);
  }
});
