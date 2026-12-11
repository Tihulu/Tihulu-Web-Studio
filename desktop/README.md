# Tihulu Desktop Studio

Play the six Tihulu instruments together on macOS, Windows or Linux. Open Gamepad Studio, Hand Studio, Air Drums, Scale Piano or Pocket Studio in separate windows, or use Performance Studio for an embedded stage. The application bundles the instruments, camera tracking model and synthesis code. The companion phone browser opens the public Pocket Studio.

## Play a session

1. Open **Gamepad Studio** and select **Start playing**. Press a button on each controller to assign its player slot.
2. Open **Hand Studio** and start the camera. Open **Scale Piano**, connect the USB keyboard, select a scale and choose built-in sound or MIDI. Use distinct MIDI ports or non-overlapping channel groups for instruments that issue independent notes or pitch bends.
3. In the launcher, **Arrange windows** tiles the open Electron tools. Pin an individual window, save a layout, and restore its windows on a different display. Restoring opens missing tools while preserving any additional live performances. Mac instruments and Dictation share one Electron window on macOS. You can pin or tile it like any other studio.
4. The workspace starts in English. Its language selector remembers English, Türkçe or Deutsch. German covers the desktop controls and core instrument controls. Some pre-existing repertoire, tips and advanced controls retain their source language.

## Xbox, MIDI and DAWs

In Gamepad Studio, select a drummer and choose a drum kit to assign the controller buttons and internal sound together. The ten factory layouts include Bossa nova and Turkish darbuka. Each player can save a named layout, choose a different kit tone, or follow the drum sequencer’s style. MIDI output uses the assigned note numbers on the selected channel.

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

In Hand Studio, choose **This device · synth** as the output. Open **Sound bank** or type in **Search instruments** to explore 52 sounds in 11 families. Search works with Turkish or English names and accepts unaccented spelling. Try **Kanun**, **Bağlama**, **Ney**, **Oud**, electric piano or a string ensemble. Choose **Finger chords**, load a song and press **Preview chord** to hear the voicing without starting the camera.

The sounds are synthesized locally and work offline. You can switch sounds as you play. Held notes finish with their original sound, and new attacks use the new one. Each chord note keeps its own tuning. The latest sound and the kit selected in **Accompaniment → Drum kit** survive reopening Hand Studio. For MIDI output, choose the instrument on the receiving device or DAW track.

## Air Drums

**Kit sound** offers 20 kits, including jazz brushes, rock, analog 808, darbuka, davul and spoons, bendir, samba and cajón. The selection applies to the camera, quick pads and phone controls in Air Drums. In **Edit kit**, choose any of 80 percussion sounds for a piece or lane. A named kit remembers the sound assignments with the layout and mixer. Hand Studio's accompaniment uses the same kit library and has its own selection.

Open **Air Drums**, enable sound and start the pen camera. For thin or reflective pens, use **Mark both pens** to identify each free tip and its shaft. The numbered readouts show whether each tip is tracked, briefly obscured or being searched for. A predicted cursor cannot trigger a hit. For repeated hits, make a small downstroke, lift and strike again. The camera frame rate and tracking time describe image processing; they do not measure audio latency.

Choose **Drum kit → Edit kit** to move, resize, add and voice pieces. **Arrange pieces** offers standard, compact, left-handed and grid layouts. Swap two positions, reset one piece, or undo and redo completed edits. Each piece has a level and mute control. **Drum output → Feel & dynamics** applies a natural, light-touch, wide-dynamic or fixed-strength response to both the synth and MIDI, followed by the piece level.

Use **My kits & files** to retain up to 24 named kits. Loading a kit enters silent edit mode; choose **Play kit** when ready. Export and import a kit file to transfer its layout, sounds and mixer settings between the website, desktop app and Hand Studio FX. Camera calibration and MIDI destinations remain specific to each instance. Existing unnamed kits continue to load.

The paired phone player in the Mac hardware module uses the same Air Stick detector as the bundled instrument. **Natural rebound** accepts a measured return followed by a fresh strike; **Quiet reset** keeps the separate-hit behavior. The native connection retains its acknowledgement, expiry and minimum strike interval. Camera visibility, sensor cadence and physical MIDI/audio timing still need checking on the actual device.

## Mac hardware and dictation

Choose **Mac instruments** in the launcher. Desktop Studio 0.1.13 opens six views inside one Electron window. Its driver runs without a window and communicates through private pipes. No additional installation or Swift editor is required.

1. Try **Play a note** with the built-in sound. Choose **Start hardware** to enable physical input, MIDI and optional vibration. Space toggles capture outside controls. Escape releases notes, resets controllers, silences haptics and stops capture in this window.
2. Use Trackpad or Magic Mouse independently. Choose scale keys, fretless, a 4×4 drum kit, pitch, vibrato, expression or sustain. Keys cover one octave. Drums use channel 10. Fretless uses separate channels for each touch. Set the receiving synth to all channels with ±2 semitone bend range. The pointer stays available.
3. **MIDI & haptics** lets you select a MIDI source and destination. For a DAW instrument choose MIDI or Both and receive **Tihulu Mac Studio**. For a DAW return select **Tihulu Haptic In** as the input, send MIDI notes to this destination, then enable **Feel notes**. To feel a keyboard, select its input directly. Input is never passed back to output. Switch to MIDI only for silent haptic monitoring. Select background MIDI monitoring before focusing your DAW. Physical gestures release on blur.
4. Assign the lid pedal and calibrate both angles or use the manual slider. Touch Bar offers eight timed keys, expression and sustain lock. On-screen keys can be held. Physical lid, multitouch and haptic support depend on the Mac and system version. A generic pulse is used when pitched haptics are unavailable but standard feedback is detected.
5. **Dictation** uses the same panel on Mac. Apple Speech requires the on-device language and microphone and speech permissions. Whisper.cpp is optional. Type or record a phrase, open Lyric cues and optionally advance words with MIDI note-ons. Word vibration sends a short pulse only. Text, audio and transcripts are never sent to the hardware bridge. Windows and Linux retain the dedicated Dictation window. See [dictation setup](dictation/README.md).

The original native editor is retained in the distribution for compatibility checks and its Bluetooth MIDI configuration mode. The Mac instruments and Dictation actions use the new Electron interface. The new surface includes four scales and three synth timbres. Use the separate Scale Piano instrument for the full sound and tuning library.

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
