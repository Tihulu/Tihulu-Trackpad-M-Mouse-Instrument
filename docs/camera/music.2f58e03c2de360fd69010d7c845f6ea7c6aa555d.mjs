import {resolveHelperGestures} from "./expressive-helpers.2f58e03c2de360fd69010d7c845f6ea7c6aa555d.mjs";
import {studioScales, scaleAliases} from "./scale-catalog.2f58e03c2de360fd69010d7c845f6ea7c6aa555d.mjs";

// Keep existing mapper configurations readable, with each native scale listed once in the picker.
function scaleLookup(personal = {}) {
  const entries = {...studioScales, ...personal};
  for (const [alias, id] of Object.entries(scaleAliases)) {
    Object.defineProperty(entries, alias, {value:studioScales[id]});
  }
  return Object.freeze(entries);
}
export let scales = scaleLookup();
export function replacePersonalScales(records) {
  if (Object.keys(records).some(id => !id.startsWith("personal.")))
    throw new RangeError("Personal scale IDs must be in the personal collection.");
  scales = scaleLookup(records);
}

export const layouts = {
  note:        {label:"Melody", roles:["note"]},
  chord:       {label:"Chords", roles:["chord"]},
  multiHelper: {label:"Helpers", roles:["multiHelper"]},
  helper:      {label:"Helpers", roles:["helper"]},
  twoNotes:    {label:"Two melodies", roles:["note", "note"]},
  noteHelper:  {label:"Melody + Helpers", roles:["note", "helper"]},
  chordHelper: {label:"Chords + Helpers", roles:["chord", "helper"]},
  twoHelpers:  {label:"Two Helpers", roles:["helper", "helper"]},
  fingerChords: {label:"Finger chords · 1–5", roles:["fingerChord"]},
  expressiveChords: {label:"Finger chords + Helpers · one hand", roles:["fingerChord"]},
  fingerChordHelper: {label:"Finger chords + Helpers · two hands", roles:["fingerChord", "helper"]},
  fingerChordMelody: {label:"Finger chords + Melody · two hands", roles:["fingerChord", "note"]}
};

export const chords = {
  auto:  {label:"Scale degrees 1 · 3 · 5"},
  major: {label:"Major triad", intervals:[0, 4, 7]},
  minor: {label:"Minor triad", intervals:[0, 3, 7]},
  sus4:  {label:"Suspended fourth", intervals:[0, 5, 7]},
  dom7:  {label:"Dominant seventh", intervals:[0, 4, 7, 10]}
};

const clamp = value => Math.max(0, Math.min(1, value));
const emptyFrame = () => ({hands:[], pitches:[], helpers:[], ambiguous:false});

function degreePitch(root, scale, degree) {
  const {steps, octavePeriodic} = scale;
  if (!octavePeriodic && degree >= steps.length) return undefined;
  const octave = Math.floor(degree / steps.length);
  return root + octave * 12 + steps[degree % steps.length];
}

const pitchNames = ["C","C♯","D","E♭","E","F","F♯","G","A♭","A","B♭","B"];
function displayPitch(pitch, octave = true) {
  const near = Math.round(pitch);
  const cents = Math.round(100 * (pitch - near));
  const name = pitchNames[near % 12] + (octave ? Math.floor(near / 12) - 1 : "");
  return name + (cents ? " " + (cents > 0 ? "+" : "") + cents + "¢" : "");
}

const chordQualities = {
  "0,4,7":"", "0,3,7":"m", "0,3,6":"dim", "0,4,8":"aug", "0,5,7":"sus4",
  "0,4,7,10":"7", "0,4,7,11":"maj7", "0,3,7,10":"m7", "0,3,6,10":"ø7",
  "0,3,6,9":"dim7", "0,3,7,11":"m(maj7)"
};

function chordName(rootPitch, pitches, degree, seventh) {
  const intervals = pitches.map(p => Math.round((p - rootPitch) * 1000) / 1000);
  const name = displayPitch(rootPitch, false);
  const quality = chordQualities[intervals.join(",")];
  if (quality !== undefined) return name + quality;
  // Unequal temperaments and non-tertian scales retain their tuning and degree identity.
  return name + " · degree " + (degree + 1) + (seventh ? " 7th" : "");
}

const slotShapes = {
  "3":"Scale triad", "7":"Scale seventh", major:"Major", minor:"Minor", sus4:"Suspended fourth",
  maj7:"Major seventh", min7:"Minor seventh", dom7:"Dominant seventh"
};
export const chordSlotChoices = Object.fromEntries(
  Array.from({length:7}, (_, i) => Object.entries(slotShapes).map(([id,label]) =>
    [(i + 1) + "/" + id, "Degree " + (i + 1) + " · " + label])).flat()
);
export const defaultFingerSlots = Object.freeze(["1/3","2/3","3/3","4/3","5/3"]);
export const jazzFingerSlots = Object.freeze(["2/7","5/7","1/7","4/7","6/7"]);
export const maximumChordNotes = 12;

