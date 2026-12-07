# Tihulu Web Studio

[Open the Tihulu Studios catalogue](https://tihulu.github.io/Tihulu-Web-Studio/). Browse Air Drums, Hand Studio, Gamepad Studio, Scale Piano, Pocket Studio and Performance Studio. Each card opens the instrument at its existing address.

## Catalogue development

Edit the catalogue in `site/`. Preview it with `python3 -m http.server 8000 --directory site`. Run `python3 tools/check-catalog.py site` to check the six routes and local page assets. GitHub Pages publishes this directory on pushes to `main`.

## Archived Mac Studio

The retired Mac Studio web prototype can still be run locally from the repository root.

```sh
python3 -m http.server 8000
```

Open <http://localhost:8000/>. The homepage is `index.html`, the instrument is in `mac-studio/`, and its shared modules, icon and fonts are hosted in this repository. The Studios directory and Performance Studio navigation links open the other published Tihulu applications.

After editing JavaScript or styles, run `python3 tools/refresh-assets.py`. Run `node --test tests/mac-studio/*.test.mjs` with Node 22 or newer for the instrument tests.

## Source and notices

Imported from the [published Mac Studio revision](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/tree/28b47a4f30c2ae447029fcb9822fc54fbb4fe672/docs/mac-studio). The [GNU Affero General Public License](LICENSE), [upstream MIT notice](LICENSE-MIT), per-file license identifiers and [component notices](camera/LICENSING.md) accompany the sources. Font notices are included alongside the font files.
