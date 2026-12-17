import {SONG_REPERTOIRE} from "./song-repertoire.32144ef6fd06c4d92f58ae4ece80de493d89ec60.mjs";
import {studioScales} from "./scale-catalog.32144ef6fd06c4d92f58ae4ece80de493d89ec60.mjs";
import {normalizeChordSlot, maximumChordNotes} from "./music.32144ef6fd06c4d92f58ae4ece80de493d89ec60.mjs";
import {kimseyeScore} from "./kimseye-score.32144ef6fd06c4d92f58ae4ece80de493d89ec60.mjs";
import {kimseyeSections, kimseyeFingerProgression, kimseyeTraditionalProgression, kimseyeCadences, kimseyeBanks} from "./kimseye-arrangement.32144ef6fd06c4d92f58ae4ece80de493d89ec60.mjs";
import {normalizeSongKey, adaptSongPitch, adaptSongChord} from './song-key.32144ef6fd06c4d92f58ae4ece80de493d89ec60.mjs';

export const songID = "kimseye-etmem-sikayet";
const scoreItem = SONG_REPERTOIRE.find(song => song.id === songID);
const scoreBpm = scoreItem.bpm;
export const songTitle = "Kimseye Etmem Şikâyet — Nihavend / Curcuna";
export const songStyles = {
  traditional:"Traditional / Makam",
  quartal:"Turkish Quartal Harmony",
  western:"Western Minor Harmony"
};
export const songTunings = {
  score53:"Score · 53-EDO reference",
  aeu:"Arel–Ezgi–Uzdilek · ratio reference",
  proposal53:"Initial proposal · F♯ at 49 divisions",
  equal12:"12 equal divisions"
};
export const songMeters = {
  closed:{label:"Kapalı Curcuna · 5 + 2 + 3", pattern:[
    {tick:0, label:"Düm", accent:1}, {tick:240, label:"Düm", accent:.85}, {tick:336, label:"Tek", accent:.65}
  ]},
  open:{label:"Açık Curcuna · 2 + 1 + 2 + 2 + 2 + 1", pattern:[
    {tick:0,label:"Düm",accent:1}, {tick:96,label:"Te",accent:.45},
    {tick:144,label:"Ka",accent:.65}, {tick:240,label:"Düm",accent:.85},
    {tick:336,label:"Tek",accent:.65}, {tick:432,label:"Tek",accent:.45}
  ]}
};
export const songNotes = [
  {pitchClass:7, label:"G · Rast", nominal:0},
  {pitchClass:9, label:"A · Dügâh", nominal:2},
  {pitchClass:10, label:"B♭ · Kürdi", nominal:3},
  {pitchClass:0, label:"C · Çargâh", nominal:5},
  {pitchClass:1, label:"C♯ · approach to Neva", nominal:6},
  {pitchClass:2, label:"D · Neva", nominal:7},
  {pitchClass:3, label:"E♭ · Nim Hisar", nominal:8},
  {pitchClass:4, label:"E♭₁ · meyan inflection", nominal:9},
  {pitchClass:5, label:"F · Acem", nominal:10},
  {pitchClass:6, label:"F♯ · Irak / leading tone", nominal:11}
];

export function tuningOffsets(tuning) {
  if (!Object.hasOwn(songTunings,tuning)) throw new RangeError("Choose a song tuning.");
  const offsets = Array(12).fill(0);
  if (tuning === "equal12") return offsets;
  const scale = studioScales[tuning === "aeu" ? "tr.nihavend-song-aeu" : "tr.nihavend-song53"];
  if (!scale || scale.steps.length !== songNotes.length) throw new RangeError("The score tuning is unavailable.");
  songNotes.forEach((note,index) => { offsets[note.pitchClass] = (scale.steps[index] - note.nominal) * 100; });
  if (tuning === "proposal53") offsets[6] = 49 * 1200 / 53 - 1100;
  return offsets;
}

export function createSongDraft() {
  const banks = Object.fromEntries(Object.entries(kimseyeBanks).map(([style,collection]) => [style,
    Object.fromEntries(Object.entries(collection).map(([id,chords]) => [id, chords.map(chord => ({
      name:chord.name, inversion:chord.inversion, notes:chord.notes.map(midi => ({midi,adjustment:0}))
    }))]))
  ]));
  return {format:"com.tihulu.instrument.song",version:1,songId:songID,style:"traditional",tuning:"score53",
    tempo:scoreBpm,meter:"closed",melodicDoubling:false,graceTicks:12,centAdjustments:Array(12).fill(0),banks};
}

