// SPDX-License-Identifier: AGPL-3.0-or-later
import AppKit
import SwiftUI
import NoSpeakerCore
import NoSpeakerMac

private struct MacStudioTuningCatalogSnapshot: Encodable {
    let worldCount: Int
    let regions: [String]
    let catalog: [HandStudioScale]
}

/// A read-only view of the same compiled data used by the native World picker.
/// The caller owns the returned NSData reference and must release it once.
@_cdecl("tihulu_mac_copy_tuning_catalog_json")
public func tihuluCopyTuningCatalogJSON() -> UnsafeMutableRawPointer? {
    let snapshot = MacStudioTuningCatalogSnapshot(
        worldCount: WorldTuningLibrary.presets.count,
        regions: WorldTuningPreset.Region.allCases.map(\.rawValue),
        catalog: HandStudioScale.nativeCatalog)
    guard let data = try? JSONEncoder().encode(snapshot) else { return nil }
    return Unmanaged.passRetained(data as NSData).toOpaque()
}

/// Expose the compiled Swift patches, independently of the JSON in Resources.
/// The caller owns one retained NSData reference, as with the tuning snapshot.
@_cdecl("tihulu_mac_copy_scale_sounds_json")
public func tihuluCopyScaleSoundsJSON() -> UnsafeMutableRawPointer? {
    let groups = ScaleSoundBank.groups.map { group -> [String: Any] in
        ["id": group.id, "name": ["en": group.englishName, "tr": group.turkishName]]
    }
    let presets = ScaleSoundBank.patches.map { patch -> [String: Any] in
        let bank: Any = patch.sampleBank.map { $0 as Any } ?? NSNull()
        return [
            "id": patch.id, "group": patch.group,
            "name": ["en": patch.englishName, "tr": patch.turkishName],
            "kind": patch.kind.rawValue, "sampleBank": bank,
            "partials": patch.partials, "ratios": patch.ratios, "adsr": patch.adsr,
            "cutoff": patch.cutoff, "pair": patch.pair, "noise": patch.noise,
            "air": patch.air, "naturalDecay": patch.naturalDecay,
            "brightnessDecay": patch.brightnessDecay, "gain": patch.gain
        ]
    }
    let samples = ScaleSoundBank.samples.mapValues { references in
        references.map { sample -> [String: Any] in ["file": sample.file, "midi": sample.midi] }
    }
    let catalog: [String: Any] = ["schema": 1, "groups": groups, "presets": presets, "sampleBanks": samples]
    guard let data = try? JSONSerialization.data(withJSONObject: catalog) else { return nil }
    return Unmanaged.passRetained(data as NSData).toOpaque()
}

/// This adapter is compiled in the original NoSpeakerStudio module. Its controller,
/// instrument views, Touch Bar, MIDI routing and sensors are the pinned Mac implementation.
@MainActor
final class MacStudioDeviceEditor: NSObject, NSWindowDelegate {
    static let shared = MacStudioDeviceEditor()
    static var initialMode: StudioMode? = .touch
    static var initialSurface: TouchSurfaceSelection = .trackpad
    static var initialTiltPanel: TiltPanel?
    enum TiltPanel: String { case lid, touchBar }
    private var window: NSWindow?
    private var routesWindow: NSWindow?
    private var controller: StudioController?
    private var navigation: StudioNavigation?
    private var keyMonitor: Any?