function absoluteChordPitches({notes,inversion=0}, octaveOffset=0) {
  let pitches=notes.map(note=>note.midi+note.cents/100);
  if (new Set(pitches.map(pitch=>Math.round(pitch*1e9))).size !== pitches.length)
    throw new RangeError("Each chord voice must have a distinct pitch.");
  if (inversion) {
    pitches.sort((a,b)=>a-b);
    pitches=pitches.map((pitch,index)=>pitch+(index<inversion?12:0)).sort((a,b)=>a-b);
  }
  pitches = pitches.map(pitch => pitch + 12*octaveOffset);
  if (pitches.some(pitch=>pitch<0 || pitch>127)) throw new RangeError("Each chord voice must stay within MIDI 0–127 after inversion and octave shift.");
  if (new Set(pitches.map(pitch=>Math.round(pitch*1e9))).size !== pitches.length)
    throw new RangeError("This inversion places two voices on the same pitch.");
  return pitches;
}

// Degree is relative to the selected visible range, as in the factory slot IDs.
// Copies keep a running instrument independent of later edits to its draft.
export function normalizeChordSlot(slot) {
  if (typeof slot === "string") {
    if (!Object.hasOwn(chordSlotChoices,slot)) throw new RangeError("Choose a valid finger chord.");
    const [number,shape] = slot.split("/");
    const intervals = shape === "maj7" ? [0,4,7,11] : shape === "min7" ? [0,3,7,10] : chords[shape]?.intervals;
    return {name:"",degree:Number(number)-1,...(intervals ? {intervals:[...intervals]}
      : {degreeOffsets:shape === "7" ? [0,2,4,6] : [0,2,4]})};
  }
  if (!slot || typeof slot !== "object" || Array.isArray(slot) ||
      ![null,Object.prototype].includes(Object.getPrototypeOf(slot)) ||
      Object.keys(slot).some(key => !["name","degree","degreeOffsets","intervals","notes","inversion","octaveOffset"].includes(key)))
    throw new RangeError("Choose one finger chord root and one set of degree or semitone offsets.");
  const octaveOffset = Object.hasOwn(slot,"octaveOffset") ? slot.octaveOffset : 0;
  if (!Number.isInteger(octaveOffset) || Math.abs(octaveOffset)>10)
    throw new RangeError("Choose a whole chord octave offset between −10 and +10.");
  const register = octaveOffset ? {octaveOffset} : {};
  const name = slot.name ?? "";
  if (typeof name !== "string" || name.length > 80 || /[\u0000-\u001f\u007f]/.test(name))
    throw new RangeError("Use a finger chord name of up to 80 characters.");
  if (Object.hasOwn(slot,"notes")) {
    if (["degree","degreeOffsets","intervals"].some(key=>Object.hasOwn(slot,key)) ||
        !Array.isArray(slot.notes) || slot.notes.length<1 || slot.notes.length>maximumChordNotes)
      throw new RangeError("Choose 1–12 individual notes without a shared chord root.");
    const notes=slot.notes.map(note=>{
      if (!note || typeof note!=="object" || Array.isArray(note) ||
          ![null,Object.prototype].includes(Object.getPrototypeOf(note)) ||
          Object.keys(note).some(key=>!["midi","cents"].includes(key)) ||
          !Number.isInteger(note.midi) || note.midi<0 || note.midi>127 ||
          !Number.isFinite(note.cents??0) || Math.abs(note.cents??0)>200)
        throw new RangeError("Each voice needs a MIDI note from 0–127 and a cent offset from −200 to +200.");
      const cents=note.cents??0, pitch=note.midi+cents/100;
      if (pitch<0 || pitch>127) throw new RangeError("Each tuned chord voice must stay within MIDI 0–127.");
      return {midi:note.midi,cents};
    });
    const inversion=slot.inversion??0;
    if (!Number.isInteger(inversion) || inversion<0 || inversion>=notes.length)
      throw new RangeError("Choose an inversion from 0 to one less than the number of voices.");
    const result={name:name.trim(),notes,inversion,...register};
    absoluteChordPitches(result,octaveOffset);
    return result;
  }
  if (Object.hasOwn(slot,"inversion") || !Number.isInteger(slot.degree) || slot.degree<0 || slot.degree>128 ||
      (Object.hasOwn(slot,"degreeOffsets") === Object.hasOwn(slot,"intervals")))
    throw new RangeError("Choose one chord root and one offset form; use individual notes for inversions.");
  const kind = Object.hasOwn(slot,"degreeOffsets") ? "degreeOffsets" : "intervals";
  const offsets = slot[kind];
  if (!Array.isArray(offsets) || offsets.length < 1 || offsets.length > maximumChordNotes || offsets[0] !== 0 ||
      !offsets.every((offset,index) => Number.isFinite(offset) && offset >= 0 &&
        offset <= (kind === "degreeOffsets" ? 128 : 127) &&
        (kind !== "degreeOffsets" || Number.isInteger(offset)) && (index === 0 || offset > offsets[index-1])))
    throw new RangeError("Use 1–12 distinct increasing chord offsets, beginning with 0.");
  return {name:name.trim(),degree:slot.degree,[kind]:[...offsets],...register};
}

