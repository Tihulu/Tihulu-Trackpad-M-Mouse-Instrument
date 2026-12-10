// SPDX-License-Identifier: AGPL-3.0-or-later
import {songPage,readOrder} from '../camera/song-sets.mjs';
import {getScale} from '../shared/world-scales.js';
import {validPad, voicings} from './pad-bank.js';
import {DRUM_NOTES, drumTone} from './music.js';
import {DRUMS, DRUM_KIT_PRESETS} from './drum-kits.js';
import {isPadSound} from './pad-sounds.js';

export const PAD_COUNT = 16;
export const MAX_PAD_COUNT = 25;
export const padKeys=Object.freeze([...'asdfghjkzxcvbnm,qwertyuio']);
export const gridSize = size => size===3 || size===5 ? size : 4;
export const gridCount = size => gridSize(size) ** 2;
export {SONG_REPERTOIRE, songTempoLabel} from '../camera/song-repertoire.mjs';
const presetPrefix = 'tihulu-pocket-pad-library-v1:';
const cleanName = text => typeof text === 'string' ? text.trim().slice(0,80) : '';

const kit = ['kick','snare','closedhat','openhat','clap','tomlow','crash','ride','tommid','tomhigh','rim','cowbell','kick','snare','closedhat','ride'];
export const DEFAULT_DRUMS = kit.map((voice,i) => ({
  voice, note: i < 12 ? DRUM_NOTES[voice] : [35,40,44,53][i-12], name: ''
}));

const kitPads = pairs => pairs.map(([voice,note])=>({voice,note,name:''}));
const percussion = new Map(DRUMS.map(voice=>[voice.id,voice]));
// Keep the original 16 assignments in order. The four accents on pads 17–20
// and the last five pads of the 5×5 layout complement each kit individually.
// A [voice, note] pair uses an alternate GM substitute when the default note
// is already taken by the original layout.
const kitExtensions = {
  'gm-studio':['splash','china','tambourine','shaker', 'bongohigh','bongolow','congaopen','congalow','timbale'],
  'toms-cymbals':['kick','snare','ridebell','china', 'clap','tambourine','shaker','timbale','triangle'],
  house:['snare','shaker','tambourine','claves', 'bongohigh','bongolow','congaopen','congalow','agogo'],
  'jazz-ride':['brushsweep','cowbell','woodblock','triangle', 'shaker','bongohigh','bongolow','congaopen','congalow'],
  'funk-percussion':['tomlow','tommid','tomhigh','ridebell', 'tambourine','shaker','claves','agogo','timbale'],
  rock:['pedalhat','ridebell','gatesnare','subkick', 'woodblock','timbale','claves','agogo','triangle'],
  hiphop:['gatesnare','pedalhat','ridebell','splash', 'woodblock','claves','congaopen','congalow','triangle'],
  funk:['splash','claves','agogo','woodblock', 'bongohigh','bongolow','congaopen','congalow','timbale'],
  reggae:['pedalhat','ride','ridebell','clap', 'congaopen','congalow','claves','agogo','timbale'],
  bossa:['brushsweep','pedalhat','ridebell','openhat', 'timbale','triangle','woodblock','clap','splash'],
  jazzfunk:['ridebell','pedalhat','splash','woodblock', 'congaopen','congalow','bongohigh','bongolow','timbale'],
  hand:['surdo','timbale','woodblock','triangle', 'bendirdum','bendirtek','kudumhigh','davuldum','gong'],
  turkish:['davuldum',['davultak',40],['bendirtek',63],'woodblock', ['kudumlow',47],'kudumhigh','timbale','agogo','gong'],
  brushes:['woodblock','cowbell','claves','triangle', 'bongohigh','bongolow','congaopen','congalow','tambourine'],
  deep808:['gatesnare','pedalhat','ridebell','splash', 'woodblock','claves','agogo','tambourine','timbale'],
  club909:['gatesnare','cowbell','splash','china', 'tambourine','claves','woodblock','congaopen','congalow'],
  synthwave:['snare','pedalhat','ridebell','china', 'shaker','tambourine','claves','woodblock','triangle'],
  metal:['taiko','davuldum','clap','cowbell', 'tambourine','shaker','woodblock','triangle','timbale'],
  breakbeat:['tomlow','tommid','crash','china', 'pedalhat','ridebell','tambourine','bongohigh','bongolow'],
  davul:['taiko','cajonbass','cajonslap','bongolow', 'congaopen','timbale','agogo','claves','gong'],
  frame:['taiko','gong','claves','bongolow', 'timbale','congaopen','cajonbass','cajonslap','agogo'],
  tabla:['kudumlow','kudumhigh','davuldum','davultak', 'cajonbass','cajonslap','agogo','claves','timbale'],
  cajon:['timbale','surdo','cowbell','agogo', 'bendirdum','bendirtek','kudumlow','kudumhigh','fingerzils'],
  samba:['kick','rim','closedhat','openhat', 'tomlow','tommid','tomhigh','crash','ride'],
  cinematic:['kick','snare','clap','gatesnare', 'bendirdum','bendirtek','tablabayan','tabladayan','timbale']
};

