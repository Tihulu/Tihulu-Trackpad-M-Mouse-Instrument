// SPDX-License-Identifier: AGPL-3.0-or-later
// Short, playable arrangements in the existing preset keys. Numbers after
// colons are quarter-note beats. A single @ pitch occupies the end of the
// preceding measure, so the next downbeat stays in place.
const repeat = (figure, count) => Array(count).fill(figure).join(' ');
const creep = 'G G B/F# B/F# C/G C/G Cm/G Cm/G';
const nightVerse = 'Am G/B F Dm';
const nightChorus = 'F G Em F';
const highway = 'Ab:8 Cm:8 Ab:8 Fm:8';
const withinVerse = '#1 #2 #5 #4';
const wonderVerse = 'F#m7:2 A:2 Esus4:2 B7sus4:2';

export const popEvents = {
  'radiohead-creep': {
    status:'cycle',
    source:'https://chordify.net/pages/pl/songs-explained/creep-radiohead-chords-piano/',
    evidence:'Piano arrangement. Each harmony spans two bars, with F-sharp and G in the bass. The pads rearticulate each bar.',
    events:repeat(creep,2)
  },
  'cranberries-zombie': {
    status:'excerpt',
    source:'https://www.guitartabs.cc/tabs/c/cranberries/zombie_crd_ver_5.html',
    evidence:'Open-string intro and chorus. The sus4 resolves within the last bar. Its exact placement is approximate.',
    events:repeat('Em Cmaj7 G6 #5',2)+' '+repeat('Em C G D:2 Dsus4:1 D:1',2)
  },
  'kavinsky-nightcall': {
    status:'excerpt',
    source:'https://www.guitartabs.cc/tabs/k/kavinsky/nightcall_tab_ver_3.html',
    evidence:'Verse with B under G, then the chorus returning from E minor to F. One bar per arpeggio.',
    events:repeat(nightVerse,4)+' '+repeat(nightChorus,4)
  },
  'kavinsky-pacific-coast-highway': {
    status:'excerpt',
    source:'https://chordify.net/chords/kavinsky-songs/pacific-coast-highway-chords',
    evidence:'Main synth excerpt. The detected chord grid includes short B-flat and E-flat changes after F minor. Timing is approximate.',
    events:'Ab:8 Cm:8 Ab:8 Fm:6 Bb:2 '+repeat(highway,2)+' Ab:8 Cm:8 Ab:8 Fm:6 Eb:2'
  },
  'daft-punk-within': {
    status:'excerpt',
    source:'https://www.chords-and-tabs.net/song/name/daft-punk-within',
    evidence:'Capo 1, sounding pitches. E-flat sus2 in the verse becomes minor in the chorus. An eighth-note B-flat pickup leads back.',
    events:repeat(withinVerse,4)+' '+repeat('#1 #2 #3 #4:3.5 @58:0.5',2)
  },
  'daft-punk-giorgio-by-moroder': {
    status:'excerpt',
    source:'https://vchords.com/en/chords/daft-punk/giorgio-by-moroder-22941',
    evidence:'Second theme. D minor falls between the two G bars, before the F and G return to E minor.',
    events:'Am Em Am Em F G Dm G F G Em'
  },
  'a-ha-take-on-me': {
    status:'excerpt',
    source:'https://musescore.com/news/features/a-has-take-on-me-chords-and-the-riff-furuholmen-wrote-at-15/',
    evidence:'Riff and chorus extracts from bars 13 and 37, then the middle section returning through B minor and E. Includes the descending G-sharp bass. Durations are approximate.',
    events:repeat('Bm7 E7 A D',2)+' '+repeat('#1 #2 #3 #4',4)+' C#m G Gmaj7 Bm E Bm7 E7 A D '+repeat('#1 #2 #3 #4',2)
  },
  'depeche-mode-enjoy-the-silence': {
    status:'excerpt',
    source:'https://www.proguitarchords.com/enjoy-the-silence-chords-and-lyrics-depeche-mode/',
    evidence:'Verse and chorus. The second chorus phrase ends on B natural instead of B-flat. Bar lengths are approximate.',
    events:repeat('Cm Ebm Ab:8',2)+' Fm Ab Cm Bb Fm Ab Cm B:8'
  },
  'daft-punk-get-lucky': {
    status:'excerpt',
    source:'https://cloud.rslawards.com/file/download/bass-grade-five-2018-sample.pdf',
    evidence:'Rockschool Bass Grade 5, printed page 10. Opening eight bars reduced to chord hits and selected bass pickups. The F naturals lead down to E.',
    events:'Bm7 D F#m7:3.75 @41:0.25 E:3.5 @38:0.25 @37:0.25 Bm7 D:3.5 @40:0.5 F#m7:3.75 @29:0.25 E:2.5 @30:0.5 @33:0.5 @35:0.5'
  },
  'baris-manco-gulpembe': {
    status:'excerpt',
    source:'https://www.gitaregitim.net/wp-content/uploads/2016/05/Gulpembe_nota.pdf',
    evidence:'Bars 13 through 35. D and G share one bar at the cadence. The separate F pad stays available for improvising.',
    events:repeat('Em Am Em D:2 G:2 Em',2)+' '+repeat('D Em',4)+' Em Am Em D:2 G:2 Em'
  },
  'baris-manco-donence': {
    status:'excerpt',
    source:'https://www.gitaregitim.net/wp-content/uploads/2020/12/Donence_nota.pdf',
    evidence:'Synth and guitar sections from bars 13 through 29, followed by the major E colour from solo bars 64 through 67.',
    events:repeat('Em F',4)+' Em Em Em F F G G Am Am E E E Em'
  },
  'mfo-ele-gune-karsi': {
    status:'excerpt',
    source:'https://www.gitaregitim.net/wp-content/uploads/2019/04/Ele_Gune_Karsi_Yapayalniz_nota.pdf',
    evidence:'Opening and refrain extracts. Each 9/8 bar lasts 4.5 quarter beats. The refrain moves through G before the B7 turnaround.',
    events:repeat('Em:4.5',4)+' Am:4.5 Am:4.5 Em:4.5 Em:4.5 G:4.5 G:4.5 Am:4.5 Am:4.5 D:4.5 D:4.5 B7:4.5 B7:4.5 '+
      repeat('C:4.5 D:4.5 Am:4.5 Em:4.5',2)+' C:4.5 G:4.5 Am:4.5 B7:4.5'
  },
  'sezen-aksu-gulumse': {
    status:'excerpt',
    source:'https://www.gitaregitim.net/wp-content/uploads/2024/07/Gulumse_nota.pdf',
    evidence:'Opening, pedal-bass passage and final cadence, down a whole tone to concert G minor. E-flat over G keeps the bass still. Dm7 leads home.',
    events:'Gm F Eb F:2 Cm:2 Cm Cm Gm:2 F:2 Gm Gm '+repeat('Gm Gm Eb/G Gm',2)+' Gm F Eb:3 Dm7:1 Gm'
  },
  'mor-ve-otesi-bir-derdim-var': {
    status:'excerpt',
    source:'https://www.gitaregitim.net/wp-content/uploads/2020/04/Bir_Derdim_Var_nota.pdf',
    evidence:'Vocal bars 5 through 28 and final section from bar 53. F-sharp major leads into B minor. The guitar riff is omitted.',
    events:'Bm:16 A:16 Em:16 Bm:16 A:16 Em:8 G A D:8 F#:8 Bm:8 G:8 Em:8 G:8 Em:8 G A Bm:8 Em:8 G A Bm'
  },
  'oasis-wonderwall': {
    status:'excerpt',
    source:'https://fretboard.shubhambadgujar.com/song/oasis/wonderwall',
    evidence:'Capo 2, sounding pitches. Verse ending and prechorus include the A to A/G-sharp walk down. Chord anticipations are rounded to the beat.',
    events:repeat(wonderVerse,3)+' Dadd9:2 Esus4:2 B7sus4 '+repeat('Dadd9:2 Esus4:2 F#m7',2)+
      ' Dadd9:2 Esus4:2 A:1 A/G#:1 F#m7:2 A B7sus4'
  },
  'metallica-nothing-else-matters': {
    status:'excerpt',
    source:'https://www.guitarlessonsbybrian.com/home/wp-content/uploads/2024/05/nothing-else-matters-chords.pdf',
    evidence:'Instrumental lead-in and first vocal cadence. Split 6/8 bars use two dotted-quarter pulses. The chorus entry adds A major. The free intro is omitted.',
    events:'Am:6 C:3 D:3 Em:12 '+repeat('Em:3 D:1.5 C:1.5',3)+' G:1.5 B7:1.5 Em:3 C:1.5 A:1.5 D:3'
  },
  'beatles-let-it-be': {
    status:'excerpt',
    source:'https://www.bellandcomusic.com/let-it-be.html',
    evidence:'The four-bar opening cadence and two-bar bridge use the chart’s eighth-note counts, including the short Dm7 and B-flat changes.',
    events:repeat('C:2 G:2 Am:2 F:2 C:2 G:2 F:1 C:0.5 Dm7:0.5 C:2',2)+' '+repeat('F:1 Em:0.5 Dm:0.5 C:1 Bb:0.5 F:0.5 G:1 F:1 C:2',2)
  },
  'rem-everybody-hurts': {
    status:'excerpt',
    source:'https://strumfy.com/en/song/r-e-m/everybody-hurts-4259',
    evidence:'The G bass steps down through F-sharp to E minor. The bridge uses B minor over F-sharp and a C to A minor exit. Durations after the intro are approximate.',
    events:'D:6 G:6 D:6 G:6 D:6 G:5.5 G/F#:0.5 '+repeat('Em:6 A:6',3)+' '+repeat('F#:3 Bm/F#:3',3)+' C:6 G:6 C:6 Am:6'
  },
  'coldplay-yellow': {
    status:'excerpt',
    source:'https://gtr.institute/songs/coldplay/yellow',
    evidence:'Condensed verse, chorus, instrumental and ending. Includes the suspended B and the switch to F-sharp minor seventh in the outro. Lengths are approximate.',
    events:'B:8 F#:8 Emaj7:8 B:8 F#:8 Emaj7:8 B:8 F#:8 '+repeat('Emaj7:4 G#m7:2 F#:2',2)+
      ' Emaj7 G#m7 B:8 F#:8 E:8 B:6 Bsus4:2 B:8 F#m7:8 Emaj7:8'
  }
};
