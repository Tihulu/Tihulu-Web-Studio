'use strict';

const profiles = {
  en: {
    title: 'Device setup', scan: 'Open Pocket Studio on your phone', copy: 'Copy phone link', copied: 'Phone link copied.', selectCopy: 'The link is selected. Use your system copy command.',
    failure: 'The studio could not open.', routing: 'Open MIDI routing',
    wifi: {
      tab: 'Wi-Fi MIDI', title: 'Play from your phone', route: 'Phone → Pocket Studio receiver → MIDI output', launch: 'Open Wi-Fi pairing',
      steps: [
        'Connect the phone and computer to the same Wi-Fi network. Scan the code on the phone to open Pocket Studio.',
        'On the computer, open Pocket Studio’s Mixer and connect MIDI. Under Pair over Wi-Fi · QR, select a Receiver MIDI output, then choose Create invite QR. Scan the invitation QR with your phone.',
        'On the phone, choose Create reply QR. In the same computer window, choose Scan QR and show the phone’s reply to the camera. You can also read a QR screenshot or exchange codes under Use a code instead.',
        'On the phone, set each part you want to send to MIDI or Both and choose Paired MIDI receiver as its port. Play a pad to check the destination.',
      ],
      note: 'The receiver can send to a USB MIDI output or a virtual port. Keep both Pocket Studio windows open while playing.',
    },
    ble: {
      tab: 'Bluetooth MIDI', title: 'Pair Pocket Studio with Logic or a DAW', route: 'Pocket Studio → Bluetooth MIDI → DAW instrument', launch: 'Open Bluetooth / DAW pairing',
      steps: [
        'On the Mac running Logic, open Bluetooth MIDI Setup and click Advertise. In Logic, select a software instrument track and enable its input.',
        'Open the pairing panel on the phone or sending computer. Scan for the receiving Mac, or refresh system MIDI ports and select the already paired output.',
        'Send the test note. When you hear it in the instrument, choose the Pocket parts to send to this destination.',
      ],
      note: 'When Pocket and Logic run on the same Mac, select an enabled IAC bus. In the Pocket plug-in you can also select DAW track.',
    },
    pads: {
      tab: 'Controller vibration', title: 'Feel drums and bass on your gamepad', route: 'Gamepad → DAW instrument · DAW MIDI return → up to four gamepads', launch: 'Open controller vibration',
      steps: [
        'Connect the controllers, open Gamepad Studio, press a button on each controller, then select Start playing and connect MIDI.',
        'For Logic on Mac, open Audio MIDI Setup → Window → Show MIDI Studio → IAC Driver. Enable the driver and create two buses, for example Tihulu Send and Tihulu Return. On Windows or Linux, use two MIDI ports provided by the system or your interface.',
        'In Gamepad Studio’s Routing tab, set each player’s output to MIDI or Both, select Tihulu Send and choose a channel. Receive that bus on your DAW instrument to play notes with velocity.',
        'In the DAW, route drum and bass MIDI to Tihulu Return using external MIDI tracks. Send drums on channel 10 and bass on channel 2, or match the channels you select in Gamepad Studio. Set the DAW’s instrument input to the send bus so the return stays one-way.',
        'In Routing, select Tihulu Return as the MIDI input. Under Controller vibration, enable Drum & bass vibration and Receive drum and bass from MIDI In. Select the recipient controllers (P1–P4), set intensity and test them. Play a drum or bass MIDI region in the DAW.',
      ],
      note: 'Vibration uses MIDI note velocity and a compatible controller motor. To send your own local hits to several players too, enable Share local hits with selected controllers.',
    },
  },
  tr: {
    title: 'Aygıt kurulumu', scan: 'Pocket Studio’yu telefonda aç', copy: 'Telefon bağlantısını kopyala', copied: 'Telefon bağlantısı kopyalandı.', selectCopy: 'Bağlantı seçildi. Sistemin kopyala komutunu kullan.',
    failure: 'Stüdyo açılamadı.', routing: 'MIDI yönlendirmesini aç',
    wifi: {
      tab: 'Wi-Fi MIDI', title: 'Telefonundan çal', route: 'Telefon → Pocket Studio alıcısı → MIDI çıkışı', launch: 'Wi-Fi eşleştirmesini aç',
      steps: [
        'Telefon ve bilgisayarı aynı Wi-Fi ağına bağla. Pocket Studio’yu telefonda açmak için kodu okut.',
        'Bilgisayarda Pocket Studio’nun Mikser bölümünü aç ve MIDI’yi bağla. Wi-Fi ile eşleştir · QR bölümünde alıcının MIDI çıkışını seç. Davet QR’ı oluştur’a bas ve davetin QR kodunu telefonunla tara.',
        'Telefonda Yanıt QR’ı oluştur’a bas. Bilgisayarda aynı alıcı penceresinde QR tara’yı seçip telefonun yanıtını kameraya göster. QR ekran görüntüsü okuyabilir veya Kodla eşleştir bölümünden kodları aktarabilirsin.',
        'Telefonda göndereceğin her partinin çıkışını MIDI veya Her ikisi olarak ayarla. Port olarak Eşleşen MIDI alıcısı’nı seç ve bir pade dokunarak dene.',
      ],
      note: 'Alıcı, USB MIDI çıkışına veya sanal bir MIDI portuna gönderebilir. Çalarken her iki Pocket Studio penceresini de açık tut.',
    },
    ble: {
      tab: 'Bluetooth MIDI', title: 'Pocket Studio’yu Logic veya DAW ile eşleştir', route: 'Pocket Studio → Bluetooth MIDI → DAW enstrümanı', launch: 'Bluetooth / DAW eşleştirmesini aç',
      steps: [
        'Logic’in çalıştığı Mac’te Bluetooth MIDI ayarlarını açıp Advertise seç. Logic’te bir yazılım enstrümanı kanalı seç ve MIDI girişini etkinleştir.',
        'Telefonda veya gönderen bilgisayarda eşleştirme panelini aç. Alıcı Mac’i tara ya da sistem MIDI portlarını yenileyip eşleşmiş çıkışı seç.',
        'Test notasını gönder. Enstrümandan duyduğunda bu çıkıştan çalacak Pocket partilerini seç.',
      ],
      note: 'Pocket ve Logic aynı Mac’teyse etkin bir IAC yolunu seçebilirsin. Pocket eklentisinde DAW track çıkışı da kullanılabilir.',
    },
    pads: {
      tab: 'Kol titreşimi', title: 'Davul ve bası oyun kolunda hisset', route: 'Oyun kolu → DAW enstrümanı · DAW MIDI dönüşü → en fazla dört kol', launch: 'Kol titreşimini aç',
      steps: [
        'Kolları bağla, Gamepad Studio’yu aç ve her kolda bir tuşa bas. Sesi başlat’a basıp MIDI’yi bağla.',
        'Mac’te Logic için Ses MIDI Ayarları → Pencere → MIDI Stüdyosu’nu Göster → IAC Sürücüsü yolunu aç. Sürücüyü etkinleştir ve örneğin Tihulu Send ile Tihulu Return adlı iki veri yolu oluştur. Windows veya Linux’ta sistemin ya da arayüzünün sunduğu iki MIDI portunu kullan.',
        'Gamepad Studio’da Yönlendirme bölümünde her oyuncunun çıkışını MIDI veya Her ikisi olarak ayarla. Çıkış için Tihulu Send’i ve bir kanal seç. DAW’daki enstrümanın bu portu dinlediğinde notalar vuruş şiddetiyle birlikte gelir.',
        'DAW’da harici MIDI izleri üzerinden davulu 10. kanaldan, bası 2. kanaldan Tihulu Return’e gönder. Kanalları Gamepad Studio’da değiştirdiysen aynı numaraları kullan. Dönüşün tek yönlü kalması için DAW’daki enstrümanın girişini Tihulu Send ile sınırla.',
        'Yönlendirme’de MIDI girişi olarak Tihulu Return’ü seç. Kol titreşimi altında Davul ve bas titreşimi ile MIDI In üzerinden davul ve bas al seçeneklerini aç. Titreşecek kolları (P1–P4) seç, şiddeti ayarla ve dene. DAW’da bir davul ya da bas MIDI bölgesini oynat.',
      ],
      note: 'Titreşim gücü, notanın vuruş şiddetini izler ve uyumlu bir titreşim motoru gerektirir. Kendi vuruşlarını da birden çok kola göndermek için Vuruşları seçili kollara paylaş’ı aç.',
    },
  },
  de: {
    title: 'Geräte einrichten', scan: 'Pocket Studio auf dem Handy öffnen', copy: 'Handy-Link kopieren', copied: 'Handy-Link kopiert.', selectCopy: 'Der Link ist markiert. Verwende den Kopierbefehl deines Systems.',
    failure: 'Das Studio konnte nicht geöffnet werden.', routing: 'MIDI-Routing öffnen',
    wifi: {
      tab: 'WLAN-MIDI', title: 'Mit dem Handy spielen', route: 'Handy → Pocket-Studio-Empfänger → MIDI-Ausgang', launch: 'WLAN-Kopplung öffnen',
      steps: [
        'Verbinde Handy und Computer mit demselben WLAN. Scanne den Code mit dem Handy, um Pocket Studio zu öffnen.',
        'Öffne am Computer den Mixer in Pocket Studio und verbinde MIDI. Wähle den MIDI-Ausgang des Empfängers, erstelle eine Einladung und scanne deren QR mit dem Handy.',
        'Wähle am Handy Antwort-QR erstellen. Wähle im selben Computerfenster QR scannen und halte die Antwort in die Kamera. Alternativ ein QR-Bild lesen oder die Codes manuell austauschen.',
        'Stelle auf dem Handy den Ausgang der gewünschten Stimmen auf MIDI oder beides und wähle den gekoppelten MIDI-Empfänger als Port. Spiele zum Test ein Pad.',
      ],
      note: 'Der Empfänger kann USB-MIDI-Ausgänge und virtuelle MIDI-Ports ansprechen. Lass beim Spielen beide Fenster von Pocket Studio geöffnet.',
    },
    ble: {
      tab: 'Bluetooth-MIDI', title: 'Pocket Studio mit Logic oder einer DAW koppeln', route: 'Pocket Studio → Bluetooth-MIDI → DAW-Instrument', launch: 'Bluetooth-/DAW-Kopplung öffnen',
      steps: [
        'Öffne auf dem Mac mit Logic die Bluetooth-MIDI-Konfiguration und klicke auf „Bekannt machen“ (Advertise). Wähle in Logic eine Software-Instrument-Spur und aktiviere deren Eingang.',
        'Öffne die Kopplung auf dem Handy oder sendenden Computer. Suche nach dem empfangenden Mac oder aktualisiere die System-MIDI-Anschlüsse und wähle den gekoppelten Ausgang.',
        'Sende die Testnote. Sobald du sie am Instrument hörst, wähle die Pocket-Stimmen für diesen Ausgang.',
      ],
      note: 'Laufen Pocket und Logic auf demselben Mac, kannst du einen aktiven IAC-Bus wählen. Im Pocket-Plug-in steht auch DAW track zur Verfügung.',
    },
    pads: {
      tab: 'Controller-Vibration', title: 'Schlagzeug und Bass am Gamepad spüren', route: 'Gamepad → DAW-Instrument · MIDI-Rückweg der DAW → bis zu vier Gamepads', launch: 'Controller-Vibration öffnen',
      steps: [
        'Verbinde die Controller, öffne Gamepad Studio und drücke auf jedem Controller eine Taste. Starte die Wiedergabe in Gamepad Studio und verbinde MIDI.',
        'Öffne für Logic auf dem Mac das Audio-MIDI-Setup und wähle Fenster → MIDI-Studio einblenden → IAC-Treiber. Aktiviere den Treiber und erstelle zwei Busse, etwa Tihulu Send und Tihulu Return. Unter Windows oder Linux verwende zwei MIDI-Ports deines Systems oder Interfaces.',
        'Stelle im Routing von Gamepad Studio für jeden Spieler den Ausgang auf MIDI oder beides. Wähle Tihulu Send und einen Kanal. Verwende diesen Bus als Eingang am DAW-Instrument, um Noten mit Anschlagstärke zu spielen.',
        'Schicke Schlagzeug und Bass in der DAW über externe MIDI-Spuren an Tihulu Return. Die Standardkanäle sind 10 für Schlagzeug und 2 für Bass. Übernimm Änderungen auch in Gamepad Studio. Beschränke den Instrumenteneingang der DAW auf den Send-Bus, damit der Rückweg nur in eine Richtung läuft.',
        'Wähle Tihulu Return im Routing als MIDI-Eingang. Aktiviere unter Controller-Vibration die Optionen für Schlagzeug- und Bassvibration und für den Empfang vom MIDI-Eingang. Wähle die Empfänger (P1–P4), stelle die Stärke ein und teste sie. Spiele danach eine Schlagzeug- oder Bass-MIDI-Region in der DAW ab.',
      ],
      note: 'Die Stärke folgt der Anschlagstärke der MIDI-Note und benötigt einen kompatiblen Vibrationsmotor. Um auch eigene Schläge auf mehrere Gamepads zu verteilen, aktiviere die Freigabe lokaler Schläge.',
    },
  },
};

