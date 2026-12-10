const {gestureFixture} = require('./gesture-fixture.cjs');
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");
const { pathToFileURL } = require("node:url");

// The actual player, mapper and MIDI output run in Chromium. The fixture controls video timestamps,
// track events and model predictions, including frames a browser could queue just before unmute.
function landmarks(count, {angle=0, mirror=false, cx=.5, cy=.62, width=640, height=480} = {}) {
  const p = Array.from({length:21}, () => [0,0]);
  p[1]=[-.24,-.3];p[2]=[-.47,-.48];
  p[3]=count===5?[-.67,-.65]:[-.44,-.65];
  p[4]=count===5?[-.86,-.74]:[-.25,-.76];
  const knuckles=[[-.4,-.9],[0,-1],[.27,-.94],[.54,-.8]];
  for(let f=0;f<4;f++) {
    const [x,y]=knuckles[f], i=5+4*f;
    p[i]=[x,y];p[i+1]=[x,y-.32];
    p[i+2]=[x+.025,y-(f<count?.54:.19)];
    p[i+3]=[x+.02,y-(f<count?.78:.04)];
  }
  return p.map(([x,y]) => {
    const rx=x*Math.cos(angle)-y*Math.sin(angle),ry=x*Math.sin(angle)+y*Math.cos(angle);
    return {x:cx+.13*rx*(mirror?-1:1)*height/width,y:cy+.13*ry};
  });
}

