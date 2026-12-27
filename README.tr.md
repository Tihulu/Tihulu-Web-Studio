# Tihulu Web Studio

[English](README.md#guide-english) | **Türkçe**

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
