'use strict';

const profiles = {
  en: {
    title: 'Device setup', scan: 'Open Pocket Studio on your phone', copy: 'Copy phone link', copied: 'Phone link copied.', selectCopy: 'The link is selected. Use your system copy command.',
    failure: 'The studio could not open.', routing: 'Open MIDI routing',
    wifi: {
      tab: 'Wi-Fi QR', title: 'Play the computer’s sounds from your phone', route: 'Same Wi-Fi · Computer sound bank or MIDI', launch: 'Open Wi-Fi pairing',
      steps: [
        'Join the same Wi-Fi network on both devices. Open pairing below and enable this computer’s sound bank in the Pocket mixer.',
        'Choose Connect phone, then scan the QR with your phone and open the link. Keep Pocket Studio open on both devices.',
        'Choose an instrument on your phone and play a pad. The computer plays it from its own sound bank. Switch instruments on the phone to change the sound.',
      ],
      note: 'One scan uses ntfy.sh for an encrypted reply. Playing is direct over Wi-Fi. Offline, open Pocket on both devices and use two QR codes or manual codes. To play a DAW, select a MIDI output on the computer and route the phone’s parts to the paired MIDI receiver.',
    },
    internet: {
      tab: 'Internet QR', title: 'Play across different networks', route: 'Internet · Experimental · Encrypted via EMQX', launch: 'Open Internet pairing',
      steps: [
        'Open pairing below and enable this computer’s sound bank. You can use mobile data on your phone.',
        'Choose Internet QR in Pocket Studio. Scan the new QR with your phone and open the link. Keep the invitation private.',
        'Keep both devices online. Choose an instrument on the phone, then play a pad to hear it on the computer.',
      ],
      note: 'An experimental public relay carries encrypted performance data for the whole session. Timing depends on both networks. For the lowest latency, use Wi-Fi QR when both devices are on the same network.',
    },
    ble: {
      tab: 'Bluetooth MIDI', title: 'Pair Pocket Studio with a DAW', route: 'Pocket Studio → Bluetooth MIDI → DAW instrument', launch: 'Open Bluetooth / DAW pairing',
      steps: [
        'On the Mac running your DAW, open Bluetooth MIDI Setup and click Advertise. In your DAW, select a software instrument track and enable its input.',
        'Open the pairing panel on the phone or sending computer. Scan for the receiving Mac, or refresh system MIDI ports and select the already paired output.',
        'Send the test note. When you hear it in the instrument, choose the Pocket parts to send to this destination.',
      ],
      note: 'When Pocket and your DAW run on the same Mac, select an enabled IAC bus. In the Pocket plug-in you can also select DAW track.',
    },
    pads: {
      tab: 'Controller vibration', title: 'Feel drums and bass on your gamepad', route: 'Gamepad → DAW instrument · DAW MIDI return → up to four gamepads', launch: 'Open controller vibration',
      steps: [
        'Connect the controllers, open Gamepad Studio, press a button on each controller, then select Start playing and connect MIDI.',
        'For a DAW on Mac, open Audio MIDI Setup → Window → Show MIDI Studio → IAC Driver. Enable the driver and create two buses, for example Tihulu Send and Tihulu Return. On Windows or Linux, use two MIDI ports provided by the system or your interface.',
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
      tab: 'Wi-Fi QR', title: 'Bilgisayardaki sesleri telefonundan çal', route: 'Aynı Wi-Fi ağı · Bilgisayarın ses bankası veya MIDI', launch: 'Wi-Fi eşleştirmesini aç',
      steps: [
        'İki cihazı aynı Wi-Fi ağına bağla. Aşağıdaki düğmeyle eşleştirmeyi açıp Pocket mikserinde bilgisayarın ses bankasını etkinleştir.',
        '“Telefon bağla” düğmesine bas. QR kodunu telefonun kamerasıyla tara ve bağlantıyı aç. İki cihazda da Pocket Studio açık kalsın.',
        'Telefonda bir enstrüman seçip bir pade dokun. Bilgisayar o sesi kendi bankasından çalar. Sesi değiştirmek için telefonda başka bir enstrüman seç.',
      ],
      note: 'Tek taramada ntfy.sh şifreli yanıtı iletir. Çalarken cihazlar doğrudan Wi-Fi üzerinden haberleşir. İnternet yoksa iki cihazda da Pocket açıkken iki QR veya elle kod kullan. DAW için bilgisayarda MIDI çıkışını seçip telefondaki partileri eşleşen MIDI alıcısına yönlendir.',
    },
    internet: {
      tab: 'İnternet QR', title: 'Farklı ağlardan çal', route: 'İnternet · Deneysel · EMQX üzerinden şifreli aktarım', launch: 'İnternet eşleştirmesini aç',
      steps: [
        'Aşağıdaki düğmeyle eşleştirmeyi aç ve bilgisayarın ses bankasını etkinleştir. Telefonunda mobil veri kullanabilirsin.',
        'Pocket Studio’da “İnternet QR” seçeneğine bas. Yeni QR kodunu telefonunla tarayıp bağlantıyı aç. Daveti başkalarıyla paylaşma.',
        'İki cihaz da internete bağlı kalsın. Telefonda bir enstrüman seçip bir pade dokunarak sesi bilgisayardan dinle.',
      ],
      note: 'Bu deneysel modda şifreli çalım verileri oturum boyunca herkese açık bir aktarma sunucusundan geçer. Gecikme her iki ağın hızına bağlıdır. Aynı ağdaysan daha düşük gecikme için Wi-Fi QR’ı kullan.',
    },
    ble: {
      tab: 'Bluetooth MIDI', title: 'Pocket Studio’yu DAW ile eşleştir', route: 'Pocket Studio → Bluetooth MIDI → DAW enstrümanı', launch: 'Bluetooth / DAW eşleştirmesini aç',
      steps: [
        'DAW’ın çalıştığı Mac’te Bluetooth MIDI ayarlarını açıp Advertise seç. DAW’da bir yazılım enstrümanı kanalı seç ve MIDI girişini etkinleştir.',
        'Telefonda veya gönderen bilgisayarda eşleştirme panelini aç. Alıcı Mac’i tara ya da sistem MIDI portlarını yenileyip eşleşmiş çıkışı seç.',
        'Test notasını gönder. Enstrümandan duyduğunda bu çıkıştan çalacak Pocket partilerini seç.',
      ],
      note: 'Pocket ve DAW aynı Mac’teyse etkin bir IAC yolunu seçebilirsin. Pocket eklentisinde DAW track çıkışı da kullanılabilir.',
    },
    pads: {
      tab: 'Kol titreşimi', title: 'Davul ve bası oyun kolunda hisset', route: 'Oyun kolu → DAW enstrümanı · DAW MIDI dönüşü → en fazla dört kol', launch: 'Kol titreşimini aç',
      steps: [
        'Kolları bağla, Gamepad Studio’yu aç ve her kolda bir tuşa bas. Sesi başlat’a basıp MIDI’yi bağla.',
        'Mac’te DAW için Ses MIDI Ayarları → Pencere → MIDI Stüdyosu’nu Göster → IAC Sürücüsü yolunu aç. Sürücüyü etkinleştir ve örneğin Tihulu Send ile Tihulu Return adlı iki veri yolu oluştur. Windows veya Linux’ta sistemin ya da arayüzünün sunduğu iki MIDI portunu kullan.',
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
      tab: 'WLAN-QR', title: 'Die Klänge des Computers vom Handy aus spielen', route: 'Gleiches WLAN · Klangbank des Computers oder MIDI', launch: 'WLAN-Kopplung öffnen',
      steps: [
        'Verbinde beide Geräte mit demselben WLAN. Öffne unten die Kopplung und aktiviere im Pocket-Mixer die Klangbank des Computers.',
        'Klicke auf „Telefon verbinden“. Scanne den QR-Code mit der Handykamera und öffne den Link. Lass Pocket Studio auf beiden Geräten geöffnet.',
        'Wähle ein Instrument auf dem Handy und spiele ein Pad. Der Computer spielt den Klang aus seiner eigenen Bank. Wechsle das Instrument auf dem Handy, um den Klang zu ändern.',
      ],
      note: 'Bei einem Scan übermittelt ntfy.sh die verschlüsselte Antwort. Beim Spielen läuft die Verbindung direkt über WLAN. Offline kannst du in Pocket zwei QR-Codes oder manuelle Codes nutzen. Für eine DAW wähle am Computer einen MIDI-Ausgang und auf dem Handy den gekoppelten MIDI-Empfänger.',
    },
    internet: {
      tab: 'Internet-QR', title: 'Über verschiedene Netze spielen', route: 'Internet · Experimentell · Verschlüsselt über EMQX', launch: 'Internet-Kopplung öffnen',
      steps: [
        'Öffne unten die Kopplung und aktiviere die Klangbank des Computers. Auf dem Handy kannst du mobile Daten verwenden.',
        'Wähle in Pocket Studio „Internet-QR“. Scanne den neuen QR-Code mit dem Handy und öffne den Link. Halte die Einladung privat.',
        'Lass beide Geräte online. Wähle ein Instrument auf dem Handy und spiele ein Pad, um den Klang am Computer zu hören.',
      ],
      note: 'Ein öffentlicher Server überträgt die verschlüsselten Spieldaten während der gesamten Sitzung. Die Verzögerung hängt von beiden Netzen ab. Für geringe Latenz im selben Netz wähle WLAN-QR.',
    },
    ble: {
      tab: 'Bluetooth-MIDI', title: 'Pocket Studio mit einer DAW koppeln', route: 'Pocket Studio → Bluetooth-MIDI → DAW-Instrument', launch: 'Bluetooth-/DAW-Kopplung öffnen',
      steps: [
        'Öffne auf dem Mac mit deiner DAW die Bluetooth-MIDI-Konfiguration und klicke auf „Bekannt machen“ (Advertise). Wähle in deiner DAW eine Software-Instrument-Spur und aktiviere deren Eingang.',
        'Öffne die Kopplung auf dem Handy oder sendenden Computer. Suche nach dem empfangenden Mac oder aktualisiere die System-MIDI-Anschlüsse und wähle den gekoppelten Ausgang.',
        'Sende die Testnote. Sobald du sie am Instrument hörst, wähle die Pocket-Stimmen für diesen Ausgang.',
      ],
      note: 'Laufen Pocket und deine DAW auf demselben Mac, kannst du einen aktiven IAC-Bus wählen. Im Pocket-Plug-in steht auch DAW track zur Verfügung.',
    },
    pads: {
      tab: 'Controller-Vibration', title: 'Schlagzeug und Bass am Gamepad spüren', route: 'Gamepad → DAW-Instrument · MIDI-Rückweg der DAW → bis zu vier Gamepads', launch: 'Controller-Vibration öffnen',
      steps: [
        'Verbinde die Controller, öffne Gamepad Studio und drücke auf jedem Controller eine Taste. Starte die Wiedergabe in Gamepad Studio und verbinde MIDI.',
        'Öffne für deine DAW auf dem Mac das Audio-MIDI-Setup und wähle Fenster → MIDI-Studio einblenden → IAC-Treiber. Aktiviere den Treiber und erstelle zwei Busse, etwa Tihulu Send und Tihulu Return. Unter Windows oder Linux verwende zwei MIDI-Ports deines Systems oder Interfaces.',
        'Stelle im Routing von Gamepad Studio für jeden Spieler den Ausgang auf MIDI oder beides. Wähle Tihulu Send und einen Kanal. Verwende diesen Bus als Eingang am DAW-Instrument, um Noten mit Anschlagstärke zu spielen.',
        'Schicke Schlagzeug und Bass in der DAW über externe MIDI-Spuren an Tihulu Return. Die Standardkanäle sind 10 für Schlagzeug und 2 für Bass. Übernimm Änderungen auch in Gamepad Studio. Beschränke den Instrumenteneingang der DAW auf den Send-Bus, damit der Rückweg nur in eine Richtung läuft.',
        'Wähle Tihulu Return im Routing als MIDI-Eingang. Aktiviere unter Controller-Vibration die Optionen für Schlagzeug- und Bassvibration und für den Empfang vom MIDI-Eingang. Wähle die Empfänger (P1–P4), stelle die Stärke ein und teste sie. Spiele danach eine Schlagzeug- oder Bass-MIDI-Region in der DAW ab.',
      ],
      note: 'Die Stärke folgt der Anschlagstärke der MIDI-Note und benötigt einen kompatiblen Vibrationsmotor. Um auch eigene Schläge auf mehrere Gamepads zu verteilen, aktiviere die Freigabe lokaler Schläge.',
    },
  },
};

const $ = id => document.getElementById(id);
const tabModes = ['wifi', 'internet', 'ble', 'pads'];
const destinations = {wifi:['pocket','pairing'], internet:['pocket','internet'], ble:['pocket','bluetooth'], pads:['gamepad','rumble']};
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
  // Only the mixer can issue a private invitation for the selected network.
  $('phone').hidden = mode !== 'ble';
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
    const n = tabModes.length;
    const target = {Home: 0, End: n - 1, ArrowLeft: (position + n - 1) % n, ArrowRight: (position + 1) % n}[event.key];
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
