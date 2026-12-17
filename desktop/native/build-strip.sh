#!/bin/bash
# SPDX-License-Identifier: AGPL-3.0-or-later
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
headers="$(node -p 'require("node:path").resolve(process.execPath,"../../include/node")')"
test -s "$headers/node_api.h"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
compiler=(xcrun clang -O2 -fobjc-arc -fblocks -mmacosx-version-min=13.0 -Wall -Wextra
  -Wno-unused-parameter -Wno-deprecated-declarations -framework AppKit)
"${compiler[@]}" "$here/PerformanceStrip.m" "$here/test-strip.m" -o "$tmp/test-strip"
"$tmp/test-strip"
"${compiler[@]}" -DNAPI_VERSION=8 -I"$headers" -bundle -undefined dynamic_lookup \
  "$here/WindowSurface.m" "$here/PerformanceStrip.m" -o "$here/build/WindowSurface.node"
codesign --force --sign - "$here/build/WindowSurface.node"
codesign --verify --strict "$here/build/WindowSurface.node"
