#!/bin/bash
# SPDX-License-Identifier: AGPL-3.0-or-later
set -euo pipefail
cd "$(dirname "$0")"
app="$1"
ref=b46087b355c430ea47bc1ff4972bb81c2f805fc3
cache="build/source-$ref.git"
if [[ -n "${TIHULU_MAC_EDITOR_SOURCE:-}" ]]; then
  cache="$TIHULU_MAC_EDITOR_SOURCE"
elif ! git --git-dir="$cache" cat-file -e "$ref^{commit}" 2>/dev/null; then
  git init --bare "$cache" >/dev/null
  git --git-dir="$cache" fetch --depth=1 --no-tags https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument.git "$ref"
fi
work="build/native-editor-$ref"
mkdir -p "$work"
git -C "$cache" archive "$ref" studio/Package.swift studio/Sources studio/Resources studio/logic studio/NOTICE studio/ATTRIBUTION.md studio/LICENSE-MIT studio/LICENSING.md studio/LICENSE LICENSE | tar -xf - -C "$work"
# Build a dynamic product from the same sources. Only the top-level app entry and
# the initial instrument selection differ. All device views and engines stay original.
python3 - "$work/studio" <<'PY'
from pathlib import Path
import sys
root=Path(sys.argv[1])
def replace(path, old, new):
    txt=path.read_text()
    if txt.count(old)!=1: raise SystemExit('Unexpected pinned source in '+str(path)+': '+repr(old))
    path.write_text(txt.replace(old,new))
pkg=root/'Package.swift'
replace(pkg,'.executable(name: "NoSpeakerStudio", targets: ["NoSpeakerStudio"])',
            '.library(name: "MacStudioDeviceEditor", type: .dynamic, targets: ["NoSpeakerStudio"])')
replace(pkg,'.executableTarget(\n            name: "NoSpeakerStudio"', '.target(\n            name: "NoSpeakerStudio"')
# Never run two application delegates in the same process.
entry=root/'Sources/NoSpeakerStudio/StudioApp.swift'
entry.write_text(entry.read_text().split('@main\nstruct NoSpeakerStudioApp: App')[0]+'\n#endif\n')
controller=root/'Sources/NoSpeakerStudio/StudioController.swift'
inspection='Bundle.main.object(forInfoDictionaryKey: "TIHULUInspectUI") as? Bool == true\n        #else\n        false'
replace(controller,inspection,inspection[:-len('false')]+'CommandLine.arguments.contains("--verify-mac-studio-editors")')
view=root/'Sources/NoSpeakerStudio/ContentView.swift'
# NativeEditor creates the current StudioNavigation and selects the requested
# page before constructing StudioViewportController. Keep source rewrites exact.
replace(view,'@State private var touchDraft = TouchDraft()',
             '@State private var touchDraft = TouchDraft(surfaceSelection: MacStudioDeviceEditor.initialSurface)')
# Preserve the shared native page, but select the requested physical control on arrival.
replace(view,'@State private var inspector = Inspector.play',
             '@State private var inspector = MacStudioDeviceEditor.initialTiltPanel == .touchBar ? Inspector.layout : Inspector.play')
replace(view,'@State private var hingeExpanded: Bool?',
             '@State private var hingeExpanded: Bool? = MacStudioDeviceEditor.initialTiltPanel.map { $0 == .lid }')
tilt_header='VStack(alignment: .leading, spacing: 18) {\n                if presentation == .lid {'
replace(view,'ScrollView {\n            '+tilt_header,'MacStudioTiltScroll {\n            '+tilt_header)
replace(view,'if studio.touchBarKeyboardSession == nil { setupDetails }',
             'if studio.touchBarKeyboardSession == nil { setupDetails.background(StudioLayoutMarker("panel-touchBar")).id("touchBar") }')
replace(view,'tiltControls.padding(.top, 8)\n            }',
             'tiltControls.padding(.top, 8).background(StudioLayoutMarker("panel-lid")).id("lid")\n            }')
picker='''Picker(word("Play with"), selection: $surfaceSelection) {
                ForEach(TouchSurfaceSelection.allCases) { Text(word($0.rawValue)).tag($0) }
            }
            .pickerStyle(.segmented)
            .fixedSize(horizontal: false, vertical: true)
            .disabled(studio.touchRunning)'''
replace(view,picker,picker+'\n                    .background(StudioLayoutMarker("surface-" + surfaceSelection.rawValue))')
# SwiftPM checks that tests referenced by the manifest have directories.
for name in ('NoSpeakerCoreTests','NoSpeakerMacTests'):
    target=root/'Tests'/name
    target.mkdir(parents=True,exist_ok=True)
    (target/'Placeholder.swift').write_text('// Device editor distribution package.\n')
PY
cp NativeEditor.swift "$work/studio/Sources/NoSpeakerStudio/"
swift build --package-path "$work/studio" -c release --product MacStudioDeviceEditor -Xswiftc -DTIHULU_GROUP_REMOTE_LIVE
bin=$(swift build --package-path "$work/studio" -c release --show-bin-path)
mkdir -p "$app/Contents/Frameworks" "$app/Contents/Resources"
cp "$bin/libMacStudioDeviceEditor.dylib" "$app/Contents/Frameworks/"
codesign --force --sign - "$app/Contents/Frameworks/libMacStudioDeviceEditor.dylib"
mkdir -p "$app/Contents/Resources/NativeEditor-Licenses"
cp "$work/studio/LICENSE" "$work/studio/LICENSING.md" "$work/studio/NOTICE" "$work/studio/ATTRIBUTION.md" "$work/studio/LICENSE-MIT" "$app/Contents/Resources/NativeEditor-Licenses/"
cp -R "$work/studio/Resources/." "$app/Contents/Resources/"
cp "$work/studio/logic/Tihulu-World-Live.js" "$app/Contents/Resources/"
