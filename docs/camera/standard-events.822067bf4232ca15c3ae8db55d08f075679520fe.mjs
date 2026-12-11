// SPDX-License-Identifier: AGPL-3.0-or-later
// Harmonic practice parts for the studio keys. Each duration is measured in
// quarter notes, including in compound time. No melody or improvised fills.
// Keep repeated sections and their alternate endings explicit at playback.
const sequence = (...sections) => sections.join(' ');
const repeat = (count, part) => Array(count).fill(part).join(' ');
const chart = name => 'https://cdn.learnjazzstandards.com/wp-content/uploads/chord_charts/' + name + '.pdf';

const auld = 'F:4 C:4 F:4 Bb:4 F:4 C:4 Dm:2 Bb:1 C7:1';
const laBamba = 'C:1 C:0.5 F:1 F:0.5 G7:1 G7:1 G7:1';
const infirmary = 'Dm:2 A/C#:2 Dm:4 Dm:2 Gm/Bb:2 A7:4 Dm:2 A/C#:2 Dm:2 Bb7:2 Dm/A:2 A7:2';
const leaves = 'Cm7:4 F7:4 Bbmaj7:4 Ebmaj7:4 Am7b5:4 D7:4 Gm7:4';
const moon = 'Am7:4 Dm7:4 G7:4 Cmaj7:4 Fmaj7:4 Bm7b5:4 E7b9:4 Am7:2 A7:2 Dm7:4 G7:4';
const summer = 'Am7:4 Bm7b5:2 E7b13:2 Am7:4';
const takeA = repeat(8, 'Ebm7:3 Bbm7:2');
const takeB = 'Cbmaj7:3 Abm6:2 Bbm7:3 Ebm7:2 Abm7:3 Db7:2';
const allOfMe = 'Cmaj7:4 Cmaj7:4 E7:4 E7:4 A7:4 A7:4 Dm7:4 Dm7:4';
const satin = 'Dm7:2 G7:2 Dm7:2 G7:2 Em7:2 A7:2 Em7:2 A7:2 Am7:2 D7:2 Abm7:2 Db7:2';
const misty = 'Ebmaj7:4 Bbm7:2 Eb7:2 Abmaj7:4 Abm7:2 Db7:2 Ebmaj7:2 Cm7:2 Fm7:2 Bb7:2';
const georgia = 'Fmaj7:4 Em7b5:2 A7:2 Dm7:2 Dm7/C:2 Bm7b5:2 Bbm7:1 Eb7:1 Am7:2 D7:2 Gm7:2 C7:2';
const dolphin = 'Cmaj7:4 Cmaj7:4 Cm7:4 Cm7:4 D7/C:4 Dbmaj7/C:4 Cmaj7:4 A7:4';

