// Five playable, editable voicings per song, shared by the hand and gamepad studios.
// Sources identify the repertoire. The voicings and playing tips are original;
// this module includes no borrowed melodies, lyric transcriptions, or recordings.
// MIDI 60 is C4. cents is a signed deviation from the individual MIDI note.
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

export const SONG_REPERTOIRE = [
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
