import {studioScales, scaleAliases} from "./scale-catalog.mjs";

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
  helper:      {label:"Helper only", roles:["helper"]},
  twoNotes:    {label:"Two melodies", roles:["note", "note"]},
  noteHelper:  {label:"Melody + Helper", roles:["note", "helper"]},
  chordHelper: {label:"Chords + Helper", roles:["chord", "helper"]},
  twoHelpers:  {label:"Two Helpers", roles:["helper", "helper"]},
  fingerChords: {label:"Finger chords · 1–5", roles:["fingerChord"]},
  expressiveChords: {label:"Finger chords + Helpers · one hand", roles:["fingerChord"]},
  fingerChordHelper: {label:"Finger chords + Helper · two hands", roles:["fingerChord", "helper"]},
  multiHelper: {label:"Keyboard · multi-gesture Helper", roles:["multiHelper"]}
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

function chordPitches(root, scale, degree, intervals, degreeOffsets) {
  const base = degreePitch(root, scale, degree);
  if (base == null) return [];
  const pitches = intervals ? intervals.map(offset => base + offset)
                            : degreeOffsets.map(offset => degreePitch(root, scale, degree + offset));
  // A finite measurement can span more than one octave, or end well before one.
  const limit = scale.octavePeriodic ? 127 : Math.min(127, root + scale.steps.at(-1));
  return pitches.filter(pitch => pitch != null && pitch <= limit);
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

function fingerSlot(id, count, root, scale, firstDegree = 0) {
  const [number, shape] = id.split("/");
  const degree = firstDegree + Number(number) - 1;
  const pitch = degreePitch(root, scale, degree);
  if (pitch == null || pitch > 127) return {count, degree, label:pitch == null ? "Outside reference" : "Outside MIDI range", pitches:[]};
  const seventh = shape === "7" || ["maj7", "min7", "dom7"].includes(shape);
  const intervals = shape === "maj7" ? [0,4,7,11] : shape === "min7" ? [0,3,7,10] : chords[shape]?.intervals;
  const pitches = chordPitches(root, scale, degree, intervals, seventh ? [0,2,4,6] : [0,2,4]);
  return {count, degree, label:chordName(pitch, pitches, degree, pitches.length === 4), pitches};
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
  firstDegree=0, degreeCount=129} = {}) {
  if (!Object.hasOwn(scales, scale) || !Object.hasOwn(chords, chord) || !Number.isFinite(root) || root < 0 || root > 127 ||
      !Number.isInteger(firstDegree) || firstDegree < 0 || firstDegree > 128 ||
      !Number.isInteger(degreeCount) || degreeCount < 1 || degreeCount > 129 ||
      !Array.isArray(chordSlots) || chordSlots.length !== 5 || !chordSlots.every(slot => Object.hasOwn(chordSlotChoices, slot)))
    throw new RangeError("Invalid gesture legend");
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
    const pitch = degreePitch(root, tuning, degree);
    const pitches = chordPitches(root, tuning, degree, chords[chord].intervals, [0,2,4]);
    const minY = degree === lastDegree ? 0 : y - spacing / 2;
    const maxY = index === 0 ? 1 : y + spacing / 2;
    return {degree, y, minY, maxY, pitch, pitches, label:displayPitch(pitch),
      chordLabel:chordName(pitch, pitches, degree % tuning.steps.length, pitches.length === 4)};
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

function stableCount(hand, prior, time) {
  const continued = prior && prior.candidate === hand.count && time >= prior.since;
  const since = continued ? prior.since : time;
  // Require two observations and ~0.1 s of the same shape. Frame rate varies widely between devices.
  const stable = continued && time - since >= 100 ? hand.count : prior?.stableCount ?? null;
  return {candidate:hand.count, since, stableCount:stable};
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
  return {
    x:mirror ? 1 - palmX : palmX, y:1 - palmY, identity, landmarks,
    // Wrist-to-middle-knuckle length in image heights, independent of mirrored X and pixel aspect.
    proximity:clamp((palm - .06) / .18),
    count:needsFingers ? countFingers(landmarks, aspect, palm) : null,
    filter:needsFingers ? clamp(.5 + Math.atan2((mirror ? -1 : 1) * aspect * (landmarks[9].x - landmarks[0].x),
      landmarks[0].y - landmarks[9].y) / (Math.PI / 2)) : null,
    // Same aperture calculation as AirHandSample and AirPinchGate in NoSpeakerCore.
    aperture:clamp(distance(landmarks[4], landmarks[8]) / (1.5 * palm))
  };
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

export function createGestureMapper({layout="note", scale="major", root=60, mirror=true, chord="auto", swap=false,
  chordSlots=defaultFingerSlots, noteGapMS=0, firstDegree=0, degreeCount=129} = {}) {
  if (!Object.hasOwn(layouts, layout) || !Object.hasOwn(scales, scale) || !Object.hasOwn(chords, chord) ||
      !Number.isFinite(root) || root < 0 || root > 127 || !Number.isFinite(noteGapMS) || noteGapMS < 0 || noteGapMS > 250)
    throw new RangeError("Invalid gesture mapping");
  const roles = swap ? [...layouts[layout].roles].reverse() : layouts[layout].roles;
  const tracks = roles.map(() => null);
  const needsFingers = roles.includes("fingerChord") || roles.includes("multiHelper");
  const legend = getGestureLegend({scale, root, chord, chordSlots, firstDegree, degreeCount});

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
    const assigned = assignSlots(tracks, observed);
    const frame = emptyFrame();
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
      const level = clamp((hand.y - 0.15) / 0.70);
      const position = level * (legend.lanes.length - 1);
      let degree = Math.round(position);
      // Use a 0.16-degree deadband around each boundary while pitch is sustained.
      if (prior?.pinched && pinched && Math.abs(position - prior.degree) <= 0.66) degree = prior.degree;
      const role = roles[slot];
      const counting = role === "fingerChord" || role === "multiHelper";
      const countState = counting ? stableCount(hand, prior, time) : {};
      const selected = countState.stableCount > 0 ? legend.fingers[countState.stableCount - 1] : null;
      const lane = legend.lanes[degree];
      let pitches = [];
      if (role === "fingerChord") pitches = selected?.pitches ?? [];
      if (pinched && role === "chord") pitches = lane.pitches;
      if (pinched && role === "note" && lane.pitch <= 127) pitches = [lane.pitch];
      const value = role === "helper" ? level : null;
      // No coordinates or skeleton are reported while the detector cannot see the hand.
      const held = noteGapMS > 0 && pitches.length ? {slot,role,pitches,identity:hand.identity,
        expression:level,filter:hand.filter,missingUntil:time+noteGapMS} : null;
      tracks[slot] = {x:hand.x, y:hand.y, identity:hand.identity || prior?.identity || null, armed, pinched, degree, held, ...countState};
      frame.hands.push({slot, role, x:hand.x, y:hand.y, identity:hand.identity, pinched, armed, pitches, value, landmarks:hand.landmarks,
        degree, pitchLabel:lane.label, count:hand.count, stableCount:countState.stableCount ?? null,
        chordLabel:role === "fingerChord" ? selected?.label ?? "" : lane.chordLabel, expression:level, filter:hand.filter, proximity:hand.proximity});
      for (const pitch of pitches) frame.pitches.push({slot, pitch});
      if (value !== null) frame.helpers.push({slot, value});
    }
    return frame;
  }
  return {update, reset, expireMissing};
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
  const worker = new Worker(new URL("./paired-hands-worker.js", import.meta.url));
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
