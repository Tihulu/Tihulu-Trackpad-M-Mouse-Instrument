import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import {cameraLanguage,mountCameraLanguage,putCameraText,cameraText} from "../Resources/gesture-player/camera-language.mjs";
import {AirDrumGesture, drumKit, drumName, drumSound} from "../Resources/gesture-player/drums.mjs";

const source = fs.readFileSync(new URL("../Resources/gesture-player/drum-player.mjs", import.meta.url), "utf8")
  .replace(/^import .*?;\n/gm, "");

function fixture() {
  class Element {
    constructor() { this.listeners=new Map(); this.children=[]; this.dataset={}; this.textContent=""; this.value=""; this.disabled=false; }
    addEventListener(name, callback) {
      if (!this.listeners.has(name)) this.listeners.set(name, new Set());
      this.listeners.get(name).add(callback);
    }
    removeEventListener(name, callback) { this.listeners.get(name)?.delete(callback); }
    append(...children) { this.children.push(...children); if (!this.value && children[0]?.value) this.value=children[0].value; }
    closest() { return null; }
    async emit(name, attributes={}) {
      const event={target:this,preventDefault(){},button:0,detail:0,...attributes};
      await Promise.all([...this.listeners.get(name) || []].map(callback=>callback(event)));
    }
  }
  const elements=new Map(), intervals=[], document=new Element(), window=new Element();
  document.hidden=false;
  document.getElementById=id => {
    if (id==="cameraLanguage") return null; // This controller fixture contains only drum controls.
    if (!elements.has(id)) elements.set(id,new Element());
    return elements.get(id);
  };
  document.createElement=()=>new Element();
  window.isSecureContext=true;
  window.DeviceMotionEvent=class { static async requestPermission(){return "granted";} };
  let time=0;
  const audio={state:"running", hits:[], released:0, closed:0,
    hit(id,velocity){if(this.state!=="running")throw Error("Audio paused"); this.hits.push([id,velocity]);},
    silence(){this.released++;}, async resume(){this.state="running";return true;}, async close(){this.closed++;this.state="closed";}};
  let create=()=>audio;
  let sendPenHit;
  const context={window,document,cameraLanguage,mountCameraLanguage,putCameraText,cameraText,drumName,drumSound,
    mountDrumMidi:()=>({local:true,ready:false,held:false,hit(){},silence(){}}),
    mountPenCamera:({hit})=>{sendPenHit=hit;return {active:false,stop(){}};},AirDrumGesture,drumKit,createDrumSynth:()=>create(),
    performance:{now:()=>time},setInterval:callback=>intervals.push(callback),setTimeout:()=>0,clearTimeout(){}};
  vm.runInNewContext(source,context);
  return {audio,window,document,get:document.getElementById,sendPenHit,
    tick(){for(const callback of intervals)callback();},
    createWith(callback){create=callback;},
    motion(x,now){time=now;return window.emit("devicemotion",{acceleration:{x,y:0,z:0}});}};
}

test("touch pads and keyboard sound only after local audio activation", async () => {
  const app=fixture(), pads=app.get("pads").children;
  assert.equal(pads.length,8);
  await pads[0].emit("pointerdown"); assert.equal(app.audio.hits.length,0);
  await app.get("enableSound").emit("click"); assert.equal(app.audio.hits.length,1);
  await pads[0].emit("pointerdown"); await pads[1].emit("pointerdown");
  await pads[1].emit("click",{detail:1}); assert.equal(app.audio.hits.length,3);
  await app.document.emit("keydown",{key:"a",target:app.get("enableSound")});
  await app.document.emit("keydown",{key:"s",repeat:true});
  await pads[2].emit("click");
  assert.deepEqual(app.audio.hits.map(hit=>hit[0]),["kick","kick","snare","kick","hat"]);
});

test("phone motion selects and plays local drums and sensor gaps require rearming", async () => {
  const app=fixture();
  await app.get("startMotion").emit("click");
  await app.motion(0,0); await app.motion(0,70); await app.motion(12,80); await app.motion(20,90);
  assert.equal(app.audio.hits.length,1);
  app.get("strikePad").value="snare"; await app.get("strikePad").emit("change");
  await app.motion(20,100); assert.equal(app.audio.hits.length,1);
  await app.motion(0,110); await app.motion(0,180); await app.motion(12,190);
  assert.equal(app.audio.hits.at(-1)[0],"snare");
  await app.motion(0,200); await app.motion(0,270); await app.motion(20,1000);
  assert.equal(app.audio.hits.length,2);
  await app.motion(0,1010); await app.motion(0,1080); await app.motion(12,1090);
  assert.equal(app.audio.hits.length,3);
});

