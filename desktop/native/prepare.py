"""Prepare the desktop variant of the existing Mac Studio, including its offline web UI."""
import re
import shutil
import subprocess
import sys
from pathlib import Path

here = Path(__file__).resolve().parent
root, temp, public = (Path(arg).resolve() for arg in sys.argv[1:])
bridge = root / 'tools' / 'mac-studio-bridge'
public.mkdir(parents=True, exist_ok=True)
temp.mkdir(parents=True, exist_ok=True)


def change(text, old, new):
    if text.count(old) != 1:
        raise ValueError(f'Update the Mac desktop adapter for upstream change: {old[:80]}')
    return text.replace(old, new)


host = (bridge / 'main.m').read_text()
host = '#import "BluetoothMIDIPanel.h"\n' + host
host = change(host, 'int main(int argc,const char **argv) {',
              'int main(int argc,const char **argv) {\n    if (argc == 2 && !strcmp(argv[1], "--bluetooth-midi-panel")) { @autoreleasepool { return runDesktopBluetoothMIDI(); } }')

host = change(host, '#import "StudioNavigation.h"', '#import "DesktopNavigation.h"')
host = change(host, '[config.userContentController addScriptMessageHandler:self name:@"macStudio"];',
              'installDesktopSettings(config);\n    [config.userContentController addScriptMessageHandler:self name:@"macStudio"];')
host = change(host, '[_web loadRequest:[NSURLRequest requestWithURL:[NSURL URLWithString:StartPage]]];',
              '[_web loadFileURL:studioEntry() allowingReadAccessToURL:studioRoot()];\n    watchDesktop(_window, _web);')
host = change(host, 'if ([type isEqual:@"openNativeEditor"]) {', '''if ([type isEqual:@"openNativeGamepad"]) {
        if (!openDesktopGamepad()) [self enqueue:@{@"type":@"status", @"message":@"Gamepad Studio could not open."}];
        return;
    }
    if ([type isEqual:@"openNativeEditor"]) {''')
host = change(host, 'if (_ready) [self report];', '''if (_ready) {
        [self report];
        [_web evaluateJavaScript:@"document.body.dataset.studioReady" completionHandler:^(id value, NSError *error) {
            if (![value isEqual:@"true"]) {
                desktopGamepadRecord(@"gamepad-error", error.localizedDescription ?: @"The hardware launcher did not initialize.");
                return;
            }
            puts("studio-ready"); fflush(stdout);
            if (!verifiesDesktopGamepad()) return;
            // Drive the same button/bridge as a click in the installed hardware window.
            [_web callAsyncJavaScript:@"const button = document.getElementById('native-gamepad-editor');"
                                      @"if (!button || button.disabled || !window.webkit?.messageHandlers?.macStudio) return false;"
                                      @"button.click(); return true;"
                arguments:@{} inFrame:nil inContentWorld:WKContentWorld.pageWorld completionHandler:^(id clicked, NSError *clickError) {
                    if (clickError || ![clicked isEqual:@YES]) {
                        desktopGamepadRecord(@"gamepad-error", clickError.localizedDescription ?: @"Gamepad button or launcher bridge unavailable.");
                    } else {
                        desktopGamepadRecord(@"gamepad-stage", @"Native Gamepad Studio button clicked.");
                    }
                }];
        }];
    } else {
        desktopGamepadRecord(@"gamepad-error", @"The hardware launcher finished at an unexpected document.");
    }''')
(temp / 'main.m').write_text(host)

for directory in ['mac-studio', 'mobile-studio', 'camera', 'shared', 'studios']:
    shutil.copytree(root / directory, temp / directory, dirs_exist_ok=True,
                    ignore=shutil.ignore_patterns('*.zip'))
# The embedded hardware editor must use the same scale data as Pocket and Hand.
for asset in ('camera/scale-catalog.mjs', 'shared/world-scales.js'):
    shutil.copyfile(here.parent / 'instruments' / asset, temp / asset)
mac = temp / 'mac-studio'
source = (mac / 'app.js').read_text()
source = change(source, "query.get('play')", "window.studioStartup?.section")
source = change(source, "let lang=load(langKey)==='tr'?'tr':'en'", "let lang=window.studioStartup?.language==='tr'?'tr':'en'")
source = source.replace('import.meta.url', "new URL('mac-studio/app.js', location.href).href")
source += '''
const nativePad = document.createElement('button');
nativePad.className = 'secondary';
nativePad.id = 'native-gamepad-editor';
nativePad.textContent = lang === 'tr' ? 'Yerel Oyun Kolu Stüdyosu' : 'Native Gamepad Studio';
nativePad.onclick = () => send({type:'openNativeGamepad'});
nativeEditor.after(nativePad);

// The workspace owns the display language. Device setup and routing persist in this window.
window.studioFocus = request => {
    if (!['en','tr','de'].includes(request.language)) return;
    lang = request.language === 'tr' ? 'tr' : 'en';
    window.studioSetGerman(request.language === 'de');
    render();
    nativePad.textContent = lang === 'tr' ? 'Yerel Oyun Kolu Stüdyosu' : 'Native Gamepad Studio';
    const device = all('[data-device]').find(b => b.dataset.device === request.section);
    if (device && device.dataset.device !== view) device.click();
};
window.studioSetGerman(window.studioStartup?.language === 'de');
'''
(mac / 'app.js').write_text(source)
shutil.copyfile(here / 'hardware-language.js', mac / 'hardware-language.js')
entry = temp / 'hardware-entry.js'
entry.write_text("import './mac-studio/hardware-language.js';\nimport './mac-studio/app.js';\n")

esbuild = here.parent / 'node_modules' / '.bin' / 'esbuild'
subprocess.run([str(esbuild), str(entry), '--bundle', '--format=iife', '--target=safari16',
                '--charset=utf8', f'--outfile={public / "hardware.js"}'], check=True)
html = (root / 'index.html').read_text()
html, count = re.subn(r'<script type="importmap">.*?</script>', '', html, flags=re.DOTALL)
assert count == 1, 'Expected one import map in hardware editor'
html, count = re.subn(r'<script type="module" src="\./mac-studio/app\.js[^"]*"></script>',
                      '<script defer src="./hardware.js"></script>', html)
assert count == 1, 'Expected the hardware entry module'
# Local assets only. Separately opened user links go through the native navigation delegate.
html = html.replace('<meta charset="utf-8">', '''<meta charset="utf-8">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self' file:; style-src 'self' file: 'unsafe-inline'; img-src 'self' file: data:; font-src 'self' file:; media-src 'self' blob: data:">''')
html = change(html, 'class="language" id="lang"', 'hidden class="language" id="lang"')
html = change(html, 'id="bridge-download" class="secondary"', 'id="bridge-download" hidden class="secondary"')
(public / 'index.html').write_text(html)
shutil.copytree(root / 'mobile-studio' / 'fonts', public / 'mobile-studio' / 'fonts', dirs_exist_ok=True)
shutil.copytree(root / 'studios' / 'media', public / 'studios' / 'media', dirs_exist_ok=True)
for path in ['mac-studio/style.css', 'mac-studio/instrument.css', 'mac-studio/guide.html', 'mobile-studio/mark.svg',
             'mobile-studio/LICENSE.txt', 'LICENSE', 'LICENSE-MIT']:
    (public / path).parent.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(root / path, public / path)
