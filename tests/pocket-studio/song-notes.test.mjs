// SPDX-License-Identifier: AGPL-3.0-or-later
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readOrder} from '../../docs/camera/song-sets.mjs';
import {SONG_REPERTOIRE} from '../../docs/mobile-studio/pad-library.js';
import {songNotes} from '../../docs/mobile-studio/song-notes.js';
import {trackpadLayout} from '../../docs/mobile-studio/trackpad.js';
import {restoreSongSettings,songProfile,trackpadProfile,useSongNotes} from '../../docs/mobile-studio/trackpad-songs.js';
import {getScale} from '../../docs/shared/world-scales.js';
import {makeImportedSong, parseSongText} from '../../docs/shared/song-import-core.mjs';

const notes = id => songNotes(SONG_REPERTOIRE.find(song => song.id === id));

test('Creep opens G major and one E-flat for both B/F# and Cm/G', () => {
  const creep = notes('radiohead-creep');
  assert.deepEqual(creep, {scale:getScale('major'), root:7, extraNotes:[3], extraCents:{}});
  assert.deepEqual(trackpadLayout(creep).pitches, [67,69,71,72,74,75,76,78,79]);
  assert.deepEqual(notes('daft-punk-veridis-quo').extraNotes, []);
});

test('the played arrangement excludes unused backup chords and retains written cues', () => {
  assert.deepEqual(notes('baris-manco-gulpembe').extraNotes, []);
  assert.deepEqual(notes('jazz-all-of-me').extraNotes, [1,6,8]);
  const ussak = notes('repertoire-tr.ussak');
  assert.deepEqual(ussak.extraNotes, [11]);
  assert.deepEqual(ussak.extraCents, {11:-41.50943396});
  const pitches = trackpadLayout(ussak).pitches;
  assert.ok(pitches.includes(71 - 41.50943396/100));
  assert.ok(pitches.includes(69 + ussak.scale.steps[1]));
  assert.deepEqual(notes('repertoire-ir.segah').extraCents, {11:-50});
  assert.deepEqual(notes('repertoire-tr.suzidil').extraCents, {0:-7.54716981,5:-9.43396226});
  for (const id of ['repertoire-byz.first','repertoire-byz.grave','ayriliq','ah-bir-atas-ver']) {
    assert.deepEqual(notes(id).extraNotes, [], id);
  }
});

test('a chromatic chord on the next imported page follows capo and transpose across banks', () => {
  const parsed = parseSongText('C G Am F Dm C G Am F Dm C G Am F Dm C G Am F Dm Fm');
  for (const bank of [0,1]) {
    const song = makeImportedSong(parsed, {bank, capo:2, transpose:-1, scaleId:'classical.Major'});
    assert.deepEqual(songNotes(song), {root:1, scale:getScale('major'), extraNotes:[9], extraCents:{}});
  }
});

test('all factory arrangement pitches are represented by the source scale and extra notes', () => {
  for (const song of SONG_REPERTOIRE) {
    const score=songNotes(song);
    const {scale, root, extraNotes, extraCents} = score;
    assert.equal(scale, getScale(song.scaleId));
    assert.equal(root, song.tonicMidi % 12);
    assert.deepEqual(extraNotes, [...new Set(extraNotes)].sort((a,b) => a-b));
    const available = trackpadLayout({...score,score}).pitches;
    for (const pc of extraNotes) {
      assert.ok(Number.isInteger(pc) && pc >= 0 && pc < 12);
      const offset = extraCents[pc] ?? 0;
      assert.ok(Math.abs(offset) <= 50);
    }
    const {rows, palette} = readOrder(song, 16, '');
    for (const [index] of rows) {
      for (const {midi, cents} of palette[index].notes) {
        const pitch = midi + cents / 100;
        assert.ok(available.some(value => {
          const distance = Math.abs(pitch-value) % 12;
          return Math.min(distance, 12-distance) < .0001;
        }),
          song.id + ' missing ' + pitch);
      }
    }
  }
});

test('finite song layouts cover the whole reference without overriding an explicit range',()=>{
  const score=notes('repertoire-americas.bolivia-m0045');
  const config={...score,score};
  const {pitches,tonic,top}=trackpadLayout(config);
  assert.equal(top-tonic,24);
  assert.ok(pitches.some(note=>Math.abs(note-tonic-13.82)<.001));
  const range=trackpadLayout({...config,noteRange:{low:tonic,high:tonic+12}});
  assert.ok(range.pitches.every(pitch=>pitch<=tonic+12));
  assert.equal(trackpadLayout(score).top,tonic+12,'free mode remains unchanged');
});

test('song sessions preserve zero-cent overrides, removed extras and isolated free notes',()=>{
  const song=SONG_REPERTOIRE.find(row=>row.id==='repertoire-tr.ussak');
  const free={root:7,scale:'classical.Major',extrasByScale:{'classical.Major@7':[1]}};
  const prefs={...free,...restoreSongSettings({})};
  useSongNotes(prefs,song,{tuning:{1:-10},extraCents:{11:0}});
  const saved=JSON.parse(JSON.stringify(prefs));
  const restored={...free,...restoreSongSettings(saved)};
  const {score}=trackpadProfile(restored);
  assert.deepEqual(score.tuning,{1:-10});
  assert.deepEqual(score.extraCents,{11:0});
  assert.deepEqual(score.originalCents,{11:-41.50943396});
  useSongNotes(restored,song,{extraNotes:[]});
  assert.deepEqual(songProfile(restoreSongSettings(restored),song).extraNotes,[]);
  useSongNotes(restored,song,{});
  assert.deepEqual(trackpadProfile(restored).score.extraNotes,[11]);
  assert.deepEqual(restored.songEdits,{});
  useSongNotes(restored,null);
  assert.equal(trackpadProfile(restored).root,7);
  assert.deepEqual(trackpadProfile(restored).extrasByScale,free.extrasByScale);
  assert.equal(restoreSongSettings({songId:'imported-deleted'}).songId,'');
});
