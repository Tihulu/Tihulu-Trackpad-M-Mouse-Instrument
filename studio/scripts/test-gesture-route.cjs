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
  } else if (scenario === "tuning") {
    const catalogueIDs = new Set();
    const groups = [...get("scaleGroup").options].map(option => option.value);
    for (const group of groups) {
      choose("scaleGroup", group);
      for (const option of get("scale").options) {
        check(!catalogueIDs.has(option.value), "Scale shown twice in collection menus");
        catalogueIDs.add(option.value);
      }
    }
    check(catalogueIDs.size >= 107 && ["jazz.dorian", "classical.Major", "tr.ussak-lower2", "ar.rast"]
      .every(id => catalogueIDs.has(id)), "Studio choices missing");
    choose("scaleGroup", "Turkish / Ottoman"); choose("scale", "tr.ussak-lower2");
    check(get("scaleCommas").textContent.includes("0 · 6 · 13") && get("scaleCents").textContent.includes("135.85") &&
      get("scaleSource").textContent.includes("Panteli"), "Uşşak comma variant or source lost");
    choose("scaleGroup", "Levant / Arabic"); choose("scale", "ar.jins-sikah");
    check(get("guideLanes").querySelectorAll(".pitchBand").length === 3 &&
      get("scaleRange").textContent.includes("finite") && get("scaleCommas").hidden, "Finite profile wrapped or stale commas shown");
    choose("layout","fingerChords"); choose("chordBank","custom");
    check(get("fingerSlot1").querySelector('option[value="4/3"]').disabled, "Out-of-range finger slot enabled");
    choose("layout","note"); choose("scaleGroup","Mathematical / experimental"); choose("scale","edo.128");
    check(get("guideLanes").querySelectorAll(".pitchBand").length === 8 && get("firstDegree").options.length === 129,
      "Dense tuning needs a readable window and all available starting degrees");
    choose("firstDegree", "120");
    check(get("guideLanes").querySelector(".pitchBand").dataset.degree === "120" &&
      get("guideLanes").textContent.includes("B4 +25¢"), "Dense tuning window lost its exact upper pitches");
    choose("firstDegree", "128");
    check(get("guideLanes").querySelectorAll(".pitchBand").length === 1 &&
      get("guideLanes").textContent.includes("C5"), "Dense tuning octave endpoint is inaccessible");
    frame.style.width="320px"; frame.style.height="568px";
    get("scaleRange").closest("details").open=true;
    check(doc.documentElement.scrollWidth <= 320, "Tuning details overflow a narrow phone at " + doc.documentElement.scrollWidth + "px");
    async function importJSON(value) {
      const transfer = new win.DataTransfer();
      transfer.items.add(new win.File([JSON.stringify(value)], "scale.json", {type:"application/json"}));
      get("importScales").files = transfer.files;
      get("importScales").dispatchEvent(new win.Event("change"));
      for (let i=0; i<100; i++) {
        if (get("importStatus").textContent) break;
        await new Promise(resolve=>setTimeout(resolve,10));
      }
    }
    const scale = {name:"My Rast", intervals:[0,2,4], centOffsets:{"2":-19}, allowEqualTemperedMIDI:false};
    await importJSON([{id:"cff8be34-823e-4ec3-98db-201840e09b9d",scale,root:36,favorite:true}]);
    check(get("scaleGroup").value==="My scales" && get("root").value==="36" &&
      get("scale").selectedOptions[0].textContent.includes("★ My Rast") && get("scaleCents").textContent.includes("181") &&
      get("guideLanes").textContent.includes("D2 -19¢"), "Imported root, favorite, or pitch lost");
    const current = get("scale").value;
    get("importStatus").textContent="";
    await importJSON([{scale}]);
    check(get("scale").value === current && get("importStatus").textContent.includes("valid ID"),
      "Invalid import replaced the playing selection");
    get("importStatus").textContent="";
    await importJSON({...scale,name:"Other"});
    check(get("scale").value==="personal.single" && get("scale").options.length===1 &&
      get("root").value==="36", "Raw CustomScale import failed or old library remained");
    const keyboard = {format:"com.tihulu.instrument.hand-studio-keyboard",version:1,
      name:"Uşşak · applied",tonic:60,firstInput:60,commaDivisions:53,source:"Native World editor",note:"Applied key cents",
      keys:[{input:48,pitch:48},{input:60,pitch:60},{input:62,pitch:61.64875},{input:61,pitch:62.5025},{input:74,pitch:73.905}]};
    get("importStatus").textContent="";
    await importJSON(keyboard);
    check(get("scale").value==="personal.keyboard" && get("firstDegree").value==="1" &&
      get("rootLabel").textContent==="Transpose" && get("root").selectedOptions[0].textContent==="0 semitones" &&
      get("guideLanes").textContent.includes("D4 -35¢") &&
      get("nativeMapping").textContent.includes("Original keyboard tonic C4") &&
      get("scaleCommas").textContent.includes("7.282"), "Current native tuning lost cents, tonic, window or fractional commas");
    choose("root","49");
    check(get("guideLanes").textContent.includes("E♭4 -35¢"), "Imported finite tuning transposition rounded its pitches");
    choose("scaleGroup","Classical & chord scales");
    check(get("rootLabel").textContent==="Root" && get("nativeMapping").hidden, "Native snapshot UI leaked into built-in tunings");
    const bytes = new TextEncoder().encode(JSON.stringify(keyboard));
    const encoded = win.btoa(String.fromCharCode(...bytes)).replaceAll("+","-").replaceAll("/","_").replaceAll("=","");
    win.location.hash="tihuluTuning="+encoded;
    await new Promise(resolve=>setTimeout(resolve,30));
    check(get("scale").value==="personal.keyboard" && !win.location.hash &&
      get("guideLanes").textContent.includes("D4 -35¢"), "Native camera handoff did not apply or consume its fragment");
  } else if (scenario === "routes") {
    const helperChoice=[...get("layout").options].find(option=>option.textContent==="Helper only");
    check(helperChoice?.value==="multiHelper","The normal Helper choice does not open selectable effects");
    choose("layout",helperChoice.value);
    check(!get("cameraEffects").hidden && get("cameraEffects").previousElementSibling.querySelector("#layout") &&
      get("expandHelper").hidden,"Helper effects require an extra disclosure or appear below unrelated tuning");
    for (const [width,height] of [[320,568],[390,844],[1280,800]]) {
      frame.style.width=width+"px";frame.style.height=height+"px";
      const choices=[...doc.querySelectorAll("#effectChoices label")].filter(label=>!label.hidden);
      check(choices.length===5 && doc.documentElement.scrollWidth<=width,"Helper effects overflow the viewport");
      for (const label of choices) {
        const bounds=label.getBoundingClientRect();
        check(bounds.width>0 && bounds.height>=44 && bounds.left>=0 && bounds.right<=width &&
          label.querySelector("small").textContent.length>0,"An effect lacks a readable gesture or tap target");
      }
    }
    choose("layout","helper");
    check(get("layout").selectedOptions[0].textContent.includes("one height control"),"The positional Helper is indistinguishable from combined gestures");
    check(get("output").value==="midi" && get("start").disabled,"Helper without a port should wait");
    check(!get("expandHelper").hidden && !get("expandHelper").disabled, "Simple Helper has no route to multiple effects");
    choose("helperA","expression");
    get("expandHelper").click();
    const expression=doc.querySelector('#effectChoices input[value="expression"]');
    check(get("layout").value==="multiHelper" && expression.checked && doc.activeElement===expression &&
      doc.querySelectorAll('#effectChoices input:checked').length===1 && get("expandHelper").hidden,
      "Simple Helper failed to carry its active effect to the checkboxes");
    choose("layout","note");
    check(get("output").value==="synth" && !get("start").disabled,"Melody lost its selected synth after Helper");
    choose("output","midi");
    check(get("destination").innerText.includes("Choose a MIDI destination"),"Missing destination is unexplained");
    await get("logic").onclick();
    check(get("destination").innerText===names[0]+" · channel 1","Selected Logic route is missing");
    choose("port",names[1]); choose("channel","9"); choose("scaleGroup","Turkish / Ottoman"); choose("scale","tr.rast");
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
    choose("scaleGroup","Turkish / Ottoman"); choose("scale","tr.rast");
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
  ["tuning","Studio collections, finite ranges, comma variants and personal scales reach the camera on a narrow phone"],
  ["routes","visiting Helper preserves the chosen instrument output and feedback follows the actual MIDI port"],
  ["cameraHelper","mixed microtonal MIDI defaults to camera notes and explains pitch range only for pitch bend"],
  ["keyboardHelper","keyboard target follows the primary channel across swap, Helper-only, synth and MIDI"]
]) test(title, () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(),"tihulu-first-sound-"));
  try {
    const resources = path.join(__dirname,"../Resources/gesture-player");
    for (const name of ["index.html","style.css","player.mjs","music.mjs","scale-catalog.mjs","practice-scales.mjs","output.mjs","legend.mjs","keyboard-bridge.mjs","expressive-helpers.mjs"])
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
