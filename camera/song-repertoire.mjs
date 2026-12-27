// Five playable, editable voicings per song, shared by the hand and gamepad studios.
// Sources identify the repertoire. The voicings and playing tips are original;
// the short public-domain comparison themes have numbered playing cues.
// MIDI 60 is C4. cents is a signed deviation from the individual MIDI note.
import {studioScales, scaleAliases} from "./scale-catalog.e7f90f21d69e4a672673994698177cc4c0c5325c.mjs";

const concert = midi => ({midi, cents: 0});

// Index 0 is the tonic pitch class. Entries are exact 53-EDO positions from the
// studio catalogue, kept as integers until conversion to each voice's MIDI pitch.
// Sparse positions cover only the pitches these banks use.
function makam(tonic, divisionsBySemitone) {
  return midi => {
    const semitone = ((midi - tonic) % 12 + 12) % 12;
    const division = divisionsBySemitone[semitone];
    if (!Number.isInteger(division)) throw new RangeError("Unspecified makam pitch");
    return {midi, cents: division * 1200 / 53 - semitone * 100};
  };
}

const nihavend = makam(55, {0: 0, 2: 9, 3: 13, 5: 22, 7: 31, 8: 35, 10: 44, 11: 48});
const rast = makam(55, {0: 0, 2: 9, 4: 17, 5: 22, 7: 31, 9: 40, 11: 48});
const hicaz = makam(57, {0: 0, 1: 5, 4: 17, 5: 22, 7: 31, 8: 35, 10: 44});

function bank(tune, voicings) {
  return voicings.map(([label, ...midis]) => ({label, notes: midis.map(tune)}));
}

const originalSongs = [
  {
    id: "kimseye-etmem-sikayet", category: "turkish", title: "Kimseye Etmem Şikâyet",
    root: "G", tonicMidi: 55, scaleId: "tr.nihavend-song53", meter: "Curcuna · 10/8",
    source: {label: "Üsküdar Mûsiki Cemiyeti · 7241", url: "https://www.uskudarmusikicemiyeti.com/sozlu-eser/kimseye-etmem-sikayet-aglarim-ben-halime-kemani-serkis-efendi-nihavend/"},
    description: {
      en: "Nihavend in G. Rest on the open G–D or D–A. For a harmonized cadence, move from D to Gm. These editable voicings use the score’s 53-division tuning.",
      tr: "Sol üzerinde Nihavend. Rast ve Neva'da Sol–Re veya Re–La eşliği tut. Akorlu karar için Re majörden Sol minöre dön. Sesler eserin 53 bölümlü akordunu kullanır."
    },
    chords: bank(nihavend, [
      ["G–D", 43, 50, 55], ["D–A", 50, 57], ["Gm", 55, 58, 62],
      ["C–G", 48, 55], ["D", 50, 54, 57]
    ])
  },
  {
    id: "yine-bir-gulnihal", category: "turkish", title: "Yine Bir Gülnihâl",
    root: "G", tonicMidi: 55, scaleId: "tr.rast", meter: "Semâî · 3/4",
    source: {label: "Üsküdar Mûsiki Cemiyeti · 11439", url: "https://www.uskudarmusikicemiyeti.com/wp-content/uploads/2024/04/yinebirgl-nihalaldbugnlm_dedeefendi_pksc.pdf"},
    description: {
      en: "Dede Efendi’s Rast song. Hold G–D under the opening; use the tuned B in the third pad for Segâh, and return to G at the cadence.",
      tr: "Dede Efendi'nin Rast şarkısı. Girişte Sol–Re tut. Üçüncü padde Segâh perdesindeki Si'yi duy, karar verirken Sol'e dön."
    },
    chords: bank(rast, [
      ["G–D", 43, 50], ["D–G", 50, 55], ["G–B–D", 55, 59, 62],
      ["C–G", 48, 55, 60], ["G–G", 43, 55]
    ])
  },
  {
    id: "bir-sevda-geldi-basima", category: "turkish", title: "Bir Sevdâ Geldi Başıma",
    root: "A", tonicMidi: 57, scaleId: "tr.hicaz-a", meter: "Yürük Aksak · 9/8",
    source: {label: "Üsküdar Mûsiki Cemiyeti · 2250", url: "https://www.uskudarmusikicemiyeti.com/wp-content/uploads/2024/04/birsevdageldibamaelimvarmyoriime_dedeefendi_keke_9psu.pdf"},
    description: {
      en: "Dede Efendi’s Hicaz köçekçe. Keep the A drone low. Alternate B♭–D and A–C♯ to hear the two inner pitches of the Hicaz tetrachord.",
      tr: "Dede Efendi'nin Hicaz köçekçesi. La deminde kal. Si♭–Re ile La–Do♯ arasında geçiş yaparak Hicaz dörtlüsünün iki iç perdesini duy."
    },
    chords: bank(hicaz, [
      ["A–E", 45, 52], ["D–A", 50, 57], ["B♭–D", 58, 62],
      ["A–C♯", 57, 61], ["A–A", 45, 57]
    ])
  },
  {
    id: "uskudara-gider-iken", category: "turkish", title: "Üsküdar’a Gider İken (Kâtibim)",
    root: "G", tonicMidi: 55, scaleId: "tr.nihavend", meter: "Nîm Sofyan · 2/4",
    source: {label: "Nota Arşivleri · TRT 10888", url: "https://www.notaarsivleri.com/NotaMuzik/uskudara_gideriken_aldi_da_bir_yagmur.pdf"},
    description: {
      en: "An Istanbul folk song in Nihavend. Alternate the bass G and its open fifth on the two beats; bring in C or D for a change of register.",
      tr: "Nihavend makamında İstanbul türküsü. İki vuruşta pes Sol ile açık beşlisini değiştir. Eşliği başka bir perdeye taşımak için Do veya Re'ye geç."
    },
    chords: bank(nihavend, [
      ["G", 43], ["G–D", 55, 62], ["C–G", 48, 55], ["D–A", 50, 57], ["G–B♭", 55, 58]
    ])
  },
  {
    id: "auld-lang-syne", category: "world", title: "Auld Lang Syne",
    root: "F", tonicMidi: 53, scaleId: "classical.Major Pentatonic", meter: "4/4",
    source: {label: "IMSLP · 70 Scottish Songs (1905)", url: "https://imslp.org/wiki/Auld_lang_syne_(Folk_Songs,_Scottish)"},
    description: {
      en: "Scottish song in F. Support the pentatonic tune with F, B♭ and C7. Try Dm before the final C7–F cadence.",
      tr: "Fa tonunda İskoç ezgisi. Pentatonik melodiyi Fa, Si♭ ve Do7 ile destekle. Sondaki Do7–Fa kararından önce Re minörü dene."
    },
    chords: bank(concert, [
      ["F", 53, 57, 60], ["B♭", 46, 53, 62], ["C7", 48, 55, 58, 64],
      ["Dm", 50, 57, 65], ["F/C", 48, 53, 57]
    ])
  },
  {
    id: "greensleeves", category: "world", title: "Greensleeves",
    root: "A", tonicMidi: 57, scaleId: "classical.Natural Minor", meter: "6/8",
    source: {label: "Trinity College Dublin · MS 408 (IMSLP)", url: "https://imslp.org/wiki/William_Ballet%27s_Lute_Book,_IRL-Dtc_MS_408_(Ballet,_William)"},
    description: {
      en: "English air, set here in A minor. Try Am–C–G for the opening. The G♯ in E7 leads back to A at the cadence.",
      tr: "La minöre düzenlenmiş İngiliz ezgisi. Girişte La minör–Do–Sol'u dene. Karar sırasında Mi7 içindeki Sol♯, La'ya çözülür."
    },
    chords: bank(concert, [
      ["Am", 45, 52, 60], ["C", 48, 55, 64], ["G", 43, 55, 59],
      ["F", 41, 53, 57], ["E7", 52, 56, 59, 62]
    ])
  },
  {
    id: "la-bamba", category: "world", title: "La Bamba",
    root: "C", tonicMidi: 60, scaleId: "classical.Major", meter: "6/8",
    source: {label: "Smithsonian Folkways · Son Jarocho", url: "https://folkways.si.edu/fandango-son-jarocho-community-tradition-improvisation/music/tools-for-teaching/smithsonian"},
    description: {
      en: "A Veracruz son jarocho set in C. Cycle through the first three pads for C–F–G. Use the last two for lighter, higher F and G voicings.",
      tr: "Veracruz'un son jarocho geleneğinden, Do tonunda bir eşlik. İlk üç pad ile Do–Fa–Sol döngüsü kur. Son iki pad Fa ve Sol'u daha tiz ve hafif duyurur."
    },
    chords: bank(concert, [
      ["C", 48, 55, 64], ["F", 41, 53, 57], ["G", 43, 55, 59],
      ["F/A", 57, 60, 65], ["G/B", 59, 62, 67]
    ])
  },
  {
    id: "st-james-infirmary", category: "jazz", title: "St. James Infirmary Blues",
    root: "D", tonicMidi: 50, scaleId: "jazz.bluesMinor", meter: "4/4",
    source: {label: "eNovativePiano · St. James Infirmary Blues", url: "https://enovativepiano.com/storage/lesson_attachments/St._James_Infirmary_Blues_Leadsheet_1581172860.pdf"},
    description: {
      en: "Slow blues in D minor. Start with Dm–A7–Dm. Use Gm and B♭7 for contrasting colour; A7/C♯ resolves up a semitone to the tonic bass.",
      tr: "Re minörde yavaş blues. Re minör–La7–Re minör ile başla. Sol minör ve Si♭7 renk katar. La7/Do♯ akorunun bası yarım ses çıkarak Re'ye çözülür."
    },
    chords: bank(concert, [
      ["Dm", 50, 57, 65], ["A7", 45, 55, 61, 64], ["Gm", 43, 55, 58, 62],
      ["B♭7", 46, 53, 56, 62], ["A7/C♯", 49, 55, 57, 64]
    ])
  },
  {
    id: "when-the-saints", category: "jazz", title: "When the Saints Go Marching In",
    root: "C", tonicMidi: 60, scaleId: "jazz.bluesMajor", meter: "4/4",
    source: {label: "Library of Congress · Ricky Riccardi", url: "https://www.loc.gov/static/programs/national-recording-preservation-board/documents/When-the-Saint-Go-Marching-In_Riccardi.pdf"},
    description: {
      en: "New Orleans jazz in C. Start on C6, take C7 into F, then try Dm7–G7–C6 for the turnaround.",
      tr: "Do tonunda New Orleans cazı. Do6 ile başla, Do7 üzerinden Fa'ya geç. Dönüşte Re minör7–Sol7–Do6 çal."
    },
    chords: bank(concert, [
      ["C6", 48, 55, 57, 64], ["C7", 48, 55, 58, 64], ["F", 41, 53, 57, 60],
      ["Dm7", 50, 57, 60, 65], ["G7", 43, 53, 59, 62]
    ])
  }
];

