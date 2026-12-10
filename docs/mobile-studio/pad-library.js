// SPDX-License-Identifier: AGPL-3.0-or-later
import {songPage} from '../camera/song-sets.mjs';
import {getScale} from '../shared/world-scales.js';
import {validPad, voicings} from './pad-bank.js';
import {DRUM_NOTES, drumTone} from './music.js';
import {DRUMS, DRUM_KIT_PRESETS} from './drum-kits.js';
import {isPadSound} from './pad-sounds.js';

export const PAD_COUNT = 16;
export {SONG_REPERTOIRE, songTempoLabel} from '../camera/song-repertoire.mjs';
const presetPrefix = 'tihulu-pocket-pad-library-v1:';
const cleanName = text => typeof text === 'string' ? text.trim().slice(0,80) : '';

const kit = ['kick','snare','closedhat','openhat','clap','tomlow','crash','ride','tommid','tomhigh','rim','cowbell','kick','snare','closedhat','ride'];
export const DEFAULT_DRUMS = kit.map((voice,i) => ({
  voice, note: i < 12 ? DRUM_NOTES[voice] : [35,40,44,53][i-12], name: ''
}));

const kitPads = pairs => pairs.map(([voice,note])=>({voice,note,name:''}));
const percussion = new Map(DRUMS.map(voice=>[voice.id,voice]));
function kitPreset({id,name,kit,voices,extras}) {
  const layout=[...voices,...extras].map(key=>percussion.get(key));
  return {
    id, kit, title:name.en, titleTR:name.tr, titleDE:name.de,
    description:{
      en:'Top row · '+layout.slice(0,4).map(d=>d.name).join(' / '),
      tr:'Üst sıra · '+layout.slice(0,4).map(d=>d.tr).join(' / '),
      de:'Obere Reihe · '+layout.slice(0,4).map(d=>d.de).join(' / '),
    },
    bank:kitPads(layout.map(d=>[d.id,DRUM_NOTES[d.id]]))
  };
}

export const DRUM_KITS = [
  {
    id:'gm-studio', kit:'studio', title:'Studio kit · General MIDI', titleTR:'Stüdyo seti · General MIDI',
    description:{en:'Kick, snare, hats and cymbals on the first two rows. The last row uses MIDI 35, 40, 44 and 53 with the built-in kick, snare, closed hat and ride voices.',
      tr:'İlk iki sırada kick, trampet, hi-hat ve ziller bulunur. Son sıra MIDI 35, 40, 44 ve 53 ile dahili kick, trampet, kapalı hi-hat ve ride seslerini eşler.'},
    bank:DEFAULT_DRUMS
  },
  {
    id:'toms-cymbals', kit:'studio', title:'Toms & cymbals · General MIDI', titleTR:'Tomlar ve ziller · General MIDI',
    description:{en:'Six GM tom notes (41, 43, 45, 47, 48, 50) use the low, mid and high built-in toms. Pads 7–8 play rim and cowbell. The lower half plays hats, splash, crashes and rides.',
      tr:'Altı GM tom notası (41, 43, 45, 47, 48, 50) dahili pes, orta ve tiz tomları kullanır. 7–8. padlerde kasnak ve inek çanı var. Alt iki sıra hi-hat, splash, crash ve ride zillerini çalar.'},
    bank:kitPads([['tomlow',41],['tomlow',43],['tommid',45],['tommid',47],['tomhigh',48],['tomhigh',50],['rim',37],['cowbell',56],
      ['closedhat',42],['pedalhat',44],['openhat',46],['splash',55],['crash',49],['crash',57],['ride',51],['ride',59]])
  },
  {
    id:'house', kit:'house', title:'House · four on the floor', titleTR:'House · dört vuruş',
    description:{en:'The top row pairs kick, clap, closed and open hi-hat. The second row adds an alternate kick, electric snare, pedal hat and ride. Toms, rim, cowbell and crash fill the lower rows.',
      tr:'Üst sırada bas davul, alkış, kapalı ve açık hi-hat var. İkinci sırada alternatif bas davul, elektronik trampet, pedal hi-hat ve ride çalınır. Alt sıralarda tomlar, kasnak, inek çanı ve crash bulunur.'},
    bank:kitPads([['kick',36],['clap',39],['closedhat',42],['openhat',46],
      ['punchkick',35],['gatesnare',40],['pedalhat',44],['ride',51],
      ['rim',37],['tomlow',41],['tommid',47],['tomhigh',50],
      ['cowbell',56],['crash',49],['ridebell',53],['splash',55]])
  },
  {
    id:'jazz-ride', kit:'jazz', title:'Jazz · ride and cross-stick', titleTR:'Caz · ride ve kasnak',
    description:{en:'The first row puts ride, ride bell, pedal hi-hat and side stick under four fingers. The second row holds the acoustic kit. Alternate toms, rides and crash cymbals sit below.',
      tr:'İlk sırada dört parmağın altında ride, ride göbeği, pedal hi-hat ve kasnak bulunur. Akustik davullar ikinci sırada, alternatif tomlar ve ziller alt sıralardadır.'},
    bank:kitPads([['ride',51],['ridebell',53],['pedalhat',44],['rim',37],
      ['kick',35],['snare',38],['closedhat',42],['openhat',46],
      ['tomlow',43],['tommid',47],['tomhigh',48],['tomhigh',50],
      ['ride',59],['splash',55],['crash',49],['crash',57]])
  },
  {
    id:'funk-percussion', kit:'funk', title:'Funk · kit and hand percussion', titleTR:'Funk · davul ve el perküsyonu',
    description:{en:'Play kick, snare, side stick and cowbell across the first row. The third row plays high and low bongos and congas (MIDI 60, 61, 63, 64).',
      tr:'İlk sırada bas davul, trampet, kasnak ve inek çanı çalınır. Üçüncü sırada ince ve kalın bongo ve konga sesleri var (MIDI 60, 61, 63, 64).'},
    bank:kitPads([['kick',36],['snare',38],['rim',37],['cowbell',56],
      ['closedhat',42],['pedalhat',44],['openhat',46],['clap',39],
      ['bongohigh',60],['bongolow',61],['congaopen',63],['congalow',64],
      ['kick',35],['snare',40],['crash',49],['ride',51]])
  },
  // Pocket already has Studio and House layouts with stable MIDI assignments.
  ...DRUM_KIT_PRESETS.filter(row=>!['classic','house'].includes(row.id)).map(kitPreset)
].map(row=>({...row,aliases:[row.titleDE,...row.bank.flatMap(({voice})=>{
  const d=percussion.get(voice);return [d.name,d.tr,d.de];
})]}));

