import test from "node:test";
import assert from "node:assert/strict";
import {SONG_REPERTOIRE, repertoireForScale} from "../Resources/gesture-player/song-repertoire.mjs";
import {studioScales} from "../Resources/gesture-player/scale-catalog.mjs";
import {getGestureLegend} from "../Resources/gesture-player/music.mjs";

test("every song offers a source, localized playing cues and five independently playable assignments", () => {
  assert.equal(new Set(SONG_REPERTOIRE.map(song => song.id)).size, SONG_REPERTOIRE.length);
  assert.deepEqual(new Set(SONG_REPERTOIRE.map(song => song.category)), new Set(["turkish", "world", "jazz", "experimental"]));
  for (const song of SONG_REPERTOIRE) {
    const scale = studioScales[song.scaleId];
    assert.ok(scale, song.id);
    assert.ok(song.tradition && ["song", "arrangement", "study"].includes(song.kind), song.id);
    assert.equal(song.root, ["C","C♯","D","E♭","E","F","F♯","G","A♭","A","B♭","B"][song.tonicMidi % 12]);
    assert.ok(song.description.en && song.description.tr && song.source.label);
    assert.equal(new URL(song.source.url).protocol, "https:");
    assert.equal(song.chords.length, 5);
    const slots = song.chords.map(chord => ({name: chord.label, notes: chord.notes}));
    const legend = getGestureLegend({root: song.tonicMidi, scale: song.scaleId, chordSlots: slots});
    const upper = getGestureLegend({root: song.tonicMidi, scale: song.scaleId,
      chordSlots: slots.map(slot => ({...slot, octaveOffset: 1}))});
    for (let i = 0; i < slots.length; i++) {
      const pitches = slots[i].notes.map(({midi, cents}) => midi + cents / 100);
      assert.deepEqual(legend.fingers[i].pitches, pitches);
      assert.deepEqual(upper.fingers[i].pitches, pitches.map(pitch => pitch + 12));
      assert.equal(legend.fingers[i].label, slots[i].name);
      for (const {midi, cents} of slots[i].notes) {
        assert.ok(Number.isInteger(midi) && midi >= 0 && midi <= 127, song.id);
        assert.ok(Number.isFinite(cents) && Math.abs(cents) <= 50.000001, song.id);
        // Western accompaniments can include secondary dominants and other
        // harmony outside a melodic scale. Stored concert notes must remain exact.
        if (song.kind === "song" && song.category !== "turkish") {
          assert.equal(cents, 0);
          continue;
        }
        const interval = midi + cents / 100 - song.tonicMidi;
        const matches = scale.steps.some(step => {
          const difference = interval - step;
          const octaves = scale.octavePeriodic ? Math.round(difference / 12) : 0;
          return Math.abs(difference - 12 * octaves) < 1e-9;
        });
        assert.ok(matches, song.id + " MIDI " + midi + " cents " + cents);
      }
    }
  }
});

test("Nihavend and Rast preserve distinct thirds above the same G tonic", () => {
  const third = id => SONG_REPERTOIRE.find(song => song.id === id).chords[2].notes[1];
  assert.deepEqual(third("kimseye-etmem-sikayet"), {midi: 58, cents: 13 * 1200 / 53 - 300});
  assert.deepEqual(third("yine-bir-gulnihal"), {midi: 59, cents: 17 * 1200 / 53 - 400});
});

test("every non-classical catalog tuning has a sourced and playable repertoire entry", () => {
  for (const [id, scale] of Object.entries(studioScales)) {
    if (id.startsWith("classical.")) continue;
    const rows = repertoireForScale(id);
    assert.ok(rows.length, id);
    for (const row of rows) {
      assert.equal(row.scaleId, id);
      assert.equal(row.tradition, scale.group);
      assert.equal(row.chords.length, 5);
    }
  }
  assert.deepEqual(repertoireForScale("rast53"), repertoireForScale("tr.rast"));
  assert.deepEqual(repertoireForScale("unknown"), []);
});

test("a Rast/G Nihavend chord bank keeps every voice when switching 53-EDO and AEU", () => {
  const original = repertoireForScale("tr.nihavend-song53")[0];
  const ratios = repertoireForScale("tr.nihavend-song-aeu")[0];
  assert.equal(original.tonicMidi, 55);
  assert.equal(ratios.tonicMidi, 55);
  assert.deepEqual(ratios.chords.map(chord => chord.notes.map(n => n.midi)),
    original.chords.map(chord => chord.notes.map(n => n.midi)));
  assert.notEqual(ratios.chords[2].notes[1].cents, original.chords[2].notes[1].cents);
});

test("both languages distinguish every picker title within each tradition", () => {
  for (const locale of ["en", "tr"]) {
    const names = new Set();
    for (const entry of SONG_REPERTOIRE) {
      const title = locale === "tr" ? entry.titleTR || entry.title : entry.title;
      const key = JSON.stringify([entry.tradition, title]);
      assert.ok(!names.has(key), locale + " duplicate title: " + title);
      names.add(key);
    }
  }
});