// Two short public-domain themes provide a repeatable comparison between tunings.
// Project each written pitch separately so the same phrase follows the selected grid.
function comparisonBank(scaleId, scale) {
  const historical = scaleId.startsWith("eu.");
  const offsets = historical ? [0, 2, 4, 5, 7] : [-5, -3, 0, 2, 4];
  const labels = historical ? ["Do", "Re", "Mi", "Fa", "Sol"] : ["Sol ↓", "La ↓", "Do", "Re", "Mi"];
  const theme = historical ? "Ode to Joy" : "Amazing Grace";
  const source = historical
    ? {label: "Beethoven · Symphony No. 9, finale (theme)", url: "https://www.mfiles.co.uk/scores/beethoven-symphony9-4-ode-to-joy-flute.pdf"}
    : {label: "Library of Congress · New Britain (Baptist Harmony)", url: "https://tile.loc.gov/storage-services/service/music/amazinggrace/200038830/200038830.pdf"};
  const phrase = historical ? "3 3 4 5 | 5 4 3 2 | 1 1 2 3 | 3 2 2" : "1 3 5 3 5 4 3 2 1";
  const chords = offsets.map((offset, index) => {
    const octave = Math.floor(offset / 12);
    const writtenStep = offset - 12 * octave;
    const tunedStep = scale.steps.reduce((best, step) =>
      Math.abs(step - writtenStep) < Math.abs(best - writtenStep) ? step : best);
    const pitch = 60 + 12 * octave + tunedStep;
    const midi = Math.round(pitch);
    return {label: labels[index], notes: [{midi, cents: (pitch - midi) * 100}]};
  });
  return {
    id: "tuning-" + scaleId, category: historical ? "world" : "experimental", kind: "arrangement",
    tradition: scale.group, scaleId, title: theme + " · " + scale.label,
    titleTR: (historical ? "Neşeye Övgü" : theme) + " · " + scale.label,
    root: "C", tonicMidi: 60, meter: historical ? "4/4" : "3/4", source,
    ...(historical ? {practicePhrase: [
      [3,1], [3,1], [4,1], [5,1], [5,1], [4,1], [3,1], [2,1],
      [1,1], [1,1], [2,1], [3,1], [3,1.5], [2,0.5], [2,2]
    ]} : {}),
    description: {
      en: "Melody pads in " + scale.label + ", arranged for tuning comparison. Play the opening with pads 1–5 in this order: " + phrase + ".",
      tr: "Akortları karşılaştırmak için " + scale.label + " ile düzenlenmiş ezgi padleri. Girişi 1–5 numaralı padlerde şu sırayla çal: " + phrase + "."
    }, chords
  };
}

const pitchNames = ["C","C♯","D","E♭","E","F","F♯","G","A♭","A","B♭","B"];
const originalTraditions = {"auld-lang-syne": "Scotland", greensleeves: "England", "la-bamba": "Mexico"};

function degreePreset({scaleId, title, tonicMidi, source, meter = "", degrees, en, tr, kind = "arrangement", titleTR, practicePhrase}) {
  const scale = studioScales[scaleId];
  const chords = degrees.map(degreeOrChord => {
    const degrees = Array.isArray(degreeOrChord) ? degreeOrChord : [degreeOrChord];
    const notes = degrees.map(degree => {
      if (!scale.octavePeriodic && (degree < 0 || degree >= scale.steps.length)) {
        throw new RangeError("Degree outside the documented pitch range of " + scaleId);
      }
      const size = scale.steps.length;
      const pitch = tonicMidi + scale.steps[((degree % size) + size) % size] + 12 * Math.floor(degree / size);
      const midi = Math.round(pitch);
      return {midi, cents: (pitch - midi) * 100};
    });
    return {label: notes.map(({midi}) => pitchNames[midi % 12] + (Math.floor(midi / 12) - 1)).join("–"), notes};
  });
  return {
    id: "repertoire-" + scaleId, title, titleTR, tonicMidi, root: pitchNames[tonicMidi % 12], scaleId,
    category: scaleId.startsWith("tr.") ? "turkish" : scaleId.startsWith("jazz.") ? "jazz" : "world",
    tradition: scale.group, kind, meter, source, description: {en, tr}, chords,
    ...(practicePhrase ? {practicePhrase} : {})
  };
}

// The pitch durations in these individual SymbTr scores informed the choice of
// response notes. Each bank places the final first, followed by original responses.
const ottomanScores = [
  ["ussak", "Gamzedeyim Devâ Bulmam", "Sofyan · 4/4", 57, [3,2,4,5], "ussak--sarki--sofyan--gamzedeyim_deva--tatyos_efendi"],
  ["huseyni", "Çeçen Kızı", "Nîm Sofyan · 2/4", 57, [4,3,2,6], "huseyni--oyunhavasi--nimsofyan--cecen_kizi--tanburi_cemil_bey"],
  ["buselik", "Edâ ile", "Aksak · 9/8", 57, [2,4,3,1], "buselik--sarki--aksak--eda_ile--dede_efendi"],
  ["hicazkar", "Hicazkâr Saz Semâisi · Tanbûrî Cemil Bey", "Aksak Semâî · 10/8", 55, [5,4,3,2], "hicazkar--sazsemaisi--aksaksemai----tanburi_cemil_bey"],
  ["sedaraban", "Şedaraban Saz Semâisi · Tanbûrî Cemil Bey", "Aksak Semâî · 10/8", 50, [3,4,2,1], "sedaraban--sazsemaisi--aksaksemai----tanburi_cemil_bey"],
  ["suzidil", "Sûzidil Peşrevi · Tanbûrî Ali Efendi", "Devr-i Kebîr", 52, [4,3,6,4], "suzidil--pesrev--devrikebir----tanburi_ali_efendi"],
  ["suzinak", "Sûzinak Peşrevi · Tatyos Efendi", "Çenber", 55, [4,3,5,2], "suzinak--pesrev--cenber----tatyos_efendi"],
  ["segah-a", "Olmaz İlâç Sîne-i Sad Pâreme", "Curcuna · 10/8", 59, [2,5,1,3], "segah--sarki--curcuna--olmaz_ilac--haci_arif_bey"],
  ["kurdilihicazkar", "Kürdîlihicazkâr Peşrevi · Tanbûrî Cemil Bey", "Muhammes", 55, [4,6,3,2], "kurdilihicazkar--pesrev--muhammes----tanburi_cemil_bey"],
  ["saba", "Nigâh-ı Mestine · Hacı Ârif Bey", "Devr-i Hindî · 7/8", 57, [2,6,4,5], "saba--sarki--devrihindi--nigah-i_mestine--haci_arif_bey"]
];
const ottoman = ottomanScores.map(([id,title,meter,tonicMidi,[a,b,c,d],slug]) =>
  degreePreset({
    scaleId: "tr." + id, title, meter, tonicMidi, degrees: [0,a,b,c,[0,d]],
    source: {label: "SymbTr · " + title, url: "https://github.com/MTG/SymbTr/blob/246bbe362ef17cf9d200b5296e06473f29768be3/txt/" + slug + ".txt"},
    en: "Use pad 1 for the final. Pads 2–4 answer on pitches prominent in the score. Pad 5 adds a response above the final. This accompaniment uses the studio tonic and tuning.",
    tr: "Birinci padde karar ver. 2–4. padlerle eserin notasında öne çıkan perdelere cevap ver. Beşinci padde karar sesiyle birlikte bir perde daha duyulur. Eşlik stüdyodaki karar perdesine ve akorda taşınmıştır."
  }));

