#!/bin/bash
# SPDX-License-Identifier: AGPL-3.0-or-later
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
bridge="$here/build/bridge"
headers="$(node -p 'require("node:path").resolve(process.execPath,"../../include/node")')"
test -s "$headers/node_api.h"
xcrun clang -O2 -fobjc-arc -fblocks -mmacosx-version-min=13.0 -Wall -Wextra \
  -Wno-unused-parameter -Wno-deprecated-declarations -DNAPI_VERSION=8 \
  -I"$headers" -I"$bridge" -framework AppKit -bundle -undefined dynamic_lookup \
  "$here/WindowSurface.m" "$bridge/TouchBar.m" -o "$here/build/WindowSurface.node"
codesign --force --sign - "$here/build/WindowSurface.node"
codesign --verify --strict "$here/build/WindowSurface.node"