test("suspended audio visibly releases drums and motion until explicit restart", async () => {
  const app=fixture(); await app.get("startMotion").emit("click");
  app.audio.state="interrupted"; app.tick();
  assert.match(app.get("soundStatus").textContent,/Audio paused/);
  assert.equal(app.get("startMotion").disabled,false);
  assert.ok(app.get("pads").children.every(pad=>pad.disabled));
  assert.ok(app.audio.released>0);
  await app.motion(0,0); await app.motion(0,70); await app.motion(20,80);
  assert.equal(app.audio.hits.length,0);
  await app.get("enableSound").emit("click");
  assert.equal(app.audio.hits.length,1);
  assert.ok(app.get("pads").children.every(pad=>!pad.disabled));
});

test("Stop cancels pending motion permission and pending audio without a late hit", async () => {
  const app=fixture();
  let grant;
  app.window.DeviceMotionEvent.requestPermission=()=>new Promise(resolve=>{grant=resolve;});
  const permission=app.get("startMotion").emit("click");
  await app.get("stopMotion").emit("click"); grant("granted"); await permission;
  assert.equal(app.get("motionStatus").textContent,"Motion off");
  assert.equal(app.audio.hits.length,0);
  const second=fixture(); let ready;
  second.audio.state="suspended";
  second.audio.resume=()=>new Promise(resolve=>{ready=resolve;});
  const pending=second.get("enableSound").emit("click");
  assert.equal(second.get("enableSound").disabled,false);
  assert.equal(second.get("stop").disabled,false);
  await second.get("stop").emit("click");
  assert.equal(second.get("enableSound").disabled,false);
  assert.equal(second.audio.closed,1);
  ready(true); await pending;
  assert.equal(second.audio.closed,1); assert.equal(second.audio.hits.length,0);
});

test("a second explicit audio tap can resume a pending activation without duplicate drum hits", async () => {
  const app=fixture(); let ready;
  app.audio.state="suspended";
  app.audio.resume=()=>new Promise(resolve=>{ready=resolve;});
  const first=app.get("enableSound").emit("click");
  app.audio.resume=async()=>{app.audio.state="running";ready(true);return true;};
  await app.get("enableSound").emit("click"); await first;
  assert.equal(app.audio.hits.length,1);
  assert.equal(app.get("stop").disabled,false);
});

test("hidden motion stays active until the page freezes", async () => {
  const app=fixture(); await app.get("startMotion").emit("click");
  app.document.hidden=true; await app.document.emit("visibilitychange");
  assert.notEqual(app.get("motionStatus").textContent,"Motion off");
  await app.motion(0,0); await app.motion(0,70); await app.motion(20,80);
  const count=app.audio.hits.length;assert.ok(count>0);await app.document.emit("freeze");
  assert.ok(app.audio.released>0); assert.equal(app.get("motionStatus").textContent,"Motion off");
  await app.motion(0,0); await app.motion(0,70); await app.motion(20,80);
  assert.equal(app.audio.hits.length,count);
});

test("kit changes reach touch, keyboard, motion and test sound without remapping a custom pen voice twice",async()=>{
  const app=fixture(), pads=app.get("pads").children;
  await app.get("startMotion").emit("click");await app.motion(0,0);await app.motion(0,70);
  app.get("penKitSound").value="darbuka";await app.window.emit("tihulu-drum-bank");
  await app.motion(13,80);
  assert.equal(app.audio.hits.length,0,"A kit change must stay silent and discard the armed stroke");
  assert.equal(pads[0].dataset.sound,"darbukaDum");
  assert.equal(app.get("strikePad").children[1].textContent,"Darbuka tek");
  await app.get("enableSound").emit("click");
  await pads[1].emit("pointerdown");
  await app.document.emit("keydown",{key:"d"});
  app.get("strikePad").value="snare";
  await app.motion(0,100);await app.motion(0,170);await app.motion(12,180);
  app.sendPenHit("snare",.8,"pen",.5);
  assert.deepEqual(app.audio.hits.map(([id])=>id),["darbukaDum","darbukaTek","darbukaKa","darbukaTek","snare"]);
  assert.equal(app.audio.hits.at(-1)[1],.4);
  app.get("penKitSound").value="brushes";await app.window.emit("tihulu-drum-bank");
  await pads[1].emit("click");
  assert.equal(app.audio.hits.at(-1)[0],"brushTap");
});
