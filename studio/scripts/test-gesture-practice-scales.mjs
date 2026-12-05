import test from "node:test";
import assert from "node:assert/strict";
import {parsePracticeScales, parseTuningFragment, practiceFileLimit} from "../Resources/gesture-player/practice-scales.mjs";
import {getGestureLegend, replacePersonalScales} from "../Resources/gesture-player/music.mjs";

const scale = {name:"Usul", intervals:[0,2,4,7], centOffsets:{"2":-19,"7":2}, allowEqualTemperedMIDI:false};
const entry = {id:"8B33A409-1C29-4AC9-8C6A-23C80FC30E38", scale, root:37, favorite:true};
const parse = x => parsePracticeScales(JSON.stringify(x));

test("single custom scale and saved Studio scale preserve root-relative cents", () => {
  assert.deepEqual(parse(scale)["personal.single"].steps,[0,1.81,4,7.02]);
  const [key] = Object.keys(parse([entry]));
  assert.equal(key,"personal."+entry.id.toLowerCase());
  assert.equal(parse([entry])[key].root,37);
  assert.equal(parse([entry])[key].favorite,true);
  assert.equal(parse([entry])[key].octavePeriodic,true);
});
test("malformed names, intervals and offsets fail as a whole", () => {
  for (const changes of [{name:""}, {name:"🎻".repeat(17)}, {name:"\u2066bad name"}, {intervals:[0]},
    {intervals:[0,4,2]}, {intervals:[0,2,2]}, {intervals:[0,12]}, {centOffsets:[]}, {centOffsets:{"0":1}},
    {centOffsets:{"2":50}}, {centOffsets:{"1":2}}, {allowEqualTemperedMIDI:"false"}]) {
    assert.throws(()=>parse([entry,{...entry,id:"991455b5-a7d1-42e4-8600-76879298bf91",scale:{...scale,...changes}}]));
  }
});
test("library import enforces Studio identity and byte/count bounds", () => {
  for (const invalid of [[], [entry,{...entry,id:entry.id.toLowerCase()}], [{...entry,id:"custom"}],
    [{...entry,root:128}],[{...entry, favorite:1}], Array(129).fill(entry)])
    assert.throws(()=>parse(invalid));
  assert.throws(()=>parsePracticeScales(" ".repeat(practiceFileLimit+1)));
});

const keyboardTuning = {format:"com.tihulu.instrument.hand-studio-keyboard", version:1,
  name:"Uşşak · applied", tonic:60, firstInput:60, commaDivisions:53,
  source:"Native World tuning", note:"Individual key cents from the keyboard editor.",
  keys:[{input:48,pitch:48},{input:60,pitch:60},{input:62,pitch:61.64875},
    {input:61,pitch:62.5025},{input:74,pitch:73.905}]};

test("applied native keyboard tuning preserves octave-specific edits and finite pitch identity", () => {
  const records = parse(keyboardTuning), tuning = records["personal.keyboard"];
  assert.equal(tuning.octavePeriodic, false);
  assert.equal(tuning.firstDegree, 1);
  assert.equal(tuning.nativeTonic, 60);
  assert.equal(tuning.commaDivisions, 53);
  assert.deepEqual(tuning.nativeInputs, [48,60,62,61,74]);
  assert.deepEqual(tuning.steps.map(step => step+tuning.root), keyboardTuning.keys.map(key=>key.pitch));
  replacePersonalScales(records);
  try {
    const guide = getGestureLegend({scale:"personal.keyboard", root:tuning.root,
      firstDegree:tuning.firstDegree, degreeCount:3});
    assert.deepEqual(guide.lanes.map(lane=>lane.pitch), [60,61.64875,62.5025]);
    const end = getGestureLegend({scale:"personal.keyboard", root:tuning.root, firstDegree:4, degreeCount:8});
    assert.deepEqual(end.lanes.map(lane=>lane.pitch), [73.905]);
    assert.deepEqual(end.fingers.slice(1).map(slot=>slot.pitches), [[],[],[],[]]);
  } finally { replacePersonalScales({}); }
});

test("native tuning link transports Unicode and the same exact JSON pitches", () => {
  const fragment = "#tihuluTuning=" + Buffer.from(JSON.stringify(keyboardTuning)).toString("base64url");
  assert.deepEqual(parseTuningFragment(fragment), parse(keyboardTuning));
  assert.equal(parseTuningFragment("#midiPanel"), null);
  for (const suffix of ["", "%%%", "A", "_w", "a".repeat(practiceFileLimit*2)])
    assert.throws(()=>parseTuningFragment("#tihuluTuning="+suffix));
});

test("native keyboard imports reject changed formats, invalid pitches and duplicate input identities", () => {
  for (const changes of [{version:2}, {tonic:128}, {firstInput:-1}, {name:"bad\u0000name"},
    {source:[]}, {commaDivisions:12}, {keys:[]}, {keys:[{input:0,pitch:128}]},
    {keys:[{input:0,pitch:20},{input:0,pitch:21}]}, {keys:[{input:0,pitch:21},{input:1,pitch:20}]},
    {keys:[{input:0,pitch:NaN}]}, {keys:[{input:0,pitch:-.5}]}])
    assert.throws(()=>parse({...keyboardTuning,...changes}));
  const coincident = parse({...keyboardTuning, keys:[{input:60,pitch:60.5},{input:61,pitch:60.5}]});
  assert.deepEqual(coincident["personal.keyboard"].steps, [.5,.5]);
});
