import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const src = readFileSync(process.argv[2],"utf8").replace(/^import .*$/m,
  "").replaceAll("import.meta.url", JSON.stringify(import.meta.url));
globalThis.OffscreenCanvas = class { getContext(){return {fillRect(){}}} };
globalThis.FilesetResolver={forVisionTasks:async()=>({})};
const {loadHands}=await import("data:text/javascript,"+encodeURIComponent(src));
for (const mode of ["gpu","unsupported","shader","runtime","close","both"]) {
  const calls=[], disposed=[];
  globalThis.HandLandmarker={async createFromOptions(_,options){
    const d=options.baseOptions.delegate;
    calls.push(d);
    assert.equal(options.numHands,1);
    if(mode==="both" || (mode==="unsupported" && d==="GPU")) throw Error("init");
    return {close(){disposed.push(d)},detectForVideo(_,t){
      if(d==="GPU" && (mode==="shader" || (t>1 && ["runtime","close"].includes(mode)))) throw Error("lost");
      return d;
    }};
  }};
  if(mode==="both"){await assert.rejects(loadHands({numHands:1}),/init/);continue}
  const tracker=await loadHands({numHands:1});
  assert.equal(tracker.detect({},0),tracker.backend);
  if(["runtime","close"].includes(mode)){
    assert.deepEqual(tracker.detect({},2).landmarks,[]);
    if(mode==="close") tracker.close();
    await new Promise(resolve=>setImmediate(resolve));
  }
  if(mode!=="close") assert.equal(tracker.detect({},3),mode==="gpu"?"GPU":"CPU");
  tracker.close();tracker.close();
  assert.deepEqual(calls,mode==="gpu"?["GPU"]:["GPU","CPU"]);
  assert.deepEqual(disposed,mode==="unsupported"?["CPU"]:calls);
}
await assert.rejects(loadHands({numHands:3}),RangeError);
console.log("Hand delegate tests passed");
