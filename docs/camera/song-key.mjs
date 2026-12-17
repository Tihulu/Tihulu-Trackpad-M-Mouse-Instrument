// SPDX-License-Identifier: AGPL-3.0-or-later
// Work from the catalogue arrangement on every change. Neither a transposed
// preview nor a saved key is allowed to rewrite the shared source pitches.
import {studioScales, scaleAliases} from './scale-catalog.32144ef6fd06c4d92f58ae4ece80de493d89ec60.mjs';

const sourceSymbol=Symbol.for('tihulu.songKey.source');
const chordSourceSymbol=Symbol.for('tihulu.songKey.chordSource');
const names=['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'];
const natural={C:0,D:2,E:4,F:5,G:7,A:9,B:11};
const mod=(n,d=12)=>((n%d)+d)%d;
const validTonic=value=>Number.isInteger(value)&&value>=0&&value<=127;
const scaleId=value=>typeof value==='string' && Object.hasOwn(studioScales,scaleAliases[value]||value)
  ? scaleAliases[value]||value : null;
const copy=value=>Array.isArray(value)?value.map(copy):value&&typeof value==='object'
  ? Object.fromEntries(Object.entries(value).map(([k,v])=>[k,copy(v)])):value;

export function songKeySource(song) {
  return song?.[sourceSymbol]||song;
}

function originalKey(song) {
  const source=songKeySource(song)||{}, metadata=source.originalSongKey;
  const tonicMidi=validTonic(metadata?.tonicMidi)?metadata.tonicMidi:
    validTonic(source.tonicMidi)?source.tonicMidi:60;
  return {tonicMidi,scaleId:scaleId(metadata?.scaleId)||scaleId(source.scaleId)||'classical.Major'};
}

export function normalizeSongKey(song,key) {
  const original=originalKey(song);
  const current=song?.songKey;
  const fallback=validTonic(current?.tonicMidi)&&scaleId(current?.scaleId)
    ? {tonicMidi:current.tonicMidi,scaleId:scaleId(current.scaleId)} : original;
  if(key===undefined)return {...fallback};
  if(!key||typeof key!=='object'||Array.isArray(key))return original;
  const tonicMidi=key.tonicMidi===undefined?fallback.tonicMidi:key.tonicMidi;
  const selectedScale=key.scaleId===undefined?fallback.scaleId:scaleId(key.scaleId);
  return validTonic(tonicMidi)&&selectedScale ? {tonicMidi,scaleId:selectedScale} : original;
}

export function songKeyId(key) {
  return String(key?.tonicMidi)+'@'+String(scaleId(key?.scaleId)||key?.scaleId||'');
}

export function isOriginalSongKey(song,key) {
  const selected=normalizeSongKey(song,key),original=originalKey(song);
  return selected.tonicMidi===original.tonicMidi&&selected.scaleId===original.scaleId;
}

const translated={tr:{Major:'Majör','Natural Minor':'Doğal minör','Harmonic Minor':'Armonik minör',
  'Melodic Minor (ascending)':'Melodik minör (çıkıcı)','Major Pentatonic':'Majör pentatonik',
  'Minor Pentatonic':'Minör pentatonik',Dorian:'Doryen',Phrygian:'Frigyen',Lydian:'Lidyen',
  Mixolydian:'Miksolidyen',Locrian:'Lokriyen'},de:{Major:'Dur','Natural Minor':'Natürliches Moll',
  'Harmonic Minor':'Harmonisches Moll','Major Pentatonic':'Dur-Pentatonik','Minor Pentatonic':'Moll-Pentatonik'}};
export function songKeyLabel(song,key,language='en') {
  const selected=normalizeSongKey(song,key),label=studioScales[selected.scaleId].label;
  return names[mod(selected.tonicMidi)]+' · '+(translated[language]?.[label]||label)+
    (isOriginalSongKey(song,selected)?' (OG)':'');
}

function closest(values,value) {
  let best=0;
  // Prefer the upper degree at a tie: a raised minor leading note remains
  // the semitone below the tonic when moving to a major scale.
  for(let i=1;i<values.length;i++)if(Math.abs(values[i]-value)<=Math.abs(values[best]-value)+1e-10)best=i;
  return best;
}

