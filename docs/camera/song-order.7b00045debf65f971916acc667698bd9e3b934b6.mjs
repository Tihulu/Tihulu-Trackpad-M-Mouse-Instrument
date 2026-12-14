// SPDX-License-Identifier: AGPL-3.0-or-later
// A preset is a palette, not a list of pad assignments. Keep pitch and spelling
// together and only reference the palette by index in the editable arrangement.
import {chordVoicing, normalizeChordSymbol, tuneVoicing} from './song-import-core.7b00045debf65f971916acc667698bd9e3b934b6.mjs';
import {studioScales} from './scale-catalog.7b00045debf65f971916acc667698bd9e3b934b6.mjs';
import {songKeySource, adaptSongChord} from './song-key.7b00045debf65f971916acc667698bd9e3b934b6.mjs';

import {popEvents} from './pop-events.7b00045debf65f971916acc667698bd9e3b934b6.mjs';
import {standardEvents} from './standard-events.7b00045debf65f971916acc667698bd9e3b934b6.mjs';
import {makamEvents} from './makam-events.7b00045debf65f971916acc667698bd9e3b934b6.mjs';
import {jazzStudyEvents} from './jazz-study-events.7b00045debf65f971916acc667698bd9e3b934b6.mjs';
import {easternEvents} from './eastern-events.7b00045debf65f971916acc667698bd9e3b934b6.mjs';
import {hymnEvents} from './hymn-events.7b00045debf65f971916acc667698bd9e3b934b6.mjs';
import {worldEvents} from './world-events.7b00045debf65f971916acc667698bd9e3b934b6.mjs';

