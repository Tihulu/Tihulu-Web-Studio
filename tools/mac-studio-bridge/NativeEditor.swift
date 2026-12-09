// SPDX-License-Identifier: AGPL-3.0-or-later
import AppKit
import SwiftUI
import NoSpeakerCore
import NoSpeakerMac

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
            guard let self, let eventWindow = event.window,
                  eventWindow === self.window || eventWindow === self.routesWindow else { return event }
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