function kitPreset({id,name,kit,voices,extras}) {
  const layout=[...voices,...extras].map(key=>percussion.get(key));
  return {
    id, kit, title:name.en, titleTR:name.tr, titleDE:name.de,
    description:{
      en:'Pads 1–4 · '+layout.slice(0,4).map(d=>d.name).join(' / '),
      tr:'İlk dört pad · '+layout.slice(0,4).map(d=>d.tr).join(' / '),
      de:'Pads 1–4 · '+layout.slice(0,4).map(d=>d.de).join(' / '),
    },
    bank:kitPads(layout.map(d=>[d.id,DRUM_NOTES[d.id]]))
  };
}

export const DRUM_KITS = [
  {
    id:'gm-studio', kit:'studio', title:'Studio kit · General MIDI', titleTR:'Stüdyo seti · General MIDI',
    description:{en:'Kick, snare, hats and cymbals on pads 1–8. Pads 13–16 use MIDI 35, 40, 44 and 53 with the built-in kick, snare, closed hat and ride voices.',
      tr:'İlk sekiz padde kick, trampet, hi-hat ve ziller bulunur. 13–16. padler MIDI 35, 40, 44 ve 53 ile dahili kick, trampet, kapalı hi-hat ve ride seslerini eşler.'},
    bank:DEFAULT_DRUMS
  },
  {
    id:'toms-cymbals', kit:'studio', title:'Toms & cymbals · General MIDI', titleTR:'Tomlar ve ziller · General MIDI',
    description:{en:'Six GM tom notes (41, 43, 45, 47, 48, 50) use the low, mid and high built-in toms. Pads 7–8 play rim and cowbell. Pads 9–16 play hats, splash, crashes and rides.',
      tr:'Altı GM tom notası (41, 43, 45, 47, 48, 50) dahili pes, orta ve tiz tomları kullanır. 7–8. padlerde kasnak ve inek çanı var. 9–16. padler hi-hat, splash, crash ve ride zillerini çalar.'},
    bank:kitPads([['tomlow',41],['tomlow',43],['tommid',45],['tommid',47],['tomhigh',48],['tomhigh',50],['rim',37],['cowbell',56],
      ['closedhat',42],['pedalhat',44],['openhat',46],['splash',55],['crash',49],['crash',57],['ride',51],['ride',59]])
  },
  {
    id:'house', kit:'house', title:'House · four on the floor', titleTR:'House · dört vuruş',
    description:{en:'Pads 1–4 pair kick, clap, closed and open hi-hat. Pads 5–8 add an alternate kick, electric snare, pedal hat and ride.',
      tr:'İlk dört padde bas davul, alkış, kapalı ve açık hi-hat var. 5–8. padlerde alternatif bas davul, elektronik trampet, pedal hi-hat ve ride çalınır.'},
    bank:kitPads([['kick',36],['clap',39],['closedhat',42],['openhat',46],
      ['punchkick',35],['gatesnare',40],['pedalhat',44],['ride',51],
      ['rim',37],['tomlow',41],['tommid',47],['tomhigh',50],
      ['cowbell',56],['crash',49],['ridebell',53],['splash',55]])
  },
  {
    id:'jazz-ride', kit:'jazz', title:'Jazz · ride and cross-stick', titleTR:'Caz · ride ve kasnak',
    description:{en:'Pads 1–4 put ride, ride bell, pedal hi-hat and side stick under four fingers. Pads 5–8 hold the acoustic kit.',
      tr:'İlk dört padde ride, ride göbeği, pedal hi-hat ve kasnak bulunur. 5–8. padlerde akustik davul seti vardır.'},
    bank:kitPads([['ride',51],['ridebell',53],['pedalhat',44],['rim',37],
      ['kick',35],['snare',38],['closedhat',42],['openhat',46],
      ['tomlow',43],['tommid',47],['tomhigh',48],['tomhigh',50],
      ['ride',59],['splash',55],['crash',49],['crash',57]])
  },
  {
    id:'funk-percussion', kit:'funk', title:'Funk · kit and hand percussion', titleTR:'Funk · davul ve el perküsyonu',
    description:{en:'Play kick, snare, side stick and cowbell on pads 1–4. Pads 9–12 play high and low bongos and congas (MIDI 60, 61, 63, 64).',
      tr:'İlk dört padde bas davul, trampet, kasnak ve inek çanı çalınır. 9–12. padlerde ince ve kalın bongo ve konga sesleri var (MIDI 60, 61, 63, 64).'},
    bank:kitPads([['kick',36],['snare',38],['rim',37],['cowbell',56],
      ['closedhat',42],['pedalhat',44],['openhat',46],['clap',39],
      ['bongohigh',60],['bongolow',61],['congaopen',63],['congalow',64],
      ['kick',35],['snare',40],['crash',49],['ride',51]])
  },
  // Pocket already has Studio and House layouts with stable MIDI assignments.
  ...DRUM_KIT_PRESETS.filter(row=>!['classic','house'].includes(row.id)).map(kitPreset)
].map(row=>{
  const extra=kitExtensions[row.id].map(key=>Array.isArray(key)?key:[key,DRUM_NOTES[key]]);
  const bank=[...row.bank.map(pad=>({...pad})),...kitPads(extra)];
  return {...row,bank,aliases:[row.titleDE,...bank.flatMap(({voice})=>{
    const d=percussion.get(voice);return [d.name,d.tr,d.de];
  })]};
});

