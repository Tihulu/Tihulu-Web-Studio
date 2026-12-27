# Tihulu Desktop Studio

Play the six Tihulu instruments together on macOS, Windows or Linux. Open Gamepad Studio, Hand Studio, Air Drums, Scale Piano or Pocket Studio in separate windows, or use Performance Studio for an embedded stage. The application bundles the instruments, camera tracking model and synthesis code. The companion phone browser opens the public Pocket Studio.

## Stable download 0.1.26

Hand, Gamepad, Pocket and Scale Piano include 75 original rock and metal palettes. Search for **The Unforgiven**, **AC/DC**, **Iron Maiden** or **Cambaz**. Each palette contains five editable chords. Track names identify the inspiration for each exercise.

[Release notes](https://github.com/Tihulu/Tihulu-Web-Studio/releases/tag/desktop-v0.1.26) · [SHA-256 checksums](https://github.com/Tihulu/Tihulu-Web-Studio/releases/download/desktop-v0.1.26/SHA256SUMS) · [Mac instruments and background playback](#playing-while-another-app-is-active) · [Türkçe](../README.tr.md)

| Computer | Package | How to open it |
| --- | --- | --- |
| Mac with Apple Silicon, including M1, **M2**, M3 and M4 | [Apple Silicon ZIP · arm64](https://github.com/Tihulu/Tihulu-Web-Studio/releases/download/desktop-v0.1.26/Tihulu-Desktop-Studio-0.1.26-Mac-AppleSilicon.zip) | Extract the ZIP and move **Tihulu Desktop Studio.app** to your Applications folder. |
| Mac with an Intel processor | [Intel ZIP · x64](https://github.com/Tihulu/Tihulu-Web-Studio/releases/download/desktop-v0.1.26/Tihulu-Desktop-Studio-0.1.26-Mac-Intel.zip) | Extract the ZIP and move the app to your Applications folder. |
| Windows x64 | [Portable EXE](https://github.com/Tihulu/Tihulu-Web-Studio/releases/download/desktop-v0.1.26/Tihulu-Desktop-Studio-0.1.26-Windows-x64.exe) | Run the unsigned executable. |
| Linux x64 | [AppImage](https://github.com/Tihulu/Tihulu-Web-Studio/releases/download/desktop-v0.1.26/Tihulu-Desktop-Studio-0.1.26-Linux-x64.AppImage) | Make the file executable and open it. |

### Install or update on a Mac

Both ZIPs require **macOS 13 Ventura or later**. In **Apple menu → About This Mac**, an Apple M-series chip means Apple Silicon. Both builds have an ad hoc signature and no Apple notarization.

For automatic installation, quit Desktop Studio with **⌘Q** and run this in Terminal.

```sh
curl -fsSL https://raw.githubusercontent.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/main/install-studio.sh | sh
```

The [Mac installer](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/blob/main/install-studio.sh) selects the right package even if Terminal runs under Rosetta. It checks the SHA-256 digest and app signature before replacing the app in `~/Applications`. When updating, it prints the path to the previous copy. It then opens **Tihulu Desktop Studio**. You can also open the installed app later with `open "$HOME/Applications/Tihulu Desktop Studio.app"`.

### First sound

The local library includes recordings of piano, bağlama and percussion alongside playable instrument models. Start with **Built-in** or **Both**. On a first launch the Mac panel uses the grand piano. Stored instrument choices take precedence. The Studio setting uses the recordings where available. Switch to the original sounds to compare the same patch.

## Play a session

1. Open **Gamepad Studio** and select **Start playing**. Press a button on each controller to assign its player slot.
2. Open **Hand Studio** and start the camera. Open **Scale Piano**, connect the USB keyboard, select a scale and choose built-in sound or MIDI. Use distinct MIDI ports or non-overlapping channel groups for instruments that issue independent notes or pitch bends.
3. In the launcher, **Arrange windows** tiles the open Electron tools. Pin an individual window, save a layout, and restore its windows on a different display. Restoring opens missing tools while preserving any additional live performances. Mac instruments and Dictation share one Electron window on macOS. You can pin or tile it like any other studio.
4. The workspace starts in English. Its language selector remembers English, Türkçe or Deutsch. German covers the desktop controls and core instrument controls. Some pre-existing repertoire, tips and advanced controls retain their source language.

## Xbox, MIDI and DAWs

In Gamepad Studio, select a drummer and choose a drum kit to assign the controller buttons and internal sound together. The 24 factory layouts include Bossa nova, Turkish darbuka, Spoons & jingle tongs and Glitch & FM. Each player can save a named layout, choose a different kit tone, or follow the drum sequencer’s style. MIDI output uses the assigned note numbers on the selected channel.

In Gamepad Studio, enable **Controller vibration**. Local hits normally go to the performing player's controller. Turn on sharing and select P1 through P4 for an ensemble. **Intensity** controls the strength. Bass and kick emphasize the strong motor. Snares and hats emphasize the weak motor. MIDI velocity determines the size of each pulse. Overlapping bass and drum onsets are combined within a short interval. Digital buttons use the configured velocity; analog triggers, drum patterns and incoming MIDI can supply different levels.

To play a drum instrument in your DAW on a Mac, enable the IAC Driver in macOS Audio MIDI Setup and create two named buses, for example **Tihulu to DAW** and **DAW to Tihulu**. In the Gamepad Studio Routing view choose MIDI or Both for the drummer, send to **Tihulu to DAW**, and let a DAW software-instrument track receive it. Load a velocity-sensitive drum kit. Set the player’s channel to match the track. Use channel 10 for GM drums if that matches your setup.

To feel a programmed DAW part, send its **MIDI notes** from your DAW to **DAW to Tihulu** using an External MIDI track/route. In Gamepad Routing, select this as the MIDI input. Enable **Receive drum and bass from MIDI In**, set the matching channels (defaults are 10 and 2), select the desired motors and start playing. The return is terminal for matching note-ons and note-offs. An audio track must supply MIDI notes for velocity-driven feedback. Use separate forward and return routes and keep the DAW return bus out of the software instrument’s live input. Controller motor support depends on the controller, transport, driver and operating system.

## Song presets and importing

Search the shared 212-bank song catalogue in Pocket Studio, Gamepad Studio, Hand Studio and Scale Piano, including their Performance Studio panes. Search matches titles, artists and makam names with or without accents. Select a bank and choose **Load** to apply its notes and reference tempo. Makam presets retain their individual note tuning. The source and recording/version notes distinguish documented tempos from editable practice tempos.

**Ayrılıq** loads the nine-pitch 53-EDO reference from its cited SymbTr score, including contextual C-sharp and G-sharp. Its individual cent offsets stay in the chord assignments and the selected keyboard scale after reopening the instrument. The alternate Bûselik transcription ID is retained, and **Ayrılıq · Bayatı-Şiraz · 12-TET comparison** is a separately labelled comparison bank. The score's **ARANAGME** marker identifies an instrumental section; its notation accidentals are included in the documented pitch collection. The 132 BPM reference belongs to this score. The bank provides five editable accompaniment voicings rather than a complete performance of the melody.

Choose **Import song** to paste chord text or ChordPro and review the chord sequence, BPM, meter, rhythm, capo and scale. The preview splits long sequences into five-pad banks and retains the complete source sequence. Save one bank or all banks; saved imports appear across the desktop instrument windows and remain available after reopening the app. Text import works offline.

For an Ultimate Guitar or Akorlar link, the importer checks the GitHub result. A new link opens a GitHub import request; submit it there, return to the instrument and choose **Check result** after the action completes. A GitHub account is required, and outside contributors need maintainer approval. If the source blocks automated access, paste chord text instead. Source links open in the system browser.

Native Mac Hand and Gamepad also provide song search and importing and retain their imported banks between sessions. Their shared module paths and preference bridge are prepared alongside the public snapshot.

## Shared MIDI panel

Pocket Studio, Controller / Gamepad Studio, Hand Studio and Scale Piano include the same MIDI panel in their individual windows and Performance Studio panes. Select the instrument or player to control. Pitch bend returns to centre when released by default; choose **Keep position** to leave it where you set it. Each parameter has an independent reset.

**Lowest note** and **Highest note** set the allowed musical pitches, including microtonal pitches between MIDI notes. In Pocket's Trackpad they also set the surface's playable span. **Reset note range** restores the instrument's automatic range. Editing a range releases that instrument's old held notes; drum-note assignments stay unchanged.

Under **Panel presets**, enter a name and choose **Save new**. **Load**, **Update**, **Rename** and **Delete** manage the bank. Presets store the panel values, control group, pitch-bend behaviour and note limits. A spring-mode preset recalls centred pitch. Sustain is released during recall. **Export** and **Import** move a JSON bank between compatible versions. Open windows share the preset library while retaining their own live controls. Built-in controls follow the instrument's actual synthesis capabilities; external controls use the selected MIDI output and MIDI Learn.

**Apply to all instruments** copies the selected part's panel settings to the other available parts in Pocket Studio or the four Controller players. It includes the controls across every set, the spring/keep choice and supported note bounds. Each part keeps its own output and MIDI channel. Unsupported controls are skipped, physical-pedal ownership is preserved, and the panel pedal is released. Hand and Scale have one panel target and do not need this button.

The bundled native Mac Gamepad and Hand windows receive the same module graph and persistent preset keys. Native-only instruments and Scale Piano AU/VST3 are maintained in the instrument repository's preview candidates.

## Pocket Studio

The MIDI panel includes Mellotron tape textures, strings, winds, brass, electric keys, plucked instruments and synth controls. Each knob has its own starting-value reset. Choose **Follow DAW instrument** to show the set received from a paired computer or identified from a General MIDI program on the selected MIDI return input. In Pocket Studio FX, a recognized host track name can also choose the set. **Mixer → Receiver instrument set** provides a manual choice for the paired phone. The phone follows changes while its Follow DAW instrument mode is selected. External instrument parameters are assigned through MIDI Learn.

Open **MIDI panel** in the Pocket window or its Performance Studio pane. Choose **Follow instrument** to control the part you are playing, or select a part such as Bass to keep its controls at hand while you play chords. Hold the sustain pedal for momentary sustain. Slide right or scroll over it to latch sustain, then press the pedal again to release. Use **Lock sustain** to latch it with one button.

In **Connections → Bluetooth MIDI**, scan the QR code on the sending phone or click **Open Bluetooth / DAW pairing** to open the desktop Mixer. On the Mac running your DAW, **Open Bluetooth MIDI setup** opens the system configuration window where you can advertise or connect. On Windows and Linux this button opens system Bluetooth settings when available. Choose the receiving Mac or MIDI port in Pocket, send a test note, listen on the DAW's software instrument track, then assign the parts you want to send. On a single Mac use an IAC bus, or choose the DAW track in Pocket Studio FX.

### Play the computer’s sound bank from a phone

Open **Connections** and choose the network you want to use. Both shortcuts open the receiving Pocket mixer. You can also open the mixer in the Pocket pane of Performance Studio. Enable the computer’s sound bank. This works without choosing a MIDI port.

- **Wi-Fi QR** is for the same network. Click **Connect phone**. The phone sends one encrypted reply through ntfy.sh and plays directly over WebRTC. With Pocket open on both devices you can also pair offline using two QR codes or manual codes. **Read QR image** accepts a screenshot.
- **Internet QR** is for separate networks, including a phone on mobile data. Click **Internet QR** in the mixer to opt in. Experimental internet sessions send encrypted performance events over the public EMQX relay throughout the session. Both devices need internet access. Network delay and service availability affect live playing.

Scan the invitation with the phone camera, open the link and keep Pocket open on both devices. Keep the QR and the full link private. Choose an instrument on your phone and tap a pad. The computer generates the sound from its own bank. Switch instruments on the phone to change the sound on the computer. Turn off phone monitoring if you want to hear only the computer.

For a DAW, connect and select the receiving computer’s MIDI output. On the phone, choose **Paired MIDI receiver** for the parts you want to send to MIDI. Check the computer sound bank option if you also want to hear the built-in instruments.

In **Mixer → Pair with a MIDI receiver**, choose **Connect Bluetooth MIDI device** for a peripheral advertising the standard BLE MIDI service. Select its port as a part's output if it accepts writes. Incoming BLE channel messages can drive the selected physical receiver output. System-paired BLE MIDI ports also appear in Web MIDI when the operating system exposes them. Phone browsers using Pocket Studio can pair over Wi-Fi. If the computer initiates the connection, the phone must advertise the BLE MIDI service through a compatible app. For the reverse direction, macOS Audio MIDI Setup can advertise the Mac. Choose Window → Show MIDI Studio → Configure Bluetooth → Advertise, then select that Mac in a phone version of Pocket Studio with Web Bluetooth support. Devices needing a typed Bluetooth passcode can be paired in OS settings.

## Hand Studio sounds

In Hand Studio, choose **This device · synth** as the output. Open **Sound bank** or type in **Search instruments** to explore 142 sounds. Search works with Turkish or English names and accepts unaccented spelling. Try **Kanun**, **Bağlama**, **Ney**, **Oud**, electric piano or a string ensemble. Choose **Finger chords**, load a song and press **Preview chord** to hear the voicing without starting the camera.

Recordings and synthesis work locally, including offline. You can switch sounds as you play. Held notes finish with their original sound, and new attacks use the new one. Each chord note keeps its own tuning. The latest sound and the kit selected in **Accompaniment → Drum kit** survive reopening Hand Studio. For MIDI output, choose the instrument on the receiving device or DAW track.

## Air Drums

**Kit sound** offers 20 kits, including jazz brushes, rock, analog 808, darbuka, davul and spoons, bendir, samba and cajón. The selection applies to the camera, quick pads and phone controls in Air Drums. In **Edit kit**, choose any of 80 percussion sounds for a piece or lane. A named kit remembers the sound assignments with the layout and mixer. Hand Studio's accompaniment uses the same kit library and has its own selection.

Open **Air Drums**, enable sound and start the pen camera. For thin or reflective pens, use **Mark both pens** to identify each free tip and its shaft. The numbered readouts show whether each tip is tracked, briefly obscured or being searched for. A predicted cursor cannot trigger a hit. For repeated hits, make a small downstroke, lift and strike again. The camera frame rate and tracking time describe image processing; they do not measure audio latency.

Choose **Drum kit → Edit kit** to move, resize, add and voice pieces. **Arrange pieces** offers standard, compact, left-handed and grid layouts. Swap two positions, reset one piece, or undo and redo completed edits. Each piece has a level and mute control. **Drum output → Feel & dynamics** applies a natural, light-touch, wide-dynamic or fixed-strength response to both the synth and MIDI, followed by the piece level.

Use **My kits & files** to retain up to 24 named kits. Loading a kit enters silent edit mode; choose **Play kit** when ready. Export and import a kit file to transfer its layout, sounds and mixer settings between the website, desktop app and Hand Studio FX. Camera calibration and MIDI destinations remain specific to each instance. Existing unnamed kits continue to load.

The paired phone player in the Mac hardware module uses the same Air Stick detector as the bundled instrument. **Natural rebound** accepts a measured return followed by a fresh strike; **Quiet reset** keeps the separate-hit behavior. The native connection retains its acknowledgement, expiry and minimum strike interval. Camera visibility, sensor cadence and physical MIDI/audio timing still need checking on the actual device.

## Mac hardware and dictation

Choose **Mac instruments** to open **Mini Map**. Both surfaces, the lid and the Touch Bar share one Electron window. No separate companion is required.

### Playing while another app is active

1. Open **Mac instruments → Mini Map**. Choose **Background → Instruments + MIDI** and click **Start hardware**. The panel remembers the setting. Start each session manually.
2. To play a Logic Pro instrument, select **Output → MIDI** or **Both**, then **MIDI & haptics → MIDI Out → Tihulu Mac Studio**. Enable that input on all channels in your DAW. **Built-in** alone plays local sound.
3. Hold a trackpad note, switch to Logic with **⌘Tab**, then lift your finger. With sustain off, the note should continue across the switch and end when you lift. Try a new note while Logic is still in front.

| Background | When you switch to Logic or another window |
| --- | --- |
| **Instruments + MIDI** (default) | Keep playing with the native multitouch trackpad, Magic Mouse and lid sensor. Held notes, MIDI routing, built-in sound and enabled haptics continue. Normal touches in other apps can also play notes. |
| **MIDI In only** | Release physical inputs and keep receiving MIDI, for example to feel a DAW return. |
| **Stop** | Stop hardware and release the notes. Start a new session when you return. |

**If the trackpad stops in Logic**, check **Trackpad → Range, tuning & touch → Touch input**. Select **Multitouch** or **Automatic** with a detected native trackpad. AppKit window input, Touch Bar and on-screen controls require the panel in front. Click blocking turns off on every app switch. Return to the panel and press **Esc** or **Stop** to end the session.

**Hardware varies by Mac model.** Haptics require a compatible Force Touch trackpad. Select an assignment under **Lid pedal** to use a supported angle sensor. If no angle appears, use **Manual pedal** with the panel in front.

**To feel notes from your DAW**, select **Tihulu Haptic In** as MIDI In, enable **Feel notes** for MIDI In and send notes to that port from your DAW.

### Mini Map

Set each surface to an instrument, MIDI Helper, a single control, or Off. Click a device name to edit its range and tuning. The maps display the physical contacts, played pitches and control values. **Float on top** reduces the same window to a monitor. **Expand** restores its size and pin state.

| Setup | Trackpad | Magic Mouse | Lid | Touch Bar |
| --- | --- | --- | --- | --- |
| Trackpad lead | Scale glide | Bend and vibrato | Sustain | Knobs |
| Mouse lead | Filter and wah | Fretless | Expression | Keys |
| Drums and melody | Drum pads | Fretted | Sustain | MIDI Helper |
| Two instruments | Fretted | Scale glide | Expression | Knobs |
| Two helpers | Bend and vibrato | Filter and wah | Expression | Keys |
| Touch Bar solo | Off | Off | Sustain | Keys |

**Swap roles** exchanges the two surfaces’ assignments. Each surface keeps its own tuning, range, drum kit and response settings. **Save roles** stores assignments, contact targets, lid target, Touch Bar mode and the simultaneous-play switch on this Mac. The map never arms hardware, activates the click lock or changes MIDI ports when recalling a preset. The Touch Bar has its own detailed layout presets. All six factory setups allow simultaneous play when viewing that panel.

**Feel notes** enables the compatible trackpad actuator. Under **MIDI & haptics**, choose any combination of Trackpad, Magic Mouse, Touch Bar and MIDI In as vibration sources. For example, leave only MIDI In selected to feel a DAW return without a second pulse from local notes. **Test vibration** checks the actuator independently. For a live lid sensor, use the two buttons to capture the minimum and maximum angles. Sustain has a small dead band to avoid toggling when the lid is still.

**Block clicks** is off at every start. While hardware is live and the window is focused, it can pause left and right clicks on **all pointing devices**, including a separate mouse. Movement, scrolling, keyboard input and raw musical touches remain available. Enable Accessibility only if you want this option. If macOS asks, grant access in System Settings → Privacy & Security → Accessibility, return to the panel, start hardware again and retry. Press **⌘⇧L** to restore clicks while playing or **Esc** to stop. Changing windows restores clicks in every background mode. The guard also releases on a rescan, lost heartbeat or shutdown.

### Instrument settings

1. Select **Start hardware**. The trackpad and Magic Mouse display real contacts. Touch the physical surface without clicking. Each contact has its own note, position, size and upward vibrato gesture. Use **Rescan** after reconnecting a device. **Waiting for touch** means a route exists but has yet to deliver a finger. **Live** requires actual data. If the native trackpad never responds, try **Range, tuning & touch → Touch input → AppKit** with the pointer inside the focused window. AppKit reports coordinates only. It cannot enable a missing actuator.
2. Each device has its own root, range, Pocket scale and per-degree cent adjustments. **Fretted** snaps to each tuned note. **Scale glide** moves continuously between those exact pitches. **Fretless** maps X across the full range. An upward slide controls vibrato from each finger’s own starting point. Contact area can set note velocity, expression or sustain. The 3×3, 4×4 and 5×5 kits have editable note assignments on MIDI channel 10.
3. Use **MIDI & haptics** to choose MIDI In and Out. For a DAW, choose MIDI or Both and receive **Tihulu Mac Studio**. Enable all input channels. Match **MIDI Out bend range** to the DAW instrument on every receiving channel. The default is ±2 semitones. Choose ±12 in both places for long **Scale glide** or **Fretless** slides. If the pitch including vibrato moves beyond the available range, the player starts a new MIDI note on the same channel. The built-in sound and haptic voice continue. Changing the range releases active MIDI notes. MIDI In and the physical travel of the pitch helper remain at ±2 semitones. The player reserves the master channel and percussion and allocates independent channels for bends. To feel a DAW return, send to **Tihulu Haptic In**, select it here and enable **Feel notes**. Select **MIDI In only** for background monitoring without local gestures. To control held notes, select a surface under **MIDI Helper** and assign X, Y and area. Incoming MIDI notes are played locally and never echoed back.
4. Use **Lid pedal** to calibrate the physical hinge or use the manual slider. The Touch Bar follows the trackpad scale, including fractional steps. Hold or slide along the keys, use CC11 and toggle sustain. The onscreen keys also work without a physical strip.
5. Under **Dictation**, type text, select an installed English, Turkish or German voice, then choose **Feel text**. Rest a finger on the Force Touch trackpad. The local Swift voice analyzer drives the actuator using timed weighted frequencies. Touch notes on that pad pause while the Dictation page is open. The microphone is an optional text source. Whisper.cpp still needs an external installation and model.
6. Escape stops the session and releases notes, pedals and haptic playback. The host is private to the Electron session and closes on EOF or a lost heartbeat.

Mac hardware availability depends on the computer, OS, attached devices and installed voices. Contact size is a relative measurement. The bundled native editor is retained for compatibility checks and system Bluetooth MIDI configuration. The app uses the integrated Electron instrument interface, a headless hardware driver, an AppKit window adapter and the Swift voice engine.


### Touch Bar and Knobs

Open **Mac instruments → Touch Bar**, or choose **Knobs** in the launcher to jump straight to the four rotary controls in the same session. The onscreen version works on Macs without a physical strip. Select **Start hardware** for the physical Touch Bar, MIDI and haptics.

- **Keys** offers eight notes in the trackpad tuning, expression, pitch bend and sustain. Hold a note with one finger and bend it with another.
- **MIDI Helper** offers three assignable sliders alongside pitch and sustain. Try vibrato (CC1), expression (CC11) and cutoff (CC74) while playing a connected keyboard. **MIDI & haptics** has shortcuts to both controller layouts.
- **Knobs** adds a fourth dial for wah (CC4). Drag vertically on screen or horizontally within the corresponding segment on the Mac. Hold Shift while dragging on screen for finer changes. Use arrow keys for single steps or double-click a control to reset it.
- **Spring** brings pitch back to centre in 90 ms by default. Choose **Keep** to leave it where you lift your finger. Set each dial or slider independently. Sustain supports **Latch** and **Momentary**. **Reset all** clears active strip values and releases the keys without erasing the layout.
- In **Assignments & presets**, assign a named control or a custom CC such as reverb (CC91), pan (CC10) or resonance (CC71). Selecting an assignment already used in that layout swaps the two. Custom CCs go to the selected output channel with **MIDI** or **Both**. The receiving instrument decides how to interpret them. Bank, parameter selection, data entry and channel mode messages are reserved.
- Saving a named layout captures assignments and release modes for all three views. Live bends, pedals and notes always start at rest. The current configuration is remembered on this Mac. The trackpad and Magic Mouse are paused while using this panel unless you enable simultaneous playing in **Assignments & presets**.

## Build from this checkout

Use Node.js 22.12 or later and Git. From the repository root:

```sh
cd desktop
npm ci
npx install-electron
npm run prepare:studios
npm test
```

On macOS, install Xcode and run `npm run prepare:mac` to build the hardware module and speech helper. Then run `npm start` or `npm run dist` on the target OS. Downloading pinned dependencies and preparing the build requires internet access. Installed packages play the bundled studios locally. Platform previews are unsigned or ad-hoc signed.

The web source is pinned in scripts/prepare.cjs. Its upstream repository contains the shared Gamepad, Pocket and Performance Studio changes for the browser versions. License notices travel inside the instruments and the catalog font/artwork files.

## 0.1.17 source parity and GitHub song import

Pocket Studio, Gamepad Studio, Hand Studio and Scale Piano are bundled from one immutable Instrument source commit. The preparation step writes `instruments/desktop-source-manifest.json` recording the exact commit and each studio's SHA-256 entry-page fingerprint, so the Mac/Windows/Linux installers cannot silently pick unrelated live web revisions. This retains the 0.1.16 spring/keep pitch, Touch Bar knob presets, MIDI Helper, and Mac haptics.

The repository also includes the GitHub-hosted song-import workflow, parser and tests from the current `main` branch. It runs only in GitHub Actions with bounded source URLs and user-reviewed requests; importing chords is **not** a new automatic background feature in the offline desktop. New songs become available through the existing instrument data and future packaged revisions.

The Mac input/haptic path needs verification on a Mac with physical Trackpad/Magic Mouse/Touch Bar. CI simulation and package integrity are not a substitute for testing the hardware.

## 0.1.18 accompaniment part routing

Gamepad and Hand Studio are bundled from a pinned, independently tested Instrument source commit. The accompaniment section can select independent arpeggio, bass and GM drum destinations, MIDI channels and built-in timbres; the main player, Pocket Studio, Scale Piano, Air Drums and Touch Bar controllers retain their previous routes. Dönence is already present in the shared song repertoire, so the existing Turkish/Anatolian score, 115 BPM metadata and original practice palette are preserved rather than duplicated. Gamepad's independent backing parts also preserve their explicitly selected MIDI channel when the main player uses MPE; fractional pitches use per-voice tuning for that route. No automatic gh-pages publication.

## 0.1.19 Furkan's Ney

Choose **World → Turkish / Anatolian → Furkan's Ney**. For the original register, set the root to A4 (MIDI 69). This custom eight-note preset repeats at the octave and uses steps 0, 9, 13, 17, 22, 26, 31 and 44 of 53 equal divisions. It leaves existing tuning edits and root choices intact.

## 0.1.20 Hand Studio assignments

Open **Assign any note or chord** and pick a finger or a height lane. Enter a chord such as **F#m7**, or choose notes and enter **C4 E4-12 G4**. Choose **Assign** to keep these pitches when changing the scale or root. A melody lane takes one note. **Use scale** returns the selected assignment to the scale.

## Gamepad Custom · Hybrid (0.1.21 preview)

Gamepad Studio in the desktop workspace and embedded Performance Stage share a pinned Instrument source revision with a new Custom · Hybrid controller profile. A/B/X/Y/LB/RB/LT/RT default to eight independent GM drum strikes, D-pad directions to four live chords, and the analog sticks to pitch bend, modulation, filter and expression. Existing mapping editor allows any button/axis reassignment. Loading factory/imported/personal song presets in Hybrid changes only the four directional chord pads; the drum mappings, stick CC controls, custom sounds, session tempo and MIDI destinations remain. Session save/import/reopen restores Custom.

The 0.1.21 preview combined the Gamepad Custom profile with Hand Studio’s fixed-note and chord editors (PR #652). For the current packaged version, see [Stable download 0.1.26](#stable-download-0126).

## Built-in sounds

Try **Bağlama · şelpe** (Turkish **Şelpe bağlama**) with local audio enabled. In Scale Piano, open **Find a sound**. In Hand Studio, use **Search instruments**. In Pocket Studio, choose **Pad instrument**. In Gamepad Studio, load a chord preset and choose **Built-in note sound** or **Built-in chord sound**.

The desktop windows and Performance Studio use the same local sounds. Scale Piano offers 140 instruments, Hand Studio offers 142, and Pocket and Gamepad each offer 154 including the classic voices and chord textures. Pocket and Gamepad also share 60 percussion sounds and 26 kit tones.

On a Mac, open **Mac instruments**, select **Built-in** or **Both** and pick a **Sound** for the Trackpad, Magic Mouse, Touch Bar or incoming MIDI. The three original waves are still available alongside the Hand Studio instruments. A held note keeps its sound while you change the selection for the next note.

To switch to a new sound from a paired phone, update both the sending Pocket Studio and the desktop receiver. Older receivers accept only sounds they already have.
