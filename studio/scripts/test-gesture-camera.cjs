const { test } = require("node:test");
const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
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
  let now = 100, mediaTime = 0, callback = null, pinched = false, permission = false, givePermission;
  let requests = 0, track;
  const midi = [];
  let modelChecks=0,decoded=0,offscreen=false;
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
  let guidePoints, missing = false;
  window.fixtureDetection = () => {
    if(scenario==="recognitionCadence")now+=80;
    if(missing) return {landmarks:[]};
    if(guidePoints) return {landmarks:[guidePoints]};
    modelChecks++;
    const points = Array.from({length:21},()=>({x:.5,y:.7}));
    points[0].y=.78;points[9].y=.62;points[4]={x:.45,y:.55};points[8]={x:pinched?.455:.64,y:.55};
    if(offscreen)for(const point of points)point.x-=1;
    return {landmarks:[points],handedness:[[{categoryName:"Left",score:.99}]]};
  };
  const events = kind => midi.filter(bytes => (bytes[0]>>4)===kind).length;
  function frame(age=0){
    now+=55;mediaTime+=.055;
    const next=callback;callback=null;
    if(next)next(now,age===null ? {mediaTime} : {mediaTime,captureTime:now-age});
  }
  function mute(value){
    track.muted=value;
    track.dispatchEvent(new Event(value ? "mute":"unmute"));
  }
  await new Promise(resolve=>{window.beginCameraTest=resolve;});
  get("output").value="midi";get("output").dispatchEvent(new Event("change"));
  await get("logic").onclick();
  check(get("port").value==="logic","fixture MIDI route unavailable");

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
    const helperChoice=[...get("layout").options].find(option=>option.textContent==="Helper only");
    check(helperChoice?.value==="multiHelper","Helper only does not lead directly to effect checkboxes");
    choose("layout",keyboard?helperChoice.value:"expressiveChords");
    const effects = [...get("effectChoices").querySelectorAll("input")];
    check(effects.filter(el=>!el.closest("label").hidden).length === (keyboard ? 5 : 3), "Wrong controls for this playing gesture");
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
        "Proximity vibrato failed or retriggered finger chord");
    }
    const readout=get("guidePointers").textContent;
    check(readout.includes("Expr") && !readout.includes("Filter") && !readout.includes("Bend") &&
      !readout.includes("Sustain") && (keyboard?!readout.includes("Vibrato"):readout.includes("Vibrato")),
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
        checkbox("modulation").closest("label").textContent.includes("Raise your palm"),"Independent expression and vibrato gestures missing");
      checkbox("sustain").click(); get("sustainLatch").click();
      check(!get("latchBox").hidden && get("guideHints").textContent.includes("fist to toggle"),"Selected latch lacks its gesture");
      choose("layout","expressiveChords"); choose("layout","multiHelper");
      check(enabled().sort().join()==="expression,modulation,sustain","Layout change overwrote selected effects");
    }
    return;
  }
  if (scenario === "allHelperEffects") {
    const helperChoice=[...get("layout").options].find(option=>option.textContent==="Helper only");
    get("layout").value=helperChoice.value;get("layout").dispatchEvent(new Event("change"));
    const effects=[...get("effectChoices").querySelectorAll("input")];
    for(const box of effects)if(!box.checked)box.click();
    check(effects.every(box=>box.checked && box.closest("label").dataset.selected==="true"),"Selected effects are not visibly marked");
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
    check(controls(1).at(-1)>modulation,"Raising the palm did not increase selected vibrato");
    const expression=controls(11).at(-1);
    pose(3,{cy:.48,size:1.3});
    check(controls(11).at(-1)>expression,"Moving closer did not increase selected expression");
    const filter=controls(74).at(-1);
    pose(3,{cy:.48,angle:.3});
    check(controls(74).at(-1)!==filter,"Wrist rotation did not change selected filter");
    pose(3,{pinch:true});pose(3,{cx:.62,pinch:true});
    check(midi.some(([s,lo,hi])=>(s>>4)===14 && (hi*128+lo)!==8192),"Pinch and sideways movement did not bend pitch");
    pose(0);
    check(controls(64).at(-1)===127,"Fist did not engage selected sustain");
    pose(3);
    check(controls(64).at(-1)===0,"Opening the fist did not release sustain");
    missing=true;frame();
    check(controls(1).at(-1)===0 && controls(11).at(-1)===127 && controls(74).at(-1)===64,
      "Hand loss did not neutralize the selected continuous effects");
    const bends=midi.filter(([s])=>(s>>4)===14);
    check(bends.at(-1)[1]===0 && bends.at(-1)[2]===64 && events(9)===0 && events(8)===0,
      "Helper created camera notes or left pitch bent after hand loss");
    get("stop").click();await tick();
    check(effects.every(box=>!box.disabled && box.checked),"Stop lost the selected effect combination");
    return;
  }
  if (scenario === "ussakChord") {
    function choose(id, value) { get(id).value=value; get(id).dispatchEvent(new Event("change")); }
    choose("scaleGroup","Turkish / Ottoman"); choose("scale","tr.ussak-lower2");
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
    get("layout").value="helper";get("layout").dispatchEvent(new Event("change"));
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
    check(events(9)===1 && events(8)===1 && track.readyState==="ended" && !get("start").disabled,
      "Hiding the player left a camera note or live capture running");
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
  allHelperEffects:"Helper only exposes five selectable effects that send their assigned gestures together and neutralize on loss",
  helperSelection:"keyboard Helper checkboxes select independent gestures and scope all outgoing MIDI through loss and Stop",
  chordSelection:"finger-chord effects preserve the notes, separate expression from proximity vibrato and keep disabled effects silent",
  ussakChord:"Uşşak lowered two commas agrees with the camera, finger chord, per-note bends and gap/fist release",
  adjustableGap:"camera settings offer immediate or extended brief loss with exact deadlines and earlier frozen-stream release",
  heldChordGap:"two missed hand detections leave a held chord and expression intact, while fist, sustained loss and Stop release",
  portraitGuide:"portrait camera keeps the full live chord and expression label visible with mirroring on and off",
  fingerGuide:"Jazz finger guide, actual MIDI, fist release and same-hand expression agree end to end",
  qualityOnly:"without video callbacks only new decoded frames play and a frozen image releases sound",
  recognitionCadence:"fresh consecutive captures keep their gestures through inference, with stale and discontinuous video still releasing",
  frozenCapture:"new callbacks with repeated capture timestamps cannot change a gesture or renew its stale deadline",
  hidden:"hiding the player releases its note and closes the camera",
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
  const directory=fs.mkdtempSync(path.join(os.tmpdir(),"tihulu-camera-"));
  try{
    for(const filename of ["player.mjs","music.mjs","scale-catalog.mjs","practice-scales.mjs","output.mjs","legend.mjs","keyboard-bridge.mjs","expressive-helpers.mjs","style.css"])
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
  }finally{fs.rmSync(directory,{recursive:true,force:true});}
});