const ottomanVariants = [
  ["tr.ussak-lower1", "repertoire-tr.ussak", [0,1,2,3,[0,4]]],
  ["tr.ussak-lower2", "repertoire-tr.ussak", [0,1,2,3,[0,4]]],
  ["tr.segah-b", "repertoire-tr.segah-a", [0,1,2,5,[0,6]]],
  ["tr.hicaz-b", "bir-sevda-geldi-basima", [[0,4],1,2,5,[3,6]]],
  ["tr.nihavend-yeden53", "uskudara-gider-iken", [[0,4],2,5,6,7]],
  ["tr.nihavend-aeu-yeden", "uskudara-gider-iken", [[0,4],2,5,6,7]],
  ["tr.nihavend-hicaz53", "uskudara-gider-iken", [[0,4],2,4,5,6]],
  ["tr.nihavend-aeu-hicaz", "uskudara-gider-iken", [[0,4],2,4,5,6]],
  ["tr.nihavend-song-aeu", "kimseye-etmem-sikayet", [[-10,-5,0],[-5,1],[0,2,5],[-7,0],[-5,-1,1]]]
].map(([scaleId, parentId, degrees]) => {
  const base = [...originalSongs, ...ottoman].find(song => song.id === parentId);
  const label = studioScales[scaleId].label.split(" · ").slice(1).join(" · ");
  return degreePreset({
    scaleId, title: base.title + " · " + label, meter: base.meter, tonicMidi: base.tonicMidi, degrees, source: base.source,
    en: "An alternate tuning of this accompaniment. Play the five pads slowly, compare their individual pitches, and return to pad 1.",
    tr: "Eserin eşliği için alternatif akort. Beş padi yavaşça çal, her sesin perdesini karşılaştır ve birinci padde karara dön."
  });
});

const radif = [
  ["shur","Kereshmeh · Šur",55,[0,1,2,3,[0,3]]],
  ["nava","Gardunieh · Navā",55,[0,3,4,2,[0,4]]],
  ["segah","Zābol · Segāh",57,[0,2,3,1,[0,2]]],
  ["chahargah","Darāmad-e avval · Čahārgāh",60,[0,1,2,4,[0,3]]],
  ["homayun","Čakāvak · Homāyun",55,[0,2,3,4,[0,3]]],
  ["mahur","Dād · Māhur",60,[0,3,4,5,[0,4]]],
  ["rast-panjgah","Parvāneh · Rāst-Panjgāh",60,[0,4,3,1,[0,4]]]
].map(([id,title,tonicMidi,degrees]) => degreePreset({
  scaleId: "ir." + id, title, tonicMidi, degrees,
  source: {label:"Mirzā Abdollāh radif · Dariush Talā’i, Al Sur", url:"https://www.medieval.org/music/world/cds/als116.html"},
  en: "Listen to Talā’i’s radif for the melodic path of this gusheh. Answer the recording with single tones on pads 1–4 or a two-note drone on pad 5. The intervals and transposition follow the studio model.",
  tr: "Bu guşenin ezgi seyrini Talā’i’nin radif kaydından dinle. İlk dört padde tek sesle, beşincide çift sesli demle cevap ver. Aralıklar ve transpozisyon stüdyodaki modele aittir."
}));

const arabicRepertoire = [
  ["rast","Ya Shadi al-Alhan","rast",60,[0,2,3,4,[0,4]]],
  ["bayati","Imlali al-Aqdaha Sirfan","bayati",62,[0,1,2,3,[0,3]]],
  ["hijaz","Qadduka al-Mayyas","hijaz",62,[0,1,2,3,[0,4]]],
  ["kurd","Dulab Kurd","kurd",62,[0,1,2,4,[0,3]]],
  ["nahawand","Sama‘i Nahawand · Mesut Cemil","nahawand",60,[0,2,4,5,[4,6]]],
  ["ajam","Tal‘a Min Beit Abuha","ajam",58,[0,2,3,4,[0,4]]],
  ["bayati-shuri","Ah Ya Hilu","bayati_shuri",62,[0,1,3,4,[3,5]]],
  ["suznak","Tahmila Suznak","suznak",60,[0,2,4,5,[4,6]]],
  ["nikriz","Bayna Qasiyun wa Rabwa","nikriz",60,[0,2,3,4,[0,4]]],
  ["nahawand-kurd","Dulab Nahawand · upper Kurd","nahawand",60,[0,2,4,5,[4,6]]],
  ["rast-nahawand","Mala al-Kasat · upper Nahawand","rast",60,[0,2,4,5,[4,6]]],
  ["huzam","Ya Ghusna Naqa","huzam",64,[0,1,2,3,[2,4]]],
  ["jins-sikah","Hayhat Yabu al-Zuluf · Jins Sikah","jins/sikah",64,[0,1,2,[0,1],[0,2]]],
  ["jins-saba","Dulab Saba · Sabri al-Mudallal","jins/saba",62,[0,1,2,3,[0,2]]]
].map(([id,title,slug,tonicMidi,degrees]) => {
  const fragment = slug.startsWith("jins/");
  return degreePreset({
    scaleId: "ar." + id, title, tonicMidi, degrees,
    source: {label:"MaqamWorld · " + title, url:"https://www.maqamworld.com/en/" + (fragment ? slug : "maqam/" + slug) + ".php"},
    en: fragment
      ? "Practice the short jins heard in the linked performance. Play the single notes in order and return on a two-note drone. The pads stay inside the documented fragment."
      : "MaqamWorld lists this performance in the maqam family. Play an original response using the five pads. Hold the last interval, then return to the first pad. The keyboard root and upper jins follow this studio setting.",
    tr: fragment
      ? "Kaynakta duyulan kısa cinsi çalış. Tek sesli padleri sırayla çal, sonra iki sesli demle dön. Padler bu cinsin belgelenmiş ses alanı içindedir."
      : "MaqamWorld bu icrayı ilgili makam ailesinde listeler. Beş padle kendi cevabını çal. Son aralığı tut, sonra birinci pade dön. Klavye kararı ve üst cins stüdyodaki ayara göredir."
  });
});

const apolytikia = "https://music.samonastery.org/Chrys/bm0280_Resurrectional%20Apolytikia.pdf";
const byzantine = [
  ["first","Tou lithou sfragisthentos",62,1,[0,1,2,3,[0,3]]],
  ["second","Ote katilthes",55,2,[0,1,2,3,[0,2]]],
  ["third","Euphrainestho ta ourania",53,3,[0,2,3,4,[0,4]]],
  ["first-plagal","Ton synanarchon Logon",62,5,[0,2,3,4,[0,4]]],
  ["second-plagal","Angelikai dynameis",62,6,[0,1,2,3,[0,3]]],
  ["fourth-plagal","Ex ypsous katilthes",60,8,[0,2,3,4,[0,4]]],
  ["grave","Cherubic Hymn · Gregory",59,"https://music.samonastery.org/Chrys/b0500_Cherubic%20Hymn%20-%20Mode%207%20-%20Gregory.pdf",[0,1,2,3,[0,4]]],
  ["fourth","Anoixo to stoma mou",64,"https://heiup.uni-heidelberg.de/catalog/view/1240/2120/110373#page=25",[0,1,2,3,[0,3]]]
].map(([id,title,tonicMidi,sourcePage,degrees]) => degreePreset({
  scaleId: "byz." + id, title, tonicMidi, degrees,
  source: {
    label: id === "fourth" ? "Heidelberg University Publishing · Ode I, fourth mode" : "St Anthony’s Monastery · " + title,
    url: typeof sourcePage === "number" ? apolytikia + "#page=" + sourcePage : sourcePage
  },
  en: "Sing the hymn from the source over the ison on pad 1. Use pads 2–4 to check pitches and pad 5 to sound an interval over the ison. These reference pitches follow the studio’s mode model.",
  tr: "Kaynakta verilen ilahiyi birinci paddeki ison üzerinde söyle. Perdeleri 2–4. padlerle kontrol et. Beşinci pad isona ikinci bir ses ekler. Referans sesleri stüdyodaki mod modelini izler."
}));