function finite(value,minimum,maximum,message) {
  if (typeof value !== "number" || !Number.isFinite(value) || value < minimum || value > maximum)
    throw new RangeError(message);
  return value;
}

export function normalizeSongDraft(input) {
  if (!input || input.format !== "com.tihulu.instrument.song" || input.version !== 1 || input.songId !== songID ||
      !Object.hasOwn(songStyles,input.style) || !Object.hasOwn(songTunings,input.tuning) ||
      !Object.hasOwn(songMeters,input.meter) || typeof input.melodicDoubling !== "boolean")
    throw new RangeError("Choose a valid Tihulu song preset.");
  finite(input.tempo,30,240,"Set tempo between 30 and 240 quarter notes per minute.");
  if (!Number.isInteger(input.graceTicks) || input.graceTicks < 1 || input.graceTicks > 24)
    throw new RangeError("Set ornaments between 1 and 24 ticks.");
  if (!Array.isArray(input.centAdjustments) || input.centAdjustments.length !== 12)
    throw new RangeError("Provide twelve pitch-class adjustments.");
  const offsets = tuningOffsets(input.tuning);
  const centAdjustments = input.centAdjustments.map((value,index) => {
    finite(value,-400,400,"Keep the final tuning value between −200 and +200 cents.");
    finite(value+offsets[index],-200,200,"Keep each final tuning offset between −200 and +200 cents.");
    return value;
  });
  const banks = {};
  for (const style of Object.keys(songStyles)) {
    banks[style] = {};
    for (const bankId of ["main","meyan"]) {
      const chords = input.banks?.[style]?.[bankId];
      if (!Array.isArray(chords) || chords.length !== 5) throw new RangeError("Every song bank needs five assignments.");
      banks[style][bankId] = chords.map(chord => {
        if (!Array.isArray(chord.notes) || chord.notes.length < 1 || chord.notes.length > maximumChordNotes)
          throw new RangeError("Use 1–12 voices in each song chord.");
        const notes = chord.notes.map(note => ({midi:note.midi,
          cents:offsets[note.midi % 12] + centAdjustments[note.midi % 12] +
            finite(note.adjustment,-400,400,"Keep the final voice value between −200 and +200 cents.")}));
        const register = Object.hasOwn(chord,"octaveOffset") ? {octaveOffset:chord.octaveOffset} : {};
        const checked = normalizeChordSlot({...register,name:chord.name,notes,inversion:chord.inversion});
        return {...(checked.octaveOffset ? {octaveOffset:checked.octaveOffset} : {}),name:checked.name,inversion:checked.inversion,
          notes:chord.notes.map(note => ({midi:note.midi,adjustment:note.adjustment}))};
      });
    }
  }
  const songKey=input.songKey ? normalizeSongKey(scoreItem,input.songKey) : undefined;
  const keyChords={};
  // Edits made after a scale conversion are absolute pitches in that key.
  // Keeping them separate avoids an irreversible inverse scale conversion.
  if(songKey && input.keyChords){
    for(const style of Object.keys(songStyles))for(const bank of ['main','meyan'])for(let finger=1;finger<=5;finger++){
      const id=[style,bank,finger].join(':');
      if(Object.hasOwn(input.keyChords,id))keyChords[id]=normalizeChordSlot(input.keyChords[id]);
    }
  }
  return {format:input.format,version:1,songId:songID,style:input.style,tuning:input.tuning,
    tempo:input.tempo,meter:input.meter,melodicDoubling:input.melodicDoubling,
    graceTicks:input.graceTicks,centAdjustments,banks,...(songKey?{songKey}:{}),
    ...(Object.keys(keyChords).length?{keyChords}:{})};
}