export function convertChordSlot(slot, representation, {scale="major",firstDegree=0,root=60} = {}) {
  if (!["degrees","intervals","notes"].includes(representation) || !Object.hasOwn(scales,scale) ||
      !Number.isInteger(firstDegree) || firstDegree < 0 || firstDegree > 128 ||
      !Number.isFinite(root) || root<0 || root>127)
    throw new RangeError("Choose a valid chord representation and tuning range.");
  const definition=normalizeChordSlot(slot), tuning=scales[scale];
  const register=definition.octaveOffset ? {octaveOffset:definition.octaveOffset} : {};
  if (definition.notes) {
    if (representation === "notes") return definition;
    const offset=definition.octaveOffset ?? 0;
    const pitches=absoluteChordPitches(definition,offset).map(pitch=>pitch-12*offset).sort((a,b)=>a-b);
    let relativeRoot;
    for (let offset=0;offset<=128;offset++) {
      const pitch=degreePitch(root,tuning,firstDegree+offset);
      if (pitch == null) break;
      if (Math.abs(pitch-pitches[0])<=1e-9) {relativeRoot=offset;break;}
    }
    if (relativeRoot == null)
      throw new RangeError("This absolute bass note is outside the selected scale degrees. Keep individual notes to preserve its octave and tuning.");
    return convertChordSlot({...register,name:definition.name,degree:relativeRoot,intervals:pitches.map(pitch=>pitch-pitches[0])},
      representation,{scale,firstDegree,root});
  }
  const degree=firstDegree+definition.degree;
  const base=degreePitch(root,tuning,degree);
  const outside=()=>new RangeError("A chord note is outside this finite tuning reference. Keep the current notes or choose another root.");
  if (base == null) throw outside();
  const intervals=definition.intervals ?? definition.degreeOffsets.map(offset=>{
    const pitch=degreePitch(root,tuning,degree+offset);
    if (pitch == null) throw outside();
    return pitch-base;
  });
  if (!tuning.octavePeriodic && intervals.some(interval=>base+interval>root+tuning.steps.at(-1)+1e-9)) throw outside();
  if (representation === "notes") return normalizeChordSlot({...register,name:definition.name,notes:intervals.map(interval=>{
    const pitch=base+interval,midi=Math.round(pitch);
    return {midi,cents:(pitch-midi)*100};
  }),inversion:0});
  if (representation === "intervals")
    return normalizeChordSlot({...register,name:definition.name,degree:definition.degree,intervals});
  const degreeOffsets=definition.degreeOffsets ?? intervals.map(interval=>{
    const target=base+interval;
    for (let offset=0;offset<=128;offset++) {
      const pitch=degreePitch(root,tuning,degree+offset);
      if (pitch == null) break;
      // Permit floating-point arithmetic noise only; never quantize a custom pitch.
      if (Math.abs(pitch-target)<=1e-9) return offset;
    }
    throw new RangeError("These intervals do not match exact degrees of this scale. Keep semitone intervals to preserve the chord.");
  });
  return normalizeChordSlot({...register,name:definition.name,degree:definition.degree,degreeOffsets});
}

// Resolve the voicing before selecting its register. A finite reference defines
// its available degrees; moving that voicing by 12 preserves every cent offset.
function unshiftedFingerPitches(definition, root, scale, firstDegree) {
  if (definition.notes) {
    const octave = definition.octaveOffset ?? 0;
    return absoluteChordPitches(definition,octave).map(pitch=>pitch-12*octave);
  }
  const degree = firstDegree + definition.degree, base = degreePitch(root,scale,degree);
  if (base == null) return [];
  const voices = definition.intervals ? definition.intervals.map(offset=>base+offset) :
    definition.degreeOffsets.map(offset=>degreePitch(root,scale,degree+offset));
  return voices.filter(p=>p!=null && (scale.octavePeriodic || p<=root+scale.steps.at(-1)));
}

function atChordOctave(pitches, offset) {
  if (!offset) return pitches.filter(p=>p>=0 && p<=127); // legacy upper-edge voicings
  const moved = pitches.map(p=>p+12*offset);
  return moved.every(p=>p>=0 && p<=127) ? moved : [];
}

export function chordOctaveChoices(slot, {root=60,scale="major",firstDegree=0} = {}) {
  const definition=normalizeChordSlot(slot);
  const base=unshiftedFingerPitches(definition,root,scales[scale],firstDegree);
  const choices=[];
  for (let offset=-10; offset<=10; offset++) {
    const pitches=atChordOctave(base,offset);
    if (!pitches.length || (definition.notes && pitches.length!==base.length)) continue;
    const bass=Math.min(...pitches);
    choices.push({offset,label:displayPitch(bass)+" · "+(offset===0 ? "Original" :
      (offset>0 ? "+" : "−")+Math.abs(offset)+(Math.abs(offset)===1?" octave":" octaves"))});
  }
  return choices;
}

function fingerSlot(slot, count, root, scale, firstDegree = 0) {
  const definition = normalizeChordSlot(slot);
  const offset = definition.octaveOffset ?? 0;
  const voices = unshiftedFingerPitches(definition,root,scale,firstDegree);
  const pitches = atChordOctave(voices,offset);
  const degree = definition.notes ? null : firstDegree + definition.degree;
  if (!pitches.length) return {count,degree,label:voices.length?"Outside MIDI range":"Outside reference",pitches};
  const label = definition.notes ? displayPitch(pitches[0],false)+" · individual notes" :
    chordName(pitches[0],pitches,degree,pitches.length===4);
  return {count,degree,label:definition.name || label,pitches};
}

function laneChordDefinition(chord, degree) {
  const intervals=chords[chord].intervals;
  return intervals ? {degree,intervals} : {degree,degreeOffsets:[0,2,4]};
}

