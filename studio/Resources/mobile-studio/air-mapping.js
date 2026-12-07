// SPDX-License-Identifier: AGPL-3.0-or-later
export const AIR_TARGETS = Object.freeze(['note', 'expression', 'pitch', 'filter', 'vibrato', 'sustain', 'off']);

const sources = ['touch', 'motion', 'camera', 'depth'];
const modes = ['thereminMode', 'beam'];
const clamp = (value, low, high) => Math.min(high, Math.max(low, value));

function profileKey(mode, source) {
  return (source === 'depth' ? 'beam' : mode) + ':' + source;
}

function defaultMapping(mode, source) {
  if (source === 'touch') return mode === 'beam' ? {x:'off', y:'note'} : {x:'note', y:'expression'};
  if (source === 'depth' || mode === 'beam') return {x:'off', y:'off', z:'note'};
  return {x:'note', y:'expression', z:'off'};
}

function readMapping(saved, mode, source) {
  const mapping = defaultMapping(mode, source);
  const assigned = new Set();
  for (const axis of Object.keys(mapping)) {
    const value = saved?.[axis];
    const target = AIR_TARGETS.includes(value) ? value : mapping[axis];
    mapping[axis] = assigned.has(target) ? 'off' : target;
    if (target !== 'off') assigned.add(target);
  }
  return mapping;
}

/** Only materialize profiles the musician actually saved. This lets a camera
 * D-Beam adopt the XR layout on a phone without a supported depth sensor. */
export function normalizeAirProfiles(raw) {
  const result = {};
  for (const source of sources) {
    for (const mode of (source === 'depth' ? ['beam'] : modes)) {
      const key = profileKey(mode, source);
      const saved = raw?.[key];
      if (saved && typeof saved === 'object' && !Array.isArray(saved)) {
        result[key] = readMapping(saved, mode, source);
      }
    }
  }
  return result;
}

function savedProfile(profiles, mode, source) {
  const key = profileKey(mode, source);
  let saved = profiles?.[key];
  if (!saved && (source === 'depth' || (mode === 'beam' && source === 'camera'))) {
    saved = profiles?.[profileKey('beam', source === 'depth' ? 'camera' : 'depth')];
  }
  return saved;
}

export function airMapping(profiles, mode, source) {
  return readMapping(savedProfile(profiles, mode, source), mode, source);
}

export function airMirrors(profiles, mode, source) {
  const saved = savedProfile(profiles, mode, source);
  const mirrors = {x:saved?.x === true, y:saved?.y === true};
  if (source !== 'touch') mirrors.z = saved?.z === true;
  return mirrors;
}

export function normalizeAirMirrors(raw) {
  const profiles = {};
  for (const source of sources) {
    for (const mode of source === 'depth' ? ['beam'] : modes) {
      const key = profileKey(mode, source);
      if (raw?.[key] && typeof raw[key] === 'object' && !Array.isArray(raw[key])) {
        profiles[key] = airMirrors(raw, mode, source);
      }
    }
  }
  return profiles;
}

export function setAirMirror(profiles, mode, source, axis, mirrored) {
  if (!sources.includes(source) || !modes.includes(mode)) return profiles;
  const settings = airMirrors(profiles, mode, source);
  if (!Object.hasOwn(settings, axis) || typeof mirrored !== 'boolean') return profiles;
  return {...profiles, [profileKey(mode, source)]:{...settings, [axis]:mirrored}};
}

// Keep the camera overlay and measured XR distance in physical coordinates.
// Only the values driving the instrument and its axis meters change direction.
export function mirroredAirFrame(frame, mirrors) {
  const mapped = {...frame};
  for (const axis of ['x', 'y', 'z']) {
    if (mirrors[axis] && Number.isFinite(frame[axis])) mapped[axis] = 1 - clamp(frame[axis], 0, 1);
  }
  return mapped;
}

/** Selecting a target already in use swaps the assignments. A single axis
 * therefore owns each parameter, and swapping pitch and level takes one edit. */
export function assignAirAxis(profiles, mode, source, axis, target) {
  if (!sources.includes(source) || !modes.includes(mode) || !AIR_TARGETS.includes(target)) return profiles;
  const mapping = airMapping(profiles, mode, source);
  if (!Object.hasOwn(mapping, axis) || mapping[axis] === target) return profiles;
  if (target !== 'off') {
    const previous = Object.keys(mapping).find(key => mapping[key] === target);
    if (previous) mapping[previous] = mapping[axis];
  }
  mapping[axis] = target;
  return {...profiles, [profileKey(mode, source)]:mapping};
}

export function airNoteRange(raw, root=0) {
  const midi = n => Number.isInteger(n) && n>=0 && n<=127;
  if (midi(raw?.low) && midi(raw.high) && raw.low<=raw.high) return {low:raw.low,high:raw.high};
  const tonic=clamp(Number.isFinite(root)?root:0,0,11);
  return {low:48+tonic,high:72+tonic};
}

export function mapAirFrame(frame, mapping, root = 0, sensitivity = 1, selectedRange = null) {
  const tonic = clamp(Number.isFinite(root) ? root : 0, 0, 11);
  const gain = clamp(Number.isFinite(sensitivity) ? sensitivity : 1, .25, 2);
  const {low,high}=airNoteRange(selectedRange,tonic);
  let pitch = clamp(60 + tonic,low,high);
  let level = .78;
  const controls = {};
  for (const axis of ['x', 'y', 'z']) {
    if (frame.source === 'touch' && axis === 'z') continue;
    if (!Number.isFinite(frame[axis])) continue;
    const value = clamp(.5 + (clamp(frame[axis], 0, 1) - .5) * gain, 0, 1);
    switch (mapping[axis]) {
      case 'note': pitch = low + (high-low)*value; break;
      case 'expression': level = value; break;
      case 'pitch': controls.pitch = 2 * value - 1; break;
      case 'filter': case 'vibrato': case 'sustain': controls[mapping[axis]] = value; break;
    }
  }
  const bent=pitch + 2 * (controls.pitch ?? 0);
  return {pitch:selectedRange?clamp(bent,low,high):bent,level,controls};
}
