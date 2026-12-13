// SPDX-License-Identifier: AGPL-3.0-or-later
// Absolute assignments for the Hand instrument. MIDI 60 is C4.
const pitches = {C:0, D:2, E:4, F:5, G:7, A:9, B:11};
const solfege = {DO:"C", RE:"D", MI:"E", FA:"F", SOL:"G", LA:"A", SI:"B"};
const messages = {
  notes:"Enter note names or MIDI pitches, such as C4 E4 G4 or 60 64 67.",
  chord:"Enter one chord symbol, such as F#m7 or Dmaj7/A.",
  octave:"Choose an octave from −1 to 9.",
  range:"Keep every pitch in MIDI 0–127 and each offset within ±200 cents.",
  limit:"Choose up to 12 different pitches.",
  kind:"Choose notes or a chord."
};
function invalid(code) {
  throw Object.assign(new RangeError(messages[code]), {code});
}
function accidental(mark) {
  return mark === "#" ? 1 : mark === "b" ? -1 : 0;
}
function spell(text) {
  // Fadd9, Faug and Domit5 use letter roots, not solfège syllables.
  return text.replace(/^(do(?!mit)|re|mi|fa(?!dd|ug)|sol|la|si)/i, word => solfege[word.toUpperCase()])
    .replace(/^[a-g]/, letter => letter.toUpperCase());
}
function noteNumber(letter, mark, octave) {
  return (octave + 1) * 12 + pitches[letter] + accidental(mark);
}

function readNote(token, octave) {
  if (/^\d+(?:\.\d+)?$/.test(token)) {
    const pitch = Number(token);
    if (pitch > 127) invalid("range");
    const midi = Math.round(pitch);
    return {midi, cents:Number(((pitch - midi) * 100).toFixed(10))};
  }
  const match = /^([A-G])([#b]?)(-?\d+)?([+-]\d+(?:\.\d+)?(?:c|¢|cents?)?)?$/.exec(spell(token));
  if (!match) invalid("notes");
  const [,letter,mark,register,offset] = match;
  const oct = register === undefined ? octave : Number(register);
  if (oct < -1 || oct > 9) invalid("octave");
  return {midi:noteNumber(letter,mark,oct), cents:offset ? parseFloat(offset) : 0};
}

const added = {2:2, 4:5, 6:9, 9:14, 11:17, 13:21};
function chordIntervals(suffix) {
  if (suffix === "5") return [0,7];
  const [,quality="",extension="",suspension="",tail] =
    /^(mMaj|mmaj|mM|mΔ|major|maj|minor|min|dim|aug|sus[24]?|m|M|Δ|°|ø|\+|-)?(6\/9|69|13|11|[24679])?(sus[24]?)?(.*)$/.exec(suffix);
  const suspended = suspension || (quality.startsWith("sus") ? quality : "");
  if (suspension && quality && !["maj","M","Δ"].includes(quality)) invalid("chord");
  const diminished = ["dim","°","ø"].includes(quality);
  const augmented = quality === "aug" || quality === "+";
  const minor = diminished || quality === "-" || /^m(?!aj)/.test(quality);
  const majorSeventh = ["major","maj","M","Δ","mMaj","mmaj","mM","mΔ"].includes(quality);
  const intervals = new Set([0, suspended ? (suspended === "sus2" ? 2 : 5) : minor ? 3 : 4,
    diminished ? 6 : augmented ? 8 : 7]);
  if (extension === "2" || extension === "4") intervals.add(added[extension]);
  if (["6","69","6/9"].includes(extension)) {
    intervals.add(9);
    if (extension !== "6") intervals.add(14);
  } else if (Number(extension) >= 7 || quality === "ø") {
    intervals.add(majorSeventh ? 11 : diminished && quality !== "ø" ? 9 : 10);
    for (const degree of [9,11,13]) if (Number(extension) >= degree) intervals.add(added[degree]);
  }

  // Accept both G7b9#11 and G7(b9,#11). Every modifier must be consumed.
  const modifiers = tail.match(/^([^()]*)\(([^()]+)\)$/);
  const parts = modifiers ? [modifiers[1], ...modifiers[2].split(",")] : [tail];
  for (const [index,part] of parts.entries()) {
    const changes = part.match(/add(?:13|11|[2469])|(?:no|omit)[35]|[#b](?:13|11|[59])/g) || [];
    if ((index && !part) || changes.join("") !== part) invalid("chord");
    for (const change of changes) {
      const degree = Number(change.match(/\d+$/)[0]);
      if (change.startsWith("add")) intervals.add(added[degree]);
      else if (change.startsWith("no") || change.startsWith("omit")) {
        for (const n of degree === 3 ? [3,4] : [6,7,8]) intervals.delete(n);
      } else {
        const natural = degree === 5 ? 7 : added[degree];
        intervals.delete(natural);
        intervals.add(natural + accidental(change[0]));
      }
    }
  }
  return [...intervals].sort((a,b) => a-b);
}

function readChord(text, octave) {
  if (/\s/.test(text)) invalid("chord");
  const slash = text.lastIndexOf("/");
  const hasBass = slash >= 0 && !text.endsWith("/9");
  const root = /^([A-G])([#b]?)(.*)$/.exec(spell(hasBass ? text.slice(0,slash) : text));
  if (!root) invalid("chord");
  const base = noteNumber(root[1],root[2],octave);
  const notes = chordIntervals(root[3]).map(interval => ({midi:base+interval, cents:0}));
  if (hasBass) {
    const bass = /^([A-G])([#b]?)$/.exec(spell(text.slice(slash+1)));
    if (!bass) invalid("chord");
    // Keep the written root in the chosen octave. Place the slash bass directly below it.
    let midi = noteNumber(bass[1],bass[2],octave);
    while (midi >= base) midi -= 12;
    while (midi + 12 < base) midi += 12;
    notes.unshift({midi,cents:0});
  }
  return notes;
}

export function parseFreePitches(kind, value, octave = 4) {
  if (kind !== "notes" && kind !== "chord") invalid("kind");
  if (typeof octave === "string" && /^(-1|[0-9])$/.test(octave)) octave = Number(octave);
  if (!Number.isInteger(octave) || octave < -1 || octave > 9) invalid("octave");
  if (typeof value !== "string" || !value.trim() || value.length > 1024) invalid(kind);
  const name = value.trim().replace(/\s+/g," ");
  const text = name.replace(/♭/g,"b").replace(/♯/g,"#").replace(/−/g,"-");
  const incoming = kind === "notes" ? text.split(/ *, *| +/).map(token => readNote(token,octave))
    : readChord(text,octave);
  const notes = [], seen = new Set();
  for (const voice of incoming) {
    const pitch = voice.midi + voice.cents / 100;
    if (voice.midi < 0 || voice.midi > 127 || Math.abs(voice.cents) > 200 ||
        !Number.isFinite(pitch) || pitch < 0 || pitch > 127) invalid("range");
    const key = Math.round(pitch * 1e9);
    if (!seen.has(key)) notes.push(voice);
    seen.add(key);
    if (notes.length > 12) invalid("limit");
  }
  // Longer lists use the editor's automatic label. Keep every voice intact.
  return {name:name.length <= 80 ? name : "", notes};
}