// Keys are absolute degree indices. A narrower visible range can hide a
// binding, but must never renumber or transpose it.
export function normalizeLaneAssignments(value = {}) {
  if (!value || typeof value !== "object" || Array.isArray(value) ||
      ![null,Object.prototype].includes(Object.getPrototypeOf(value)))
    throw new RangeError("Expected a table of lane assignments.");
  const assignments={};
  for (const [key,slot] of Object.entries(value)) {
    const degree=Number(key);
    if (!Number.isInteger(degree) || degree<0 || degree>128 || String(degree)!==key)
      throw new RangeError("Choose a lane from 0 to 128.");
    const definition=normalizeChordSlot(slot);
    if (!definition.notes) throw new RangeError("Use individual notes for a lane assignment.");
    assignments[key]=definition;
  }
  return assignments;
}

// The global chord register moves only scale-based lanes.
export function laneChordOctaves({chord,scale,root,laneAssignments={},chordOctaveOffset=0},lanes) {
  const definitions=lanes.filter(({degree})=>!Object.hasOwn(laneAssignments,degree))
    .map(({degree})=>laneChordDefinition(chord,degree));
  if (!definitions.length) return [{offset:chordOctaveOffset,label:displayPitch(Math.min(...lanes[0].pitches))}];
  const context={scale,root};
  const options=chordOctaveChoices(definitions[0],context);
  const voices=definitions.flatMap(d=>unshiftedFingerPitches(d,root,scales[scale],0));
  return options.filter(({offset})=>!offset || atChordOctave(voices,offset).length);
}

export function getFingerChordChoices({scale="major", root=60, firstDegree=0} = {}) {
  if (!Object.hasOwn(scales, scale) || !Number.isFinite(root) || root < 0 || root > 127 ||
      !Number.isInteger(firstDegree) || firstDegree < 0 || firstDegree > 128)
    throw new RangeError("Invalid finger chord tuning");
  return Object.entries(chordSlotChoices).map(([id, description]) => {
    const {pitches, label, degree} = fingerSlot(id, 0, root, scales[scale], firstDegree);
    return {id, pitches, label:description.replace(/^Degree \d+/, "Degree " + (degree + 1)) + " · " + label};
  });
}

// Bounds use camera display coordinates (0 at the top), with the outer bands extending to the edges.
export function getGestureLegend({scale="major", root=60, chord="auto", chordSlots=defaultFingerSlots,
  firstDegree=0, degreeCount=129,chordOctaveOffset=0,laneAssignments} = {}) {
  if (!Number.isInteger(chordOctaveOffset) || Math.abs(chordOctaveOffset)>10 || !Object.hasOwn(scales, scale) || !Object.hasOwn(chords, chord) || !Number.isFinite(root) || root < 0 || root > 127 ||
      !Number.isInteger(firstDegree) || firstDegree < 0 || firstDegree > 128 ||
      !Number.isInteger(degreeCount) || degreeCount < 1 || degreeCount > 129 ||
      !Array.isArray(chordSlots) || chordSlots.length !== 5)
    throw new RangeError("Invalid gesture legend");
  const assignments=normalizeLaneAssignments(laneAssignments);
  const tuning = scales[scale];
  let lastDegree = tuning.steps.length - (tuning.octavePeriodic ? 0 : 1);
  while (lastDegree > 0 && degreePitch(root, tuning, lastDegree) > 127) lastDegree--;
  const startDegree = Math.min(firstDegree, lastDegree);
  lastDegree = Math.min(lastDegree, startDegree + degreeCount - 1);
  const lastLane = lastDegree - startDegree;
  const spacing = lastLane ? .70 / lastLane : 0;
  const lanes = Array.from({length:lastLane + 1}, (_, index) => {
    const degree = startDegree + index;
    const y = lastLane ? .85 - spacing * index : .5;
    const minY = degree === lastDegree ? 0 : y - spacing / 2;
    const maxY = index === 0 ? 1 : y + spacing / 2;
    const pitch = degreePitch(root, tuning, degree);
    const assigned=assignments[degree];
    if (assigned) {
      const pitches=absoluteChordPitches(assigned,assigned.octaveOffset);
      const chordLabel=assigned.name || pitches.map(p=>displayPitch(p)).join(" · ");
      const single=pitches.length===1;
      return {degree,y,minY,maxY,pitch:single ? pitches[0] : pitch,pitches,
        label:single ? chordLabel : displayPitch(pitch),chordLabel};
    }
    const definition=laneChordDefinition(chord,degree);
    const voices=unshiftedFingerPitches(definition,root,tuning,0);
    const pitches=atChordOctave(voices,chordOctaveOffset);
    return {degree, y, minY, maxY, pitch, pitches, label:displayPitch(pitch),
      chordLabel:pitches.length ? chordName(pitches[0], pitches, degree % tuning.steps.length, pitches.length === 4) : "Outside MIDI range"};
  });
  const fingers = chordSlots.map((slot, i) => fingerSlot(slot, i+1, root, tuning, startDegree));
  return {lanes, fingers};
}

