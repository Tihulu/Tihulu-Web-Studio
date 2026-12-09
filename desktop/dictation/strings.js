'use strict';
const dictationStrings = {
  en: {
    title: 'Dictation', engine: 'Recognition', apple: 'Apple Speech · on device', spoken: 'Spoken language',
    choose: 'Choose model…', noModel: 'No model selected', record: 'Record', stop: 'Stop & transcribe', transcript: 'Transcript',
    copy: 'Copy text', copied: 'Text copied.', placeholder: 'Type here or record a phrase…', cues: 'Lyric cues', prev: 'Previous', next: 'Next',
    macShortcut: 'You can also click in the transcript and use your macOS Dictation shortcut.', winShortcut: 'You can also click in the transcript and press Windows + H.',
    install: 'Install whisper-cli on PATH and choose a multilingual GGML model (.bin).', clip: 'Record up to 55 seconds per take. Recognition runs on this computer.',
    ready: 'Ready to record.', permission: 'Waiting for microphone access…', recording: 'Recording…', processing: 'Transcribing…',
    done: 'Transcript added.', mic: 'Microphone unavailable. Check your input device and the microphone permission.',
    busy: 'A take is already being transcribed.', invalidAudio: 'Could not read the recorded audio.', invalidLocale: 'Choose a supported language.',
    unavailable: 'Recognition is unavailable. Check the selected engine and model.', denied: 'Allow speech recognition in macOS Privacy & Security.',
    offlineUnavailable: 'Apple on-device recognition is unavailable for this language. Select Whisper.cpp or use system dictation.',
    noSpeech: 'No speech detected in this take.', wrongModel: 'Select a multilingual GGML model to recognize this language.',
    timeout: 'Recognition took too long. Try a shorter take.', failed: 'Recognition failed. Check the engine and model, then try again.', copyFailed: 'Could not copy the text.'
  },
  tr: {
    title: 'Dikte', engine: 'Konuşma tanıma', apple: 'Apple Speech · aygıtta', spoken: 'Konuşma dili',
    choose: 'Model seç…', noModel: 'Model seçilmedi', record: 'Kaydet', stop: 'Durdur ve yazıya dök', transcript: 'Metin',
    copy: 'Metni kopyala', copied: 'Metin kopyalandı.', placeholder: 'Buraya yaz veya bir cümle kaydet…', cues: 'Sözleri izle', prev: 'Önceki', next: 'Sonraki',
    macShortcut: 'Metin alanına tıklayıp macOS Dikte kestirmesini de kullanabilirsin.', winShortcut: 'Metin alanına tıklayıp Windows + H tuşlarına da basabilirsin.',
    install: 'whisper-cli aracını PATH üzerinde erişilebilir bir konuma kur ve çok dilli bir GGML modeli (.bin) seç.', clip: 'Her kayıtta en fazla 55 saniye konuşabilirsin. Ses bu bilgisayarda yazıya dökülür.',
    ready: 'Kayıt için hazır.', permission: 'Mikrofon erişimi bekleniyor…', recording: 'Kaydediliyor…', processing: 'Yazıya dökülüyor…',
    done: 'Metin eklendi.', mic: 'Mikrofona erişilemiyor. Giriş aygıtını ve mikrofon iznini kontrol et.',
    busy: 'Bir kayıt yazıya dökülüyor.', invalidAudio: 'Ses kaydı okunamadı.', invalidLocale: 'Desteklenen bir dil seç.',
    unavailable: 'Konuşma tanıma kullanılamıyor. Seçili motoru ve modeli kontrol et.', denied: 'macOS Gizlilik ve Güvenlik ayarlarından konuşma tanımaya izin ver.',
    offlineUnavailable: 'Bu dil için Apple aygıt üzerinde konuşma tanımayı sunmuyor. Whisper.cpp veya sistem diktesini kullanabilirsin.',
    noSpeech: 'Bu kayıtta konuşma algılanmadı.', wrongModel: 'Bu dil için çok dilli bir GGML modeli seç.',
    timeout: 'Konuşma tanıma zaman aşımına uğradı. Daha kısa bir kayıt dene.', failed: 'Ses yazıya dökülemedi. Seçili motoru ve modeli kontrol et.', copyFailed: 'Metin kopyalanamadı.'
  },
  de: {
    title: 'Diktat', engine: 'Spracherkennung', apple: 'Apple Speech · auf dem Gerät', spoken: 'Gesprochene Sprache',
    choose: 'Modell wählen…', noModel: 'Kein Modell gewählt', record: 'Aufnehmen', stop: 'Stoppen und transkribieren', transcript: 'Transkript',
    copy: 'Text kopieren', copied: 'Text kopiert.', placeholder: 'Hier tippen oder einen Satz aufnehmen…', cues: 'Liedtext mitlesen', prev: 'Zurück', next: 'Weiter',
    macShortcut: 'Du kannst auch ins Textfeld klicken und den Kurzbefehl für die macOS-Diktierfunktion verwenden.', winShortcut: 'Du kannst auch ins Textfeld klicken und Windows + H drücken.',
    install: 'Installiere whisper-cli im Suchpfad (PATH) und wähle ein mehrsprachiges GGML-Modell (.bin).', clip: 'Nimm bis zu 55 Sekunden am Stück auf. Die Spracherkennung läuft auf diesem Computer.',
    ready: 'Bereit zur Aufnahme.', permission: 'Mikrofonzugriff wird angefordert…', recording: 'Aufnahme läuft…', processing: 'Aufnahme wird transkribiert…',
    done: 'Transkript eingefügt.', mic: 'Mikrofon nicht verfügbar. Prüfe das Eingabegerät und die Mikrofonberechtigung.',
    busy: 'Eine Aufnahme wird bereits transkribiert.', invalidAudio: 'Die Aufnahme konnte nicht gelesen werden.', invalidLocale: 'Wähle eine unterstützte Sprache.',
    unavailable: 'Spracherkennung nicht verfügbar. Prüfe die ausgewählte Spracherkennung und das Modell.', denied: 'Erlaube die Spracherkennung unter macOS in Datenschutz & Sicherheit.',
    offlineUnavailable: 'Apples lokale Erkennung ist für diese Sprache nicht verfügbar. Wähle Whisper.cpp oder die Diktierfunktion des Systems.',
    noSpeech: 'Keine Sprache in der Aufnahme erkannt.', wrongModel: 'Wähle für diese Sprache ein mehrsprachiges GGML-Modell.',
    timeout: 'Zeitüberschreitung bei der Erkennung. Versuche eine kürzere Aufnahme.', failed: 'Spracherkennung fehlgeschlagen. Prüfe die Erkennung und das Modell.', copyFailed: 'Text konnte nicht kopiert werden.'
  }
};
if (typeof module !== 'undefined') module.exports = dictationStrings;
