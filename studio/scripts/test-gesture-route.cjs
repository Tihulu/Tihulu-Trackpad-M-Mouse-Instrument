const {test} = require("node:test");
const assert = require("node:assert/strict");
const {execFileSync} = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const {pathToFileURL} = require("node:url");

async function rehearse(frame, scenario) {
  const win = frame.contentWindow, doc = frame.contentDocument;
  const get = id => doc.getElementById(id);
  const choose = (id, value) => {
    get(id).value = value;
    get(id).dispatchEvent(new win.Event("change"));
  };
  const check = (ok, message) => { if (!ok) throw Error(message); };
  const names = ["Logic Pro Virtual In", "NoSpeaker Haptic MIDI In"];
  const access = new win.EventTarget(), sent = [];
  access.outputs = new Map(names.map(name => [name, {id:name, name, state:"connected", send:bytes=>sent.push([...bytes])}]));
  win.navigator.requestMIDIAccess = async () => access;

  if (scenario === "layout") {
    for (const [width,height] of [[320,568],[390,844],[768,1024],[1280,800]]) {
      frame.style.width = width+"px"; frame.style.height = height+"px";
      for (const id of ["testSound","start"]) {
        const button = get(id), rect = button.getBoundingClientRect();
        const hit = doc.elementFromPoint(rect.x+rect.width/2,rect.y+rect.height/2);
        check(!button.disabled && rect.height>=44 && rect.top>=0 && rect.bottom<=height &&
          button.contains(hit), id+" is unreachable at "+width+"×"+height);
      }
      check(doc.documentElement.scrollWidth<=width,"Horizontal overflow at "+width);
      check(get("destination").innerText==="This device · synth","Initial output is ambiguous");
    }
    get("testSound").click();
    await new Promise(resolve => setTimeout(resolve,500));
    check(!get("start").disabled && get("synthReceipt").innerText.includes("C4"), "Local test result was lost");
  } else if (scenario === "routes") {
    choose("layout","helper");
    check(get("output").value==="midi" && get("start").disabled,"Helper without a port should wait");
    choose("layout","note");
    check(get("output").value==="synth" && !get("start").disabled,"Melody lost its selected synth after Helper");
    choose("output","midi");
    check(get("destination").innerText.includes("Choose a MIDI destination"),"Missing destination is unexplained");
    await get("logic").onclick();
    check(get("destination").innerText===names[0]+" · channel 1","Selected Logic route is missing");
    choose("port",names[1]); choose("channel","9"); choose("scale","rast53");
    check(get("destination").innerText===names[1]+" · trackpad vibration · notes start on channel 11",
      "Haptic function or first microtonal note channel is misleading");
    choose("layout","twoHelpers"); choose("layout","chord");
    check(get("output").value==="midi" && get("port").value===names[1],"Explicit MIDI destination was lost");
    access.outputs.delete(names[1]); access.dispatchEvent(new win.Event("statechange"));
    check(get("start").disabled && get("destination").innerText.includes("Choose a MIDI destination"),
      "Removed destination still appears playable");
  } else {
    choose("output","midi");
    await get("logic").onclick();
    choose("channel","9");
    choose("layout","chordHelper");
    check(!get("helperTargetBox") || get("helperTargetBox").hidden,"Standard MIDI exposed a per-note target");
    choose("scale","rast53");
    check(get("helperTargetBox") && !get("helperTargetBox").hidden && get("channelLabel").innerText==="Primary channel",
      "Microtonal MIDI is missing its target or primary channel");
    if (scenario === "cameraHelper") {
      check(get("helperTarget").value==="camera","Camera chords need the Helper by default");
      check(get("destination").innerText.includes("notes start on channel 11 · Helper on camera notes"),
        "Camera note channels are unclear");
      choose("helperA","pitch");
      check(get("route").innerText.includes("150 cents"),"Camera pitch range is unclear");
      choose("helperA","modulation");
      check(!get("route").innerText.includes("150 cents"),"Modulation shows the pitch range");
      choose("layout","chord");
      check(get("helperTargetBox").hidden && !get("destination").innerText.includes("Helper"),
        "Camera-only chord still shows a Helper");
    } else {
      choose("helperTarget","keyboard");
      check(get("destination").innerText.includes("notes start on channel 11 · Helper on keyboard channel 9"),
        "Keyboard and camera channels are unclear");
      get("swap").click();
      choose("layout","helper");
      check(get("helperTargetBox").hidden && get("channelLabel").innerText==="MIDI channel" &&
        get("destination").innerText===names[0]+" · channel 9",
        "Keyboard-only Helper still shows per-note camera channels");
      choose("layout","noteHelper");
      choose("channel","16");
      check(get("helperTarget").value==="keyboard" && get("destination").innerText.includes(
        "notes start on channel 1 · Helper on keyboard channel 16"),"Saved keyboard target or channel wrap lost");
      choose("output","synth");
      check(get("helperTargetBox").hidden && get("destination").innerText==="This device · synth",
        "Local synth shows an external target");
    }
  }
  check(sent.length===0,"Configuration or a local synth test emitted MIDI");
}

for (const [scenario,title] of [
  ["layout","Hand Studio offers a reachable synth test and camera start on phone, tablet and desktop"],
  ["routes","visiting Helper preserves the chosen instrument output and feedback follows the actual MIDI port"],
  ["cameraHelper","mixed microtonal MIDI defaults to camera notes and explains pitch range only for pitch bend"],
  ["keyboardHelper","keyboard target follows the primary channel across swap, Helper-only, synth and MIDI"]
]) test(title, () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(),"tihulu-first-sound-"));
  try {
    const resources = path.join(__dirname,"../Resources/gesture-player");
    for (const name of ["index.html","style.css","player.mjs","music.mjs","output.mjs","legend.mjs","keyboard-bridge.mjs","expressive-helpers.mjs"])
      fs.copyFileSync(path.join(resources,name),path.join(directory,name));
    fs.writeFileSync(path.join(directory,"standalone-tracker.mjs"),"export function loadPlayerTracker(){throw Error('Unexpected camera start')}");
    const driver = 'const frame=document.querySelector("iframe"); frame.onload=()=>('+rehearse+')(frame,'+
      JSON.stringify(scenario)+').then(()=>document.body.dataset.result="pass",e=>document.body.dataset.result=e.message);';
    const file = path.join(directory,"fixture.html");
    fs.writeFileSync(file,'<!doctype html><body><iframe src="index.html" allow="autoplay"></iframe><script>'+driver+'</script></body>');
    const exe = [process.env.CHROME_BIN,"/usr/bin/google-chrome","/usr/bin/chromium",
      "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"].find(p => p && fs.existsSync(p));
    assert.ok(exe,"Chromium is required to test the player");
    const args=["--headless","--disable-gpu","--disable-dev-shm-usage","--no-first-run","--allow-file-access-from-files",
      "--autoplay-policy=no-user-gesture-required","--window-size=1400,1200","--force-device-scale-factor=1",
      "--virtual-time-budget=4000","--user-data-dir="+path.join(directory,"profile"),"--dump-dom",pathToFileURL(file).href];
    if (process.getuid?.()===0 || process.env.CHROME_NO_SANDBOX==="1") args.unshift("--no-sandbox");
    const dom = execFileSync(exe,args,{encoding:"utf8",stdio:["ignore","pipe","pipe"],timeout:20000});
    assert.equal(dom.match(/<body[^>]* data-result="([^"]+)"/)?.[1],"pass");
  } finally { fs.rmSync(directory,{recursive:true,force:true}); }
});
