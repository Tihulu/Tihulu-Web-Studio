"""Adapt the pinned Swift editor's world catalogue and GameController actuator."""
import hashlib
import json
import shutil
import sys
from pathlib import Path

here = Path(__file__).resolve().parent
studio = Path(sys.argv[1])
sources = studio / 'Sources' / 'NoSpeakerStudio'


def replace(text, old, new):
    if text.count(old) != 1:
        raise ValueError(f'Update native controller adapter for source change: {old[:80]}')
    return text.replace(old, new)


# Keep the hardware host pinned while compiling the same current world tunings
# used by its SwiftUI picker and the prepared browser instruments. Validate both
# Git blob identities before replacing the archived host's catalogue source.
catalog_pin = json.loads((here / 'world-tuning-source.json').read_text())
catalog_source = (here / 'WorldTuningLibrary.swift').read_bytes()
catalog_target = studio / 'Sources' / 'NoSpeakerCore' / 'WorldTuningLibrary.swift'


def git_blob(data):
    return hashlib.sha1(b'blob ' + str(len(data)).encode('ascii') + b'\0' + data).hexdigest()


if git_blob(catalog_source) != catalog_pin['blob']:
    raise ValueError('The desktop world catalogue does not match its pinned native source.')
if git_blob(catalog_target.read_bytes()) != catalog_pin['hostBlob']:
    raise ValueError('Review the world catalogue overlay for the pinned native hardware host.')
catalog_target.write_bytes(catalog_source)


# The bundled Hand and Gamepad pages share the same import and search modules.
# Extend the pinned server with their exact package paths.
path = studio / 'Sources' / 'NoSpeakerCore' / 'RemotePageRequest.swift'
text = path.read_text()
text = replace(text, '    case output = "output.mjs"', '''    case output = "output.mjs"
    case handVoices = "hand-voices.mjs"''')
text = replace(text, 'studioWorldScales, rejected', 'studioWorldScales, studioSharedSong(String), rejected')
text = replace(text, '            } else if gamepadStudio && fields[1] == "/shared/world-scales.js" {', '''            } else if [
                "/shared/song-import.mjs", "/shared/song-import-core.mjs",
                "/shared/song-search.mjs", "/shared/song-import.css"
            ].contains(fields[1]) {
                asset = .studioSharedSong(String(fields[1].dropFirst()))
            } else if fields[1] == "/shared/world-scales.js" {''')
for asset in ('song-repertoire.mjs', 'scale-catalog.mjs'):
    text = replace(text, f'gamepadStudio && fields[1] == "/camera/{asset}"', f'fields[1] == "/camera/{asset}"')
path.write_text(text)
path = studio / 'Sources' / 'NoSpeakerMac' / 'RemoteLoopbackPageServer.swift'
text = path.read_text()
text = replace(text, '            case .studioWorldScales:', '''            case .studioSharedSong(let path):
                guard let directory = Bundle.main.resourceURL,
                      let data = try? Data(contentsOf: directory.appendingPathComponent(path))
                else { self.close(id); return }
                let type = path.hasSuffix(".css") ? "text/css; charset=utf-8" : "text/javascript; charset=utf-8"
                self.respond(id, body: data, type: type, handStudio: true)
            case .studioWorldScales:''')
text = replace(text, 'case .studioWorldScales:\n                guard let directory = self.gamepadStudioDirectory,',
               'case .studioWorldScales:\n                guard let directory = self.gamepadStudioDirectory ?? self.handStudioDirectory,')
text = replace(text, '''        if handStudio { connectSources = "'self'" }''', r'''        let songImportSource = "https://tihulu.github.io https://api.github.com https://raw.githubusercontent.com"
        if handStudio { connectSources = "'self' \(songImportSource)" }''')