export function validDrum(input) {
  if (typeof input?.voice!=='string' || !Object.hasOwn(DRUM_NOTES,input.voice) || !Number.isInteger(input.note) || input.note < 0 || input.note > 127) return null;
  return {voice:input.voice, note:input.note, name:cleanName(input.name).slice(0,32)};
}

function legacyDrums(input) {
  return DEFAULT_DRUMS.map((fallback,i) => validDrum(input?.[i]) ?? {...fallback});
}

export function expandedDrums(input) {
  const bank=legacyDrums(input);
  // Old saves did not include a factory ID. A renamed kit can still recover
  // its own accents when the original voice and MIDI assignments match.
  const factory=DRUM_KITS.find(row=>bank.every(({voice,note},i)=>
    row.bank[i].voice===voice && row.bank[i].note===note)) ?? DRUM_KITS[0];
  for(let i=PAD_COUNT;i<MAX_PAD_COUNT;i++)bank.push(validDrum(input?.[i]) ?? {...factory.bank[i]});
  return bank;
}

export function drumBank(input) {
  return Array.isArray(input) && input.length>PAD_COUNT ? expandedDrums(input) : legacyDrums(input);
}

export function chordBank(input) {
  if (!input || !getScale(input.scale) || !Number.isInteger(input.tonic) || input.tonic < 0 || input.tonic > 127) return null;
  const pads = {};
  for (let i=0;i<MAX_PAD_COUNT;i++) {
    const pad = validPad(input.pads?.[i]);
    if (pad) pads[i] = pad;
  }
  let songInfo={};
  if(typeof input.songId==='string' && /^[a-zA-Z0-9_.-]{1,150}$/.test(input.songId)){
    const songSize=gridSize(input.songSize);
    const songPage=Number.isInteger(input.songPage) && input.songPage>=0 && input.songPage*gridCount(songSize)<2048 ? input.songPage : 0;
    const overrides={};
    for(const [index,item] of Object.entries(input.overrides??{})){
      const pad=validPad(item?.pad);
      if(pad && /^\d{1,4}$/.test(index) && Number(index)<2048 && typeof item.base==='string' && item.base.length<320)
        overrides[index]={pad,base:item.base};
    }
    const songAnchor=Number.isInteger(input.songAnchor) && input.songAnchor>=0 && input.songAnchor<2048 &&
      Math.floor(input.songAnchor/gridCount(songSize))===songPage?input.songAnchor:songPage*gridCount(songSize);
    songInfo={songId:input.songId,songPage,songSize,songAnchor,overrides};
  }
  return {...songInfo,scale:getScale(input.scale).id, tonic:input.tonic, voicing:voicings.includes(input.voicing)?input.voicing:'stack', pads,
    ...(isPadSound(input.sound)?{sound:input.sound}:{})};
}