const $ = id => document.getElementById(id);
const tabModes = ['wifi', 'ble', 'pads'];
const destinations = {wifi:['pocket','pairing'], ble:['pocket','bluetooth'], pads:['gamepad','rumble']};
let lang = 'en';
let mode = 'wifi';

function render() {
  const language = profiles[lang], profile = language[mode];
  document.documentElement.lang = lang;
  document.title = language.title + ' · Tihulu Studios';
  $('page-title').textContent = language.title;
  for (const key of tabModes) {
    const tab = $('tab-' + key);
    tab.textContent = language[key].tab;
    tab.setAttribute('aria-selected', String(key === mode));
    tab.tabIndex = key === mode ? 0 : -1;
  }
  $('reading').setAttribute('aria-labelledby', 'tab-' + mode);
  $('profile-title').textContent = profile.title;
  $('route').textContent = profile.route;
  $('steps').replaceChildren(...profile.steps.map(line => {
    const node = document.createElement('li');
    node.textContent = line;
    return node;
  }));
  $('compat').textContent = profile.note;
  $('open').textContent = profile.launch + ' ↗';
  $('open-routing').textContent = language.routing + ' ↗';
  $('open-routing').hidden = mode !== 'pads';
  $('phone').hidden = mode === 'pads';
  const base = 'https://tihulu.github.io/Tihulu-Trackpad-M-Mouse-Instrument/mobile-studio/';
  $('phone-url').value = base + (mode === 'ble' ? '#daw-pairing' : '');
  $('phone').querySelector('img').src = mode === 'ble' ? './pocket-daw-qr.png' : './pocket-qr.png';
  $('scan').textContent = language.scan;
  $('copy').textContent = language.copy;
  $('feedback').textContent = '';
}

