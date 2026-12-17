// SPDX-License-Identifier: AGPL-3.0-or-later
import {songPage,readOrder} from '../camera/song-sets.mjs';
import {normalizeSongKey} from '../camera/song-key.mjs';
import {getScale} from '../shared/world-scales.js';
import {cleanTuning} from './scale-tuning.js';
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
const oldDefaults = kit.map((voice,i) => ({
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
  cinematic:['kick','snare','clap','gatesnare', 'bendirdum','bendirtek','tablabayan','tabladayan','timbale'],
  kasik:['timbale','agogo','gong','bongolow', 'ridebell','cajonslap','splash','cowbell','crash'],
  glitch:['tomlow','tommid','cowbell','china', 'snare','ride','triangle','timbale','tambourine']
};

function kitPreset({id,name,kit,voices,extras}) {
  const layout=[...voices,...extras].map(key=>percussion.get(key));
  return {
    id, kit, title:name.en, titleTR:name.tr, titleDE:name.de,
    bank:kitPads(layout.map(d=>[d.id,DRUM_NOTES[d.id]]))
  };
}

const oldKits = [
  {
    id:'gm-studio', kit:'studio', title:'Studio kit · General MIDI', titleTR:'Stüdyo seti · General MIDI',
    bank:oldDefaults
  },
  {
    id:'toms-cymbals', kit:'studio', title:'Toms & cymbals · General MIDI', titleTR:'Tomlar ve ziller · General MIDI',
    bank:kitPads([['tomlow',41],['tomlow',43],['tommid',45],['tommid',47],['tomhigh',48],['tomhigh',50],['rim',37],['cowbell',56],
      ['closedhat',42],['pedalhat',44],['openhat',46],['splash',55],['crash',49],['crash',57],['ride',51],['ride',59]])
  },
  {
    id:'house', kit:'house', title:'House · four on the floor', titleTR:'House · dört vuruş',
    bank:kitPads([['kick',36],['clap',39],['closedhat',42],['openhat',46],
      ['punchkick',35],['gatesnare',40],['pedalhat',44],['ride',51],
      ['rim',37],['tomlow',41],['tommid',47],['tomhigh',50],
      ['cowbell',56],['crash',49],['ridebell',53],['splash',55]])
  },
  {
    id:'jazz-ride', kit:'jazz', title:'Jazz · ride and cross-stick', titleTR:'Caz · ride ve kasnak',
    bank:kitPads([['ride',51],['ridebell',53],['pedalhat',44],['rim',37],
      ['kick',35],['snare',38],['closedhat',42],['openhat',46],
      ['tomlow',43],['tommid',47],['tomhigh',48],['tomhigh',50],
      ['ride',59],['splash',55],['crash',49],['crash',57]])
  },
  {
    id:'funk-percussion', kit:'funk', title:'Funk · kit and hand percussion', titleTR:'Funk · davul ve el perküsyonu',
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
  return {...row,bank};
});

// The controller-friendly order is local to Pocket. Keep the shared instrument
// lists (including their General MIDI substitutions) intact for other studios.
// Within each string read left to right from the lowest row up. The first
// nine slots also make up the compact 3×3. A 5×5 adds a column and a row.
const fingerRows = {
  'gm-studio':       'kick snare closedhat openhat   clap rim crash ride   tomlow tommid tomhigh cowbell   kick snare closedhat ride',
  'toms-cymbals':    'tomlow tommid tomhigh rim   tomlow tommid tomhigh cowbell   crash ride closedhat openhat   crash ride pedalhat splash',
  house:             'kick clap closedhat openhat   punchkick gatesnare crash ride   tomlow tommid tomhigh cowbell   rim pedalhat splash ridebell',
  'jazz-ride':       'kick snare closedhat openhat   rim pedalhat ride ridebell   tomlow tommid tomhigh tomhigh   crash crash splash ride',
  'funk-percussion': 'kick snare closedhat openhat   clap rim crash ride   congalow congaopen bongolow bongohigh   kick snare pedalhat cowbell',
  rock:              'kick snare closedhat openhat   clap rim crash ride   tomlow tommid tomhigh cowbell   tambourine shaker china splash',
  hiphop:            'kick snare closedhat openhat   clap rim crash ride   tomlow tommid tomhigh cowbell   subkick snap tambourine shaker',
  funk:              'kick snare closedhat openhat   clap rim crash ride   tomlow tommid tomhigh cowbell   tambourine shaker pedalhat ridebell',
  reggae:            'kick rim closedhat openhat   snare shaker crash splash   tomlow tommid tomhigh cowbell   bongolow bongohigh tambourine woodblock',
  bossa:             'kick rim shaker ride   snare claves closedhat cowbell   congalow congaopen bongolow bongohigh   surdo pandeiro tambourine agogo',
  jazzfunk:          'kick snare closedhat openhat   clap rim crash ride   tomlow tommid tomhigh cowbell   brushtap brushsweep shaker tambourine',
  hand:              'congalow congaopen bongolow bongohigh   cajonbass cajonslap shaker tambourine   clap rim claves cowbell   tomlow tomhigh closedhat agogo',
  turkish:           'darbukadum darbukatek darbukaka tambourine   bendirdum fingerzils clap shaker   bongolow bongohigh claves cowbell   tomlow rim closedhat crash',
  brushes:           'kick brushtap brushsweep ride   snare rim pedalhat ridebell   tomlow tommid tomhigh shaker   closedhat openhat crash splash',
  deep808:           'subkick snare closedhat openhat   clap rim crash ride   tomlow tommid synthtom cowbell   kick snap shaker triangle',
  club909:           'punchkick clap closedhat openhat   snare rim crash ride   tomlow tommid tomhigh synthtom   subkick shaker pedalhat ridebell',
  synthwave:         'kick gatesnare closedhat openhat   clap rim crash ride   tomlow tommid tomhigh synthtom   subkick snap cowbell splash',
  metal:             'punchkick snare closedhat openhat   kick rim crash ride   tomlow tommid tomhigh gatesnare   china splash pedalhat ridebell',
  breakbeat:         'kick snare closedhat openhat   clap rim splash ride   punchkick gatesnare synthtom cowbell   subkick snap shaker brushtap',
  davul:             'davuldum davultak fingerzils tambourine   darbukadum darbukatek darbukaka clap   bendirdum bendirtek kudumlow kudumhigh   woodblock rim shaker crash',
  frame:             'bendirdum bendirtek kudumlow kudumhigh   darbukadum darbukatek darbukaka tambourine   davuldum davultak fingerzils triangle   clap rim shaker woodblock',
  tabla:             'tablabayan tabladayan fingerzils clap   bendirdum bendirtek shaker tambourine   congalow congaopen bongolow bongohigh   snap woodblock triangle gong',
  cajon:             'cajonbass cajonslap shaker clap   snap rim woodblock tambourine   congalow congaopen bongolow bongohigh   brushtap brushsweep claves pandeiro',
  samba:             'surdo pandeiro timbale agogo   snare clap shaker tambourine   congalow congaopen bongolow bongohigh   claves cowbell woodblock triangle',
  cinematic:         'taiko davuldum davultak gong   tomlow tommid tomhigh crash   kudumlow kudumhigh fingerzils triangle   woodblock ridebell splash china',
  kasik:             'dairedum dairetek spoons masa   darbukadum darbukatek darbukaka fingerzils   davuldum davultak kudumlow kudumhigh   bendirdum shaker clap claves',
  glitch:            'punchkick bitsnare closedhat openhat   bitclick zap fmbell clap   subkick synthtom rim shaker   ridebell splash pedalhat crash'
};

export const DRUM_KITS=oldKits.map(row=>{
  const remaining=row.bank.slice(0,PAD_COUNT);
  const bank=fingerRows[row.id].split(/ +/).map(voice=>{
    const index=remaining.findIndex(d=>d.voice===voice);
    if(index<0)throw new Error('Invalid drum layout '+row.id+' '+voice);
    return remaining.splice(index,1)[0];
  });
  // Give General MIDI's alternate hits their own sound and label. Keep each
  // external note number, including the original GM 35, 40, 44 and 53.
  if(row.id==='gm-studio'||row.id==='funk-percussion'){
    const variants={35:'subkick',40:'gatesnare',44:'pedalhat',53:'ridebell'};
    for(const [i,pad] of bank.entries())if(variants[pad.note])bank[i]={...pad,voice:variants[pad.note]};
  }
  bank.push(...row.bank.slice(PAD_COUNT));
  const voices=bank.map(p=>percussion.get(p.voice));
  const description={};
  for(const [lang,key] of [['en','name'],['tr','tr'],['de','de']]){
    const label={en:'Pads 1–4',tr:'İlk dört pad',de:'Pads 1–4'}[lang];
    description[lang]=label+' · '+voices.slice(0,4).map(d=>d[key]).join(' / ');
  }
  return {...row,bank,description,aliases:[row.titleDE,...voices.flatMap(d=>[d.name,d.tr,d.de])]};
});
export const DEFAULT_DRUMS=DRUM_KITS[0].bank.slice(0,PAD_COUNT);
const layoutById=new Map(DRUM_KITS.map(row=>[row.id,row]));
const layoutForTone=value=>{
  const tone=drumTone(value);
  const preferred={electronic:'breakbeat',lofi:'hiphop',funk:'funk'}[tone];
  return layoutById.get(preferred) ?? DRUM_KITS.find(row=>row.kit===tone) ?? DRUM_KITS[0];
};
const layoutId=id=>layoutById.has(id)?id:null;
export function originalDrum(layout,index){
  return {...(layoutById.get(layout) ?? oldKits[0]).bank[index]};
}

// Pads 1–16 retain their lower-left positions when the extra nine are shown.
// Explicit legacy grids have their original top-left origin.
export function placeDrum(button,index,size,layout) {
  if(!layout)return index%size;
  const core=Math.min(size,4);
  const row=index<16 ? Math.floor(index/core) : index<20 ? index-16 : 4;
  const column=index<16 ? index%core : index<20 ? 4 : index-20;
  button.style.gridRow=String(size-row);
  button.style.gridColumn=String(column+1);
  return column;
}

const sameHit=(pad,other)=>pad.voice===other.voice && pad.note===other.note;
export function drumProfile(raw={}){
  // A missing layout ID predates bottom-up pads. Only migrate an exact,
  // unnamed factory bank. A single edited name, voice or MIDI note protects
  // all positions in that player's old kit, including hidden pads.
  if(!Array.isArray(raw.drums)||!raw.drums.length){
    const row=layoutForTone(raw.drumTone);
    return {drums:expandedDrums(row.bank),drumLayout:row.id};
  }
  const drums=expandedDrums(raw.drums);
  if(Object.hasOwn(raw,'drumLayout') || raw.loadedBanks?.drums?.id)
    return {drums,drumLayout:layoutId(raw.drumLayout)};
  const match=oldKits.find(row=>drums.every((d,i)=>sameHit(d,row.bank[i])&&!d.name&&!d.custom));
  if(!match)return {drums,drumLayout:null};
  const row=match.id==='gm-studio'&&!raw.loadedBanks?.drums ? layoutForTone(raw.drumTone) : layoutById.get(match.id);
  return {drums:expandedDrums(row.bank),drumLayout:row.id};
}

export function switchDrumLayout(profile,tone) {
  const before=layoutById.get(profile.drumLayout);
  const next=layoutForTone(tone);
  if(!before || profile.loadedBanks?.drums?.id || before.id===next.id)return false;
  profile.drums=profile.drums.map((pad,i)=>pad.custom || pad.name || !sameHit(pad,before.bank[i])
    ? {...pad,custom:true} : {...next.bank[i]});
  profile.drumLayout=next.id;
  if(profile.loadedBanks)profile.loadedBanks.drums=null;
  return true;
}

export function validDrum(input) {
  if (typeof input?.voice!=='string' || !Object.hasOwn(DRUM_NOTES,input.voice) || !Number.isInteger(input.note) || input.note < 0 || input.note > 127) return null;
  return {voice:input.voice, note:input.note, name:cleanName(input.name).slice(0,32),...(input.custom===true?{custom:true}:{})};
}

function legacyDrums(input) {
  return DEFAULT_DRUMS.map((fallback,i) => validDrum(input?.[i]) ?? {...fallback});
}

export function expandedDrums(input) {
  const bank=legacyDrums(input);
  // Old saves did not include a factory ID. A renamed kit can still recover
  // its own accents when the original voice and MIDI assignments match.
  const matches=row=>bank.every((d,i)=>sameHit(d,row.bank[i]));
  const factory=DRUM_KITS.find(matches) ?? oldKits.find(matches) ?? DRUM_KITS[0];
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
    // Old pad edits refer to absolute unmerged positions. Keep their layout
    // separate from an untouched factory bank until the player resets it.
    const legacyLayout=input.legacyLayout??(Object.keys(overrides).length>0);
    const key=input.songKey, keyScale=getScale(key?.scaleId);
    const songKey=keyScale && Number.isInteger(key?.tonicMidi) && key.tonicMidi>=0 && key.tonicMidi<=127
      ? {scaleId:keyScale.id,tonicMidi:key.tonicMidi} : null;
    songInfo={songId:input.songId,songPage,songSize,songAnchor,overrides,legacyLayout:legacyLayout===true,
      ...(songKey?{songKey}:{})};
  }
  const tuning=songInfo.songId ? {} : cleanTuning(getScale(input.scale),input.tuning);
  return {...songInfo,scale:getScale(input.scale).id, tonic:input.tonic, voicing:voicings.includes(input.voicing)?input.voicing:'stack', pads,
    ...(Object.keys(tuning).length ? {tuning} : {}),
    ...(isPadSound(input.sound)?{sound:input.sound}:{})};
}

export const pocketScope=group=>'pocket-'+group;
// An edit belongs to an absolute song step. Only the set numbers depend on
// the current grid, so remember the user's set queue separately per size.
export function resizeSong(bank,song,group,side) {
  side=gridSize(side);
  if(side===bank.songSize)return;
  const count=gridCount(side),scope=pocketScope(group);
  const old=readOrder(song,gridCount(bank.songSize),scope,{retainLayout:bank.legacyLayout}), next=readOrder(song,count,scope);
  const pages=Math.ceil(old.rows.length/count);
  const custom=next.order.length!==Math.ceil(next.rows.length/count) || next.order.some((n,i)=>n!==i);
  const queue=custom ? next.order.filter(n=>n<pages) : [];
  try {
    const storage=globalThis.localStorage;
    // Visiting a fresh grid must not erase edits made on a different grid
    // when this song is opened again after playing another preset.
    if(storage?.getItem(old.key)){
      storage.setItem(next.key,JSON.stringify({revision:3,legacyLayout:old.legacyLayout,steps:old.rows,loop:old.loop,follow:old.follow,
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
    songKey:normalizeSongKey(song,song.songKey),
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
      if (bank) entries.push({id:entry.id, name:entry.name, part, bank,...(part==='drums'?{kit:drumTone(entry.kit),drumLayout:layoutId(entry.drumLayout)}:{})});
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

export function writePreset(storage,part,name,bank,id=newId(),kit='studio',drumLayout=null) {
  name=cleanName(name);
  const clean = part==='chords'?chordBank(bank):part==='drums' && Array.isArray(bank)?drumBank(bank):null;
  if (!name || !clean) throw new Error('Invalid pad bank');
  storage.setItem(presetPrefix+id, JSON.stringify({id,name,part,bank:clean,...(part==='drums'?{kit:drumTone(kit),drumLayout:layoutId(drumLayout)}:{})}));
  return id;
}