const worldExamples = [
  {
    scaleId: "asia.pelog-m0002", title: "Ladrang Wilujeng · pélog pathet lima", tonicMidi: 60, degrees: [-4,-3,-2,0,1],
    source: {label: "Balungan notation · Wilujeng, pélog lima", url: "https://gamelanbvg.com/gendhing/pdf/p5/Wilujeng.pdf"},
    en: "First two groups of the ompak, using the catalogued pélog tuning. Pads 1–5 sound low 4, low 5, low 6, 1, 2. Play 4 3 4 5 | 4 3 1 2.",
    tr: "Ompak bölümünün ilk iki kümesini katalogdaki pélog akorduyla çal. Padler sırayla pes 4, pes 5, pes 6, 1 ve 2 seslerini verir. Pad sırası 4 3 4 5 | 4 3 1 2."
  },
  {
    scaleId: "asia.slendro-m0001", title: "Ladrang Wilujeng · sléndro manyura", tonicMidi: 60, degrees: [-1,0,1,2,3],
    source: {label: "Oxford University, Bate Collection · Montagu, p. 11", url: "https://jeremymontagu.co.uk/GamelanHandbook.pdf#page=11"},
    en: "The buka begins with a rest, then pads 2 4 3 | 1 2 3 4. Pad 1 supplies the low 6. This version uses the catalogue’s sléndro instrument tuning.",
    tr: "Buka bir susla başlar. Ardından 2 4 3 | 1 2 3 4 sırasıyla çal. Birinci pad pes 6 sesidir. Bu düzenleme katalogdaki sléndro çalgı akordunu kullanır."
  },
  {
    scaleId: "asia.koto-m0420", title: "Sakura Sakura", tonicMidi: 62, degrees: [1,2,3,4,5], meter: "4/4",
    practicePhrase: [[1,1], [1,1], [2,2], [1,1], [1,1], [2,2]],
    source: {label: "National Museum of Ethnology, Japan · P01708B01", url: "https://htq-fs.minpaku.ac.jp/trackInfo/P01708B01"},
    en: "Play the opening 1 1 2 | 1 1 2. Five measured koto pitches supply A, B, C, E, F in this transposition. The museum recording documents a separate performance.",
    tr: "Girişi 1 1 2 | 1 1 2 sırasıyla çal. Bu transpozisyonda La, Si, Do, Mi, Fa için beş ölçülmüş koto perdesi kullanılır. Müze kaydı eserin ayrı bir icrasıdır."
  },
  {
    scaleId: "asia.thai-7", title: "Lao Duang Duen", tonicMidi: 60, degrees: [0,1,2,4,5],
    source: {label: "University of Washington · Thai Journal Index", url: "https://digitalcollections.lib.washington.edu/digital/collection/ThaiIndex/id/274/"},
    en: "Five response tones for practicing with the Thai song. Try 1 2 3 | 5 4 1 and shape the last tone. This original response uses the studio seven-equal model.",
    tr: "Tayland şarkısına eşlik için beş cevap perdesi. 1 2 3 | 5 4 1 çal ve son sesi işle. Bu özgün cevap, stüdyonun yedi eşit aralık modelini kullanır."
  },
  {
    scaleId: "asia.korea-m0240", title: "Sangnyeongsan", tonicMidi: 57, degrees: [0,1,2,3,4],
    source: {label: "National Gugak Center · Yeongsanhoesang, Sangnyeongsan", url: "https://www.youtube.com/watch?v=RzG6_BWNeFg&t=25s"},
    en: "Listen to the ensemble from 0:25, then play a slow reply on pads 1, 3 and 4. The five tones use the separately catalogued Sangyongsan vocal measurement.",
    tr: "Topluluğu 0:25’ten itibaren dinle. 1, 3 ve 4. padlerde yavaş bir cevap çal. Beş sesin aralıkları, ayrı bir Sangyongsan vokal ölçümünden gelir."
  },
  {
    scaleId: "americas.peru-m0153", title: "Pariwa · Q’eros", tonicMidi: 60, degrees: [0,2,4,[0,2],[0,4]],
    source: {label: "Holly Wissler · Pukllay taki, Pariwa", url: "https://www.scielo.org.pe/scielo.php?pid=S0254-92122010000100005&script=sci_arttext&tlng=es"},
    en: "The source documents the Pariwa song about an Andean flamingo. Make a three-tone reply with pads 1–3, or pair tones on 4 and 5. This arrangement selects three pitches from the separate K’ero 2 measurement.",
    tr: "Kaynak, bir And flamingosunu anlatan Pariwa’yı anlatır. İlk üç padle cevap çal, 4 ve 5 ile sesleri çiftle. Bu düzenlemenin üç perdesi ayrı bir K’ero 2 ölçümünden seçildi."
  },
  {
    scaleId: "africa.likembe-m0196", title: "Yani manguchata kumufweta", tonicMidi: 55, degrees: [0,2,4,1,3],
    source: {label: "Gerhard Kubik · Chisende, Fig. 2 (B10451)", url: "https://journal.ru.ac.za/index.php/africanmusic/article/download/1097/572/574"},
    en: "Consult the introductory tuning-check phrase in Kubik’s transcription of take B10451. Alternate pads 1–3 with 4–5 for your own two-part response. The pitches come from the separate B10618 tuning.",
    tr: "Kubik’in B10451 kaydından yazdığı akort kontrolü girişini incele. Kendi iki partili cevabın için 1–3. padlerle 4–5. padleri sırayla çal. Buradaki perdeler ayrı B10618 akordundan gelir."
  },
  {
    scaleId: "americas.bolivia-m0045", title: "Kacharpaya", tonicMidi: 55, degrees: [0,2,4,1,3],
    source: {label: "Smithsonian Folkways · Kacharpaya", url: "https://folkways.si.edu/kacharpaya/music/track/smithsonian"},
    en: "Use the recording as a reference for a panpipe response. Divide pads 1–3 and 4–5 between two players and alternate short calls. The pitches use the catalogued Bolivian pipe sample.",
    tr: "Panflütle cevap verirken kaynak kaydı dinle. İlk üç padi bir çalgıcı, son ikisini diğeri çalsın. Kısa motiflerle karşılıklı cevap verin. Perdeler katalogdaki Bolivya panflütü örneğinden gelir."
  },
  {
    scaleId: "americas.brazil-m0154", title: "Caboré · Sebastião Biano", tonicMidi: 60, degrees: [0,1,2,3,5],
    source: {label: "Instituto Memória Musical Brasileira · Banda de Pífanos de Caruaru", url: "https://immub.org/album/banda-de-pifanos-de-caruaru"},
    en: "Practice a pífano reply using pads 1 2 3 | 5 3 1. Listen to Caboré for the ensemble phrasing. This original response uses a separate measured flute from the catalogue.",
    tr: "1 2 3 | 5 3 1 padleriyle pífano için bir cevap çalış. Topluluğun cümlelerini Caboré kaydından dinle. Bu özgün cevap, katalogda ölçülmüş ayrı bir flütün perdelerini kullanır."
  }
].map(degreePreset);