function sourceDegree(pitch,tonic,scale) {
  const relative=pitch-tonic,steps=scale.steps;
  if(!scale.octavePeriodic){
    const index=closest(steps,relative);
    return {index,octave:0,relative:steps[index],alteration:relative-steps[index]};
  }
  const octave=Math.floor(relative/12),local=relative-octave*12;
  const candidates=[...steps,12],index=closest(candidates,local);
  return index===steps.length
    ? {index:0,octave:octave+1,relative:0,alteration:local-12}
    : {index,octave,relative:steps[index],alteration:local-steps[index]};
}

// Seven-note modes have explicit ordinal degrees. For pentatonic collections,
// chromatic alternatives and larger tunings, associate steps with those same
// musical roles rather than squeezing N indices into M indices. In particular
// a pentatonic fifth and the fifth in the ten-pitch Nihavend score stay fifths.
function degreeRoles(scale) {
  if(scale.steps.length===7 && scale.octavePeriodic)return [0,1,2,3,4,5,6];
  const rounded=scale.steps.map(step=>Math.round(step));
  return rounded.map(step=>{
    if(step<=0)return 0;
    if(step<=2)return 1;
    if(step<=4)return 2;
    if(step===5)return 3;
    if(step===6)return rounded.includes(5)?4:3;
    if(step===7)return 4;
    if(step<=9)return 5;
    return 6;
  });
}

function mappedStep(degree,source,target) {
  if(source.steps.length===7&&target.steps.length===7)return target.steps[degree.index];
  if(source.steps.length>=12&&source.steps.length===target.steps.length)return target.steps[degree.index];
  // Dense chromatic tunings describe pitch grids rather than seven harmonic
  // roles. Match a nearby grid pitch instead of manufacturing a mode change.
  if(source.steps.length>=12||target.steps.length>=12)
    return target.steps[closest(target.steps,degree.relative)];
  const role=degreeRoles(source)[degree.index],roles=degreeRoles(target);
  const indices=roles.flatMap((r,i)=>r===role?[i]:[]);
  if(indices.length){
    const values=indices.map(i=>target.steps[i]);
    return values[closest(values,degree.relative)];
  }
  return target.steps[closest(target.steps,degree.relative)];
}

function fitMidi(pitch) {
  if(pitch<0)pitch+=12*Math.ceil(-pitch/12);
  if(pitch>127)pitch-=12*Math.ceil((pitch-127)/12);
  return pitch;
}

export function adaptSongPitch(pitch,song,key) {
  if(!Number.isFinite(pitch))throw new TypeError('Song pitch must be finite.');
  const source=songKeySource(song),base=originalKey(source),selected=normalizeSongKey(song,key);
  const sourceScale=studioScales[base.scaleId],targetScale=studioScales[selected.scaleId];
  if(selected.scaleId===base.scaleId)return fitMidi(pitch+selected.tonicMidi-base.tonicMidi);
  const degree=sourceDegree(pitch,base.tonicMidi,sourceScale);
  if(!targetScale.octavePeriodic){
    // Measured finite collections never repeat outside their documented span.
    const available=targetScale.steps.filter(step=>selected.tonicMidi+step>=0&&selected.tonicMidi+step<=127);
    if(!available.length)return selected.tonicMidi;
    const relative=degree.relative+12*degree.octave;
    return selected.tonicMidi+available[closest(available,relative)];
  }
  let step;
  if(sourceScale.octavePeriodic)step=mappedStep(degree,sourceScale,targetScale)+12*degree.octave;
  else {
    const octave=Math.floor(degree.relative/12),relative=mod(degree.relative);
    step=targetScale.steps[closest(targetScale.steps,relative)]+12*octave;
  }
  const result=fitMidi(selected.tonicMidi+step+degree.alteration);
  return Math.abs(result-Math.round(result))<1e-9?Math.round(result):result;
}

