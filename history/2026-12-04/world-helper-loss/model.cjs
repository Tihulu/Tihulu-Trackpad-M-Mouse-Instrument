// Run from the product root with Node. Bounded policy model; no MIDI endpoint.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const check = s=>{const f=s.split("private mutating func replaceAdmittedRaw")[1]; const i=f.indexOf("guard old != values else { return permits() }");return i>=0&&i<f.indexOf("Set(old.keys)")};
const source = fs.readFileSync("studio/Sources/NoSpeakerCore/LegacyContinuousOwners.swift","utf8");
const intents = [[],["wheel"],["mod"],["wheel","mod"]];
const owned = keys => Object.fromEntries(keys.map(k => [k, k==="wheel"?11000:88]));
const neutral = {wheel:8192,mod:0};
function run(state,owner,proposed,denyAt,early) {
  const values = state.map(v=>({...v}));
  let calls=0, builds=0;
  const wire=[];
  const permits=()=>++calls!==denyAt;
  const winner=k=>values.find(v=>v[k]!==undefined)?.[k]??neutral[k];
  function apply() {
    const old=values[owner];
    if(early && JSON.stringify(old)===JSON.stringify(proposed))return permits();
    builds++;
    const changed=[...new Set([...Object.keys(old),...Object.keys(proposed)])].filter(k=>old[k]!==proposed[k]).sort();
    for(const k of changed){
      if(!permits())return false;
      const before=winner(k),prev=values[owner];
      values[owner]={...prev};
      if(proposed[k]===undefined)delete values[owner][k];else values[owner][k]=proposed[k];
      const after=winner(k);
      if(before!==after){
        if(!permits()){values[owner]=prev;return false;}
        wire.push([k,after]);
      }
    }
    return permits();
  }
  return {ok:apply(),values,calls,wire,builds};
}
let cases=0, avoided=0;
for(let code=0;code<256;code++){
  const state=Array.from({length:4},(_,i)=>owned(intents[(code>>2*i)&3]));
  for(let owner=0;owner<4;owner++)for(const intent of intents)for(const denyAt of [0,1,2,3,4,5]){
    const a=run(state,owner,owned(intent),denyAt,false), b=run(state,owner,owned(intent),denyAt,true);
    avoided+=a.builds-b.builds;
    delete a.builds;delete b.builds;assert.deepEqual(a,b);cases++;
  }
}
console.log(JSON.stringify({sourceFastPath:check(source),cases,avoided}));