// Joint directions are evaluated in the palm's own coordinate system so rotating or mirroring the image
// does not turn an extended finger into a folded one. The thumb opens laterally past the index knuckle.
function countFingers(points, aspect, palmSize) {
  const xy = (a,b) => [(points[b].x - points[a].x) * aspect, points[b].y - points[a].y];
  const len = v => Math.hypot(...v);
  const dot = (a,b) => a[0] * b[0] + a[1] * b[1];
  let count = 0;
  for (const knuckle of [5, 9, 13, 17]) {
    const lower = xy(knuckle, knuckle + 1), upper = xy(knuckle + 1, knuckle + 3);
    const link = len(lower) * len(upper);
    if (link > 0 && dot(lower, upper) > .5 * link &&
        len(xy(0, knuckle + 3)) > len(xy(0, knuckle + 1)) + .12 * palmSize) count++;
  }
  const across = xy(17,5), palmWidth = len(across);
  if (palmWidth > .15 * palmSize && dot(xy(5,4), across) > .18 * palmWidth * palmWidth &&
      dot(xy(3,4), across) > .055 * palmWidth * palmWidth) count++;
  return count;
}

function stableCount(hand, prior, time, debounceMS, stableFrames) {
  const continued = prior && prior.candidate === hand.count && time >= prior.since;
  const since = continued ? prior.since : time;
  const frames = continued ? (prior.frames ?? 1)+1 : 1;
  // Both elapsed time and a frame count must confirm the new shape; a slower
  // feed cannot turn one isolated prediction into a held chord by waiting.
  const stable = frames >= stableFrames && time-since >= debounceMS ? hand.count : prior?.stableCount ?? null;
  return {candidate:hand.count, since, frames, stableCount:stable};
}

function observation(landmarks, category, aspect, mirror, needsFingers) {
  if (!Array.isArray(landmarks) || landmarks.length !== 21 ||
      !landmarks.every(p => p && Number.isFinite(p.x) && Number.isFinite(p.y))) return null;

  // Measure in image-height units so a nonsquare camera image cannot distort the pinch.
  const distance = (a, b) => Math.hypot((a.x - b.x) * aspect, a.y - b.y);
  const palm = distance(landmarks[0], landmarks[9]);
  if (palm === 0) return null;
  // Use the stable palm center for pitch. Fingertip travel during a pinch must not move the note.
  const anchors = [0, 5, 9, 13, 17];
  const palmX = anchors.reduce((sum, i) => sum + landmarks[i].x, 0) / anchors.length;
  const palmY = anchors.reduce((sum, i) => sum + landmarks[i].y, 0) / anchors.length;
  if (palmX < 0 || palmX > 1 || palmY < 0 || palmY > 1) return {framingHint:"center"};
  if (palm < 0.025) return {framingHint:"closer"};
  const side = category?.categoryName;
  const identity = category?.score >= 0.8 && (side === "Left" || side === "Right") ? side : null;
  // Signed palm area distinguishes opposite knuckle orders. A hand seen edge-on
  // has little area, so its shape cannot corroborate a conflicting side label.
  const palmArea = aspect * ((landmarks[5].x-landmarks[17].x)*(landmarks[9].y-landmarks[0].y) -
    (landmarks[5].y-landmarks[17].y)*(landmarks[9].x-landmarks[0].x));
  return {
    x:mirror ? 1 - palmX : palmX, y:1 - palmY, identity, landmarks,
    palmSize:palm, palmFacing:Math.abs(palmArea) >= .2*palm*palm ? Math.sign(palmArea) : 0,
    // Wrist-to-middle-knuckle length in image heights, independent of mirrored X and pixel aspect.
    proximity:clamp((palm - .06) / .18),
    count:needsFingers ? countFingers(landmarks, aspect, palm) : null,
    indexRaised:distance(landmarks[0],landmarks[8]) > 1.18 * palm,
    middleRaised:distance(landmarks[0],landmarks[12]) > 1.18 * palm,
    filter:needsFingers ? clamp(.5 + Math.atan2((mirror ? -1 : 1) * aspect * (landmarks[9].x - landmarks[0].x),
      landmarks[0].y - landmarks[9].y) / (Math.PI / 2)) : null,
    // Same aperture calculation as AirHandSample and AirPinchGate in NoSpeakerCore.
    aperture:clamp(distance(landmarks[4], landmarks[8]) / (1.5 * palm)),
    sustainAperture:clamp(distance(landmarks[4], landmarks[12]) / (1.5 * palm))
  };
}

// Correct at most one contradictory side classification on consecutive, close
// views of the same palm. Compare knuckles rather than fingertips so a visible
// opening or fist can still release immediately under the usual gesture gates.
function stabilizeHandedness(observed, tracks, time, aspect, noteGapMS) {
  for (const hand of observed) {
    if (!hand.identity || !hand.palmFacing) continue;
    const nearby = tracks.filter(track => track && Math.hypot((track.x-hand.x)*aspect,track.y-hand.y) < .14);
    if (nearby.length !== 1) continue;
    const prior = nearby[0];
    // Even a current finger-chord observation can arrive more than 150 ms
    // after its predecessor. Corroborate one side error within the chosen
    // short gap, never across a missing observation or an extended hold.
    const maxInterval = prior.role === "fingerChord" ? Math.max(150, Math.min(noteGapMS, 250)) : 150;
    if (!prior.identity || hand.identity === prior.identity || prior.wasMissing || prior.correctedSide ||
        time < prior.sideConfirmedAt || time-prior.sideConfirmedAt >= maxInterval || prior.palmFacing !== hand.palmFacing ||
        (!prior.pitches.length && prior.role !== "helper" && prior.role !== "multiHelper")) continue;
    const radius = Math.min(.085,.45*Math.min(hand.palmSize,prior.palmSize));
    if (![0,5,9,17].every(i => Math.hypot((hand.landmarks[i].x-prior.landmarks[i].x)*aspect,
        hand.landmarks[i].y-prior.landmarks[i].y) <= radius)) continue;
    hand.identity = prior.identity;
    hand.correctedSide = true;
  }
}