export function songChordDefinition(draft,bankId,finger) {
  const keyChord=draft.keyChords?.[[draft.style,bankId,finger].join(':')];
  if(keyChord&&draft.songKey)return normalizeChordSlot(keyChord);
  const chord = draft.banks[draft.style][bankId]?.[finger - 1];
  if (!chord) throw new RangeError("Choose a song chord assignment.");
  const offsets = tuningOffsets(draft.tuning);
  const definition=normalizeChordSlot({octaveOffset:chord.octaveOffset??0,name:chord.name,inversion:chord.inversion,notes:chord.notes.map(note => ({
    midi:note.midi,cents:offsets[note.midi % 12] + draft.centAdjustments[note.midi % 12] + note.adjustment
  }))});
  if(!draft.songKey)return definition;
  const adapted=adaptSongChord({...definition,label:definition.name},scoreItem,draft.songKey);
  return normalizeChordSlot({...definition,name:adapted.label,notes:adapted.notes,inversion:adapted.inversion});
}

export function songChordPitches(definition) {
  const chord = normalizeChordSlot(definition);
  if (!chord.notes) throw new RangeError("Song voicings require individual notes and cent values.");
  const pitches = chord.notes.map(note => note.midi + note.cents / 100).sort((a,b) => a-b);
  return pitches.map((pitch,index) => pitch + 12*(chord.octaveOffset??0) + (index < chord.inversion ? 12 : 0)).sort((a,b) => a-b);
}

export function setSongChord(draft,bankId,finger,definition) {
  const chord = normalizeChordSlot(definition), offsets = tuningOffsets(draft.tuning);
  const updated = structuredClone(draft);
  if(draft.songKey){
    updated.keyChords={...updated.keyChords,[[draft.style,bankId,finger].join(':')]:chord};
    return normalizeSongDraft(updated);
  }
  updated.banks[draft.style][bankId][finger - 1] = {...(chord.octaveOffset ? {octaveOffset:chord.octaveOffset}:{}),name:chord.name,inversion:chord.inversion,
    notes:chord.notes.map(note => ({midi:note.midi,
      adjustment:note.cents-offsets[note.midi % 12]-draft.centAdjustments[note.midi % 12]}))};
  return normalizeSongDraft(updated);
}

export function compileSong(input) {
  const draft = normalizeSongDraft(input), offsets = tuningOffsets(draft.tuning);
  const sections = kimseyeSections.map(section => ({...section,
    startTick:(section.firstBar-1)*480,endTick:section.lastBar*480}));
  const melody = kimseyeScore.notes.map((note,index) => {
    const preceding = kimseyeScore.notes[index-1];
    const borrowed = preceding?.ornament && preceding.tick === note.tick ? draft.graceTicks : 0;
    return {id:note.id,tick:note.tick+borrowed,duration:note.ornament ? draft.graceTicks : note.duration-borrowed,
      pitch:adaptSongPitch(note.midi+(offsets[note.midi%12]+draft.centAdjustments[note.midi%12])/100,scoreItem,draft.songKey),
      velocity:note.ornament ? 65 : 88,spelling:note.spelling,ornament:note.ornament};
  });
  const accompaniment = [];
  const progression=draft.style === "traditional" ? kimseyeTraditionalProgression : kimseyeFingerProgression;
  for (const [index,finger] of progression.entries()) {
    const bar = index+1, tick=index*480;
    const section = sections.find(entry => tick>=entry.startTick && tick<entry.endTick);
    const cadence = kimseyeCadences.find(entry => entry.bar === bar);
    const changes = cadence ? [[0,cadence.eighth*48,cadence.before],[cadence.eighth*48,480-cadence.eighth*48,cadence.after]]
      : [[0,480,finger]];
    for (const [offset,duration,count] of changes) {
      const chord = songChordDefinition(draft,section.bankId,count);
      accompaniment.push({id:"accompaniment-"+bar+"-"+offset,tick:tick+offset,duration,
        pitches:songChordPitches(chord),velocity:64,bankId:section.bankId,finger:count,label:chord.name,
        rearticulate:false});
    }
  }
  let arranged = accompaniment;
  if (draft.style === "traditional" && draft.melodicDoubling) {
    const boundaries = [...new Set([0,kimseyeScore.lengthTicks,
      ...accompaniment.flatMap(event => [event.tick,event.tick+event.duration]),
      ...melody.flatMap(event => [event.tick,event.tick+event.duration])])].sort((a,b) => a-b);
    arranged = boundaries.slice(0,-1).map((tick,index) => {
      const chord = accompaniment.find(event => tick>=event.tick && tick<event.tick+event.duration);
      const note = melody.find(event => tick>=event.tick && tick<event.tick+event.duration);
      const lower = note ? note.pitch-12 : null;
      const rawDoubled=lower!==null&&lower>=0&&lower<=127?lower:null;
      // The same microtonal pitch can differ by one floating-point bit after
      // adding a transposition or subtracting an octave. Share its existing
      // voice so doubling cannot create an accidental unison or stuck note.
      const doubled=rawDoubled===null?null:chord.pitches.find(pitch=>Math.abs(pitch-rawDoubled)<1e-8)??rawDoubled;
      return {...chord,id:"doubling-"+index,tick,duration:boundaries[index+1]-tick,
        pitches:[...new Set([...chord.pitches,...(doubled === null ? [] : [doubled])])],
        rearticulatePitches:note?.tick === tick && doubled !== null ? [doubled] : []};
    });
  }
  return {id:songID,title:songTitle,...(draft.songKey?{songKey:draft.songKey}:{}),ticksPerQuarter:96,tempo:draft.tempo,lengthTicks:kimseyeScore.lengthTicks,
    meter:{numerator:10,denominator:8,...songMeters[draft.meter]},
    sections,melody,accompaniment:arranged,style:draft.style,tuning:draft.tuning,
    banks:Object.fromEntries(["main","meyan"].map(bankId => [bankId,
      Array.from({length:5},(_,index) => songChordDefinition(draft,bankId,index+1))]))};
}

