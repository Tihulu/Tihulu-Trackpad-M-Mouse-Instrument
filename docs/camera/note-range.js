// SPDX-License-Identifier: AGPL-3.0-or-later
// Bounds describe sounding pitches, so a microtonal pitch is compared before
// any external MIDI rounding. Null keeps the instrument's existing range.
export function normalizeNoteRange(value) {
  if (value == null) return null;
  if (typeof value !== 'object' || Array.isArray(value)) return undefined;
  const {low, high} = value;
  if (!Number.isInteger(low) || !Number.isInteger(high) || low < 0 || high > 127 || low > high) return undefined;
  return {low, high};
}

export function noteInRange(pitch, range) {
  return Number.isFinite(pitch) && pitch >= 0 && pitch <= 127 &&
    (!range || (pitch >= range.low && pitch <= range.high));
}

export function sameNoteRange(a, b) {
  return a == null && b == null || a != null && b != null && a.low === b.low && a.high === b.high;
}