function matchCost(previous, hand, slot) {
  if (!previous) return 0.5 + 0.12 * Math.abs(hand.x - (slot === 0 ? 0.25 : 0.75));
  const distance = Math.hypot(previous.x - hand.x, previous.y - hand.y);
  if (previous.identity && hand.identity) return previous.identity === hand.identity ? distance * 0.15 : 1 + distance;
  return distance;
}

function assignSlots(previous, observed) {
  if (previous.length === 1) return [observed.reduce((best, hand) =>
    !best || matchCost(previous[0], hand, 0) < matchCost(previous[0], best, 0) ? hand : best, null)];
  if (observed.length === 0) return [null, null];
  if (observed.length === 1) {
    const hand = observed[0];
    return matchCost(previous[0], hand, 0) <= matchCost(previous[1], hand, 1) ? [hand, null] : [null, hand];
  }
  const [a, b] = observed;
  const forward = matchCost(previous[0], a, 0) + matchCost(previous[1], b, 1);
  const reverse = matchCost(previous[0], b, 0) + matchCost(previous[1], a, 1);
  return forward <= reverse ? [a, b] : [b, a];
}

export function createGestureMapper({layout="note", scale="major", root=60, mirror=true, chord="auto", chordOctaveOffset=0, swap=false,
  chordSlots=defaultFingerSlots, laneAssignments, noteGapMS=0, firstDegree=0, degreeCount=129,
  controllers=[], helperAssignments=[], fingerDebounceMS=100, fingerStableFrames=2, legato=true} = {}) {
  if (!Object.hasOwn(layouts, layout) || !Object.hasOwn(scales, scale) || !Object.hasOwn(chords, chord) ||
      !Number.isFinite(root) || root < 0 || root > 127 || !Number.isFinite(noteGapMS) || noteGapMS < 0 || noteGapMS > 1000 ||
      !Number.isFinite(fingerDebounceMS) || fingerDebounceMS < 40 || fingerDebounceMS > 500 ||
      !Number.isInteger(fingerStableFrames) || fingerStableFrames < 1 || fingerStableFrames > 5 || typeof legato !== "boolean" ||
      !Array.isArray(controllers) || !Array.isArray(helperAssignments))
    throw new RangeError("Invalid gesture mapping");
  const roles = swap ? [...layouts[layout].roles].reverse() : layouts[layout].roles;
  const tracks = roles.map(() => null);
  const needsFingers = roles.some(role => ["fingerChord","multiHelper","helper"].includes(role));
  const chordGestures = roles.map((role,slot) => {
    if (role !== "fingerChord") return new Set();
    const assignment=helperAssignments.find(item => item?.slot === slot && item.mode === "chord");
    const selected=assignment?.controllers ?? (["expressiveChords","fingerChordMelody"].includes(layout) ? controllers : []);
    return new Set(Object.values(resolveHelperGestures("chord",selected,assignment?.gestures)));
  });
  let legend = getGestureLegend({scale, root, chord, chordSlots, firstDegree, degreeCount,chordOctaveOffset,laneAssignments});
  const tuning = {steps:[...scales[scale].steps],octavePeriodic:scales[scale].octavePeriodic};
  function setChordSlots(slots) {
    if (!Array.isArray(slots) || slots.length !== 5) throw new RangeError("Choose exactly five finger chords.");
    const fingers = slots.map((slot,index)=>fingerSlot(slot,index+1,root,tuning,legend.lanes[0].degree));
    // Validate the entire bank before replacing it. Existing gap observations
    // retain their original notes/deadlines; only a fresh hand selects the bank.
    legend = {...legend,fingers};
  }
  let nextTrackID = 1;

  // Only a previously active note may bridge a brief missing prediction. The deadline
  // starts at the last actual observation and never moves forward on empty frames.
  let pendingFrame = null;
  function expireMissing(now) {
    if (!pendingFrame) return null;
    const expired = pendingFrame.hands.filter(hand => hand.missingUntil <= now);
    if (!expired.length) return null;
    const slots = expired.map(hand => hand.slot);
    for (const slot of slots) tracks[slot] = null;
    const frame = {...pendingFrame,
      hands:pendingFrame.hands.filter(hand => !slots.includes(hand.slot)),
      pitches:pendingFrame.pitches.filter(note => !slots.includes(note.slot))};
    delete frame.rearticulatePitches;
    pendingFrame = frame.hands.some(hand => hand.missingUntil != null) ? frame : null;
    return frame;
  }
  function reset() {
    pendingFrame = null;
    tracks.fill(null);
    return emptyFrame();
  }
  function update(result, {width=4, height=3, timestamp, notesAllocated=true} = {}) {
    if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) return reset();
    const time = Number.isFinite(timestamp) ? timestamp : performance.now();
    expireMissing(time);
    pendingFrame = null;
    const sides = result?.handedness ?? result?.handednesses;
    const candidates = (Array.isArray(result?.landmarks) ? result.landmarks.slice(0, 2) : [])
      .map((hand, i) => observation(hand, sides?.[i]?.[0], width / height, mirror, needsFingers)).filter(Boolean);
    const observed = candidates.filter(hand => !hand.framingHint);
    if (roles.length === 2 && observed.length === 2) {
      const [a, b] = observed;
      const distinct = a.identity && b.identity && a.identity !== b.identity;
      if (!distinct && Math.hypot(a.x - b.x, a.y - b.y) < 0.11) {
        const frame = reset();
        frame.ambiguous = true;
        return frame;
      }
      if (a.identity && a.identity === b.identity) { a.identity = null; b.identity = null; }
    }
    stabilizeHandedness(observed,tracks,time,width/height,noteGapMS);
    const assigned = assignSlots(tracks, observed);
    const frame = emptyFrame();
    const rearticulate = [];
    const rejected = candidates.find(hand => hand.framingHint);
    if (rejected && observed.length < roles.length) frame.framingHint = rejected.framingHint;
    // Explicitly invalid / poorly framed observations still release immediately.
    const canBridge = noteGapMS > 0 && notesAllocated && Array.isArray(result?.landmarks) && result.landmarks.length === observed.length;
    for (let slot = 0; slot < assigned.length; slot++) {
      const hand = assigned[slot];
      let prior = tracks[slot];
      if (!hand) {
        const held = prior?.held;
        if (canBridge && held && time >= held.missingUntil-noteGapMS && time < held.missingUntil) {
          prior.wasMissing = true;
          prior.candidate = null; // Unobserved time cannot confirm a different finger count.
          frame.hands.push(held);
          for (const pitch of held.pitches) frame.pitches.push({slot,pitch});
          pendingFrame = frame;
        } else tracks[slot] = null;
        continue;
      }
      if (prior) {
        const knownPair = prior.identity && hand.identity;
        const limit = prior.wasMissing && !knownPair ? .16 : .48;
        if ((knownPair && prior.identity !== hand.identity) ||
            Math.hypot(prior.x - hand.x, prior.y - hand.y) > limit) prior = null;
      }
      const armed = hand.aperture >= 0.35 || Boolean(prior?.armed);
      const pinched = armed && (prior?.pinched ? hand.aperture < 0.35 : hand.aperture <= 0.18);
      // A folded middle finger sits closer to the thumb in one-finger chords;
      // its own narrower pinch gate lets that ordinary shape arm and release.
      const sustainArmed = hand.sustainAperture >= .24 || Boolean(prior?.sustainArmed);
      // The thumb-middle gesture must be distinct from thumb-index bend. A fist
      // cannot activate either same-hand chord effect, even during count debounce.
      const sustainPinched = sustainArmed && (hand.count > 0 || hand.middleRaised) &&
        (prior?.sustainPinched ? hand.sustainAperture < .24 : hand.sustainAperture <= .12) &&
        hand.sustainAperture + .06 < hand.aperture;
      const level = clamp((hand.y - 0.15) / 0.70);
      const position = level * (legend.lanes.length - 1);
      let degree = Math.round(position);
      // Use a 0.16-degree deadband around each boundary while pitch is sustained.
      if (prior?.pinched && pinched && Math.abs(position - prior.degree) <= 0.66) degree = prior.degree;
      const role = roles[slot];
      const counting = role === "fingerChord" || role === "multiHelper" || role === "helper";
      const effectPinched = counting ? pinched && !sustainPinched && (hand.count > 0 || hand.indexRaised) : pinched;
      const chordFrozen = role === "fingerChord" && prior?.stableCount > 0 &&
        ((effectPinched && (chordGestures[slot].has("pinchSlide") || chordGestures[slot].has("indexPinch"))) ||
         (sustainPinched && chordGestures[slot].has("middlePinch")));
      // Pinching an effect changes the visible finger count. Keep the chosen
      // chord until that gesture ends, then debounce a fresh chord shape.
      const countState = !counting ? {} : chordFrozen
        ? {candidate:null,since:time,stableCount:prior.stableCount}
        : stableCount(hand, prior?.chordFrozen ? {...prior,candidate:null} : prior, time, fingerDebounceMS, fingerStableFrames);
      const selected = countState.stableCount > 0 ? legend.fingers[countState.stableCount - 1] : null;
      const fist = countState.stableCount === 0 && hand.count === 0 && !effectPinched && !sustainPinched;
      const lane = legend.lanes[degree];
      let pitches = [];
      if (role === "fingerChord") pitches = selected?.pitches ?? [];
      if (pinched && role === "chord") pitches = lane.pitches;
      if (pinched && role === "note" && lane.pitch <= 127) pitches = [lane.pitch];
      if (!legato && (role === "fingerChord" || role === "chord") && pitches.length && prior?.pitches?.length &&
          (pitches.length !== prior.pitches.length || pitches.some(pitch=>!prior.pitches.includes(pitch)))) {
        for (const pitch of pitches) if (prior.pitches.includes(pitch)) rearticulate.push({slot,pitch});
      }
      const value = role === "helper" ? level : null;
      const trackID = prior?.trackID ?? nextTrackID++;
      // No coordinates or skeleton are reported while the detector cannot see the hand.
      const held = noteGapMS > 0 && pitches.length ? {slot,role,pitches,identity:hand.identity,trackID,
        expression:level,filter:hand.filter,missingUntil:time+noteGapMS} : null;
      tracks[slot] = {x:hand.x, y:hand.y, identity:hand.identity || prior?.identity || null, trackID,role,
        landmarks:hand.landmarks,palmSize:hand.palmSize,palmFacing:hand.palmFacing,
        correctedSide:hand.correctedSide || (!hand.identity && prior?.correctedSide),
        sideConfirmedAt:hand.identity && !hand.correctedSide ? time : prior?.sideConfirmedAt,
        armed,pinched,sustainArmed,sustainPinched,chordFrozen,degree,pitches,held,...countState};
      frame.hands.push({slot, role, x:hand.x, y:hand.y, identity:hand.identity, trackID, pinched:effectPinched,
        sustainPinched,chordFrozen,fist,armed,pitches,value,landmarks:hand.landmarks,
        timestamp:time,aperture:hand.aperture,
        degree, pitchLabel:lane.label, count:hand.count, stableCount:countState.stableCount ?? null,
        chordLabel:role === "fingerChord" ? selected?.label ?? "" : lane.chordLabel, expression:level, filter:hand.filter, proximity:hand.proximity});
      for (const pitch of pitches) frame.pitches.push({slot, pitch});
      if (value !== null) frame.helpers.push({slot, value});
    }
    const attacks = rearticulate.filter(candidate=>!frame.pitches.some(note=>
      note.slot !== candidate.slot && note.pitch === candidate.pitch)).map(note=>note.pitch);
    if (attacks.length) frame.rearticulatePitches=[...new Set(attacks)];
    return frame;
  }
  // Change the next chord's articulation without discarding a tracked hand
  // or replaying the currently stable gesture.
  function setLegato(enabled) {legato=Boolean(enabled);}
  return {update, reset, expireMissing, setChordSlots, setLegato};
}

