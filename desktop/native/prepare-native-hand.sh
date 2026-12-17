#!/bin/bash
# SPDX-License-Identifier: AGPL-3.0-or-later
set -euo pipefail
manifest=$1
output=$2
server=${3:-}
here=$(cd "$(dirname "$0")" && pwd)
revision=$(node -e '
  const {airDrumsSourceRevision,upstreamSourceRevision,sourceRevision} = JSON.parse(require("node:fs").readFileSync(process.argv[1]));
  const revision = airDrumsSourceRevision ?? upstreamSourceRevision ?? sourceRevision;
  if (typeof revision !== "string" || !/^[0-9a-f]{40}$/.test(revision)) throw Error("Invalid native Air Drums source revision");
  process.stdout.write(revision);
' "$manifest")

# The native HTTP server serves unversioned gesture modules and native navigation
# links. A newer Hand panel graph can come from a docs-only publication commit;
# recover the paired templates and Air Drums assets from their native provenance.
repository=${TIHULU_MAC_EDITOR_SOURCE:-${TIHULU_STUDIOS_CHECKOUT:-}}
if [[ -z "$repository" ]] || ! git -C "$repository" cat-file -e "$revision^{commit}" 2>/dev/null; then
  scratch=$(mktemp -d)
  trap 'rm -rf "$scratch"' EXIT
  repository="$scratch"
  git -C "$repository" init --quiet --bare
  git -C "$repository" fetch --quiet --depth=1 --no-tags https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument.git "$revision"
fi
# The native device editor has its own older, deliberately pinned Swift host.
# Update only its paired browser templates before compilation; the controller,
# Pocket MIDI and native window adapters stay in the surrounding host.
if [[ -n "$server" ]]; then
  git -C "$repository" show "$revision:studio/Sources/NoSpeakerMac/RemoteLoopbackPageServer.swift" | \
    python3 "$here/prepare-air-drums.py" "$server"
  # Preserve older template-only builds which have no studio bank.
  if [[ -d "$(dirname "$manifest")/../shared/samples-pro" ]]; then
    python3 "$here/prepare-bank.py" "$(dirname "$manifest")/.." "$server"
  fi
fi
mkdir -p "$output"
git -C "$repository" archive "$revision:studio/Resources/gesture-player" | tar -xf - -C "$output"
# The loopback server requires the offline model and WASM before it serves the
# entry page. They are distributed alongside the same manifest in the desktop app.
mkdir -p "$output/vendor"
cp -R "$(dirname "$manifest")/vendor/." "$output/vendor/"
# Hand and Gamepad resolve the common song library from their shared parent.
mkdir -p "$(dirname "$output")/shared"
cp -R "$(dirname "$manifest")/../shared/." "$(dirname "$output")/shared/"
if [[ -d "$(dirname "$manifest")/../scale-piano/samples" ]]; then
  mkdir -p "$(dirname "$output")/scale-piano/samples"
  cp -R "$(dirname "$manifest")/../scale-piano/samples/." "$(dirname "$output")/scale-piano/samples/"
fi
