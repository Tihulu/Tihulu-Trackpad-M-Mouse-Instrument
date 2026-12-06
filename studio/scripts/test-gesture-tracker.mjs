import test from "node:test";
import assert from "node:assert/strict";
import {copyFileSync, mkdtempSync, rmSync, writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {pathToFileURL} from "node:url";

async function fixture(t, {unsupported=false, startupError=false, transferError=false, initDelay=false}={}) {
  const folder=mkdtempSync(join(tmpdir(),"tihulu-tracker-"));
  t.after(()=>rmSync(folder,{recursive:true,force:true}));
  for(const name of ["standalone-tracker.mjs","music.mjs","scale-catalog.mjs","expressive-helpers.mjs"])
    copyFileSync(new URL("../Resources/gesture-player/"+name,import.meta.url),join(folder,name));
  writeFileSync(join(folder,"hand-tracker.mjs"),"export function loadHands(options) {return globalThis.fallback(options);}");
  const frame={videoWidth:1080,videoHeight:1920};
  const received=[], bitmaps=[], warmups=[];
  let nextFrame, worker,clock=1;
  const marker={landmarks:[],handedness:[]};
  function install(key,value) {
    const previous=Object.getOwnPropertyDescriptor(globalThis,key);
    Object.defineProperty(globalThis,key,{configurable:true,writable:true,value});
    t.after(()=>{if(previous)Object.defineProperty(globalThis,key,previous);else delete globalThis[key];});
  }
  install("performance",{now:()=>clock});
  install("document",{createElement() {
    return {width:1,height:1,getContext(){return {drawImage(){},fillRect(){}};}};
  }});
  install("OffscreenCanvas", class {});
  install("createImageBitmap", async image=>{
    if (transferError) throw new Error("Cannot convert this canvas to an ImageBitmap.");
    const bitmap={width:image.width,height:image.height,closed:false,close(){this.closed=true;}};
    bitmaps.push(bitmap);return bitmap;
  });
  install("fallback", async ({numHands})=>({
    detect(canvas,time){warmups.push([numHands,canvas.width,canvas.height,time]);return marker;},
    close(){warmups.push("closed");}
  }));
  install("Worker", unsupported ? undefined : class {
    constructor() {worker=this;this.stopped=false;}
    postMessage(data){
      if(data.kind==="load"){
        if(!initDelay)queueMicrotask(()=>startupError?this.onerror():this.onmessage({data:{kind:"ready"}}));
        return;
      }
      if(data.timestamp===1){
        data.bitmap.close();
        queueMicrotask(()=>this.onmessage({data:{kind:"pose",result:marker}}));
        return;
      }
      received.push([data.bitmap.width,data.bitmap.height,data.timestamp]);
      nextFrame=ms=>{
        clock+=ms;data.bitmap.close();
        this.onmessage({data:{kind:"pose",result:marker}});
      };
    }
    terminate(){this.stopped=true;}
  });
  const {loadPlayerTracker}=await import(pathToFileURL(join(folder,"standalone-tracker.mjs")).href);
  return {loadPlayerTracker,frame,received,warmups,bitmaps,get worker(){return worker;},
    async finish(ms=25){await Promise.resolve();nextFrame(ms);}};
}

test("worker tracks a portrait frame without stretching or overlapping requests", async t=>{
  const f=await fixture(t), camera=await f.loadPlayerTracker({numHands:2});
  const result=camera.detect(f.frame,87);
  await assert.rejects(camera.detect(f.frame,88),/busy/);
  await f.finish();await result;
  assert.deepEqual(f.received,[[270,480,87]]);
  assert.equal(f.bitmaps.at(-1).closed,true);
  assert.deepEqual(f.warmups,[]);
  const pending=camera.detect(f.frame,90);
  await Promise.resolve();
  camera.close();camera.close();
  await assert.rejects(pending);
  assert.equal(f.worker.stopped,true);
  await assert.rejects(camera.detect(f.frame,95));
});

test("repeated slow inference reduces analysis size in two steps and preserves aspect ratio",async t=>{
  const f=await fixture(t),camera=await f.loadPlayerTracker({numHands:1});
  for(const [i,ms] of [110,40,100,100,100,100,100,100,100].entries()){
    const result=camera.detect(f.frame,10+i*200);await f.finish(ms);await result;
  }
  assert.deepEqual(f.received.map(([w,h])=>[w,h]),[
    [270,480],[270,480],[270,480],[270,480],[270,480],
    [180,320],[180,320],[180,320],[144,256]
  ]);
  camera.close();
});

for(const [reason,options] of [["is unavailable",{unsupported:true}],["fails to start",{startupError:true}],["rejects frame snapshots",{transferError:true}]]){
  test("warm main-thread fallback when the worker "+reason,async t=>{
    const f=await fixture(t,options);
    const abort=new AbortController();
    const camera=await f.loadPlayerTracker({numHands:1,signal:abort.signal});
    assert.deepEqual(f.warmups,[[1,320,240,0]]);
    await camera.detect(f.frame,85);
    assert.deepEqual(f.warmups[1],[1,180,320,85]);
    abort.abort();camera.close();
    assert.equal(f.warmups.filter(x=>x==="closed").length,1);
    await assert.rejects(camera.detect(f.frame,90));
    if(!options.unsupported)assert.equal(f.worker.stopped,true);
  });
}

test("cancelled initialization disposes the worker without starting a second model",async t=>{
  const f=await fixture(t,{initDelay:true}), controller=new AbortController();
  const load=f.loadPlayerTracker({numHands:2,signal:controller.signal});
  controller.abort();await assert.rejects(load,{name:"AbortError"});
  assert.equal(f.worker.stopped,true);assert.deepEqual(f.warmups,[]);
});

test("stopping during fallback initialization closes the model when its native load finishes",async t=>{
  const f=await fixture(t,{unsupported:true}), controller=new AbortController();
  let enterLoad, finishLoad, closes=0;
  const entered=new Promise(resolve=>{enterLoad=resolve;});
  globalThis.fallback=()=>new Promise(resolve=>{finishLoad=resolve;enterLoad();});
  const loading=f.loadPlayerTracker({numHands:1, signal:controller.signal});
  await entered;
  controller.abort();
  await assert.rejects(loading,{name:"AbortError"});
  finishLoad({close(){closes++;}});
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(closes,1);
});