// Paired clients can address only host-advertised logical keys and Helper lanes.
// Return slot observations; the established browser transport maps them to permitted targets.
export function createPairedGestureMapper(hands, role, keyCount) {
  if (![1,2].includes(hands) || !["helper","notes","synth"].includes(role) ||
      !Number.isInteger(keyCount) || keyCount < 1 || keyCount > 8) throw new RangeError("Invalid paired camera mapping");
  const layout = role === "helper" ? (hands === 2 ? "twoHelpers" : "helper") : (hands === 2 ? "twoNotes" : "note");
  // The paired camera samples at up to 18 Hz. One missing inference on a 24 fps
  // feed can span two 83 ms sampling intervals, even with fresh video throughout.
  const mapper = createGestureMapper({layout, mirror:false, noteGapMS:200});
  function surface(frame) {
    const slots = Array(hands).fill(null);
    let nextNoteExpiry = Infinity;
    for (const hand of frame.hands) {
      if (role !== "helper" && !hand.pitches.length) continue;
      if (hand.missingUntil != null) nextNoteExpiry = Math.min(nextNoteExpiry,hand.missingUntil);
      const height = hand.expression;
      const degree = scales.major.steps.indexOf(hand.pitches[0] - 60);
      const key = role === "helper" ? 0 : Math.round((degree < 0 ? 7 : degree) * (keyCount-1)/7);
      slots[hand.slot] = {height,key};
    }
    return {hands:slots, ready:true, landmarks:frame.hands.filter(hand=>hand.missingUntil==null),
      nextNoteExpiry, ambiguous:frame.ambiguous, framingHint:frame.framingHint};
  }
  const map = (result,dimensions) => surface(mapper.update(result,dimensions));
  map.reset = () => surface(mapper.reset());
  map.expireMissing = now => {
    const frame = mapper.expireMissing(now);
    return frame && surface(frame);
  };
  return map;
}

