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
  assert.equal(popular.length, 20);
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


test("Ah Bir Atas Ver keeps the documented folk meter separate from its timed score variant", () => {
  const folk = SONG_REPERTOIRE.find(song => song.id === "ah-bir-atas-ver");
  const score = SONG_REPERTOIRE.find(song => song.id === "ah-bir-atas-ver-score-10-4");
  assert.equal(folk.meter, "9/4");
  assert.equal(folk.root, "G");
  assert.equal(folk.makam, "Nihavent");
  assert.equal(folk.tempoKind, "arrangement");
  assert.equal(folk.bpm, 90);
  assert.match(score.meter, /10\/4/);
  assert.equal(score.tempoKind, "score");
  assert.equal(score.bpm, 54);
  assert.notEqual(folk.source.url, score.source.url);
  assert.ok(folk.chords.flatMap(chord => chord.notes).some(note => Math.abs(note.cents) > 10));
});

test("Ayriliq defaults to the complete score tuning and explicitly separates the 12-TET comparison", () => {
  const main = SONG_REPERTOIRE.find(song => song.id === "ayriliq");
  const alternate = SONG_REPERTOIRE.find(song => song.id === "ayriliq-buselik-score53");
  const comparison = SONG_REPERTOIRE.find(song => song.id === "ayriliq-bayati-shiraz-12tet");
  assert.match(main.makam, /^Bayatı-Şiraz/);
  assert.equal(main.composer, "Əli Səlimi");
  assert.equal(main.tradition, "Azerbaijan");
  assert.equal(main.bpm, 132);
  assert.match(main.meter, /3\/4/);
  assert.equal(main.tempoSource.url, alternate.source.url);
  assert.equal(main.scaleId, "az.ayriliq-symbtr53");
  assert.equal(alternate.scaleId, main.scaleId);
  assert.equal(studioScales[main.scaleId].equalDivisions, 53);
  assert.deepEqual(studioScales[main.scaleId].steps.map(step => Math.round(step * 53 / 12)),
    [0,9,13,17,22,31,35,44,48]);
  assert.deepEqual(main.chords, alternate.chords);
  assert.match(main.chords[3].label, /G♯/);
  assert.match(main.description.en, /ARANAĞME/);
  assert.equal(comparison.scaleId, "az.bayati-shiraz");
  assert.match(comparison.title, /12-TET comparison/);
  assert.deepEqual(studioScales[comparison.scaleId].steps, [0,2,3,5,7,8,9,11]);
  assert.ok(comparison.chords.flatMap(chord => chord.notes).every(note => note.cents === 0));
  const third = main.chords[1].notes[1];
  assert.equal(third.midi, 60);
  assert.ok(Math.abs(third.cents - (13 * 1200 / 53 - 300)) < 1e-9);
  const raisedThird = main.chords[4].notes[1];
  assert.equal(raisedThird.midi, 61);
  assert.ok(Math.abs(raisedThird.cents - (17 * 1200 / 53 - 400)) < 1e-9);
});

test("expanded score tempos convert written eighth-note marks to quarter-note BPM", () => {
  const expected = new Map([
    ["bir-demet-yasemen",75], ["bir-ihtimal-daha-var",72], ["sarkilar-seni-soyler",72],
    ["uzun-ince-bir-yoldayim",72], ["kizilciklar-oldu-mu",111], ["cayeli-nden-oteye",120]
  ]);
  for (const [id,bpm] of expected) {
    const song = SONG_REPERTOIRE.find(song => song.id === id);
    assert.ok(song,id);
    assert.equal(song.bpm,bpm,id);
    assert.equal(song.tempoKind,"score",id);
  }
});

test("Greek dromoi and Georgian score examples retain their stated tuning and tempo basis", () => {
  const greek = SONG_REPERTOIRE.filter(song => song.tradition === "Greek / Bouzouki");
  assert.equal(greek.filter(song => song.kind !== "study").length,12);
  assert.equal(greek.filter(song => song.kind === "study").length,17);
  for (const song of greek) {
    assert.equal(studioScales[song.scaleId].equalDivisions,12);
    assert.equal(song.tempoKind,"arrangement");
  }
  assert.deepEqual(studioScales["gr.hitzaz"].steps,[0,1,4,5,7,8,10]);
  assert.notDeepEqual(studioScales["gr.hitzaz"].steps,studioScales["tr.hicaz-a"].steps);
  const georgian = SONG_REPERTOIRE.filter(song => song.country === "Georgia");
  assert.equal(georgian.length,6);
  for (const song of georgian) {
    assert.equal(song.tempoKind,"score");
    assert.equal(studioScales[song.scaleId].kind,"approximation");
    assert.match(song.description.en,/does not reproduce/);
  }
  assert.equal(studioScales["tr.rast"].group,"Turkish / Anatolian");
  assert.equal(studioScales["byz.first"].group,"Eastern Rome");
});

