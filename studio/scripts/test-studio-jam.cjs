// SPDX-License-Identifier: AGPL-3.0-or-later
const test = require("node:test"), assert = require("node:assert/strict");
const fs = require("node:fs"), os = require("node:os"), path = require("node:path");
const {execFileSync} = require("node:child_process"), {pathToFileURL} = require("node:url");

// The macOS receiver fixture tests the real CoreMIDI transport. Here only the
// two endpoints are simulated. Both pages run their packaged output/routing code.
function nativeFixture(isCamera) {
  window.wire = [];
  const camPort = {id:"hand",name:"Tihulu Hand Studio Out"};
  window.webkit = {messageHandlers:{tihuluMIDI:{async postMessage(message) {
    if (message.op === "open") return {
      inputs:isCamera ? [] : [camPort],
      output:{id:"studio-out",name:isCamera ? camPort.name : "Tihulu Gamepad Studio Out"},
    };
    if (message.op === "input") window.listenToCamera = message.enabled;
    if (message.op === "send") {
      window.wire.push([...message.bytes]);
      const gamepad = window.parent.document.querySelector("#gamepad").contentWindow;
      if (isCamera && gamepad.listenToCamera) gamepad.TihuluStudioMIDI.receive(camPort.id,message.bytes);
    }
    return true;
  }}}};
}

async function rehearse() {
  const gamepad = document.querySelector("#gamepad").contentWindow;
  const camera = document.querySelector("#camera").contentWindow;
  const doc = gamepad.document, click = s => doc.querySelector(s).click();
  const choose = (selector,value) => {
    const el=doc.querySelector(selector); el.value=value;
    el.dispatchEvent(new gamepad.Event("change",{bubbles:true}));
  };
  const pause = ms => new Promise(resolve=>setTimeout(resolve,ms));
  async function wait(condition,label) {
    for (let i=0;i<100;i++) { if (condition()) return; await pause(20); }
    throw Error("Missing "+label);
  }
  await wait(()=>camera.fixtureGesture && doc.querySelector("#role-select"),"studio startup");
  const camOut=(await camera.navigator.requestMIDIAccess()).outputs.get("studio-out");
  const hands=await camera.fixtureGesture({mode:"midi",port:camOut,channel:4});
  click("#midi-button"); await wait(()=>doc.querySelector("#toast").textContent.includes("MIDI ready"),"Gamepad MIDI");
  const player=i=>click('[data-select-player="'+i+'"]');
  for (const [i,preset,style] of [[1,"bass-seq","root"],[2,"synth-seq","up"]]) {
    player(i); choose("#role-select","pads"); choose("#pad-preset",preset);
    choose("#sequence-style",style); choose("#sequence-source","3");
    choose("#sequence-rate","1/16"); choose("#sequence-tempo","200");
    click('[data-output="midi"][data-player="'+i+'"]');
  }
  player(0); click('[data-output="midi"][data-player="0"]');
  click('[data-view="routing"]'); choose("#input-select","hand");
  await wait(()=>gamepad.listenToCamera,"camera subscription");
  choose("#input-target","3"); choose("#input-channel","4");
  click('[data-view="play"]'); click("#start-button");
  await wait(()=>doc.querySelector("#start-button").textContent.includes("Stop"),"transport start");
  const noteOns=(ch,from=0)=>gamepad.wire.slice(from).filter(([s,,v])=>s===143+ch && v>0).map(m=>m[1]);
  async function chord(notes,root) {
    const start=gamepad.wire.length;
    hands.update(notes);
    await wait(()=>noteOns(2,start).includes(root) && notes.every(n=>noteOns(3,start).includes(n)),"bass and synth "+notes);
    if (noteOns(2,start).some(n=>n!==root) || noteOns(3,start).some(n=>!notes.includes(n))) throw Error("Previous chord leaked");
  }
  await chord([60,64,67],36);
  const pad=doc.querySelector('[data-pad="0"]');
  const hit=type=>pad.dispatchEvent(new gamepad.PointerEvent(type,{pointerId:1,button:0,bubbles:true}));
  hit("pointerdown"); await wait(()=>noteOns(10).includes(36),"independent kick"); hit("pointerup");
  await chord([62,65,69],38);
  hands.update([]); await pause(180);
  const length=gamepad.wire.length;
  await pause(250);
  if (gamepad.wire.length!==length) throw Error("Generated output continued after release");
  const held=new Set();
  for (const [status,note,velocity] of gamepad.wire) {
    const kind=status&240,key=(status&15)+"/"+note;
    if (kind===144 && velocity>0) held.add(key);
    if (kind===128 || (kind===144 && velocity===0)) held.delete(key);
  }
  if (held.size || camera.wire.filter(m=>(m[0]&240)===144 && m[2]>0).length!==6) throw Error("Unbalanced studio notes");
}