// Isolate inference from the paired transport's main-thread ACK and release deadlines.
export function createPairedHandDetector(numHands) {
  const worker = new Worker(new URL("./paired-hands-worker.2f58e03c2de360fd69010d7c845f6ea7c6aa555d.js", import.meta.url));
  let resolveReady, rejectReady, pending, closed=false;
  const ready = new Promise((resolve,reject) => { resolveReady=resolve; rejectReady=reject; });
  function close() {
    if (closed) return;
    closed=true;
    worker.terminate();
    const error=new Error("Local hand worker stopped");
    rejectReady(error);
    if (pending) { pending.reject(error); pending=null; }
  }
  worker.onerror=close;
  worker.onmessageerror=close;
  worker.onmessage=({data}) => {
    if (closed) return;
    if (data.kind === "ready") resolveReady();
    else if (data.kind === "pose" && pending) { const {resolve}=pending;pending=null; resolve(data.result); }
    else close();
  };
  worker.postMessage({kind:"load", hands:numHands});
  return {ready,close,async detect(video,timestamp) {
    if (closed || pending) throw new Error("Hand worker unavailable");
    const bitmap = await createImageBitmap(video);
    if (closed) { bitmap.close(); throw new Error("Capture stopped"); }
    return new Promise((resolve,reject) => {
      pending={resolve,reject};
      try { worker.postMessage({kind:"frame", bitmap, timestamp},[bitmap]); }
      catch (error) { pending=null;bitmap.close();reject(error); }
    });
  }};
}
