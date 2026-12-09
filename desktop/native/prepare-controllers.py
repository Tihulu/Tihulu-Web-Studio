"""Install the GameController actuator in the pinned, bundled Swift editor."""
import shutil
import sys
from pathlib import Path

here = Path(__file__).resolve().parent
sources = Path(sys.argv[1]) / 'Sources' / 'NoSpeakerStudio'


def replace(text, old, new):
    if text.count(old) != 1:
        raise ValueError(f'Update native controller adapter for source change: {old[:80]}')
    return text.replace(old, new)


shutil.copyfile(here / 'StudioControllerMotor.swift', sources / 'StudioControllerMotor.swift')
path = sources / 'StudioGamepadInput.swift'
text = path.read_text()
text = replace(text, '    private var timer: Timer?', '''
    private var motors = [StudioControllerMotor?](repeating: nil, count: 4)
    func drive(_ message: [String: Any]) -> Bool {
        guard started, let index = message["index"] as? Int, slots.indices.contains(index),
              let controller = slots[index], GCController.controllers().contains(where: { $0 === controller }),
              let motor = motors[index], motor.identity == message["identity"] as? String else { return false }
        if message["action"] as? String == "reset" { motor.reset(); return true }
        guard message["action"] as? String == "play", let strong = message["strong"] as? Double,
              let weak = message["weak"] as? Double, let ms = message["duration"] as? Double else { return false }
        return motor.play(strong: strong, weak: weak, milliseconds: ms)
    }

    private var timer: Timer?''')
text = replace(text, '        ["index": report.index', '        ["motor": motors[report.index]?.identity ?? "", "index": report.index')
text = replace(text, '        deliveryGate.reset()', '''        for motor in motors { motor?.reset() }
        motors = [StudioControllerMotor?](repeating: nil, count: 4)
        deliveryGate.reset()''')
text = replace(text, '                    slots[i] = nil', '''                    motors[i]?.reset()
                    motors[i] = nil
                    slots[i] = nil''')
text = replace(text, '{ slots[i] = pad }', '''{
                    slots[i] = pad
                    motors[i] = StudioControllerMotor(controller: pad)
                }''')
# The owner checks the native slot identity on every hit. A stale snapshot cannot
# actuate a replacement controller plugged into the same logical player slot.
text = replace(text, 'buttons:p.buttons.map(value =>', '''vibrationActuator:p.motor ? {
            type:'dual-rumble', effects:['dual-rumble'],
            playEffect(type, options) {
              if (type !== 'dual-rumble') return Promise.resolve('not-supported');
              return window.webkit.messageHandlers.tihuluRumble.postMessage({
                action:'play',index:p.index,identity:p.motor,duration:options.duration,
                strong:options.strongMagnitude,weak:options.weakMagnitude
              }).then(ok => ok ? 'complete' : 'not-supported');
            },
            reset() {
              return window.webkit.messageHandlers.tihuluRumble.postMessage({action:'reset',index:p.index,identity:p.motor});
            }
          } : null,
          buttons:p.buttons.map(value =>''')
path.write_text(text)
path = sources / 'PerformanceStudioWindow.swift'
text = path.read_text()
text = replace(text, '            scripts.addUserScript(WKUserScript(source: StudioGamepadInput.pageAdapter',
               '''            scripts.addScriptMessageHandler(self, contentWorld: .page, name: "tihuluRumble")
            scripts.addUserScript(WKUserScript(source: StudioGamepadInput.pageAdapter''')
text = replace(text, '        if message.name == "tihuluStudioWindow", studio == .camera,', '''        if message.name == "tihuluRumble", studio == .gamepad {
            let body = message.body as? [String: Any]
            replyHandler(body.flatMap { gamepads?.drive($0) } ?? false, nil)
        } else if message.name == "tihuluStudioWindow", studio == .camera,''')
text = replace(text, '["tihuluMIDI", "tihuluStudioWindow", StudioWebPreferences.handlerName]', '["tihuluMIDI", "tihuluStudioWindow", "tihuluRumble", StudioWebPreferences.handlerName]')
text = replace(text, '    static func closeAll() {', '''    static func syncGamepadLanguage() {
        let language = UserDefaults.standard.string(forKey: "DesktopWorkspaceLanguage") ?? "en"
        windows[.gamepad]?.emit("window.dispatchEvent(new CustomEvent('tihulu-desktop-language',{detail:lang}))", arguments:["lang":language])
    }

    static func closeAll() {''')