function pitchClass(text) {
  const match=String(text).match(/^([A-G])([♯#♭b]{0,2})$/);
  if(!match)return null;
  return mod(natural[match[1]]+[...match[2]].reduce((sum,c)=>sum+(/[♯#]/.test(c)?1:-1),0));
}

const chordPattern=/^([A-G][♯#♭b]{0,2})((?:maj|min|m|dim|aug|sus|add|ø|°|Δ|M|\+|\d|♭|b|♯|#|\(|\))*)(?:\/([A-G][♯#♭b]{0,2}))?$/;
function noteName(pitch,octave=true) {
  const midi=Math.round(pitch),cents=Math.round((pitch-midi)*1000)/10;
  return names[mod(midi)]+(octave?Math.floor(midi/12)-1:'')+(Math.abs(cents)<.05?'':` (${cents>0?'+':''}${cents}¢)`);
}
function noteList(notes) {
  const items=notes.map(note=>noteName(typeof note==='number'?note:note.midi+(note.cents||0)/100));
  const full=items.join('–');
  if(full.length<=80)return full;
  const compact=items.map(item=>item.replace(' (','').replace(')',''));
  for(let size=compact.length;size>0;size--){
    const text=compact.slice(0,size).join('–')+(size<compact.length?' … +'+(compact.length-size):'');
    if(text.length<=80)return text;
  }
  return compact[0].slice(0,79)+'…';
}

const qualities=new Map([
  ['0,7','5'],['0,4,7',''],['0,3,7','m'],['0,3,6','dim'],['0,4,8','aug'],
  ['0,2,7','sus2'],['0,5,7','sus4'],['0,4,7,10','7'],['0,4,7,11','maj7'],
  ['0,3,7,10','m7'],['0,3,7,11','m(maj7)'],['0,3,6,10','m7♭5'],['0,3,6,9','dim7'],
  ['0,4,7,9','6'],['0,3,7,9','m6'],['0,2,4,7','add9'],['0,2,3,7','m(add9)'],
  ['0,4,5,7','add11'],['0,2,7,10','7sus2'],['0,5,7,10','7sus4'],
  ['0,2,4,7,10','9'],['0,2,4,7,11','maj9'],['0,2,3,7,10','m9'],
  ['0,4,7,9,10','13'],['0,2,5,7,10','9sus4']
]);

function chordLabel(chord,notes,song,selected) {
  const label=String(chord.label??chord.name??''),base=originalKey(song),delta=selected.tonicMidi-base.tonicMidi;
  if(selected.scaleId===base.scaleId){
    if(delta===0)return label;
    const match=label.match(chordPattern);
    // A one-note pad may use scientific octave notation rather than a chord.
    if(notes.length===1&&/^([A-G][♯#♭b]?)-?\d+$/.test(label))return noteList(notes);
    if(match)return names[mod(pitchClass(match[1])+delta)]+match[2]+
      (match[3]?'/'+names[mod(pitchClass(match[3])+delta)]:'');
    return noteList(notes);
  }
  const pitches=notes.map(n=>typeof n==='number'?n:n.midi+(n.cents||0)/100);
  if(pitches.length===1)return noteList(notes);
  // A conventional quality is only displayed when the actual sounding pitch
  // classes have that quality. Microtonal or uncommon chords show their notes.
  if(pitches.some(p=>Math.abs(p-Math.round(p))>1e-6))return noteList(notes);
  const pcs=[...new Set(pitches.map(p=>mod(Math.round(p))))],bass=mod(Math.round(Math.min(...pitches)));
  const match=label.match(chordPattern),roots=[];
  if(match){
    const written=base.tonicMidi+mod(pitchClass(match[1])-base.tonicMidi);
    const root=adaptSongPitch(written,song,selected);
    if(Math.abs(root-Math.round(root))<1e-6)roots.push(mod(Math.round(root)));
  }
  roots.push(bass,...pcs);
  for(const root of new Set(roots)){
    const intervals=pcs.map(pc=>mod(pc-root)).sort((a,b)=>a-b).join(',');
    if(qualities.has(intervals))return names[root]+qualities.get(intervals)+(bass===root?'':'/'+names[bass]);
  }
  return noteList(notes);
}

export function adaptSongChord(chord,song,key) {
  const original=chord?.[chordSourceSymbol]||chord,source=songKeySource(song),base=originalKey(source);
  const selected=normalizeSongKey(song,key),sameScale=selected.scaleId===base.scaleId;
  const mapped=(original.notes||[]).map(note=>{
    if(typeof note==='number')return adaptSongPitch(note,source,selected);
    const cents=Number.isFinite(note.cents)?note.cents:0;
    if(sameScale){
      const pitch=fitMidi(note.midi+cents/100+selected.tonicMidi-base.tonicMidi);
      // Retain the source's representation and exact cents, including offsets
      // greater than 50 cents, rather than rounding it to a new MIDI anchor.
      return {...note,midi:Math.round(pitch-cents/100),...(Object.hasOwn(note,'cents')?{cents}:{})};
    }
    const pitch=adaptSongPitch(note.midi+cents/100,source,selected),midi=Math.round(pitch);
    return {...note,midi,cents:Math.abs(pitch-midi)<1e-10?0:(pitch-midi)*100};
  });
  const sounding=note=>typeof note==='number'?note:note.midi+(note.cents||0)/100;
  // A smaller or finite target collection can map two source voices to the
  // same pitch. Keep one sounding voice; duplicate note-ons cannot become a
  // valid finger assignment and can also make later note-offs ambiguous.
  const notes=sameScale?mapped:mapped.filter((note,index)=>
    mapped.findIndex(other=>Math.abs(sounding(other)-sounding(note))<1e-8)===index);
  const label=chordLabel(original,notes,source,selected),result={...original,notes};
  if(Number.isInteger(original.inversion)){
    result.inversion=Math.max(0,Math.min(original.inversion,notes.length-1));
    const sorted=notes.map(sounding).sort((a,b)=>a-b);
    // A changed interval can make an otherwise valid inversion coincide
    // with an existing octave voice. Prefer a lower valid inversion.
    while(result.inversion>0){
      const voices=sorted.map((p,i)=>p+(i<result.inversion?12:0));
      if(voices.every((p,i)=>p>=0&&p<=127&&!voices.slice(0,i).some(other=>Math.abs(other-p)<1e-8)))break;
      result.inversion--;
    }
  }
  if(Object.hasOwn(original,'label'))result.label=label;
  if(Object.hasOwn(original,'name'))result.name=label;
  Object.defineProperty(result,chordSourceSymbol,{value:original});
  return result;
}

function adaptPitchTree(value,source,key) {
  if(Array.isArray(value))return value.map(item=>adaptPitchTree(item,source,key));
  if(!value||typeof value!=='object')return value;
  if(Array.isArray(value.notes))return adaptSongChord(value,source,key);
  const out={...value};
  if(Number.isFinite(value.pitch))out.pitch=adaptSongPitch(value.pitch,source,key);
  if(Number.isFinite(value.midi)){
    const note=adaptSongChord({notes:[value]},source,key).notes[0];
    out.midi=note.midi;out.cents=note.cents;
  }
  if(Array.isArray(value.pitches))out.pitches=value.pitches.map(p=>adaptSongPitch(p,source,key));
  for(const [name,item]of Object.entries(value))if(item&&typeof item==='object'&&name!=='pitches')
    out[name]=adaptPitchTree(item,source,key);
  return out;
}

export function adaptSongKey(song,key) {
  if(!song||typeof song!=='object')return song;
  const source=songKeySource(song),selected=normalizeSongKey(song,key),original=originalKey(source);
  const unchanged=selected.tonicMidi===original.tonicMidi&&selected.scaleId===original.scaleId;
  const result={...source,tonicMidi:selected.tonicMidi,scaleId:selected.scaleId,
    root:unchanged?source.root:names[mod(selected.tonicMidi)],songKey:{...selected},originalSongKey:{...original}};
  for(const name of ['chords','palette','banks','melody','accompaniment'])if(source[name])
    result[name]=unchanged?copy(source[name]):adaptPitchTree(source[name],source,selected);
  Object.defineProperty(result,sourceSymbol,{value:source});
  return result;
}
