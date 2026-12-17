// Read the same SavedPracticeScale array or individual CustomScale that Studio encodes.
export const practiceFileLimit = 262144;
export const personalGroup = "My scales";
const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const object = value => value !== null && typeof value === "object" && !Array.isArray(value);
const integerIn = (value, min, max) => Number.isInteger(value) && value >= min && value <= max;
const bytes = new TextEncoder();

function readScale(scale) {
  if (!object(scale) || typeof scale.name !== "string" || !scale.name.trim() ||
      bytes.encode(scale.name).length > 64 || /[\p{Cc}\p{Cf}]/u.test(scale.name))
    throw new Error("A scale needs a valid Studio name (up to 64 UTF-8 bytes).");
  const {intervals, centOffsets} = scale;
  if (!Array.isArray(intervals) || intervals.length < 2 || intervals.length > 12 ||
      intervals[0] !== 0 || !intervals.every((n, i) => integerIn(n, 0, 11) && (!i || n > intervals[i-1])) ||
      !object(centOffsets) || typeof scale.allowEqualTemperedMIDI !== "boolean")
    throw new Error("Expected Studio scale intervals and cent offsets.");
  for (const [key, offset] of Object.entries(centOffsets)) {
    const degree = Number(key);
    if (String(degree) !== key || !degree || !intervals.includes(degree) || !integerIn(offset, -49, 49))
      throw new Error("An offset must be between −49 and +49 cents on a selected non-root degree.");
  }
  return {label:scale.name, group:personalGroup, kind:"Custom intonation", octavePeriodic:true,
    steps:intervals.map(n => (n * 100 + (centOffsets[n] ?? 0)) / 100),
    source:"Imported from a local Studio JSON file.", note:""};
}

function readKeyboardTuning(value) {
  if (value.version !== 1 || typeof value.name !== "string" || !value.name.trim() ||
      bytes.encode(value.name).length > 256 || /[\p{Cc}\p{Cf}]/u.test(value.name) ||
      !integerIn(value.tonic, 0, 127) || !integerIn(value.firstInput, 0, 127) ||
      !Array.isArray(value.keys) || value.keys.length < 1 || value.keys.length > 128 ||
      ![value.source, value.note].every(text => typeof text === "string" && bytes.encode(text).length <= 8192) ||
      value.commaDivisions != null && value.commaDivisions !== 53)
    throw new Error("Choose a supported Hand Studio keyboard tuning file.");
  const inputs = new Set();
  for (const [index, key] of value.keys.entries()) {
    if (!object(key) || !integerIn(key.input, 0, 127) || inputs.has(key.input) ||
        !Number.isFinite(key.pitch) || key.pitch < 0 || key.pitch > 127 ||
        index > 0 && key.pitch < value.keys[index-1].pitch)
      throw new Error("Keyboard tuning needs unique input keys and finite pitches in ascending order.");
    inputs.add(key.input);
  }
  const root = Math.floor(value.keys[0].pitch);
  let firstDegree = value.keys.findIndex(key => key.input >= value.firstInput && key.input < value.firstInput + 12);
  if (firstDegree < 0) {
    firstDegree = value.keys.reduce((nearest, key, index) =>
      Math.abs(key.input - value.firstInput) < Math.abs(value.keys[nearest].input - value.firstInput) ? index : nearest, 0);
  }
  return {label:value.name + " · applied keyboard", group:personalGroup, kind:"Applied keyboard tuning",
    octavePeriodic:false, steps:value.keys.map(key => key.pitch - root), root,
    firstDegree, degreeCount:Math.min(12, value.keys.length - firstDegree),
    nativeInputs:value.keys.map(key => key.input), nativeTonic:value.tonic,
    commaDivisions:value.commaDivisions, source:value.source, note:value.note};
}

export function parseTuningFragment(fragment) {
  const prefix = "#tihuluTuning=";
  if (!fragment.startsWith(prefix)) return null;
  const encoded = fragment.slice(prefix.length);
  if (!encoded || encoded.length > Math.ceil(practiceFileLimit * 4 / 3) || !/^[A-Za-z0-9_-]+$/.test(encoded))
    throw new Error("The camera tuning link is invalid or too large.");
  const raw = atob(encoded.replaceAll("-", "+").replaceAll("_", "/"));
  const text = new TextDecoder("utf-8", {fatal:true}).decode(Uint8Array.from(raw, char => char.charCodeAt(0)));
  return parsePracticeScales(text);
}

export function parsePracticeScales(text) {
  if (typeof text !== "string" || bytes.encode(text).length > practiceFileLimit)
    throw new Error("Choose a Studio scale file of at most 256 KiB.");
  const value = JSON.parse(text);
  if (object(value) && value.format === "com.tihulu.instrument.hand-studio-keyboard")
    return {"personal.keyboard":readKeyboardTuning(value)};
  if (!Array.isArray(value)) return {"personal.single":readScale(value)};
  if (value.length > 128) throw new Error("A Studio library can contain up to 128 saved scales.");
  if (!value.length) throw new Error("This Studio library has no saved scales.");
  const records = {};
  for (const entry of value) {
    if (!object(entry) || typeof entry.id !== "string" || !uuid.test(entry.id) ||
        !integerIn(entry.root, 0, 127) || typeof entry.favorite !== "boolean")
      throw new Error("Expected a Studio library with a valid ID, root and favorite for each scale.");
    const id = "personal." + entry.id.toLowerCase();
    if (Object.hasOwn(records, id)) throw new Error("This library contains duplicate scale IDs.");
    records[id] = {...readScale(entry.scale), root:entry.root, favorite:entry.favorite};
  }
  return records;
}
