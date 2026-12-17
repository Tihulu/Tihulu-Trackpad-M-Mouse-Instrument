// SPDX-License-Identifier: AGPL-3.0-or-later
import {DRUMS} from './drum-kits.js';
import {drumPatternTools} from '../camera/drum-meter.mjs';
// Keep the original lane keys so previously saved pad banks and step edits reopen unchanged.
const lanes = ['kick', 'snare', 'hat', 'lowTom'];
// Keep legacy sequencer IDs and the mid-tom's original note 48. A live pad
// mapped to the catalog's tommid keeps its independently editable MIDI note.
const laneIds = {closedhat:'hat',openhat:'openHat',tomlow:'lowTom',tommid:'midTom',tomhigh:'highTom'};
const voices = Object.fromEntries(DRUMS.map(drum => [
  laneIds[drum.id] || drum.id,
  [drum.id === 'tommid' ? 48 : drum.note, drum.name, drum.tr]
]));
// Original, editable one-bar grooves. Indices are sixteenth notes starting at zero.
const eighths = [0,2,4,6,8,10,12,14];
const grooves = {
  rock:{name:['Rock backbeat','Rock'], voices:lanes, beats:[[0,8],[4,12],eighths,[]]},
  house:{name:['House','House'], voices:['kick','clap','openHat','hat'], beats:[[0,4,8,12],[4,12],[2,6,10,14],[3,11,15]]},
  hiphop:{name:['Half-time hip-hop','Yarı zamanlı hip-hop'], voices:['kick','snare','hat','rim'], beats:[[0,3,10,14],[8],[0,2,4,6,8,10,12,14,15],[7,13]]},
  funk:{name:['Funk','Funk'], voices:['kick','snare','hat','openHat'], beats:[[0,3,6,10],[4,7,12,15],[0,1,4,6,8,9,12,14],[2,11]]},
  reggae:{name:['Reggae one-drop','Reggae one-drop'], voices:['kick','rim','hat','highTom'], beats:[[8],[8,15],[2,6,10,14],[13]]},
  bossa:{name:['Bossa nova','Bossa nova'], voices:['kick','rim','hat','ride'], beats:[[0,6,8,14],[0,3,6,10,12],eighths,[2,10]]},
  jazzfunk:{name:['Jazz funk','Caz funk'], voices:['kick','snare','ride','openHat'], beats:[[0,5,10],[4,9,12],[0,2,5,6,8,10,13,14],[3,15]]},
  turkish:{name:['Darbuka · 4/4','Darbuka · 4/4'], voices:['darbukadum','darbukatek','darbukaka','tambourine'], beats:[[0,6,8],[4,10,12],[3,7,14,15],[0,4,8,12]]},
  hand:{name:['Hand percussion · 8/8','El perküsyonu · 8/8'], voices:['lowTom','rim','highTom','clap'], beats:[[0,6,12],[3,9,14],[5,10,15],[6,12]]},
  brushes:{name:['Jazz brushes','Caz fırçaları'], voices:['kick','brushtap','brushsweep','pedalhat'], beats:[[0,8],[4,7,12,15],[0,4,8,12],[4,12]]},
  deep808:{name:['808 · Sub & snaps','808 · Alt bas ve şıklatma'], voices:['subkick','snap','hat','openHat'], beats:[[0,7,10],[8],[0,2,4,5,6,8,10,12,13,14,15],[3,11]]},
  club909:{name:['909 · Club pulse','909 · Kulüp ritmi'], voices:['punchkick','clap','openHat','ridebell'], beats:[[0,4,8,12],[4,12],[2,6,10,14],[3,7,9,15]]},
  synthwave:{name:['Synthwave','Synthwave'], voices:['kick','gatesnare','hat','synthtom'], beats:[[0,4,8,12],[4,12],eighths,[7,13,15]]},
  metal:{name:['Metal · Double kick','Metal · Çift bas davul'], voices:['punchkick','snare','china','lowTom'], beats:[[0,1,2,3,6,7,8,9,10,11,14,15],[4,12],[0,4,8,12],[13,15]]},
  breakbeat:{name:['Breakbeat','Breakbeat'], voices:['kick','snare','hat','splash'], beats:[[0,2,7,10],[4,6,9,12,15],[0,2,3,5,6,8,10,11,13,14],[0,14]]},
  davul:{name:['Davul · 4/4','Davul · 4/4'], voices:['davuldum','davultak','fingerzils','clap'], beats:[[0,6,8,14],[3,4,7,11,12,15],[0,2,6,8,10,14],[4,12]]},
  frame:{name:['Bendir & kudüm · 3+3+2','Bendir ve kudüm · 3+3+2'], voices:['bendirdum','bendirtek','kudumlow','kudumhigh'], beats:[[0,6,12],[2,4,8,10,14],[0,12],[6,15]]},
  tabla:{name:['Tabla · 16 steps','Tabla · 16 adım'], voices:['tablabayan','tabladayan','fingerzils','triangle'], beats:[[0,3,4,6,12,15],[0,2,4,5,7,8,10,11,13,14],[0,4,12],[8]]},
  cajon:{name:['Cajón & shaker','Kahon ve shaker'], voices:['cajonbass','cajonslap','shaker','claves'], beats:[[0,6,8,11],[4,12,15],eighths,[3,10,14]]},
  samba:{name:['Samba','Samba'], voices:['surdo','pandeiro','agogo','timbale'], beats:[[0,4,8,12],[0,1,3,4,6,7,8,9,11,12,14,15],[0,3,6,10,12],[7,13,15]]},
  cinematic:{name:['Cinematic drums','Sinematik davullar'], voices:['taiko','lowTom','gong','ridebell'], beats:[[0,3,8,10],[4,7,12,13,14],[0],[6,15]]},
  kasik:{name:['Spoons & jingle tongs','Kaşık ve zilli maşa'], voices:['dairedum','dairetek','spoons','masa'], beats:[[0,6,8,14],[4,7,12,15],[0,2,3,6,8,10,11,14],[4,12]]},
  glitch:{name:['Glitch & FM','Glitch ve FM'], voices:['punchkick','bitsnare','bitclick','fmbell'], beats:[[0,3,8,10,15],[4,12,14],[1,2,6,7,9,11,13,15],[5,10]]},
};
export const {
  normalizeDrumPattern,withMeter,chooseDrumStyle,drumStyleLabel,drumsAtStep,mountDrumPattern,normalizeParts,mountPartControls
}=drumPatternTools({lanes,grooves,voices,sharedMidi:true});
