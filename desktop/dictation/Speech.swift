import Foundation
import Speech
import Darwin

// Only fixed JSON error codes cross the app boundary. The Electron window owns
// microphone capture; the helper recognizes the completed local WAV file.
func finish(_ payload: [String: String]) -> Never {
    if let data = try? JSONSerialization.data(withJSONObject: payload) {
        FileHandle.standardOutput.write(data)
    }
    exit(0)
}

guard CommandLine.arguments.count == 3 else { finish(["error": "failed"]) }
let locale = Locale(identifier: CommandLine.arguments[1])
let url = URL(fileURLWithPath: CommandLine.arguments[2])
var recognitionTask: SFSpeechRecognitionTask?
var recognizer: SFSpeechRecognizer?
SFSpeechRecognizer.requestAuthorization { status in
    DispatchQueue.main.async {
        guard status == .authorized else { finish(["error": "denied"]) }
        recognizer = SFSpeechRecognizer(locale: locale)
        guard let recognizer = recognizer else { finish(["error": "offlineUnavailable"]) }
        guard recognizer.supportsOnDeviceRecognition else { finish(["error": "offlineUnavailable"]) }
        guard recognizer.isAvailable else { finish(["error": "unavailable"]) }
        let request = SFSpeechURLRecognitionRequest(url: url)
        request.requiresOnDeviceRecognition = true
        request.shouldReportPartialResults = false
        request.taskHint = .dictation
        recognitionTask = recognizer.recognitionTask(with: request) { result, error in
            if let result = result, result.isFinal {
                finish(["text": result.bestTranscription.formattedString])
            }
            if let error = error as NSError? {
                finish(["error": error.code == 1110 ? "noSpeech" : "failed"])
            }
        }
    }
}
RunLoop.main.run()