// Original pad exercise: each of the five finger assignments sounds for one bar.
// The listed piece is a reference; only the published Kimseye score has a transcription.
export function compileRepertoireBank(item, assignments, tempo=item.bpm ?? 90) {
  if (!Array.isArray(assignments) || assignments.length!==5 || !Number.isFinite(tempo) || tempo<30 || tempo>240)
    throw Error("Invalid repertoire bank.");
  const bank=assignments.map(normalizeChordSlot);
  const meterText=String(item.meter??"").match(/\b(\d{1,2})\/(2|4|8|16)\b/);
  const numerator=meterText ? Number(meterText[1]) : 4, denominator=meterText ? Number(meterText[2]) : 4;
  const unit=96*4/denominator, barTicks=unit*numerator;
  const sequence=item.practicePhrase??bank.map((_,index)=>[index+1,barTicks/96]);
  if (!Array.isArray(sequence) || !sequence.length || sequence.length>512) throw Error("Invalid practice phrase.");
  let lengthTicks=0;
  const chordPitches=bank.map(chord=>{
    const pitches=songChordPitches(chord);
    if (pitches.some(pitch=>pitch<0 || pitch>127)) throw Error("Chord outside the MIDI range.");
    return pitches;
  });
  const accompaniment=sequence.map(([finger,beats],index)=>{
    const duration=Math.round(beats*96);
    if (!Number.isInteger(finger) || finger<1 || finger>5 || !Number.isFinite(beats) ||
        duration<=0 || Math.abs(duration-beats*96)>1e-7) throw Error("Invalid practice phrase step.");
    const tick=lengthTicks;lengthTicks+=duration;
    return {id:"pad-"+index,tick,duration,pitches:chordPitches[finger-1],velocity:72,bankId:"main",finger,
      label:bank[finger-1].name,rearticulate:true};
  });
  return {id:item.id,title:item.title,scaleId:item.scaleId,tonicMidi:item.tonicMidi,
    ticksPerQuarter:96,tempo,lengthTicks,banks:{main:bank},melody:[],accompaniment,
    meter:{numerator,denominator,pattern:Array.from({length:numerator},(_,i)=>({tick:i*unit,label:String(i+1),tone:i?"tek":"dum",accent:i ? .5 : .9}))},
    sections:[{id:"five-pads",label:item.practicePhrase?"Practice phrase":"Five-pad exercise",
      cue:item.practicePhrase?"Follow the numbered pad cues":"Hold each pad for one bar",bankId:"main",startTick:0,endTick:lengthTicks,
      firstBar:1,lastBar:Math.ceil(lengthTicks/barTicks)}]};
}
