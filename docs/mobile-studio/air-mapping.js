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

export function airMapping(profiles, mode, source) {
  const key = profileKey(mode, source);
  let saved = profiles?.[key];
  if (!saved && (source === 'depth' || (mode === 'beam' && source === 'camera'))) {
    saved = profiles?.[profileKey('beam', source === 'depth' ? 'camera' : 'depth')];
  }
  return readMapping(saved, mode, source);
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

export function mapAirFrame(frame, mapping, root = 0, sensitivity = 1) {
  const tonic = clamp(Number.isFinite(root) ? root : 0, 0, 11);
  const gain = clamp(Number.isFinite(sensitivity) ? sensitivity : 1, .25, 2);
  let pitch = 60 + tonic;
  let level = .78;
  const controls = {};
  for (const axis of ['x', 'y', 'z']) {
    if (frame.source === 'touch' && axis === 'z') continue;
    if (!Number.isFinite(frame[axis])) continue;
    const value = clamp(.5 + (clamp(frame[axis], 0, 1) - .5) * gain, 0, 1);
    switch (mapping[axis]) {
      case 'note': pitch = 48 + tonic + 24 * value; break;
      case 'expression': level = value; break;
      case 'pitch': controls.pitch = 2 * value - 1; break;
      case 'filter': case 'vibrato': case 'sustain': controls[mapping[axis]] = value; break;
    }
  }
  return {pitch: pitch + 2 * (controls.pitch ?? 0), level, controls};
}
