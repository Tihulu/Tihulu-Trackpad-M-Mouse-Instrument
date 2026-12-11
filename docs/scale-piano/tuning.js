// SPDX-License-Identifier: AGPL-3.0-or-later
import {degreePitch} from '../shared/world-scales.js';
import {noteInRange} from '../mobile-studio/note-range.js';

export function familyOf(scale) {
  if (scale.id.startsWith('classical.')) return 'classical';
  if (scale.id.startsWith('jazz.')) return 'jazz';
  return 'world';
}

const mod = (n, d) => ((n % d) + d) % d;
export const isKey = n => Number.isInteger(n) && n >= 0 && n <= 127;

// Match PhysicalKeyboardScaleMap. Use the familiar chromatic keys whenever
// rounding assigns each degree a distinct key. Dense and finite maps advance
// one degree per physical semitone so that no pitch disappears in a collision.
export function keyboardMap(scale, tonic) {
  if (!isKey(tonic)) throw new RangeError('Invalid tonic');
  const slots = scale.steps.map(step => Math.round(step));
  const chromatic = scale.octavePeriodic && slots.every(s => s >= 0 && s < 12) && new Set(slots).size === slots.length;
  const period = scale.octavePeriodic ? (chromatic ? 12 : slots.length) : null;
  return {scale, tonic, chromatic, period, slots};
}

export function resolveKey(map, key, locked, edits = {}) {
  if (!isKey(key)) throw new RangeError('Invalid piano key');
  const interval = key - map.tonic;
  const relative = map.period ? mod(interval, map.period) : interval;
  let degree = interval;
  if (map.chromatic) {
    const i = map.slots.indexOf(relative);
    degree = i >= 0 ? Math.floor(interval / 12) * map.slots.length + i : null;
  }
  const tuned = degree === null ? null : degreePitch(map.scale, degree, map.tonic);
  const anchor = tuned === null ? key : Math.round(tuned);
  const originalCents = tuned === null ? 0 : (tuned - anchor) * 100;
  const repeated = map.period ? edits.degrees?.[relative] : null;
  const local = edits.keys?.[key];
  const cents = local?.cents ?? repeated?.cents ?? originalCents;
  const permission = local?.enabled ?? repeated?.enabled;
  const mappedPitch = cents === originalCents && tuned !== null ? tuned : anchor + cents / 100;
  const enabled = (permission ?? (!locked || tuned !== null)) && mappedPitch >= 0 && mappedPitch <= 127;
  return {key, relative, anchor, cents, originalCents, member:tuned !== null, enabled,
    pitch:enabled ? mappedPitch : null, edited:Boolean(repeated || local)};
}

// The panel limits sounding pitches. Dense, finite and edited tunings can
// put them on distant physical keys, even in a non-monotonic order.
export function physicalKeyRange(map, locked, edits, range) {
  if (!range) return null;
  let low, high;
  for (let key=0;key<=127;key++) {
    const note=resolveKey(map,key,locked,edits);
    if (!noteInRange(note.pitch,range)) continue;
    low ??= key;
    high=key;
  }
  // Keep a muted keyboard available for editing if nothing can sound.
  return low === undefined ? range : {low,high};
}

// Stack thirds by scale degree, keeping disabled keys in their original slots.
// Do not turn a muted third into the next degree or wrap a finite scale.
export function scaleTriads(map, edits, start, range) {
  const bounds=physicalKeyRange(map,true,edits,range);
  const degrees=[];
  for(let key=bounds?.low ?? start;key<=(bounds?.high ?? 127);key++){
    const note=resolveKey(map,key,true,edits);
    if(note.member)degrees.push(note);
  }
  const tonic=range ? -1 : degrees.findIndex(n=>n.relative===0);
  const first=tonic>=0 && tonic+4<degrees.length ? tonic : 0;
  // A distant retuned key may precede the first complete in-range chord.
  // Search the bounded span, keeping one playable voicing per scale degree.
  const limit=range ? degrees.length : first+map.slots.length;
  const chords=new Map();
  for(let i=first;i<limit && i+4<degrees.length;i++){
    const root=degrees[i].relative;
    if(chords.has(root))continue;
    const pitches=[0,2,4].map(offset=>degrees[i+offset].pitch);
    if(pitches.every(n=>noteInRange(n,range)))chords.set(root,pitches);
  }
  return [...chords.values()];
}

// Properties are independent: unlocking a note never rounds a catalogue
// offset. A repeated edit also replaces older exceptions to that property.
export function editKey(map, key, edits, scope, changes) {
  if (!isKey(key) || !['one','repeat'].includes(scope)) throw new RangeError('Invalid key edit');
  if (scope === 'repeat' && !map.period) throw new Error('This tuning has a finite span');
  const relative = map.period ? mod(key - map.tonic, map.period) : key - map.tonic;
  const table = scope === 'repeat' ? (edits.degrees ??= {}) : (edits.keys ??= {});
  const index = scope === 'repeat' ? relative : key;
  const patch = {...table[index]};
  for (const [name,value] of Object.entries(changes)) {
    if (!['cents','enabled'].includes(name)) throw new TypeError('Unknown key setting');
    if (value === null) delete patch[name];
    else {
      if (name === 'cents' && (!Number.isFinite(value) || Math.abs(value) > 1200)) throw new RangeError('Use −1200…1200 cents');
      if (name === 'enabled' && typeof value !== 'boolean') throw new TypeError('Invalid key permission');
      patch[name] = value;
    }
    if (scope === 'repeat') for (const [k,v] of Object.entries(edits.keys ?? {})) {
      if (mod(Number(k) - map.tonic, map.period) !== relative) continue;
      delete v[name];
      if (!Object.keys(v).length) delete edits.keys[k];
    }
  }
  if (Object.keys(patch).length) table[index] = patch;
  else delete table[index];
}

export function cleanEdits(raw) {
  const clean = {degrees:{},keys:{}};
  for (const name of ['degrees','keys']) for (const [key, edit] of Object.entries(raw?.[name] ?? {})) {
    if (!isKey(Number(key)) || !edit || typeof edit !== 'object') continue;
    const patch = {};
    if (Number.isFinite(edit.cents) && Math.abs(edit.cents) <= 1200) patch.cents = edit.cents;
    if (typeof edit.enabled === 'boolean') patch.enabled = edit.enabled;
    if (Object.keys(patch).length) clean[name][key] = patch;
  }
  return clean;
}
