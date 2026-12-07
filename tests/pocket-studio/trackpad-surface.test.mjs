// SPDX-License-Identifier: AGPL-3.0-or-later
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {WORLD_SCALES, getScale} from '../../docs/shared/world-scales.js';
import {pitchAtX, trackpadLayout, vibratoDepth} from '../../docs/mobile-studio/trackpad.js';

test('frets keep exact fractional scale degrees including the closing tonic', () => {
  const scale = getScale('tr.rast');
  const layout = trackpadLayout({scale, root:7, octave:3});
  assert.deepEqual(layout.pitches, [...scale.steps.map(s => 55 + s), 67]);
  for (const [i, pitch] of layout.pitches.entries()) {
    assert.equal(pitchAtX(layout, (i + .01) / layout.pitches.length), pitch);
    assert.equal(pitchAtX(layout, (i + .99) / layout.pitches.length), pitch);
  }
  assert.equal(pitchAtX(layout, -1), 55);
  assert.equal(pitchAtX(layout, 1.1), 67);
});
test('a finite fragment ends at its last documented pitch', () => {
  const layout = trackpadLayout({scale:'ar.jins-sikah', root:0, octave:4});
  assert.deepEqual(layout.pitches, [60, 61.5, 63.5]);
  assert.equal(pitchAtX(layout, .65), 61.5);
  assert.equal(pitchAtX(layout, 1), 63.5);
});
test('fretless pitch travels continuously through the octave', () => {
  const layout = trackpadLayout({scale:'tr.rast', root:7, octave:3, mode:'fretless'});
  assert.equal(pitchAtX(layout, 0), 55);
  assert.equal(pitchAtX(layout, .125), 56.5);
  assert.equal(pitchAtX(layout, .876), 55 + 12 * .876);
  assert.equal(pitchAtX(layout, 1), 67);
});
test('every catalog scale stays ascending, playable and in MIDI range near its ceiling', () => {
  for (const scale of WORLD_SCALES) {
    const layout = trackpadLayout({scale, root:11, octave:8});
    assert.equal(layout.pitches[0], 119);
    assert.ok(layout.pitches.every((p, i) => p <= 127 && (i === 0 || p > layout.pitches[i - 1])));
  }
});

test('relative Y vibrato rejects jitter and opens only above each individual contact origin', () => {
  assert.equal(vibratoDepth(.68, .68), 0);
  assert.equal(vibratoDepth(.68, .673), 0);
  assert.equal(vibratoDepth(.68, .72), 0);
  assert.ok(Math.abs(vibratoDepth(.7, .7 - (.02 + 1 / 3) / 2) - .5) < 1e-12);
  assert.equal(vibratoDepth(.68, .32), 1);
  assert.equal(vibratoDepth(.25, .32), 0);
  assert.equal(vibratoDepth(.68, .68), 0);
});