const jazzSources = {
  soWhat: ["So What", "City University London · Kind of Blue analysis", "https://openaccess.city.ac.uk/id/eprint/8397/3/Playing_outside_-_excursions_from_the_tonality_in_jazz_improvisation_-_vol1.pdf#page=125"],
  bags: ["Bags’ Groove", "Milt Jackson · lead sheet", "https://effendi.me/jazz/all/Bags_Groove_C.pdf"],
  train: ["Take the “A” Train", "Billy Strayhorn · lead sheet", "https://www.swiss-jazz.ch/standards-jazz/TakeThTrain.pdf"],
  inner: ["Inner Urge", "Arthur White · Joe Henderson analysis", "https://youthjazz.us/wp-content/uploads/2019/02/umi-uncg-1618.pdf#page=33"],
  tunisia: ["A Night in Tunisia", "Chopin University of Music · lead sheet", "https://chopin.edu.pl/uploaded_files/1713564210_1713521803a-night-in-tunisia.pdf"],
  nica: ["Nica’s Dream", "University of New Hampshire · lead sheet", "https://cola.unh.edu/sites/default/files/media/2025-08/2025-jazz-lead-sheets.pdf#page=3"],
  caravan: ["Caravan", "Juan Tizol & Duke Ellington · changes", "https://nielsdalgaard.com/jazz-standards/caravan/"],
  juju: ["JuJu", "Wayne Shorter · lead sheet", "https://www.swiss-jazz.ch/standards-jazz/Ju-Ju.pdf"],
  misbehavin: ["Ain’t Misbehavin’", "Fats Waller & Harry Brooks · changes", "https://nielsdalgaard.com/jazz-standards/aint-misbehavin/"],
  saints: ["When the Saints Go Marching In", originalSongs[8].source.label, originalSongs[8].source.url]
};

// Several tunes offer two ways to colour the same chord. Name the choice in
// the picker so performers can distinguish it before loading the bank.
const jazzModeNames = {
  dorian: ["Dorian", "Doryen"],
  bebopDorian: ["Bebop Dorian", "Bebop Doryen"],
  mixolydian: ["Mixolydian", "Miksolidyen"],
  bebopDominant: ["Dominant bebop", "Dominant bebop"],
  phrygianDominant: ["Phrygian dominant", "Frigyen dominant"],
  diminishedHalfWhole: ["Half–whole diminished", "Yarım–tam eksilmiş"]
};

// Each row identifies one harmonic moment in the piece and the chord tones
// available there. Chromatic passing tones have their own single-note pads.
const jazzExamples = [
  ["dorian","soWhat",50,"Dm7",[[0,3,6],[1,4,7],[0,2,4,6],5,[0,3,5]],
    "Answer the bass on pads 2–1. Pad 4 brings out B natural in the D section.", "Re bölümünde basa 2–1 ile cevap ver. Dördüncü pad Si natüreli duyurur."],
  ["mixolydian","bags",53,"F7",[[0,2,6],[2,6,8],[0,4,6],5,[0,2,4]],
    "Comp on the F7 bars of the blues with pads 1–3. Use D on pad 4 as the thirteenth.", "Blues’un Fa7 ölçülerinde ilk üç padle eşlik et. Dördüncü paddeki Re, on üçüncü sestir."],
  ["lydian","inner",53,"Fmaj7(♯11)",[[0,2,6],[2,4,6],3,[0,3,6],[1,4,6]],
    "Follow Henderson’s opening half-diminished passage into Fmaj7. Pad 3 introduces B, its raised fourth.", "Henderson’un girişteki yarı eksilmiş bölümünden Fa maj7’ye geç. Üçüncü pad Si sesini, yani artırılmış dörtlüyü verir."],
  ["locrian","tunisia",52,"Em7♭5",[[0,2,4,6],[0,2,4],1,3,[2,4,6]],
    "Use these voicings on Em7♭5 before A7. Contrast F on pad 3 with the E pedal.", "La7 öncesindeki Mi minör7♭5 için bu çevrimleri kullan. Üçüncü paddeki Fa ile Mi pedalını karşılaştır."],
  ["melodicMinor","nica",58,"B♭m(maj7)",[[0,2,4,6],[2,4,6],5,[1,4,6],[0,4]],
    "Colour the opening minor-major harmony with G and A. Alternate pads 1 and 2, then try the ninth on pad 4.", "Girişteki minör-majör akoru Sol ve La ile renklendir. 1 ve 2. padleri değiştir, sonra dördüncü padde dokuzluyu dene."],
  ["lydianDominant","train",50,"D7(♯11)",[[0,2,6],[2,3,6],3,1,[0,3,6]],
    "Use these five options for the D7 colour in the A section. The G♯ on pad 3 is its sharp eleventh.", "A bölümünün Re7 akorunda bu beş seçeneği kullan. Üçüncü paddeki Sol♯, artırılmış on birlidir."],
  ["altered","tunisia",57,"A7alt",[[0,3,6],[3,4,6],1,2,[0,5,6]],
    "Use a short altered A7 response before D minor. Pads 3 and 4 give the flat and sharp ninth.", "Re minöre dönmeden önce altere La7 ile kısa bir cevap çal. 3 ve 4. padler pes ve tiz dokuzluyu duyurur."],
  ["locrianNatural2","inner",54,"F♯m7♭5",[[0,2,4,6],[2,4,6],1,[0,1,4],[0,2]],
    "Try G♯ as the natural ninth over the opening F♯ half-diminished harmony. Alternate pads 1 and 4.", "Girişte Fa♯ yarı eksilmiş akoru üzerinde Sol♯ sesini natürel dokuzlu olarak dene. 1 ve 4. padleri değiştir."],
  ["phrygianDominant","caravan",60,"C7(♭9)",[[0,2,6],[1,2,6],1,5,[0,4,6]],
    "Play over the long C7 in the A section. Answer E with D♭ on pad 3 before the return to F minor.", "A bölümündeki uzun Do7 üzerinde çal. Fa minöre dönüşten önce Mi’ye üçüncü paddeki Re♭ ile cevap ver."],
  ["wholeTone","juju",59,"B7(♯5)",[[0,2,4],[0,2,5],3,[1,3,5],[2,4,5]],
    "Alternate the augmented triads on pads 1 and 4 over B7♯5. Pad 3 singles out the tritone.", "Si7♯5 üzerinde 1 ve 4. padlerdeki artık üçlüleri değiştir. Üçüncü pad tritonu tek başına verir."],
  ["diminishedHalfWhole","caravan",60,"C7(♭9)",[[0,3,7],[1,3,5,7],1,4,[0,5,7]],
    "Colour the opening C7 with D♭ and F♯. Pad 2 gives the diminished upper structure above C.", "Girişteki Do7’yi Re♭ ve Fa♯ ile renklendir. İkinci pad, Do bası üzerinde eksilmiş üst akoru verir."],
  ["diminishedWholeHalf","misbehavin",52,"E°7",[[0,2,4,6],[2,4,6],1,3,[0,4]],
    "Use E diminished between E♭ and F minor. Alternate the chord on pad 1 with the passing notes on pads 3–4.", "Mi♭ ile Fa minör arasında Mi eksilmiş akorunu kullan. Birinci paddeki akora 3–4. padlerdeki geçiş sesleriyle cevap ver."],
  ["bebopDominant","bags",53,"F7",[[0,2,4,6],6,7,8,[2,4,6]],
    "On the F7 bars, play 2–3–4 for E♭–E–F. Bring the chord back on pad 1.", "Fa7 ölçülerinde Mi♭–Mi–Fa geçişi için 2–3–4 çal. Birinci padle akora dön."],
  ["bebopMajor","saints",60,"C6",[[0,2,4,6],4,5,6,[2,4,6]],
    "At the tonic C6, walk up G–A♭–A on pads 2–3–4. Alternate the full chord and its upper voices.", "Karardaki Do6 üzerinde 2–3–4 ile Sol–La♭–La çık. Tam akorla üst sesleri sırayla kullan."],
  ["bebopDorian","soWhat",50,"Dm7",[[0,2,5,7],2,3,4,[0,4,6]],
    "Add a chromatic passing tone to the D Dorian section. Pads 2–3–4 play F–F♯–G over Dm7.", "Re Doryen bölümüne kromatik geçiş sesi ekle. Re minör7 üzerinde 2–3–4 padleriyle Fa–Fa♯–Sol çal."]
].map(([id,work,tonicMidi,chord,degrees,en,tr]) => {
  const [name,label,url] = jazzSources[work];
  const baseTitle = name + " · " + chord;
  const modes = jazzModeNames[id];
  return degreePreset({
    scaleId: "jazz." + id, title: modes ? baseTitle + " · " + modes[0] : baseTitle,
    titleTR: modes && baseTitle + " · " + modes[1], tonicMidi,
    meter: work === "juju" ? "3/4" : "4/4", degrees, en, tr, source: {label,url}
  });
});

