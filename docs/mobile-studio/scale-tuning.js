// SPDX-License-Identifier: AGPL-3.0-or-later
import {getScale} from '../shared/world-scales.js';
import {bankKey} from './pad-bank.js';

export const COMMA_CENTS = 1200 / 53;

// Always use the original degree as the reference, even after an edit has
// moved the sounding pitch more than half a semitone from that key.
export function degreeCents(scale, index) {
  const step = scale.steps[index];
  return (step - Math.round(step)) * 100;
}

function evaluate(scale, edits = {}) {
  if (!scale?.steps?.length || !edits || typeof edits !== 'object' || Array.isArray(edits)) {
    return {error:'range'};
  }
  const steps = scale.steps.slice(), changes = {};
  for (const [key, cents] of Object.entries(edits)) {
    const index = Number(key);
    if (!Number.isInteger(index) || index < 0 || index >= steps.length || String(index) !== key ||
        !Number.isFinite(cents) || Math.abs(cents) > 100) return {error:'range'};
    const original = degreeCents(scale, index);
    // An untouched numeric field displays two decimals. Do not quantize
    // exact catalog ratios just because the user saved another degree.
    if (cents === original || cents === Number(original.toFixed(2))) continue;
    changes[index] = cents;
    steps[index] = Math.round(scale.steps[index]) + cents / 100;
  }

  // Compare the resulting scale as a whole. Tiny floating-point differences
  // between equivalent pitches must not produce two frets for one sound.
  const epsilon = 1e-10;
  for (let i = 1; i < steps.length; i++) {
    if (steps[i] - steps[i-1] <= epsilon) return {error:'order'};
  }
  if (scale.octavePeriodic && steps[0] + 12 - steps.at(-1) <= epsilon) return {error:'order'};
  return {error:'', steps, changes};
}

export function tuningError(scale, edits) {
  return evaluate(scale, edits).error;
}

export function cleanTuning(scale, edits) {
  return evaluate(scale, edits).changes ?? {};
}

export function tunedScale(scale, edits) {
  if (!edits) return scale;
  const {steps, changes} = evaluate(scale, edits);
  return changes && Object.keys(changes).length ? {...scale, steps} : scale;
}

export function restoreTunings(raw) {
  const saved = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return saved;
  for (const [key, edits] of Object.entries(raw)) {
    const match = /^([^@]+)@(1[01]|[0-9])$/.exec(key);
    const scale = match && getScale(match[1]);
    if (!scale) continue;
    const changes = cleanTuning(scale, edits);
    if (Object.keys(changes).length) saved[bankKey(scale, match[2])] = changes;
  }
  return saved;
}
