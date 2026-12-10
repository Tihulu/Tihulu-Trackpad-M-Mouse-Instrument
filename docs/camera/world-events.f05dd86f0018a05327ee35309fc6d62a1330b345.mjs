// SPDX-License-Identifier: AGPL-3.0-or-later
// The cue numbers address the existing tuned pitches, even where the same
// nominal note appears on differently tuned instruments.
const grifsas = page => 'https://digital.library.adelaide.edu.au/server/api/core/bitstreams/2e7916b5-e538-495d-82ae-a9a7cd74215a/content#page='+page;
const georgia = page => 'https://www.uni-potsdam.de/fileadmin/projects/soundscapelab/Harmonygrams/__OUT__Scores-Merge.pdf#page='+page;
const study = (events,evidence,source) => ({status:'study',events,evidence,source});
const excerpt = (events,evidence,source) => ({status:'excerpt',events,evidence,source});
export const worldEvents = {
  'repertoire-asia.pelog-m0002':excerpt('#4:1 #3:1 #4:1 #5:1 #4:1 #3:1 #1:1 #2:1',
    'Ompak, first two groups. Scale degrees in the tuning of this bank.','https://gamelanbvg.com/gendhing/pdf/p5/Wilujeng.pdf'),
  'repertoire-asia.slendro-m0001':excerpt('#2:1 #4:1 #3:1 #1:1 #2:1 #3:1 #4:1 #2:1 #2:1 #4:1 #3:1',
    'Buka, from the first sounded note to the next break. Low 6 is the first pad.','https://jeremymontagu.co.uk/GamelanHandbook.pdf#page=11'),
  'repertoire-asia.thai-7':study('#1:1 #2:1 #3:2 #5:1 #4:1 #1:2','Original seven-equal response specified by this preset.'),
  'repertoire-asia.korea-m0240':study('#1:4 #3:4 #4:4','Slow three-tone response. The cited recording and tuning sample are distinct.'),
  'repertoire-americas.peru-m0153':study('#1:1 #2:1 #3:2 #4:2 #5:2','Three-tone answer and two paired notes from the separate tuning sample.'),
  'repertoire-africa.likembe-m0196':study('#1:1 #4:1 #2:1 #5:1 #3:1 #4:1 #2:1 #5:1','Alternating hands using the B10618 tuning. The cited transcription is a different take.'),
  'repertoire-americas.bolivia-m0045':study('#1:1 #2:1 #3:2 #4:2 #5:2','Two-player panpipe response, with the measured Bolivian pipe tuning.'),
  'repertoire-americas.brazil-m0154':study('#1:1 #2:1 #3:2 #5:1 #3:1 #1:2','The original pífano reply of the bank, in its own flute tuning.'),
  // Short instrumental turns in the cited versions. The preset tonic can
  // differ from the reference score. Sustained chords are our accompaniment.
  'frangosyriani':study('#2:2 @69:0.66666667 @70:0.33333333 @69:0.66666667 @65:0.33333333 #4:2 #2:2',
    'Grifsas fig. 4. Triplet upper-neighbour gesture, transposed into the studio minor key.',grifsas(31)),
  'kapetanaki':study('#2:1 @67:0.5 @70:0.5 @69:0.5 @67:0.5 @65:1 #3:2 #2:2',
    'Grifsas fig. 12a. First bar answer in the second half of the beat, with a pad in place of the rest.',grifsas(36)),
  evdokia:study('Dm:4.5 Gm:4.5 Dm:4.5','First system. The chord changes are grouped into studio bars of 9/8.',
    'https://www.bouzoukispot.com/tabs/Greek_Song_Collection_scanned_book_1.pdf#page=42'),
  'synnefiasmeni-kyriaki':study('#2:6 @67:0.25 @66:0.25 @64:0.25 @62:0.25 @61:0.25 @59:0.25 @57:0.25 @55:0.25 #2:1',
    'Grifsas fig. 11a. Reduced sixteenth-note descent from the second bar, placed in the studio key.',grifsas(36)),
  itia:study('#2:1 @69:0.25 @67:0.25 @66:0.25 @67:0.25 @69:0.5 @62:0.5 #2:3',
    'Grifsas fig. 8. The raised leading tone belongs in the turn even in this minor preset.',grifsas(34)),
  'enas-aetos':study('#2:2 @76:0.25 @75:0.25 @76:0.25 @77:0.25 #3:1 #2:2',
    'Grifsas fig. 9. Short chromatic neighbour figure in a three-beat response.',grifsas(34)),
  'siko-horepse-koukli-mou':study('D:4 A:2 D:2','Opening dominant return. The guitar source gives chord positions, with beat lengths supplied here.',
    'https://tabsy.gr/kithara/sygxordies/kazantzidhs-stelios-shkw-xorepse-koukli-mou-ver1'),
  'to-paploma':study('Gm:2 Dm:2 C:2 Dm:2 Gm:2 Dm:2 C:2 Dm:2','Aris San chorus transposed from G minor to D minor. Beat lengths are approximate.',
    'https://akkordov.net/akkordi/aris-san/810262-paploma'),
  'o-vangelis-ehi-kefia':study('D:4 G:4 D:4 Bm:4','The live version in A transposed to the preset tonic D. Studio durations.',
    'https://chordify.net/de/chords/o-bangeles-echei-kephia-live-ektelese-menios-katseles-menios-katselis'),
  psaropoula:study('#2:2 @74:0.5 @76:0.5 @74:0.5 @72:0.5 #4:2 #2:2',
    'Grifsas fig. 7. Bouzouki upper-neighbour response in the studio key.',grifsas(33)),
  'nyhtose-horis-feggari':study('Dm:9 Gm:9 Dm:5 D:4','Major-third change in the Karantinis version. Studio bar lengths.',
    'https://chordify.net/chords/nychtose-choris-phengari-manolis-karantinis'),
  samiotissa:study('@74:0.5 @76:0.25 @74:0.25 @76:0.5 @72:0.5 #2:5',
    'Grifsas fig. 6. Opening response expanded from the 7/8 example into the longer studio pulse.',grifsas(33)),
  // Selected vertical changes or single lines in the Western 8vb notation.
  // They are rearticulated on pads in 12-TET, without the singers’ tuning drifts.
  'alilo-imereti':excerpt('@58,60,63:3 @55,58,62:3 @53,60,63:1.5 @53,60,63:0.5 @53,60,63:2',
    'Alilo, entry of the three voices after the solo. Two bars of 3/4 lead into 4/4.',georgia(2)),
  'erekles-mravalzhamier':excerpt('@62:2 @62:0.5 @60:0.5 @59:0.33333333 @59:0.33333333 @62:0.33333334 @62:2 @62:0.5 @60:0.25 @59:0.25 @57:0.5 @59:0.25 @57:0.25',
    'Opening middle voice. The tied pitch is rearticulated at the bar line.',georgia(14)),
  'iavnana-kakheti':excerpt('@60:2 @62:1 @64:0.5 @62:0.5 @64:2 @64:2 @62:0.5 @64:0.5 @62:0.5 @64:0.25 @62:0.25 @60:2',
    'First two 6/4 bars of the upper voice, retaining the fast return before C.',georgia(20)),
  'lile-svaneti':excerpt('@62:3 @62:1 @62:1 @62:1 @60:2 @55,60,62:1 @55,60,62:1 @55,60,62:2',
    'Opening solo followed by the first three-voice entry.',georgia(28)),
  'shen-khar-venakhi':excerpt('@55,59,62:1 @55,57,62:1 @55,62:0.5 @55,57,62:0.5 @55,59,62:1',
    'First bar. Re-strike the outer voices as the inner voice moves. The unison is a single sounding pitch.',georgia(39)),
  'tsmindao-ghmerto':excerpt('@55,62:2 @55,60,64:1.5 @55,60:0.5 @55,60,62:1 @55,60:1',
    'Three opening measures reduced to sounding pitches, including the first short return.',georgia(42))
};

for(const division of [5,7,12,17,19,22,24,31,36,41,53,60,72,96,128]){
  worldEvents['tuning-edo.'+division]=excerpt('#1:1 #3:2 #5:0.5 #3:0.5 #5:2 #4:1 #3:2 #2:1 #1:2',
    'New Britain comparison theme. The opening pickup and split beat use the bank’s own pitches.',
    'https://tile.loc.gov/storage-services/service/music/amazinggrace/200038830/200038830.pdf');
}