const katibimOpening = {
  ...degreePreset({
    scaleId: "tr.nihavend", title: "Kâtibim · vocal opening", titleTR: "Kâtibim · sözlü giriş", tonicMidi: 55,
    kind: "song", meter: "Nîm Sofyan · 2/4", degrees: [0,4,5,6,3],
    practicePhrase: [[1,.75], [2,.25], [2,.5], [2,.5], [3,.25], [2,.25], [3,.25], [4,.25], [2,.5], [2,.5]],
    source: {label: "TRT 10888 · Üsküdar’a Gider İken", url: originalSongs[3].source.url},
    en: "Start the sung line on G: 1 2 2 2 | 3 2 3 4 2 2. Pad 5 is C for the next phrase. Follow the linked notation for durations.",
    tr: "Sözlü bölüme Sol ile gir. 1 2 2 2 | 3 2 3 4 2 2 sırasıyla çal. Sonraki cümlenin Do sesi beşinci paddir. Süreleri kaynak notadan takip et."
  }), id: "katibim-vocal-opening"
};

// Five original performance voicings or response notes per listening reference.
// Only the source recordings carry the composers' original performances.
const twoRivers = {label:"Pi Recordings · Amir ElSaffar, Two Rivers", url:"https://pirecordings.com/albums/two-rivers/"};
const microtonalJazz = [
  {
    id:"menba-bayat", title:"Menba’ / Jourjina · Bayat", country:"Iraq / United States",
    scaleId:"ar.bayati",tonicMidi:62,source:twoRivers,degrees:[[0,4],1,[0,1,4],[3,6],[0,2,4]],
    practicePhrase: [[1,2], [2,1], [3,1], [4,2], [5,2]],
    en:"Hold the D–A drone on pad 1, answer with the neutral second on pad 2, then combine them on pad 3. This response to ElSaffar’s Bayat uses the studio’s Bayati reference.",
    tr:"1. padde Re–La demi tut, 2. padde nötr ikinci dereceyle cevap ver, 3. padde sesleri birleştir. ElSaffar’ın Bayat icrasına bu cevap, stüdyonun Bayati akordunu kullanır."
  },
  {
    id:"e-half-flat-blues", title:"Blues in E Half-Flat · quarter-tone blues", titleTR:"Blues in E Half-Flat · çeyrek sesli blues",
    country:"Iraq / United States",scaleId:"edo.24",tonicMidi:64,source:twoRivers,
    degrees:[[-1,13,19],[9,17,23],[-1,5,13],[13,21,27],[-1,6,13]],
    practicePhrase: [1,1,1,1,2,2,1,3,4,2,5,4].map(finger => [finger,4]),
    en:"The E grid places the tonic on pad 1 half a semitone below E. Play 1–2–1–4 as a blues response. Compare the thirds on 3 and 5; only the inner voice rises by 50 cents. These voicings are an original exercise.",
    tr:"Mi ızgarasında 1. padin kararı Mi’nin 50 sent altındadır. Blues cevabı için 1–2–1–4 çal. 3 ve 5’i karşılaştır: yalnız iç ses 50 sent yükselir. Akorlar bu alıştırma için yazıldı."
  },
  {
    id:"lost-spirit-31",title:"Lost Spirit · 31-EDO improvisation",titleTR:"Lost Spirit · 31-EDO doğaçlama",
    country:"Australia",scaleId:"edo.31",tonicMidi:60,
    source:{label:"Budjarn Lambeth · Lost Spirit (Microtonal Improvisation in 31EDO)",url:"https://budjarnlambeth.bandcamp.com/track/lost-spirit-microtonal-improvisation-in-31edo"},
    degrees:[[0,8,18],[0,9,18],[0,10,18],[5,13,23],[0,18,26]],
    practicePhrase: [[1,2], [2,1], [3,1], [4,2], [5,2]],
    en:"Hold the C bass and listen to the middle voice climb by one 31-EDO step across pads 1, 2 and 3. Answer on 4 and settle on 5. The pad progression is a new response to Lambeth’s recorded improvisation.",
    tr:"Do basını tut. 1, 2 ve 3. padlerde iç ses her adımda oktavın 31’de biri kadar yükselir. 4. padle cevap verip 5’te dinlen. Bu eşlik, Lambeth’in kaydedilmiş doğaçlamasına özgün bir cevaptır."
  }
].map(entry=>({...degreePreset(entry),id:entry.id,category:"jazz",style:"microtonal-jazz",country:entry.country}));

const exampleCountries = {
  "asia.thai-7":"Thailand","asia.slendro-m0001":"Indonesia","asia.pelog-m0002":"Indonesia",
  "asia.koto-m0420":"Japan","asia.korea-m0240":"Korea","africa.likembe-m0196":"Angola",
  "americas.peru-m0153":"Peru","americas.bolivia-m0045":"Bolivia","americas.brazil-m0154":"Brazil"
};

const comparisonBanks = Object.entries(studioScales)
  .filter(([id]) => id.startsWith("eu.") || id.startsWith("edo."))
  .map(([id, scale]) => comparisonBank(id, scale));

// Editable accompaniment voicings in concert pitch. Each phrase is a short
// practice loop. The fifth pad offers a variation or a transition.
const popularVoicings = {
  "G": [43, 55, 59, 62], "B": [47, 54, 59, 63], "C": [48, 55, 60, 64],
  "Cm": [48, 55, 60, 63], "G5": [43, 50, 55], "Em": [52, 55, 59, 64],
  "D": [50, 57, 62, 66], "D/F♯": [42, 50, 57, 62], "Am": [45, 52, 57, 60],
  "G/B": [47, 55, 59, 62], "F": [41, 53, 57, 60], "Dm": [50, 57, 62, 65],
  "A♭": [44, 51, 56, 60], "Fm": [41, 53, 56, 60], "B♭": [46, 53, 58, 62],
  "Cm/E♭": [51, 55, 60, 63], "B♭m": [46, 53, 58, 61], "G♭add9": [42, 54, 56, 58, 61],
  "E♭m": [51, 54, 58, 63], "E♭sus2": [51, 53, 58, 63], "Am/E": [40, 52, 57, 60],
  "E": [40, 52, 56, 59], "A": [45, 52, 57, 61], "C♯m7/G♯": [44, 49, 52, 59],
  "F♯m7": [42, 52, 57, 61], "Bm7": [47, 54, 57, 62], "E/G♯": [44, 52, 59, 64]
};

