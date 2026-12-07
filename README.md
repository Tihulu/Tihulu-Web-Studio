# Tihulu Web Studio

Mac Studio for the web has been retired. The source can be run locally. Other instruments are available in the [Tihulu Studios directory](https://tihulu.github.io/Tihulu-Trackpad-M-Mouse-Instrument/studios/).

## Local development

From the repository root, run:

```sh
python3 -m http.server 8000
```

Open <http://localhost:8000/>. The homepage is `index.html`, the instrument is in `mac-studio/`, and its shared modules, icon and fonts are hosted in this repository. The Studios directory and Performance Studio navigation links open the other published Tihulu applications.

After editing JavaScript or styles, run `python3 tools/refresh-assets.py`. Run `node --test tests/mac-studio/*.test.mjs` with Node 22 or newer for the instrument tests.

## Source and notices

Imported from the [published Mac Studio revision](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/tree/28b47a4f30c2ae447029fcb9822fc54fbb4fe672/docs/mac-studio). The [GNU Affero General Public License](LICENSE), [upstream MIT notice](LICENSE-MIT), per-file license identifiers and [component notices](camera/LICENSING.md) accompany the sources. Font notices are included alongside the font files.
