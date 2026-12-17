#!/bin/bash
# SPDX-License-Identifier: AGPL-3.0-or-later
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
bridge=${1:?Path to the desktop copy of the bridge}
if [[ ${2:-} = patch-mixer ]]; then
    python3 "$here/tactile-mixer.py" "$bridge"
    exit 0
fi
# Extend the exact release workspace used by the desktop Mac module. This
# second product reuses its compiled NoSpeakerMac and NoSpeakerCore targets.
work="$bridge/build/native-editor-a41b4efb99e6a366e28f03ddeb0a9e4f00cc3812/studio"
test -f "$work/Sources/NoSpeakerMac/VoiceHapticService.swift"
mkdir -p "$work/Sources/TihuluTactile" "$here/bin"
cp "$here/Tactile.swift" "$work/Sources/TihuluTactile/Tactile.swift"
python3 - "$work/Package.swift" <<'PY'
from pathlib import Path
import sys
path = Path(sys.argv[1])
text = path.read_text()
for section, line in [
    ('products: [', '.executable(name: "TihuluTactile", targets: ["TihuluTactile"]),'),
    ('targets: [\n        .target(name: "NoSpeakerCore"),', '.executableTarget(name: "TihuluTactile", dependencies: ["NoSpeakerCore", "NoSpeakerMac"]),')
]:
    if text.count(section) != 1:
        raise SystemExit('Review native voice target section ' + section)
    text = text.replace(section, section + '\n        ' + line)
path.write_text(text)
PY
swift build --package-path "$work" -c release --product TihuluTactile -Xswiftc -DTIHULU_GROUP_REMOTE_LIVE
bin=$(swift build --package-path "$work" -c release --show-bin-path)
out="$here/bin/tihulu-tactile"
cp "$bin/TihuluTactile" "$out"
codesign --force --sign - "$out"
codesign --verify --strict "$out"
python3 - "$out" <<'PY'
import json, math, subprocess, sys
result = json.loads(subprocess.check_output([sys.argv[1], '--self-test'], timeout=15))
assert result['frames'] == [[100,16,0.6,69,0.7,81,0.3]], result
print('Swift tactile speech time, levels and weighted formants passed.')
# Runners occasionally lack installed voices or macOS speech services.
# No hardware is opened and generated audio is never spoken or written.
try:
    result = json.loads(subprocess.check_output([sys.argv[1], 'en'],
                        input=b'The quick brown fox jumps over the lazy dog.', timeout=25))
except subprocess.TimeoutExpired:
    print('::warning::macOS speech service did not answer the installed voice probe.')
else:
    if result.get('error') in ('voice','failed','empty'):
        print('::warning::No usable local speech synthesis on this host (' + result['error'] + ').')
    else:
        frames = result['frames']
        assert 3 < len(frames) <= 10000, len(frames)
        assert 0 < frames[-1][0] < 90000
        assert all(5 <= len(row) <= 15 and len(row)%2 == 1 and
                   all(math.isfinite(x) for x in row) and
                   0 < row[1] <= 120 and 0 < row[2] <= 1 and
                   all(0 <= pitch <= 127 for pitch in row[3::2]) and
                   all(0 < amplitude <= 1 for amplitude in row[4::2])
                   for row in frames)
        print('Installed AVSpeech voice and original Swift analyzer returned', len(frames), 'bounded speech frames.')
PY