function changeMode(value) {
  mode = value;
  render();
}

function setLanguage(snapshot) {
  if (snapshot && Object.hasOwn(profiles, snapshot.language) && snapshot.language !== lang) {
    lang = snapshot.language;
    render();
  }
}

for (const tab of document.querySelectorAll('[role=tab]')) {
  tab.addEventListener('click', () => changeMode(tab.dataset.mode));
  tab.addEventListener('keydown', event => {
    const position = tabModes.indexOf(mode);
    const target = {Home: 0, End: 2, ArrowLeft: (position + 2) % 3, ArrowRight: (position + 1) % 3}[event.key];
    if (target === undefined) return;
    event.preventDefault();
    changeMode(tabModes[target]);
    $('tab-' + mode).focus();
  });
}

async function launch(target) {
  try {
    const result = await window.studio.open(...target);
    if (result === false || result?.ok === false) throw new Error();
  } catch {
    $('feedback').textContent = profiles[lang].failure;
  }
}
$('open').addEventListener('click', () => launch(destinations[mode]));
$('open-routing').addEventListener('click', () => launch(['gamepad','routing']));
$('copy').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText($('phone-url').value);
    $('feedback').textContent = profiles[lang].copied;
  } catch {
    $('phone-url').focus();
    $('phone-url').select();
    $('feedback').textContent = profiles[lang].selectCopy;
  }
});
$('phone-url').addEventListener('focus', event => event.target.select());
render();
if (window.studio) {
  window.studio.onState(setLanguage);
  window.studio.state().then(setLanguage).catch(() => {});
}
