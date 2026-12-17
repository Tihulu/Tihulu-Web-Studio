"""Update displayed DAW wording in the pinned native editor, preserving its IDs."""

from pathlib import Path
import sys


def prepare(studio):
    sources = Path(studio) / "Sources"
    replacements = {
        "NoSpeakerCore/HapticTypes.swift": [
            ('        case .mapping: "Play Setup"',
             '        case .mapping: "Play Setup"\n        case .midi: "MIDI / DAW"', 1),
        ],
        "NoSpeakerCore/QuickWorkspace.swift": [
            ('    public var id: String { rawValue }',
             '    public var id: String { rawValue }\n'
             '    public var displayTitle: String { self == .logic ? "DAW Instrument" : rawValue }', 1),
        ],
        "NoSpeakerCore/MusicianQuickStart.swift": [
            ("Mac camera → Logic notes", "Mac camera → DAW notes", 1),
            ("Mac camera → Logic keyboard Helper", "Mac camera → DAW keyboard Helper", 1),
            ("Phone or tablet → Logic over LAN", "Phone or tablet → DAW over LAN", 1),
            ("In Logic, arm a software instrument", "In your DAW, arm a software instrument", 1),
            ("Arm one Logic software instrument with MIDI In Port set to All so it receives both sources.",
             "Enable both MIDI inputs on one DAW instrument track so it receives the keyboard and camera controls.", 1),
        ],
        "NoSpeakerStudio/ContentView.swift": [
            ("template.rawValue", "template.displayTitle", 4),
            ('launch("Logic / DAW Setup"', 'launch("DAW Setup"', 1),
            ('GroupBox("Logic Pro / DAW MIDI Out")', 'GroupBox("DAW MIDI Out")', 1),
            ("Logic MIDI Input:", "DAW MIDI Input:", 1),
            ("In Logic Pro, use a drum instrument/kit", "In your DAW, use a drum instrument/kit", 1),
            ("receiver bend range set in Logic.", "receiver bend range set in your DAW.", 1),
            ('title: "MIDI / Logic Pro"', 'title: "MIDI / DAW"', 1),
            ("CoreMIDI / Logic Pro bridge", "CoreMIDI / DAW bridge", 1),
            ("MIDI / Logic", "MIDI / DAW", 2),
            ("Route a Logic Pro, Ableton Live, hardware keyboard or other MIDI source here",
             "Route your DAW, hardware keyboard or other MIDI source here", 1),
            ("load a compatible drum kit in Logic Pro", "load a compatible drum kit in your DAW", 1),
            ("local playing or Logic MIDI.", "local playing or DAW MIDI.", 1),
        ],
        "NoSpeakerStudio/KeyboardScaleInputPanel.swift": [
            (r"In Logic, set MIDI Input to \(port), and MIDI In Channel and MIDI Out Channel to All (not Round Robin). Select only this input to avoid doubled notes.",
             r"In your DAW, select \(port) as the track’s only MIDI input and preserve incoming MIDI channels. In Logic, set MIDI In Channel and MIDI Out Channel to All (not Round Robin).", 1),
        ],
        "NoSpeakerStudio/PerformanceGroupEditorView.swift": [
            ("In Logic Pro select the exact port", "In your DAW select the exact port", 1),
        ],
        "NoSpeakerStudio/AirHandsHelperPanel.swift": [
            ("send gestures to Logic,", "send gestures to your DAW,", 1),
        ],
        "NoSpeakerStudio/PerformanceStudioWindow.swift": [
            ("using Gamepad Studio or Logic.", "using Gamepad Studio or your DAW.", 1),
        ],
        "NoSpeakerStudio/StudioController.swift": [
            ("Open MIDI / Logic and choose", "Open MIDI / DAW and choose", 1),
        ],
        "NoSpeakerMac/RemoteLoopbackPageServer.swift": [
            ("send notes or Helper to Logic through the Mac", "send notes or Helper to your DAW through the Mac", 1),
            ("send camera MIDI to Logic,", "send camera MIDI to your DAW,", 1),
            ("Mac camera → Logic notes", "Mac camera → DAW notes", 1),
            ("Mac camera → Logic keyboard Helper", "Mac camera → DAW keyboard Helper", 1),
            ("Choose Use Logic Pro Virtual In for Logic, or find a MIDI destination for another instrument.",
             "Choose your DAW’s MIDI destination. For Logic, choose Use Logic Pro Virtual In.", 1),
            ("To play a Logic instrument, choose Use Logic Pro Virtual In.",
             "To play a DAW instrument, choose its MIDI destination.", 1),
            ("In Logic, select All as the instrument track’s MIDI input.",
             "In your DAW, enable both keyboard and camera MIDI inputs on the same instrument track.", 1),
            ("In Logic, record-enable a software instrument", "In your DAW, record-enable a software instrument", 1),
            ("record-enabled Logic software instrument track", "record-enabled DAW instrument track", 1),
            ("For a separate keyboard, set the Logic instrument track’s MIDI In Port to All",
             "For a separate keyboard, enable both MIDI inputs on the DAW instrument track", 1),
        ],
    }
    prepared = {}
    for name, changes in replacements.items():
        path = sources / name
        text = path.read_text(encoding="utf-8")
        for old, new, count in changes:
            # The paired Air Stick templates supplied by newer Air Drums
            # revisions can already contain the approved DAW wording.
            if (name == "NoSpeakerMac/RemoteLoopbackPageServer.swift"
                    and old not in text and text.count(new) == count):
                continue
            if text.count(old) != count:
                raise ValueError(f"Review native DAW wording for pinned source: {name}: {old}")
            text = text.replace(old, new)
        prepared[path] = text

    # Validate the full overlay before updating any source file. Native preset
    # raw values, CoreMIDI port names and Logic-specific receiver code stay intact.
    for path, text in prepared.items():
        path.write_text(text, encoding="utf-8")


if __name__ == "__main__":
    prepare(sys.argv[1])
