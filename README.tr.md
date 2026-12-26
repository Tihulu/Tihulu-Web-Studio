# Tihulu Web Studio

[English](README.md#guide-english) | **Türkçe**

**[Desktop Studio’yu indir](https://tihulu.github.io/Tihulu-Web-Studio/#desktop)** · Mac için ana Tihulu uygulaması. Windows ve Linux sürümleri de mevcut. **Mac çalgıları → Arka plan → Çalgılar + MIDI** ile DAW’a geçtiğinde trackpad (Multitouch), Magic Mouse ve kapak pedalı çalışmaya devam eder.

[Tihulu stüdyo kataloğunu aç](https://tihulu.github.io/Tihulu-Web-Studio/)

Kamerana, oyun koluna, klavyene veya dokunmatik ekranına uygun stüdyoyu seç. Her kart çalgıyı kendi web adresinde açar. Katalog ilk ziyaretinde İngilizce açılır. Sağ üstteki **Türkçe** düğmesine tıkladığında dil değişir. Katalog seçimini aynı tarayıcıdaki sonraki ziyaretlerin için hatırlar.

[Desktop Studio 0.1.25 sürümünü indir](https://github.com/Tihulu/Tihulu-Web-Studio/releases/tag/desktop-v0.1.25) · [Kurulum ve kullanım](desktop/README.md)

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
