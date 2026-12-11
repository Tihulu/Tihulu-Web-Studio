#!/bin/bash
# SPDX-License-Identifier: AGPL-3.0-or-later
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
root=$(cd "$here/../.." && pwd)
[[ $(uname -s) = Darwin ]] || { echo "Build the hardware module on macOS." >&2; exit 1; }
bridge="$here/build/bridge"
mkdir -p "$bridge"
# Copy only source and licenses. Upstream remains untouched by desktop-specific adapters.
rsync -a --exclude build/ "$root/tools/mac-studio-bridge/" "$bridge/"
app="$here/build/Tihulu Mac Studio.app"
mkdir -p "$app/Contents/MacOS" "$app/Contents/Resources" "$bridge/build"
temp=$(mktemp -d)
trap 'rm -rf "$temp"' EXIT
cp "$bridge/Info.plist" "$app/Contents/Info.plist"
/usr/libexec/PlistBuddy -c 'Set :CFBundleIdentifier org.tihulu.desktopstudio.hardware' "$app/Contents/Info.plist"
/usr/libexec/PlistBuddy -c 'Add :NSBluetoothAlwaysUsageDescription string Configure the Bluetooth MIDI connection you select for Pocket Studio and your DAW.' "$app/Contents/Info.plist"
python3 "$here/prepare.py" "$root" "$temp" "$app/Contents/Resources/DesktopHardware"
xcrun --sdk macosx clang -O2 -fobjc-arc -fblocks -mmacosx-version-min=13.0 -Wall -Wextra \
  -Wno-unused-parameter -Wno-deprecated-declarations -Werror=implicit-function-declaration \
  -I"$bridge" -I"$here" -framework AppKit -framework WebKit -framework CoreGraphics -framework IOKit -framework CoreMIDI -framework CoreAudioKit \
  "$temp/main.m" "$bridge/Hardware.m" "$bridge/TouchBar.m" "$bridge/MIDI.m" -o "$app/Contents/MacOS/TihuluMacStudio"
(
  cd "$bridge"
  bash "$here/../dictation/build-tactile.sh" "$bridge" patch-mixer
  bash "$here/build-strip.sh"
  bash compile-haptics.sh "$app"
  # Fail quickly on MIDI or Electron regressions before the slow compatibility build.
  (
    cd "$here/.."
    bash "$here/build-surface.sh"
    "$here/../node_modules/.bin/electron" "$here/../scripts/smoke-surface.cjs"
  )
  python3 - <<'PYHOOK'
from pathlib import Path
path = Path('build-native-editor.sh')
text = path.read_text()
line = 'cp NativeEditor.swift "$work/studio/Sources/NoSpeakerStudio/"'
assert text.count(line) == 1
path.write_text(text.replace(line, line + '\npython3 "$TIHULU_DESKTOP_SWIFT_VIEWS" "$work/studio"\npython3 "$TIHULU_DESKTOP_RUMBLE_PATCH" "$work/studio"\nbash "$TIHULU_DESKTOP_HAND_PREPARE" "$TIHULU_DESKTOP_HAND_MANIFEST" "$work/studio/Resources/gesture-player" "$work/studio/Sources/NoSpeakerMac/RemoteLoopbackPageServer.swift"\npython3 "$TIHULU_DESKTOP_DAW_WORDING" "$work/studio"'))
PYHOOK
  export TIHULU_DESKTOP_SWIFT_VIEWS="$here/prepare-swift-views.py"
  export TIHULU_DESKTOP_RUMBLE_PATCH="$here/prepare-controllers.py"
  export TIHULU_DESKTOP_DAW_WORDING="$here/prepare-daw-wording.py"
  export TIHULU_DESKTOP_HAND_PREPARE="$here/prepare-native-hand.sh"
  export TIHULU_DESKTOP_HAND_MANIFEST="$here/../instruments/camera/source.json"
  bash build-native-editor.sh "$app"
  bash "$here/../dictation/build-tactile.sh" "$bridge"
)
node "$here/prepare-native-gamepad.cjs" "$here/../instruments/gamepad-studio" "$app/Contents/Resources/gamepad-studio"
node "$here/prepare-native-hand.cjs" "$here/../instruments/camera" "$app/Contents/Resources/gesture-player"
codesign --force --sign - "$app"
codesign --verify --strict "$app"
