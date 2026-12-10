// SPDX-License-Identifier: AGPL-3.0-or-later
// A preset is a palette, not a list of pad assignments. Keep pitch and spelling
// together and only reference the palette by index in the editable arrangement.
import {chordVoicing, normalizeChordSymbol, tuneVoicing} from './song-import-core.02d1c48ce81ecb6adf2c571a8660590e30141695.mjs';
import {studioScales} from './scale-catalog.02d1c48ce81ecb6adf2c571a8660590e30141695.mjs';

import {popEvents} from './pop-events.02d1c48ce81ecb6adf2c571a8660590e30141695.mjs';
import {standardEvents} from './standard-events.02d1c48ce81ecb6adf2c571a8660590e30141695.mjs';
import {makamEvents} from './makam-events.02d1c48ce81ecb6adf2c571a8660590e30141695.mjs';
import {jazzStudyEvents} from './jazz-study-events.02d1c48ce81ecb6adf2c571a8660590e30141695.mjs';
import {easternEvents} from './eastern-events.02d1c48ce81ecb6adf2c571a8660590e30141695.mjs';
import {hymnEvents} from './hymn-events.02d1c48ce81ecb6adf2c571a8660590e30141695.mjs';
import {worldEvents} from './world-events.02d1c48ce81ecb6adf2c571a8660590e30141695.mjs';

const reviewed = {
  ...popEvents,...standardEvents,...makamEvents,...jazzStudyEvents,...easternEvents,...hymnEvents,...worldEvents,
  'daft-punk-veridis-quo':{
    status:'cycle',source:'https://www.basstabz.com/veridis-quo/',
    evidence:'Chordlines identifies the passing E. The bass tab puts F and E together at the turn. Two beats each is the studio timing.',
    events:Array(12).fill('#1:4 #2:4 #3:4 #4:2 #5:2').join(' ')
  }
};

