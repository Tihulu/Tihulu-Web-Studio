# Tihulu Web Studio

[Open the web studios](https://tihulu.github.io/Tihulu-Web-Studio/) · [Download Desktop Studio](#desktop-downloads) · [Türkçe](README.tr.md)

<details>
<summary><strong>Türkçe</strong></summary>

[English](#guide-english) · [Türkçe kılavuzun doğrudan bağlantısı](README.tr.md)

## Desktop Studio 0.1.26

[Mac · Apple Silicon](https://github.com/Tihulu/Tihulu-Web-Studio/releases/download/desktop-v0.1.26/Tihulu-Desktop-Studio-0.1.26-Mac-AppleSilicon.zip) · [Mac · Intel](https://github.com/Tihulu/Tihulu-Web-Studio/releases/download/desktop-v0.1.26/Tihulu-Desktop-Studio-0.1.26-Mac-Intel.zip) · [Windows x64](https://github.com/Tihulu/Tihulu-Web-Studio/releases/download/desktop-v0.1.26/Tihulu-Desktop-Studio-0.1.26-Windows-x64.exe) · [Linux x64](https://github.com/Tihulu/Tihulu-Web-Studio/releases/download/desktop-v0.1.26/Tihulu-Desktop-Studio-0.1.26-Linux-x64.AppImage) · [SHA-256](https://github.com/Tihulu/Tihulu-Web-Studio/releases/download/desktop-v0.1.26/SHA256SUMS)

Hand, Gamepad, Pocket ve Scale Piano’da 75 özgün rock ve metal paleti var. **The Unforgiven**, **AC/DC**, **Iron Maiden** veya **Cambaz** diye aratabilirsin. Her palette düzenlenebilir beş akor bulunur. Parça adları çalışmaya ilham veren kayıtları gösterir.

Desktop Studio ile altı çalgıyı da çevrimdışı kullanabilirsin. [Sürüm notları](https://github.com/Tihulu/Tihulu-Web-Studio/releases/tag/desktop-v0.1.26) · [Kurulum ve derleme kılavuzu](desktop/README.md)

**M2 Mac için Apple Silicon paketini indir.** M1, M3, M4 ve diğer M serisi çipler de aynı ZIP’i kullanır. İki Mac paketi de macOS 13 Ventura veya üzerini gerektirir. Paketler yerel imzalıdır ve Apple noter onayı yoktur.

**Mac’te kur veya güncelle.** Desktop Studio açıksa **⌘Q** ile çık ve Terminal’de aşağıdaki komutu çalıştır. [Kurucu](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/blob/main/install-studio.sh) uygun paketi seçer, SHA-256 değerini ve uygulama imzasını kontrol edip uygulamayı açar.

```sh
curl -fsSL https://raw.githubusercontent.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/main/install-studio.sh | sh
```

**Logic Pro ile çalmak için** önce **Mac çalgıları → Mini Map** bölümünü aç. **Arka plan → Çalgılar + MIDI** seçiliyken **Donanımı başlat** düğmesine bas. **Çıkış** alanında **MIDI** veya **İkisi** seç. Logic’te **Tihulu Mac Studio** portundan MIDI al. Logic’e geçtiğinde trackpad (Multitouch), Magic Mouse ve uyumlu kapak sensörüyle çalmaya devam edebilirsin. Touch Bar ve AppKit için pencere önde olmalı. [Arka plan ayarları ve MIDI bağlantıları](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/blob/main/README.tr.md#native-mac)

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
<a name="desktop-downloads"></a>

## Desktop Studio 0.1.26

[Mac · Apple Silicon](https://github.com/Tihulu/Tihulu-Web-Studio/releases/download/desktop-v0.1.26/Tihulu-Desktop-Studio-0.1.26-Mac-AppleSilicon.zip) · [Mac · Intel](https://github.com/Tihulu/Tihulu-Web-Studio/releases/download/desktop-v0.1.26/Tihulu-Desktop-Studio-0.1.26-Mac-Intel.zip) · [Windows x64](https://github.com/Tihulu/Tihulu-Web-Studio/releases/download/desktop-v0.1.26/Tihulu-Desktop-Studio-0.1.26-Windows-x64.exe) · [Linux x64](https://github.com/Tihulu/Tihulu-Web-Studio/releases/download/desktop-v0.1.26/Tihulu-Desktop-Studio-0.1.26-Linux-x64.AppImage) · [SHA-256](https://github.com/Tihulu/Tihulu-Web-Studio/releases/download/desktop-v0.1.26/SHA256SUMS)

Hand, Gamepad, Pocket and Scale Piano include 75 original rock and metal palettes. Search for **The Unforgiven**, **AC/DC**, **Iron Maiden** or **Cambaz**. Each palette contains five editable chords. Track names identify the inspiration for each exercise.

Desktop Studio bundles all six instruments for offline use. [Release notes](https://github.com/Tihulu/Tihulu-Web-Studio/releases/tag/desktop-v0.1.26) · [Installation and build instructions](desktop/README.md)

**On an M2 Mac, choose Apple Silicon.** The same ZIP works for M1, M3, M4 and other M-series chips. Both Mac builds require macOS 13 Ventura or later. They are ad hoc signed and have no Apple notarization.

**Install or update on Mac.** Quit Desktop Studio with **⌘Q**, then run this in Terminal. The [installer](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/blob/main/install-studio.sh) picks the right Mac build, checks its SHA-256 digest and signature, and opens the app.

```sh
curl -fsSL https://raw.githubusercontent.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/main/install-studio.sh | sh
```

**To play in Logic Pro**, open **Mac instruments → Mini Map**, keep **Background → Instruments + MIDI** selected and click **Start hardware**. Set **Output** to **MIDI** or **Both** and receive **Tihulu Mac Studio** in Logic. You can switch to Logic and keep playing with the native trackpad, Magic Mouse and a compatible lid sensor. Touch Bar and AppKit input need the panel in front. [Background modes and controls](desktop/README.md#playing-while-another-app-is-active)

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
