// SPDX-License-Identifier: AGPL-3.0-or-later
import AppKit
import Darwin
import Foundation

// The network process validates the HTTP upgrade, origin and protocol. Hardware
// lives on the AppKit main thread. Session IDs keep events from a previous tab
// out of a newly connected instrument, including writes already in the pipe.
private final class TabServer {
    private var child: Process?
    private var writer: FileHandle?
    private let writes = DispatchQueue(label: "studio.link.write")
    private var session: UInt64?
    private var hardware: StudioHardware?
    private var leaseTimer: Timer?
    private var deadline: TimeInterval = 0
    private var inFlight = 0
    private var lastCue: TimeInterval = 0
    private var activity: NSObjectProtocol?
    private var playing = false
    var statusChanged: ((String) -> Void)?

    func listen() throws {
        let process = Process()
        process.executableURL = Bundle.main.bundleURL.appendingPathComponent("Contents/Helpers/TihuluTabSocket")
        let input = Pipe(), output = Pipe()
        process.standardInput = input
        process.standardOutput = output
        process.standardError = FileHandle.standardError
        try process.run()
        child = process
        writer = input.fileHandleForWriting
        let reader = output.fileHandleForReading
        DispatchQueue.global(qos: .userInitiated).async { [weak self] in
            var pending = Data()
            while true {
                let next = reader.availableData
                if next.isEmpty { break }
                pending.append(next)
                while let newline = pending.firstIndex(of: 10) {
                    let line = Data(pending[..<newline])
                    pending.removeSubrange(...newline)
                    DispatchQueue.main.async { [weak self] in self?.receive(line) }
                }
                if pending.count > 65536 { break }
            }
            DispatchQueue.main.async { [weak self] in
                guard let self, self.child === process else { return }
                self.shutdown()
                self.statusChanged?("Link unavailable · quit and reopen")
            }
        }
    }

    private func receive(_ line: Data) {
        guard let packet = try? JSONSerialization.jsonObject(with: line) as? [String: Any],
              let id = packet["session"] as? UInt64 else { return }
        if let link = packet["link"] as? String {
            if link == "open" {
                if session != nil { closeSession() }
                session = id
                deadline = ProcessInfo.processInfo.systemUptime + 3
                let timer = Timer(timeInterval: 0.25, repeats: true) { [weak self] _ in
                    if let self, ProcessInfo.processInfo.systemUptime >= self.deadline { self.closeSession() }
                }
                leaseTimer = timer
                RunLoop.main.add(timer, forMode: .common)
                send(["type": "hello", "version": 1])
            } else if link == "closed" && session == id {
                closeSession(notifySocket: false)
            }
            return
        }
        guard session == id, let command = packet["command"] as? [String: Any],
              let type = command["type"] as? String else { return }
        handle(type, command)
    }

    private func handle(_ command: String, _ object: [String: Any]) {
        switch command {
        case "ping":
            deadline = ProcessInfo.processInfo.systemUptime + 3
            send(["type": "pong"])
        case "start":
            if !playing {
                playing = true
                activity = ProcessInfo.processInfo.beginActivity(options: .userInitiatedAllowingIdleSystemSleep,
                                                                 reason: "Playing the Tihulu instrument")
                if hardware == nil {
                    hardware = StudioHardware(events: { [weak self] event in
                        if let event = event as? [String: Any] { self?.forward(event) }
                    })
                }
                hardware?.setHapticGain(0.35)
                hardware?.startSurfacesOnly()
                statusChanged?("Connected to Tihulu")
            }
            // Also acknowledges Start on Macs without supported hardware.
            if let devices = hardware?.devices() as? [String: Any] { forward(devices) }
        case "stop":
            closeSession()
        case "panic":
            hardware?.mute()
        case "haptic" where playing:
            // A background application cannot rely on AppKit's foreground haptic performer.
            // Pick a short existing mixer envelope, addressed to the same motor as the notes.
            let now = ProcessInfo.processInfo.systemUptime
            let cueNotes = ["generic": 37, "alignment": 44, "levelChange": 39]
            if now - lastCue >= 0.045, let pattern = object["pattern"] as? String, let note = cueNotes[pattern] {
                lastCue = now
                hardware?.tone(["owner": "tab:cue", "kind": "drum", "notes": [note], "velocity": 110, "gain": 1])
            }
        case "hapticTone" where playing:
            // HapticMixer validates note range, finite gain, velocity and maximum voice count.
            if let kind = object["kind"] as? String, ["note","drum"].contains(kind),
               let owner = object["owner"] as? String, (1...160).contains(owner.utf8.count),
               let notes = object["notes"] as? [NSNumber], notes.count <= 32 {
                hardware?.tone(object)
            }
        case "hapticGain" where playing:
            if let gain = object["value"] as? Double, (0...1).contains(gain) { hardware?.setHapticGain(gain) }
        default: break
        }
    }