    func open(section: Int32) -> Bool {
        guard (0...4).contains(section) else { return false }
        close()
        Self.initialMode = section == 2 ? .midiHelper : section >= 3 ? .touchBar : .touch
        Self.initialSurface = section == 1 ? .magicMouse : .trackpad
        switch section {
        case 3: Self.initialTiltPanel = .lid
        case 4: Self.initialTiltPanel = .touchBar
        default: Self.initialTiltPanel = nil
        }
        let studio = StudioController()
        let navigation = StudioNavigation()
        navigation.selection = Self.initialMode
        let view = StudioViewportController(studio: studio, navigation: navigation,
                                            openRoutesWindow: { [weak self] in self?.openRoutesWindow() },
                                            showMainWindow: { [weak self] in self?.showMainWindow() })
        let editor = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 1120, height: 760),
                              styleMask: [.titled, .closable, .miniaturizable, .resizable],
                              backing: .buffered, defer: false)
        editor.title = "Tihulu Instrument"
        editor.setContentSize(NSSize(width: 1120, height: 760))
        editor.minSize = NSSize(width: 900, height: 560)
        editor.isReleasedWhenClosed = false
        editor.delegate = self
        controller = studio
        self.navigation = navigation
        window = editor
        editor.contentViewController = view
        editor.center()
        editor.makeKeyAndOrderFront(nil)
        keyMonitor = NSEvent.addLocalMonitorForEvents(matching: .keyDown) { [weak self, weak studio] event in
            guard let self, let eventWindow = event.window else { return event }
            let ownsInstrumentWindow = self.navigation.map { navigation in
                navigation.studioWindows.openRooms.contains { room in
                    navigation.studioWindows.window(for: room) === eventWindow
                }
            } ?? false
            guard eventWindow === self.window || eventWindow === self.routesWindow || ownsInstrumentWindow else { return event }
            if event.keyCode == 53 { studio?.panicStop(); return nil }
            if event.modifierFlags.contains(.command), event.charactersIgnoringModifiers == "." {
                studio?.stopPlayback()
                return nil
            }
            return event
        }
        studio.installTouchBar(force: true)
        return true
    }

    private func showMainWindow() {
        guard let window else { return }
        if window.isMiniaturized { window.deminiaturize(nil) }
        window.makeKeyAndOrderFront(nil)
    }

    private func openRoutesWindow() {
        if let routesWindow {
            if routesWindow.isMiniaturized { routesWindow.deminiaturize(nil) }
            routesWindow.makeKeyAndOrderFront(nil)
            return
        }
        guard let controller, let navigation else { return }
        let content = MacStudioRoutesView(studio: controller, navigation: navigation,
                                          showMain: { [weak self] in self?.showMainWindow() })
        let routes = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 640, height: 580),
                              styleMask: [.titled, .closable, .miniaturizable, .resizable],
                              backing: .buffered, defer: false)
        routes.title = macStudioText("Live Routes", language: UserDefaults.standard.string(forKey: "macStudioLanguage") ?? "en")
        routes.contentMinSize = NSSize(width: 500, height: 380)
        routes.isReleasedWhenClosed = false
        routes.delegate = self
        routes.contentViewController = NSHostingController(rootView: content)
        routesWindow = routes
        routes.center()
        routes.makeKeyAndOrderFront(nil)
    }

    func close() { window?.close() }
    func windowWillClose(_ notification: Notification) {
        guard let closing = notification.object as? NSWindow else { return }
        if closing === routesWindow {
            routesWindow?.contentViewController = nil
            routesWindow = nil
            return
        }
        guard closing === window else { return }
        if let keyMonitor { NSEvent.removeMonitor(keyMonitor) }
        keyMonitor = nil
        controller?.panicStop()
        if let navigation {
            for room in Array(navigation.studioWindows.openRooms) {
                navigation.studioWindows.window(for: room)?.close()
            }
        }
        routesWindow?.close()
        window?.contentViewController = nil
        controller = nil
        navigation = nil
        window = nil
        NSApp.touchBar = nil
    }

    /// Exercise the distributed adapter through AppKit without arming an input.
    /// The command-line inspection gate also disables StudioController startup hardware.
    func verifyDetachedWindowShortcuts() -> Bool {
        guard CommandLine.arguments.contains("--verify-mac-studio-editors") else { return false }
        guard open(section: 0), let studio = controller, let navigation, studio.uiInspection else { return false }
        defer { close() }
        navigation.studioWindows.open(.scale, studio: studio, navigation: navigation,
                                      showMain: { [weak self] in self?.showMainWindow() })
        guard let child = navigation.studioWindows.window(for: .scale) else { return false }
        child.makeKeyAndOrderFront(nil)
        child.makeMain()
        child.contentView?.layoutSubtreeIfNeeded()

        @MainActor func sendKey(to target: NSWindow, code: UInt16, characters: String,
                     modifiers: NSEvent.ModifierFlags = []) -> Bool {
            guard let event = NSEvent.keyEvent(with: .keyDown, location: .zero,
                                               modifierFlags: modifiers, timestamp: ProcessInfo.processInfo.systemUptime,
                                               windowNumber: target.windowNumber, context: nil,
                                               characters: characters, charactersIgnoringModifiers: characters,
                                               isARepeat: false, keyCode: code) else { return false }
            NSApp.postEvent(event, atStart: true)
            let deadline = Date(timeIntervalSinceNow: 0.1)
            while Date() < deadline {
                if let pending = NSApp.nextEvent(matching: .any, until: deadline, inMode: .default, dequeue: true) {
                    NSApp.sendEvent(pending)
                }
            }
            return true
        }

        let revision = studio.capturePanicRevision
        guard sendKey(to: child, code: 53, characters: "\u{1b}"),
              studio.capturePanicRevision == revision &+ 1 else {
            print("FAIL detached Scale window did not route Escape to Panic Stop")
            return false
        }
        studio.isPlaying = true // An observable sentinel; no playback is started.
        guard sendKey(to: child, code: 47, characters: ".", modifiers: .command), !studio.isPlaying else {
            print("FAIL detached Scale window did not route Command-period to Stop Playback")
            return false
        }

        let unrelated = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 240, height: 160),
                                 styleMask: [.titled, .closable], backing: .buffered, defer: false)
        unrelated.isReleasedWhenClosed = false
        unrelated.makeKeyAndOrderFront(nil)
        unrelated.makeMain()
        defer { unrelated.close() }
        let unaffectedRevision = studio.capturePanicRevision
        studio.isPlaying = true
        guard sendKey(to: unrelated, code: 53, characters: "\u{1b}"),
              sendKey(to: unrelated, code: 47, characters: ".", modifiers: .command),
              studio.capturePanicRevision == unaffectedRevision, studio.isPlaying else {
            print("FAIL editor shortcuts intercepted an unrelated window")
            return false
        }
        close()
        guard !child.isVisible, navigation.studioWindows.openRooms.isEmpty,
              controller == nil, keyMonitor == nil, unrelated.isVisible else {
            print("FAIL closing the editor did not retire only its owned instrument windows")
            return false
        }
        return true
    }
}