const popularSongs = [
  {id:"radiohead-creep", artist:"Radiohead", title:"Creep", tonic:55, mode:"Major",
    pads:["G","B","C","Cm","G5"], phrase:[1,2,3,4],
    en:"Hold each chord for a bar. Listen to the third fall from E to E-flat as C turns to C minor. Pad 5 gives you an open G.",
    tr:"Her akoru bir ölçü tut. Do majörden Do minöre geçerken Mi sesinin Mi bemole inişini dinle. Beşinci pad açık Sol beşlisini verir.",
    source:["GrooveSheet","https://www.groovesheet.net/explore/creep-radiohead-efb23b07/chords"]},
  {id:"cranberries-zombie", artist:"The Cranberries", title:"Zombie", tonic:52, mode:"Natural Minor",
    pads:["Em","C","G","D","D/F♯"], phrase:[1,2,3,4],
    en:"Play the four-bar loop on pads 1–4. For a descending bass line back to E, substitute pad 5 for pad 4.",
    tr:"Dört ölçülük döngüyü 1–4. padlerle çal. Mi’ye dönerken basta Sol–Fa diyez–Mi inişi için 4 yerine 5’i kullan.",
    source:["Open Guitar Chords","https://openguitarchords.com/songs/zombie-chords"]},
  {id:"kavinsky-nightcall", artist:"Kavinsky", title:"Nightcall", tonic:57, mode:"Natural Minor",
    pads:["Am","G/B","F","Dm","Em"], phrase:[1,2,3,4],
    en:"Arpeggiate pads 1–4 for the verse. The B bass of pad 2 rises out of A while the upper voices move down.",
    tr:"Kıta eşliği için 1–4. padleri arpejle çal. İkinci padde bas La’dan Si’ye çıkarken üst sesler iner.",
    source:["GuitarTabs · Nightcall","https://www.guitartabs.cc/tabs/k/kavinsky/nightcall_tab_ver_3.html"]},
  {id:"kavinsky-pacific-coast-highway", artist:"Kavinsky", title:"Pacific Coast Highway", tonic:48, mode:"Natural Minor",
    pads:["A♭","Cm","Fm","B♭","Cm/E♭"], phrase:[1,2,1,3],
    en:"For this synth accompaniment study, cycle 1–2–1–3 over a steady kick. Use pad 5 to bring E-flat into the bass of C minor.",
    tr:"Bu synth eşlik alıştırmasında sabit bir kick üzerinde 1–2–1–3 çal. Do minörün basına Mi bemol getirmek için 5’i kullan.",
    source:["Chordify","https://chordify.net/chords/kavinsky-songs/pacific-coast-highway-chords"]},
  {id:"daft-punk-within", artist:"Daft Punk", title:"Within", tonic:58, mode:"Natural Minor",
    pads:["B♭m","G♭add9","E♭m","A♭","E♭sus2"], phrase:[1,2,3,4],
    en:"Follow the chorus harmony on pads 1–4. Alternate 5 and 3 to hear the suspended second resolve into the minor third.",
    tr:"Nakaratın eşliğini 1–4. padlerle çal. 5’ten 3’e geçerken ikinci derecenin minör üçlüye çözülmesini dinle.",
    source:["Chords and Tabs · Within","https://www.chords-and-tabs.net/song/name/daft-punk-within"]},
  {id:"daft-punk-giorgio-by-moroder", artist:"Daft Punk", title:"Giorgio by Moroder", tonic:57, mode:"Natural Minor",
    pads:["Am","Em","F","G","Am/E"], phrase:[1,2,1,2,3,4,2,2],
    en:"Start the synth section by alternating A minor and E minor. Move to F and G, then hold E minor before restarting the exercise.",
    tr:"Synth bölümüne La minör ve Mi minörü değiştirerek gir. Fa ve Sol’e geç, ardından döngüye dönmeden Mi minörü tut.",
    source:["VChords","https://vchords.com/en/chords/daft-punk/giorgio-by-moroder-22941"]},
  {id:"daft-punk-veridis-quo", artist:"Daft Punk", title:"Veridis Quo", tonic:57, mode:"Natural Minor",
    pads:["Dm","G","Am","F","E"], phrase:[1,2,3,4],
    en:"Play the repeating four-chord synth accompaniment. Try short arpeggios on 1 and 2 and sustained chords on 3 and 4.",
    tr:"Tekrarlanan dört akorlu synth eşliğini çal. 1 ve 2’de kısa arpejler, 3 ve 4’te uzun akorlar dene.",
    source:["Chordlines","https://www.chordlines.com/daft-punk/veridis-quo"]},
  {id:"a-ha-take-on-me", artist:"a-ha", title:"Take On Me", tonic:57, mode:"Major",
    pads:["A","C♯m7/G♯","F♯m7","D","E"], phrase:[1,2,3,4],
    en:"Use pads 1–4 for a chorus exercise. The first three bass notes descend A, G-sharp, F-sharp.",
    tr:"Nakarat alıştırmasında 1–4. padleri kullan. İlk üç bas sesi La, Sol diyez, Fa diyez olarak iner.",
    source:["MuseScore","https://musescore.com/news/features/a-has-take-on-me-chords-and-the-riff-furuholmen-wrote-at-15/"]},
  {id:"depeche-mode-enjoy-the-silence", artist:"Depeche Mode", title:"Enjoy the Silence", tonic:48, mode:"Natural Minor",
    pads:["Fm","A♭","Cm","B♭","Cm/E♭"], phrase:[1,2,3,4],
    en:"Play the chorus changes on 1–4. For the repeat, switch pad 3 to pad 5 to lift the bass under C minor.",
    tr:"Nakarat akorlarını 1–4 ile çal. Tekrarda Do minörün basını yükseltmek için 3 yerine 5’i kullan.",
    source:["Pro Guitar Chords","https://www.proguitarchords.com/enjoy-the-silence-chords-and-lyrics-depeche-mode/"]},
  {id:"daft-punk-get-lucky", artist:"Daft Punk", title:"Get Lucky", tonic:59, mode:"Dorian",
    pads:["Bm7","D","F♯m7","E","E/G♯"], phrase:[1,2,3,4],
    en:"Cycle 1–4 and play short offbeat chords over the bass. Pad 5 is an alternate E chord with G-sharp in the bass.",
    tr:"1–4 döngüsünde basın üzerine kısa akorlarla ters vuruşlar çal. Beşinci pad basta Sol diyez bulunan Mi majör akorudur.",
    source:["RSL Awards · Bass Grade 5","https://cloud.rslawards.com/file/download/bass-grade-five-2018-sample.pdf"]}
].map(({id,artist,title,tonic,mode,pads,phrase,en,tr,source}) => ({
  id, title: title + " · " + artist, category: "popular", tradition: "Rock / synth / electronic",
  kind: "song", tonicMidi: tonic, root: pitchNames[tonic % 12], scaleId: "classical." + mode, meter: "4/4",
  source: {label: source[0], url: source[1]}, description: {en,tr},
  chords: bank(concert, pads.map(label => [label, ...popularVoicings[label]])),
  practicePhrase: phrase.map(finger => [finger,4])
}));

// Original, unordered pad sets. Track names identify the inspiration for each study.
const jamStyles = [
  ["Thrash metal", ["Metallica"], "Switch between ringing clean chords and tightly muted fifths.", "Temiz akorları uzat, sert beşlileri avuç içiyle sustur."],
  ["Industrial metal", ["Rammstein"], "Cut the low chords together with the kick. Leave room for a synth.", "Kalın akorları kick ile birlikte kes. Synth için boşluk bırak."],
  ["Türkçe rock", ["mor ve ötesi","Turkish rock"], "Keep the verse sparse and let the upper voices ring in the chorus.", "Kıtada seyrek çal, nakaratta üst sesleri uzat."],
  ["Funk rock", ["RHCP","Red Hot Chili Peppers"], "Answer the bass with clipped chords between snare hits.", "Trampet vuruşları arasında basa kısa akorlarla cevap ver."],
  ["Space rock", ["Muse"], "Double the lowest note with fuzz bass and leave the high notes clean.", "En kalın sesi fuzz basla katla, tizleri temiz bırak."],
  ["Art rock", ["Radiohead"], "Let the delay fade before changing chords. Listen for shared notes.", "Akor değiştirirken yankının sönmesini bekle. Ortak sesleri dinle."],
  ["Classic rock", ["klasik rock","blues rock"], "Trade solos over a lightly overdriven rhythm guitar.", "Hafif kırılan bir ritim gitar tonuyla sırayla solo atın."],
  ["Party rock", ["party jam","party rock","parti","singalong"], "Split into two groups. Answer each guitar hit with a clap.", "İki gruba ayrılın. Her gitar vuruşuna alkışla cevap verin."],
  ["Hard rock",["AC/DC","ACDC"],"Keep the guitar dry and leave space for the snare.","Gitarı yankısız çal, trampete yer bırak."],
  ["Heavy metal",["Iron Maiden"],"Use two lead voices over a steady bass.","Sabit bas üzerine iki solo ses ekle."],
  ["Doom metal",["Black Sabbath"],"Let the low notes decay into silence.","Kalın seslerin tamamen sönmesini bekle."],
  ["Hard rock",["Guns N’ Roses","Guns N Roses"],"Trade clean guitar chords with a sustained lead.","Temiz gitar akorlarına uzun solo sesleriyle cevap ver."]
];

