// SPDX-License-Identifier: AGPL-3.0-or-later
import {normalizeMeter,validGroups,validSignature} from './meter.2cafd52d0a6af4dda4192293a9b32114259e6116.mjs';
import {SONG_REPERTOIRE} from './song-repertoire.2cafd52d0a6af4dda4192293a9b32114259e6116.mjs';

const factory=new Map(SONG_REPERTOIRE.map(song=>[song.id,song]));

// The three peşrev entries display the usûl name. The numerator and
// denominator are Pay/Payda in row 1 of each preset's linked SymbTr TXT.
// The first bar of the Nahawand study is identified in eastern-events.mjs.
const signatures=new Map([
  ['repertoire-tr.suzidil','28/4'],
  ['repertoire-tr.suzinak','24/4'],
  ['repertoire-tr.kurdilihicazkar','32/4'],
  ['repertoire-ar.nahawand','10/8'],
]);

// Group lengths are in denominator units. In particular, the closed Curcuna
// accents match the Hand score's ticks 0, 240 and 336 at 96 ticks/quarter.
const groupsBySong=new Map([
  ['kimseye-etmem-sikayet',[5,2,3]],
  ['repertoire-tr.nihavend-song-aeu',[5,2,3]],
  ['havada-bulut-yok',[5,2,3]],
  ['repertoire-tr.saba',[3,2,2]],
  ['cayeli-nden-oteye',[3,2,2]],
  ['samiotissa',[3,2,2]],
  ['synnefiasmeni-kyriaki',[2,2,2,3]],
  ['nyhtose-horis-feggari',[2,2,2,3]],
  ['gecti-omrun-nevbahari',[3,2,3]],
  ['zuluf-dokulmus-yuze',[2,3,3]],
]);

// Practice grooves shared by all three drum engines. The source BPM stays
// independent of the choice of kit and of the number of pulses per bar.
const styles=new Map([
  ['daft-punk-veridis-quo','house'],
  ['daft-punk-get-lucky','funk'],
  ['daft-punk-giorgio-by-moroder','funk'],
  ['daft-punk-within','jazzfunk'],
  ['kavinsky-nightcall','synthwave'],
  ['kavinsky-pacific-coast-highway','synthwave'],
  ['depeche-mode-enjoy-the-silence','synthwave'],
  ['a-ha-take-on-me','synthwave'],
  ['baris-manco-donence','funk'],
  ['sezen-aksu-gulumse','hand'],
  ['jazz-blue-bossa','bossa'],
  ['repertoire-jazz.melodicMinor','bossa'],
  ['repertoire-jazz.locrian','bossa'],
  ['repertoire-jazz.altered','bossa'],
]);

function fixedMeter(text,groups){
  const matches=String(text??'').matchAll(/(?:^|[^\d])(\d{1,2})\s*\/\s*(\d{1,2})(?!\d)/g);
  let signature;
  for(const [,n,d] of matches){
    // A label may repeat the same signature, e.g. Devr-i Hindî (7/8) · 7/8.
    if(!validSignature(+n,+d) || (signature && (signature.numerator!==+n || signature.denominator!==+d)))return null;
    signature={numerator:+n,denominator:+d};
  }
  return signature?normalizeMeter({...signature,groups}):null;
}

function groove(song,meter){
  if(styles.has(song.id))return styles.get(song.id);
  const signature=meter && meter.numerator+'/'+meter.denominator;
  if(signature==='3/4')return 'waltz';
  if(meter?.denominator===8 && meter.groups.every(n=>n===3))return 'compound';
  if(signature==='5/4')return 'oddJazz';
  if(meter && (meter.numerator>=7 || signature==='5/8')){
    if(signature!=='8/8' || meter.groups.includes(3))return 'aksak';
  }
  if(song.category==='jazz')return 'jazzfunk';
  if(song.category==='popular')return 'rock';
  return 'hand';
}

function importedRhythm(song){
  const {bpm}=song;
  if(!Number.isInteger(bpm) || bpm<40 || bpm>240)return null;
  const hint=String(song.importData?.rhythm??'');
  const text=song.meter && song.meter!=='—' ? song.meter : song.importData?.sourceMeter;
  const meter=fixedMeter(text);
  const grouping=(text+' '+hint).match(/\d+(?:\s*\+\s*\d+)+/)?.[0].split('+').map(Number);
  if(meter && validGroups(grouping,meter.numerator))meter.groups=grouping;
  const style=[
    [/\bbossa\b/i,'bossa'],[/\bhouse\b/i,'house'],[/\bsynthwave\b/i,'synthwave'],
    [/\bhip[ -]?hop\b/i,'hiphop'],[/\breggae\b/i,'reggae'],[/\bjazz[ -]?funk\b/i,'jazzfunk'],
    [/\bfunk\b/i,'funk'],[/\brock\b/i,'rock'],[/\b(?:aksak|usul)\b/i,'aksak'],
  ].find(([pattern])=>pattern.test(hint))?.[1] ?? groove(song,meter);
  return {bpm,meter,style};
}

// Null meter leaves the current grid intact for free phrases, listening
// references and changing meters. Their practice tempo is still available.
export function songRhythm(song){
  if(song?.origin==='imported')return importedRhythm(song);
  const preset=factory.get(song?.id);
  if(!preset)return null;
  const meter=fixedMeter(signatures.get(preset.id)??preset.meter,groupsBySong.get(preset.id));
  return {bpm:preset.bpm,meter,style:groove(preset,meter)};
}