# Verification runs only for the explicit CI launch. Navigation completion
# does not guarantee that the ES module rendered the player's controls.
text = replace(text, '    private func configure(_ entry: URL) throws {', r'''    private static let verifyingGamepad = CommandLine.arguments.contains("--verify-gamepad-window")

    private func verifyGamepadWindow(_ web: WKWebView) {
        let probe = #"""
        const deadline = performance.now() + 10000;
        let state;
        do {
          state = {
            document: document.readyState,
            rumblePanel: !!document.querySelector('#rumble input[name=enabled]'),
            drumPreset: !!document.querySelector('#drum-kit-select option[value=turkish]'),
            midiPanel: !!document.querySelector('#panel-pitch-mode'),
            midi: typeof navigator.requestMIDIAccess === 'function' && !!window.TihuluStudioMIDI,
            controllers: typeof window.TihuluGamepads?.update === 'function'
          };
          if (state.rumblePanel && state.drumPreset && state.midiPanel && state.midi && state.controllers) return 'gamepad-ready';
          await new Promise(resolve => setTimeout(resolve, 150));
        } while (performance.now() < deadline);
        return JSON.stringify({...state, errors:window.__tihuluSmokeErrors || []});
        """#
        web.callAsyncJavaScript(probe, arguments: [:], in: nil, in: .page) { [weak self, weak web] response in
            guard let self, let web, self.view === web, self.activeDocument else { return }
            switch response {
            case .success(let value):
                if let message = value as? String, message == "gamepad-ready" {
                    FileHandle.standardOutput.write(Data("gamepad-ready\n".utf8))
                    Self.open(.camera)
                } else {
                    FileHandle.standardOutput.write(Data(("gamepad-error: Gamepad window readiness: " + String(describing: value) + "\n").utf8))
                }
            case .failure(let error):
                FileHandle.standardOutput.write(Data(("gamepad-error: Gamepad window evaluation failed: " + error.localizedDescription + "\n").utf8))
            }
        }
    }

    private func verifyHandTempo(_ web: WKWebView) {
        let probe = #"""
        const get = id => document.getElementById(id);
        const describe = phase => JSON.stringify({
          phase, document: document.readyState,
          presetOptions: get('presetTradition')?.options.length,
          group: get('presetGroup')?.value, choice: get('presetChoice')?.value,
          dialog: get('presetDialog')?.open, disabled: get('songWorkspace')?.disabled,
          songHidden: get('songPanel')?.hidden, songTempo: get('songTempo')?.value,
          accompanimentTempo: get('accompanimentBpm')?.value,
          midi: !!window.TihuluStudioMIDI,
          notice: get('presetNotice')?.textContent,
          errors: window.__tihuluSmokeErrors || []
        });
        // This select starts empty in HTML and is populated when the preset
        // module mounts, after the song workspace and both clocks exist.
        const readyDeadline = performance.now() + 10000;
        while (!(get('presetTradition')?.options.length > 1 && window.TihuluStudioMIDI)) {
          if (performance.now() >= readyDeadline) return describe('Hand modules did not become ready');
          await new Promise(resolve => setTimeout(resolve, 100));
        }
        const choose = (id, value) => {
          const el = get(id); el.value = value; el.dispatchEvent(new Event('change'));
        };
        get('openPresets').click();
        if (!get('presetDialog').open) return describe('Song presets did not open');
        choose('presetGroup', 'popular');
        choose('presetChoice', 'cranberries-zombie');
        if (get('presetChoice').value !== 'cranberries-zombie' || get('songWorkspace').disabled)
          return describe('Zombie was unavailable');
        get('songWorkspace').click();
        const deadline = performance.now() + 8000;
        do {
          if (!get('songPanel').hidden && get('songTempo').value === '83' &&
              get('accompanimentBpm').value === '83' && window.TihuluStudioMIDI) return 'hand-ready';
          await new Promise(resolve => setTimeout(resolve, 100));
        } while (performance.now() < deadline);
        return describe('Zombie did not set both native Hand clocks to 83 BPM');
        """#
        web.callAsyncJavaScript(probe, arguments: [:], in: nil, in: .page) { response in
            let result: String
            switch response {
            case .success(let value):
                result = (value as? String) == "hand-ready" ? "hand-ready" : "hand-error: " + String(describing: value)
            case .failure(let error):
                result = "hand-error: " + error.localizedDescription
            }
            FileHandle.standardOutput.write(Data((result + "\n").utf8))
        }
    }

    private func configure(_ entry: URL) throws {''')
