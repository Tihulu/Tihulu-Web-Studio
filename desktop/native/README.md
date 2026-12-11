# Mac hardware in Desktop Studio

In Desktop 0.1.13 **Mac instruments** and **Dictation** open the Electron panel described in the [desktop guide](../README.md#mac-hardware-and-dictation). The panel starts only TihuluSurface, a headless process with bounded command frames, an idle start, and an active-session heartbeat. The packaged speech executable is invoked only for Apple transcription. See surface/ and src/panel.cjs.

## Legacy native editor and compatibility tests

The following notes describe the retained native editor used in packaging checks. **Enable hardware** arms the supported devices detected on this Mac. Choose each device on the left to edit it. The device's hardware role and MIDI mapping remain active when you select another page of the hardware editor.

For example, set the trackpad to **Instrument → Fretless**, the Magic Mouse to **MIDI Helper**, the lid pedal to **Expression**, and a Touch Bar slot to **Sustain → Hold · slide right to lock**. Under **Sound & MIDI**, select the built-in synth, MIDI, or both. For your DAW, select the **Tihulu Mac Studio** virtual source on a software-instrument track and enable input monitoring. Store the combination under **Saved setups**. Choose **Open original Mac editor** to use the pinned Swift implementation, including its MIDI Helper, hardware presets, Touch Bar, tilt controls, and MIDI/haptic workflows.

The hardware window owns one physical input session. The hardware editor releases its notes, haptics, and pointer capture on focus loss. A camera instrument or accompaniment can continue in an Electron window while the hardware editor has focus. Returning from the original Swift editor restores the hardware editor. Close the window or quit Desktop Studio to release its resources. The microphone-based dictation window is a separate instrument.

## Hardware availability

| Input or output | Operation |
| --- | --- |
| Force Touch trackpad | Native multitouch contacts, optional measured force for a fresh, uniquely attributable click, pitched and drum haptics on compatible actuators |
| Magic Mouse | Independent contact surface when macOS can identify it unambiguously, configurable note, drum, gesture and helper roles |
| Touch Bar | A physical strip on equipped Macs, plus on-screen layout editing, tones, chords, ribbons, sustain hold and slide-to-lock |
| Lid | Continuous angle after a valid HID reading on compatible models, with calibrated minimum and maximum. The on-screen pedal works without an angle sensor. |
| MIDI | CoreMIDI destinations, physical inputs, IAC and a virtual output for a DAW |
| Xbox controllers | Gamepad Studio includes per-player drum and bass vibration. Choose **Native Gamepad Studio** in the Mac hardware window. In this version, the same control panel addresses the actual GameController actuator in each connected controller. Two handle actuators receive separate strengths when available. Hardware that exposes a single locality gets one pulse. |

Native menus and original Swift preset editors retain their supplied translations. The bundled hardware workspace follows the desktop language. Some specialized editor and preset labels retain their upstream English wording.

## Building the Mac bundle

Run the desktop studio preparation steps, including the instrument asset preparation, before `npm run prepare:mac`. The build needs macOS 13 or later, Apple Command Line Tools with Swift 6, Python 3, Git, and the desktop npm dependencies. The first build retrieves native Preview commit `a41b4efb99e6a366e28f03ddeb0a9e4f00cc3812`. Set `TIHULU_MAC_EDITOR_SOURCE` to a local repository containing the commit to build from local source. The build reuses the catalog's Objective-C hardware, Touch Bar, and CoreMIDI bridge and the original Swift editor and motor renderer. The installed hardware application loads the local instrument and has no separate helper installation step.

The prepared instrument snapshot records each source separately:

| Source | Pinned commit |
| --- | --- |
| Public instrument snapshot | `cc5bb1977b4af6d35a5f7f37fd3785bc653298e7` |
| Hand songs and shared MIDI panel (`sourceRevision`) | `2a1ae9428054363c4006938aa3a511e3ff05904d` |
| Native song catalogue (`nativeSourceRevision`) | `33741e00779f7290767c12852936c378bb28a33d` |
| Compiled SwiftUI World tuning catalogue | `2deb55e3ef9c1436d3432c9560e271ca7ebdb50c` |
| Native fallback (`upstreamSourceRevision`) | `e85cb240e5adbb5e7cef636b3401a967005843f5` |
| Air Drums and paired Air Stick (`airDrumsSourceRevision`) | `33741e00779f7290767c12852936c378bb28a33d` |

Air Drums assets and the paired Air Stick browser templates come from an exact Git revision recorded in the prepared camera manifest. The build selects `airDrumsSourceRevision`, then `upstreamSourceRevision`, then `sourceRevision`, using the first non-null value and requiring a complete 40-character commit ID. A separate Hand panel publication can therefore identify its public source while retaining the native Air Drums source. Before compiling the pinned native editor, the build copies only those paired page/script templates and their Air Drums capability flag. The surrounding native host and its controller, Pocket MIDI and hardware adapters keep their existing source. The template preparation rejects a source that is missing the shared detector or the expected transport guards before writing the target file.

After the native assets are prepared, the build bundles the Hand and Gamepad shared MIDI panels from the prepared public snapshot into the native server's existing resource names. The Hand bundle retains the prepared Air Drums resources and the native camera worker/model paths. Hand and Gamepad panel preferences are included in the native preference bridge. The Hand repertoire dialogs are updated with their player, while its native header and camera shell stay intact. Shared song import and search modules keep their own URLs so the importer stylesheet resolves from the shared directory. Imported songs use a common persistent bank for the two native studios; importing a bank cannot overwrite live changes already made in another open native window.

The Hand player bundles its 52 sounds for offline playback. The native camera server also admits the exact `hand-voices.mjs` asset used by the standalone output module. Both the embedded storage bridge and the native receiver preserve the selected instrument, named Air Drums kits and dynamics across loopback port changes. The packaged Mac checks select Kanun and the darbuka accompaniment kit, then load Ayrılıq and check the retained settings and per-note tuning.

The original SwiftUI editor's **Scales & Tuning → World** picker compiles the separately pinned `WorldTuningLibrary.swift` recorded in `world-tuning-source.json`. Its 100 World tunings join the 16 classical and 17 jazz entries to form the same 133-entry catalogue used by the browser instruments. This updates Turkish / Anatolian and Eastern Rome labels and includes Greek / Bouzouki, Azerbaijani and Georgian references while preserving existing preset IDs and pitches. The native Hand server's unbundled scale catalogue is also refreshed from the prepared public snapshot so shared import controls use the same data. The Mac package check reads the catalogue from the extracted native editor library and compares every ID, group, metadata field and pitch with that installed catalogue, alongside the existing editor-route checks.

The physical controller, lid reporting, Touch Bar, motor strength and timing, and DAW routing require the relevant Mac hardware. A Mac build can verify the native module with `node native/smoke-mac.cjs`. Physical actuation stays off during that smoke test.

The native editor retains its pinned source revision and existing device adapters. The build applies `prepare-daw-wording.py` only to displayed labels and help text; stored mode identifiers, MIDI port names and Logic-specific receiver instructions are preserved.