/// Share the same navigation and live-route owner as the original editor.
@MainActor
private struct MacStudioRoutesView: View {
    @ObservedObject var studio: StudioController
    @ObservedObject var navigation: StudioNavigation
    let showMain: () -> Void

    var body: some View {
        ScrollView {
            LiveRoutesView(openSetup: { open(.mapping) },
                           openMIDI: { navigation.midiDirection = .receive; open(.midi) },
                           openDiagnostics: { navigation.openMotorDiagnostics(); showMain() },
                           focus: $navigation.routeFocus)
                .environmentObject(studio)
                .padding(20)
        }
        .frame(minWidth: 500, minHeight: 380)
        .toolbar {
            Button(macStudioText("Panic Stop", language: UserDefaults.standard.string(forKey: "macStudioLanguage") ?? "en")) {
                studio.panicStop()
            }
        }
    }

    private func open(_ destination: StudioMode) {
        navigation.selection = destination
        showMain()
    }
}
/// A deep link to the shared Touch Bar & Tilt page also reveals the requested controls.
struct MacStudioTiltScroll<Content: View>: View {
    @ViewBuilder let content: () -> Content

    var body: some View {
        ScrollViewReader { reader in
            ScrollView { content() }
                .onAppear {
                    guard let panel = MacStudioDeviceEditor.initialTiltPanel else { return }
                    DispatchQueue.main.async { reader.scrollTo(panel.rawValue, anchor: .top) }
                }
        }
    }
}

@_cdecl("tihulu_mac_open_device_editor")
@MainActor public func tihuluOpenDeviceEditor(_ section: Int32) -> Int32 {
    MacStudioDeviceEditor.shared.open(section: section) ? 1 : 0
}
@_cdecl("tihulu_mac_close_device_editor")
@MainActor public func tihuluCloseDeviceEditor() { MacStudioDeviceEditor.shared.close() }

@_cdecl("tihulu_mac_verify_editor_shortcuts")
@MainActor public func tihuluVerifyEditorShortcuts() -> Int32 {
    MacStudioDeviceEditor.shared.verifyDetachedWindowShortcuts() ? 1 : 0
}
