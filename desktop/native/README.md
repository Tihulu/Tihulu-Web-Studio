# Mac hardware in Desktop Studio

On macOS, **Mac Hardware Studio** opens a bundled native window. **Enable hardware** arms the supported devices detected on this Mac. Choose each device on the left to edit it. The device's hardware role and MIDI mapping remain active when you select another page of the hardware editor.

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

Run the desktop studio preparation steps, including the instrument asset preparation, before `npm run prepare:mac`. The build needs macOS 13 or later, Apple Command Line Tools with Swift 6, Python 3, Git, and the desktop npm dependencies. The first build retrieves native Preview commit `b46087b355c430ea47bc1ff4972bb81c2f805fc3`. Set `TIHULU_MAC_EDITOR_SOURCE` to a local repository containing the commit to build from local source. The build reuses the catalog's Objective-C hardware, Touch Bar, and CoreMIDI bridge and the original Swift editor and motor renderer. The installed hardware application loads the local instrument and has no separate helper installation step.

The original Mac editor retains full studio navigation. Scale Piano offers 96 sounds in 14 banks. Its 16 Turkish choices include recorded Kanun. The desktop adapter selects the requested device on arrival and shares the same controller and navigation with its Live Routes window. Closing the original editor releases playback and closes its routes and native instrument windows.

The prepared instrument snapshot records each source separately:

| Source | Pinned commit |
| --- | --- |
| Public instrument snapshot | `a38e1479f7cedb68dd516d3ce925fc0e82ae9fb3` |
| Original native editor | `b46087b355c430ea47bc1ff4972bb81c2f805fc3` |
| Hand songs and shared MIDI panel (`sourceRevision`) | `733771ee9bc73cee6de173886aa89f550238f4fd` |
| Native song catalogue (`nativeSourceRevision`) | `2275bffb115b839ed79f9194525c8f0cbaa8832c` |
| Compiled SwiftUI World tuning catalogue | `2deb55e3ef9c1436d3432c9560e271ca7ebdb50c` |
| Native fallback (`upstreamSourceRevision`) | `e85cb240e5adbb5e7cef636b3401a967005843f5` |
| Air Drums and paired Air Stick (`airDrumsSourceRevision`) | `7b8beb28b55fde99c1f0ce516369e905b24fbc9d` |

Air Drums assets and the paired Air Stick browser templates come from an exact Git revision recorded in the prepared camera manifest. The build selects `airDrumsSourceRevision`, then `upstreamSourceRevision`, then `sourceRevision`, using the first non-null value and requiring a complete 40-character commit ID. A separate Hand panel publication can therefore identify its public source while retaining the native Air Drums source. Before compiling the pinned native editor, the build copies only those paired page/script templates and their Air Drums capability flag. The surrounding native host and its controller, Pocket MIDI and hardware adapters keep their existing source. The template preparation rejects a source that is missing the shared detector or the expected transport guards before writing the target file.

After the native assets are prepared, the build bundles the Hand and Gamepad shared MIDI panels from the prepared public snapshot into the native server's existing resource names. The Hand bundle retains the prepared Air Drums resources and the native camera worker/model paths. Hand and Gamepad panel preferences are included in the native preference bridge. The Hand repertoire dialogs are updated with their player, while its native header and camera shell stay intact. Shared song import and search modules keep their own URLs so the importer stylesheet resolves from the shared directory. Imported songs use a common persistent bank for the two native studios; importing a bank cannot overwrite live changes already made in another open native window.

The extracted Mac package check reads all 96 compiled Swift patches from the native library and compares their order, groups, English and Turkish names, recipes and recording roots with the installed sound catalogue. It compares the installed source revision and catalogue with the prepared desktop snapshot and checks the engine, shared pad sounds, catalogue modules and all 18 FLAC recordings byte for byte. Run `node native/verify-scale-bank.cjs "/path/to/Tihulu Mac Studio.app/Contents/Resources"` to check the bundled assets without opening a window. The packaged Mac smoke test checks these files before launching the editor. The separate AppKit test verifies the compiled Swift patches.

The original SwiftUI editor's **Scales & Tuning → World** picker compiles the separately pinned `WorldTuningLibrary.swift` recorded in `world-tuning-source.json`. Its 100 World tunings join the 16 classical and 17 jazz entries to form the same 133-entry catalogue used by the browser instruments. This updates Turkish / Anatolian and Eastern Rome labels and includes Greek / Bouzouki, Azerbaijani and Georgian references while preserving existing preset IDs and pitches. The native Hand server's unbundled scale catalogue is also refreshed from the prepared public snapshot so shared import controls use the same data. The Mac package check reads the catalogue from the extracted native editor library and compares every ID, group, metadata field and pitch with that installed catalogue, alongside the existing editor-route checks.

The physical controller, lid reporting, Touch Bar, motor strength and timing, and DAW routing require the relevant Mac hardware. A Mac build can verify the native module with `node native/smoke-mac.cjs`. Physical actuation stays off during that smoke test.

The pinned Swift editor includes the DAW wording. The build checks those labels and updates only the older paired Air Stick templates in `prepare-daw-wording.py`. Stored mode identifiers, MIDI port names and Logic-specific receiver instructions are preserved.
