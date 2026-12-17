// SPDX-License-Identifier: AGPL-3.0-or-later
import Foundation
import AVFoundation
import NoSpeakerCore
import NoSpeakerMac

// This executable cannot open or drive a trackpad. Only the Electron surface
// host owns the motor. Speech stays in memory and never goes to a speaker.
@main
struct Tactile {
    struct Response: Encodable, Sendable {
        var frames: [[Double]] = []
        var error: String? = nil
    }

    static func pack(_ events: [ScheduledHapticEvent]) -> Response {
        var frames = [[Double]]()
        for event in events {
            guard event.time.isFinite, event.time >= 0, event.time <= 90, frames.count < 10000 else {
                return Response(error: "length")
            }
            guard case let .frame(safe) = HapticActuationAdmission.prepare(event.frame, masterLevel: 1) else { continue }
            // Milliseconds from start, duration, amplitude, then weighted
            // frequency pairs. Fractional MIDI is a lossless log-Hz transport.
            var row = [event.time * 1000, safe.durationMS, safe.level]
            for tone in safe.tones {
                row.append(69 + 12 * log2(tone.frequencyHz / 440))
                row.append(tone.amplitude)
            }
            frames.append(row)
        }
        guard !frames.isEmpty else { return Response(error: "empty") }
        return Response(frames: frames.sorted { $0[0] < $1[0] })
    }

    static func run() -> Response {
        let args = CommandLine.arguments
        guard args.count == 2 else { return Response(error: "invalid") }
        if args[1] == "--self-test" {
            return pack([ScheduledHapticEvent(time: 0.1, frame: HapticFrame(
                tones: [HapticTone(frequencyHz: 440, amplitude: 0.7), HapticTone(frequencyHz: 880, amplitude: 0.3)],
                durationMS: 16, level: 0.6))])
        }
        let languages = ["tr": "tr-TR", "en": "en-US", "de": "de-DE"]
        guard let locale = languages[args[1]],
              let data = try? FileHandle.standardInput.readToEnd(),
              !data.isEmpty, data.count <= 4096, let text = String(data: data, encoding: .utf8)
        else { return Response(error: "invalid") }

        // Never silently render the wrong language or use third-party
        // synthesizers. The original service selects AVSpeech's PCM backend.
        let choices = AVSpeechSynthesisVoice.speechVoices().filter {
            $0.identifier.hasPrefix("com.apple.") &&
            $0.language.replacingOccurrences(of: "_", with: "-").lowercased().hasPrefix(args[1] + "-")
        }
        let exact = choices.filter { $0.language == locale }
        guard let voice = exact.first(where: { $0.quality == .default }) ?? exact.first ?? choices.first else {
            return Response(error: "voice")
        }
        do {
            return pack(try VoiceHapticService.render(text: text, voice: "av:" + voice.identifier))
        } catch {
            return Response(error: "failed")
        }
    }

    static func main() async {
        // Keep the main queue free for AVFoundation callbacks.
        let result = await Task.detached(priority: .userInitiated) { run() }.value
        if let data = try? JSONEncoder().encode(result) {
            FileHandle.standardOutput.write(data)
        }
    }
}
