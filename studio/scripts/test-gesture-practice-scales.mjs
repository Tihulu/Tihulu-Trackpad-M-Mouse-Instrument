import test from "node:test";
import assert from "node:assert/strict";
import {parsePracticeScales, practiceFileLimit} from "../Resources/gesture-player/practice-scales.mjs";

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