export const standardEvents = {
  'auld-lang-syne': {
    status:'cycle',
    source:'https://www.liederkiste.com/embed/auld_lang_syne_klavier.pdf',
    evidence:'F major piano setting. The opening C picks up into F and takes the last beat of the loop on repeat. The two cadences have short changes and the second strain adds F7.',
    events:sequence('@60:1', auld, 'F:3 Bb:1', 'F:4 C:4 F:3 F7:1 Bb:4 F:4 C:4 Dm:2 Bb:1 C7:1 F:3')
  },
  'greensleeves': {
    status:'cycle',
    source:'https://www.mfiles.co.uk/scores/greensleeves-accomp.pdf',
    evidence:'The 6/8 accompaniment uses E minor for the open phrases and E major for the return to A minor. The two halves of the cadence each last three eighth notes.',
    events:sequence('Am:3 G:3 Am:3 Em:3 Am:3 G:3 Am:1.5 E:1.5 Am:3',
      'C:3 G:3 Am:3 Em:3 C:3 G:3 Am:1.5 E:1.5 Am:3')
  },
  'la-bamba': {
    status:'study',
    source:'https://www.rhythmdictionary.com/p/son-jarocho',
    evidence:'Traditional son jarocho accompaniment in 6/8. This practice version repeats a two-bar strum, first in two groups of three eighths and then three groups of two. Versions vary by ensemble.',
    events:repeat(4,laBamba)
  },
  'st-james-infirmary': {
    status:'cycle',
    source:'https://enovativepiano.com/storage/lesson_attachments/St._James_Infirmary_Blues_Lead_Sheet_1735220766.pdf',
    evidence:'D minor slow blues. The three bass inversions are part of the harmony. The optional A7 turnaround is used only between the two passes.',
    events:sequence(infirmary, 'Dm:2 A7:2', infirmary, 'Dm:4')
  },
  'when-the-saints': {
    status:'study',
    source:'https://jazzstandardslibrary.com/tunes/when-the-saints-go-marching-in/',
    evidence:'Community jazz version transposed from F to C. Uses the studio tonic sixth, the minor subdominant and a split dominant turnaround. Recording variants differ.',
    events:sequence(repeat(6,'C6:4'), 'G7:4 G7:4 C6:4 C7:4 F:4 Fm:4 C6:4 D7:2 G7:2 C6:4 G7:4')
  },
  'jazz-autumn-leaves': {
    status:'study',
    source:chart('Autumn_Leaves_Gm_C_Instruments_'),
    evidence:'G minor form with a first-ending dominant and two split measures in the chromatic descent. The altered G dominant is voiced with a flat ninth.',
    events:sequence(leaves, 'G7b9:4', leaves, 'Gm7:4',
      'Am7b5:4 D7:4 Gm7:4 Gm7:4 Cm7:4 F7:4 Bbmaj7:4 Bbmaj7:4',
      'Am7b5:4 D7:4 Gm7:2 Gb7:2 Fm7:2 E7:2 Ebmaj7:4 D7:4 Gm7:4 Gm7:4')
  },
  'jazz-blue-bossa': {
    status:'cycle',
    source:'https://jazzchanges.app/blue-bossa/',
    evidence:'C minor community changes. Both cadences use the flat ninth and the last bar fits a complete minor ii–V before the repeat.',
    events:sequence('Cm7:4 Cm7:4 Fm7:4 Fm7:4 Dm7b5:4 G7b9:4 Cm7:4 Cm7:4',
      'Ebm7:4 Ab7:4 Dbmaj7:4 Dbmaj7:4 Dm7b5:4 G7b9:4 Cm7:4 Dm7b5:2 G7b9:2')
  },
  'jazz-fly-me-to-the-moon': {
    status:'cycle',
    source:'https://www.learnjazzstandards.com/blog/fly-me-to-the-moon-chords/',
    evidence:'C major lesson form. Bar eight changes from minor to dominant on beat three. The second half uses a different turnaround before the final minor ii–V.',
    events:sequence(moon, 'Cmaj7:2 F7:2 Em7:2 A7:2 Dm7:4 G7:4 Cmaj7:4 Bm7b5:2 E7b9:2',
      moon, 'Em7:4 A7:4 Dm7:4 G7:4 Cmaj7:4 Bm7b5:2 E7b9:2')
  },
  'jazz-all-the-things-you-are': {
    status:'cycle',
    source:'https://cdn.learnjazzstandards.com/wp-content/uploads/2015/11/All-The-Things-You-Are.pdf',
    evidence:'The 36-bar form splits the approaches to C and G, sharpens the fifth of the bridge dominant and adds the diminished approach and final turnaround.',
    events:sequence('Fm7:4 Bbm7:4 Eb7:4 Abmaj7:4 Dbmaj7:4 Dm7:2 G7:2 Cmaj7:4 Cmaj7:4',
      'Cm7:4 Fm7:4 Bb7:4 Ebmaj7:4 Abmaj7:4 Am7:2 D7:2 Gmaj7:4 Gmaj7:4',
      'Am7:4 D7:4 Gmaj7:4 Gmaj7:4 F#m7:4 B7:4 Emaj7:4 C7#5:4',
      'Fm7:4 Bbm7:4 Eb7:4 Abmaj7:4 Dbmaj7:4 Dbm7:2 Gb7:2 Cm7:4 Bdim7:4',
      'Bbm7:4 Eb7:4 Abmaj7:4 Gm7:2 C7:2')
  },
  'jazz-summertime': {
    status:'study',
    source:'https://jazzchanges.app/summertime/',
    evidence:'Two passes in A minor. The second pass holds C major for a full bar as in the alternate changes. Split-bar placements are a practice interpretation.',
    events:['Cmaj7:2 Am7:2','Cmaj7:4'].map(landing=>sequence(summer,
      'Am7:3 A7b9:1 Dm7:4 F7:4 Bm7b5:4 E7b13:4', summer, 'D7:2 G7:2', landing,
      'Bm7b5:2 E7b13:2 Am7:4 Bm7b5:2 E7b13:2')).join(' ')
  },
  'jazz-take-five': {
    status:'study',
    source:'https://storage.googleapis.com/wzukusers/user-34890033/documents/5d5d457f94a72nuSgVxz/Take%20Five%20-%20Leadsheet%20-%20V.1%20-%20CONCERT.pdf',
    evidence:'Concert bridge changes in 5/4. The studio keeps its minor seventh vamp, with the second chord on beat four. One bridge bar divides the last two beats between two chords.',
    events:sequence(takeA, takeA, takeB, 'Gbmaj7:3 Fm7:1 Bb7:1', takeB, 'Fm7:3 Bb7:2', takeA)
  },
  'jazz-all-of-me': {
    status:'cycle',
    source:'https://www.learnjazzstandards.com/wp-content/uploads/chord_charts/All_Of_Me_C_Instruments.pdf',
    evidence:'C major version. The last eight bars pass through B diminished and E minor. The tonic is held through the last measure.',
    events:sequence(allOfMe, 'E7:4 E7:4 Am7:4 Am7:4 D7:4 D7:4 Dm7:4 G7:4',
      allOfMe, 'Fmaj7:4 Bdim7:4 Em7:4 A7:4 Dm7:4 G7:4 Cmaj7:8')
  },
  'jazz-blue-monk': {
    status:'cycle',
    source:'https://www.openstudiojazz.com/wp-content/uploads/2023/11/Blue-Monk-Leadsheet.pdf',
    evidence:'Twelve-bar B-flat blues with a change in bar two and E diminished in bar six. The dominant spans bars nine and ten.',
    events:'Bb7:4 Eb7:4 Bb7:4 Bb7:4 Eb7:4 Edim7:4 Bb7:4 Bb7:4 F7:4 F7:4 Bb7:4 F7:4'
  },
  'jazz-satin-doll': {
    status:'cycle',
    source:'https://jazzchanges.app/satin-doll/',
    evidence:'Community AABA changes. The paired chords take two beats each. The first and second endings differ, and the bridge moves through F and G.',
    events:sequence(satin, 'Cmaj7:2 F7:2 Em7:2 A7:2', satin, 'Cmaj7:4 Cmaj7:4',
      'Gm7:2 C7:2 Gm7:2 C7:2 Fmaj7:4 Fmaj7:4 Am7:2 D7:2 Am7:2 D7:2 G7:4 G7:4',
      satin, 'Cmaj7:2 F7:2 Em7:2 A7:2')
  },
  'jazz-misty': {
    status:'cycle',
    source:'https://jazzchanges.app/misty/',
    evidence:'E-flat community AABA version. The borrowed minor subdominant shares its bar with D-flat dominant. The bridge and the contrasting endings are included.',
    events:sequence(misty, 'Gm7:2 C7:2 Fm7:2 Bb7:2', misty, 'Eb6:4 Eb6:4',
      'Bbm7:4 Eb7b9:4 Abmaj7:4 Abmaj7:4 Am7:4 D7:2 F7:2 Gm7:2 C7:2 Fm7:2 Bb7:2',
      misty, 'Eb6:4 Fm7:2 Bb7:2')
  },
  'jazz-georgia-on-my-mind': {
    status:'study',
    source:chart('Georgia_On_My_Mind_C_Instruments'),
    evidence:'F major. The practice part selects one line from the alternate changes, including the bass descent D, C sharp, C, B in the bridge. Split beats are approximate.',
    events:sequence(georgia, 'Fmaj7:2 Dm7:2 Gm7:2 C7:2', georgia, 'Fmaj7:4 Em7b5:2 A7b9:2',
      'Dm7:4 Bb7:2 A7:2 Dm7:4 Dm7:2 G7:2 Dm7:2 Dm7/C#:2 Dm7/C:2 Bm7b5:1 E7:1 Am7:2 D7:2 Gm7:2 C7:2',
      georgia, 'Fmaj7:4 Gm7:2 C7:2')
  },
  'jazz-on-green-dolphin-street': {
    status:'study',
    source:'https://jazzchanges.app/on-green-dolphin-street/',
    evidence:'ABAC changes transposed from E-flat to the studio key of C. The A sections keep a tonic pedal through the two neighbouring chords. The closing section retains both descending bass figures.',
    events:sequence(dolphin, 'Dm7:4 G7:4 Cmaj7:4 Cmaj7:4 Fm7:4 Bb7:4 Ebmaj7:4 Dm7:2 G7:2',
      dolphin, 'Dm7:2 Dm7/C:2 Bm7b5:2 E7b9:2 Am7:2 Am7/G:2 F#m7b5:2 B7b9:2 Em7:2 A7:2 Dm7:2 G7:2 C6:4 Dm7:2 G7:2')
  }
};
