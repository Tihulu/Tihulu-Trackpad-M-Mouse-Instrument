// SPDX-License-Identifier: AGPL-3.0-or-later
import {readOrder} from '../camera/song-sets.mjs';
import {getScale} from '../shared/world-scales.js';

// Some written cues round a repeating fraction to three decimal cents.
// Match within 0.01 cent, leaving distinct comma variants on the same key.
function matchesDegree(pitch, degree) {
  const distance = pitch - degree;
  return Math.abs(distance - 12 * Math.round(distance / 12)) < .0001;
}

export function songNotes(song) {
  const scale = getScale(song.scaleId), root = song.tonicMidi % 12;
  // The full preset includes written melody cues and later imported chords.
  // Empty scope ignores saved queues. Unused palette slots should stay silent.
  const {rows, palette} = readOrder(song, 16, '');
  const extras = new Set(), extraCents = {};
  for (const index of new Set(rows.map(([slot]) => slot))) {
    for (const {midi, cents} of palette[index].notes) {
      const pitch = midi + cents / 100;
      if (scale.steps.some(step => matchesDegree(pitch, root + step))) continue;
      const key = Math.round(pitch), pc = key % 12;
      if (extras.has(pc)) continue;
      extras.add(pc);
      // Preserve the cue's precision even when it was written against another key.
      const offset = cents + (midi - key) * 100;
      if (offset) extraCents[pc] = offset;
    }
  }
  return {scale, root, extraNotes:[...extras].sort((a,b) => a-b), extraCents};
}