// Each row selects a mode, register and five scale degrees with a voicing per pad.
const jamShapes = {
  p:["5",0,7,12], s:["sus2",0,7,12,14], u:["sus4",0,7,12,17],
  m:["m",0,7,12,15], M:["",0,7,12,16], a:["m7",0,7,10,15],
  b:["maj7",0,7,11,16], d:["7",0,7,10,16], n:["m9",0,3,7,10,14],
  x:["add9",0,4,7,14], y:["m(add9)",0,3,7,14], h:["6",0,4,7,9]
};
const jamModes = {N:"Natural Minor",P:"Phrygian",D:"Dorian",X:"Mixolydian",M:"Major"};
const jamRows = [
  [0,"Frost Wire",52,"N",78,"1y 4s 3M 6b 1p","One"],
  [0,"Copper Teeth",50,"P",158,"1p 2p 4p 7m 6M"],
  [0,"Loose Rivets",57,"N",174,"1p 5p 3p 7p 4m"],
  [0,"Glass Barricade",55,"D",96,"1s 4M 7M 2m 1p"],
  [0,"Split Anvil",53,"N",146,"1m 6p 4p 5p 3M"],
  [0,"Cold Fuse",59,"P",132,"1p 3M 6p 2M 4m"],
  [1,"Kiln Door",48,"P",84,"1p 4m 2M 6p 7p","Sonne"],
  [1,"Red Valve",50,"N",108,"1p 3p 4p 6M 1s"],
  [1,"Static Press",52,"P",94,"1m 7p 4p 2p 1p"],
  [1,"Night Factory",49,"N",116,"1s 6p 5m 7p 1p"],
  [1,"Arc Furnace",55,"P",102,"1p 6M 3p 7m 2p"],
  [1,"Black Conveyor",51,"N",124,"1p 5p 4m 7M 3p"],
  [2,"Kıyı Lambaları",57,"N",92,"1y 3x 4a 6b 7M"],
  [2,"Son Vapur",52,"D",110,"1a 4d 2m 7x 1s"],
  [2,"Boş Peron",50,"N",82,"1s 5m 6b 3M 4a"],
  [2,"Yokuş",59,"N",140,"1p 4m 7M 3x 6p"],
  [2,"Gri Sabah",55,"P",98,"1m 2b 7a 4m 3M"],
  [2,"Çatı Katı",53,"X",120,"1d 7M 2a 4x 5m"],
  [2,"İnce Tel",54,"N",136,"1p 3x 4a 7p 1y","Cambaz"],
  [2,"Gece Bahçesi",50,"D",86,"1n 4h 7b 5a 1s","Sevda Çiçeği"],
  [2,"Gün Ağarırken",55,"N",112,"1s 6b 4a 3M 1p","Uyan"],
  [3,"Pocket Lime",52,"D",104,"1n 4d 2a 7b 5m"],
  [3,"Sidewalk Snap",57,"X",112,"1d 5a 2n 4h 7M"],
  [3,"Rubber Sole",50,"D",96,"1a 7x 4d 3h 1n"],
  [3,"Orange Cable",55,"X",119,"1h 4b 5m 7x 1d"],
  [3,"Backyard Relay",48,"D",126,"1n 3M 5a 2m 4d"],
  [3,"Poolside Brake",59,"N",88,"1a 6b 3h 4n 7d"],
  [4,"Lunar Motor",50,"N",132,"1p 6b 3x 4m 5p"],
  [4,"Orbit Leak",54,"P",114,"1m 3M 2b 6p 1p"],
  [4,"Solar Flare",57,"D",150,"1p 4d 7x 5m 1y"],
  [4,"White Dwarf",48,"N",86,"1y 5a 7M 6b 4s"],
  [4,"Escape Burn",52,"P",162,"1p 7m 3M 2M 4p"],
  [4,"High Voltage Sky",55,"N",124,"1s 4m 6M 5p 1p"],
  [5,"Rain on Film",52,"N",72,"1n 4y 6b 3x 5m"],
  [5,"Soft Errors",50,"M",88,"1b 2n 6a 4b 5u"],
  [5,"Empty Arcade",57,"D",102,"1y 7b 4d 3M 5a"],
  [5,"Paper Satellites",53,"M",76,"1x 4b 3a 6n 2m"],
  [5,"Blue Pixels",59,"N",94,"1s 3b 5a 4n 6M"],
  [5,"Signal Fog",48,"X",116,"1u 7x 4b 2n 1d"],
  [6,"Roadhouse Keys",57,"X",108,"1d 4M 7M 5p 1h"],
  [6,"Velvet Amp",52,"D",90,"1a 3M 4d 5p 7M"],
  [6,"Sunset Highway",55,"M",118,"1M 4x 5d 6m 1u"],
  [6,"Garage Doors",50,"X",138,"1p 7p 4M 2m 1d"],
  [6,"Dusty Stage",48,"M",80,"1h 2a 4M 6m 5d"],
  [6,"Midnight Van",53,"N",128,"1m 3M 7p 4p 6M"],
  [7,"Roof Party",50,"M",124,"1M 5p 4x 2m 6p"],
  [7,"Dance Floor Riot",57,"D",122,"1a 4d 7M 3p 1p"],
  [7,"Open Mic",48,"M",106,"1x 6m 2a 5d 4M"],
  [7,"Clap Relay",52,"X",132,"1p 4h 7M 5m 1d"],
  [7,"Crowd Surf",55,"M",156,"1p 4p 6p 5p 2p"],
  [7,"Last Encore",53,"X",114,"1M 7x 4M 2a 1u"],
  [0,"Ash Window",50,"N",80,"1y 4a 6b 5p 1m","The Unforgiven"],
  [0,"Iron Hills",57,"P",142,"1m 2p 4m 6p 3M","Enter Sandman"],
  [0,"Chain Drive",52,"D",172,"1p 2p 4M 7x 5m","Master of Puppets"],
  [0,"Black Rail",55,"N",154,"1p 4s 3M 5p 6p","Seek & Destroy"],
  [5,"Red Map",50,"D",92,"1n 7b 3h 5m 4d","Karma Police"],
  [5,"Snow Globe",55,"M",84,"1b 4x 5u 6a 2n","No Surprises"],
  [5,"Soft Focus",57,"N",76,"1y 3b 4n 7d 6x","Fake Plastic Trees"],
  [5,"Grey Mirror",52,"D",106,"1s 2a 4d 7b 1n","Paranoid Android"],
  [8,"Hot Wire",55,"X",118,"1p 2m 4h 7M 1d","Back in Black"],
  [8,"Dry Heat",50,"M",128,"1M 4p 5d 6p 1u","Highway to Hell"],
  [8,"Power Cut",52,"X",144,"1d 7p 4p 2a 1p","Thunderstruck"],
  [8,"Heavy Bell",57,"N",98,"1p 4m 6M 3p 7M","Hells Bells"],
  [9,"North Wind",50,"D",160,"1p 3M 4d 5p 7M","The Trooper"],
  [9,"Iron Feather",52,"N",166,"1m 4p 5a 6p 7x","Run to the Hills"],
  [9,"Distant Beacon",55,"N",100,"1y 3p 5m 6b 4p","Fear of the Dark"],
  [9,"Night Watch",59,"N",130,"1s 3M 4m 7p 1p","Hallowed Be Thy Name"],
  [3,"Sun Terrace",55,"D",96,"1n 3h 4d 7b 2a","Californication"],
  [3,"Wide Awake",50,"M",90,"1x 2n 4b 5d 6a","Under the Bridge"],
  [4,"Red Giant",53,"N",126,"1p 3b 5p 6M 4a","Hysteria"],
  [4,"Deep Orbit",57,"P",116,"1p 2M 3p 4m 7a","Supermassive Black Hole"],
  [10,"Cold Steel",52,"P",136,"1p 2M 4m 6p 7m","Paranoid"],
  [10,"Slow Coil",50,"N",82,"1p 3p 5m 7M 4p","Iron Man"],
  [11,"Rosewood",55,"M",108,"1x 2a 5p 6m 4b","Sweet Child O’ Mine"],
  [11,"Westbound",57,"X",134,"1d 4p 5m 7M 1u","Welcome to the Jungle"]
];
const rockJams = jamRows.map(([group,name,tonicMidi,mode,bpm,pads,tag]) => {
  const [tradition,tags,en,tr] = jamStyles[group];
  const scaleId = "classical." + jamModes[mode];
  const steps = studioScales[scaleId].steps;
  const id = "rock-jam-" + name.toLowerCase().replace(/ı/g,"i").normalize("NFD")
    .replace(/\p{M}/gu,"").replace(/ +/g,"-");
  const chords = bank(concert, pads.split(" ").map(([degree,shape]) => {
    const base = tonicMidi - 12 + steps[Number(degree)-1];
    const [suffix,...intervals] = jamShapes[shape];
    return [pitchNames[base % 12] + suffix, ...intervals.map(n => base + n)];
  }));
  return {
    id, title: tag ? tag + " · " + tags[0] + " · Palette" : name + " · " + tradition,
    category:"popular", kind:"study", style:"rock-jam", tradition, aliases:[name,"rock jam",...tags,...(tag ? [tag] : [])],
    tonicMidi, root:pitchNames[tonicMidi % 12], scaleId, meter:"4/4", bpm, tempoKind:"arrangement",
    source:{label:"Tihulu · Original rock palettes",url:"https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/blob/gh-pages/docs/camera/song-repertoire.mjs"},
    description:{en:"Original chord palette. " + en, tr:"Özgün akor paleti. " + tr}, chords
  };
});

export const SONG_REPERTOIRE = [
  ...originalSongs.map(song => ({
    ...song, kind: "song", tradition: originalTraditions[song.id] ?? studioScales[song.scaleId].group
  })),
  katibimOpening, ...ottoman, ...ottomanVariants, ...radif, ...arabicRepertoire, ...byzantine,
  ...worldExamples.map(entry=>({...entry,country:exampleCountries[entry.scaleId]})),
  ...jazzExamples, ...microtonalJazz, ...comparisonBanks, ...popularSongs,
  ...rockJams
];

export function repertoireForScale(scaleId) {
  const canonicalId = scaleAliases[scaleId] ?? scaleId;
  return SONG_REPERTOIRE.filter(song => song.scaleId === canonicalId);
}