text = replace(text, '        let scripts = config.userContentController', r'''        let scripts = config.userContentController
        if Self.verifyingGamepad {
            let capture = #"""
            (() => {
              const errors = [];
              Object.defineProperty(window, '__tihuluSmokeErrors', {value: errors});
              const record = value => {
                if (errors.length < 6) errors.push(String(value).replace(/https?:\/\/[^\s)]+/g, '[URL]').slice(0, 200));
              };
              addEventListener('error', event => {
                const path = event.target?.src || event.target?.href || event.filename;
                let filename = '';
                if (path) { try { filename = new URL(path, location.href).pathname.split('/').pop(); } catch {} }
                record((event.message || 'Resource load failed') + (filename ? ' (' + filename + ')' : ''));
              }, true);
              addEventListener('unhandledrejection', event => record(event.reason?.message || event.reason));
            })();
            """#
            scripts.addUserScript(WKUserScript(source: capture, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        }''')
text = replace(text, '    private func setNotice(_ message: String, retry: Bool) {', r'''    private func setNotice(_ message: String, retry: Bool) {
        if Self.verifyingGamepad && studio == .gamepad {
            let output: FileHandle = retry ? .standardOutput : .standardError
            let prefix = retry ? "gamepad-error: " : "Gamepad window: "
            output.write(Data((prefix + message + "\n").utf8))
        }''')
text = replace(text, '        guard webView === view, activeDocument, studio == .gamepad else { return }',
               '''        guard webView === view, activeDocument else { return }
        if Self.verifyingGamepad && studio == .camera { verifyHandTempo(webView) }
        guard studio == .gamepad else { return }''')
text = replace(text, '        input.start()', '''        input.start()
        Self.syncGamepadLanguage()
        if Self.verifyingGamepad { verifyGamepadWindow(webView) }''')
path.write_text(text)

path = sources / 'NativeEditor.swift'
with path.open('a') as entry:
    entry.write("""
@_cdecl("tihulu_desktop_open_gamepad")
@MainActor public func tihuluDesktopOpenGamepad() {
    PerformanceStudioWindow.open(.gamepad)
}
@_cdecl("tihulu_desktop_sync_gamepad_language")
@MainActor public func tihuluDesktopSyncGamepadLanguage() {
    PerformanceStudioWindow.syncGamepadLanguage()
}
""")

# The serving port changes between sessions. Mirror only the authenticated
# page's dedicated rumble settings alongside its existing player preferences.
path = sources / 'StudioWebPreferences.swift'
text = path.read_text()
text = replace(text, "gamepad ? key === 'tihulu-gamepad-studio-v1'", "gamepad ? key.startsWith('tihulu-gamepad-panel-') || key === 'tihulu.gamepad.rumble.v1' || key === 'tihulu-gamepad-studio-v1'")
text = replace(text, '? key == "tihulu-gamepad-studio-v1"', '? key.hasPrefix("tihulu-gamepad-panel-") || key == "tihulu.gamepad.rumble.v1" || key == "tihulu-gamepad-studio-v1"')
text = replace(text, "(key === 'tihulu.handStudio.fingerBank.v1'", "(key.startsWith('tihulu-hand-panel-') || key === 'tihulu.handStudio.fingerBank.v1'")
text = replace(text, ': key == "tihulu.handStudio.fingerBank.v1"', ': key.hasPrefix("tihulu-hand-panel-") || key == "tihulu.handStudio.fingerBank.v1"')
path.write_text(text)
