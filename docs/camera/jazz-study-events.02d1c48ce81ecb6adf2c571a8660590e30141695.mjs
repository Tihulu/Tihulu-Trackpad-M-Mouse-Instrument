// SPDX-License-Identifier: AGPL-3.0-or-later
// #1–#5 retain each mode exercise's exact voicings and single-note colours.
// The changes follow the cited sections. The short fills and their placement
// are practice choices, not transcriptions of a particular solo.
const repeat = (n,part) => Array(n).fill(part).join(' ');
const play = (...parts) => parts.join(' ');
const study = (source,evidence,events) => ({status:'study',source,evidence,events});
const soWhat = 'https://openaccess.city.ac.uk/id/eprint/8397/3/Playing_outside_-_excursions_from_the_tonality_in_jazz_improvisation_-_vol1.pdf#page=125';
const bags = 'https://effendi.me/jazz/all/Bags_Groove_C.pdf';
const inner = 'https://youthjazz.us/wp-content/uploads/2019/02/umi-uncg-1618.pdf#page=33';
const tunisia = 'https://chopin.edu.pl/uploaded_files/1713564210_1713521803a-night-in-tunisia.pdf';
const caravan = 'https://nielsdalgaard.com/jazz-standards/caravan/';

// Sixteen bars in D, eight a semitone higher, then eight back home.
const modalForm = (a,b) => play(a,a,b,a);
const dorian = repeat(2,'#2:1 #1:3 #3:4 #5:3.5 #4:0.5 #2:1 #1:3');
const dorianUp = repeat(2,'@53,58,63:1 @51,56,61:3 Ebm7:4 @51,56,60:3.5 @60:0.5 @53,58,63:1 @51,56,61:3');
const bebop = repeat(2,'#1:2.5 #2:0.5 #3:0.5 #4:0.5 #1:4 #5:4 #1:4');
const bebopUp = repeat(2,'Ebm7:2.5 @54:0.5 @55:0.5 @56:0.5 Ebm7:4 @51,56,60:4 Ebm7:4');
const blues = (first,answer) => play(first,'Bb7:4 Bb7:4',answer,'Gm7:4 Gm7:4 C7:4 #1:4');
const innerTail = play(repeat(4,'Ebmaj7#11:4'),repeat(4,'Dbmaj7#11:4'));
const afro = repeat(3,'Eb7:4 Dm:4');
const caravanA = colours => play(repeat(3,colours),repeat(4,'Fm7:4'));
const stride = 'Fm7:2 F#dim7:2 Eb/G:2 Eb7:2 Ab6:2 Abm6:2 Eb/G:2 C7:2 Fm7:2 Bb7:2';

