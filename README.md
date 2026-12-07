# Tihulu Web Studio

[Open Mac Studio](https://tihulu.github.io/Tihulu-Web-Studio/)

Play the trackpad or Magic Mouse, assign gestures to MIDI, and edit the lid pedal and Touch Bar. Select **Start audio**, then press and drag on the playing surface. Built-in sound, MIDI output, and both together are available. The interface and [device guide](https://tihulu.github.io/Tihulu-Web-Studio/mac-studio/guide.html) support English and Turkish.

For click-free touch and musical haptics in a normal Chrome tab, open [Tihulu Trackpad Link for Mac](https://tihulu.github.io/Tihulu-Web-Studio/mac-studio/Tihulu-Trackpad-Link.zip), then connect from the site’s **Mac hardware** panel. The menu-bar application connects only to the local computer. It uses the existing Mac hardware and haptic renderer while the tab plays audio and handles Web MIDI. [Trackpad Link guide](https://tihulu.github.io/Tihulu-Web-Studio/mac-studio/guide.html#trackpad-link)

The [Mac companion source ZIP](https://tihulu.github.io/Tihulu-Web-Studio/mac-studio/Tihulu-Mac-Studio-Companion.zip) adds access to physical Mac hardware. Its build instructions and editable sources are in [tools/mac-studio-bridge](tools/mac-studio-bridge). The full Swift editor uses the upstream revision pinned in the companion build script.

## Local development

From the repository root, run:

```sh
python3 -m http.server 8000
```

Open <http://localhost:8000/>. The homepage is `index.html`, the instrument is in `mac-studio/`, and its shared modules, icon and fonts are hosted in this repository. The Studios directory and Performance Studio navigation links open the other published Tihulu applications.

After editing JavaScript or styles, run `python3 tools/refresh-assets.py`. Run `node --test tests/mac-studio/*.test.mjs` with Node 22 or newer for the instrument tests. The Pages workflow validates the application and publishes pushes to `main`.

## Source and notices

Imported from the [published Mac Studio revision](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/tree/28b47a4f30c2ae447029fcb9822fc54fbb4fe672/docs/mac-studio). The [GNU Affero General Public License](LICENSE), [upstream MIT notice](LICENSE-MIT), per-file license identifiers and [component notices](camera/LICENSING.md) accompany the sources. Font notices are included alongside the font files.