// Previous factory data stays available to recognize saved, unedited queues.
// Original short accompaniment arrangements in the key of each Tihulu preset.
// Digits refer to the existing, explicitly tuned voicings. A space separates
// phrases for readability. No melody, tablature, lyrics or copied song charts.
const studies = {
  'daft-punk-veridis-quo': '1234 1234 1234 1234 1234 1234 1234 1234 1234 1234 1234 1234',
  'daft-punk-giorgio-by-moroder':'1212 3422 1212 3422 1212 3422',
  'daft-punk-within':'1234 1254 1234 1234',
  'daft-punk-get-lucky':'1234 1234 1234 1234',
  'radiohead-creep':'1234 1234 1234 1234',
  'cranberries-zombie':'1234 1234 1235 1234',
  'kavinsky-nightcall':'1234 1234 1234 1234 3445 3445',
  'kavinsky-pacific-coast-highway':'1213 1213 1213 1213',
  'a-ha-take-on-me':'1354 1354 1234 1234 1354 1354',
  'depeche-mode-enjoy-the-silence':'1234 1234 1254 1234',
  'baris-manco-gulpembe':'1234 5211 1234 5211 4321 2521',
  'baris-manco-donence':'1212 1212 3432 3432 1212 3211',
  'mfo-ele-gune-karsi':'1214 1211 2354 2421',
  'sezen-aksu-gulumse':'1234 3211 1235 4321',
  'mor-ve-otesi-bir-derdim-var':'1234 1234 3421 3421',
  'oasis-wonderwall':'1234 1234 1234 1234 5324 5324 5121 5121',
  'metallica-nothing-else-matters':'1111 1111 1231 1231 1231 4251 3241 3251',
  'beatles-let-it-be':'1234 1241 1234 1241 3214 1241 3214 1241',
  'rem-everybody-hurts':'1212 1212 3434 1212 3434 5434 1212',
  'coldplay-yellow':'1533 2255 5533 2255 2443 2443 2555',
  'st-james-infirmary':'1211 3412 1213 1421',
  'when-the-saints':'1111 1115 1123 1451',
  'jazz-blue-monk':'1111 2211 3213',
  'jazz-take-five':'1212 1212 3434 3415 1212',
  'jazz-summertime':'1111 1211 2211 4545 1112 1211 2312 4511',
  'jazz-satin-doll':'2323 4545 2323 1111',
  'ayriliq':'12345 23421 13241 3421',
  'ayriliq-bayati-shiraz-12tet':'12345 23421 13241 3421',
  'ayriliq-buselik-score53':'12345 23421 13241 3421'
};
// An extended harmonic vocabulary for the practice changes. Retain the
// original concert voicing whenever available, even for enharmonic spellings.
const harmonicStudies = {
  'jazz-autumn-leaves':'Cm7 F7 Bbmaj7 Ebmaj7 Am7b5 D7 Gm7 Gm7 Cm7 F7 Bbmaj7 Ebmaj7 Am7b5 D7 Gm7 Gm7 Am7b5 D7 Gm7 Gm7 Cm7 F7 Bbmaj7 Ebmaj7 Am7b5 D7 Gm7 C7 Ebmaj7 D7 Gm7 Gm7',
  'jazz-blue-bossa':'Cm7 Cm7 Fm7 Fm7 Dm7b5 G7 Cm7 Cm7 Ebm7 Ab7 Dbmaj7 Dbmaj7 Dm7b5 G7 Cm7 G7',
  'jazz-fly-me-to-the-moon':'Am7 Dm7 G7 Cmaj7 Fmaj7 Bm7b5 E7 Am7 Dm7 G7 Cmaj7 Am7 Dm7 G7 Cmaj7 E7 Am7 Dm7 G7 Cmaj7 Fmaj7 Bm7b5 E7 Am7 Dm7 G7 Cmaj7 Am7 Dm7 G7 Cmaj7 Cmaj7',
  'jazz-all-of-me':'Cmaj7 Cmaj7 E7 E7 A7 A7 Dm7 Dm7 E7 E7 Am7 Am7 D7 D7 Dm7 G7 Cmaj7 Cmaj7 E7 E7 A7 A7 Dm7 Dm7 Fmaj7 Fm7 Cmaj7 A7 Dm7 G7 Cmaj7 G7',
  'jazz-all-the-things-you-are':'Fm7 Bbm7 Eb7 Abmaj7 Dbmaj7 G7 Cmaj7 Cmaj7 Cm7 Fm7 Bb7 Ebmaj7 Abmaj7 D7 Gmaj7 Gmaj7 Am7 D7 Gmaj7 Gmaj7 F#m7 B7 Emaj7 C7 Fm7 Bbm7 Eb7 Abmaj7 Dbmaj7 Dbm7 Cm7 Bdim7 Bbm7 Eb7 Abmaj7 C7',
  'jazz-misty':'Ebmaj7 Bbm7 Eb7 Abmaj7 Abm7 Db7 Ebmaj7 Cm7 Fm7 Bb7 Gm7 C7 Fm7 Bb7 Ebmaj7 Bb7',
  'jazz-georgia-on-my-mind':'Fmaj7 A7 Dm7 Gm7 Fmaj7 D7 Gm7 C7 Fmaj7 A7 Dm7 Gm7 Fmaj7 C7 Fmaj7 A7',
  'jazz-on-green-dolphin-street':'Cmaj7 Cmaj7 Cm7 Cm7 D7 Dbmaj7 Cmaj7 Cmaj7 Dm7 G7 Cmaj7 Cmaj7 Fm7 Bb7 Ebmaj7 G7'
};
export const stepLimit = 2048;
function previousPlan(song) {
  const palette = [...song.chords];
  const match = String(song.meter || '').match(/(\d+)\/(\d+)/);
  const bar = match ? 4 * Number(match[1]) / Number(match[2]) : 4;
  const beats = bar >= .25 && bar <= 32 ? bar : 4;
  const steps = [];
  const add = (index, length=beats) => {
    if (palette[index] && steps.length < stepLimit)
      steps.push([index, Number.isFinite(length) && length > 0 && length <= 32 ? length : beats]);
  };
  const data = song.importData;
  const symbols = Array.isArray(data?.sequence) ? data.sequence.slice(0,stepLimit) : harmonicStudies[song.id]?.split(' ');
  if (symbols) {
    const indices = new Map();
    palette.forEach((chord,i)=>indices.set(normalizeChordSymbol(chord.label),i));
    const shift = data ? (Number(data.capo)||0) + (Number(data.transpose)||0) : 0;
    for (const raw of symbols) {
      const symbol = normalizeChordSymbol(raw);
      if (!symbol) continue;
      if (!indices.has(symbol)) {
        let chord = chordVoicing(symbol,shift);
        if (!chord) continue;
        if (data?.tuned) chord = tuneVoicing(chord,studioScales[song.scaleId],song.tonicMidi);
        if (chord.notes.some(n=>n.midi+n.cents/100<0 || n.midi+n.cents/100>127)) continue;
        indices.set(symbol,palette.length);
        palette.push(chord);
      }
      add(indices.get(symbol));
    }
  } else if (Object.hasOwn(studies,song.id)) {
    for (const digit of studies[song.id].replaceAll(' ','')) add(Number(digit)-1);
  } else if (song.practicePhrase?.length) {
    for (const [finger,length] of song.practicePhrase) add(finger-1,length);
  }
  if (!steps.length) {
    palette.forEach((_,i)=>add(i));
    // Original call/response and cadence for a five-finger study. Never replace
    // a makam pitch with a diatonic approximation or invent a missing chord.
    if (palette.length===5) for (const i of [0,1,0,2,0,3,2,1,4,0]) add(i);
  }
  return {palette,steps,beats,kind:data?.sequence?.length?'import':song.id==='daft-punk-veridis-quo'?'cycle':'study'};
}