text = replace(text, "connect-src 'self'; frame-ancestors", r"connect-src 'self' \(songImportSource); frame-ancestors")
path.write_text(text)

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
          if (state.rumblePanel && state.drumPreset && state.midiPanel && state.midi && state.controllers) {
            const get = id => document.getElementById(id);
            const choose = (id, value, event = 'change') => {
              const field = get(id); field.value = value; field.dispatchEvent(new Event(event));
            };
            get('song-presets').click();
            choose('song-collection', 'all');
            choose('song-search', 'ayrilik', 'input');
            choose('song-choice', 'ayriliq');
            if (get('song-load').disabled) return JSON.stringify({stage:'Ayriliq selection', ...state});
            get('song-load').click();
            const saved = JSON.parse(localStorage.getItem('tihulu-gamepad-studio-v1'));
            const player = saved?.players[saved.selected];
            const close = (actual, koma) => Number.isFinite(actual) && Math.abs(actual - (57 + 12*koma/53)) < 1e-7;
            if (player?.worldBank.scale !== 'az.ayriliq-symbtr53' ||
                !close(player.buttons[0]?.notes?.[1], 13) || !close(player.buttons[1]?.note, 22) ||
                !close(player.buttons[4]?.note, 13) || !close(player.buttons[3]?.notes?.[1], 48) ||
                get('bpm').value !== '132') return JSON.stringify({stage:'Ayriliq score cents', ...state});
            return 'gamepad-ready';
          }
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
        const choose = (id, value) => {
          const el = get(id); el.value = value; el.dispatchEvent(new Event('change'));
        };
        const snapshot = () => ({
          document: document.readyState,
          traditions: get('presetTradition')?.options.length,
          selected: get('presetChoice')?.value,
          dialog: get('presetDialog')?.open,
          panelHidden: get('songPanel')?.hidden,
          songTempo: get('songTempo')?.value,
          accompanimentTempo: get('accompanimentBpm')?.value,
          midi: Boolean(window.TihuluStudioMIDI),
          notice: get('presetNotice')?.textContent,
          errors: window.__tihuluSmokeErrors || []
        });
        // Navigation can finish before the module has mounted the preset controls.
        const ready = () => get('presetTradition')?.options.length > 1 && window.TihuluStudioMIDI;
        const readyDeadline = performance.now() + 8000;
        while (!ready() && performance.now() < readyDeadline) {
          await new Promise(resolve => setTimeout(resolve, 100));
        }
        if (!ready()) return JSON.stringify({stage:'preset controls', ...snapshot()});
        if (!get('previewChord') || !get('toneSearch') ||
            !get('tone')?.querySelector('option[value="kanun"]') ||
            !get('accompanimentKit')?.querySelector('option[value="darbuka"]'))
          return JSON.stringify({stage:'Hand voice and drum controls', ...snapshot()});
        choose('tone', 'kanun');
        choose('accompanimentKit', 'darbuka');
        const banksReady = () => get('tone').value === 'kanun' && get('accompanimentKit').value === 'darbuka' &&
          localStorage.getItem('tihulu.handStudio.tone.v1') === 'kanun' &&
          JSON.parse(localStorage.getItem('tihulu.handStudio.accompaniment.v1'))?.kit === 'darbuka';
        if (!banksReady()) return JSON.stringify({stage:'Hand instrument selection', ...snapshot()});
        get('openPresets').click();
        choose('presetGroup', 'all');
        get('presetSearch').value = 'GULNIHAL';
        get('presetSearch').dispatchEvent(new Event('input'));
        if (![...get('presetChoice').options].some(option => option.value === 'yine-bir-gulnihal') ||
            !get('presetImport').querySelector('[data-song-import-open]')) {
          return JSON.stringify({stage:'song search and importer', ...snapshot()});
        }
        get('presetSearch').value = 'ayrilik';
        get('presetSearch').dispatchEvent(new Event('input'));
        choose('presetChoice', 'ayriliq');
        get('loadPreset').click();
        const scoreDeadline = performance.now() + 8000;
        let scoreReady = false;
        do {
          const bank = JSON.parse(localStorage.getItem('tihulu.handStudio.fingerBank.v1'));
          const pitch = note => note ? note.midi + note.cents/100 : NaN;
          const close = (actual, koma) => Number.isFinite(actual) && Math.abs(actual - (57 + 12*koma/53)) < 1e-7;
          scoreReady = bank?.scale === 'az.ayriliq-symbtr53' && bank.root === 57 &&
            close(pitch(bank.definitions?.[0]?.notes?.[1]), 13) &&
            close(pitch(bank.definitions?.[1]?.notes?.[0]), 22) &&
            close(pitch(bank.definitions?.[4]?.notes?.[0]), 13) &&
            close(pitch(bank.definitions?.[3]?.notes?.[1]), 48) && get('accompanimentBpm').value === '132' &&
            !get('presetDialog').open && !get('loadPreset').disabled;
          if (scoreReady) break;
          await new Promise(resolve => setTimeout(resolve, 100));
        } while (performance.now() < scoreDeadline);
        if (!scoreReady) return JSON.stringify({stage:'Ayriliq score cents', ...snapshot()});
        if (!banksReady()) return JSON.stringify({stage:'Hand timbre after loading Ayriliq', ...snapshot()});
        get('openPresets').click();
        get('presetSearch').value = '';
        get('presetSearch').dispatchEvent(new Event('input'));
        choose('presetGroup', 'popular');
        choose('presetChoice', 'cranberries-zombie');
        get('songWorkspace').click();
        const deadline = performance.now() + 8000;
        do {
          if (!get('songPanel').hidden && get('songTempo').value === '83' &&
              get('accompanimentBpm').value === '83' && window.TihuluStudioMIDI) return 'hand-ready';
          await new Promise(resolve => setTimeout(resolve, 100));
        } while (performance.now() < deadline);
        return JSON.stringify({stage:'Zombie tempo', ...snapshot()});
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
text = replace(text, '        scripts.addScriptMessageHandler(self, contentWorld: .page, name: "tihuluMIDI")', r'''        if Self.verifyingGamepad {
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
        }
        scripts.addScriptMessageHandler(self, contentWorld: .page, name: "tihuluMIDI")''')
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
# The native server changes origin on relaunch. Whitelist only the new
# musical settings in both the injected Storage bridge and its Swift receiver.
hand_keys = ('tihulu.airDrums.penKit.v1', 'tihulu.airDrums.savedKits.v1',
             'tihulu.airDrums.feel.v1', 'tihulu.handStudio.tone.v1',
             'tihulu.handStudio.freeLanes.v1', 'tihulu.customSets.v1:hand')
