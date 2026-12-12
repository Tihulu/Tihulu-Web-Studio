# GitHub song import service

This workflow reads a supported public chord page and publishes a small parsed
result on the `song-import-results` branch. It does not change `main`, the public
studio catalogue, instrument source code or GitHub issues. Source HTML and lyrics
are neither committed nor included in result JSON.

The studios use `shared/song-import-core.mjs` for the same URL normalization,
SHA-256 request key and chord parser. This module is copied from the canonical
Instrument project; update that source first rather than maintaining a second
parser here.

## Request and review

The studio opens a GitHub issue form. The user must submit the issue themselves;
there is no GitHub token in the browser. The title must be
`[Song import] <first 12 characters of the key>`. The body contains one line of each
kind, with optional introductory text:

```text
URL: https://akorlar.com/mor-ve-otesi-bir-derdim-var
Key: <64 lowercase hexadecimal SHA-256 characters>
```

The key hashes the URL after `safeSourceURL(url, {supportedOnly: true})` has removed
its fragment and tracking or credential-like query parameters. The runner checks
the full key and title prefix again. Duplicate fields, unsupported URLs, oversized
bodies and mismatched keys are rejected before any source fetch or result write.

Open requests from `OWNER`, `MEMBER` or `COLLABORATOR` authors can run on issue
creation, reopening or editing. Other authors require a maintainer to apply
`song-import-approved`. That label event approves the body snapshot at that time;
later edits do not reuse the approval. Remove and reapply the label to approve an
edited request or retry it. Applying unrelated labels does not authorize an
outside request. Closed issues are not processed. The workflow never posts an
issue comment or changes a label.

Maintainers can also run the workflow manually on `main` with one `url` input.
Changes to importer paths on `main` refresh the two entries in `seed-urls.json`.
Pull requests run the mocked-network tests with read-only permissions and cannot
publish results. Import jobs use the exact tested checkout of `main`, not code
from an issue, fork or request-selected branch.

## Result format

For normalized URL `url`, the filename is its complete SHA-256 key plus `.json`:

```text
https://raw.githubusercontent.com/Tihulu/Tihulu-Web-Studio/song-import-results/<key>.json
```

```json
{
  "version": 1,
  "status": "ready",
  "url": "https://akorlar.com/example",
  "key": "<64 lowercase hexadecimal SHA-256 characters>",
  "updatedAt": "2026-12-09T12:00:00.000Z",
  "song": {
    "title": "Example",
    "artist": "Example artist",
    "url": "https://akorlar.com/example",
    "sequence": ["Am", "G", "F", "E"],
    "uniqueChords": ["Am", "G", "F", "E"],
    "bpm": null,
    "key": "Am",
    "capo": 0,
    "meter": "",
    "rhythm": "",
    "warnings": []
  }
}
```

The result status is `ready`, `blocked`, `no-chords` or `error`. Non-ready results
contain a fixed error code rather than page content or a full exception. Metadata
comes from the source; a missing BPM remains `null`. The studio lets the user
review the parsed song, choose tuning and save a playable bank explicitly.

If the source blocks automated access or no usable chords are found, the user
can paste chord text or ChordPro directly in the studio. A failed URL fetch does
not bypass a login, paywall or anti-bot challenge.

## Bounds and write permissions

Only the exact HTTPS hosts in the shared parser allowlist are fetched. Every
redirect is checked again; at most three redirects are followed. Source fetches
have a 15-second total deadline and a 1.5 MB decoded-body limit. Source requests
receive no GitHub authorization header or cookies. Only HTML/XHTML responses are
parsed. Result JSON is limited to 250 KB, chord sequences to 2,048 symbols and
issue bodies to 8 KB. Workflow jobs have explicit timeouts.

The import job alone receives `contents: write`. It calls the Contents API for
the hash-named JSON file on `song-import-results`, supplying the existing blob
SHA when updating. Conflicts retry at most four times and read the SHA again on
each attempt. On every read, including conflict retries, a newer valid result
for the same normalized URL and key is preserved. Its base64 payload, size,
exact version-1 schema and canonical UTC timestamp must validate first;
malformed records and timestamps over one minute ahead of the runner clock
cannot block a valid replacement. This prevents a slower old request from
overwriting a newer successful result with an old error. Logs report the
status of the preserved result when a stale write is skipped.
A missing result branch is created from the current `main` SHA;
other files on that branch are left alone. Authenticated API requests have a
fixed repository, finite response size/deadline and do not follow redirects.
Per-issue concurrency reduces duplicate writes; different requests still use
bounded conflict retries.

## Local verification

Node 22 or newer is sufficient; no package installation or network is required:

```sh
node --test tools/song-import/test-run.mjs
```

Tests exercise normalization, request/approval validation, HTML parsing and
metadata, redirect and body limits, token separation, branch creation and
expected-SHA conflict recovery, including newer-result preservation and
replacement of malformed cached metadata. Tests never submit issues or write
to GitHub.

The live command `node tools/song-import/run.mjs` is intended for the workflow
environment. It reads `GITHUB_EVENT_PATH`, `GITHUB_EVENT_NAME`,
`GITHUB_REPOSITORY`, `GITHUB_REF` and `GH_TOKEN`; do not run it locally with a real
token merely to test parsing.