export const pocketScope=group=>'pocket-'+group;
// An edit belongs to an absolute song step. Only the set numbers depend on
// the current grid, so remember the user's set queue separately per size.
export function resizeSong(bank,song,group,side) {
  side=gridSize(side);
  if(side===bank.songSize)return;
  const count=gridCount(side),scope=pocketScope(group);
  const old=readOrder(song,gridCount(bank.songSize),scope), next=readOrder(song,count,scope);
  const pages=Math.ceil(old.rows.length/count);
  const custom=next.order.length!==Math.ceil(next.rows.length/count) || next.order.some((n,i)=>n!==i);
  const queue=custom ? next.order.filter(n=>n<pages) : [];
  try {
    const storage=globalThis.localStorage;
    // Visiting a fresh grid must not erase edits made on a different grid
    // when this song is opened again after playing another preset.
    if(storage?.getItem(old.key)){
      storage.setItem(next.key,JSON.stringify({revision:2,steps:old.rows,loop:old.loop,follow:old.follow,
        order:queue.length?queue:Array.from({length:pages},(_,i)=>i)}));
    }
  } catch { /* Storage can be disabled. The factory order remains playable. */ }
  bank.songSize=side;
  bank.songAnchor=Math.min(bank.songAnchor,old.rows.length-1);
  bank.songPage=Math.floor(bank.songAnchor/count);
}
export const asSongPad=chord=>validPad({name:chord.label, notes:chord.notes.map(v=>v.midi+v.cents/100)});
export function songBank(song,group=0,side=4) {
  const chords=songPage(song,gridCount(side),0,pocketScope(group));
  return chordBank({scale:song.scaleId,tonic:song.tonicMidi,voicing:'stack',songId:song.id,songSize:side,
    pads:chords.map(asSongPad)});
}

export function scaleFamily(preset) {
  if (preset.group === 'Jazz') return 'jazz';
  if (preset.id.startsWith('classical.')) return 'classical';
  if (preset.id.startsWith('edo.')) return 'experimental';
  return 'world';
}

export function readPresets(storage,part) {
  const entries=[];
  for (let i=0;i<storage.length;i++) {
    const key=storage.key(i);
    if (!key?.startsWith(presetPrefix)) continue;
    try {
      const entry=JSON.parse(storage.getItem(key));
      if (entry?.part!==part || key!==presetPrefix+entry.id || !cleanName(entry.name)) continue;
      const bank=part==='chords'?chordBank(entry.bank):Array.isArray(entry.bank)?drumBank(entry.bank):null;
      if (bank) entries.push({id:entry.id, name:entry.name, part, bank,...(part==='drums'?{kit:drumTone(entry.kit)}:{})});
    } catch {}
  }
  return entries.sort((a,b)=>a.name.localeCompare(b.name));
}

// HTTP LAN sessions can have getRandomValues but no secure-context randomUUID.
function newId() {
  if (globalThis.crypto?.randomUUID) return crypto.randomUUID();
  const bytes=crypto.getRandomValues(new Uint8Array(16));
  bytes[6]=(bytes[6]&15)|64;bytes[8]=(bytes[8]&63)|128;
  const h=Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
  return [h.slice(0,8),h.slice(8,12),h.slice(12,16),h.slice(16,20),h.slice(20)].join('-');
}

export function writePreset(storage,part,name,bank,id=newId(),kit='studio') {
  name=cleanName(name);
  const clean = part==='chords'?chordBank(bank):part==='drums' && Array.isArray(bank)?drumBank(bank):null;
  if (!name || !clean) throw new Error('Invalid pad bank');
  storage.setItem(presetPrefix+id, JSON.stringify({id,name,part,bank:clean,...(part==='drums'?{kit:drumTone(kit)}:{})}));
  return id;
}