export function validDrum(input) {
  if (!input || !Object.hasOwn(DRUM_NOTES,input.voice) || !Number.isInteger(input.note) || input.note < 0 || input.note > 127) return null;
  return {voice:input.voice, note:input.note, name:cleanName(input.name).slice(0,32)};
}

export function drumBank(input) {
  return DEFAULT_DRUMS.map((fallback,i) => validDrum(input?.[i]) ?? {...fallback});
}

export function chordBank(input) {
  if (!input || !getScale(input.scale) || !Number.isInteger(input.tonic) || input.tonic < 0 || input.tonic > 127) return null;
  const pads = {};
  for (let i=0;i<PAD_COUNT;i++) {
    const pad = validPad(input.pads?.[i]);
    if (pad) pads[i] = pad;
  }
  let songInfo={};
  if(typeof input.songId==='string' && /^[a-zA-Z0-9_.-]{1,150}$/.test(input.songId)){
    const songPage=Number.isInteger(input.songPage) && input.songPage>=0 && input.songPage<128 ? input.songPage : 0;
    const overrides={};
    for(const [index,item] of Object.entries(input.overrides??{})){
      const pad=validPad(item?.pad);
      if(pad && /^\d{1,4}$/.test(index) && Number(index)<2048 && typeof item.base==='string' && item.base.length<320)
        overrides[index]={pad,base:item.base};
    }
    songInfo={songId:input.songId,songPage,overrides};
  }
  return {...songInfo,scale:getScale(input.scale).id, tonic:input.tonic, voicing:voicings.includes(input.voicing)?input.voicing:'stack', pads,
    ...(isPadSound(input.sound)?{sound:input.sound}:{})};
}

export const pocketScope=group=>'pocket-'+group;
export const asSongPad=chord=>validPad({name:chord.label, notes:chord.notes.map(v=>v.midi+v.cents/100)});
export function songBank(song,group=0) {
  const chords=songPage(song,PAD_COUNT,0,pocketScope(group));
  return chordBank({scale:song.scaleId,tonic:song.tonicMidi,voicing:'stack',songId:song.id,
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
