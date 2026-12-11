#!/bin/bash
# SPDX-License-Identifier: AGPL-3.0-or-later
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
bridge="$here/build/bridge"
app="$here/build/Tihulu Mac Studio.app"
exe="$app/Contents/MacOS/TihuluSurface"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
test -f "$app/Contents/Frameworks/TihuluStudioHaptics.dylib"

# The stand-alone editor stays unchanged. Extend its existing bounded MIDI
# parser/queue in the surface target only, sharing the same one-client lifetime.
python3 - "$bridge" "$tmp" <<'PY'
from pathlib import Path
import sys
src, dst = map(Path, sys.argv[1:])
def replace(text, old, new):
    if text.count(old) != 1:
        raise SystemExit('Review native surface adapter at ' + old)
    return text.replace(old, new)

midi = (src / 'MIDI.m').read_text()
midi = replace(midi, 'MIDIEndpointRef _source, _selected;', 'MIDIEndpointRef _source, _selected, _haptic;')
midi = replace(midi, 'static NSString *const VirtualSource =', '''static NSString *const HapticInput = @"tihulu-haptic-in";
static NSString *const VirtualSource =''')
midi = replace(midi, '        MIDIInputPortCreateWithBlock(', '''        MIDIDestinationCreateWithBlock(_client,CFSTR("Tihulu Haptic In"),&_haptic,^(const MIDIPacketList *list,void *unused){
            StudioMIDI *owner=weak;
            if (owner) [owner receive:list from:owner->_haptic];
        });
        MIDIInputPortCreateWithBlock(''')
midi = replace(midi, '    if (_selected && ![[inputs', '''    if (_haptic) inputs=[@[@{@"id":HapticInput,@"name":@"Tihulu Haptic In"}] arrayByAddingObjectsFromArray:inputs];
    if (_selected && _selected!=_haptic && ![[inputs''')
midi = replace(midi, '        if (!uid) continue;', '        if (!uid || ep==_haptic) continue;')
midi = replace(midi, '    if (_selected && [endpointID(_selected) isEqual:identifier]) return;',
               '    if (_selected && [_selectedID isEqual:identifier]) return;')
midi = replace(midi, '    if (_input && prior) MIDIPortDisconnectSource(_input,prior);', '''    if (_input && prior && prior!=_haptic) MIDIPortDisconnectSource(_input,prior);
    if ([identifier isEqual:HapticInput]) {
        if (_haptic) @synchronized(self) { _selected=_haptic; _selectedID=HapticInput; }
        return;
    }''')
(dst / 'MIDI.m').write_text(midi)
PY
xcrun --sdk macosx clang -std=c11 -Wall -Wextra -Werror "$here/test-surface-input.c" -o "$tmp/input-test"
"$tmp/input-test"
xcrun --sdk macosx clang -O2 -fobjc-arc -fblocks -mmacosx-version-min=13.0 -Wall -Wextra \
  -Wno-unused-parameter -Wno-deprecated-declarations -Werror=implicit-function-declaration \
  -I"$bridge" -framework AppKit -framework CoreGraphics -framework IOKit -framework CoreMIDI \
  "$here/SurfaceHost.m" "$here/SurfaceHardware.m" "$tmp/MIDI.m" -o "$exe"
codesign --force --sign - "$exe"
codesign --force --sign - "$app"
codesign --verify --strict "$exe"
codesign --verify --strict "$app"

# Exercise the installed executable and its actual mixer without arming hardware.
python3 - "$exe" <<'PY'
import json, subprocess, sys
probe = subprocess.run([sys.argv[1]], input='{"type":"status"}\n', text=True,
                       stdout=subprocess.PIPE, check=True, timeout=20)
events = [json.loads(s) for s in probe.stdout.splitlines()]
assert any(e["type"]=="ready" and e["mixer"] for e in events), events
diagnostics = next(e for e in events if e["type"]=="devices")
assert all(diagnostics[key]=="idle" for key in ["trackpadReason","mouseReason","lidReason"]), diagnostics
assert diagnostics["deviceCount"]==0 and diagnostics["actuator"]=="unavailable", diagnostics
assert any(e["type"]=="capture" and not e["active"] for e in events), events
ports = next(e for e in events if e["type"]=="ports")
assert any(p["id"]=="tihulu-virtual-source" for p in ports["outputs"]), ports
assert any(p["id"]=="tihulu-haptic-in" for p in ports["inputs"]), ports
assert all(p["name"]!="Tihulu Haptic In" for p in ports["outputs"]), ports
assert all(p["name"]!="Tihulu Mac Studio" for p in ports["inputs"]), ports
print("Headless MIDI source, haptic input, mixer, idle state and EOF cleanup passed.")
PY

# Neither fixture is copied into the app. Only the binary linked against dummy
# hardware is armed for end-to-end note and watchdog checks.
compiler=(xcrun --sdk macosx clang -O2 -fobjc-arc -fblocks -mmacosx-version-min=13.0
  -Wno-deprecated-declarations -I"$bridge" -framework AppKit -framework CoreMIDI)
"${compiler[@]}" "$here/test-surface-midi.m" -o "$tmp/peer"
"${compiler[@]}" -DTEST_HARDWARE "$here/test-surface-midi.m" "$here/SurfaceHost.m" "$tmp/MIDI.m" -o "$tmp/test-host"
python3 "$here/test-surface-midi.py" "$exe" "$tmp/test-host" "$tmp/peer"
