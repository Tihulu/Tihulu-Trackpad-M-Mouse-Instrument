// SPDX-License-Identifier: AGPL-3.0-or-later
import {drumPatternTools} from './drum-meter.99b13c45041cd18f1176ae1427871b983fe142b2.mjs';
// Keep the original lane keys so previously saved pad banks and step edits reopen unchanged.
const lanes = ['kick', 'snare', 'hat', 'lowTom'];
const voices = {
  kick:[36,'Kick','Bas davul'], snare:[38,'Snare','Trampet'], hat:[42,'Hi-hat','Hi-hat'],
  lowTom:[45,'Low tom','Kalın tom'], midTom:[48,'Mid tom','Orta tom'], highTom:[50,'High tom','İnce tom'],
  openHat:[46,'Open hi-hat','Açık hi-hat'], crash:[49,'Crash','Crash'], ride:[51,'Ride','Ride'],
  clap:[39,'Clap','Alkış'], rim:[37,'Rim click','Kenar vuruşu'], cowbell:[56,'Cowbell','Kampana'],
};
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
  synthwave:{name:['Synthwave','Synthwave'],voices:['kick','snare','hat','midTom'],beats:[[0,4,8,12],[4,12],eighths,[7,13,15]]},
  hand:{name:['Hand percussion · 8/8','El perküsyonu · 8/8'], voices:['lowTom','rim','highTom','clap'], beats:[[0,6,12],[3,9,14],[5,10,15],[6,12]]},
};
export const {
  normalizeDrumPattern,withMeter,chooseDrumStyle,drumStyleLabel,drumsAtStep,mountDrumPattern,normalizeParts,mountPartControls
}=drumPatternTools({lanes,grooves,voices});