test("explicit imported source BPM has its own localized label", () => {
  const song = {tempoKind:"source",bpm:83};
  assert.equal(songTempoLabel(song,"en"),"Source BPM · 83 BPM");
  assert.equal(songTempoLabel(song,"tr"),"Kaynak BPM · 83 BPM");
  assert.equal(songTempoLabel(song,"de"),"Quellen-BPM · 83 BPM");
});

test("new jazz and pop palettes preserve teaching keys, irregular meters and identified tempo references", () => {
  assert.equal(SONG_REPERTOIRE.length,212);
  const jazz = SONG_REPERTOIRE.filter(song => song.style === "standard-palette");
  const popular = SONG_REPERTOIRE.filter(song => song.style === "pop-palette");
  assert.equal(jazz.length,12);
  assert.equal(popular.length,10);
  for (const song of [...jazz,...popular]) {
    assert.equal(song.practicePhrase,undefined,song.id + " must remain an unordered editable palette");
    assert.ok(song.composer || song.artist,song.id);
    assert.equal(new Set(song.chords.map(chord => chord.label)).size,5,song.id);
    for (const chord of song.chords) {
      assert.deepEqual(chord.notes.map(note => note.midi),chord.notes.map(note => note.midi).toSorted((a,b) => a-b));
      assert.ok(chord.notes.every(note => note.cents === 0));
    }
  }
  for (const song of jazz) {
    assert.equal(song.tempoKind,"arrangement",song.id);
    assert.equal(song.bpm,90,song.id);
    assert.equal(song.tempoSource,undefined,song.id);
  }
  const recordingBPM = {
    "baris-manco-gulpembe":79, "baris-manco-donence":115, "mfo-ele-gune-karsi":148,
    "sezen-aksu-gulumse":97, "mor-ve-otesi-bir-derdim-var":119, "oasis-wonderwall":87,
    "metallica-nothing-else-matters":71, "beatles-let-it-be":72, "rem-everybody-hurts":94, "coldplay-yellow":87
  };
  for (const song of popular) {
    assert.equal(song.tempoKind,"recording",song.id);
    assert.equal(song.bpm,recordingBPM[song.id],song.id);
    assert.equal(new URL(song.tempoSource.url).protocol,"https:");
    assert.ok(song.tempoSource.label.includes(song.artist),song.id);
    assert.notEqual(song.tempoSource.url,song.source.url,song.id);
    assert.doesNotMatch(song.description.en,/90 BPM setting is a practice tempo/);
  }
  const byID = id => SONG_REPERTOIRE.find(song => song.id === id);
  assert.equal(byID("jazz-take-five").meter,"5/4");
  assert.equal(byID("mfo-ele-gune-karsi").meter,"9/8");
  assert.equal(byID("rem-everybody-hurts").meter,"6/8");
  assert.equal(byID("metallica-nothing-else-matters").meter,"6/8");
  assert.equal(byID("sezen-aksu-gulumse").root,"G");
  assert.equal(byID("mor-ve-otesi-bir-derdim-var").root,"B");
  assert.equal(byID("jazz-all-of-me").root,"C");
});

test("new concert-pitch pads retain suspensions, borrowed chords and transposed basses", () => {
  const byID = id => SONG_REPERTOIRE.find(song => song.id === id);
  const wonderwall = byID("oasis-wonderwall");
  assert.equal(wonderwall.root,"F♯");
  assert.deepEqual(wonderwall.chords.map(chord => chord.label),["F♯m7","A","Esus4","B7sus4","Dadd9"]);
  assert.deepEqual(wonderwall.chords[3].notes.map(note => note.midi % 12),[11,6,9,4]);
  const borrowed = byID("baris-manco-gulpembe").chords[4];
  assert.equal(borrowed.label,"F");
  assert.deepEqual(borrowed.notes.map(note => note.midi % 12),[5,5,9,0]);
  const lowered = byID("sezen-aksu-gulumse").chords;
  assert.deepEqual(lowered.map(chord => chord.label),["Gm","F","E♭","Cm","Cm7"]);
  assert.deepEqual(lowered[0].notes.map(note => note.midi % 12),[7,7,10,2]);
  assert.equal(byID("mor-ve-otesi-bir-derdim-var").chords[4].notes[0].midi,42);
  assert.equal(byID("jazz-blue-monk").chords[3].notes[0].midi,41);
  assert.equal(byID("cranberries-zombie").bpm,83);
  assert.equal(byID("cranberries-zombie").tempoKind,"recording");
});
