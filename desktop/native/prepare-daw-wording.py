"""Update displayed DAW wording in the pinned native editor, preserving its IDs."""

from pathlib import Path
import sys


def prepare(studio):
    sources = Path(studio) / "Sources"
    # The editor now supplies its own DAW labels. The older paired Air Stick
    # templates are copied in after the editor, so only they still need a patch.
    for name, marker in (
        ("NoSpeakerCore/HapticTypes.swift", 'case .midi: "MIDI / DAW"'),
        ("NoSpeakerCore/QuickWorkspace.swift", 'self == .logic ? "DAW Instrument" : rawValue'),
        ("NoSpeakerStudio/ContentView.swift", 'GroupBox("DAW MIDI Out")'),
    ):
        if (sources / name).read_text(encoding="utf-8").count(marker) != 1:
            raise ValueError(f"Review native DAW label from the editor: {name}: {marker}")
    replacements = {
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