const reviewed = {
  ...popEvents,...standardEvents,...makamEvents,...jazzStudyEvents,...easternEvents,...hymnEvents,...worldEvents,
  'daft-punk-veridis-quo':{
    status:'cycle',source:'https://strumfy.com/en/song/daft-punk/veridis-quo-14527',
    evidence:'The four-voice Am/E keeps the passing E in the bass. F and Am/E share the last bar equally in this arrangement.',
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
function parseArrangement(song,legacy=false) {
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
  const events=legacy && song.id==='radiohead-creep'
    ? Array(2).fill('G G B/F# B/F# C/G C/G Cm/G Cm/G').join(' ') : entry.events;
  plan.steps=events.trim().split(/\s+/).map(token=>{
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

// Concert-pitch voicings for specific generated chords in these arrangements.
// These keep common tones near their neighbours. Do not transpose single cues,
// scale degrees, microtonal chords or a player's imported chord chart.
const registers={
  'a-ha-take-on-me':{Bm7:[47,54,57,62],'C#m':[49,56,61,64],Bm:[47,54,59,62]},
  'rem-everybody-hurts':{'F#':[42,54,58,61],'Bm/F#':[42,54,59,62],C:[48,55,60,64]},
  'coldplay-yellow':{'F#m7':[42,52,57,61],Bsus4:[47,54,59,64],E:[40,52,56,59]},
  'auld-lang-syne':{C:[48,55,64]},
  'when-the-saints':{Fm:[41,53,56,60]},
  'jazz-misty':{Abm7:[44,54,59,63],Bb7:[46,53,56,62],Gm7:[43,53,58,62]},
  'jazz-autumn-leaves':{Am7b5:[45,51,55,60]},
  'jazz-all-of-me':{Am7:[45,55,60,64]},
  'jazz-all-the-things-you-are':{Am7:[45,55,60,64],Bb7:[46,53,56,62],Bdim7:[47,56,62,65],Gmaj7:[43,54,59,62]},
  'jazz-on-green-dolphin-street':{'D7/C':[48,54,57,62],'Dbmaj7/C':[48,53,56,61],'Dm7/C':[48,53,57,62],'Am7/G':[43,52,57,60]},
  'jazz-georgia-on-my-mind':{'Dm7/C':[48,53,57,62]},
};
const concertChord=(label,pitches)=>({label,notes:pitches.map(midi=>({midi,cents:0}))});

// Revision 2 stored palette indices and absolute pad edits, even on a simple
// Loop change. Reconstruct those exact indices only when reading old data.
export function legacyArrangement(song) {
  const source=songKeySource(song);
  if(source!==song){
    const plan=legacyArrangement(source);
    return {...plan,palette:plan.palette.map(chord=>adaptSongChord(chord,source,song.songKey))};
  }
  if(song.importData)return parseArrangement(song);
  const chords=song.chords.slice();
  if(song.id==='radiohead-creep'){
    chords[1]=concertChord('B',[47,54,59,63]);
    chords[2]=concertChord('C',[48,55,60,64]);
    chords[3]=concertChord('Cm',[48,55,60,63]);
  }else if(song.id==='daft-punk-veridis-quo'){
    chords[0]=concertChord('Dm',[38,50,57,62,65]);
    chords[4]=concertChord('E',[40]);
  }else if(song.id==='daft-punk-within'){
    chords[1]=concertChord('G♭add9',[42,54,56,58,61]);
  }
  return parseArrangement({...song,chords},true);
}

export function arrangement(song) {
  // Compile original symbols, generated jazz chords and literal note cues
  // before adapting the complete palette. Saved step indices stay stable.
  const source=songKeySource(song);
  if(source!==song){
    const plan=arrangement(source);
    return {...plan,palette:plan.palette.map(chord=>adaptSongChord(chord,source,song.songKey))};
  }
  const plan=parseArrangement(song);
  if(song.importData || song.origin==='imported')return plan;
  const voices=registers[song.id];
  if(voices)plan.palette=plan.palette.map((c,i)=>
    i>=song.chords.length && Object.hasOwn(voices,c.label) && c.notes.every(n=>n.cents===0)
    ? concertChord(c.label,voices[c.label]) : c);
  // Merge before pagination. A repeated melody note is a separate attack.
  // Use actual MIDI pitches and cents, so like-named makam variants survive.
  const keys=plan.palette.map(c=>c.notes.length>1 ? JSON.stringify(c.notes.map(n=>[n.midi,n.cents])) : null);
  const rows=[];
  for(const [index,beats] of plan.steps){
    const last=rows.at(-1);
    if(last && keys[index] && keys[last[0]]===keys[index] && last[1]+beats<=32)last[1]+=beats;
    else rows.push([index,beats]);
  }
  plan.steps=rows;
  return plan;
}

const validRows=(steps,palette)=>Array.isArray(steps) && steps.length>0 && steps.length<=stepLimit &&
  steps.every(pair=>Array.isArray(pair) && pair.length===2 && Number.isInteger(pair[0]) && palette[pair[0]] &&
    Number.isFinite(pair[1]) && pair[1]>=.0625 && pair[1]<=32);
const sameRows=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
export function readOrder(song, size, scope, {retainLayout=false}={}) {
  const plan=arrangement(song), key=scope ? 'tihulu.songOrder.v1:'+scope+':'+size+':'+song.id : '';
  let saved;
  try { if(key) saved=JSON.parse(globalThis.localStorage?.getItem(key)); } catch {}
  const old=!song.importData && (saved?.legacyLayout===true ||
    ((saved?.revision??0)<3 && (retainLayout || saved?.steps))) ? legacyArrangement(song) : null;
  const valid=validRows(saved?.steps,old?.palette??plan.palette);
  const full=valid && (!saved.order?.length || (Array.isArray(saved.order) &&
    saved.order.length===Math.ceil(saved.steps.length/size) && saved.order.every((v,i)=>v===i)));
  const first=valid && !saved.revision && !song.importData && sameRows(saved.steps,previousPlan(songKeySource(song)).steps);
  const upgrade=first || (valid && old && !retainLayout && !saved.legacyLayout && full && sameRows(saved.steps,old.steps));
  const legacyLayout=!!old && !upgrade && (valid || retainLayout);
  const layout=legacyLayout?old:plan;
  const rows=valid && !upgrade && !sameRows(saved.steps,layout.steps) ? saved.steps : layout.steps;
  const pages=Math.ceil(rows.length/size);
  const order = valid && !(upgrade && full) && Array.isArray(saved.order) && saved.order.length && saved.order.length<=stepLimit &&
    saved.order.every(i=>Number.isInteger(i) && i>=0 && i<pages) ? saved.order : Array.from({length:pages},(_,i)=>i);
  return {...layout,key,rows,order,legacyLayout,loop:saved?.loop===true,follow:saved?.follow===true};
}

// Spare manual pads on the last page can wrap from a closing chord to the
// same opening chord. Skip that duplicate only in the extra pads. Play keeps
// the opening downbeat and final cadence at their original lengths.
export function padSteps(plan,size,page=0) {
  const rows=plan.rows, count=rows.length;
  if (!Number.isInteger(page) || page<0 || page*size>=count) page=0;
  const first=plan.palette[rows[0][0]];
  const skip=Number(count>1 && rows===plan.steps && !plan.legacyLayout && plan.kind!=='import' &&
    first.notes.length>1 && rows[0][0]===rows.at(-1)[0]);
  return Array.from({length:size},(_,i)=>{
    const pos=page*size+i;
    return rows[pos<count ? pos : skip+(pos-count)%(count-skip)];
  });
}
export function pageChords(plan,size,page=0) {
  return padSteps(plan,size,page).map(([i])=>plan.palette[i]);
}
export function songPage(song,size=5,page=0,scope='',options) {
  return pageChords(readOrder(song,size,scope,options),size,page);
}