    private func forward(_ event: [String: Any]) {
        guard playing, let type = event["type"] as? String else { return }
        switch type {
        case "devices":
            var capabilities: [String: Any] = ["type": "devices"]
            for key in ["trackpad", "mouse", "haptics", "musicalHaptics"] {
                capabilities[key] = event[key] as? Bool ?? false
            }
            // Both taps and notes use the directly addressed actuator in the background.
            capabilities["haptics"] = capabilities["musicalHaptics"]
            send(capabilities)
        case "contacts", "status": send(event)
        default: break
        }
    }

    private func send(_ event: [String: Any]) {
        guard let id = session else { return }
        guard inFlight < 64 else { closeSession(); return }
        writePacket(["session": id, "event": event], sessionID: id)
    }

    private func writePacket(_ packet: [String: Any], sessionID: UInt64) {
        guard let sink = writer, var data = try? JSONSerialization.data(withJSONObject: packet) else { return }
        data.append(10)
        inFlight += 1
        let line = data
        writes.async { [weak self] in
            do {
                try sink.write(contentsOf: line)
                DispatchQueue.main.async { [weak self] in
                    if self?.session == sessionID { self?.inFlight -= 1 }
                }
            } catch {
                DispatchQueue.main.async { [weak self] in
                    if self?.session == sessionID { self?.closeSession(notifySocket: false) }
                }
            }
        }
    }

    func closeSession(notifySocket: Bool = true) {
        if let id = session, notifySocket { writePacket(["session": id, "link": "close"], sessionID: id) }
        session = nil
        playing = false
        leaseTimer?.invalidate()
        leaseTimer = nil
        hardware?.mute()
        hardware?.stop()
        if let activity { ProcessInfo.processInfo.endActivity(activity) }
        activity = nil
        inFlight = 0
        statusChanged?("Waiting for Tihulu")
    }

    func shutdown() {
        closeSession(notifySocket: false)
        if let writer {
            writes.async { try? writer.close() }
        }
        writer = nil
        if let child, child.isRunning { child.terminate() }
        child = nil
    }
}

@main
private final class TrackpadLink: NSObject, NSApplicationDelegate {
    private let server = TabServer()
    private var item: NSStatusItem?
    private var signalSources: [DispatchSourceSignal] = []

    static func main() {
        signal(SIGPIPE, SIG_IGN)
        let app = NSApplication.shared
        app.setActivationPolicy(.accessory)
        let delegate = TrackpadLink()
        app.delegate = delegate
        withExtendedLifetime(delegate) { app.run() }
    }

    func applicationDidFinishLaunching(_ notification: Notification) {
        let item = NSStatusBar.system.statusItem(withLength: NSStatusItem.variableLength)
        self.item = item
        item.button?.title = "Tihulu"
        item.button?.toolTip = "Tihulu Trackpad Link"
        let menu = NSMenu()
        let status = menu.addItem(withTitle: "Waiting for Tihulu", action: nil, keyEquivalent: "")
        menu.addItem(.separator())
        menu.addItem(withTitle: "Quit Trackpad Link", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
        item.menu = menu
        server.statusChanged = { text in DispatchQueue.main.async { status.title = text } }
        let center = NSWorkspace.shared.notificationCenter
        for name in [NSWorkspace.willSleepNotification, NSWorkspace.sessionDidResignActiveNotification] {
            center.addObserver(self, selector: #selector(releaseSession(_:)), name: name, object: nil)
        }
        for signum in [SIGINT, SIGTERM] {
            signal(signum, SIG_IGN)
            let source = DispatchSource.makeSignalSource(signal: signum, queue: .main)
            source.setEventHandler { NSApp.terminate(nil) }
            source.resume()
            signalSources.append(source)
        }
        do { try server.listen() }
        catch {
            NSLog("Tihulu Trackpad Link could not start: %@", error.localizedDescription)
            status.title = "Link unavailable · quit and reopen"
        }
    }

    @objc private func releaseSession(_ notification: Notification) { server.closeSession() }
    func applicationWillTerminate(_ notification: Notification) {
        server.shutdown()
        NSWorkspace.shared.notificationCenter.removeObserver(self)
        for source in signalSources { source.cancel() }
    }
}