async function rehearse(scenario) {
  const get = id => document.getElementById(id);
  const check = (value, message) => { if (!value) throw Error(message); };
  const tick = () => new Promise(resolve => setTimeout(resolve, 0));
  function openScore() {
    get("openPresets").click();
    for (const [id,value] of [["presetGroup","world"],["presetTradition","Turkish / Anatolian"],["presetChoice","kimseye-etmem-sikayet"]]) {
      get(id).value=value;get(id).dispatchEvent(new Event("change"));
    }
    get("songWorkspace").click();
  }
  let now = 100, mediaTime = 0, callback = null, pinched = false, permission = false, givePermission;
  let requests = 0, track;
  const midi = [];
  let modelChecks=0,decoded=0,offscreen=false,inferenceDelay=0;
  const portrait = scenario === "portraitGuide";
  const width = portrait ? 720 : 640, height = portrait ? 1280 : 480;
  const video = get("video");
  Object.defineProperty(performance, "now", {value: () => now});
  Object.defineProperties(video, {
    srcObject: {writable:true, value:null}, readyState:{value:4}, videoWidth:{value:width}, videoHeight:{value:height},
    currentTime:{get:() => mediaTime}
  });
  video.getVideoPlaybackQuality=()=>({totalVideoFrames:decoded,droppedVideoFrames:0});
  video.play = scenario==="startupMute" ? () => new Promise(()=>{}) : async () => {};
  video.requestVideoFrameCallback = fn => { callback=fn; return 1; };
  video.cancelVideoFrameCallback = () => { callback=null; };
  if(scenario==="qualityOnly")video.requestVideoFrameCallback=undefined;
  const watches = new Map();
  let timerId = 1;
  window.setInterval = fn => { watches.set(++timerId,fn); return timerId; };
  window.clearInterval = id => watches.delete(id);
  const watch = () => {for(const checkTime of watches.values()) checkTime();};
  const port = {id:"logic", name:"Logic Pro Virtual In", state:"connected", send: bytes=>midi.push([...bytes])};
  const access = Object.assign(new EventTarget(), {outputs:new Map([[port.id,port]])});
  navigator.requestMIDIAccess = async () => access;
  function unplug(){
    port.state="disconnected";access.outputs.delete(port.id);
    access.dispatchEvent(new Event("statechange"));
  }
  navigator.mediaDevices.getUserMedia = async () => {
    ++requests;
    const ownTrack = Object.assign(new EventTarget(), {
      label:"Fixture camera", muted:false, readyState:"live", stop(){ this.readyState="ended"; }
    });
    const stream = {getTracks:()=>[ownTrack], getVideoTracks:()=>[ownTrack]};
    track=ownTrack;
    if(permission) { permission=false; await new Promise(resolve=>{givePermission=resolve;}); }
    return stream;
  };
  navigator.mediaDevices.enumerateDevices = async () => [];
  let guidePoints, guideHands, missing = false;
  let delayPose = false, finishPose, fingerSide = "Left";
  function readPose() {
    if(scenario==="recognitionCadence")now+=80;
    now+=inferenceDelay;
    if(missing) return {landmarks:[]};
    if(guideHands) return {landmarks:guideHands};
    if(guidePoints) return scenario==="slowFingerGroove"
      ? {landmarks:[guidePoints],handedness:[[{categoryName:fingerSide,score:.99}]]}
      : {landmarks:[guidePoints]};
    modelChecks++;
    const points = Array.from({length:21},()=>({x:.5,y:.7}));
    points[0].y=.78;points[9].y=.62;points[4]={x:.45,y:.55};points[8]={x:pinched?.455:.64,y:.55};
    if(offscreen)for(const point of points)point.x-=1;
    return {landmarks:[points],handedness:[[{categoryName:"Left",score:.99}]]};
  }
  window.fixtureDetection = () => {
    const pose=readPose();
    if (delayPose) return new Promise(resolve=>{finishPose=()=>resolve(pose);});
    return pose;
  };
  const events = kind => midi.filter(bytes => (bytes[0]>>4)===kind).length;
  function frame(age=0){
    now+=55;mediaTime+=.055;
    const next=callback;callback=null;
    if(next)next(now,age===null ? {mediaTime} : {mediaTime,captureTime:now-age});
  }
  async function sampleWithLiveVideo(framesWhileRunning=2) {
    // Capture every 55 ms while one inference is in flight. The usual
    // result is 110 ms old, and consecutive analyzed captures are 165 ms apart.
    finishPose=null;delayPose=true;frame();watch();
    check(typeof finishPose==="function","The live camera did not send a frame for recognition");
    for(let i=0;i<framesWhileRunning;i++){frame();watch();}
    finishPose();await tick();delayPose=false;
  }
  function mute(value){
    track.muted=value;
    track.dispatchEvent(new Event(value ? "mute":"unmute"));
  }
  await new Promise(resolve=>{window.beginCameraTest=resolve;});
  get("output").value="midi";get("output").dispatchEvent(new Event("change"));
  await get("logic").onclick();
  check(get("port").value==="logic","fixture MIDI route unavailable");

  if(scenario==="numericCameraSettings") {
    const choose=(id,value)=>{get(id).value=value;get(id).dispatchEvent(new Event("change"));};
    const rejected=[];
    window.addEventListener("unhandledrejection",event=>rejected.push(String(event.reason)));
    for(const [id,value] of [["fingerDebounce",""],["fingerDebounce","39"],["fingerDebounce","501"],
      ["fingerFrames",""],["fingerFrames","0"],["fingerFrames","2.5"],["fingerFrames","6"]]) {
      choose("fingerDebounce","100");choose("fingerFrames","2");choose(id,value);
      check(get("start").disabled && get("cameraSettingsStatus").textContent.includes(id==="fingerDebounce"?"40":"whole number"),
        "Invalid camera numeric field has no clear gate: "+id+" "+value);
      get("start").click();await tick();
      check(requests===0 && midi.length===0,"Invalid camera settings requested a device or sent MIDI");
    }
    openScore();await tick();choose("songMode","chords");
    check(get("songCamera").disabled,"Song camera entry bypassed invalid finger checks");
    choose("fingerDebounce","500");choose("fingerFrames","5");
    check(!get("start").disabled && !get("songCamera").disabled && !get("cameraSettingsStatus").textContent,
      "Valid numeric endpoints failed to re-enable both camera entries");
    get("songCamera").click();await tick();
    guidePoints=window.fingerFixture(3);
    for(let i=0;i<11;i++)frame();
    check(events(9)>0 && requests===1 && rejected.length===0,"Valid maximum debounce/check settings did not play cleanly");
    get("songStop").click();await tick();
    check(events(9)===events(8) && !get("songCamera").disabled,"Numeric validation recovery left notes or a locked entry");
    return;
  }
  if(scenario==="songNativeHandoff") {
    const choose=(id,value)=>{get(id).value=value;get(id).dispatchEvent(new Event("change"));};
    const saved={name:"Before Song",intervals:[0,2,4,7],centOffsets:{"2":-17},allowEqualTemperedMIDI:false};
    const transfer=new DataTransfer();transfer.items.add(new File([JSON.stringify(saved)],"before-song.json",{type:"application/json"}));
    get("importScales").files=transfer.files;get("importScales").dispatchEvent(new Event("change"));
    for(let i=0;i<50 && get("scale").value!=="personal.single";i++)await tick();
    check(get("scale").value==="personal.single","The initial personal tuning did not load");
    openScore();await tick();
    choose("songStyle","western");choose("song-chord-voice-2-cents","-12.5");choose("songChordName","Remember my Gm");
    const keyboard={format:"com.tihulu.instrument.hand-studio-keyboard",version:1,
      name:"Uşşak · applied",tonic:60,firstInput:60,commaDivisions:53,source:"Native World editor",note:"Applied key cents",
      keys:[{input:48,pitch:48},{input:60,pitch:60},{input:62,pitch:61.64875},{input:61,pitch:62.5025},{input:74,pitch:73.905}]};
    const bytes=new TextEncoder().encode(JSON.stringify(keyboard));
    const fragment="tihuluTuning="+btoa(String.fromCharCode(...bytes)).replaceAll("+","-").replaceAll("/","_").replaceAll("=","");
    get("songPlay").click();await tick();
    const songScale=get("scale").value;
    location.hash=fragment;await tick();await tick();
    check(!get("songPanel").hidden && get("scale").value===songScale && !get("songPause").disabled && location.hash,
      "A busy native handoff changed or stopped the live Song");
    get("songStop").click();await tick();
    location.hash="";await tick();location.hash=fragment;
    for(let i=0;i<50 && location.hash;i++)await tick();
    check(get("songPanel").hidden && document.body.dataset.workspace==="free" &&
      get("scale").value==="personal.keyboard" && !location.hash && get("rootLabel").textContent==="Transpose",
      "Native handoff did not leave Song and consume the exact keyboard tuning");
    check(get("guideLanes").textContent.includes("D4 -35¢"),"Handoff rounded the applied native cents");
    const {getGestureLegend}=await import("./music.mjs");
    const lane=getGestureLegend({scale:get("scale").value,root:Number(get("root").value),
      firstDegree:Number(get("firstDegree").value),degreeCount:Number(get("degreeCount").value)}).lanes.find(lane=>Math.abs(lane.pitch-61.64875)<1e-8);
    guidePoints=window.fingerFixture(5);
    const center=[0,5,9,13,17].reduce((sum,index)=>sum+guidePoints[index].y,0)/5;
    guidePoints.forEach(point=>point.y+=lane.y-center);
    get("start").click();await tick();frame();guidePoints[4]={...guidePoints[8]};frame();
    const on=midi.filter(([s])=>(s>>4)===9).at(-1);
    const bend=midi.filter(([s])=>(s>>4)===14 && (s&15)===(on[0]&15)).at(-1);
    const pitch=on[1]+(bend[1]+(bend[2]<<7)-8192)*2/8192;
    check(Math.abs(pitch-61.64875)<.001,"Native handoff camera used the Song tuning or rounded the keyboard pitch");
    get("stop").click();await tick();
    openScore();await tick();
    check(get("songStyle").value==="western" && get("songChordName").value==="Remember my Gm" &&
      Number(get("song-chord-voice-2-cents").value)===-12.5,"Native handoff discarded the edited Song draft");
    get("freeWorkspace").click();await tick();
    check(get("scale").value==="personal.keyboard" && get("guideLanes").textContent.includes("D4 -35¢"),
      "Returning from Song lost the newly handed-off keyboard tuning");
    check(events(9)===events(8),"Handoff workspace changes left a MIDI voice held");
    return;
  }
  if(scenario==="synthUnplug" || scenario==="synthTestUnplug"){
    get("output").value="synth";get("output").dispatchEvent(new Event("change"));
    if(scenario==="synthTestUnplug"){
      get("testSound").click();
      unplug();await tick();
      check(!get("stop").disabled && !get("status").textContent.includes("disconnected"),
        "unplugging a former MIDI destination interrupted the local synth test");
      get("stop").click();await tick();
      return;
    }
    get("start").click();
    for(let i=0;i<80 && !callback;i++)await new Promise(resolve=>setTimeout(resolve,10));
    check(callback && track,"local synth camera did not start");
    frame();pinched=true;frame();
    unplug();await tick();frame();
    check(track.readyState==="live" && !get("stop").disabled && get("port").value==="" &&
      get("hands").textContent.match(/[A-G][♯♭#b]?\d/) && !midi.length,
      "unplugging an unused MIDI destination stopped the camera or sent MIDI");
    get("stop").click();await tick();
    return;
  }
  if (portrait) {
    const stage = get("stage");
    stage.style.width = "290px";
    stage.style.height = "218px";
    get("layout").value = "expressiveChords";
    get("layout").dispatchEvent(new Event("change"));
    const positions = [];
    for (const mirror of [true, false]) {
      get("mirror").checked = mirror;
      get("mirror").dispatchEvent(new Event("change"));
      get("start").click(); await tick();
      guidePoints = window.fingerFixture(3, {cx:.43, width, height});
      frame(); frame(); frame();
      const pointer = get("guidePointers").querySelector(".palmPointer");
      check(!pointer.hidden && pointer.textContent.includes("3 fingers · Em") &&
        pointer.textContent.includes("Expr") && pointer.textContent.includes("Filter"), "Live chord or expression missing");
      positions.push(parseFloat(pointer.style.left));
      const readout = pointer.querySelector(".palmReadout").getBoundingClientRect();
      for (let parent = pointer.parentElement; parent; parent = parent.parentElement) {
        if (["hidden", "clip", "auto", "scroll"].includes(getComputedStyle(parent).overflowX)) {
          const bounds = parent.getBoundingClientRect();
          check(readout.left >= bounds.left - 1 && readout.right <= bounds.right + 1,
            "Portrait camera clips the live chord readout at " + parent.id);
        }
      }
      get("stop").click(); await tick();
    }
    check(positions[0] > 50 && positions[1] < 50 && Math.abs(positions[0]+positions[1]-100)<.01,
      "Live pointer did not follow the mirrored hand");
    return;
  }
  if(scenario==="fingerGuide") {
    function choose(id, value){ get(id).value=value; get(id).dispatchEvent(new Event("change")); }
    choose("layout","expressiveChords");choose("chordBank","jazz");
    check(get("fingerLegend").children.length===5 && get("fingerLegend").textContent.includes("Cmaj7"),"Missing jazz guide");
    get("start").click(); await tick();
    const pose=(count,y=.62,angle=0)=>{
      guidePoints=window.fingerFixture(count,{cy:y,angle});
      frame();frame();frame();
    };
    pose(1);
    check(events(9)===4 && get("fingerLegend").querySelector('[data-state="playing"]')?.textContent.includes("Dm7"),"First jazz chord has no matching sound and legend");
    pose(0);
    check(events(8)===4 && !get("fingerLegend").querySelector('[data-state="playing"]'),"Fist failed to release the chord and guide");
    pose(3);
    const ons=midi.filter(e=>(e[0]>>4)===9).slice(-4).map(e=>e[1]);
    check(ons.join(",")==="60,64,67,71" && get("hands").textContent.includes("Cmaj7"),"Displayed third chord differs from its MIDI pitches");
    const attacks=events(9),ccBefore=midi.length;
    pose(3,.50,.30);
    const controls=midi.slice(ccBefore).filter(e=>(e[0]>>4)===11).map(e=>e[1]);
    check(events(9)===attacks && controls.includes(11) && controls.includes(74),"Expression/filter must change without reattacking the chord");
    get("stop").click();await tick();
    check(events(9)===events(8),"Released chord left held notes");return;
  }
  if (scenario === "helperSelection" || scenario === "chordSelection") {
    const keyboard = scenario === "helperSelection";
    const choose = (id,value) => {get(id).value=value;get(id).dispatchEvent(new Event("change"));};
    const checkbox = id => get("effectChoices").querySelector('input[value="'+id+'"]');
    const enabled = () => [...get("effectChoices").querySelectorAll("input:checked")].map(box=>box.value);
    const helperChoice=[...get("layout").options].find(option=>option.textContent==="Helpers");
    check(helperChoice?.value==="multiHelper","Helper only does not lead directly to effect checkboxes");
    choose("layout",keyboard?helperChoice.value:"expressiveChords");
    const effects = [...get("effectChoices").querySelectorAll("input")];
    check(effects.filter(el=>!el.closest("label").hidden).length === 9, "Wrong controls for this playing gesture");
    check(enabled().sort().join() === (keyboard?"filter,modulation,pitch,sustain":"expression,filter"),"Old layout defaults changed");
    for(const box of effects) if(box.checked)box.click();
    check(keyboard ? get("start").disabled && get("guideHints").textContent.includes("Select a camera effect") : !get("start").disabled,
      "No-effects state blocks notes or arms an empty keyboard Helper");
    checkbox("expression").click();
    check(checkbox("expression").closest("label").textContent.includes("Raise your palm"),"Expression alone lost the height gesture");
    if (!keyboard) {
      checkbox("modulation").click();
      check(checkbox("modulation").closest("label").textContent.includes("closer") &&
        checkbox("expression").closest("label").textContent.includes("Raise your palm"), "Chord gesture pair is ambiguous");
    }
    get("start").click(); await tick();
    check(effects.every(box=>box.disabled) && get("effectsHint").textContent.includes("Stop & release"),"Armed Helper checkboxes were mutable or gave no way to edit again");
    const pose = (cy, size=1) => {
      guidePoints=window.fingerFixture(3,{cy});
      const palm=guidePoints[0];
      guidePoints=guidePoints.map(p=>({...p,x:palm.x+(p.x-palm.x)*size,y:palm.y+(p.y-palm.y)*size}));
      frame();frame();frame();
    };
    pose(.65);
    const lastFrame=()=>midi.length;
    const initial=lastFrame();
    pose(.52);
    check(midi.slice(initial).some(([s,cc])=>(s>>4)===11 && cc===11),"Raising the hand failed to change selected expression");
    if(!keyboard) {
      const beforeSize=lastFrame();
      pose(.52,1.3);
      check(midi.slice(beforeSize).some(([s,cc])=>(s>>4)===11 && cc===1) && events(9)===3,
        "Proximity modulation failed or retriggered finger chord");
    }
    const readout=get("guidePointers").textContent;
    check(readout.includes("Expr") && !readout.includes("Filter") && !readout.includes("Bend") &&
      !readout.includes("Sustain") && !readout.includes("Vibrato") &&
      (keyboard?!readout.includes("Modulation"):readout.includes("Modulation")),
      "Disabled effects appear in the hand readout");
    missing=true;frame();now+=151;watch();
    get("stop").click();await tick();
    const cc=midi.filter(([s])=>(s>>4)===11);
    check(cc.length && cc.every(([,c])=>c===11 || (!keyboard && c===1)) && !events(14),
      "Camera sent an unchecked effect during movement, tracking loss, or cleanup");
    check(keyboard ? !events(9) && !events(8) : events(9)===3 && events(8)===3,"Camera notes or release count disagreed with selected mode");
    if(keyboard) {
      checkbox("modulation").click();
      check(checkbox("expression").closest("label").textContent.includes("closer") &&
        checkbox("modulation").closest("label").textContent.includes("Raise your palm"),"Independent expression and modulation gestures missing");
      checkbox("sustain").click(); get("sustainLatch").click();
      check(!get("latchBox").hidden && get("guideHints").textContent.includes("fist to toggle"),"Selected latch lacks its gesture");
      choose("layout","expressiveChords"); choose("layout","multiHelper");
      check(enabled().sort().join()==="expression,modulation,sustain","Layout change overwrote selected effects");
    }
    return;
  }
  if (scenario === "customChordPlayback") {
    const choose = (id,value) => {get(id).value=value;get(id).dispatchEvent(new Event("change"));};
    choose("layout","expressiveChords");
    get("editChordBank").click();
    choose("finger1-mode","intervals");
    choose("finger1-notes","0, 3.8, 7.02");
    choose("finger1-name","Edited first chord");
    choose("finger1-octave","-1");
    check(get("finger1-octave").value==="-1" && get("finger2-octave").value==="0",
      "Changing the first chord register altered another finger");
    check(get("channelLabel").textContent==="Primary channel", "Custom fractional intervals left MIDI in integer-note mode");
    get("start").click();await tick();
    guidePoints=window.fingerFixture(1);frame();frame();frame();
    const ons=midi.filter(bytes=>(bytes[0]>>4)===9);
    check(ons.map(bytes=>bytes[1]).join(",")==="48,52,55" && new Set(ons.map(bytes=>bytes[0]&15)).size===3,
      "Edited finger chord did not sound one octave down on its three MIDI members");
    const bends=ons.map(on=>midi.filter(bytes=>(bytes[0]>>4)===14 && (bytes[0]&15)===(on[0]&15)).at(-1));
    check(bends.map(bytes=>bytes[1]+(bytes[2]<<7)).join(",")==="8192,7373,8274",
      "Edited semitone intervals lost their cents on the MIDI wire");
    check(get("fingerLegend").querySelector('[data-state="playing"]').textContent.includes("Edited first chord"),
      "The playing guide lost the edited chord name");
    guidePoints=window.fingerFixture(0);frame();frame();frame();
    get("stop").click();await tick();
    check(events(9)===3 && events(8)===3,"Edited finger chord was reattacked or left a member sounding");
    return;
  }
  if (scenario === "mappedChordHelpers") {
    function choose(id, value) {
      const control = get(id);
      check(control && !control.disabled, "Unavailable control: " + id);
      control.value = value;
      check(control.value === value, "Unavailable option: " + id + " " + value);
      control.dispatchEvent(new Event("change"));
    }
    function pose(chordX, chordY, helperY) {
      guideHands = [window.fingerFixture(3, {cx:chordX, cy:chordY}),
        window.fingerFixture(4, {cx:.75, cy:helperY})];
      frame(); frame(); frame();
    }
    const lastCC = id => midi.filter(([status, cc]) => status >> 4 === 11 && cc === id).at(-1)?.[2];
    choose("layout", "fingerChordHelper");
    if (get("mirror").checked) get("mirror").click();
    for (const group of ["effectChoices", "effectChoicesB"])
      for (const box of get(group).querySelectorAll("input:checked")) box.click();
    for (const [group, id] of [["effectChoices","expression"], ["effectChoices","wah"], ["effectChoicesB","filter"]])
      get(group).querySelector('input[value="' + id + '"]').click();
    choose("helper-0-gesture-expression", "sideways");
    choose("helper-0-gesture-wah", "sideways");
    choose("helper-1-gesture-filter", "height");

    get("start").click(); await tick();
    pose(.24, .65, .65);
    const attacks = events(9);
    check(attacks === 3 && events(8) === 0, "Mapped finger chord did not start");
    check(get("helper-0-gesture-expression").disabled && get("helper-1-gesture-filter").disabled,
      "Armed movement settings can change during a held chord");
    const initial = [lastCC(11), lastCC(4), lastCC(74)];
    check(initial.every(Number.isFinite), "A checked Helper did not send its initial MIDI value");
    pose(.24, .48, .65);
    check(lastCC(11) === initial[0] && lastCC(4) === initial[1] && lastCC(74) === initial[2],
      "The previous height binding still controls the chord hand, or the other hand changed");
    pose(.36, .48, .65);
    check(lastCC(11) > initial[0] && lastCC(4) > initial[1] && lastCC(74) === initial[2],
      "One sideways movement did not drive both chosen outputs independently of the other hand");
    const expression = lastCC(11), wah = lastCC(4);
    pose(.36, .48, .46);
    check(lastCC(74) > initial[2] && lastCC(11) === expression && lastCC(4) === wah,
      "The second hand's height did not control its own filter");
    missing = true; frame(); missing = false; frame();
    check(events(9) === attacks && events(8) === 0, "Mapped movement or short tracking loss retriggered the held chord");
    get("stop").click(); await tick();
    check(events(8) === attacks && lastCC(11) === 127 && lastCC(4) === 0 && lastCC(74) === 64 &&
      !get("helper-0-gesture-expression").disabled, "Stop retained a mapped output or a locked gesture selector");
    return;
  }
  if (scenario === "mixedHelpers") {
    const choose = (id,value) => {get(id).value=value;get(id).dispatchEvent(new Event("change"));};
    function hand(count,cx,cy=.65,{pinch=false,angle=0,size=1}={}) {
      let points=window.fingerFixture(count,{cx,cy,angle});
      const palm=points[0];
      points=points.map(point=>({...point,x:palm.x+(point.x-palm.x)*size,y:palm.y+(point.y-palm.y)*size}));
      if(pinch)points[4]={...points[8],x:points[8].x+.005};
      return points;
    }
    for (const layout of ["noteHelper","chordHelper","fingerChordHelper"]) {
      choose("layout",layout);
      for (const id of ["helperGroupA","helperGroupB"]) if(!get(id).hidden)
        for (const box of get(id).querySelectorAll('input[type="checkbox"]')) if(box.checked)box.click();
      const choices=get(layout==="fingerChordHelper"?"effectChoicesB":"effectChoices");
      for (const id of ["modulation","expression","filter","pitch","sustain"])
        choices.querySelector('input[value="'+id+'"]').click();
      const begin=midi.length;
      get("start").click();await tick();
      guideHands=[hand(3,.75),hand(3,.25)];frame();frame();frame();
      const noteHand=hand(3,.75,.65,{pinch:layout!=="fingerChordHelper"});
      guideHands=[noteHand,hand(3,.25)];frame();frame();frame();
      const playing=midi.slice(begin).filter(bytes=>(bytes[0]>>4)===9).length;
      check(playing===(layout==="noteHelper"?1:3),layout+" failed to play its note hand");
      const before=midi.length;
      guideHands=[noteHand,hand(3,.25,.48,{angle:.3,size:1.3})];frame();frame();frame();
      const ccs=midi.slice(before).filter(bytes=>(bytes[0]>>4)===11).map(bytes=>bytes[1]);
      check([1,11,74].every(cc=>ccs.includes(cc)),layout+" missed a selected continuous Helper");
      guideHands=[noteHand,hand(3,.25,.48,{pinch:true})];frame();frame();frame();
      guideHands=[noteHand,hand(3,.34,.48,{pinch:true})];frame();frame();frame();
      check(midi.slice(before).some(bytes=>(bytes[0]>>4)===14 && bytes[1]+(bytes[2]<<7)!==8192),
        layout+" missed its selected pitch bend");
      guideHands=[noteHand,hand(0,.34)];frame();frame();frame();
      check(midi.filter(bytes=>(bytes[0]>>4)===11 && bytes[1]===64).at(-1)?.[2]===127,
        layout+" missed its selected sustain");
      check(midi.slice(begin).filter(bytes=>(bytes[0]>>4)===9).length===playing,
        layout+" reattacked notes while using the Helper hand");
      get("stop").click();await tick();
      check(midi.slice(begin).filter(bytes=>(bytes[0]>>4)===8).length===playing &&
        midi.filter(bytes=>(bytes[0]>>4)===11 && bytes[1]===64).at(-1)?.[2]===0,
        layout+" retained notes or sustain after Stop");
    }
    return;
  }
  if (scenario === "allHelperEffects" || scenario === "nineHelperEffects") {
    const nine=scenario === "nineHelperEffects";
    const helperChoice=[...get("layout").options].find(option=>option.textContent==="Helpers");
    get("layout").value=helperChoice.value;get("layout").dispatchEvent(new Event("change"));
    const effects=[...get("effectChoices").querySelectorAll("input")];
    const selected=nine ? effects.map(box=>box.value) : ["modulation","expression","filter","pitch","sustain"];
    for(const box of effects)if(box.checked!==selected.includes(box.value))box.click();
    check(effects.every(box=>box.checked===selected.includes(box.value) &&
      box.closest("label").dataset.selected===String(box.checked)),"Selected effects are not visibly marked");
    get("start").click();await tick();
    function pose(count,{cy=.65,cx=.5,angle=0,size=1,pinch=false}={}){
      guidePoints=window.fingerFixture(count,{cy,cx,angle});
      const palm=guidePoints[0];
      guidePoints=guidePoints.map(point=>({...point,x:palm.x+(point.x-palm.x)*size,y:palm.y+(point.y-palm.y)*size}));
      if(pinch)guidePoints[4]={...guidePoints[8],x:guidePoints[8].x+.005};
      frame();frame();frame();
    }
    const controls=id=>midi.filter(([s,cc])=>(s>>4)===11 && cc===id).map(([, ,value])=>value);
    pose(3);
    const modulation=controls(1).at(-1);
    pose(3,{cy:.48});
    check(controls(1).at(-1)>modulation,"Raising the palm did not increase selected modulation");
    if(nine)check(controls(7).at(-1)>0,"Selected Volume did not send CC7");
    const expression=controls(11).at(-1);
    const vibrato=controls(77).at(-1);
    pose(3,{cy:.48,size:1.3});
    check(controls(11).at(-1)>expression,"Moving closer did not increase selected expression");
    if(nine)check(controls(77).at(-1)>vibrato && controls(76).at(-1)>64,"Selected Vibrato did not change its own depth and rate");
    const filter=controls(74).at(-1);
    pose(3,{cy:.48,angle:.3});
    check(controls(74).at(-1)!==filter,"Wrist rotation did not change selected filter");
    pose(3,{pinch:true});pose(3,{cx:.62,pinch:true});
    check(midi.some(([s,lo,hi])=>(s>>4)===14 && (hi*128+lo)!==8192),"Pinch and sideways movement did not bend pitch");
    if(nine)check(new Set(controls(4)).size>1 && controls(5).some(value=>value>0) && controls(65).includes(127),
      "Wah or Portamento did not send its separate assigned controllers");
    pose(0);
    check(controls(64).at(-1)===127,"Fist did not engage selected sustain");
    if(nine)check(controls(5).at(-1)===0 && controls(65).at(-1)===0,"A fist left Portamento enabled");
    pose(3);
    check(controls(64).at(-1)===0,"Opening the fist did not release sustain");
    missing=true;frame();
    check(controls(1).at(-1)===0 && controls(11).at(-1)===127 && controls(74).at(-1)===64,
      "Hand loss did not neutralize the selected continuous effects");
    if(nine) {
      check(controls(7).at(-1)===127 && controls(4).at(-1)===0 && controls(5).at(-1)===0 &&
        controls(65).at(-1)===0 && controls(76).at(-1)===64 && controls(77).at(-1)===0,
        "Hand loss retained a new continuous controller");
      const ccs=[...new Set(midi.filter(([s])=>(s>>4)===11).map(([,cc])=>cc))].sort((a,b)=>a-b);
      check(ccs.join(",")==="1,4,5,7,11,64,65,74,76,77","Nine effects emitted the wrong MIDI controllers: "+ccs.join(","));
    }
    const bends=midi.filter(([s])=>(s>>4)===14);
    check(bends.at(-1)[1]===0 && bends.at(-1)[2]===64 && events(9)===0 && events(8)===0,
      "Helper created camera notes or left pitch bent after hand loss");
    get("stop").click();await tick();
    check(effects.every(box=>!box.disabled && box.checked===selected.includes(box.value)),"Stop lost the selected effect combination");
    return;
  }
  if (["stageCamera","fingerGroove","slowFingerGroove","songSingleHand","songMappedHelpers","songTwoHands","songCameraNeutral","songAuditionNeutral","songCameraReleaseDebt"].includes(scenario)) {
    const choose=(id,value)=>{get(id).value=value;get(id).dispatchEvent(new Event("change"));};
    const activePitches=()=>{
      const bends=new Map(),notes=new Map();
      for(const [status,a,b] of midi) {
        const channel=status&15,key=channel+":"+a;
        if((status>>4)===14)bends.set(channel,(a+(b<<7)-8192)*2/8192);
        if((status>>4)===9 && b)notes.set(key,{channel,pitch:a});
        if((status>>4)===8 || ((status>>4)===9 && !b))notes.delete(key);
      }
      return [...notes.values()].map(note=>note.pitch+(bends.get(note.channel)||0)).sort((a,b)=>a-b);
    };
    const expectPitches=(expected,message)=>{
      const actual=activePitches(),wanted=[...expected].sort((a,b)=>a-b);
      check(actual.length===wanted.length && actual.every((pitch,index)=>Math.abs(pitch-wanted[index])<.001),
        message+" · "+actual.join(","));
    };
    const shape=(count,cx=.5,gesture=null)=>{
      const points=window.fingerFixture(count,{cx});
      if(gesture)points[4]={...points[gesture==="bend"?8:12]};
      return points;
    };
    async function melodyShape(pitch,cx=.75) {
      const {getGestureLegend}=await import("./music.mjs");
      const legend=getGestureLegend({scale:get("scale").value,root:Number(get("root").value),
        firstDegree:Number(get("firstDegree").value),degreeCount:Number(get("degreeCount").value)});
      const lane=legend.lanes.find(lane=>Math.abs(lane.pitch-pitch)<1e-8);
      check(lane,"The complete song range lacks melody pitch "+pitch);
      const points=shape(5,cx),center=[0,5,9,13,17].reduce((sum,index)=>sum+points[index].y,0)/5;
      points.forEach(point=>point.y+=lane.y-center);
      return points;
    }
    if (scenario==="stageCamera") {
      if (get("mirror").checked) get("mirror").click();
      get("openStage").click();choose("stageCollection","world");choose("stageTradition","Turkish / Anatolian");
      choose("stagePiece","yine-bir-gulnihal");get("performPiece").click();await tick();
      get("songCamera").click();await tick();guidePoints=shape(3);
      for (let i=0;i<5;i++) frame();
      expectPitches([55,55+17*12/53,55+31*12/53],"Three fingers did not play the selected Rast bank");
      get("stageBrowser").open=true;choose("stageCollection","jazz");choose("stageJazzStyle","microtonal-jazz");
      get("performPiece").click();await tick();
      check(events(9)===events(8) && track.readyState==="ended","Changing the stage retained the camera or a MIDI voice");
      choose("songMode","melody");choose("songOtherHand","helper");
      check(get("layout").value==="noteHelper","Selected stage melody and Helper do not reach the camera");
      get("songCamera").click();await tick();
      const root=Number(get("root").value);guidePoints=await melodyShape(root,.25);
      frame();guidePoints[4]={...guidePoints[8]};frame();
      expectPitches([root],"Melody did not use the selected repertoire tonic");
      get("songStop").click();await tick();
      check(events(9)===events(8) && track.readyState==="ended","Stopping melody left held camera notes");
      return;
    }
    openScore();await tick();
    check(!get("songPanel").hidden && Number(get("songSeek").max)===34079,"The 71-bar Song workspace did not open");
    choose("songStyle","western");
    if(get("mirror").checked)get("mirror").click();

    if (scenario === "fingerGroove" || scenario === "slowFingerGroove") {
      choose("songMode","chords");choose("songOtherHand","unused");
      const fields=get("accompanimentFields");
      for(const [name,value] of [["Arpeggiator","pulse"],["Bass","root"]]) {
        const select=fields.querySelector('[aria-label="'+name+'"]');
        select.value=value;select.dispatchEvent(new Event("change"));
      }
      fields.querySelector(".drum-enable:has(+.drum-pattern-grid) input").click();
      get("songCamera").click();await tick();
      const {songChordPitches,createSongDraft,songChordDefinition}=await import("./song-library.mjs");
      const draft={...createSongDraft(),style:"western"};
      const scorePaint=new MutationObserver(()=>{});
      scorePaint.observe(get("songTime"),{childList:true});
      if (scenario === "slowFingerGroove") {
        const pitchedAttacks=()=>midi.filter(([s])=>s>>4===9 && (s&15)!==9).length;
        const held=count=>songChordPitches(songChordDefinition(draft,"main",count))
          .every(n=>activePitches().some(p=>Math.abs(p-n)<.001));
        guidePoints=shape(1);
        await sampleWithLiveVideo();
        now+=150;watch(); // The first picture cannot survive a camera freeze.
        await sampleWithLiveVideo();
        check(!pitchedAttacks(),"An unconfirmed count played across a frozen frame");
        await sampleWithLiveVideo();
        check(held(1),"A slowly analyzed 1-finger chord never finished acquiring");
        let previous=1;
        for (const count of [2,3,4,5]) {
          guidePoints=shape(count);
          await sampleWithLiveVideo();
          check(held(previous),"A single changing count interrupted the old chord");
          await sampleWithLiveVideo();
          check(held(count),"A second current count did not switch to chord "+count);
          fingerSide="Right";await sampleWithLiveVideo();
          check(held(count),"One wrong side label cut a confirmed chord");
          fingerSide="Left";await sampleWithLiveVideo();
          check(held(count),"Corrected handedness retriggered or lost a held chord");
          previous=count;
        }
        check(midi.some(([s])=>s===0x99),"The confirmed finger chord never started its drums");
        guidePoints=shape(0);await sampleWithLiveVideo();await sampleWithLiveVideo();
        check(!get("fingerLegend").querySelector('[data-state="playing"]'),"A confirmed fist did not release its chord");
        guidePoints=shape(3);await sampleWithLiveVideo();await sampleWithLiveVideo();
        check(held(3),"The hand failed to restart after releasing the chord");
        get("songStop").click();await tick();
        check(!activePitches().length && events(9)===events(8),"Slow finger changes left a MIDI note at Stop");
        scorePaint.disconnect();return;
      }
      for(const finger of [1,2,3,4,5,3,1,5,2,4]) {
        guidePoints=shape(finger);
        frame();frame();frame();
        const expected=songChordPitches(songChordDefinition(draft,"main",finger));
        const held=()=>expected.every(n=>activePitches().some(p=>Math.abs(p-n)<.001));
        check(held(),"Camera did not sound finger "+finger+" over the groove");
        check(get("fingerLegend").querySelector('[data-state="playing"] .fingerCount')?.textContent===String(finger),
          "Finger guide did not follow the changed chord");
        for(let i=0;i<5;i++) {
          frame();watch();
          check(held(),"Accompaniment clipped a held finger chord");
        }
        check(!scorePaint.takeRecords().length,"Unmoved score was rebuilt while holding a camera chord");
        await tick();
      }
      check(midi.some(([s])=>s===0x99),"Camera never gated channel-ten percussion");
      guidePoints=shape(0);frame();frame();frame();
      get("songStop").click();await tick();
      check(!activePitches().length && events(9)===events(8),"Finger transitions left a note on at Stop");
      scorePaint.disconnect();return;
    }
    if (scenario === "songMappedHelpers") {
      choose("songMode", "chords");
      choose("songOtherHand", "unused");
      for (const box of get("effectChoices").querySelectorAll('input[type="checkbox"]'))
        if (box.checked !== ["pitch","sustain"].includes(box.value)) box.click();
      choose("helper-0-gesture-sustain", "indexPinch");
      choose("helper-0-gesture-pitch", "wrist");
      get("songCamera").click(); await tick();
      function pose(count, angle, pedal) {
        guidePoints = window.fingerFixture(count, {angle});
        if (pedal) guidePoints[4] = {...guidePoints[8]};
        frame(); frame(); frame();
      }
      const sustain = () => midi.filter(([status, cc]) => status >> 4 === 11 && cc === 64).at(-1)?.[2] ?? 0;
      pose(3, 0, false);
      const original = activePitches(), attacks = events(9);
      check(attacks === 3 && original.length === 3, "Song did not sound its tuned three-finger chord");
      pose(3, .30, false);
      const bent = activePitches(), movement = bent[0] - original[0];
      check(bent.length === 3 && movement > .1 && bent.every((pitch, i) => Math.abs(pitch - original[i] - movement) < .001),
        "Custom wrist bend failed to preserve the intervals between individually tuned Song voices");
      pose(1, .30, true);
      check(sustain() === 127 && events(9) === attacks && events(8) === 0,
        "The assigned thumb-index pedal changed the Song finger chord or failed to engage");
      pose(3, 0, false);
      expectPitches(original, "The custom Song bend did not return to the original makam pitches");
      check(sustain() === 0 && events(9) === attacks && events(8) === 0,
        "Opening the custom pedal cut or retriggered the held Song chord");
      get("songStop").click(); await tick();
      check(events(8) === attacks && !activePitches().length, "Song Stop retained a custom-mapped voice");
      return;
    }
    if(scenario==="songSingleHand") {
      choose("songMode","chords");choose("songOtherHand","unused");
      choose("song-chord-voice-2-cents","-12.5");choose("songChordName","Exact Gm");
      const selected=["modulation","expression","filter","pitch","sustain"];
      for(const box of get("effectChoices").querySelectorAll("input"))
        if(box.checked!==selected.includes(box.value))box.click();
      check(get("layout").value==="expressiveChords" && !get("songCamera").disabled,"One-hand Song camera was not configured");
      get("songCamera").click();await tick();
      guidePoints=shape(1);frame();frame();frame();
      expectPitches([55,57.875,62+1/53],"Song chord lost an edited voice or adopted the melody root");
      check(events(9)===3 && get("fingerLegend").textContent.includes("Exact Gm"),"Edited Song chord not shown and played");
      missing=true;frame();frame();missing=false;frame();
      check(events(9)===3 && events(8)===0,"A brief Song hand loss cut or reattacked the edited chord");
      guidePoints=shape(1,.5,"bend");frame();
      guidePoints=shape(1,.61,"bend");frame();frame();
      check(events(9)===3 && events(8)===0 && activePitches()[0]>55.1,"Same-hand Song bend failed or changed the chord");
      guidePoints=shape(3,.61,"sustain");frame();frame();frame();
      check(midi.filter(([s,cc])=>(s>>4)===11 && cc===64).at(-1)?.[2]===127 && events(9)===3 && events(8)===0,
        "Thumb-middle sustain changed or cut the Song chord");
      expectPitches([55,57.875,62+1/53],"Releasing the bend lost the individual Song tuning");
      guidePoints=shape(0,.61);frame();frame();frame();
      check(events(8)===3 && midi.filter(([s,cc])=>(s>>4)===11 && cc===64).at(-1)?.[2]===0,
        "A fist failed to release the Song chord and its pedal");
      get("songStop").click();await tick();
      check(events(9)===events(8) && !get("songPlay").disabled,"Song Stop retained an owned voice or locked playback");
      return;
    }

    if(scenario==="songTwoHands") {
      choose("songMode","both");
      check(get("layout").value==="fingerChordMelody","Song did not choose independent chord and melody roles");
      const melody=await melodyShape(67);
      get("songCamera").click();await tick();
      guideHands=[shape(2,.25),melody];frame();frame();frame();
      melody[4]={...melody[8]};frame();
      expectPitches([48-1/53,51-4/53,55,67],"Song hands did not independently play Cm and G4");
      const startOns=events(9),startOffs=events(8);
      get("songSeek").value=String(44*480);get("songSeek").dispatchEvent(new Event("input"));
      check(events(9)===startOns && events(8)===startOffs,"A section change sounded before a fresh camera observation");
      frame();
      expectPitches([48-1/53,52-9/53,55,67],"Meyan bank lost the one-comma-flat E or changed the melody");
      check(events(9)===startOns+1 && events(8)===startOffs+1,"Meyan bank retriggered common notes or the melody");
      guideHands=[melody];frame();frame();
      const heldOns=events(9),heldOffs=events(8);
      get("songSeek").value=String(58*480);get("songSeek").dispatchEvent(new Event("input"));
      frame();
      check(events(9)===heldOns && events(8)===heldOffs,"Changing the bank renewed or replaced a missing hand's held notes");
      expectPitches([48-1/53,52-9/53,55,67],"An absent chord hand adopted the new bank");
      guideHands=[shape(2,.25),melody];frame();
      expectPitches([48-1/53,51-4/53,55,67],"Reacquired chord hand did not adopt the return bank");
      check(events(9)===heldOns+1 && events(8)===heldOffs+1,"Returning hand unnecessarily reattacked common notes");
      get("songStop").click();await tick();
      check(events(9)===events(8) && !get("songPlay").disabled,"Two-hand Song Stop left an owned note");
      return;
    }

    choose("songMode","melody");
    const camera=await melodyShape(67,.5);
    if(scenario!=="songAuditionNeutral") {
      get("songPlay").click();await tick();
      expectPitches([48-1/53,51-4/53,55],"Automatic Song accompaniment did not start");
    }
    get("songCamera").click();await tick();
    guidePoints=camera;frame();camera[4]={...camera[8]};frame();
    if(scenario==="songAuditionNeutral") {
      choose("auditionNote","36");
      const key=get("auditionNotes").querySelector('button[data-note="36"]');
      check(key,"Piano audition key is missing");
      key.dispatchEvent(new KeyboardEvent("keydown",{key:" ",bubbles:true}));await tick();
      expectPitches([36-1/53,67],"Keyboard audition did not share the existing camera output");
      now+=151;watch();
      expectPitches([36-1/53],"Stale camera reset an independently held piano audition");
      key.dispatchEvent(new KeyboardEvent("keyup",{key:" ",bubbles:true}));
      check(activePitches().length===0,"Releasing the audition key left its voice held");
      get("songStop").click();await tick();
      check(events(9)===events(8),"Audition/camera Stop retained a voice");
      return;
    }
    expectPitches([48-1/53,51-4/53,55,67],"Song and camera did not share independent voices");
    if(scenario==="songCameraReleaseDebt") {
      unplug();await tick();
      check(track.readyState==="ended" && get("stop").textContent.includes("Retry") && !get("stop").disabled,
        "Song disposal failure skipped release debt or left closing stuck");
      port.state="connected";access.outputs.set(port.id,port);access.dispatchEvent(new Event("statechange"));
      get("stop").click();await tick();
      check(events(9)===events(8) && get("stop").disabled && !get("songPlay").disabled,
        "Song/camera retry did not release all original voices or unlock playback");
      return;
    }
    now+=151;watch();
    expectPitches([48-1/53,51-4/53,55],"Camera stall cut the automatic accompaniment");
    check(get("songPause").disabled===false,"Camera stall paused the Song transport");
    camera[4]={...window.fingerFixture(5)[4]};
    guidePoints=await melodyShape(67,.5);frame();guidePoints[4]={...guidePoints[8]};frame();
    expectPitches([48-1/53,51-4/53,55,67],"Fresh camera gesture failed while the accompaniment continued");
    get("songStop").click();await tick();
    check(events(9)===events(8),"Shared Song/camera Stop did not release each voice");
    return;
  }
  if(scenario==="legatoExpiry") {
    const choose=(id,value)=>{get(id).value=value;get(id).dispatchEvent(new Event("change"));};
    choose("layout","fingerChordMelody");choose("noteGap","120");
    if(get("mirror").checked)get("mirror").click();
    if(get("legato").checked)get("legato").click();
    const {getGestureLegend}=await import("./music.mjs");
    const melody=window.fingerFixture(5,{cx:.75}),lane=getGestureLegend().lanes.find(lane=>lane.pitch===67);
    const center=[0,5,9,13,17].reduce((sum,index)=>sum+melody[index].y,0)/5;
    melody.forEach(point=>point.y+=lane.y-center);
    get("start").click();await tick();
    guideHands=[window.fingerFixture(1,{cx:.25}),melody];frame();frame();frame();
    melody[4]={...melody[8]};frame();
    check(events(9)===3,"Shared melody pitch was attacked twice");
    guideHands=[window.fingerFixture(3,{cx:.25}),melody];frame();
    guideHands=[window.fingerFixture(3,{cx:.25})];frame();
    inferenceDelay=80;frame();inferenceDelay=0;
    check(events(9)===5 && events(8)===2,"Immediate missing-hand expiry discarded the fresh non-legato reattack");
    check(midi.filter(([s,n])=>(s>>4)===9 && n===64).length===2 &&
      midi.filter(([s,n])=>(s>>4)===9 && n===67).length===1,
      "Non-legato changed the other hand's common pitch ownership");
    frame();watch();
    check(events(9)===5,"A later frame or expiry repeated the one-shot reattack");
    get("stop").click();await tick();check(events(9)===events(8),"Non-legato cleanup left held notes");
    return;
  }
  if (scenario === "ussakChord") {
    function choose(id, value) { get(id).value=value; get(id).dispatchEvent(new Event("change")); }
    choose("scaleFamily","World"); choose("scaleGroup","Turkish / Anatolian"); choose("scale","tr.ussak-lower2");
    choose("layout","expressiveChords");
    get("start").click(); await tick();
    check(get("scaleGroup").disabled && get("importScales").disabled, "Tuning can change during playback");
    guidePoints=window.fingerFixture(2); frame();frame();frame();
    const expected=[6,22,35].map(comma=>60 + 12 * comma / 53);
    const bends=new Map(), pitches=[], channels=new Set();
    for(const [status,a,b] of midi) {
      const channel=status & 15;
      if((status>>4)===14) bends.set(channel,((b*128+a)-8192)*2/8192);
      if((status>>4)===9) {pitches.push(a+(bends.get(channel) || 0)); channels.add(channel);}
    }
    check(pitches.length===3 && channels.size===3 && expected.every((x,i)=>Math.abs(x-pitches[i]) < .001),
      "Uşşak finger chord lost native comma pitches on separate MIDI channels");
    check(get("fingerLegend").querySelector('[data-state="playing"]')?.textContent.includes("C♯ +36¢") &&
      get("guidePointers").textContent.includes("C♯ +36¢"), "Uşşak playing chip and hand disagree with MIDI");
    missing=true; frame(); missing=false; frame();
    check(events(9)===3 && events(8)===0,"Brief tracking loss cut or retriggered a tuned chord");
    guidePoints=window.fingerFixture(0); frame();frame();frame();
    check(events(8)===3 && !get("fingerLegend").querySelector('[data-state="playing"]'),"Fist left a tuned voice or chip active");
    get("stop").click(); await tick();
    return;
  }
  if (scenario === "adjustableGap") {
    const setting=get("noteGap");
    check(setting.value==="250" && setting.closest("details")?.querySelector("summary")?.textContent==="Camera settings",
      "Default brief hold not in camera settings");
    async function playWith(gap) {
      setting.value=gap;setting.dispatchEvent(new Event("change"));
      missing=false;pinched=false;get("start").click();await tick();frame();pinched=true;frame();
      check(setting.disabled,"Hold duration changed during capture");
    }
    await playWith("0");
    missing=true;frame();
    check(events(9)===1 && events(8)===1,"Immediate release ignored a missing prediction");
    get("stop").click();await tick();
    await playWith("250");
    missing=true;frame();frame();frame();
    check(events(8)===1,"Long hold ended before the hand could return");
    missing=false;frame();
    check(events(9)===2 && events(8)===1,"Reacquiring the pinch inside 250 ms retriggered it");
    missing=true;frame();frame();frame();frame();
    now+=29;watch();
    check(events(8)===1,"Long hold expired before its 250 ms deadline");
    now+=1;watch();
    check(events(8)===2,"Long hold survived its 250 ms deadline");
    missing=false;pinched=false;frame();pinched=true;frame();
    missing=true;frame();now+=150;watch();
    check(events(9)===3 && events(8)===3,"Longer tolerance masked the stale-capture watchdog");
    get("stop").click();await tick();return;
  }
  if (scenario === "heldChordGap") {
    get("layout").value = "expressiveChords"; get("layout").dispatchEvent(new Event("change"));
    get("start").click(); await tick();
    guidePoints = window.fingerFixture(3);
    frame(); frame(); frame();
    check(events(9) === 3 && events(8) === 0, "Three fingers did not sound Em");
    const before = midi.length;
    missing = true; frame(); frame();
    check(midi.length === before && get("guidePointers").querySelector(".palmPointer").hidden,
      "Two missed predictions cut or reshaped the chord, or showed stale landmarks");
    missing = false; frame();
    check(midi.length === before && get("fingerLegend").querySelector('[data-state="playing"]')?.textContent.includes("Em"),
      "Returning fingers retriggered or failed to restore the chord guide");
    guidePoints = window.fingerFixture(0); frame(); frame(); frame();
    check(events(9) === 3 && events(8) === 3, "Fist failed to release the recovered chord");
    guidePoints = window.fingerFixture(3); frame(); frame(); frame();
    missing = true; frame(); frame(); frame(); frame();
    now += 29; watch();
    check(events(8) === 3,"Missing chord ended before its 250 ms deadline");
    now += 1; watch();
    check(events(9) === 6 && events(8) === 6, "Watchdog let missing chord outlive its deadline");
    missing = false; guidePoints = window.fingerFixture(3); frame(); frame(); frame();
    missing = true; frame(); get("stop").click(); await tick();
    check(events(9) === 9 && events(8) === 9, "Stop retained a chord during its grace period");
    missing = false; get("start").click(); await tick(); frame(); frame(); frame();
    missing = true; frame(); track.readyState="ended"; track.dispatchEvent(new Event("ended")); await tick();
    check(events(9) === 12 && events(8) === 12 && !get("start").disabled,
      "Camera disconnect retained a chord during its grace period");
    return;
  }
  if(scenario==="helper") {
    get("layout").value="multiHelper";get("layout").dispatchEvent(new Event("change"));
  }
  if(scenario==="slowLiveInference"){
    const gap=get("noteGap");
    async function startWithGap(value) {
      gap.value=value;
      gap.dispatchEvent(new Event("change"));
      get("start").click();await tick();
      pinched=false;frame();pinched=true;frame();
    }
    await startWithGap("250");
    for(let i=0;i<3;i++) {
      await sampleWithLiveVideo();
      check(events(9)===1 && events(8)===0,"Slow live recognition cut or retriggered a held pinch");
    }
    pinched=false;await sampleWithLiveVideo();
    check(events(8)===1,"A newly recognized open hand failed to release the note");
    pinched=true;await sampleWithLiveVideo(3);
    check(events(9)===1,"A delayed pinch started a note from a stale picture");
    pinched=false;frame();pinched=true;frame();
    check(events(9)===2,"Fresh open and pinch failed after delayed recognition");
    now+=150;watch();
    check(events(8)===2,"Frozen video retained the note beyond 150 ms");
    pinched=false;frame();pinched=true;frame();
    check(events(9)===3,"Fresh hand did not play after a camera freeze");
    delayPose=true;
    for(let i=0;i<4;i++){frame();watch();}
    now+=29;watch();
    check(events(8)===2,"A pending live pose released before the selected hold deadline");
    now+=1;watch();
    check(events(8)===3,"Advancing video extended a stuck detector past the selected hold deadline");
    get("stop").click();await tick();
    finishPose();await tick();delayPose=false;
    await startWithGap("0");await sampleWithLiveVideo();
    check(events(9)===4 && events(8)===4,"Release immediately retained the pinch through a recognition gap");
    get("stop").click();await tick();return;
  }
  if(scenario==="cancel") permission=true;
  get("start").click();await tick();
  if(scenario==="cancel"){
    const cancelled=track;
    get("stop").click();await tick();
    check(!get("start").disabled,"cancelled camera permission still locks Start");
    get("start").click();await tick();
    const current=track;
    givePermission();await tick();
    check(requests===2&&cancelled.readyState==="ended"&&current.readyState==="live","old camera stream escaped cancellation");
    frame();pinched=true;frame();
    check(events(9)===1&&!get("stop").disabled,"previous request disturbed current player");
    return;
  }
  if(scenario==="startupMute") {
    mute(true);frame();
    check(track.readyState==="live","muted startup camera was discarded");
    now+=9400;watch();await tick();
    check(track.readyState==="live"&&!get("stop").disabled&&!midi.length,"muted startup closed a live camera or sent music");
    get("stop").click();await tick();
    check(track.readyState==="ended"&&!get("start").disabled,"Stop could not cancel waiting camera");
    return;
  }
  if(scenario==="qualityOnly"){
    watch();now+=70;mediaTime+=.07;decoded++;watch();
    pinched=true;now+=70;mediaTime+=.07;decoded++;watch();
    check(events(9)===1,"quality-only browser failed to play advancing frames");
    const before=modelChecks;now+=9500;mediaTime+=9.5;watch();
    check(track.readyState==="live"&&modelChecks===before&&events(8)===1,"moving media time replayed a frozen picture");
    pinched=false;now+=70;mediaTime+=.07;decoded++;watch();
    pinched=true;now+=70;mediaTime+=.07;decoded++;watch();
    check(events(9)===2&&requests===1,"quality-only browser failed to recover");
    return;
  }
  if(scenario==="recognitionCadence"){
    // Both captures are current when delivered, even when normal inference takes
    // most of the interval before the next video callback can run.
    frame();watch();pinched=true;frame();watch();
    check(events(9)===1 && events(8)===0,"Fresh consecutive captures lost their open-to-pinch gesture during inference");
    for(let i=0;i<8;i++){frame();watch();}
    check(events(9)===1 && events(8)===0,"Normal inference time cut or retriggered a held note");
    now+=69;watch();
    check(events(8)===0,"Watchdog released before the capture deadline");
    now+=1;watch();
    check(events(8)===1,"Slow inference extended the 150 ms stale-capture deadline");
    frame();watch();
    check(events(9)===1,"Frozen capture resumed an already-held pinch");
    pinched=false;frame();pinched=true;frame();
    check(events(9)===2,"Fresh open and pinch failed after a frozen capture");
    frame(75);
    check(events(8)===2 && get("status").textContent.includes("delayed"),"A capture older than 150 ms was played");
    pinched=false;frame();pinched=true;frame();
    check(events(9)===3,"Current recognition did not recover after an old capture");
    now+=80;frame();
    check(events(8)===3 && events(9)===3,"A real capture discontinuity inherited the held pinch");
    get("stop").click();await tick();
    return;
  }
  frame();pinched=true;frame();
  if(scenario==="visibleBlur"){
    window.dispatchEvent(new Event("blur"));await tick();
    check(events(9)===1 && events(8)===0 && track.readyState==="live" && !get("stop").disabled,
      "Focusing another window stopped a visible camera player");
    frame();frame();
    check(events(9)===1 && events(8)===0,"Visible unfocused capture interrupted its held note");
    now+=150;watch();
    check(events(8)===1,"Unfocused camera bypassed the stale-capture deadline");
    get("stop").click();await tick();return;
  }
  if(scenario==="frozenCapture"){
    const capturedAt=now;
    pinched=false;frame(now+55-capturedAt);watch();
    check(events(9)===1 && events(8)===0,"An already processed capture changed the held note");
    pinched=true;frame(now+55-capturedAt);watch();
    check(events(9)===1 && events(8)===0,"Repeated capture retriggered the note");
    now+=40;watch();
    check(events(8)===1 && track.readyState==="live","Fresh callbacks renewed a frozen capture beyond 150 ms");
    frame();check(events(9)===1,"Frozen capture rearmed a held pinch");
    pinched=false;frame();pinched=true;frame();
    check(events(9)===2,"New capture did not recover from repeated timestamps");
    get("stop").click();await tick();return;
  }
  if(scenario==="hidden"){
    Object.defineProperty(document,"hidden",{value:true,configurable:true});
    document.dispatchEvent(new Event("visibilitychange"));await tick();
    check(events(9)===1 && events(8)===0 && track.readyState!=="ended","Visibility stopped the camera");
    pinched=false;frame();pinched=true;frame();check(events(9)===2 && events(8)===1,"Fresh hidden gestures did not play");
    document.dispatchEvent(new Event("freeze"));await tick();
    check(events(9)===2 && events(8)===2 && track.readyState==="ended" && !get("start").disabled,
      "Freezing the player left a camera note or live capture running");
    return;
  }
  if(scenario==="framing"){
    check(events(9)===1,"playing hand failed to start");
    offscreen=true;frame();
    check(events(8)===1&&get("hands").textContent.includes("center")&&get("status").textContent.includes("Hand visible"),
      "identified partial palm was presented as absent or left a note held");
    now+=600;watch();check(get("cameraStats").textContent.includes("Hand checks: 3"),"completed recognition missing from camera details");
    get("stop").click();await tick();
    check(get("hands").textContent.includes("Camera off"),"stopped camera asked for a hand");
    return;
  }
  if(scenario==="late"){
    for(let i=0;i<65;i++){frame(450);watch();}
    check(track.readyState==="live" && !get("stop").disabled && requests===1 && modelChecks>60,"live incoming video closed while the model was delayed");
    check(events(8)===1 && events(9)===1 && get("status").textContent.includes("delayed"),"delayed poses sounded or were reported as a lost camera");
    check(get("hands").textContent.includes("Hand detected"),"the recognized hand was reported as missing");
    pinched=false;frame();pinched=true;frame();check(events(9)===2,"fresh recognition did not recover after late poses");
    return;
  }
  if(scenario==="callbackLoss"){
    watch();now+=350;mediaTime+=.35;watch();
    check(events(8)===1&&events(9)===1,"advancing media time replayed a stale hand");
    const before=modelChecks;mediaTime+=.05;now+=50;watch();
    check(modelChecks===before,"watch inferred a hand from an unchanged decoded-frame count");
    pinched=false;decoded++;mediaTime+=.05;now+=50;watch();
    pinched=true;decoded++;mediaTime+=.05;now+=50;watch();
    check(modelChecks===before+2&&events(9)===2&&requests===1,"new decoded frames did not rescue stalled callbacks");
    return;
  }
  if(scenario==="helper"){
    const controls=()=>midi.filter(bytes=>bytes[1]===1&&bytes[0]===176).map(bytes=>bytes[2]);
    check(controls().at(-1)>0,"Helper failed to engage");
    mute(true);frame();check(controls().at(-1)===0,"Helper not neutral while camera is muted");
    mute(false);frame();check(controls().at(-1)>0,"Helper did not resume on a fresh observation");
    get("stop").click();await tick();
    check(controls().at(-1)===0&&events(9)===0,"Stop did not release only the Helper");
    return;
  }
  check(events(9)===1,"failed to establish owned camera note");
  if(scenario==="activeUnplug"){
    unplug();await tick();
    check(track.readyState==="ended" && get("stop").textContent.includes("Retry") && !events(8),
      "lost destination did not stop the camera and retain the outstanding note");
    port.state="connected";access.outputs.set(port.id,port);access.dispatchEvent(new Event("statechange"));
    get("stop").click();await tick();
    check(events(8)===1 && get("stop").disabled,"original MIDI destination did not receive the outstanding release");
    return;
  }
  if(scenario==="ended") {
    track.readyState="ended";track.dispatchEvent(new Event("ended"));await tick();
    check(!get("start").disabled&&events(8)===1,"ended track left a pending note or session");
    return;
  }
  if(scenario==="gaps"){
    now+=170;watch();
    check(events(8)===1&&track.readyState==="live","short gap failed to release without stopping");
    frame();check(events(9)===1,"stale held pinch retriggered after gap");
    pinched=false;frame();pinched=true;frame();check(events(9)===2,"new pinch failed after short gap");
    now+=3001;watch();await tick();
    check(track.readyState==="live"&&events(8)===2&&get("status").textContent.includes("Waiting for new video frames"),"starved live camera closed or left a sounding note");
    pinched=false;frame();pinched=true;frame();
    check(events(9)===3&&requests===1,"camera could not resume without reopening");
    get("stop").click();await tick();check(track.readyState==="ended"&&events(8)===3,"Stop did not end the recovered camera");
    return;
  }
  mute(true);await tick();
  check(track.readyState==="live"&&!get("stop").disabled,"transient mute closed the camera");
  check(events(8)===1,"mute did not release the original note immediately");
  pinched=false;frame();pinched=true;frame();
  check(events(9)===1,"muted frames retriggered a note");
  if(scenario==="deadline") {
    now+=3001;watch();await tick();
    check(track.readyState==="live"&&!get("stop").disabled,"prolonged mute closed the camera");
    mute(false);frame();
    check(requests===1&&events(9)===1,"unmute replayed a held pinch");
    get("stop").click();await tick();check(track.readyState==="ended","explicit Stop left the camera open");
    return;
  }
  if(scenario==="flapping"){
    now+=2000;mute(false);mute(true);mute(false);
    now+=1001;watch();await tick();
    check(track.readyState==="live"&&requests===1&&events(8)===1&&events(9)===1,"mute changes retriggered notes or reopened the camera");
    get("stop").click();await tick();check(track.readyState==="ended","explicit Stop did not close the camera");
    return;
  }
  mute(false);pinched=false;
  if(scenario==="noCapture")frame(null);else frame(110);
  pinched=true;frame();
  check(events(9)===1,"a queued pre-unmute open frame armed a held pinch");
  pinched=false;frame();pinched=true;frame();
  check(requests===1&&events(9)===2,"fresh open and pinch failed to play on the existing camera");
  get("stop").click();await tick();check(events(8)===2,"recovered note not released on Stop");
}

const cases = {
  stageCamera:"selecting repertoire changes camera tuning and releases a held Rast chord before switching to microtonal jazz",
  numericCameraSettings:"camera numeric validation gates free and Song entries and recovers at both valid maximum settings",
  songNativeHandoff:"native tuning handoff leaves a stopped Song safely, preserves its edits and plays exact keyboard cents",
  slowFingerGroove:"a slow live 1–5 hand starts, changes and releases gated accompaniment across one wrong side label",
  fingerGroove:"held and changing 1–5 finger chords keep their tuned voices over bass, pulse and drums without repainting the score",
  songSingleHand:"one-hand Song camera preserves edited individual tuning through same-hand bend, sustain and missing frames",
  songMappedHelpers:"Song camera maps wrist to per-voice pitch bend and index pinch to sustain on a held makam chord",
  songTwoHands:"two-hand Song camera follows main and meyan banks while preserving melody and missing-hand deadlines",
  songCameraNeutral:"camera stall releases only camera notes while the automatic Song accompaniment keeps playing",
  songAuditionNeutral:"camera-first Song output keeps a keyboard-held piano audition through stale camera cleanup",
  songCameraReleaseDebt:"Song and camera MIDI release failure reaches Retry and reconnects without a stuck closing state",
  legatoExpiry:"fresh non-legato chord changes survive simultaneous other-hand expiry and reattack common notes only once",
  customChordPlayback:"editing a finger chord preserves its name, exact microtonal MIDI pitches and owned release",
  mappedChordHelpers:"custom Helper movements share an axis on a held finger chord and keep the second hand independent",
  mixedHelpers:"all five selected Helpers perform together in melody, chord and finger-chord combinations",
  allHelperEffects:"the legacy five-effect Helper combination retains its gestures and neutralizes on loss",
  nineHelperEffects:"all nine Helper effects send distinct assigned MIDI controls together and neutralize on loss",
  helperSelection:"keyboard Helper checkboxes select independent gestures and scope all outgoing MIDI through loss and Stop",
  chordSelection:"finger-chord effects preserve the notes, separate expression from proximity modulation and keep disabled effects silent",
  ussakChord:"Uşşak lowered two commas agrees with the camera, finger chord, per-note bends and gap/fist release",
  adjustableGap:"camera settings offer immediate or extended brief loss with exact deadlines and earlier frozen-stream release",
  heldChordGap:"two missed hand detections leave a held chord and expression intact, while fist, sustained loss and Stop release",
  portraitGuide:"portrait camera keeps the full live chord and expression label visible with mirroring on and off",
  fingerGuide:"Jazz finger guide, actual MIDI, fist release and same-hand expression agree end to end",
  qualityOnly:"without video callbacks only new decoded frames play and a frozen image releases sound",
  recognitionCadence:"fresh consecutive captures keep their gestures through inference, with stale and discontinuous video still releasing",
  slowLiveInference:"live camera frames bridge slow recognition without retriggering, stale attacks or delayed explicit releases",
  frozenCapture:"new callbacks with repeated capture timestamps cannot change a gesture or renew its stale deadline",
  hidden:"hidden camera responds to new gestures; freezing releases notes and closes capture",
  visibleBlur:"a visible player keeps performing when another window receives focus and retains its stale-capture deadline",
  framing:"partially visible palm gets a framing hint, neutral release and measurable hand checks",
  late:"continuous video and delayed hand landmarks keep the preview open, show the hand and hold off musical events",
  callbackLoss:"a stalled presentation callback can recover through independently advancing decoded frames",
  synthUnplug:"disconnecting an unused MIDI destination leaves a held local synth voice and camera live",
  synthTestUnplug:"disconnecting an unused MIDI destination leaves the local synth test running",
  activeUnplug:"disconnecting the active MIDI destination retains its own release until reconnection",
  recover:"transient mute recovers on the original camera; stale frames and held pinches stay silent",
  noCapture:"without capture timestamps the first post-unmute frame establishes a new baseline",
  flapping:"repeated mute and unmute without fresh video keeps sound neutral on the same camera",
  deadline:"prolonged mute keeps the preview open with sound released until fresh input",
  startupMute:"initial mute preserves the camera and allows Stop while waiting for its first frame",
  helper:"camera mute neutralizes a Helper and fresh observations resume its assignment",
  cancel:"Stop can cancel pending permission and a late old stream cannot disturb a new player",
  ended:"ended camera immediately releases the note and makes Start available",
  gaps:"short and sustained frame gaps release the note without closing a live camera"
};
const player=path.join(__dirname,"../Resources/gesture-player");
for(const [scenario,title] of Object.entries(cases)) test(title,()=>{
  const {root, directory} = gestureFixture("tihulu-camera-");
  try{
    for(const filename of fs.readdirSync(player).filter(name=>/\.(?:m?js|css)$/.test(name)))
      fs.copyFileSync(path.join(player,filename),path.join(directory,filename));
    fs.writeFileSync(path.join(directory,"standalone-tracker.mjs"),'export async function loadPlayerTracker(){return {detect: window.fixtureDetection,close(){}}}');
    const index=fs.readFileSync(path.join(player,"index.html"),"utf8").replace(/<script type="module" src="\.\/player.mjs"><\/script>/,"");
    fs.writeFileSync(path.join(directory,"fixture.mjs"),'window.fingerFixture='+landmarks+';window.rehearsal=('+rehearse+')('+JSON.stringify(scenario)+')');
    const runner='import "./fixture.mjs"; import "./player.mjs"; window.beginCameraTest(); window.rehearsal.then(()=>document.body.dataset.test="pass",e=>document.body.dataset.test=e.message)';
    fs.writeFileSync(path.join(directory,"case.html"),index.replace("</body>",'<script type="module">'+runner+'</script></body>'));
    const binary=[process.env.CHROME_BIN,"/usr/bin/google-chrome","/usr/bin/chromium","/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"].find(p=>p&&fs.existsSync(p));
    assert.ok(binary,"Chromium required for real player tests");
    const args=["--allow-file-access-from-files","--headless","--disable-gpu","--disable-dev-shm-usage","--no-first-run","--autoplay-policy=no-user-gesture-required",
      "--user-data-dir="+path.join(directory,"profile"),"--virtual-time-budget=2500","--dump-dom",pathToFileURL(path.join(directory,"case.html")).href];
    if(process.getuid?.()===0||process.env.CHROME_NO_SANDBOX==="1")args.unshift("--no-sandbox");
    const dom=execFileSync(binary,args,{encoding:"utf8",timeout:15000,stdio:["ignore","pipe","pipe"]});
    assert.equal(dom.match(/<body[^>]* data-test="([^"]+)"/)?.[1],"pass");
  }finally{fs.rmSync(root,{recursive:true,force:true});}
});
