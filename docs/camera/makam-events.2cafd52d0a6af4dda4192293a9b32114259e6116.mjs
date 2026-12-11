// SPDX-License-Identifier: CC-BY-NC-SA-4.0
// Score-informed practice accompaniments. Each # token refers to a preset
// voicing. @ tokens preserve selected connecting pitches and written values.
// No claim of an original chord chart or of recorded performance timing.
//
// SymbTr note data © M. Kemal Karaosmanoğlu and contributors, maintained by
// MTG, Universitat Pompeu Fabra. See SONG_DATA_LICENSE.md and
// https://creativecommons.org/licenses/by-nc-sa/4.0/
// M. K. Karaosmanoğlu, A Turkish Makam Music Symbolic Database for Music
// Information Retrieval, ISMIR 2012. Changes include reducing the closing
// phrase to sustained preset responses, carrying drones over rests and
// resolving to the tonic. Score row numbers refer to Sira, not file lines.
// Koma53 intervals are measured from the final at the preset's octave.
// Comparison banks use their own AEU, comma or equal-tempered reference.
const symbtr = 'https://github.com/MTG/SymbTr/blob/246bbe362ef17cf9d200b5296e06473f29768be3/txt/';

export const makamEvents = {
  'kimseye-etmem-sikayet': {
    status:'study',
    source:symbtr + 'nihavent--sarki--kapali_curcuna--kimseye_etmem--kemani_sarkis_efendi.txt#L115-L429',
    evidence:'Vocal pickup and closing Curcuna study. SymbTr rows 114, 115, 116, 117, 118, 119, 391, 403, 416, 425, 426, 427 supply the linking notes.',
    events:'@55:1.5 @62+1.88679245:1 @61-11.32075472:0.5 @62+1.88679245:0.5 @63-7.54716981:1 @62+1.88679245:0.5 #2:5 #2:5 #5:3 @60-1.88679245:0.5 #5:1.5 #1:5 #4:4 @62+1.88679245:0.5 #4:0.5 #4:5 #2:3.5 @60-1.88679245:0.5 #2:1 #3:5 #1:1 @57+3.77358491:0.5 @55:0.5 @54-13.20754717:0.5 #1:2.5'
  },
  'yine-bir-gulnihal': {
    status:'study',
    source:symbtr + 'rast--sarki--semai--yine_bir_gulnihal--dede_efendi.txt#L247-L264',
    evidence:'Closing accompaniment study. SymbTr rows 250, 260, 261 supply the linking notes.',
    events:'#4:3 #2:2.5 @59-15.09433962:0.5 #4:3 #3:3 #3:3 #1:3 #2:1 @52+5.66037736:1 @54-13.20754717:1 #1:3'
  },
  'bir-sevda-geldi-basima': {
    status:'study',
    source:'https://www.uskudarmusikicemiyeti.com/wp-content/uploads/2024/04/birsevdageldibamaelimvarmyoriime_dedeefendi_keke_9psu.pdf',
    evidence:'TRT 2250, first staff. The rising A–B♭–C♯–D leads to the dotted E. Surrounding accompaniment is original.',
    events:'#1:2 #2:2.5 #1:1 @57:0.5 @58+13.20754717:0.5 @61-15.09433962:0.5 @62-1.88679245:0.5 @64+1.88679245:1.5 #1:2 #3:1 #2:1.5 #4:2 #3:1 #1:1.5'
  },
  'uskudara-gider-iken': {
    status:'study',
    source:'https://www.notaarsivleri.com/NotaMuzik/uskudara_gideriken_aldi_da_bir_yagmur.pdf',
    evidence:'TRT 10888. Eight-bar instrumental study with the written B♭–A turns and lower F♯ leading into G.',
    events:'@62+1.88679245:0.25 @63-7.54716981:0.25 @62+1.88679245:0.25 @60-1.88679245:0.25 #2:1 #1:1 @58-5.66037736:0.25 @57+3.77358491:0.25 @55:0.5 @62+1.88679245:0.25 @63-7.54716981:0.25 @62+1.88679245:0.25 @60-1.88679245:0.25 #2:1 @62+1.88679245:0.75 @62+1.88679245:0.25 #1:1 #1:1 @58-5.66037736:0.25 @57+3.77358491:0.25 @58-5.66037736:0.25 @60-1.88679245:0.25 #1:1 @58-5.66037736:0.25 @57+3.77358491:0.25 @55:0.5 #1:1 @57+3.77358491:0.25 @55:0.25 @55:0.25 @54-13.20754717:0.25 #1:2'
  },
  'katibim-vocal-opening': {
    status:'excerpt',
    source:'https://www.notaarsivleri.com/NotaMuzik/uskudara_gideriken_aldi_da_bir_yagmur.pdf',
    evidence:'TRT 10888, first three vocal bars including the C–B♭–C turn.',
    events:'#1:0.75 #2:0.25 #2:0.5 #2:0.5 #3:0.25 #2:0.25 #3:0.25 #4:0.25 #2:0.5 #2:0.5 #5:0.5 #5:0.25 #5:0.25 @58-5.66037736:0.5 #5:0.5'
  },
  'repertoire-tr.ussak': {
    status:'study',
    source:symbtr + 'ussak--sarki--sofyan--gamzedeyim_deva--tatyos_efendi.txt#L473-L543',
    evidence:'Closing accompaniment study. SymbTr rows 485, 500, 521, 532, 533, 534, 539, 540, 541 supply the linking notes.',
    events:'#1:4 #2:2.5 @64+1.88679245:0.25 #2:1.25 #5:4 #2:0.5 @62-1.88679245:1 #2:2.5 #1:4 #2:2.5 @64+1.88679245:0.25 #2:1.25 #5:3.5 @59-41.50943396:0.16666667 @57:0.16666667 @59-18.86792453:0.16666667 #1:2.25 @59-41.50943396:0.25 @59-41.50943396:0.25 @57:0.25 #1:1'
  },
  'repertoire-tr.huseyni': {
    status:'study',
    source:symbtr + 'huseyni--oyunhavasi--nimsofyan--cecen_kizi--tanburi_cemil_bey.txt#L268-L308',
    evidence:'Closing accompaniment study. SymbTr rows 290, 298, 304, 305, 306 supply the linking notes.',
    events:'#2:2 #2:2 #3:2 #2:1.75 @62-1.88679245:0.25 #3:2 #4:1.75 @59-41.50943396:0.25 #5:1.25 @62-1.88679245:0.25 @59-41.50943396:0.25 @55-3.77358491:0.25 #1:2'
  },
  'repertoire-tr.buselik': {
    status:'study',
    source:symbtr + 'buselik--sarki--aksak--eda_ile--dede_efendi.txt#L196-L301',
    evidence:'Closing accompaniment study. SymbTr rows 224, 247, 273, 296, 297, 298 supply the linking notes.',
    events:'#4:4.5 #2:3.25 @59+3.77358491:0.25 #2:1 #5:4.5 #1:3 @64+1.88679245:0.5 #1:1 #2:4.5 #5:3.5 @57:0.5 #5:0.5 #4:4.5 #5:2.25 @59+3.77358491:0.25 @57:0.25 @56-13.20754717:0.25 #1:1.5'
  },
  'repertoire-tr.hicazkar': {
    status:'study',
    source:symbtr + 'hicazkar--sazsemaisi--aksaksemai----tanburi_cemil_bey.txt#L685-L808',
    evidence:'Closing accompaniment study. SymbTr rows 717, 738, 779, 803, 804, 805 supply the linking notes.',
    events:'#1:5 #5:4.25 @62+1.88679245:0.25 #5:0.5 #2:5 #4:2 @60-1.88679245:0.25 #4:2.75 #1:5 #5:4.25 @62+1.88679245:0.25 #5:0.5 #2:5 #4:2.75 @56+13.20754717:0.25 @56+13.20754717:0.25 @55:0.25 #1:1.5'
  },
  'repertoire-tr.sedaraban': {
    status:'study',
    source:symbtr + 'sedaraban--sazsemaisi--aksaksemai----tanburi_cemil_bey.txt#L650-L730',
    evidence:'Closing accompaniment study. SymbTr rows 677, 705, 725, 726, 727 supply the linking notes.',
    events:'#2:5 #1:5 #5:5 #1:3 @57+1.88679245:0.5 #1:1.5 #5:5 #5:4.75 @59-16.98113208:0.25 #1:5 #5:2.75 @51+13.20754717:0.25 @51+13.20754717:0.25 @50:0.25 #1:1.5'
  },
  'repertoire-tr.suzidil': {
    status:'study',
    source:symbtr + 'suzidil--pesrev--devrikebir----tanburi_ali_efendi.txt#L526-L625',
    evidence:'Closing accompaniment study. SymbTr rows 532, 547, 560, 574, 586, 607, 620, 621, 622 supply the linking notes.',
    events:'#1:4 #5:1 @64:0.5 #5:2.5 #2:4 #3:2.5 @57-1.88679245:0.5 #3:1 #1:4 #3:3.5 @60-7.54716981:0.5 #4:4 #1:3 @65-9.43396226:0.5 #1:0.5 #3:4 #1:1.5 @65-9.43396226:0.25 #1:2.25 #2:4 #3:3 @60-7.54716981:0.5 #3:0.5 #5:4 #1:1.25 @53-9.43396226:0.25 @53-9.43396226:0.25 @52:0.25 #1:2'
  },
  'repertoire-tr.suzinak': {
    status:'study',
    source:symbtr + 'suzinak--pesrev--cenber----tatyos_efendi.txt#L783-L892',
    evidence:'Closing accompaniment study. SymbTr rows 797, 814, 835, 870, 886, 887, 888 supply the linking notes.',
    events:'#4:4 #4:2.75 @62+1.88679245:0.25 #4:1 #5:4 #2:2.5 @60-1.88679245:0.5 #2:1 #1:4 #2:2.75 @60-1.88679245:0.25 #2:1 #3:4 #1:4 #2:4 #1:1.75 @60-1.88679245:0.25 #1:2 #2:3.25 @56+13.20754717:0.25 @56+13.20754717:0.25 @55:0.25 #1:4'
  },
  'repertoire-tr.segah-a': {
    status:'study',
    source:symbtr + 'segah--sarki--curcuna--olmaz_ilac--haci_arif_bey.txt#L436-L492',
    evidence:'Closing accompaniment study. SymbTr rows 446, 457, 488, 489, 490 supply the linking notes.',
    events:'#1:5 #5:3 @64-1.88679245:0.5 #5:1.5 #3:5 #3:1.5 @69+18.86792453:0.5 #3:3 #5:5 #2:5 #5:5 #1:2 @59:0.5 @59:0.5 @58+9.43396226:0.5 #1:1.5'
  },
  'repertoire-tr.kurdilihicazkar': {
    status:'study',
    source:symbtr + 'kurdilihicazkar--pesrev--muhammes----tanburi_cemil_bey.txt#L721-L866',
    evidence:'Closing accompaniment study. SymbTr rows 736, 750, 771, 788, 811, 829, 849, 861, 862, 863 supply the linking notes.',
    events:'#1:4 #5:3 @65-3.77358491:0.5 #5:0.5 #3:4 #2:1 @63+37.73584906:0.25 #2:2.75 #2:4 #3:3 @65-3.77358491:1 #1:4 #2:2.75 @65-3.77358491:0.25 #2:1 #5:4 #1:2.25 @63-7.54716981:0.5 #1:1.25 #3:4 #4:2.5 @62+1.88679245:0.25 #4:1.25 #4:4 #5:3 @55:0.5 #5:0.5 #4:3.25 @56-9.43396226:0.25 @56-9.43396226:0.25 @55:0.25 #1:4'
  },
  'repertoire-tr.saba': {
    status:'study',
    source:symbtr + 'saba--sarki--devrihindi--nigah-i_mestine--haci_arif_bey.txt#L318-L399',
    evidence:'Closing accompaniment study. SymbTr rows 333, 355, 375, 395, 396, 397 supply the linking notes.',
    events:'#4:3.5 #1:1 @61+30.18867925:0.25 #1:2.25 #2:3.5 #1:2.25 @62-1.88679245:0.25 #1:1 #4:3.5 #1:1 @61+30.18867925:0.25 #1:2.25 #2:3.5 #1:2.25 @55-3.77358491:0.25 @54-16.98113208:0.25 @55-3.77358491:0.25 #1:0.5'
  },
  'repertoire-tr.ussak-lower1': {
    status:'study',
    source:symbtr + 'ussak--sarki--sofyan--gamzedeyim_deva--tatyos_efendi.txt#L473-L543',
    evidence:'Closing accompaniment study. SymbTr rows 485, 500, 521, 532, 533, 534, 539, 540, 541 supply the linking notes. Retuned for this comparison.',
    events:'#1:4 #4:2.5 @64+1.88679245:0.25 #4:1.25 #3:4 #4:0.5 @62-1.88679245:1 #4:2.5 #1:4 #4:2.5 @64+1.88679245:0.25 #4:1.25 #3:3.5 @59-41.50943396:0.16666667 @57:0.16666667 @59-41.50943396:0.16666667 #1:2.25 @59-41.50943396:0.25 @59-41.50943396:0.25 @57:0.25 #1:1'
  },
  'repertoire-tr.ussak-lower2': {
    status:'study',
    source:symbtr + 'ussak--sarki--sofyan--gamzedeyim_deva--tatyos_efendi.txt#L473-L543',
    evidence:'Closing accompaniment study. SymbTr rows 485, 500, 521, 532, 533, 534, 539, 540, 541 supply the linking notes. Retuned for this comparison.',
    events:'#1:4 #4:2.5 @64+1.88679245:0.25 #4:1.25 #3:4 #4:0.5 @62-1.88679245:1 #4:2.5 #1:4 #4:2.5 @64+1.88679245:0.25 #4:1.25 #3:3.5 @58+35.8490566:0.16666667 @57:0.16666667 @58+35.8490566:0.16666667 #1:2.25 @58+35.8490566:0.25 @58+35.8490566:0.25 @57:0.25 #1:1'
  },
  'repertoire-tr.segah-b': {
    status:'study',
    source:symbtr + 'segah--sarki--curcuna--olmaz_ilac--haci_arif_bey.txt#L436-L492',
    evidence:'Closing accompaniment study. SymbTr rows 446, 457, 488, 489, 490 supply the linking notes. Retuned for this comparison.',
    events:'#1:5 #3:3 @64-1.88679245:0.5 #3:1.5 #4:5 #4:1.5 @69+18.86792453:0.5 #4:3 #3:5 #1:5 #5:5 #1:2 @59:0.5 @59:0.5 @58+9.43396226:0.5 #1:1.5'
  },
  'repertoire-tr.hicaz-b': {
    status:'study',
    source:'https://www.uskudarmusikicemiyeti.com/wp-content/uploads/2024/04/birsevdageldibamaelimvarmyoriime_dedeefendi_keke_9psu.pdf',
    evidence:'TRT 2250, first staff. The rising A–B♭–C♯–D leads to the dotted E. Surrounding accompaniment is original.',
    events:'#1:2 #2:2.5 #1:1 @57:0.5 @58+13.20754717:0.5 @61-15.09433962:0.5 @62-1.88679245:0.5 @64+1.88679245:1.5 #1:2 #3:1 #2:1.5 #4:2 #3:1 #1:1.5'
  },
  'repertoire-tr.nihavend-yeden53': {
    status:'study',
    source:'https://www.notaarsivleri.com/NotaMuzik/uskudara_gideriken_aldi_da_bir_yagmur.pdf',
    evidence:'TRT 10888. Eight-bar instrumental study with the written B♭–A turns and lower F♯ leading into G.',
    events:'@62+1.88679245:0.25 @63-7.54716981:0.25 @62+1.88679245:0.25 @60-1.88679245:0.25 #1:1 #1:1 @58-5.66037736:0.25 @57+3.77358491:0.25 @55:0.5 @62+1.88679245:0.25 @63-7.54716981:0.25 @62+1.88679245:0.25 @60-1.88679245:0.25 #1:1 @62+1.88679245:0.75 @62+1.88679245:0.25 #1:1 #1:1 @58-5.66037736:0.25 @57+3.77358491:0.25 @58-5.66037736:0.25 @60-1.88679245:0.25 #1:1 @58-5.66037736:0.25 @57+3.77358491:0.25 @55:0.5 #1:1 @57+3.77358491:0.25 @55:0.25 @55:0.25 @54-13.20754717:0.25 #1:2'
  },
  'repertoire-tr.nihavend-aeu-yeden': {
    status:'study',
    source:'https://www.notaarsivleri.com/NotaMuzik/uskudara_gideriken_aldi_da_bir_yagmur.pdf',
    evidence:'TRT 10888. Eight-bar instrumental study with the written B♭–A turns and lower F♯ leading into G.',
    events:'@62+1.95500087:0.25 @63-7.82000346:0.25 @62+1.95500087:0.25 @60-1.95500087:0.25 #1:1 #1:1 @58-5.8650026:0.25 @57+3.91000173:0.25 @55:0.5 @62+1.95500087:0.25 @63-7.82000346:0.25 @62+1.95500087:0.25 @60-1.95500087:0.25 #1:1 @62+1.95500087:0.75 @62+1.95500087:0.25 #1:1 #1:1 @58-5.8650026:0.25 @57+3.91000173:0.25 @58-5.8650026:0.25 @60-1.95500087:0.25 #1:1 @58-5.8650026:0.25 @57+3.91000173:0.25 @55:0.5 #1:1 @57+3.91000173:0.25 @55:0.25 @55:0.25 @54-13.68500606:0.25 #1:2'
  },
  'repertoire-tr.nihavend-hicaz53': {
    status:'study',
    source:'https://www.notaarsivleri.com/NotaMuzik/uskudara_gideriken_aldi_da_bir_yagmur.pdf',
    evidence:'TRT 10888. Eight-bar instrumental study with the written B♭–A turns and lower F♯ leading into G.',
    events:'@62+1.88679245:0.25 @63+15.09433962:0.25 @62+1.88679245:0.25 @60-1.88679245:0.25 #1:1 #1:1 @58-5.66037736:0.25 @57+3.77358491:0.25 @55:0.5 @62+1.88679245:0.25 @63+15.09433962:0.25 @62+1.88679245:0.25 @60-1.88679245:0.25 #1:1 @62+1.88679245:0.75 @62+1.88679245:0.25 #1:1 #1:1 @58-5.66037736:0.25 @57+3.77358491:0.25 @58-5.66037736:0.25 @60-1.88679245:0.25 #1:1 @58-5.66037736:0.25 @57+3.77358491:0.25 @55:0.5 #1:1 @57+3.77358491:0.25 @55:0.25 @55:0.25 @54-13.20754717:0.25 #1:2'
  },
  'repertoire-tr.nihavend-aeu-hicaz': {
    status:'study',
    source:'https://www.notaarsivleri.com/NotaMuzik/uskudara_gideriken_aldi_da_bir_yagmur.pdf',
    evidence:'TRT 10888. Eight-bar instrumental study with the written B♭–A turns and lower F♯ leading into G.',
    events:'@62+1.95500087:0.25 @63+15.64000692:0.25 @62+1.95500087:0.25 @60-1.95500087:0.25 #1:1 #1:1 @58-5.8650026:0.25 @57+3.91000173:0.25 @55:0.5 @62+1.95500087:0.25 @63+15.64000692:0.25 @62+1.95500087:0.25 @60-1.95500087:0.25 #1:1 @62+1.95500087:0.75 @62+1.95500087:0.25 #1:1 #1:1 @58-5.8650026:0.25 @57+3.91000173:0.25 @58-5.8650026:0.25 @60-1.95500087:0.25 #1:1 @58-5.8650026:0.25 @57+3.91000173:0.25 @55:0.5 #1:1 @57+3.91000173:0.25 @55:0.25 @55:0.25 @54-13.68500606:0.25 #1:2'
  },
  'repertoire-tr.nihavend-song-aeu': {
    status:'study',
    source:symbtr + 'nihavent--sarki--kapali_curcuna--kimseye_etmem--kemani_sarkis_efendi.txt#L115-L429',
    evidence:'Vocal pickup and closing Curcuna study. SymbTr rows 114, 115, 116, 117, 118, 119, 391, 403, 416, 425, 426, 427 supply the linking notes. Retuned for this comparison.',
    events:'@55:1.5 @62+1.95500087:1 @61-11.73000519:0.5 @62+1.95500087:0.5 @63-7.82000346:1 @62+1.95500087:0.5 #2:5 #2:5 #5:3 @60-1.95500087:0.5 #5:1.5 #1:5 #4:4 @62+1.95500087:0.5 #4:0.5 #4:5 #2:3.5 @60-1.95500087:0.5 #2:1 #3:5 #1:1 @57+3.91000173:0.5 @55:0.5 @54-13.68500606:0.5 #1:2.5'
  },
  'ah-bir-atas-ver': {
    status:'study',
    source:'https://www.repertukul.com/AH-BIR-ATES-VER-SIGARAMI-YAKAYIM-63',
    evidence:'TRT 63, first two saz bars in 9/4. Sixteenth-note descent through F♯ into a quarter-note G.',
    events:'#1:2 #2:1 #4:2 #3:1 #2:1 @58-5.66037736:0.25 @57+3.77358491:0.25 @55:0.25 @54-13.20754717:0.25 #1:1 #1:2 #2:1 #4:2 #3:1 #2:1 @58-5.66037736:0.25 @57+3.77358491:0.25 @55:0.25 @54-13.20754717:0.25 #1:1'
  },
  'ah-bir-atas-ver-score-10-4': {
    status:'study',
    source:symbtr + 'nihavent--turku--agir_aksaksemai--bir_ates_ver--.txt#L262-L375',
    evidence:'Closing accompaniment study. SymbTr rows 291, 316, 343, 371, 372, 373 supply the linking notes.',
    events:'#2:5 #1:4.25 @55:0.75 #4:5 #1:3.75 @63-7.54716981:0.25 #1:1 #4:5 #1:3.75 @63-7.54716981:0.25 #1:1 #2:5 #1:3.625 @57+3.77358491:0.125 @55:0.25 @54-13.20754717:0.25 #1:0.75'
  },
  'bir-demet-yasemen': {
    status:'study',
    source:symbtr + 'nihavent--sarki--duyek--bir_demet--zeki_muren.txt#L310-L348',
    evidence:'Closing accompaniment study. SymbTr rows 344, 345, 346 supply the linking notes.',
    events:'#4:4 #5:4 #3:4 #2:4 #3:4 #2:4 #1:4 #2:1.5 @62+1.88679245:0.5 @63-7.54716981:0.5 @66-13.20754717:0.5 #1:1'
  },
  'bir-ihtimal-daha-var': {
    status:'study',
    source:symbtr + 'nihavent--sarki--duyek--bir_ihtimal--osman_nihat_akin.txt#L427-L502',
    evidence:'Closing accompaniment study. SymbTr rows 446, 459, 482, 497, 499, 500 supply the linking notes.',
    events:'#5:4 #4:2.75 @60-1.88679245:0.25 #4:1 #1:4 #2:2 @65-3.77358491:0.25 #2:1.75 #5:4 #3:2.75 @60-1.88679245:0.25 #3:1 #4:4 #1:1 @55:0.5 @55:0.25 @54-13.20754717:0.25 #1:2'
  },
  'sarkilar-seni-soyler': {
    status:'study',
    source:symbtr + 'nihavent--sarki--duyek--sarkilar_seni--muzaffer_ilkar.txt#L504-L557',
    evidence:'Closing accompaniment study. SymbTr rows 514, 531, 537, 553, 554, 555 supply the linking notes.',
    events:'#4:4 #3:0.5 @58-5.66037736:1 #3:2.5 #2:4 #5:3.5 @63-7.54716981:0.5 #5:4 #4:0.5 @60-1.88679245:1 #4:2.5 #4:4 #3:0.5 @58-5.66037736:1 @57+3.77358491:0.5 @58-5.66037736:0.5 #1:1.5'
  },
  'unutturamaz-seni-hicbir-sey': {
    status:'study',
    source:symbtr + 'nihavent--sarki--duyek--unutturamaz_seni--ekrem_guyer.txt#L397-L469',
    evidence:'Closing accompaniment study. SymbTr rows 414, 428, 451, 464, 466, 467 supply the linking notes.',
    events:'#3:4 #1:3.5 @57+3.77358491:0.5 #2:4 #4:1.25 @60-1.88679245:0.25 #4:2.5 #3:4 #2:3.5 @57+3.77358491:0.5 #1:4 #2:1.5 @57+3.77358491:0.5 @57+3.77358491:0.25 @55:0.25 #1:1.5'
  },
  'bekledim-de-gelmedin': {
    status:'study',
    source:symbtr + 'nihavent--sarki--semai--bekledim_de--yesari_asim_arsoy.txt#L313-L328',
    evidence:'Closing accompaniment study. SymbTr rows 326 supply the linking notes.',
    events:'#1:3 #2:3 #4:3 #1:3 #3:3 #3:3 #4:2 @58-5.66037736:1 #1:3'
  },
  'hatirla-ey-peri': {
    status:'study',
    source:symbtr + 'nihavent--sarki--semai--hatirla_ey_peri--muhlis_sabahaddin_ezgi.txt#L185-L202',
    evidence:'Closing accompaniment study. SymbTr rows 187, 192, 198 supply the linking notes.',
    events:'#5:3 #3:1 @60-1.88679245:1 #3:1 #4:3 #2:1 @57+3.77358491:1 #2:1 #3:3 #2:2 @57+3.77358491:1 #1:3 #1:3'
  },
  'anla-artik-anla-beni': {
    status:'study',
    source:symbtr + 'nihavent--sarki--sofyan--anla_artik--yildirim_gurses.txt#L672-L737',
    evidence:'Closing accompaniment study. SymbTr rows 694, 702, 727, 734, 735 supply the linking notes.',
    events:'#4:4 #3:3.75 @63-7.54716981:0.25 #5:4 #4:1 @61-11.32075472:1 #4:2 #1:4 #3:3.75 @63-7.54716981:0.25 #5:4 @62+1.88679245:1 @66-13.20754717:1 #1:2'
  },
  'koklasam-saclarini': {
    status:'study',
    source:symbtr + 'nihavent--sarki--aksak--koklasam_saclarini--artaki_candan.txt#L389-L471',
    evidence:'Closing accompaniment study. SymbTr rows 404, 431, 446, 466, 467, 468 supply the linking notes.',
    events:'#2:4.5 #5:3.5 @63-7.54716981:0.25 #5:0.75 #5:4.5 #4:4.25 @60-1.88679245:0.25 #1:4.5 #2:3.5 @63-7.54716981:0.25 #2:0.75 #3:4.5 #2:1.25 @60-1.88679245:0.25 @58-5.66037736:0.25 @57+3.77358491:0.25 #1:2.5'
  },
  'ben-gamli-hazan-sense-bahar': {
    status:'study',
    source:symbtr + 'hicaz--sarki--aksak--ben_gamli_hazan--melahat_pars.txt#L281-L353',
    evidence:'Closing accompaniment study. SymbTr rows 293, 316, 330, 349, 350, 351 supply the linking notes.',
    events:'#4:4.5 #2:1 @62-1.88679245:0.5 #2:3 #3:4.5 #3:3.75 @64+1.88679245:0.25 #3:0.5 #2:4.5 #4:1 @62-1.88679245:0.5 #4:3 #4:4.5 #2:1.5 @61-15.09433962:0.5 @58+13.20754717:0.5 @61-15.09433962:0.5 #1:1.5'
  },
  'bir-bahar-aksami': {
    status:'study',
    source:symbtr + 'hicaz--sarki--aksak--bir_bahar--selahattin_pinar.txt#L278-L341',
    evidence:'Closing accompaniment study. SymbTr rows 305, 324, 338 supply the linking notes.',
    events:'#3:4.5 #4:4.5 #2:4.5 #4:2.25 @64+1.88679245:0.25 #4:2 #4:4.5 #3:3 @61-15.09433962:0.5 #3:1 #4:4.5 #1:2 @55-3.77358491:1 #1:1.5'
  },
  'gonul-penceresinden': {
    status:'study',
    source:symbtr + 'hicaz--sarki--nimsofyan--gonul_penceresinden--muzaffer_ilkar.txt#L595-L632',
    evidence:'Closing accompaniment study. SymbTr rows 621, 628, 629, 630 supply the linking notes.',
    events:'#1:2 #3:2 #1:2 #2:2 #1:2 #2:1.25 @62-1.88679245:0.25 #2:0.5 #4:1.25 @62-1.88679245:0.25 @61-15.09433962:0.25 @58+13.20754717:0.25 #1:2'
  },
  'kirmizi-gulun-ali-var': {
    status:'study',
    source:symbtr + 'hicaz--rumeliturkusu--sofyan--kirmizi_gulun--rumeli.txt#L398-L460',
    evidence:'Closing accompaniment study. SymbTr rows 431, 442, 456, 457, 458 supply the linking notes.',
    events:'#4:4 #2:4 #1:4 #3:3 @64+1.88679245:1 #3:4 #4:0.5 @62-1.88679245:0.25 #4:3.25 #2:3.5 @58+13.20754717:0.25 @61-15.09433962:0.25 @58+13.20754717:0.5 #1:3.5'
  },
  'gemilerde-talim-var': {
    status:'study',
    source:symbtr + 'hicaz--turku--aksak--gemilerde_talim--.txt#L201-L293',
    evidence:'Closing accompaniment study. SymbTr rows 217, 240, 257, 289, 290, 291 supply the linking notes.',
    events:'#3:4.5 #3:3 @58+13.20754717:0.25 #3:1.25 #1:4.5 #3:3 @62-1.88679245:0.5 #3:1 #1:4.5 #4:1 @61-37.73584906:0.5 #4:3 #3:4.5 #1:2.75 @58+13.20754717:0.25 @58+13.20754717:0.25 @57:0.25 #1:1'
  },
  'cayeli-nden-oteye': {
    status:'study',
    source:symbtr + 'hicaz--turku--devrihindi--cayelinden_oteye--rize.txt#L217-L260',
    evidence:'Closing accompaniment study. SymbTr rows 228, 258 supply the linking notes.',
    events:'#3:3.5 #1:2 @64+1.88679245:0.5 #1:1 #4:3.5 #3:3.5 #4:3.5 #1:3.5 #2:3.5 #1:1.5 @57:1 #1:1'
  },
  'erkilet-guzeli': {
    status:'study',
    source:symbtr + 'hicaz--turku--nimsofyan--erkilet_guzeli--.txt#L452-L494',
    evidence:'Closing accompaniment study. SymbTr rows 459, 469, 480, 490, 491, 492 supply the linking notes.',
    events:'#4:2 #2:1.25 @58+13.20754717:0.25 #2:0.5 #4:2 #2:1.25 @58+13.20754717:0.25 #2:0.5 #4:2 #2:1.25 @58+13.20754717:0.25 #2:0.5 #1:2 #2:0.25 @58+13.20754717:0.25 @58+13.20754717:0.25 @57:0.25 #1:1'
  },
  'zuluf-dokulmus-yuze': {
    status:'study',
    source:symbtr + 'hicaz--turku--musemmen_ii--zuluf_dokulmus_yuze--kirsehir.txt#L576-L700',
    evidence:'Closing accompaniment study. SymbTr rows 600, 638, 668, 696, 697, 698 supply the linking notes.',
    events:'#2:4 #1:3.25 @61-37.73584906:0.125 #1:0.625 #2:4 #3:3.25 @65+15.09433962:0.125 #3:0.625 #4:4 #2:3 @62-1.88679245:0.125 #2:0.875 #1:4 #2:1.75 @55-3.77358491:0.25 @57:0.75 @57:0.5 #1:0.75'
  },
  'aksam-oldu-huzunlendim': {
    status:'study',
    source:symbtr + 'ussak--sarki--duyek--aksam_oldu_huzunlendim--semahat_ozdenses.txt#L166-L229',
    evidence:'Closing accompaniment study. SymbTr rows 175, 192, 211, 225, 226, 227 supply the linking notes.',
    events:'#4:4 #4:1.5 @60-5.66037736:0.5 #4:2 #3:4 #4:3.5 @59-41.50943396:0.5 #2:4 #3:3.25 @62-1.88679245:0.125 #3:0.625 #4:4 #2:1 @59-41.50943396:0.5 @59-41.50943396:0.25 @57:0.25 #1:2'
  },
  'her-mevsim-icimden-gelir-gecersin': {
    status:'study',
    source:symbtr + 'ussak--sarki--duyek--her_mevsim--semahat_ozdenses.txt#L312-L370',
    evidence:'Closing accompaniment study. SymbTr rows 325, 338, 352, 366, 367, 368 supply the linking notes.',
    events:'#4:4 #4:2.75 @64+1.88679245:0.25 #4:1 #4:4 #4:1.75 @64+1.88679245:0.25 #4:2 #3:4 #4:1.75 @59-41.50943396:0.25 #4:2 #5:4 #2:1 @60-5.66037736:0.5 @59-41.50943396:0.25 @57:0.25 #1:2'
  },
  'bu-aksam-gun-batarken-gel': {
    status:'study',
    source:symbtr + 'ussak--sarki--aksak--bu_aksam--tatyos_efendi.txt#L334-L390',
    evidence:'Closing accompaniment study. SymbTr rows 340, 363, 373, 386, 387, 388 supply the linking notes.',
    events:'#3:4.5 #4:0.5 @65-7.54716981:0.25 #4:3.75 #4:4.5 #4:2.5 @59-41.50943396:0.25 #4:1.75 #3:4.5 #4:0.75 @57:0.25 #4:3.5 #5:4.5 #2:1 @55-3.77358491:0.5 @59-41.50943396:0.25 @57:0.25 #1:2.5'
  },
  'kizilciklar-oldu-mu': {
    status:'study',
    source:symbtr + 'ussak--turku--aksak--kizilciklar_oldu--edirne-kesan.txt#L158-L210',
    evidence:'Closing accompaniment study. SymbTr rows 167, 183, 198, 205, 206, 207 supply the linking notes.',
    events:'#4:4.5 #4:1 @60-5.66037736:0.5 #4:3 #1:4.5 #5:4 @59-41.50943396:0.5 #4:4.5 #3:4 @59-41.50943396:0.5 #4:3.25 @62-1.88679245:0.25 @59-41.50943396:0.75 @57:0.25 #1:4.5'
  },
  'kadifeden-kesesi': {
    status:'study',
    source:symbtr + 'ussak--turku--nimsofyan--kadifeden_kesesi--.txt#L436-L469',
    evidence:'Closing accompaniment study. SymbTr rows 440, 453, 461, 466, 467 supply the linking notes.',
    events:'#4:2 #4:1.25 @62-1.88679245:0.25 #4:0.5 #3:2 #5:1.25 @59-41.50943396:0.25 #5:0.5 #2:2 #3:1.75 @60-5.66037736:0.25 #2:1 @57:1 @52+1.88679245:1 #1:1'
  },
  'uzun-ince-bir-yoldayim': {
    status:'study',
    source:symbtr + 'ussak--turku--sofyan--uzun_ince--asik_veysel.txt#L170-L270',
    evidence:'Closing accompaniment study. SymbTr rows 182, 221, 236, 266, 267, 268 supply the linking notes.',
    events:'#3:4 #4:0.25 @64+1.88679245:0.5 #4:3.25 #5:4 #2:3.75 @59-41.50943396:0.125 #2:0.125 #3:4 #4:0.25 @64+1.88679245:0.5 #4:3.25 #5:4 #2:1 @59-41.50943396:0.25 @57:0.25 @57:0.5 #1:2'
  },
  'drama-koprusu': {
    status:'study',
    source:symbtr + 'ussak--turku--turkaksagi--drama_koprusu--.txt#L280-L302',
    evidence:'Closing accompaniment study. SymbTr rows 285, 290, 298 supply the linking notes.',
    events:'#3:2.5 #4:2 @62-1.88679245:0.5 #5:2.5 #2:0.5 @57:0.5 #2:1.5 #5:2.5 #2:1 @59-41.50943396:1 #2:0.5 #1:2.5 #1:2.5'
  },
  'evrese-yollari': {
    status:'study',
    source:symbtr + 'rast--turku--evfer--evrese_yollari--.txt#L99-L164',
    evidence:'Closing accompaniment study. SymbTr rows 115, 148, 158, 159, 161 supply the linking notes.',
    events:'#3:4.5 #2:3.5 @57+3.77358491:0.25 #2:0.75 #4:4.5 #1:4.5 #3:4.5 #2:3.5 @57+3.77358491:0.25 #2:0.75 #4:3.5 @57+3.77358491:0.25 @59-15.09433962:0.25 @55:0.5 #1:4.5'
  },
  'adana-nin-yollari-taslik': {
    status:'study',
    source:symbtr + 'rast--turku--sofyan--adananin_yollari--.txt#L462-L524',
    evidence:'Closing accompaniment study. SymbTr rows 470, 488, 505, 520, 521, 522 supply the linking notes.',
    events:'#4:4 #1:2 @55:0.5 #1:1.5 #3:4 #2:2 @57+3.77358491:0.5 #2:1.5 #3:4 #2:2 @57+3.77358491:0.5 #2:1.5 #3:4 #2:1 @57+3.77358491:0.5 @59-15.09433962:0.5 @57+3.77358491:0.5 #1:1.5'
  },
  'beni-kor-kuyularda': {
    status:'study',
    source:symbtr + 'kurdilihicazkar--sarki--sofyan--beni_kor_kuyularda--munir_nurettin_selcuk.txt#L400-L450',
    evidence:'Closing accompaniment study. SymbTr rows 411, 424, 432, 446, 447, 448 supply the linking notes.',
    events:'#3:4 #3:3 @60-1.88679245:0.5 #3:0.5 #2:4 #3:3.25 @58-5.66037736:0.25 #3:0.5 #1:4 #2:1 @60-1.88679245:0.5 #2:2.5 #4:4 #2:1.25 @58-5.66037736:0.25 @56-9.43396226:0.25 @58-5.66037736:0.25 #1:2'
  },
  'gecti-omrun-nevbahari': {
    status:'study',
    source:symbtr + 'kurdilihicazkar--sarki--musemmen--gecti_omrun--sadi_hosses.txt#L348-L424',
    evidence:'Closing accompaniment study. SymbTr rows 364, 379, 402, 420, 421, 422 supply the linking notes.',
    events:'#1:4 #4:3.5 @68-9.43396226:0.25 #4:0.25 #3:4 #1:2 @65-3.77358491:0.25 #1:1.75 #2:4 #4:3.5 @68-9.43396226:0.25 #4:0.25 #2:4 #2:2 @56-9.43396226:0.5 @56-9.43396226:0.25 @55:0.25 #1:1'
  },
  'hicran-oku-sinem-deler': {
    status:'study',
    source:symbtr + 'huseyni--sarki--turkaksagi--hicran_oku--sevki_bey.txt#L582-L622',
    evidence:'Closing accompaniment study. SymbTr rows 592, 600, 612, 617, 618, 619 supply the linking notes.',
    events:'#3:2.5 #5:2 @64+1.88679245:0.5 #4:2.5 #2:0.5 @59-41.50943396:0.25 #2:1.75 #5:2.5 #4:1.5 @60-5.66037736:0.5 #4:0.5 #3:1.5 @59-41.50943396:0.5 @59-41.50943396:0.25 @57:0.25 #1:2.5'
  },
  'bursa-nin-ufak-tefek-taslari': {
    status:'study',
    source:symbtr + 'huseyni--turku--aksak--bursanin_ufak--bursa.txt#L364-L404',
    evidence:'Closing accompaniment study. SymbTr rows 372, 380, 391, 399, 400, 401 supply the linking notes.',
    events:'#2:4.5 #5:2.5 @60-5.66037736:0.5 #5:1.5 #1:4.5 #2:1.5 @59-41.50943396:0.5 #2:2.5 #5:4.5 #2:1.5 @59-41.50943396:0.5 #2:2.5 #5:3 @62-1.88679245:0.5 @59-41.50943396:0.5 @57:0.5 #1:4.5'
  },
  'yuksek-yuksek-tepelere': {
    status:'study',
    source:symbtr + 'huseyni--turku--aksak--yuksek_yuksek--.txt#L443-L498',
    evidence:'Closing accompaniment study. SymbTr rows 457, 484, 492, 493, 494 supply the linking notes.',
    events:'#4:4.5 #5:2.5 @57:0.5 #5:1.5 #5:4.5 #1:4.5 #4:4.5 #5:2.5 @57:0.5 #5:1.5 #5:3 @62-1.88679245:0.5 @59-41.50943396:0.5 @57:0.5 #1:4.5'
  },
  'coban-kizi': {
    status:'study',
    source:symbtr + 'huseyni--turku--curcuna--coban_kizi--.txt#L395-L474',
    evidence:'Closing accompaniment study. SymbTr rows 407, 436, 449, 469, 470, 471 supply the linking notes.',
    events:'#5:5 #5:1.5 @59-41.50943396:0.5 #5:3 #5:5 #4:4.875 @62-1.88679245:0.125 #5:5 #3:1 @62-1.88679245:0.5 #3:3.5 #5:5 #5:1 @60-5.66037736:0.5 @59-41.50943396:0.5 @57:0.5 #1:2.5'
  },
  'sari-gelin': {
    status:'study',
    source:symbtr + 'huseyni--turku--curcuna--sari_gelin--erzurum.txt#L88-L139',
    evidence:'Closing accompaniment study. SymbTr rows 105, 123, 136, 137 supply the linking notes.',
    events:'#2:5 #3:5 #5:5 #4:1.5 @62-1.88679245:1 #4:2.5 #3:5 #5:3.5 @60-5.66037736:0.5 #5:1 #5:5 #2:1 @60-5.66037736:0.5 @57:1 #1:2.5'
  },
  'dere-geliyor-dere': {
    status:'study',
    source:symbtr + 'huseyni--turku--evfer--dere_geliyor--.txt#L104-L154',
    evidence:'Closing accompaniment study. SymbTr rows 115, 139, 150, 151, 152 supply the linking notes.',
    events:'#5:4.5 #3:3 @59-41.50943396:0.5 #3:1 #5:4.5 #2:4.5 #5:4.5 #3:2 @60-5.66037736:0.5 #3:2 #5:4.5 @59-41.50943396:0.5 @57:0.5 @57:1 #1:2.5'
  },
  'havada-bulut-yok': {
    status:'study',
    source:symbtr + 'huseyni--turku--kapali_curcuna--havada_bulut--.txt#L422-L480',
    evidence:'Closing accompaniment study. SymbTr rows 433, 448, 462, 477, 478 supply the linking notes.',
    events:'#5:5 #2:1.5 @59-41.50943396:0.5 #2:3 #1:5 #3:4.25 @64+1.88679245:0.25 #3:0.5 #3:5 #5:0.75 @59-41.50943396:0.25 #5:4 #2:3.5 @59-41.50943396:1 @57:0.5 #1:5'
  },
  'hey-onbesli-onbesli': {
    status:'study',
    source:symbtr + 'huseyni--turku--sofyan--hey_onbesli--tokat.txt#L348-L440',
    evidence:'Closing accompaniment study. SymbTr rows 368, 389, 409, 436, 437, 438 supply the linking notes.',
    events:'#4:4 #3:2.75 @64+1.88679245:0.25 #3:1 #5:4 #5:1.5 @59-41.50943396:0.25 #5:2.25 #2:4 #5:1.5 @59-41.50943396:0.25 #5:2.25 #2:4 #5:1.75 @57:0.25 @57:0.75 @57:0.25 #1:1'
  },
  'keklik-daglarda-sagilar': {
    status:'study',
    source:symbtr + 'huseyni--turku--sofyan--keklik_daglarda--.txt#L218-L284',
    evidence:'Closing accompaniment study. SymbTr rows 233, 246, 263, 280, 281, 282 supply the linking notes.',
    events:'#5:4 #2:3.75 @62-1.88679245:0.25 #4:4 #3:2.5 @60-5.66037736:0.25 #3:1.25 #3:4 #5:2 @60-5.66037736:0.5 #5:1.5 #5:4 #2:2.25 @59-41.50943396:0.25 @57:0.25 @59-41.50943396:0.25 #1:1'
  },
  'ayriliq': {
    status:'study',
    source:symbtr + 'buselik--turku--semai--fikrimden_geceler--.txt#L697-L725',
    evidence:'Closing accompaniment study. SymbTr rows 703, 710, 718, 721, 722, 723 supply the linking notes.',
    events:'#2:3 #2:0.5 @62-1.88679245:0.5 #2:2 #4:3 #4:0.5 @60-5.66037736:0.5 #4:2 #3:3 #4:1 @60-5.66037736:1 #4:1 #1:1 @57:1 @57:0.5 @56-13.20754717:0.5 #1:3'
  },
  'ayriliq-bayati-shiraz-12tet': {
    status:'study',
    source:symbtr + 'buselik--turku--semai--fikrimden_geceler--.txt#L697-L725',
    evidence:'Equal-tempered comparison using Turkish score timing. SymbTr rows 703, 710, 718, 721, 722, 723 supply the linking notes.',
    events:'#2:3 #2:0.5 @62:0.5 #2:2 #4:3 #5:0.5 @60:0.5 #5:2 #5:3 #4:1 @60:1 #4:1 #5:1 @57:1 @57:0.5 @56:0.5 #1:3'
  },
  'ayriliq-buselik-score53': {
    status:'study',
    source:symbtr + 'buselik--turku--semai--fikrimden_geceler--.txt#L697-L725',
    evidence:'Closing accompaniment study. SymbTr rows 703, 710, 718, 721, 722, 723 supply the linking notes.',
    events:'#2:3 #2:0.5 @62-1.88679245:0.5 #2:2 #4:3 #4:0.5 @60-5.66037736:0.5 #4:2 #3:3 #4:1 @60-5.66037736:1 #4:1 #1:1 @57:1 @57:0.5 @56-13.20754717:0.5 #1:3'
  },
};
