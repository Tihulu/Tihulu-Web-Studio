# Tihulu Web Studio

**[Download Desktop Studio 0.1.25](https://github.com/Tihulu/Tihulu-Web-Studio/releases/tag/desktop-v0.1.25)** · [Setup guide](desktop/README.md)

Desktop Studio is the main Tihulu app for Mac, with Windows and Linux builds too. On macOS, open **Mac instruments → Mini Map** to combine trackpad, Magic Mouse, lid pedal and Touch Bar. With **Background → Instruments + MIDI**, the native trackpad, mouse and lid pedal keep working when you switch to your DAW.

<details>
<summary><strong>Türkçe</strong></summary>

[English](#guide-english) · [Türkçe kılavuzun doğrudan bağlantısı](README.tr.md)

**[Desktop Studio’yu indir](https://tihulu.github.io/Tihulu-Web-Studio/#desktop)** · Mac için ana Tihulu uygulaması. Windows ve Linux sürümleri de mevcut. **Mac çalgıları → Arka plan → Çalgılar + MIDI** ile DAW’a geçtiğinde trackpad (Multitouch), Magic Mouse ve kapak pedalı çalışmaya devam eder.

[Tihulu stüdyo kataloğunu aç](https://tihulu.github.io/Tihulu-Web-Studio/)

Kamerana, oyun koluna, klavyene veya dokunmatik ekranına uygun stüdyoyu seç. Her kart çalgıyı kendi web adresinde açar. Katalog ilk ziyaretinde İngilizce açılır. Sağ üstteki **Türkçe** düğmesine tıkladığında dil değişir. Katalog seçimini aynı tarayıcıdaki sonraki ziyaretlerin için hatırlar.

## Bir stüdyo seç

| Stüdyo | İlk olarak ne çalabilirsin? |
| --- | --- |
| [Air Drums](https://tihulu.github.io/Tihulu-Trackpad-M-Mouse-Instrument/camera/drums.html) | Davul setini duymak için ekrandaki bir pad’e dokun. Havada çalmak için kamera görüntüsünde iki kalemin uç renklerini tanıt, sonra dört davul şeridine vuruş yap. |
| [Hand Studio](https://tihulu.github.io/Tihulu-Trackpad-M-Mouse-Instrument/camera/) | Kamerayı başlat, başparmağınla işaret parmağını birleştirerek bir nota çal. Parmakla akor modunda bir el şekliyle atadığın akoru çalabilir, elini hareket ettirerek perdeyi, ifadeyi veya sustain’i kontrol edebilirsin. |
| [Gamepad Studio](https://tihulu.github.io/Tihulu-Trackpad-M-Mouse-Instrument/gamepad-studio/) | Xbox uyumlu bir oyun kolunu bağla ve bir tuşa bas. Tuşlara davul ya da akor, analog çubuklara MIDI kontrolleri ata. Aynı anda dört oyun koluna kadar kullanabilirsin. |
| [Scale Piano](https://tihulu.github.io/Tihulu-Trackpad-M-Mouse-Instrument/scale-piano/) | Bir makam veya caz dizisi seç, karar sesini belirle ve ekrandaki tuşlarla çal. USB MIDI klavyeni bağladığında aynı akordu fiziksel tuşlarla da çalabilirsin. |
| [Pocket Studio](https://tihulu.github.io/Tihulu-Trackpad-M-Mouse-Instrument/mobile-studio/) | Telefonunda veya tabletinde aç. Akor ve davul padlerine dokun, bir döngü oluştur veya bilgisayarınla eşleştirerek DAW’a MIDI gönder. |
| [Performance Studio](https://tihulu.github.io/Tihulu-Trackpad-M-Mouse-Instrument/) | Pocket, Hand, Gamepad ve Scale Piano’yu bir arada çal. Pencere düzeninde ritim ve melodi için ayrı çalışma alanları açabilir ya da doğrudan [Stage görünümüne](https://tihulu.github.io/Tihulu-Trackpad-M-Mouse-Instrument/?view=stage) geçebilirsin. |

[Electron masaüstü uygulaması ve kurulum](desktop/README.md)

## Kataloğu bilgisayarında çalıştır

Yayımlanan katalog [site/](site/) klasöründedir. Deponun kök dizininde altı çalgının bağlantılarını ve yerel dosyaları kontrol et, ardından önizlemeyi başlat.

```sh
python3 tools/check-catalog.py site
python3 -m http.server 8000 --directory site
```

Tarayıcında <http://localhost:8000/> adresini aç. `main` dalına gönderilen değişikliklerle birlikte GitHub Pages, `site/` klasörünün içeriğini yayımlar.

## Arşivdeki Mac Studio

Geliştirmesi sona eren Mac Studio web prototipini çalıştırmak için sunucuyu deponun kök dizininde başlat.

```sh
python3 -m http.server 8000
```

Tarayıcında <http://localhost:8000/> adresini aç. Kökteki [index.html](index.html), [mac-studio/](mac-studio/) klasöründeki çalgıyı, ortak modülleri, simgeyi ve yazı tiplerini yükler. Prototipteki Studios ve Performance Studio bağlantıları yayımlanan web uygulamalarını açar.

Prototipin JavaScript veya stil dosyalarını değiştirdikten sonra dosya bağlantılarını yenile. Çalgı testlerini Node.js 22 veya daha yeni bir sürümle çalıştır.

```sh
python3 tools/refresh-assets.py
node --test tests/mac-studio/*.test.mjs
```

## Kaynak ve katkılar

Arşivdeki prototip, [Mac Studio’nun yayımlanan sürümünden](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/tree/28b47a4f30c2ae447029fcb9822fc54fbb4fe672/docs/mac-studio) alındı. Kaynak kodla birlikte [GNU Affero Genel Kamu Lisansı](LICENSE), [özgün projenin MIT lisans bildirimi](LICENSE-MIT), dosyalardaki lisans tanımlayıcıları ve [bileşenlere ait bildirimler](camera/LICENSING.md) bulunur. Yazı tipi lisansları ilgili dosyaların yanındadır. Kataloğun kapak fotoğrafını [Alex de Koning](https://unsplash.com/photos/akai-midi-keyboard-controller-with-keys-pads-and-knobs--uGWnXdSou4) çekti.

</details>

<a name="guide-english"></a>

[Open the Tihulu Studios catalogue](https://tihulu.github.io/Tihulu-Web-Studio/)

Choose a studio for your camera, gamepad, keyboard or touch screen. Each card opens the instrument at its existing web address. The catalogue opens in English on your first visit. Select **Türkçe** in the upper right to switch languages. The catalogue remembers your choice in that browser.

## Choose a studio

| Studio | A first thing to play |
| --- | --- |
| [Air Drums](https://tihulu.github.io/Tihulu-Trackpad-M-Mouse-Instrument/camera/drums.html) | Tap an on-screen pad to hear the kit. To play in the air, calibrate the colours of two pen tips in the camera view and strike the four drum lanes. |
| [Hand Studio](https://tihulu.github.io/Tihulu-Trackpad-M-Mouse-Instrument/camera/) | Start the camera and pinch to play a note. Switch to finger chords to trigger an assigned chord, then use hand movement to shape pitch, expression or sustain. |
| [Gamepad Studio](https://tihulu.github.io/Tihulu-Trackpad-M-Mouse-Instrument/gamepad-studio/) | Connect an Xbox-compatible controller and press a button. Map drums or chords to the buttons and MIDI controls to the sticks. Up to four controllers can play together. |
| [Scale Piano](https://tihulu.github.io/Tihulu-Trackpad-M-Mouse-Instrument/scale-piano/) | Choose a makam or jazz scale, set the tonic and play the on-screen keys. Connect a USB MIDI keyboard to play the same tuning from physical keys. |
| [Pocket Studio](https://tihulu.github.io/Tihulu-Trackpad-M-Mouse-Instrument/mobile-studio/) | Open it on a phone or tablet. Tap chord and drum pads, build a loop, or pair with a computer to send MIDI to your DAW. |
| [Performance Studio](https://tihulu.github.io/Tihulu-Trackpad-M-Mouse-Instrument/) | Play Pocket, Hand, Gamepad and Scale Piano together. Use the window layout to give a rhythm part and a melody part their own space, or open [Stage](https://tihulu.github.io/Tihulu-Trackpad-M-Mouse-Instrument/?view=stage) directly. |

[Electron desktop application and build instructions](desktop/README.md)

## Run the catalogue locally

The public catalogue lives in [site/](site/). From the repository root, check the six instrument links and local assets, then start the preview.

```sh
python3 tools/check-catalog.py site
python3 -m http.server 8000 --directory site
```

Open <http://localhost:8000/>. GitHub Pages publishes the contents of `site/` on pushes to `main`.

## Archived Mac Studio

To run the retired Mac Studio web prototype, start the server from the repository root.

```sh
python3 -m http.server 8000
```

Open <http://localhost:8000/>. The root [index.html](index.html) loads [mac-studio/](mac-studio/) and its shared modules, icon and fonts. The Studios and Performance Studio links in the prototype open the published web applications.

After changing the prototype’s JavaScript or styles, refresh its asset references. Run its instrument tests with Node.js 22 or newer.

```sh
python3 tools/refresh-assets.py
node --test tests/mac-studio/*.test.mjs
```

## Source and credits

The archived prototype comes from the [published Mac Studio revision](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/tree/28b47a4f30c2ae447029fcb9822fc54fbb4fe672/docs/mac-studio). The sources include the [GNU Affero General Public License](LICENSE), the [upstream MIT notice](LICENSE-MIT), per-file licence identifiers and [component notices](camera/LICENSING.md). Font notices are included beside the font files. The catalogue’s cover photograph is by [Alex de Koning](https://unsplash.com/photos/akai-midi-keyboard-controller-with-keys-pads-and-knobs--uGWnXdSou4).