export const jazzStudyEvents = {
  'repertoire-jazz.dorian':study(soWhat,
    'Dorian call and response. The descending fourth-based answer and its B natural move up a semitone in the bridge and back down in the final eight bars.',
    modalForm(dorian,dorianUp)),
  'repertoire-jazz.mixolydian':study(bags,
    'The twelve-bar F blues moves to B-flat in bar five. The D passing colour belongs to the F dominant, before the G minor and C dominant turnaround.',
    blues('#1:4 #2:4 #3:3.5 #4:0.5 #1:4','#5:2 #2:2 #1:4')),
  'repertoire-jazz.lydian':study(inner,
    'First sixteen bars. Four measures of F-sharp half-diminished lead to three descending major-seventh areas. The F section singles out B natural.',
    play(repeat(4,'F#m7b5:4'),'#1:4 #2:3.5 #3:0.5 #4:4 #5:2 #4:2',innerTail)),
  'repertoire-jazz.locrian':study(tunisia,
    'Two passes of the A section. Each E half-diminished chord shares a bar with A dominant. Short Locrian responses fit inside the first two beats.',
    play(afro,'#1:1.5 #3:0.5 A7b5:2 Dm:4',afro,'#2:0.5 #5:1 #4:0.5 A7b5:2 Dm:4')),
  'repertoire-jazz.melodicMinor':study(
    'https://cola.unh.edu/sites/default/files/media/2025-08/2025-jazz-lead-sheets.pdf#page=3',
    'Opening eight bars. The minor-major harmony drops a whole step and returns. The last two measures divide between four chords.',
    '#1:4 #2:3.5 #3:0.5 Abm(maj7):4 Abm(maj7):4 #4:2 #1:2 #5:2 #1:2 Fm7:2 Bb7b9:2 Bbm7:2 Eb7:2'),
  'repertoire-jazz.lydianDominant':study(
    'https://www.swiss-jazz.ch/standards-jazz/TakeThTrain.pdf',
    'Opening A section. The D dominant colour lasts two bars. The return uses the two short substitute dominants on A-flat and D-flat.',
    'C:4 C:4 #1:2 #2:1.5 #3:0.5 #5:2 #4:0.5 #1:1.5 Dm7:2 Ab7:2 G7:2 Db7#11:2 C:4 C:4'),
  'repertoire-jazz.altered':study(tunisia,
    'Two A-section cadences. The altered dominant takes the second half of bar seven. The flat and sharp ninths are short exercise tones before the tonic.',
    play(afro,'Em7b5:2 #1:1 #3:0.5 #4:0.5 Dm:4',afro,'Em7b5:2 #5:1 #2:1 Dm:4')),
  'repertoire-jazz.locrianNatural2':study(inner,
    'Opening sixteen bars. G sharp colours the four bars on F-sharp half-diminished before the change to F major with a raised fourth.',
    play('#1:4 #4:4 #2:3.5 #3:0.5 #5:2 #1:2',repeat(4,'Fmaj7#11:4'),innerTail)),
  'repertoire-jazz.phrygianDominant':study(caravan,
    'A section in the sixteen-bar count. A short E to D-flat response colours the twelve-bar dominant before four bars of F minor.',
    caravanA('#1:4 #2:4 #5:3.5 #4:0.5 #1:3 @64:0.5 #3:0.5')),
  'repertoire-jazz.wholeTone':study(
    'https://www.swiss-jazz.ch/standards-jazz/Ju-Ju.pdf',
    'The 3/4 opening alternates the two augmented shapes for eight bars. The harmony then steps down through B-flat and A, with two bars per change.',
    play(repeat(2,'#1:3 #4:3 #2:2.5 #3:0.5 #5:3'),
      'Bb7#5:6 A7:6 Abmaj7:6 Em7:6 Fmaj7:6 Bm7:6 Fmaj7:6 B7b9:6')),
  'repertoire-jazz.diminishedHalfWhole':study(caravan,
    'The same sixteen-bar A section with a diminished upper structure. F sharp and D flat are brief passing colours on the dominant.',
    caravanA('#1:4 #2:3.5 #4:0.5 #5:4 #2:3.5 #3:0.5')),
  'repertoire-jazz.diminishedWholeHalf':study(
    'https://guitarscribble.com/chord-progressions/aint-misbehavin',
    'Two opening sections in E-flat. The diminished approach to F minor and the next diminished move to the G bass are separate. The first has a short passing response.',
    play('Eb6:2 #1:1 #3:0.5 #4:0.5',stride,'G7:2 C7:2 F7:2 Bb7:2',
      'Eb6:2 #2:1 #5:0.5 #1:0.5',stride,'Eb6:2 Abm6:2 Eb6:2 G7:2')),
  'repertoire-jazz.bebopDominant':study(bags,
    'F blues with the E-flat, E natural, F exercise in consecutive eighth notes. The root returns before the next chord change.',
    blues('#1:2.5 #2:0.5 #3:0.5 #4:0.5 #1:4 #5:4 #1:4','#1:2.5 #2:0.5 #3:0.5 #4:0.5 #1:4')),
  'repertoire-jazz.bebopMajor':study(
    'https://jazzstandardslibrary.com/tunes/when-the-saints-go-marching-in/',
    'Community changes in the studio key of C. Play G, A-flat and A in one beat and a half on the tonic sixth. The minor subdominant follows the major one.',
    '#1:2.5 #2:0.5 #3:0.5 #4:0.5 #1:4 #5:4 #1:4 #5:4 #1:4 G7:4 G7:4 #1:4 C7:4 F:4 Fm:4 #1:4 D7:2 G7:2 #1:4 G7:4'),
  'repertoire-jazz.bebopDorian':study(soWhat,
    'The Dorian exercise connects F to G through F sharp in three eighth notes. All three notes move up a semitone for the bridge.',
    modalForm(bebop,bebopUp))
};
