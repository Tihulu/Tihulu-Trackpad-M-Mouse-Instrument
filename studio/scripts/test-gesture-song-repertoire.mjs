import test from "node:test";
import assert from "node:assert/strict";
import {SONG_REPERTOIRE, repertoireForScale, songTempoLabel} from "../Resources/gesture-player/song-repertoire.mjs";
import {studioScales} from "../Resources/gesture-player/scale-catalog.mjs";
import {getGestureLegend} from "../Resources/gesture-player/music.mjs";

test("every song offers a source, localized playing cues and five independently playable assignments", () => {
  assert.equal(new Set(SONG_REPERTOIRE.map(song => song.id)).size, SONG_REPERTOIRE.length);
  assert.deepEqual(new Set(SONG_REPERTOIRE.map(song => song.category)), new Set(["turkish", "world", "jazz", "experimental", "popular"]));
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

test("every factory bank supplies its tempo and identifies the basis for the setting", () => {
  for (const song of SONG_REPERTOIRE) {
    assert.ok(Number.isInteger(song.bpm) && song.bpm >= 40 && song.bpm <= 240, song.id);
    assert.ok(["recording", "score", "arrangement"].includes(song.tempoKind), song.id);
  }
  const byID = id => SONG_REPERTOIRE.find(song => song.id === id);
  assert.equal(songTempoLabel(byID("cranberries-zombie"), "tr"), "Kayıt temposu · 83 BPM");
  assert.equal(songTempoLabel(byID("a-ha-take-on-me")), "Recording tempo · 169 BPM");
  assert.equal(songTempoLabel(byID("kimseye-etmem-sikayet"), "tr"), "Nota temposu · 102 BPM");
  assert.equal(songTempoLabel(byID("lost-spirit-31")), "Practice tempo · 90 BPM");
  assert.equal(byID("katibim-vocal-opening").bpm, byID("uskudara-gider-iken").bpm);
  assert.equal(byID("repertoire-tr.nihavend-song-aeu").bpm, byID("kimseye-etmem-sikayet").bpm);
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

test("microtonal jazz performance banks keep their individual deviations in both studios", () => {
  const examples = SONG_REPERTOIRE.filter(entry => entry.style === "microtonal-jazz");
  assert.ok(examples.length >= 3);
  for (const row of examples) {
    assert.equal(row.category, "jazz");
    assert.ok(row.chords.some(chord => chord.notes.some(note => Math.abs(note.cents) > 1)));
    assert.ok(row.country && row.description.tr && row.source.url);
  }
  const blues = examples.find(row => row.id === "e-half-flat-blues");
  const pitches = index => blues.chords[index].notes.map(n => n.midi + n.cents / 100);
  assert.equal(pitches(0)[0], 63.5);
  assert.deepEqual(pitches(4).map((pitch, index) => pitch - pitches(2)[index]), [0, .5, 0]);
  assert.equal(SONG_REPERTOIRE.find(row=>row.scaleId==="asia.koto-m0420").country,"Japan");
});

test("timed repertoire practice phrases use valid fingers and retain source rhythm", () => {
  const phrases = SONG_REPERTOIRE.filter(song => song.practicePhrase);
  assert.ok(phrases.length >= 6);
  for (const {practicePhrase} of phrases) {
    for (const [finger, beats] of practicePhrase) {
      assert.ok(Number.isInteger(finger) && finger >= 1 && finger <= 5);
      assert.ok(beats > 0 && Number.isInteger(beats * 96));
    }
  }
  const byId = id => phrases.find(song => song.id === id).practicePhrase;
  const beats = phrase => phrase.reduce((sum, [,duration]) => sum + duration, 0);
  assert.deepEqual(byId("katibim-vocal-opening").slice(0,4), [[1,.75],[2,.25],[2,.5],[2,.5]]);
  assert.equal(beats(byId("katibim-vocal-opening")), 4);
  assert.equal(beats(byId("e-half-flat-blues")), 48);
  assert.equal(beats(phrases.find(row => row.title === "Sakura Sakura").practicePhrase), 8);
});

test("popular song loops cue the intended chords and keep alternate voicings playable", () => {
  const popular = SONG_REPERTOIRE.filter(song => song.category === "popular");
  assert.equal(popular.length, 10);
  const progression = id => {
    const song = popular.find(item => item.id === id);
    return song.practicePhrase.map(([finger, beats]) => {
      assert.equal(beats, 4);
      return song.chords[finger - 1].label;
    });
  };
  assert.deepEqual(progression("radiohead-creep"), ["G", "B", "C", "Cm"]);
  assert.deepEqual(progression("kavinsky-pacific-coast-highway"), ["A♭", "Cm", "A♭", "Fm"]);
  assert.deepEqual(progression("daft-punk-veridis-quo"), ["Dm", "G", "Am", "F"]);
  for (const song of popular) {
    assert.equal(new Set(song.chords.map(chord => chord.label)).size, 5, song.title);
    for (const chord of song.chords) {
      const notes = chord.notes.map(voice => voice.midi);
      assert.deepEqual(notes, notes.toSorted((a, b) => a - b));
      assert.equal(new Set(notes).size, notes.length);
    }
  }
});
