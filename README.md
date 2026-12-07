# Tihulu Web Studio

[Open Mac Studio](https://tihulu.github.io/Tihulu-Web-Studio/)

Select **Start audio** and enable **Play by scrolling** to play with a two-finger scroll on a trackpad. On a compatible Mac trackpad, Safari can also start a note when you press through the Force Click threshold. Choose built-in sound, MIDI output, or both. The studio includes gesture assignments, the lid pedal editor, and an on-screen Touch Bar. The [device guide](https://tihulu.github.io/Tihulu-Web-Studio/mac-studio/guide.html) is available in English and Turkish.

Open the [Touch Bar](https://tihulu.github.io/Tihulu-Web-Studio/?play=touchbar) to use the eight custom slots. Hold Sustain for a momentary pedal, or slide to its right edge and release to latch it. Tap it again to release. To play through the Mac’s function row, enable **Play with F1–F8**. In a fresh set, F7 holds Sustain while pressed. For an older set, select its Sustain slot, choose **Hold · slide right to lock**, and save the slot.

The studio opens as a web instrument without installing software or connecting to a local service. For an existing Trackpad Link installation, the [optional Link workspace](https://tihulu.github.io/Tihulu-Web-Studio/?hardware=link#hardware-setup) reads individual Mac trackpad contacts and sends musical haptics when the Mac reports a compatible motor. The [device guide](https://tihulu.github.io/Tihulu-Web-Studio/mac-studio/guide.html#trackpad-link) covers that mode.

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