test("Hand Studio holds C then D minor for Gamepad bass and synth while the drum channel stays independent",()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),"tihulu-studio-jam-"));
  try {
    const resources=path.join(__dirname,"../Resources");
    fs.mkdirSync(path.join(dir,"shared"));
    for(const entry of fs.readdirSync(path.join(resources,"shared"),{withFileTypes:true})) {
      if(entry.isFile() && /\.(?:m?js|css)$/.test(entry.name))
        fs.copyFileSync(path.join(resources,"shared",entry.name),path.join(dir,"shared",entry.name));
    }
    fs.copyFileSync(path.join(resources,"studio-midi.js"),path.join(dir,"studio-midi.js"));
    // Gamepad uses the same synthesizer and panel modules as Pocket. Preserve
    // their production sibling path while the two studio pages run unchanged.
    const sharedPanel=path.join(dir,"mobile-studio");fs.mkdirSync(sharedPanel);
    for(const entry of fs.readdirSync(path.join(resources,"mobile-studio"),{withFileTypes:true})) {
      if(entry.isFile() && /\.(?:m?js|css)$/.test(entry.name))
        fs.copyFileSync(path.join(resources,"mobile-studio",entry.name),path.join(sharedPanel,entry.name));
    }
    for(const [frame,source] of [["gamepad","gamepad-studio"],["camera","gesture-player"]]) {
      const dest=path.join(dir,frame);fs.mkdirSync(dest);
      for(const entry of fs.readdirSync(path.join(resources,source),{withFileTypes:true})) {
        if (!entry.isFile()) continue;
        const original=path.join(resources,source,entry.name),copy=path.join(dest,entry.name);
        if (entry.name!=="index.html") { fs.copyFileSync(original,copy);continue; }
        const fixture='<script>('+nativeFixture+')('+String(frame==="camera")+')</script><script src="../studio-midi.js"></script>';
        const api=frame==="camera"?'<script type="module">import {createGestureOutput} from "./output.mjs"; window.fixtureGesture=createGestureOutput;</script>':"";
        fs.writeFileSync(copy,fs.readFileSync(original,"utf8").replace("<head>","<head>"+fixture+api));
      }
    }
    const html=path.join(dir,"jam.html");
    fs.writeFileSync(html,'<!doctype html><body><iframe id="gamepad" src="gamepad/index.html" allow="autoplay"></iframe><iframe id="camera" src="camera/index.html" allow="autoplay"></iframe><script>window.onload=()=>('+rehearse+')().then(()=>document.body.dataset.result="pass",e=>document.body.dataset.result=String(e));</script></body>');
    const browser=[process.env.CHROME_BIN,"/usr/bin/google-chrome","/usr/bin/chromium","/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"].find(p=>p && fs.existsSync(p));
    assert.ok(browser,"Chromium is required for the two-studio jam test");
    const args=["--headless","--disable-gpu","--disable-dev-shm-usage","--no-first-run","--allow-file-access-from-files","--autoplay-policy=no-user-gesture-required","--virtual-time-budget=12000","--user-data-dir="+path.join(dir,"profile"),"--dump-dom",pathToFileURL(html).href];
    if (process.getuid?.()===0 || process.env.CHROME_NO_SANDBOX==="1") args.unshift("--no-sandbox");
    const dom=execFileSync(browser,args,{encoding:"utf8",stdio:["ignore","pipe","pipe"],timeout:22000});
    assert.equal(dom.match(/<body[^>]* data-result="([^"]+)"/)?.[1],"pass");
  } finally { fs.rmSync(dir,{recursive:true,force:true}); }
});