const pitchNames=['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'];
// A written single pitch is never passed to the chord parser. Reuse the
// exact tuned voicing for every #n cue, including microtonal instruments.
function pitchedCue(symbol) {
  const notes=symbol.slice(1).split(',').map(spec=>{
    const [,m,c]=/^(\d{1,3})([+-]\d+(?:\.\d+)?)?$/.exec(spec)??[];
    return {midi:Number(m),cents:Number(c??0)};
  });
  const label=notes.map(({midi})=>pitchNames[midi%12]+(Math.floor(midi/12)-1)).join('–');
  return {label,notes};
}
function writtenChord(symbol) {
  const chord=chordVoicing(symbol);
  if(!chord)return null;
  // Keep new roots near the factory bass register. A slash bass is already
  // voiced below its chord, and a literal single note always keeps its octave.
  if(chord.notes[0].midi>=(symbol.includes('/') ? 53 : 55))chord.notes[0].midi-=12;
  return chord;
}
export function arrangement(song) {
  const prior=previousPlan(song);
  if(song.importData?.sequence?.length)return prior;
  const entry=Object.hasOwn(reviewed,song.id)?reviewed[song.id]:undefined;
  const plan={...prior,kind:entry?.status??(song.practicePhrase?'phrase':'study'),
    reference:entry?.source, evidence:entry?.evidence, timed:!!(entry?.events||song.practicePhrase?.length)};
  if(!entry?.events){
    // Do not invent a universal response after the five available tones.
    if(!song.practicePhrase && !Object.hasOwn(studies,song.id) && !Object.hasOwn(harmonicStudies,song.id))
      plan.steps=plan.steps.slice(0,song.chords.length);
    return plan;
  }
  // Keep old palette slots stable, including generated jazz extensions, so a
  // saved custom step continues to point to the instrument the player chose.
  const {palette,beats}=plan;
  const slots=new Map();
  palette.forEach(({label},i)=>{
    const symbol=normalizeChordSymbol(label);
    if(symbol && !slots.has(symbol))slots.set(symbol,i);
  });
  plan.steps=entry.events.trim().split(/\s+/).map(token=>{
    const [raw,duration]=token.split(':');
    const length=Number(duration??beats);
    let index;
    if(/^#[1-5]$/.test(raw))index=Number(raw.slice(1))-1;
    else {
      const symbol=raw.startsWith('@')?raw:normalizeChordSymbol(raw);
      index=slots.get(symbol);
      if(index===undefined && symbol){
        const item=symbol.startsWith('@')?pitchedCue(symbol):writtenChord(symbol);
        if(item){
          index=palette.length;palette.push(item);slots.set(symbol,index);
        }
      }
    }
    if(!palette[index] || !(length>=.0625 && length<=32))throw Error('Invalid preset event '+song.id+' '+token);
    return [index,length];
  });
  return plan;
}

export function readOrder(song, size, scope) {
  const plan=arrangement(song), key=scope ? 'tihulu.songOrder.v1:'+scope+':'+size+':'+song.id : '';
  let saved;
  try { if(key) saved=JSON.parse(globalThis.localStorage?.getItem(key)); } catch {}
  const valid = Array.isArray(saved?.steps) && saved.steps.length>0 && saved.steps.length<=stepLimit &&
    saved.steps.every(pair=>Array.isArray(pair) && pair.length===2 && Number.isInteger(pair[0]) && plan.palette[pair[0]] &&
      Number.isFinite(pair[1]) && pair[1]>=.0625 && pair[1]<=32);
  // The first release stored the entire factory phrase even when the only
  // user action was turning on Loop. Upgrade those rows and keep real edits.
  const upgrade=valid && !saved.revision && !song.importData &&
    JSON.stringify(saved.steps)===JSON.stringify(previousPlan(song).steps);
  const rows = valid && !upgrade ? saved.steps : plan.steps;
  const pages=Math.ceil(rows.length/size);
  const wasFull=upgrade && Array.isArray(saved.order) && saved.order.length===Math.ceil(saved.steps.length/size)
    && saved.order.every((v,i)=>v===i);
  const order = valid && !wasFull && Array.isArray(saved.order) && saved.order.length && saved.order.length<=stepLimit &&
    saved.order.every(i=>Number.isInteger(i) && i>=0 && i<pages) ? saved.order : Array.from({length:pages},(_,i)=>i);
  return {...plan,key,rows,order,loop:saved?.loop===true,follow:saved?.follow===true};
}

export function pageChords(plan,size,page=0) {
  if (!Number.isInteger(page) || page<0 || page*size>=plan.rows.length) page=0;
  return Array.from({length:size},(_,index)=>plan.palette[plan.rows[(page*size+index)%plan.rows.length][0]]);
}
export function songPage(song,size=5,page=0,scope='') {
  return pageChords(readOrder(song,size,scope),size,page);
}
