# SPDX-License-Identifier: AGPL-3.0-or-later
"""Extend the desktop copy of the shared motor mixer with one speech slot."""
from pathlib import Path
import sys

root = Path(sys.argv[1])
def insert(file, anchor, extra):
    path = root / file
    text = path.read_text()
    if text.count(anchor) != 1:
        raise SystemExit('Review speech mixer at ' + anchor)
    path.write_text(text.replace(anchor, extra + anchor))

insert('HapticMixer.swift', '    @objc func clear() {', '''
    private var speech: Hit?
''')
insert('HapticMixer.swift', 'voices.removeAll(); order.removeAll();', 'speech = nil; ')
insert('HapticMixer.swift', '        if notes.isEmpty {', '''
        if command["kind"] as? String == "speech" {
            speech = nil
            guard owner == "tactile:speech", !notes.isEmpty,
                  notes.count <= 12, notes.count % 2 == 0,
                  let level = (command["gain"] as? NSNumber)?.doubleValue,
                  level.isFinite, (0...1).contains(level) else { return }
            var tones: [HapticTone] = []
            for i in stride(from: 0, to: notes.count, by: 2) {
                let pitch = notes[i].doubleValue, weight = notes[i+1].doubleValue
                guard pitch.isFinite, (0...127).contains(pitch),
                      weight.isFinite, (0...1).contains(weight) else { return }
                tones.append(.init(frequencyHz: 440 * pow(2, (pitch - 69) / 12), amplitude: weight))
            }
            let frame = HapticFrame(tones: tones, durationMS: 18, level: level)
            if case let .frame(f) = HapticActuationAdmission.prepare(frame, masterLevel: 1) {
                speech = Hit(frame: f, start: ProcessInfo.processInfo.systemUptime)
            }
            return
        }
''')
insert('HapticMixer.swift', '        guard let mixed = DrumHapticMixer.mix(frames),', '''
        // A stalled renderer cannot turn a syllable into a held tone.
        if let current = speech {
            if now - current.start <= 0.055 { frames.insert(current.frame, at: 0) }
            else { speech = nil }
        }
''')
insert('haptic-test.swift', '        voice("a",[69]);', '''
        func speak(_ weighted: [Double]) {
            mixer.update(["kind":"speech", "owner":"tactile:speech",
                          "notes":weighted, "gain":0.6, "velocity":127] as NSDictionary)
        }
        speak([69,0.75,81,0.25])
        let spoken = tones()
        precondition(spoken.count == 2)
        precondition(abs(((spoken[0]["Amplitude"] as? NSNumber)?.doubleValue ?? 0) - 0.75) < 0.001)
        speak([])
        precondition(tones().isEmpty)
        speak([69,1])
        Thread.sleep(forTimeInterval:0.1)
        precondition(tones().isEmpty)
        speak([69,1])
        mixer.clear()
        precondition(tones().isEmpty)
        print("Speech formant weights, release, panic and stale-frame expiry passed.")
''')
