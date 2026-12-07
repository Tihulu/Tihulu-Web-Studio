// SPDX-License-Identifier: AGPL-3.0-or-later
import AppKit
import Foundation
import Network

private let protocolName = "tihulu-studio-v1"
private let studioOrigin = "https://tihulu.github.io"
private let linkPort: NWEndpoint.Port = 47631

// Network.framework's WebSocket handshake callback exposes headers and subprotocols,
// but not the request target. Peek at the request line and pass every byte, untouched,
// up to Apple's WebSocket implementation for the HTTP upgrade and all framing.
private final class StudioRoute: NWProtocolFramerImplementation {
    static let label = "Tihulu Studio WebSocket route"
    static let definition = NWProtocolFramer.Definition(implementation: StudioRoute.self)
    private static let requestLine = Array("GET /studio HTTP/1.1\r\n".utf8)

    required init(framer: NWProtocolFramer.Instance) {}
    func start(framer: NWProtocolFramer.Instance) -> NWProtocolFramer.StartResult {
        framer.passThroughOutput()
        return .willMarkReady
    }

    func handleInput(framer: NWProtocolFramer.Instance) -> Int {
        let length = Self.requestLine.count
        var matches: Bool?
        _ = framer.parseInput(minimumIncompleteLength: length, maximumLength: length) { bytes, complete in
            if let bytes, bytes.count >= length {
                matches = bytes.prefix(length).elementsEqual(Self.requestLine)
            } else if complete {
                matches = false
            }
            return 0
        }
        guard let matches else { return length }
        if matches {
            framer.passThroughInput()
            framer.markReady()
        } else {
            framer.markFailed(error: .posix(.EPROTO))
        }
        return 0
    }

    func handleOutput(framer: NWProtocolFramer.Instance, message: NWProtocolFramer.Message,
                      messageLength: Int, isComplete: Bool) {}
    func wakeup(framer: NWProtocolFramer.Instance) {}
    func stop(framer: NWProtocolFramer.Instance) -> Bool { true }
    func cleanup(framer: NWProtocolFramer.Instance) {}
}

private final class TabServer {
    private var listener: NWListener?
    private var connection: NWConnection?
    private var hardware: StudioHardware?
    private var leaseTimer: Timer?
    private var deadline: TimeInterval = 0
    private var inFlight = 0
    private var lastCue: TimeInterval = 0
    private var activity: NSObjectProtocol?
    private var playing = false
    var statusChanged: ((String) -> Void)?

    func listen() throws {
        let tcp = NWProtocolTCP.Options()
        tcp.noDelay = true
        let params = NWParameters(tls: nil, tcp: tcp)
        params.requiredLocalEndpoint = .hostPort(host: "127.0.0.1", port: linkPort)
        let webSocket = NWProtocolWebSocket.Options()
        webSocket.maximumMessageSize = 8192
        webSocket.autoReplyPing = true
        webSocket.setClientRequestHandler(.main) { protocols, headers in
            let origins = headers.filter { $0.name.lowercased() == "origin" }.map { $0.value }
            let accept = protocols.contains(protocolName) && origins == [studioOrigin]
            return NWProtocolWebSocket.Response(status: accept ? .accept : .reject,
                                                subprotocol: accept ? protocolName : nil, additionalHeaders: nil)
        }
        params.defaultProtocolStack.applicationProtocols = [
            webSocket, NWProtocolFramer.Options(definition: StudioRoute.definition)
        ]
        let listener = try NWListener(using: params)
        self.listener = listener
        listener.newConnectionHandler = { [weak self] client in self?.accept(client) }
        listener.stateUpdateHandler = { [weak self] state in
            if case .failed(let error) = state {
                NSLog("Tihulu Trackpad Link listener: %@", error.localizedDescription)
                self?.closeSession()
                self?.statusChanged?("Link unavailable · quit and reopen")
            }
        }
        listener.start(queue: .main)
    }

    private func accept(_ client: NWConnection) {
        guard connection == nil else { client.cancel(); return }
        connection = client
        deadline = ProcessInfo.processInfo.systemUptime + 3
        let timer = Timer(timeInterval: 0.25, repeats: true) { [weak self] _ in
            if let self, ProcessInfo.processInfo.systemUptime >= self.deadline { self.closeSession() }
        }
        leaseTimer = timer
        RunLoop.main.add(timer, forMode: .common)
        client.stateUpdateHandler = { [weak self, weak client] state in
            guard let self, let client, self.connection === client else { return }
            switch state {
            case .ready:
                self.send(["type": "hello", "version": 1])
                self.receive(from: client)
            case .failed, .cancelled:
                self.closeSession()
            default: break
            }
        }
        client.start(queue: .main)
    }

    private func receive(from client: NWConnection) {
        client.receiveMessage { [weak self, weak client] data, context, complete, error in
            guard let self, let client, self.connection === client else { return }
            guard error == nil, complete,
                  let meta = context?.protocolMetadata(definition: NWProtocolWebSocket.definition)
                    as? NWProtocolWebSocket.Metadata,
                  meta.opcode == .text, let data, data.count <= 8192,
                  let object = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
                  let command = object["type"] as? String else {
                self.closeSession()
                return
            }
            self.handle(command, object)
            if self.connection === client { self.receive(from: client) }
        }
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
                hardware = StudioHardware(events: { [weak self] event in
                    if let event = event as? [String: Any] { self?.forward(event) }
                })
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
        guard let client = connection else { return }
        // Stop a stalled consumer rather than replay stale notes, release edges, or motor commands.
        guard inFlight < 64 else { closeSession(); return }
        guard let data = try? JSONSerialization.data(withJSONObject: event) else { return }
        inFlight += 1
        let meta = NWProtocolWebSocket.Metadata(opcode: .text)
        let context = NWConnection.ContentContext(identifier: "studio", metadata: [meta])
        client.send(content: data, contentContext: context, isComplete: true,
                    completion: .contentProcessed { [weak self, weak client] error in
            guard let self, let client, self.connection === client else { return }
            self.inFlight -= 1
            if error != nil { self.closeSession() }
        })
    }

    func closeSession() {
        let client = connection
        connection = nil
        playing = false
        leaseTimer?.invalidate()
        leaseTimer = nil
        hardware?.mute()
        hardware?.stop()
        hardware = nil
        if let activity { ProcessInfo.processInfo.endActivity(activity) }
        activity = nil
        inFlight = 0
        client?.cancel()
        statusChanged?("Waiting for Tihulu")
    }

    func shutdown() {
        listener?.cancel()
        listener = nil
        closeSession()
    }
}

@main
private final class TrackpadLink: NSObject, NSApplicationDelegate {
    private let server = TabServer()
    private var item: NSStatusItem?
    private var signalSources: [DispatchSourceSignal] = []

    static func main() {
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
