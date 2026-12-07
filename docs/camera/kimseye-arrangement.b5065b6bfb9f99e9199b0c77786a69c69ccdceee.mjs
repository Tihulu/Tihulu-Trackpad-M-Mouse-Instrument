// Song-specific arrangement data, CC BY-NC-SA 4.0. See SONG_DATA_LICENSE.md.
// These editable accompaniments were authored from the melodic phrases and cadences.

export const kimseyeSections = [
  {id:"intro", label:"Aranağme", firstBar:1, lastBar:8, cue:"Upper descent to Rast", bankId:"main"},
  {id:"intro-repeat", label:"Aranağme · repeat", firstBar:9, lastBar:16, cue:"Repeat the instrumental phrase", bankId:"main"},
  {id:"zemin", label:"Zemin", firstBar:17, lastBar:23, cue:"Rast opening · Neva and Dügâh rests", bankId:"main"},
  {id:"zemin-repeat", label:"Zemin · repeat", firstBar:24, lastBar:30, cue:"Repeat, then prepare the upper register", bankId:"main"},
  {id:"nakarat", label:"Nakarat", firstBar:31, lastBar:37, cue:"Rise to Gerdaniye, descend through Neva", bankId:"main"},
  {id:"nakarat-repeat", label:"Nakarat · cadence", firstBar:38, lastBar:44, cue:"Rast cadence, then the meyan connection", bankId:"main"},
  {id:"meyan", label:"Meyan", firstBar:45, lastBar:51, cue:"Upper register · one-comma-flat E", bankId:"meyan"},
  {id:"meyan-repeat", label:"Meyan · repeat", firstBar:52, lastBar:58, cue:"Return through E-flat toward Neva", bankId:"meyan"},
  {id:"return", label:"Nakarat · return", firstBar:59, lastBar:65, cue:"Upper phrase returns", bankId:"main"},
  {id:"final", label:"Final karar", firstBar:66, lastBar:71, cue:"Descending phrase · F-sharp leads to Rast", bankId:"main"}
];

// One assignment per source measure. Cadential changes inside measures are below.
export const kimseyeFingerProgression = [
  2,3,1,3,4,3,5,1,
  2,3,1,3,4,3,5,1,
  1,3,2,5,4,5,1,
  1,3,2,5,4,5,3,
  1,1,2,5,4,5,3,
  1,1,2,5,4,1,1,
  3,2,2,5,4,3,1,
  3,2,2,5,4,5,3,
  1,1,2,5,4,5,3,
  1,1,2,5,4,1
];

// Dem and fifths follow phrase resting tones. Long Neva notes and the final
// Rast returns determine these changes independently of the tertian arrangement.
export const kimseyeTraditionalProgression = [
  3,3,4,3,3,3,5,1,
  3,3,4,3,3,3,5,1,
  1,3,1,5,2,3,1,
  1,3,1,5,2,3,3,
  4,4,1,5,1,3,3,
  4,4,1,5,1,1,1,
  3,2,2,5,4,3,1,
  3,2,2,5,4,5,3,
  4,4,1,5,1,3,3,
  4,4,1,5,1,1
];

export const kimseyeCadences = [
  {bar:23, eighth:7, before:5, after:1, label:"Rast cadence"},
  {bar:43, eighth:5, before:5, after:1, label:"Rast cadence"},
  {bar:71, eighth:5, before:5, after:1, label:"Final Rast cadence"}
];

const chord = (name, notes) => ({name, notes, inversion:0});

export const kimseyeBanks = {
  traditional: {
    main: [
      chord("Rast dem", [43,55]),
      chord("Çargâh dem", [48,60]),
      chord("Neva dem", [50,62]),
      chord("Rast · open fifth", [43,50]),
      chord("Neva · open fifth", [50,57])
    ],
    meyan: [
      chord("Rast dem", [43,55]),
      chord("Çargâh dem", [48,60]),
      chord("Acem · open fifth", [53,60]),
      chord("Çargâh · open fifth", [48,55]),
      chord("Neva dem", [50,62])
    ]
  },
  quartal: {
    main: [
      chord("G–C–F", [43,48,53]),
      chord("C–F–B♭", [48,53,58]),
      chord("D–G–C", [50,55,60]),
      chord("F–B♭–E♭", [53,58,63]),
      chord("A–D–G", [45,50,55])
    ],
    meyan: [
      chord("G–C–F", [43,48,53]),
      chord("A–D–G", [45,50,55]),
      chord("F–B♭–E♭", [53,58,63]),
      chord("C–F–B♭", [48,53,58]),
      chord("D–G–C", [50,55,60])
    ]
  },
  western: {
    main: [
      chord("Gm", [55,58,62]),
      chord("Cm", [48,51,55]),
      chord("D", [50,54,57]),
      chord("E♭", [51,55,58]),
      chord("D7", [50,54,57,60])
    ],
    meyan: [
      chord("Gm", [55,58,62]),
      chord("C · E lowered one comma", [48,52,55]),
      chord("F", [53,57,60]),
      chord("Cm", [48,51,55]),
      chord("D7", [50,54,57,60])
    ]
  }
};
