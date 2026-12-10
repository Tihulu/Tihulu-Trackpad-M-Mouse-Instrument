// SPDX-License-Identifier: AGPL-3.0-or-later
import test from 'node:test';
import assert from 'node:assert/strict';
import {SONG_REPERTOIRE} from '../../docs/camera/song-repertoire.mjs';
import {getScale} from '../../docs/shared/world-scales.js';
import {matchesSongSearch} from '../../docs/shared/song-search.mjs';
import {keyboardMap, resolveKey} from '../../docs/scale-piano/tuning.js';
import {applyRepertoire} from '../../docs/gamepad-studio/song-presets.js';
import {createPlayer, sanitizePlayer} from '../../docs/gamepad-studio/core.js';
import {songBank, chordBank} from '../../docs/mobile-studio/pad-library.js';

// Derived pitch-class facts, not a copied melody. The pinned TXT's La4 is 305
// komas. Do5#4 is 322 and Sol4#4 is 300; '#4' means four komas, not 100 cents.
// https://github.com/MTG/SymbTr/blob/246bbe362ef17cf9d200b5296e06473f29768be3/txt/buselik--turku--semai--fikrimden_geceler--.txt
const sourceSteps = [0, 9, 13, 17, 22, 31, 35, 44, 48];
const sourceKeys = [57, 59, 60, 61, 62, 64, 65, 67, 68];
const sourceOffsets = [0, 3.7735849056603774, -5.660377358490566,
  -15.09433962264151, -1.8867924528301887, 1.8867924528301887,
  -7.547169811320755, -3.7735849056603774, -13.20754716981132];
const scaleID = 'az.ayriliq-symbtr53';
const bankSteps = [[0, 31], [0, 13, 31], [22, 53], [31, 48, 62], [0, 17, 31]];
const expectedBank = bankSteps.map(steps => steps.map(step => 57 + step * 12 / 53));
const song = id => {
  const found = SONG_REPERTOIRE.find(item => item.id === id);
  assert.ok(found, `Missing Ayrılıq preset: ${id}`);
  return found;
};
const near = (actual, expected, message) => assert.ok(Math.abs(actual - expected) < 1e-8,
  `${message}: ${actual} != ${expected}`);
const chordPitches = item => item.chords.map(chord => chord.notes.map(note => note.midi + note.cents / 100));
function exactBank(actual) {
  assert.equal(actual.length, expectedBank.length);
  for (const [pad, pitches] of actual.entries()) {
    assert.equal(pitches.length, expectedBank[pad].length, `Pad ${pad + 1} voices`);
    pitches.forEach((pitch, voice) => near(pitch, expectedBank[pad][voice], `Pad ${pad + 1}, voice ${voice + 1}`));
  }
}

test('Ayrılıq source collection retains nine exact pitch classes and both contextual sharps', () => {
  const scale = getScale(scaleID);
  assert.equal(scale.equalDivisions, 53);
  assert.equal(scale.steps.length, 9);
  scale.steps.forEach((step, index) => near(step, sourceSteps[index] * 12 / 53, `Degree ${index}`));
  assert.deepEqual(scale.steps.map(Math.round), [0, 2, 3, 4, 5, 7, 8, 10, 11]);
  assert.match(scale.source, /246bbe362ef17cf9d200b5296e06473f29768be3\/txt\/buselik--turku--semai--fikrimden_geceler--\.txt/);
});

test('physical Piano keys use source-derived cent offsets, including natural and raised C and G', () => {
  const map = keyboardMap(getScale(scaleID), 57);
  for (const [index, key] of sourceKeys.entries()) {
    const mapped = resolveKey(map, key, true);
    assert.equal(mapped.enabled, true);
    near(mapped.cents, sourceOffsets[index], `MIDI ${key} cents`);
    near(mapped.pitch, key + sourceOffsets[index] / 100, `MIDI ${key} pitch`);
    near(resolveKey(map, key + 12, true).cents, sourceOffsets[index], `MIDI ${key + 12} cents`);
  }
  assert.equal(resolveKey(map, 66, true).enabled, false, 'F sharp is not present in the score');
});

test('ordinary Ayrılıq loads the source tuning and retains the old score-preset id', () => {
  const main = song('ayriliq'), legacy = song('ayriliq-buselik-score53');
  for (const item of [main, legacy]) {
    assert.equal(item.scaleId, scaleID);
    assert.equal(item.tonicMidi, 57);
    assert.equal(item.bpm, 132);
    assert.equal(item.tempoKind, 'score');
    assert.match(item.meter, /3\/4/);
    exactBank(chordPitches(item));
  }
  assert.deepEqual(chordPitches(main), chordPitches(legacy), 'Old saved score id retains its individual pitches');
  assert.match(main.title, /53-EDO/);
  assert.match(main.description.en, /ARANAĞME/);
  assert.match(main.description.en, /SAZ/);
  assert.match(main.description.en, /vocal|sung/i);
});

test('12-TET comparison is explicit and independently searchable, without overriding the main preset', () => {
  const comparison = song('ayriliq-bayati-shiraz-12tet');
  assert.equal(comparison.scaleId, 'az.bayati-shiraz');
  assert.match(comparison.title, /12-TET/);
  assert.ok(comparison.chords.flatMap(chord => chord.notes).every(note => note.cents === 0));
  assert.ok(song('ayriliq').chords.flatMap(chord => chord.notes).some(note => Math.abs(note.cents) > 10));
  for (const id of ['ayriliq', 'ayriliq-buselik-score53', comparison.id]) {
    assert.equal(matchesSongSearch(song(id), 'ayrilik'), true, id);
  }
});

test('Pocket and Gamepad persist the exact source bank through their real sanitizers', () => {
  const main = song('ayriliq');
  const pocket = chordBank(JSON.parse(JSON.stringify(songBank(main))));
  assert.equal(pocket.scale, scaleID);
  const expected=[expectedBank[1],expectedBank[1],[57+22*12/53],expectedBank[1],expectedBank[3]];
  const checkOpening=actual=>actual.forEach((notes,i)=>{
    assert.equal(notes.length,expected[i].length);
    notes.forEach((n,j)=>near(n,expected[i][j],'arranged pitch'));
  });
  checkOpening(Array.from({length:5}, (_, i) => pocket.pads[i].notes));
  const gamepad = sanitizePlayer(JSON.parse(JSON.stringify(applyRepertoire(createPlayer(0), main))), 0);
  assert.equal(gamepad.worldBank.scale, scaleID);
  checkOpening(Array.from({length:5}, (_, i) => gamepad.buttons[i].notes ?? [gamepad.buttons[i].note]));
});
