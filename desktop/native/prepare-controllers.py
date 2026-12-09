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
text = replace(text, '        input.start()', '''        input.start()
        Self.syncGamepadLanguage()
        if CommandLine.arguments.contains("--verify-gamepad-window") {
            webView.evaluateJavaScript("Boolean(document.querySelector('#rumble input[name=enabled]') && document.querySelector('#drum-kit-select option[value=turkish]') && typeof navigator.requestMIDIAccess === 'function' && window.TihuluGamepads)") { result, _ in
                if result as? Bool == true { FileHandle.standardOutput.write(Data("gamepad-ready\\n".utf8)) }
            }
        }''')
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
text = replace(text, "gamepad ? key === 'tihulu-gamepad-studio-v1'", "gamepad ? key === 'tihulu.gamepad.rumble.v1' || key === 'tihulu-gamepad-studio-v1'")
text = replace(text, '? key == "tihulu-gamepad-studio-v1"', '? key == "tihulu.gamepad.rumble.v1" || key == "tihulu-gamepad-studio-v1"')
path.write_text(text)