text = replace(text, "['tihulu.airDrums.penKit.v1',", '[' + ','.join(map(repr, hand_keys)) + ',')
text = replace(text, '["tihulu.airDrums.penKit.v1",', '[' + ', '.join(map(json.dumps, hand_keys)) + ',')
text = replace(text, '    static let handlerName = "studioPreferences"', '''    static let handlerName = "studioPreferences"
    private static let songImportDefaultsKey = "TihuluInstrument.ImportedSongs.v1"
    private static let songImportInstallation = UUID().uuidString''')
text = replace(text, '        let saved = UserDefaults.standard.dictionary(forKey: defaultsKey) as? [String: String] ?? [:]', '''        var saved = UserDefaults.standard.dictionary(forKey: defaultsKey) as? [String: String] ?? [:]
        let songs = UserDefaults.standard.dictionary(forKey: Self.songImportDefaultsKey) as? [String: String] ?? [:]
        saved = saved.filter { !$0.key.hasPrefix("tihulu.songImport.v1.") }
        saved.merge(songs) { _, latest in latest }''')
text = replace(text, 'const owns = key => gamepad ?', "const owns = key => key === 'tihulu.studio.engine.v1' || key.startsWith('tihulu.songImport.v1.') || (gamepad ?")
text = replace(text, "key.startsWith('tihulu.handStudio.presets.v1.'));", "key.startsWith('tihulu.handStudio.presets.v1.')));")
text = replace(text, '          const names = () => Object.keys(local).filter(owns);', '''          const names = () => Object.keys(local).filter(owns);
          const songPrefix = 'tihulu.songImport.v1.';
          const songStamp = 'tihulu.native.songImport.session';''')
text = replace(text, '''            for (const [key, value] of Object.entries(saved)) {
              if (owns(key)) setItem.call(local, key, value);
            }''', r'''            const restoreSongs = local.getItem(songStamp) !== '\#(Self.songImportInstallation)';
            if (restoreSongs) {
              for (const key of names().filter(key => key.startsWith(songPrefix))) removeItem.call(local,key);
            }
            for (const [key, value] of Object.entries(saved)) {
              if (owns(key) && (!key.startsWith(songPrefix) || restoreSongs)) setItem.call(local, key, value);
            }
            if (restoreSongs) setItem.call(local,songStamp,'\#(Self.songImportInstallation)');''')
text = replace(text, '            const name = String(key), text = String(value);', '''            const name = String(key), text = String(value);
            const song = name.startsWith(songPrefix);
            const storedKeys = names().filter(key => key.startsWith(songPrefix) === song);''')
text = replace(text, 'names().length >= 128', 'storedKeys.length >= 128')
text = replace(text, '        let allowed = studio == "gamepad"', '        let allowed = key == "tihulu.studio.engine.v1" || key.hasPrefix("tihulu.songImport.v1.") || (studio == "gamepad"')
text = replace(text, '''|| key.hasPrefix("tihulu.handStudio.presets.v1.")
        guard allowed''', '''|| key.hasPrefix("tihulu.handStudio.presets.v1."))
        guard allowed''')
text = replace(text, '''        guard allowed else { return }
        var saved = UserDefaults.standard.dictionary(forKey: defaultsKey) as? [String: String] ?? [:]''', '''        guard allowed else { return }
        let destination = key.hasPrefix("tihulu.songImport.v1.") ? Self.songImportDefaultsKey : defaultsKey
        var saved = UserDefaults.standard.dictionary(forKey: destination) as? [String: String] ?? [:]''')
text = replace(text, 'UserDefaults.standard.set(saved, forKey: defaultsKey)', 'UserDefaults.standard.set(saved, forKey: destination)')
path.write_text(text)
