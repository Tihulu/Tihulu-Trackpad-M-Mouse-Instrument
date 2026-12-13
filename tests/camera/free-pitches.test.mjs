// SPDX-License-Identifier: AGPL-3.0-or-later
import assert from "node:assert/strict";
import test from "node:test";
import {parseFreePitches} from "../../docs/camera/free-pitches.mjs";
import {defaultFingerSlots, getGestureLegend, normalizeChordSlot} from "../../docs/camera/music.mjs";

const play = (kind, value, octave) => parseFreePitches(kind,value,octave).notes.map(n => n.midi + n.cents / 100);
const chord = (value, octave) => play("chord",value,octave);
const notes = (value, octave) => play("notes",value,octave);

test("note mode distinguishes octaves from chord symbols and keeps each voice's cent offset", () => {
  assert.deepEqual(notes("G7"),[103]);
  assert.deepEqual(chord("G7"),[67,71,74,77]);
  assert.deepEqual(notes("C5"),[72]);
  assert.deepEqual(chord("C5"),[60,67]);
  assert.deepEqual(notes("a4"),[69]);
  assert.deepEqual(parseFreePitches("notes","C4 C#4+15 G4"), {
    name:"C4 C#4+15 G4", notes:[{midi:60,cents:0},{midi:61,cents:15},{midi:67,cents:0}]
  });
  assert.deepEqual(notes("Do, Re♭, mi, Fa♯4−12.5¢ Sol  La  Si","3"),[48,49,52,65.875,55,57,59]);
  assert.deepEqual(notes("60 64 67, 70.875  C5-20c"),[60,64,67,70.875,71.8]);
});

test("chord roots use the chosen octave with slash bass below and no voicing truncation", () => {
  assert.deepEqual(chord("F#m7",3),[54,57,61,64]);
  assert.deepEqual(chord("Dmaj7/A"),[57,62,66,69,73]);
  assert.deepEqual(chord("B♭7"),[70,74,77,80]);
  assert.deepEqual(chord("F♯m7/C♯"),chord("F#m7/C#"));
  assert.deepEqual(chord("C6/9/G"),[55,60,64,67,69,74]);
  assert.deepEqual(chord("Faug"),[65,69,73]);
  assert.deepEqual(chord("Fadd9"),[65,69,72,79]);
  assert.deepEqual(chord("Dsus2"),[62,64,69]);
  assert.deepEqual(chord("G7sus4"),[67,72,74,77]);
  assert.deepEqual(chord("Cm7b5"),chord("Cø7"));
  assert.deepEqual(chord("Bdim7"),[71,74,77,80]);
  assert.deepEqual(chord("DmMaj7"),[62,65,69,73]);
  assert.deepEqual(chord("G7(b9,#11)"),[67,71,74,77,80,85]);
  assert.deepEqual(chord("C13add2/G"),[55,60,62,64,67,70,74,77,81]);
});

test("duplicate sounding pitches collapse while close microtones stay distinct", () => {
  assert.deepEqual(notes("B#3 C4 60 D♭4 C#4 61.25 Db4+25c"),[60,61,61.25]);
  assert.deepEqual(notes("C-1 G9 0 127"),[0,127]);
  assert.equal(notes("0 1 2 3 4 5 6 7 8 9 10 11 11").length,12);
  assert.throws(()=>notes("0 1 2 3 4 5 6 7 8 9 10 11 12"),{code:"limit"});
});

test("invalid tokens, incomplete chords and out-of-range voices reject the entire assignment", () => {
  for (const value of ["", "  ", "C4,,E4", "D4 garbage", "H4", "C♯4+NaN", "C4-201c",
      "127.01", "C-1-1", "C-2", "G9+0.1", "60 67 128", "C4+2+3", "60x", "G4,"]) {
    assert.throws(()=>notes(value), RangeError, value);
  }
  for (const value of ["", "A B", "Dm/A/G", "C/", "G77", "G7(,b9)", "C7#",
      "Cmaj7(9", "Csus2sus4", "E999", "Dmaj7/H", "C4 E4 G4", "Cmaj7)"]) {
    assert.throws(()=>chord(value), RangeError, value);
  }
  assert.throws(()=>chord("B7",8), {code:"range"});
  assert.throws(()=>chord("C/G",-1), {code:"range"});
  for (const octave of [-2,10,3.2,NaN,"",null]) assert.throws(()=>notes("C",octave), {code:"octave"});
  assert.throws(()=>parseFreePitches("other","C"), {code:"kind"});
});

test("saved assignments remain absolute across scale, root and visible degree changes", () => {
  const slots = [parseFreePitches("notes","E♭4-21.5"),
    parseFreePitches("chord","Dmaj7/A"), ...defaultFingerSlots.slice(2)];
  const chordSlots = JSON.parse(JSON.stringify(slots)).map(normalizeChordSlot);
  for (const [scale,root,firstDegree] of [["major",60,0],["tr.rast",69,2],["tr.saba",45,1]]) {
    const {fingers} = getGestureLegend({scale,root,firstDegree,chordSlots});
    assert.deepEqual(fingers[0].pitches,[62.785]);
    assert.deepEqual(fingers[1].pitches,[57,62,66,69,73]);
  }
});
