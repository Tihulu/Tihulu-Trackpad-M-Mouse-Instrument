const {test}=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const vm=require("node:vm");
const path=require("node:path");
const source=fs.readFileSync(path.join(__dirname,"../Sources/NoSpeakerMac/RemoteLoopbackPageServer.swift"),"utf8");
const script=source.split('private static let script = #"""')[1].split('"""#')[0]
  .replaceAll("__REMOTE_ORIGIN__","https://local.test").replaceAll("__REMOTE_SOCKET__","wss://local.test");
const fullManifest={kind:"capabilities",version:7,touch:true,tilt:true,acceleration:true,rotation:true,airDrums:true,drums:255,piano:67108863,pedals:63};
function setup(permission="granted",manifest=fullManifest,experimental=true,autoMapping=true,groupNeutral=false,stored=new Map(),offline=false,mediaDevices=null,apis={}){
  let time=1000, ticker, socket, nextTimer=0;const timers=new Map();
  function target(){return {events:new Map(),disabled:false,value:"",style:{},textContent:"",attributes:{},children:[],
    getAttribute(n){return this.attributes[n]??null},setAttribute(n,v){this.attributes[n]=v},replaceChildren(...children){this.children=children},
    appendChild(child){if(child.parent)child.parent.children=child.parent.children.filter(x=>x!==child);this.children=this.children.filter(x=>x!==child);this.children.push(child);child.parent=this;return child},addEventListener(n,f){this.events.set(n,f)},removeEventListener(n,f){if(this.events.get(n)===f)this.events.delete(n)},
    emit(n,e={}){return this.events.get(n)?.(e)},setPointerCapture(){},getBoundingClientRect(){return {width:100,height:100,left:0,top:0}}};}
  const elements=Object.fromEntries(["wmLinked","wmLink0","wmLinkName0","wmLinkRow0","wmLink1","wmLinkName1","wmLinkRow1","wmLink2","wmLinkName2","wmLinkRow2","wmLink3","wmLinkName3","wmLinkRow3","instrumentMenu","instrumentTitle","instrumentCards","combinedControls","wmTracking","wmTrackingLabel","wmMIDITitle","wmUseLogic","wmTestOutput","wmHandNotes","wmVoiceNotice","wmInputPlay","wmInputLabel","wmOutput","wmOutputLabel","wmChannel","wmChannelLabel","wmRetry","wmRole","wmHands","wmTone","wmToneLabel","wmLane","wmSecond","wmLaneLabel","wmSecondLabel","wmHint","wmStatus","wmKeyboard","wmFindInput","wmInput","wmInputStatus","wmSolo","wmSoloHost","wmPlayHost","webcamMusicHost","wmCameraHost","wmVideoStage","webCameraGain","webCameraExtraGain1","webCameraExtraGain2","webCameraExtraInvert1","webCameraExtraInvert2","webCameraSave","webCameraLoad","webCameraReset","webCameraProfileStatus","webCameraExtra1","webCameraExtra2","webCameraExtraMetric1","webCameraExtraMetric2","webCameraDesiredZoom","webCameraCalibration","webCameraMetric","webCameraSensitivity","webCameraRegion","webCameraLight","webCameraInvert","webCameraSummary","webCameraDescription","webCameraPlayHost","webCameraConnectionHost","webCameraTarget","webCameraMotionStatus","webCameraPanel","webCameraFacing","webCameraDevice","webCameraStart","webCameraStop","webCameraVideo","webCameraZoom","webCameraStatus","synthCompact","synthChoices","synthChoiceGrid","pianoArp","pianoChord","pianoSynth","arpKeyboardTools","arpClear","arpDirection","arpRate","arpSwing","arpSelected","kitCode","kitImport","kitForget","kitImportStatus","kitMacInfo","kitMacUseLocal","kitBoard","kitEdit","kitEditor","kitPart","kitAdd","kitRemove","kitX","kitY","kitSize","kitSave","kitReset","kitStatus","pianoManualHint","phraseSection","phraseTitle","chordGrid","phraseTransport","phraseTempo","arpLabel","arpChoice","sequenceSteps","phraseStart","phraseStop","phraseStatus",...Array.from({length:4},(_,i)=>"chord"+i),...Array.from({length:8},(_,i)=>"phraseStep"+i),"drum-title","drumPadGuide","stickLastHit","airStickSection","airStickPad","airStickSensitivity","airStickResponse","airStickStart","airStickStop","airStickStatus","playMode","playModeStatus","sliderEditor","sliderChoice","sliderDirection","sliderDefault","sliderApply","customEditor","customAlias","customAliasApply","customAliasClear","customColumns","customAddChoice","customChoice","customAdd","customRemove","customUp","customDown","customSection","customGrid","customDrumEnable","customPedalEnable","customDrumRelease","customPedalRelease","gridOrderEditor","gridControl","gridControlUp","gridControlDown",...Array.from({length:6},(_,i)=>"pedalCell"+i),"pedalBehavior","pedalMode3","pedalMode4","pedalMode5","panelSize","panelColumns","drumGrid","pedalGrid","layoutSection","layoutDragList","layoutPanel","layoutUp","layoutDown","layoutWide","layoutSize","layoutSave","layoutReset","layoutStatus","playWorkloadStatus","navPlay","navSetup","navConnection","navStatus","playView","setupView","connectionView","ackLatency","releaseAll","mappingSection","mappingStatus","mappingDetails","pianoBoard","pianoStrips","pianoStripHint","workloadSection","workloadMode","workloadStatus","touchSection","drumSection","pianoSection","pedalSection","tiltSection","inertialSection","accelSection","rotationSection","airDrumNotice","pad","dot","secret","connect","disconnect","status","motionStart","motionStop","tiltMeter","motionStatus","accelStart","accelStop","accelMeter","accelStatus","rotationStart","rotationStop","rotationMeter","rotationStatus","drumEnable","drumRelease","drumStatus",...Array.from({length:8},(_,i)=>"drum"+i),"pianoEnable","pianoRelease","pianoStatus","pianoSustain","octaveDown","octaveUp","octaveLabel","pianoScale","pianoRoot",...Array.from({length:13},(_,i)=>"piano"+i),"pedalEnable","pedalRelease","pedalStatus",...Array.from({length:6},(_,i)=>"pedalToggle"+i),...Array.from({length:3},(_,i)=>"pedalLevel"+i),...Array.from({length:3},(_,i)=>"pedalValue"+i)].map(k=>[k,target()]));
  elements.wmTracking.value="hands";
  let videoCallback=null,videoId=0,pixel=0;
  elements.webCameraVideo.play=async()=>{};
  elements.webCameraCalibration.value="direct";
  elements.webCameraVideo.requestVideoFrameCallback=f=>{videoCallback=f;return ++videoId};elements.webCameraVideo.cancelVideoFrameCallback=()=>{videoCallback=null};
  const document=Object.assign(target(),{hidden:false,getElementById:id=>elements[id],createElement:tag=>tag==="canvas"?{getContext:()=>({drawImage(){},getImageData(){return {data:typeof pixel==="number"?new Uint8Array(768).fill(pixel):pixel}}})}:target()});
  const window=Object.assign(target(),{AudioContext:apis.AudioContext,isSecureContext:apis.secure!==false,DeviceOrientationEvent:{requestPermission:async()=>permission},DeviceMotionEvent:{requestPermission:async()=>permission},screen:{orientation:target()},localStorage:{
    getItem:key=>stored.get(key)??null,setItem:(key,value)=>stored.set(key,value),removeItem:key=>stored.delete(key)}});
  window.top=apis.embedded?{}:window;
  document.hidden=!!apis.hidden;
  class WS{
    static OPEN=1;
    constructor(url,protocol){socket=this;this.url=url;this.readyState=1;this.bufferedAmount=0;this.protocol=protocol;this.frames=[];}
    send(data){if(typeof data==="string"){this.frames.push(JSON.parse(data));this.sentAt=time;(this.sendTimes??=[]).push(time);}else this.invitation=Array.from(data);}
    close(){this.closed=true;}
  }
  // Inject only the opted-in model fixture. The actual player imports same-origin ES modules.
  let clientScript = script;
  if (apis.pairedModules) {
    document.body = {dataset:{handStudio:"true"}};
    elements.webCameraVideo.videoWidth=640;elements.webCameraVideo.videoHeight=480;
    clientScript = clientScript.replace('import("/gesture/music.mjs")',"fixtureModules.music");
  }
  if(apis.airDrumModule){
    document.body={dataset:{handStudio:"true",airDrums:"true"}};
    clientScript=clientScript.replace('import("/gesture/drums.mjs")',"fixtureAirDrumModule");
  }
  vm.runInNewContext(clientScript.replaceAll("__WEBCAM_STANDALONE__",apis.solo?"yes":"no").replaceAll("__GROUP_NEUTRAL__",groupNeutral?"enabled":"disabled")
    .replaceAll("__POCKET_INVITE_QR__",apis.pocketQR?"enabled":"disabled"),{fixtureModules:apis.pairedModules,fixtureAirDrumModule:apis.airDrumModule,document,window,navigator:{mediaDevices,requestMIDIAccess:apis.requestMIDIAccess},location:{origin:"https://local.test",pathname:"/",search:"",hash:"",...apis.location},history:apis.history,WebSocket:WS,performance:{now:()=>time},
    setTimeout:(f,ms)=>{const id=++nextTimer;timers.set(id,{f,at:time+ms});return id;},clearTimeout:id=>timers.delete(id),setInterval:f=>(ticker=f,1),clearInterval(){ticker=null;}});
  function video(v,mediaTime,metadata={}){pixel=v;const cb=videoCallback;videoCallback=null;cb?.(time,{mediaTime,...metadata});}
  if(offline)return {elements,window,document,getSocket:()=>socket,step,video};
  elements.secret.value="aa".repeat(32);elements.connect.emit("click");socket.onopen();socket.onmessage({data:"admitted"});
  const query=socket.frames.shift();
  time+=13;if(manifest!==null)socket.onmessage({data:typeof manifest==="string"?manifest:JSON.stringify(manifest)});
  function step(ms=25,runTimers=true){time+=ms;if(!runTimers)return;for(const [id,t] of [...timers])if(t.at<=time&&timers.delete(id))t.f();ticker?.()}
  function withheld(){step(50);const q=socket.frames.at(-1);if(q?.kind==="mapping"){socket.frames.pop();time+=13;socket.onmessage({data:JSON.stringify({kind:"mapping",version:8,sequence:q.sequence,page:0,pages:1,total:0,detail:false,rows:[]})});}}
  function withheldLabels(){step(50);const q=socket.frames.at(-1);if(q?.kind==="mappingLabels"){socket.frames.pop();time+=13;socket.onmessage({data:JSON.stringify({kind:"mappingLabels",version:8,sequence:q.sequence,page:0,pages:1,total:0,rows:[]})});}}
  if(autoMapping&&!socket.closed&&manifest!==null){withheld();if(groupNeutral&&!socket.closed)withheldLabels();}
  if(experimental&&!socket.closed&&manifest!==null){elements.navSetup.emit("click");elements.workloadMode.emit("click");elements.navPlay.emit("click");}
  return {query,elements,window,document,socket,step,withheld,video,ack(ms=13){time+=ms;socket.onmessage({data:"accepted"})},
    orientation(beta=0){window.emit("deviceorientation",{alpha:0,beta,gamma:0})}};
}
test("compact Pocket scan consumes the fragment and uses only the existing authenticated connection",()=>{
  const code="a7".repeat(32), paths=[], stored=new Map();
  const a=setup("granted",fullManifest,false,true,false,stored,true,null,{
    pocketQR:true,location:{hash:"#pocket="+code},history:{replaceState:(_,__,path)=>paths.push(path)}
  });
  assert.deepEqual(paths,["/"]);
  const socket=a.getSocket();
  assert.equal(socket.url,"wss://local.test");
  assert.equal(socket.protocol,"tihulu-touch-v1");
  socket.onopen();
  assert.deepEqual(socket.invitation,new Array(32).fill(0xa7));
  assert.deepEqual(socket.frames,[]);
  assert.equal(a.elements.secret.value,"");
  assert.ok(!JSON.stringify([...stored]).includes(code));
  socket.onmessage({data:"admitted"});
  assert.equal(socket.frames[0].kind,"capabilities");
  assert.equal(a.window.events.has("deviceorientation"),false);
  socket.onclose();a.step(5000);
  assert.equal(a.getSocket(),socket);
});
test("compact Pocket scan requires a trusted top-level private page with one valid invitation",()=>{
  const hash="#pocket="+"a7".repeat(32);
  for(const {location,group,...apis} of [
    {pocketQR:false},{group:true},{secure:false},{embedded:true},{hidden:true},{solo:true},
    {history:{replaceState(){throw Error("blocked")}}},{location:{origin:"https://elsewhere.test"}},
    {location:{pathname:"/classic"}},{location:{search:"?extra=1"}},
    ...["",hash.slice(0,-1),hash+"a",hash+"&"+hash,hash.toUpperCase()].map(hash=>({location:{hash}}))
  ]){
    const a=setup("granted",fullManifest,false,true,group,new Map(),true,null,{
      pocketQR:true,history:{replaceState(){}},location:{hash,...location},...apis
    });
    assert.equal(a.getSocket(),undefined);
  }
  const fallback=setup("granted",fullManifest,false,true,false,new Map(),true,null,{
    pocketQR:true,history:{replaceState(){}},location:{hash:"#pocket=invalid"}
  });
  fallback.elements.secret.value="aa".repeat(32);
  fallback.elements.connect.emit("click");
  fallback.getSocket().onopen();
  assert.deepEqual(fallback.getSocket().invitation,new Array(32).fill(0xaa));
});
test("permission denial never attaches listener or sends motion",async()=>{
  const a=setup("denied");await a.elements.motionStart.emit("click");a.orientation();a.step();
  assert.equal(a.window.events.has("deviceorientation"),false);
  assert.equal(a.socket.frames.length,0);
  assert.match(a.elements.motionStatus.textContent,/denied/);
});
test("arm, sample, one outstanding ACK, explicit release",async()=>{
  const a=setup();await a.elements.motionStart.emit("click");a.orientation(5);a.step();
  assert.equal(a.socket.frames.at(-1).kind,"orientationArm");assert.equal(a.socket.frames.at(-1).version,2);
  a.step(25);a.orientation(30);a.step(25);assert.equal(a.socket.frames.length,1);
  a.ack();a.step();assert.equal(a.socket.frames.at(-1).kind,"orientation");
  a.elements.motionStop.emit("click");assert.equal(a.socket.frames.length,2);
  a.ack();assert.equal(a.socket.frames.at(-1).kind,"motionRelease");a.ack();
  assert.equal(a.window.events.has("deviceorientation"),false);
  assert.equal(a.elements.motionStart.disabled,false);
});
test("stale orientation disconnects without repeating sample",async()=>{
  const a=setup();await a.elements.motionStart.emit("click");a.orientation();a.step();a.ack();
  a.step(60);assert.equal(a.socket.frames.length,1);
  a.step(250);assert.equal(a.socket.closed,true);
  assert.equal(a.window.events.has("deviceorientation"),false);
});
test("screen rotation closes armed connection",async()=>{
  const a=setup();await a.elements.motionStart.emit("click");a.orientation();a.step();a.ack();
  a.window.screen.orientation.emit("change");assert.equal(a.socket.closed,true);
});
test("v1 touch still works with motion disabled",()=>{
  const a=setup();a.elements.pad.emit("pointerdown",{pointerId:1,button:0,clientX:25,clientY:25,preventDefault(){}});
  assert.equal(a.socket.frames.at(-1).kind,"touch");assert.equal(a.socket.frames.at(-1).version,1);a.ack();
  a.elements.pad.emit("pointerup",{pointerId:1});assert.equal(a.socket.frames.at(-1).kind,"release");
});

test("touch and tilt alternate on a single ACK lane and release independently",async()=>{
  const a=setup();await a.elements.motionStart.emit("click");a.orientation();a.step();a.ack();
  const down={pointerId:1,button:0,clientX:25,clientY:25,preventDefault(){}};
  a.elements.pad.emit("pointerdown",down);
  assert.equal(a.socket.frames.at(-1).kind,"touch");a.ack();
  a.orientation(25);a.step(50);
  assert.equal(a.socket.frames.at(-1).kind,"orientation");a.ack();
  a.step(25);assert.equal(a.socket.frames.at(-1).kind,"touch");a.ack();
  a.elements.pad.emit("pointerup",{pointerId:1});
  assert.equal(a.socket.frames.at(-1).kind,"release");a.ack();
  assert.equal(a.window.events.has("deviceorientation"),true);
  a.orientation(30);a.step(50);assert.equal(a.socket.frames.at(-1).kind,"orientation");a.ack();
  a.elements.motionStop.emit("click");assert.equal(a.socket.frames.at(-1).kind,"motionRelease");a.ack();
  assert.equal(a.socket.closed,undefined);
});

test("inertial permission denial does not attach or transmit",async()=>{
  const a=setup("denied");await a.elements.accelStart.emit("click");
  assert.equal(a.window.events.has("devicemotion"),false);
  assert.equal(a.socket.frames.length,0);
  assert.match(a.elements.accelStatus.textContent,/denied/);
});
test("gravity-only data does not arm acceleration",async()=>{
  const a=setup();await a.elements.accelStart.emit("click");
  a.window.emit("devicemotion",{acceleration:null,accelerationIncludingGravity:{x:9.8,y:0,z:0}});
  a.step();assert.equal(a.socket.frames.length,0);
  a.step(3100);assert.equal(a.window.events.has("devicemotion"),false);
  assert.match(a.elements.accelStatus.textContent,/No valid/);
});
test("independent inertial permission, v3 arms, samples and releases",async()=>{
  const a=setup();await a.elements.accelStart.emit("click");await a.elements.rotationStart.emit("click");
  const motion=()=>a.window.emit("devicemotion",{acceleration:{x:10,y:0,z:0},rotationRate:{alpha:180,beta:0,gamma:0}});
  motion();a.step();assert.equal(a.socket.frames.at(-1).kind,"accelerationArm");a.ack();
  a.step();assert.equal(a.socket.frames.at(-1).kind,"rotationArm");a.ack();
  motion();a.step(50);assert.equal(a.socket.frames.at(-1).kind,"acceleration");
  assert.equal(a.socket.frames.at(-1).version,3);assert.equal(a.socket.frames.at(-1).x,10);a.ack();
  a.step();assert.equal(a.socket.frames.at(-1).kind,"rotation");a.ack();
  a.elements.accelStop.emit("click");assert.equal(a.socket.frames.at(-1).kind,"accelerationRelease");a.ack();
  assert.equal(a.window.events.has("devicemotion"),true);
  motion();a.step(50);assert.equal(a.socket.frames.at(-1).kind,"rotation");a.ack();
  a.elements.rotationStop.emit("click");assert.equal(a.socket.frames.at(-1).kind,"rotationRelease");a.ack();
  assert.equal(a.window.events.has("devicemotion"),false);
});
test("missing active inertial sample closes and removes listener",async()=>{
  const a=setup();await a.elements.accelStart.emit("click");
  a.window.emit("devicemotion",{acceleration:{x:1,y:0,z:0}});a.step();a.ack();
  a.window.emit("devicemotion",{acceleration:null});
  assert.equal(a.socket.closed,true);assert.equal(a.window.events.has("devicemotion"),false);
});
test("stale inertial sample cannot be repeated",async()=>{
  const a=setup();await a.elements.rotationStart.emit("click");
  a.window.emit("devicemotion",{rotationRate:{alpha:10,beta:0,gamma:0}});a.step();a.ack();
  a.step(100);assert.equal(a.socket.frames.length,1);
  a.step(200);assert.equal(a.socket.closed,true);
});

function drumEvent(id){return {pointerId:id,button:0,preventDefault(){}};}
test("drum short tap queues release behind outstanding ACK",()=>{
  const a=setup();a.elements.drumEnable.emit("click");
  a.elements.drum0.emit("pointerdown",drumEvent(1));
  assert.equal(a.socket.frames.at(-1).mask,1);
  assert.equal(a.socket.frames.at(-1).version,4);
  a.elements.drum0.emit("pointerup",drumEvent(1));assert.equal(a.socket.frames.length,1);
  a.ack();a.step(25);assert.equal(a.socket.frames.at(-1).mask,0);a.ack();
  assert.equal(a.socket.closed,undefined);
});
test("multiple drum fingers hold same and different pads independently",()=>{
  const a=setup();a.elements.drumEnable.emit("click");
  a.elements.drum0.emit("pointerdown",drumEvent(1));a.ack();
  a.elements.drum0.emit("pointerdown",drumEvent(2));
  a.elements.drum1.emit("pointerdown",drumEvent(3));a.step();assert.equal(a.socket.frames.at(-1).mask,3);a.ack();
  a.elements.drum0.emit("pointerup",drumEvent(1));assert.equal(a.socket.frames.length,2);
  a.elements.drum0.emit("pointercancel",drumEvent(2));a.step();assert.equal(a.socket.frames.at(-1).mask,2);a.ack();
  a.elements.drum1.emit("lostpointercapture",drumEvent(3));a.step();assert.equal(a.socket.frames.at(-1).mask,0);a.ack();
});
function drainDrumMasks(a) {
  let acknowledged = 0;
  for (let tick = 0; tick < 8; tick++) {
    if (a.socket.frames.length > acknowledged) {
      acknowledged = a.socket.frames.length;
      a.ack();
    }
    a.step(25);
  }
  assert.equal(a.socket.closed, undefined);
  return a.socket.frames.filter(frame => frame.kind === "drumPads").map(frame => frame.mask);
}
test("cancelled queued drum hit preserves another finger's complete hit and release", () => {
  for (const cancel of ["pointercancel", "lostpointercapture"]) {
    const a = setup();
    a.elements.drumEnable.emit("click");
    const strike = (pad, event, id) => a.elements["drum" + pad].emit(event, drumEvent(id));
    strike(0, "pointerdown", 1);  // The host is still acknowledging this kick.
    strike(1, "pointerdown", 2);
    strike(2, "pointerdown", 3);
    strike(2, "pointerup", 3);
    strike(1, cancel, 2);
    strike(0, "pointerup", 1);
    assert.deepEqual(drainDrumMasks(a), [1, 5, 1, 0]);
  }
});
test("cancelled drum contacts preserve completed taps and independent owners of the same pad", () => {
  for (const [earlierTap, completeOne, expectHit] of [
    [false, false, false], [false, true, true], [true, false, true]
  ]) {
    const a = setup();
    a.elements.drumEnable.emit("click");
    a.elements.drum0.emit("pointerdown", drumEvent(10));
    const hit = (event, id) => a.elements.drum1.emit(event, drumEvent(id));
    if (earlierTap) { hit("pointerdown", 1); hit("pointerup", 1); }
    hit("pointerdown", 2);
    hit("pointerdown", 3);
    hit(completeOne ? "pointerup" : "pointercancel", 2);
    hit("lostpointercapture", 3);
    a.elements.drum0.emit("pointerup", drumEvent(10));
    assert.deepEqual(drainDrumMasks(a), expectHit ? [1, 3, 1, 0] : [1, 0]);
  }
});
test("three quick drum taps release their sounded pads before the remaining edges expire", () => {
  const a = setup();
  a.elements.drumEnable.emit("click");
  for (const index of [0, 1, 2]) a.elements["drum" + index].emit("pointerdown", drumEvent(index));
  for (const index of [1, 2, 0]) a.elements["drum" + index].emit("pointerup", drumEvent(index));
  // The host ACK uses 13 ms and the delayed browser tick adds another 25 ms.
  assert.deepEqual(drainDrumMasks(a), [1, 3, 7, 0]);
});
test("late capture loss on a previous pad cannot release a reused pointer on a new pad", () => {
  const a = setup();
  a.elements.drumEnable.emit("click");
  a.elements.drum0.emit("pointerdown", drumEvent(1));
  a.elements.drum0.emit("pointerup", drumEvent(1));
  a.elements.drum1.emit("pointerdown", drumEvent(1));
  a.elements.drum0.emit("lostpointercapture", drumEvent(1));
  a.ack();
  a.step(25);
  a.ack();
  a.step(25);
  assert.equal(a.socket.frames.at(-1).mask, 2);
  a.ack();
  a.step(50);
  assert.equal(a.socket.frames.at(-1).mask, 2);
  a.elements.drum1.emit("pointerup", drumEvent(1));
  a.ack();
  a.step(25);
  assert.equal(a.socket.frames.at(-1).mask, 0);
});
test("release all discards unsent hits and clears held snapshot",()=>{
  const a=setup();a.elements.drumEnable.emit("click");
  a.elements.drum0.emit("pointerdown",drumEvent(1));
  a.elements.drum1.emit("pointerdown",drumEvent(2));
  a.elements.drumRelease.emit("click");a.ack();
  assert.deepEqual(a.socket.frames.map(x=>x.mask),[1,0]);a.ack();
  a.step(60);assert.equal(a.socket.frames.length,2);
});
test("held drum snapshots refresh but stale edge backlog closes",()=>{
  const a=setup();a.elements.drumEnable.emit("click");
  a.elements.drum0.emit("pointerdown",drumEvent(1));a.ack();a.step(50);
  assert.equal(a.socket.frames.at(-1).mask,1);
  a.elements.drum0.emit("pointerup",drumEvent(1));a.step(151);
  assert.equal(a.socket.closed,true);
});
test("drum disabled by default and page hide closes active notes",()=>{
  const a=setup();a.elements.drum0.emit("pointerdown",drumEvent(1));assert.equal(a.socket.frames.length,0);
  a.elements.drumEnable.emit("click");a.elements.drum0.emit("pointerdown",drumEvent(1));
  a.window.emit("pagehide");assert.equal(a.socket.closed,true);
});

test("piano polyphonic short taps and independent release",()=>{
  const a=setup();a.elements.pianoEnable.emit("click");
  a.elements.piano0.emit("pointerdown",drumEvent(1));
  assert.equal(a.socket.frames.at(-1).version,5);assert.equal(a.socket.frames.at(-1).mask,1);
  a.elements.piano4.emit("pointerdown",drumEvent(2));
  a.elements.piano0.emit("pointerup",drumEvent(1));
  a.ack();a.step();assert.equal(a.socket.frames.at(-1).mask,17);a.ack();
  a.step();assert.equal(a.socket.frames.at(-1).mask,16);a.ack();
  a.elements.piano4.emit("pointerup",drumEvent(2));a.step();
  assert.equal(a.socket.frames.at(-1).mask,0);a.ack();
});
test("octave change waits for zero snapshot ACK",()=>{
  const a=setup();a.elements.pianoEnable.emit("click");
  a.elements.piano0.emit("pointerdown",drumEvent(1));a.ack();
  a.elements.octaveUp.emit("click");assert.equal(a.elements.octaveLabel.textContent,"Keys 1–13");
  a.elements.piano0.emit("pointerup",drumEvent(1));a.step();
  a.elements.octaveUp.emit("click");assert.equal(a.elements.octaveLabel.textContent,"Keys 1–13");
  a.ack();a.elements.octaveUp.emit("click");assert.equal(a.elements.octaveLabel.textContent,"Keys 13–25");
  a.elements.piano12.emit("pointerdown",drumEvent(2));a.step();
  assert.equal(a.socket.frames.at(-1).mask,1<<24);
});
test("sustain owns independent bit and blocks octave until released",()=>{
  const a=setup();a.elements.pianoEnable.emit("click");
  a.elements.pianoSustain.emit("pointerdown",drumEvent(1));a.ack();
  assert.equal(a.socket.frames.at(-1).mask,1<<25);
  a.elements.piano0.emit("pointerdown",drumEvent(2));a.step();a.ack();
  assert.equal(a.socket.frames.at(-1).mask,(1<<25)|1);
  a.elements.piano0.emit("pointerup",drumEvent(2));a.step();a.ack();
  assert.equal(a.socket.frames.at(-1).mask,1<<25);assert.equal(a.elements.octaveUp.disabled,true);
  a.elements.pianoRelease.emit("click");assert.equal(a.socket.frames.at(-1).mask,0);a.ack();
  assert.equal(a.elements.octaveUp.disabled,false);
});
test("piano release all preserves drum ownership",()=>{
  const a=setup();a.elements.drumEnable.emit("click");a.elements.pianoEnable.emit("click");
  a.elements.drum0.emit("pointerdown",drumEvent(1));a.ack();
  a.elements.piano0.emit("pointerdown",drumEvent(2));a.ack();
  a.elements.pianoRelease.emit("click");assert.equal(a.socket.frames.at(-1).kind,"pianoKeys");
  assert.equal(a.socket.frames.at(-1).mask,0);a.ack();
  a.step(50);assert.equal(a.socket.frames.at(-1).kind,"drumPads");assert.equal(a.socket.frames.at(-1).mask,1);
});
test("scale guide does not send MIDI and stale piano edge fails closed",()=>{
  const a=setup();a.elements.pianoEnable.emit("click");
  a.elements.pianoScale.value="major";a.elements.pianoRoot.value="2";a.elements.pianoScale.emit("change");
  assert.equal(a.socket.frames.length,0);
  a.elements.piano0.emit("pointerdown",drumEvent(1));a.elements.piano0.emit("pointerup",drumEvent(1));
  a.step(151);assert.equal(a.socket.closed,true);
});

test("pedalboard explicit enable and per-control ownership",()=>{
  const a=setup();
  a.elements.pedalToggle0.emit("click");assert.equal(a.socket.frames.length,0);
  a.elements.pedalEnable.emit("click");assert.equal(a.socket.frames.length,0);
  a.elements.pedalToggle0.emit("click");
  assert.equal(a.socket.frames.at(-1).version,6);assert.equal(a.socket.frames.at(-1).mask,1);
  assert.deepEqual(a.socket.frames.at(-1).levels,[1,0,0,0,0,0]);a.ack();
  a.elements.pedalLevel0.value="45";a.elements.pedalLevel0.emit("input");a.step(50);
  assert.deepEqual(a.socket.frames.at(-1).levels,[0.45,0,0,0,0,0]);a.ack();
  a.elements.pedalToggle0.emit("click");a.step();
  assert.equal(a.socket.frames.at(-1).mask,0);a.ack();
});
test("pedal binary edges survive pending ACK and independent sustain",()=>{
  const a=setup();a.elements.pedalEnable.emit("click");
  a.elements.pedalToggle3.emit("click");
  a.elements.pedalToggle4.emit("click");a.elements.pedalToggle4.emit("click");
  a.ack();a.step();assert.equal(a.socket.frames.at(-1).mask,24);a.ack();
  a.step();assert.equal(a.socket.frames.at(-1).mask,8);a.ack();
  assert.deepEqual(a.socket.frames.at(-1).levels,[0,0,0,1,0,0]);
  a.elements.pedalRelease.emit("click");assert.equal(a.socket.frames.at(-1).mask,0);a.ack();
});
test("pedal continuous movements coalesce without consuming edge queue",()=>{
  const a=setup();a.elements.pedalEnable.emit("click");a.elements.pedalToggle2.emit("click");
  for(let i=0;i<30;i++){a.elements.pedalLevel2.value=String(i);a.elements.pedalLevel2.emit("input");}
  assert.equal(a.socket.closed,undefined);assert.equal(a.socket.frames.length,1);
  a.ack();a.step(50);assert.deepEqual(a.socket.frames.at(-1).levels,[0,0,0.29,0,0,0]);a.ack();
});
test("pedal release all discards unsent switches and preserves piano",()=>{
  const a=setup();a.elements.pianoEnable.emit("click");a.elements.pedalEnable.emit("click");
  a.elements.piano0.emit("pointerdown",drumEvent(1));a.ack();
  a.elements.pedalToggle0.emit("click");a.elements.pedalToggle5.emit("click");
  a.elements.pedalRelease.emit("click");a.ack();
  assert.equal(a.socket.frames.at(-1).kind,"pedalboard");assert.equal(a.socket.frames.at(-1).mask,0);a.ack();
  a.step(50);assert.equal(a.socket.frames.at(-1).kind,"pianoKeys");assert.equal(a.socket.frames.at(-1).mask,1);
});
test("pedal held refresh and stale binary edge fail closed",()=>{
  const a=setup();a.elements.pedalEnable.emit("click");a.elements.pedalToggle4.emit("click");a.ack();a.step(50);
  assert.equal(a.socket.frames.at(-1).mask,16);
  a.elements.pedalToggle4.emit("click");a.step(151);
  assert.equal(a.socket.closed,true);
});

test("authenticated manifest required before any control input",()=>{
  const a=setup("granted",null);
  assert.deepEqual(a.query,{version:7,sequence:1,kind:"capabilities"});
  assert.equal(a.elements.touchSection.hidden,true);
  a.elements.drumEnable.emit("click");a.elements.drum0.emit("pointerdown",drumEvent(1));
  a.elements.pad.emit("pointerdown",{...drumEvent(2),clientX:25,clientY:25});
  assert.equal(a.socket.frames.length,0);
  a.socket.onmessage({data:JSON.stringify(fullManifest)});a.withheld();
  assert.equal(a.elements.drumSection.hidden,false);
});
test("partial manifest hides absent sections and rejects unmapped events",async()=>{
  const a=setup("granted",{...fullManifest,touch:false,tilt:false,acceleration:false,rotation:false,airDrums:false,drums:2,piano:0,pedals:0});
  assert.equal(a.elements.touchSection.hidden,true);assert.equal(a.elements.pianoSection.hidden,true);
  assert.equal(a.elements.inertialSection.hidden,true);assert.equal(a.elements.drum0.hidden,true);
  await a.elements.motionStart.emit("click");await a.elements.accelStart.emit("click");
  a.elements.drumEnable.emit("click");a.elements.drum0.emit("pointerdown",drumEvent(1));
  assert.equal(a.socket.frames.length,0);
  a.elements.drum1.emit("pointerdown",drumEvent(2));assert.equal(a.socket.frames.at(-1).mask,2);
});
test("high-octave-only piano selects available view and rejects missing sustain",()=>{
  const a=setup("granted",{...fullManifest,piano:1<<24});
  assert.equal(a.elements.octaveLabel.textContent,"Keys 13–25");
  a.elements.pianoEnable.emit("click");a.elements.octaveDown.emit("click");
  assert.equal(a.elements.octaveLabel.textContent,"Keys 13–25");
  assert.equal(a.elements.piano0.disabled,true);assert.equal(a.elements.pianoSustain.hidden,true);
  a.elements.piano0.emit("pointerdown",drumEvent(1));assert.equal(a.socket.frames.length,0);
  a.elements.piano12.emit("pointerdown",drumEvent(2));assert.equal(a.socket.frames.at(-1).mask,1<<24);
});
test("malformed manifest closes, with no legacy fallback",()=>{
  for(const m of ["accepted",{...fullManifest,pedals:64},{...fullManifest,airDrums:true,acceleration:false},{...fullManifest,extra:1}]){
    const a=setup("granted",m);assert.equal(a.socket.closed,true);assert.equal(a.elements.drumSection.hidden,true);
  }
});
test("partial pedals and sensor notices reflect manifest",()=>{
  const a=setup("granted",{...fullManifest,pedals:16,rotation:false,airDrums:false});
  assert.equal(a.elements.rotationSection.hidden,true);assert.equal(a.elements.airDrumNotice.hidden,true);
  a.elements.pedalEnable.emit("click");assert.equal(a.elements.pedalToggle0.disabled,true);
  a.elements.pedalToggle0.emit("click");assert.equal(a.socket.frames.length,0);
  a.elements.pedalToggle4.emit("click");assert.equal(a.socket.frames.at(-1).mask,16);
});

test("manifest rejects duplicate decoded names including escapes",()=>{
  const valid=JSON.stringify(fullManifest);
  for(const bad of [valid.replace('"touch":true','"touch":false,"touch":true'),
    valid.replace('"version":7','"version":7,"\\u0076ersion":7'),
    valid.replace('"drums":255','"drums":0,"drums":255')]){
    const a=setup("granted",bad);assert.equal(a.socket.closed,true);assert.equal(a.elements.touchSection.hidden,true);
  }
});

function xyEvent(id,x=25,y=25){return {pointerId:id,button:0,clientX:x,clientY:y,preventDefault(){}};}
test("short XY tap survives outstanding piano ACK in order",()=>{
  const a=setup();a.elements.pianoEnable.emit("click");a.elements.piano0.emit("pointerdown",drumEvent(1));
  a.elements.pad.emit("pointerdown",xyEvent(2));a.elements.pad.emit("pointerup",xyEvent(2));
  assert.equal(a.socket.frames.length,1);a.ack();
  assert.equal(a.socket.frames.at(-1).kind,"touch");assert.equal(a.socket.frames.at(-1).x,0.25);a.ack();
  assert.equal(a.socket.frames.at(-1).kind,"release");a.ack();
  assert.equal(a.socket.closed,undefined);
});
test("rapid XY taps retain ordered onsets and releases",()=>{
  const a=setup();a.elements.pianoEnable.emit("click");a.elements.piano0.emit("pointerdown",drumEvent(1));
  for(const id of [2,3]){a.elements.pad.emit("pointerdown",xyEvent(id,id*10));a.elements.pad.emit("pointerup",xyEvent(id));}
  for(let i=0;i<5;i++)a.ack();
  assert.deepEqual(a.socket.frames.filter(f=>f.kind!=="pianoKeys").map(f=>f.kind),["touch","release","touch","release"]);
  assert.equal(a.socket.frames[1].x,0.2);assert.equal(a.socket.frames[3].x,0.3);
});
test("stale queued XY edge closes rather than replaying delayed onset",()=>{
  const a=setup();a.elements.pianoEnable.emit("click");a.elements.piano0.emit("pointerdown",drumEvent(1));
  a.elements.pad.emit("pointerdown",xyEvent(2));a.elements.pad.emit("pointerup",xyEvent(2));
  a.step(150);assert.equal(a.socket.closed,true);assert.equal(a.socket.frames.length,1);
});
test("XY cancel discards queued onset and closes fail safe",()=>{
  const a=setup();a.elements.pianoEnable.emit("click");a.elements.piano0.emit("pointerdown",drumEvent(1));
  a.elements.pad.emit("pointerdown",xyEvent(2));a.elements.pad.emit("pointercancel",xyEvent(2));
  assert.equal(a.socket.closed,true);assert.equal(a.socket.frames.length,1);
});
test("XY queue overflow closes without playing stale taps",()=>{
  const a=setup();a.elements.pianoEnable.emit("click");a.elements.piano0.emit("pointerdown",drumEvent(1));
  for(let id=2;id<=6;id++){a.elements.pad.emit("pointerdown",xyEvent(id));a.elements.pad.emit("pointerup",xyEvent(id));}
  assert.equal(a.socket.closed,true);assert.equal(a.socket.frames.length,1);
});

test("fast ACK cannot bypass 13 ms send pacing",()=>{
  const a=setup();a.elements.pad.emit("pointerdown",xyEvent(1));a.elements.pad.emit("pointerup",xyEvent(1));
  a.ack(1);assert.equal(a.socket.frames.length,1);
  a.step(11);assert.equal(a.socket.frames.length,1);
  a.step(1);assert.equal(a.socket.frames.at(-1).kind,"release");
  assert.equal(a.socket.sendTimes.at(-1)-a.socket.sendTimes.at(-2),13);a.ack();
});
test("missing ACK closes at existing deadline and cancels queued touch",()=>{
  const a=setup();a.elements.pad.emit("pointerdown",xyEvent(1));
  a.step(219);assert.equal(a.socket.closed,undefined);
  a.step(1);assert.equal(a.socket.closed,true);
});
test("pace wake cannot resurrect closed connection",()=>{
  const a=setup();a.elements.pad.emit("pointerdown",xyEvent(1));a.elements.pad.emit("pointerup",xyEvent(1));a.ack(1);
  a.window.emit("pagehide");a.step(50);assert.equal(a.socket.frames.length,1);assert.equal(a.socket.closed,true);
});

test("manifest rejects fractional or exponent bitsets and BOM",()=>{
  const valid=JSON.stringify(fullManifest);
  for(const bad of [valid.replace('"drums":255','"drums":254.999999999999999999'),
    valid.replace('"piano":67108863','"piano":1e-999'),valid.replace('"version":7','"version":7.0'),
    valid.replace('"pedals":63','"pedals":6.3e1'),"\uFEFF"+valid]){
    const a=setup("granted",bad);assert.equal(a.socket.closed,true);assert.equal(a.elements.touchSection.hidden,true);
  }
});

test("default workload refuses a second discrete surface without disturbing the first",()=>{
  const a=setup("granted",fullManifest,false);
  a.elements.pianoEnable.emit("click");a.elements.piano0.emit("pointerdown",drumEvent(1));a.ack();
  a.elements.drumEnable.emit("click");a.elements.drum0.emit("pointerdown",drumEvent(2));
  a.elements.pad.emit("pointerdown",xyEvent(3));assert.equal(a.socket.frames.length,1);
  assert.match(a.elements.workloadStatus.textContent,/Combination unavailable/);
  a.elements.pianoEnable.emit("click");assert.equal(a.socket.frames.at(-1).mask,0);
  a.elements.drumEnable.emit("click");assert.match(a.elements.workloadStatus.textContent,/Combination unavailable/);
  a.ack();a.elements.drumEnable.emit("click");a.elements.drum0.emit("pointerdown",drumEvent(2));a.step(13);
  assert.equal(a.socket.frames.at(-1).kind,"drumPads");
});
test("conservative mode allows three sensors or one discrete plus two sensors",async()=>{
  const a=setup("granted",fullManifest,false);
  await a.elements.motionStart.emit("click");await a.elements.accelStart.emit("click");
  a.elements.pianoEnable.emit("click");await a.elements.rotationStart.emit("click");
  assert.match(a.elements.workloadStatus.textContent,/Combination unavailable/);
  assert.equal(a.elements.rotationStatus.textContent,"");
  a.elements.pianoEnable.emit("click");await a.elements.rotationStart.emit("click");
  assert.match(a.elements.rotationStatus.textContent,/Waiting for a valid/);
  assert.equal(a.socket.frames.length,0);
});
test("experimental choice only when idle; reset on disconnect",()=>{
  const a=setup("granted",fullManifest,false);
  a.elements.pianoEnable.emit("click");
  a.elements.workloadMode.emit("click");assert.match(a.elements.workloadMode.textContent,/Enable experimental/);
  a.elements.pianoEnable.emit("click");a.elements.navSetup.emit("click");a.elements.workloadMode.emit("click");a.elements.navPlay.emit("click");
  assert.match(a.elements.workloadMode.textContent,/Use conservative/);
  a.elements.drumEnable.emit("click");a.elements.pianoEnable.emit("click");
  assert.match(a.elements.workloadStatus.textContent,/streams: 2/);
  a.window.emit("pagehide");assert.equal(a.elements.workloadSection.hidden,true);
  assert.match(a.elements.workloadMode.textContent,/Enable experimental/);
});

const touchOnly={...fullManifest,tilt:false,acceleration:false,rotation:false,airDrums:false,drums:0,piano:0,pedals:0};
function mappingResponse(a,rows,overrides={},autoLabels=true){
  a.step(50);const q=a.socket.frames.at(-1);
  a.socket.onmessage({data:JSON.stringify({kind:"mapping",version:8,sequence:q.sequence,page:q.page,pages:1,total:rows.length,detail:true,rows,...overrides})});
  if(autoLabels&&!a.socket.closed&&(overrides.pages??1)===(q.page+1))labelResponse(a,[]);
}
test("v8 keeps controls hidden until complete validated mapping",()=>{
  const a=setup("granted",touchOnly,false,false);
  a.elements.pad.emit("pointerdown",xyEvent(1));assert.equal(a.socket.frames.length,0);
  mappingResponse(a,[[0,1,2,74,1],[2,0,0,60,2]]);
  assert.equal(a.elements.touchSection.hidden,false);
  assert.match(a.elements.mappingDetails.textContent,/Ch 3 · CC 74/);
  assert.match(a.elements.mappingDetails.textContent,/Note 60 ×2/);
  a.step(13);a.elements.pad.emit("pointerdown",xyEvent(1));assert.equal(a.socket.frames.at(-1).kind,"touch");
});
test("v8 rejects wrong coverage, malformed targets, wrong sequence and duplicate members",()=>{
  for(const [rows,overrides] of [[[[9,0,0,60,1]],{}],[[[0,1,0,64,1]],{}],[[[0,1,0,74,1]],{sequence:99}],[[[0,1,0,74,1],[0,1,0,74,1]],{}]]){
    const a=setup("granted",touchOnly,false,false);mappingResponse(a,rows,overrides);assert.equal(a.socket.closed,true);assert.equal(a.elements.touchSection.hidden,true);
  }
  const a=setup("granted",touchOnly,false,false);a.step(50);
  a.socket.onmessage({data:'{"kind":"mapping","version":8,"sequence":2,"page":0,"pages":1,"total":1,"detail":true,"rows":[[0,1,0,74,1]],"page":0}'});
  assert.equal(a.socket.closed,true);
});
test("v8 stages two pages and rejects interrupted negotiation",()=>{
  const a=setup("granted",touchOnly,false,false);
  mappingResponse(a,Array.from({length:8},(_,i)=>[0,1,0,70+i,1]),{pages:2,total:9});
  assert.equal(a.elements.touchSection.hidden,true);
  mappingResponse(a,[[2,0,0,60,1]],{pages:2,total:9});
  assert.equal(a.elements.touchSection.hidden,false);assert.match(a.elements.mappingDetails.textContent,/Note 60/);
  a.window.emit("pagehide");assert.equal(a.elements.mappingDetails.textContent,"");
  const b=setup("granted",touchOnly,false,false);b.step(50);b.step(220);assert.equal(b.socket.closed,true);
});
test("piano and note strips name a verified single-note target without changing the played key",()=>{
  const manifest={...touchOnly,touch:false,piano:1};
  for(const [note,caption] of [[0,"C-1"],[48,"C3"],[62,"D4"],[127,"G9"]]){
    const a=setup("granted",manifest,false,false);
    mappingResponse(a,[[17,0,2,note,1]]);
    for(const strips of [false,true]){
      if(strips)a.elements.pianoStrips.emit("click");
      assert.equal(a.elements.pianoScale.disabled,note!==48);
      assert.equal(a.elements.piano0.textContent,caption);
      assert.ok(a.elements.piano0.attributes["aria-label"].includes("Ch 3 · Note "+note));
    }
    a.elements.pianoEnable.emit("click");
    a.elements.piano0.emit("pointerdown",drumEvent(1));a.step(25);
    assert.equal(a.socket.frames.at(-1).mask,1);a.ack();
    a.elements.piano0.emit("pointerup",drumEvent(1));a.step(25);
    assert.equal(a.socket.frames.at(-1).mask,0);
  }
});
test("piano retains logical key labels for layered and undisclosed mappings",()=>{
  const manifest={...touchOnly,touch:false,piano:1};
  for(const rows of [[[17,0,0,60,1],[17,0,0,67,1]],null]){
    const a=setup("granted",manifest,false,rows===null);
    if(rows)mappingResponse(a,rows);
    assert.ok(!a.socket.closed,JSON.stringify(rows));
    assert.equal(a.elements.piano0.textContent,"K1");
    assert.equal(a.elements.pianoScale.disabled,true);
  }
});

function labelResponse(a,rows,overrides={}){
  a.step(50);const q=a.socket.frames.at(-1);
  a.socket.onmessage({data:JSON.stringify({kind:"mappingLabels",version:8,sequence:q.sequence,page:q.page,pages:1,total:rows.length,rows,...overrides})});
}
test("label negotiation stages metadata and renders literal custom text",()=>{
  const a=setup("granted",touchOnly,false,false);
  mappingResponse(a,[[0,1,0,74,1]],{},false);
  assert.equal(a.elements.touchSection.hidden,true);
  labelResponse(a,[[0,"PGI-bGl0ZXJhbDwvYj4"]]);
  assert.equal(a.elements.touchSection.hidden,false);
  assert.match(a.elements.mappingDetails.textContent,/<b>literal<\/b> \(X\)/);
  a.window.emit("pagehide");assert.equal(a.elements.mappingDetails.textContent,"");
});
test("labels reject noncanonical base64, invalid UTF8, controls and unknown IDs",()=>{
  for(const row of [[0,"YR"],[0,"_w"],[0,"Cg"],[0,"4oCu"],[1,"YQ"]]){
    const a=setup("granted",touchOnly,false,false);
    mappingResponse(a,[[0,1,0,74,1]],{},false);labelResponse(a,[row]);
    assert.equal(a.socket.closed,true);assert.equal(a.elements.touchSection.hidden,true);
  }
});
test("labels remain hidden during multiple pages and reject duplicates",()=>{
  const a=setup("granted",touchOnly,false,false);
  mappingResponse(a,[[0,1,0,74,1],[2,0,0,60,1]],{},false);
  labelResponse(a,[[0,"V2Fo"]],{pages:2,total:2});
  assert.equal(a.elements.touchSection.hidden,true);
  labelResponse(a,[[0,"V2Fo"]],{pages:2,total:2});assert.equal(a.socket.closed,true);
});

test("global release cancels unsent onsets and awaits pending owner release",()=>{
  const a=setup();a.elements.pianoEnable.emit("click");a.elements.piano0.emit("pointerdown",drumEvent(1));
  a.elements.pad.emit("pointerdown",xyEvent(2));a.elements.pad.emit("pointerup",xyEvent(2));
  a.elements.releaseAll.emit("click");
  a.elements.drumEnable.emit("click");a.elements.drum0.emit("pointerdown",drumEvent(3));
  a.ack();assert.equal(a.socket.frames.at(-1).kind,"pianoKeys");assert.equal(a.socket.frames.at(-1).mask,0);
  assert.equal(a.socket.frames.some(f=>f.kind==="touch"),false);
  assert.equal(a.elements.releaseAll.disabled,true);a.ack();
  assert.match(a.elements.status.textContent,/required Mac acknowledgments received/);
  assert.equal(a.elements.releaseAll.disabled,false);
});
test("global release pending sensor arm follows ACK with release",async()=>{
  const a=setup();await a.elements.motionStart.emit("click");a.orientation(5);a.step();
  assert.equal(a.socket.frames.at(-1).kind,"orientationArm");a.elements.releaseAll.emit("click");a.ack();
  assert.equal(a.socket.frames.at(-1).kind,"motionRelease");a.ack();
  assert.equal(a.window.events.has("deviceorientation"),false);
  assert.match(a.elements.status.textContent,/required Mac acknowledgments received/);
});
test("global release preserves touch release order and closes on missing ACK",()=>{
  const a=setup();a.elements.pad.emit("pointerdown",xyEvent(1));a.elements.releaseAll.emit("click");a.ack();
  assert.equal(a.socket.frames.at(-1).kind,"release");
  a.step(220);assert.equal(a.socket.closed,true);
});
test("global release idle sends no synthetic MIDI frame",()=>{
  const a=setup();a.elements.releaseAll.emit("click");assert.equal(a.socket.frames.length,0);
  assert.match(a.elements.status.textContent,/My controls released locally/);
});

test("views are gated by readiness and release acknowledgments",()=>{
  const a=setup("granted",fullManifest,false,false);
  a.elements.navPlay.emit("click");assert.equal(a.elements.connectionView.hidden,false);
  a.withheld();assert.equal(a.elements.playView.hidden,false);
  a.elements.pianoEnable.emit("click");a.elements.piano0.emit("pointerdown",drumEvent(1));
  a.elements.navSetup.emit("click");assert.equal(a.elements.playView.hidden,false);
  a.elements.releaseAll.emit("click");a.ack();
  a.elements.navSetup.emit("click");assert.equal(a.elements.setupView.hidden,true);
  a.ack();a.elements.navSetup.emit("click");assert.equal(a.elements.setupView.hidden,false);
  a.elements.pad.emit("pointerdown",xyEvent(2));assert.equal(a.socket.frames.at(-1).mask,0);
  a.elements.navConnection.emit("click");assert.equal(a.elements.connectionView.hidden,false);
  a.window.emit("pagehide");assert.equal(a.elements.navPlay.disabled,true);
});
test("ACK latency reports only observed response time and resets on close",()=>{
  const a=setup();assert.match(a.elements.ackLatency.textContent,/no recent sample/);
  a.elements.pad.emit("pointerdown",xyEvent(1));a.ack(37);
  assert.match(a.elements.ackLatency.textContent,/37 ms/);
  assert.match(a.elements.ackLatency.textContent,/Not MIDI\/audio latency/);
  a.window.emit("pagehide");assert.match(a.elements.ackLatency.textContent,/no recent sample/);
});

test("metadata waits a full 50ms after ACK despite delayed delivery",()=>{
  const a=setup("granted",touchOnly,false,false);
  a.step(50);const first=a.socket.frames.at(-1);
  a.step(40);
  a.socket.onmessage({data:JSON.stringify({kind:"mapping",version:8,sequence:first.sequence,page:0,pages:1,total:1,detail:true,rows:[[0,1,0,74,1]]})});
  a.step(49);assert.equal(a.socket.frames.length,1);
  a.step(1);assert.equal(a.socket.frames.at(-1).kind,"mappingLabels");
  assert.equal(a.socket.sendTimes.at(-1)-a.socket.sendTimes.at(-2),90);
});
test("full 64 destination rows and 49 labels complete within bounded metadata phase",()=>{
  const a=setup("granted",fullManifest,false,false);
  const rows=Array.from({length:15},(_,i)=>[0,0,0,60+i,1]);
  for(let i=0;i<49;i++){
    const kind=i===42||i===46?3:i>=8&&i<=41?0:1;
    rows.push([i,kind,0,kind===3?0:kind===0?60:74,1]);
  }
  for(let i=0;i<8;i++){
    a.step(50);const q=a.socket.frames.at(-1);assert.equal(q.kind,"mapping");assert.equal(q.page,i);
    const payload=JSON.stringify({kind:"mapping",version:8,sequence:q.sequence,page:i,pages:8,total:64,detail:true,rows:rows.slice(i*8,i*8+8)});
    assert.equal(payload.length<=256,true);a.step(60);a.socket.onmessage({data:payload});
    assert.equal(a.elements.playView.hidden,true);
  }
  for(let i=0;i<49;i++){
    a.step(50);const q=a.socket.frames.at(-1);assert.equal(q.kind,"mappingLabels");assert.equal(q.page,i);
    const payload=JSON.stringify({kind:"mappingLabels",version:8,sequence:q.sequence,page:i,pages:49,total:49,rows:[[i,"QUFB".repeat(21)+"QQ"]]});
    assert.equal(payload.length<=256,true);a.step(60);a.socket.onmessage({data:payload});
    assert.equal(a.elements.playView.hidden,i!==48);
  }
  assert.equal(a.socket.closed,undefined);assert.match(a.elements.mappingDetails.textContent,/A{64}/);
  assert.equal(a.socket.frames.length,57);
});
test("workload refusal is visible in Play and hidden mode action is rejected",()=>{
  const a=setup("granted",fullManifest,false);
  a.elements.workloadMode.emit("click");assert.match(a.elements.workloadMode.textContent,/Enable experimental/);
  a.elements.pianoEnable.emit("click");a.elements.drumEnable.emit("click");
  assert.match(a.elements.playWorkloadStatus.textContent,/Combination unavailable/);
});
test("ACK sample median uses even pair average",()=>{
  const a=setup();a.elements.pad.emit("pointerdown",xyEvent(1));a.ack(20);
  a.elements.pad.emit("pointerup",xyEvent(1));a.ack(40);
  assert.match(a.elements.ackLatency.textContent,/30 ms/);
});

test("note strips glide only through mapped zones and retain shared finger ownership",()=>{
  const a=setup("granted",{...fullManifest,piano:(1<<0)|(1<<4)|(1<<7)});
  a.elements.pianoStrips.emit("click");
  assert.equal(a.elements.piano1.hidden,true);
  assert.equal(a.elements.piano4.hidden,false);
  a.elements.pianoEnable.emit("click");
  a.elements.piano0.emit("pointerdown",drumEvent(1));a.ack();
  a.elements.piano0.emit("pointerdown",drumEvent(2));
  a.elements.piano0.emit("pointermove",xyEvent(1,50,50));a.step(25);
  assert.equal(a.socket.frames.at(-1).mask,17);a.ack();
  a.elements.piano0.emit("pointerup",drumEvent(2));a.step(25);
  assert.equal(a.socket.frames.at(-1).mask,16);a.ack();
  a.elements.piano0.emit("pointerup",drumEvent(1));a.step(25);
  assert.equal(a.socket.frames.at(-1).mask,0);a.ack();
});
test("note strips layout cannot change during a held or unacknowledged note",()=>{
  const a=setup();a.elements.pianoStrips.emit("click");a.elements.pianoEnable.emit("click");
  a.elements.piano0.emit("pointerdown",drumEvent(1));
  a.elements.pianoStrips.emit("click");assert.equal(a.elements.pianoStrips.textContent,"Piano layout");
  a.ack();a.elements.piano0.emit("pointerup",drumEvent(1));a.step(25);
  a.elements.pianoStrips.emit("click");assert.equal(a.elements.pianoStrips.textContent,"Piano layout");
  a.ack();a.elements.pianoStrips.emit("click");assert.equal(a.elements.pianoStrips.textContent,"Note strips");
});
test("note strip exit releases once and cannot reattack from a stale pointer",()=>{
  const a=setup();a.elements.pianoStrips.emit("click");a.elements.pianoEnable.emit("click");
  a.elements.piano0.emit("pointerdown",drumEvent(1));a.ack();
  a.elements.piano0.emit("pointermove",xyEvent(1,120,50));a.step(25);
  assert.equal(a.socket.frames.at(-1).mask,0);a.ack();
  const count=a.socket.frames.length;
  a.elements.piano0.emit("pointermove",xyEvent(1,50,50));a.step(25);
  assert.equal(a.socket.frames.length,count);
});
test("cancelled strip contact fails closed instead of replaying stale attacks",()=>{
  const a=setup();a.elements.pianoStrips.emit("click");a.elements.pianoEnable.emit("click");
  a.elements.piano0.emit("pointerdown",drumEvent(1));
  a.elements.piano0.emit("pointercancel",drumEvent(1));
  assert.equal(a.socket.closed,true);
  assert.equal(a.elements.pianoEnable.disabled,true);
});


test("group browser waits for neutral ACK before first musical touch",()=>{
  const a=setup("granted",touchOnly,false,true,true);
  assert.equal(a.socket.frames.at(-1).kind,"release");
  assert.equal(a.elements.playView.hidden,true);
  a.elements.pad.emit("pointerdown",xyEvent(1));
  assert.equal(a.socket.frames.length,1);
  a.ack();
  assert.equal(a.elements.playView.hidden,false);
  a.elements.pad.emit("pointerdown",xyEvent(2));
  assert.equal(a.socket.frames.at(-1).kind,"touch");
});
test("group browser neutral handshake covers drum piano and pedal masks",()=>{
  for(const [key,mask,kind] of [["drums",1,"drumPads"],["piano",1,"pianoKeys"],["pedals",8,"pedalboard"]]){
    const manifest={...touchOnly,touch:false,[key]:mask};
    const a=setup("granted",manifest,false,true,true);
    const neutral=a.socket.frames.at(-1);
    assert.equal(neutral.kind,kind);
    assert.equal(neutral.mask,0);
    if(key==="pedals")assert.deepEqual(neutral.levels,[0,0,0,0,0,0]);
    assert.equal(a.elements.playView.hidden,true);
    a.ack();
    assert.equal(a.elements.playView.hidden,false);
  }
});
test("group browser rejects motion families and missing neutral ACK",()=>{
  const mixed=setup("granted",{...touchOnly,tilt:true,drums:1,piano:1},false,true,true);
  assert.equal(mixed.socket.closed,true);
  const a=setup("granted",touchOnly,false,true,true);
  a.step(221);
  assert.equal(a.socket.closed,true);
  assert.equal(a.elements.playView.hidden,true);
});


test("group browser arms two families before Play and preserves explicit workload consent",()=>{
  const a=setup("granted",{...touchOnly,drums:1},false,true,true);
  assert.equal(a.socket.frames.at(-1).kind,"release");
  a.ack();
  assert.equal(a.socket.frames.at(-1).kind,"drumPads");
  assert.equal(a.socket.frames.at(-1).mask,0);
  assert.equal(a.elements.playView.hidden,true);
  a.ack();
  assert.equal(a.elements.playView.hidden,false);
  a.elements.navSetup.emit("click");
  a.elements.workloadMode.emit("click");
  a.elements.navPlay.emit("click");
  a.elements.drumEnable.emit("click");
  a.elements.drum0.emit("pointerdown",drumEvent(1));
  a.step(25);
  assert.equal(a.socket.frames.at(-1).kind,"drumPads");
  assert.equal(a.socket.frames.at(-1).mask,1);
  a.ack();
  a.elements.pad.emit("pointerdown",xyEvent(2));
  a.step(25);
  assert.equal(a.socket.frames.at(-1).kind,"touch");
  a.ack();
  // The ACK may already have dispatched a due held-drum refresh.
  // A release cannot overtake an in-flight frame on the single ACK lane.
  const beforeRelease=a.socket.frames.length;
  a.elements.pad.emit("pointerup",xyEvent(2));
  if(a.socket.frames.at(-1).kind==="drumPads"){
    assert.equal(a.socket.frames.length,beforeRelease);
    assert.equal(a.socket.frames.at(-1).mask,1);
    a.ack();
  }
  a.step(25);
  assert.equal(a.socket.frames.at(-1).kind,"release");
  a.ack();
  assert.equal(a.socket.closed,undefined);
});

test("group browser cannot enter Play when second neutral ACK is missing",()=>{
  const a=setup("granted",{...touchOnly,pedals:8},false,true,true);
  a.ack();
  assert.equal(a.socket.frames.at(-1).kind,"pedalboard");
  a.step(221);
  assert.equal(a.socket.closed,true);
  assert.equal(a.elements.playView.hidden,true);
});


test("group labels remain read-only and Play waits for labels and neutral ACK",()=>{
  const a=setup("granted",{...touchOnly,touch:false,drums:1},false,false,true);
  a.withheld();
  a.step(50);
  const q=a.socket.frames.at(-1);
  assert.equal(q.kind,"mappingLabels");
  assert.equal(a.elements.playView.hidden,true);
  a.socket.onmessage({data:JSON.stringify({kind:"mappingLabels",version:8,sequence:q.sequence,page:0,pages:1,total:1,rows:[[9,Buffer.from("<Kick>").toString("base64url")]]})});
  assert.equal(a.socket.frames.at(-1).kind,"drumPads");
  assert.equal(a.elements.playView.hidden,true);
  a.ack();
  assert.equal(a.elements.playView.hidden,false);
  assert.match(a.elements.drum0.textContent,/<Kick>/);
  assert.match(a.elements.mappingStatus.textContent,/MIDI addresses remain hidden/);
  assert.doesNotMatch(a.elements.mappingDetails.textContent,/Ch \d/);
  a.elements.disconnect.emit("click");
  assert.doesNotMatch(a.elements.drum0.textContent,/<Kick>/);
});
test("group label for unmapped discrete control fails closed",()=>{
  const a=setup("granted",{...touchOnly,touch:false,drums:1},false,false,true);
  a.withheld();a.step(50);
  const q=a.socket.frames.at(-1);
  a.socket.onmessage({data:JSON.stringify({kind:"mappingLabels",version:8,sequence:q.sequence,page:0,pages:1,total:1,rows:[[10,"U25hcmU"]]})});
  assert.equal(a.socket.closed,true);
  assert.equal(a.elements.playView.hidden,true);
});
test("group refuses misleading channel-only mapping details",()=>{
  const a=setup("granted",touchOnly,false,false,true);
  mappingResponse(a,[[0,1,0,74,1]],{},false);
  assert.equal(a.socket.closed,true);
});


test("layout presentation edits save and restore without sending MIDI",()=>{
  const stored=new Map(),a=setup("granted",fullManifest,false,true,false,stored);
  a.elements.navSetup.emit("click");
  a.elements.layoutPanel.value="pianoSection";a.elements.layoutPanel.emit("change");
  a.elements.layoutUp.emit("click");a.elements.layoutWide.emit("click");
  a.elements.layoutSize.value="large";a.elements.layoutSize.emit("change");
  a.elements.layoutSave.emit("click");
  assert.equal(a.socket.frames.length,0);
  assert.equal(a.elements.pianoSection.style.order,"1");
  assert.equal(a.elements.playView.children[1],a.elements.pianoSection);
  assert.equal(a.elements.pianoSection.attributes["data-wide"],"false");
  assert.equal(a.elements.playView.attributes["data-size"],"large");
  const data=JSON.parse(stored.get("tihulu.remote.presentation.v1"));
  assert.deepEqual(Object.keys(data).sort(),["order","size","version","wide"]);
  const b=setup("granted",fullManifest,false,true,false,stored);
  assert.equal(b.elements.pianoSection.style.order,"1");
  assert.equal(b.elements.playView.attributes["data-size"],"large");
  b.elements.navSetup.emit("click");b.elements.layoutReset.emit("click");
  assert.equal(stored.size,0);assert.equal(b.elements.pianoSection.style.order,"2");
});

test("layout cannot change during active or pending musical ownership",()=>{
  const a=setup("granted",fullManifest,false);
  a.elements.pad.emit("pointerdown",{pointerId:1,button:0,clientX:25,clientY:25,preventDefault(){}});
  a.elements.navSetup.emit("click");a.elements.layoutPanel.value="pianoSection";
  a.elements.layoutUp.emit("click");a.elements.layoutSize.value="large";a.elements.layoutSize.emit("change");
  assert.equal(a.elements.pianoSection.style.order,"2");
  assert.equal(a.elements.playView.attributes["data-size"],"normal");
  assert.equal(a.socket.frames.length,1);
  a.ack();a.elements.pad.emit("pointerup",{pointerId:1});a.ack();
  a.elements.navSetup.emit("click");a.elements.layoutUp.emit("click");
  assert.equal(a.elements.pianoSection.style.order,"1");
});

test("malformed stored layout fails closed and unmapped panels cannot be edited",()=>{
  const stored=new Map([["tihulu.remote.presentation.v1",JSON.stringify({version:1,order:["pianoSection"],wide:[],size:"large"})]]);
  const a=setup("granted",{...fullManifest,touch:true,drums:0,piano:0,pedals:0,tilt:false,acceleration:false,rotation:false,airDrums:false},false,true,false,stored);
  assert.equal(a.elements.playView.attributes["data-size"],"normal");
  a.elements.navSetup.emit("click");
  assert.deepEqual(a.elements.layoutPanel.children.map(x=>x.value),["touchSection"]);
  a.elements.layoutPanel.value="pianoSection";a.elements.layoutWide.emit("click");
  assert.equal(a.elements.pianoSection.attributes["data-wide"],"true");
  assert.equal(a.socket.frames.length,0);
});


test("layout preferences never change host admission and storage failure remains local",()=>{
  const stored=new Map();
  stored.set=()=>{throw Error("Storage unavailable")};
  const a=setup("granted",fullManifest,false,true,false,stored);
  a.elements.navSetup.emit("click");
  a.elements.layoutSize.value="compact";a.elements.layoutSize.emit("change");
  a.elements.layoutSave.emit("click");
  assert.match(a.elements.layoutStatus.textContent,/Storage unavailable/);
  assert.equal(a.elements.playView.attributes["data-size"],"compact");
  a.elements.navPlay.emit("click");
  assert.equal(a.elements.layoutSection.hidden,true);
  a.elements.drum0.emit("pointerdown",drumEvent(1));
  assert.equal(a.socket.frames.length,0);
  a.elements.drumEnable.emit("click");
  a.elements.drum0.emit("pointerdown",drumEvent(1));
  assert.equal(a.socket.frames.at(-1).mask,1);
  a.ack();a.elements.drum0.emit("pointerup",drumEvent(1));a.step();a.ack();
  assert.equal(a.socket.frames.at(-1).mask,0);
});


function layoutDragRows(a){
  const handles=a.elements.layoutDragList.children;
  handles.forEach((h,i)=>h.getBoundingClientRect=()=>({top:i*48,height:44,width:200,left:0}));
  return handles;
}
function layoutPointer(pointerId,clientY){return {pointerId,clientY,button:0,preventDefault(){}};}
test("mobile pointer drag reorders mapped panels without any musical messages",()=>{
  const a=setup("granted",fullManifest,false);
  a.elements.navSetup.emit("click");
  const handles=layoutDragRows(a),piano=handles[2];
  piano.emit("pointerdown",layoutPointer(1,110));
  piano.emit("pointermove",layoutPointer(1,5));
  assert.equal(handles[0].attributes["data-target"],"true");
  piano.emit("pointerup",layoutPointer(1,5));
  assert.equal(a.elements.playView.children[0],a.elements.pianoSection);
  assert.equal(a.elements.playView.children[1],a.elements.touchSection);
  assert.equal(a.elements.playView.children[2],a.elements.drumSection);
  assert.equal(a.socket.frames.length,0);
});
test("mobile layout drag cancellation and stale pointer cannot reorder",()=>{
  const a=setup("granted",fullManifest,false);
  a.elements.navSetup.emit("click");
  const handles=layoutDragRows(a),piano=handles[2];
  piano.emit("pointerdown",layoutPointer(1,110));
  piano.emit("pointercancel",layoutPointer(1,5));
  piano.emit("pointerup",layoutPointer(1,5));
  assert.equal(a.elements.pianoSection.style.order,"2");
  piano.emit("pointerdown",layoutPointer(2,110));
  a.elements.navPlay.emit("click");
  piano.emit("pointerup",layoutPointer(2,5));
  assert.equal(a.elements.pianoSection.style.order,"2");
  assert.equal(a.socket.frames.length,0);
});


test("idle heartbeat does not interrupt mobile layout drag or alter liveness wire",()=>{
  const a=setup("granted",fullManifest,false);
  a.elements.navSetup.emit("click");
  const handles=layoutDragRows(a),piano=handles[2];
  piano.emit("pointerdown",layoutPointer(1,110));
  a.step(500);
  assert.equal(a.socket.frames.at(-1).kind,"heartbeat");
  piano.emit("pointermove",layoutPointer(1,5));
  piano.emit("pointerup",layoutPointer(1,5));
  assert.equal(a.elements.pianoSection.style.order,"0");
  assert.deepEqual(a.socket.frames.map(x=>x.kind),["heartbeat"]);
  a.ack();
  assert.equal(a.socket.closed,undefined);
});
test("obsolete mobile drag handles cannot mutate a rebuilt layout",()=>{
  const a=setup("granted",fullManifest,false);
  a.elements.navSetup.emit("click");
  const old=layoutDragRows(a)[2];
  old.emit("pointerdown",layoutPointer(1,110));
  old.emit("pointerup",layoutPointer(1,5));
  assert.equal(a.elements.pianoSection.style.order,"0");
  old.emit("pointerdown",layoutPointer(1,5));
  old.emit("pointerup",layoutPointer(1,220));
  assert.equal(a.elements.pianoSection.style.order,"0");
  assert.equal(a.socket.frames.length,0);
});

test("per-panel presentation overrides inherit, persist and retain original MIDI masks",()=>{
  const stored=new Map(),a=setup("granted",fullManifest,false,true,false,stored);
  a.elements.navSetup.emit("click");
  a.elements.layoutPanel.value="drumSection";a.elements.layoutPanel.emit("change");
  a.elements.panelSize.value="large";a.elements.panelSize.emit("change");
  a.elements.panelColumns.value="2";a.elements.panelColumns.emit("change");
  a.elements.layoutSize.value="compact";a.elements.layoutSize.emit("change");
  assert.equal(a.elements.drumSection.attributes["data-size"],"large");
  assert.equal(a.elements.touchSection.attributes["data-size"],"compact");
  assert.equal(a.elements.drumGrid.attributes["data-columns"],"2");
  a.elements.layoutSave.emit("click");
  const b=setup("granted",fullManifest,false,true,false,stored);
  assert.equal(b.elements.drumSection.attributes["data-size"],"large");
  assert.equal(b.elements.drumGrid.attributes["data-columns"],"2");
  b.elements.drumEnable.emit("click");b.elements.drum3.emit("pointerdown",drumEvent(2));
  assert.equal(b.socket.frames.at(-1).mask,8);
  b.ack();b.elements.drum3.emit("pointerup",drumEvent(2));b.step();b.ack();
  assert.equal(b.socket.frames.at(-1).mask,0);
});
test("invalid detail data cannot override mapped controls or layout",()=>{
  const stored=new Map([["tihulu.remote.panel-details.v1",JSON.stringify({version:1,sizes:{touchSection:"huge"},columns:{drumSection:"99"}})]]);
  const a=setup("granted",fullManifest,false,true,false,stored);
  assert.equal(a.elements.touchSection.attributes["data-size"],"normal");
  assert.equal(a.elements.drumGrid.attributes["data-columns"],"auto");
  a.elements.navSetup.emit("click");
  a.elements.layoutPanel.value="tiltSection";a.elements.layoutPanel.emit("change");
  assert.equal(a.elements.panelSize.disabled,true);
  a.elements.panelSize.value="large";a.elements.panelSize.emit("change");
  assert.equal(a.elements.tiltSection.attributes["data-size"],"normal");
  assert.equal(a.socket.frames.length,0);
});

function setHoldPedal(a,i){
  a.elements.navSetup.emit("click");
  a.elements["pedalMode"+i].value="hold";a.elements["pedalMode"+i].emit("change");
  a.elements.navPlay.emit("click");a.elements.pedalEnable.emit("click");
}
test("hold pedal queues short press and lift without synthetic click retrigger",()=>{
  const a=setup("granted",fullManifest,false);setHoldPedal(a,3);
  const b=a.elements.pedalToggle3;
  b.emit("pointerdown",drumEvent(1));b.emit("pointerup",drumEvent(1));b.emit("click");
  assert.equal(a.socket.frames.length,1);assert.equal(a.socket.frames[0].mask,8);
  a.ack();a.step();assert.equal(a.socket.frames.at(-1).mask,0);a.ack();
  assert.equal(a.socket.frames.length,2);
});
test("hold pedal retains independent fingers and toggle FX",()=>{
  const a=setup("granted",fullManifest,false);setHoldPedal(a,3);
  const b=a.elements.pedalToggle3;
  b.emit("pointerdown",drumEvent(1));a.ack();
  b.emit("pointerdown",drumEvent(2));b.emit("pointerup",drumEvent(1));
  a.elements.pedalToggle4.emit("click");a.step();assert.equal(a.socket.frames.at(-1).mask,24);a.ack();
  b.emit("pointercancel",drumEvent(2));a.step();assert.equal(a.socket.frames.at(-1).mask,16);a.ack();
  a.elements.pedalToggle4.emit("click");a.step();assert.equal(a.socket.frames.at(-1).mask,0);a.ack();
});
test("release all clears held pedal owners before stale pointer up",()=>{
  const a=setup("granted",fullManifest,false);setHoldPedal(a,5);
  const b=a.elements.pedalToggle5;
  b.emit("pointerdown",drumEvent(3));
  a.elements.releaseAll.emit("click");
  a.ack();a.step();assert.equal(a.socket.frames.at(-1).mask,0);a.ack();
  b.emit("pointerup",drumEvent(3));b.emit("click");
  assert.equal(a.socket.frames.length,2);
});
test("hold mode persists and keyboard repeat cannot latch a pedal",()=>{
  const stored=new Map(),a=setup("granted",fullManifest,false,true,false,stored);
  a.elements.navSetup.emit("click");a.elements.pedalMode4.value="hold";a.elements.pedalMode4.emit("change");
  a.elements.layoutSave.emit("click");
  const b=setup("granted",fullManifest,false,true,false,stored);
  b.elements.pedalEnable.emit("click");
  const p=b.elements.pedalToggle4,key={key:" ",preventDefault(){}};
  p.emit("keydown",key);p.emit("keydown",{...key,repeat:true});a.elements.pedalMode4.value="toggle";
  b.ack();p.emit("blur");b.step();assert.equal(b.socket.frames.at(-1).mask,0);b.ack();
  assert.deepEqual(b.socket.frames.map(x=>x.mask),[16,0]);
});

test("individual drum order retains unmapped slots and original wire identity",()=>{
  const stored=new Map(),manifest={...fullManifest,drums:5};
  const a=setup("granted",manifest,false,true,false,stored);
  a.elements.navSetup.emit("click");a.elements.layoutPanel.value="drumSection";a.elements.layoutPanel.emit("change");
  assert.deepEqual(a.elements.gridControl.children.map(x=>x.value),["0","2"]);
  a.elements.gridControl.value="2";a.elements.gridControl.emit("change");a.elements.gridControlUp.emit("click");
  assert.equal(a.elements.drumGrid.children[0],a.elements.drum2);
  assert.equal(a.elements.drumGrid.children[1],a.elements.drum1);
  a.elements.layoutSave.emit("click");
  const b=setup("granted",manifest,false,true,false,stored);
  assert.equal(b.elements.drumGrid.children[0],b.elements.drum2);
  b.elements.drumEnable.emit("click");b.elements.drum2.emit("pointerdown",drumEvent(4));
  assert.equal(b.socket.frames.at(-1).mask,4);b.ack();
  b.elements.drum2.emit("pointerup",drumEvent(4));b.step();b.ack();
  assert.equal(b.socket.frames.at(-1).mask,0);
});
test("individual pedal order never changes logical switch or unmapped admission",()=>{
  const a=setup("granted",{...fullManifest,pedals:40},false);
  assert.equal(a.elements.pedalCell0.hidden,true);
  a.elements.navSetup.emit("click");a.elements.layoutPanel.value="pedalSection";a.elements.layoutPanel.emit("change");
  assert.deepEqual(a.elements.gridControl.children.map(x=>x.value),["3","5"]);
  a.elements.gridControl.value="5";a.elements.gridControl.emit("change");a.elements.gridControlUp.emit("click");
  assert.equal(a.elements.pedalGrid.children[3],a.elements.pedalCell5);
  a.elements.navPlay.emit("click");a.elements.pedalEnable.emit("click");
  a.elements.pedalToggle0.emit("click");assert.equal(a.socket.frames.length,0);
  a.elements.pedalToggle5.emit("click");assert.equal(a.socket.frames.at(-1).mask,32);
});

test("custom panel moves existing mapped nodes and retains wire identities",()=>{
  const stored=new Map(),a=setup("granted",fullManifest,true,true,false,stored);
  a.elements.navSetup.emit("click");
  for(const id of ["d2","p4","p0"]){a.elements.customAddChoice.value=id;a.elements.customAdd.emit("click");}
  assert.deepEqual(a.elements.customGrid.children,[a.elements.drum2,a.elements.pedalCell4,a.elements.pedalCell0]);
  assert.equal(a.elements.drumGrid.children.includes(a.elements.drum2),false);
  assert.equal(a.elements.pedalGrid.children.includes(a.elements.pedalCell4),false);
  a.elements.customChoice.value="p4";a.elements.customUp.emit("click");a.elements.layoutSave.emit("click");
  const b=setup("granted",fullManifest,true,true,false,stored);
  assert.equal(b.elements.customGrid.children[0],b.elements.pedalCell4);
  b.elements.customDrumEnable.emit("click");b.elements.drum2.emit("pointerdown",drumEvent(2));
  assert.equal(b.socket.frames.at(-1).mask,4);b.ack();
  b.elements.drum2.emit("pointerup",drumEvent(2));b.step();b.ack();
  b.elements.customDrumEnable.emit("click");b.elements.customPedalEnable.emit("click");
  b.elements.pedalToggle4.emit("click");b.step();assert.equal(b.socket.frames.at(-1).mask,16);
});
test("custom panel rejects unavailable aliases and preserves dormant selections",()=>{
  const stored=new Map([["tihulu.remote.panel-details.v1",JSON.stringify({version:1,sizes:{},columns:{},custom:["d2","p4"]})]]);
  const a=setup("granted",{...fullManifest,drums:1,pedals:0},false,true,false,stored);
  assert.equal(a.elements.customSection.hidden,true);
  a.elements.navSetup.emit("click");a.elements.customAddChoice.value="d2";a.elements.customAdd.emit("click");
  assert.equal(a.elements.customGrid.children.length,0);
  a.elements.customAddChoice.value="d0";a.elements.customAdd.emit("click");
  assert.equal(a.elements.customGrid.children[0],a.elements.drum0);
  a.elements.customChoice.value="d0";a.elements.customRemove.emit("click");
  assert.equal(a.elements.customGrid.children.length,0);
  assert.equal(a.elements.drumGrid.children[0],a.elements.drum0);
  a.elements.layoutSave.emit("click");
  assert.deepEqual(JSON.parse(stored.get("tihulu.remote.panel-details.v1")).custom,["d2","p4"]);
  assert.equal(a.socket.frames.length,0);
});

test("slider orientation and initial level persist without implicit activation",()=>{
  const stored=new Map(),a=setup("granted",fullManifest,false,true,false,stored);
  a.elements.navSetup.emit("click");
  a.elements.sliderChoice.value="2";a.elements.sliderChoice.emit("change");
  a.elements.sliderDirection.value="vertical";a.elements.sliderDefault.value="37";a.elements.sliderApply.emit("click");
  a.elements.layoutSave.emit("click");
  assert.equal(a.elements.pedalLevel2.attributes["aria-orientation"],"vertical");
  assert.equal(a.socket.frames.length,0);
  const b=setup("granted",fullManifest,false,true,false,stored);
  assert.equal(b.elements.pedalLevel2.value,"37");
  assert.equal(b.elements.pedalLevel2.attributes["data-vertical"],"true");
  b.elements.pedalEnable.emit("click");assert.equal(b.socket.frames.length,0);
  b.elements.pedalToggle2.emit("click");assert.equal(b.socket.frames.at(-1).mask,4);
  assert.equal(b.socket.frames.at(-1).levels[2],0.37);
});
test("slider settings reject invalid numeric values and cannot edit while active",()=>{
  const a=setup("granted",fullManifest,false);
  a.elements.navSetup.emit("click");
  a.elements.sliderChoice.value="0";a.elements.sliderChoice.emit("change");
  a.elements.sliderDefault.value="101";a.elements.sliderApply.emit("click");
  assert.equal(a.elements.pedalLevel0.value,"100");
  a.elements.navPlay.emit("click");a.elements.pedalEnable.emit("click");a.elements.pedalToggle0.emit("click");a.ack();
  a.elements.navSetup.emit("click");a.elements.sliderDefault.value="1";a.elements.sliderApply.emit("click");
  assert.equal(a.elements.pedalLevel0.value,"100");assert.equal(a.socket.frames.length,1);
});
test("custom panel focus order follows visual order and moved controls leave original editor",()=>{
  const a=setup("granted",fullManifest,false);
  a.elements.navSetup.emit("click");a.elements.customAddChoice.value="d2";a.elements.customAdd.emit("click");
  assert.equal(a.elements.playView.children[0],a.elements.customSection);
  a.elements.layoutPanel.value="drumSection";a.elements.layoutPanel.emit("change");
  assert.equal(a.elements.gridControl.children.some(x=>x.value==="2"),false);
});

test("custom panel family release uses existing owners and ignores inactive families",()=>{
  const stored=new Map([["tihulu.remote.panel-details.v1",JSON.stringify({version:1,sizes:{},columns:{},custom:["d2","p4"]})]]);
  const a=setup("granted",fullManifest,false,true,false,stored);
  a.elements.customDrumRelease.emit("click");a.elements.customPedalRelease.emit("click");
  assert.equal(a.socket.frames.length,0);
  a.elements.customDrumEnable.emit("click");a.elements.drum2.emit("pointerdown",drumEvent(2));
  assert.equal(a.socket.frames.at(-1).mask,4);a.ack();
  a.elements.customDrumRelease.emit("click");a.step();
  assert.equal(a.socket.frames.at(-1).kind,"drumPads");
  assert.equal(a.socket.frames.at(-1).mask,0);a.ack();
  a.elements.drum2.emit("pointerup",drumEvent(2));
  a.elements.customDrumEnable.emit("click");a.elements.customPedalEnable.emit("click");
  a.elements.pedalToggle4.emit("click");a.step();
  assert.equal(a.socket.frames.at(-1).mask,16);a.ack();
  a.elements.customPedalRelease.emit("click");a.step();
  assert.equal(a.socket.frames.at(-1).kind,"pedalboard");
  assert.equal(a.socket.frames.at(-1).mask,0);a.ack();
  assert.deepEqual(a.socket.frames.filter(f=>f.kind==="drumPads").map(f=>f.mask),[4,0]);
  assert.deepEqual(a.socket.frames.filter(f=>f.kind==="pedalboard").map(f=>f.mask),[16,0]);
});

test("dormant custom controls can be removed from a full saved panel",()=>{
  const saved=["d1","d2","d3","d4","d5","d6","d7","p4"];
  const stored=new Map([["tihulu.remote.panel-details.v1",JSON.stringify({version:1,sizes:{},columns:{},custom:saved})]]);
  const a=setup("granted",{...fullManifest,drums:1,pedals:0},false,true,false,stored);
  a.elements.navSetup.emit("click");
  assert.equal(a.elements.customAdd.disabled,true);
  assert.equal(a.elements.customChoice.children.length,8);
  a.elements.customChoice.value="p4";a.elements.customChoice.emit("change");
  a.elements.customRemove.emit("click");
  a.elements.customAddChoice.value="d0";a.elements.customAdd.emit("click");
  a.elements.layoutSave.emit("click");
  assert.deepEqual(JSON.parse(stored.get("tihulu.remote.panel-details.v1")).custom,[...saved.slice(0,7),"d0"]);
  assert.deepEqual(a.elements.customGrid.children,[a.elements.drum0]);
  assert.equal(a.socket.frames.length,0);
});
test("dormant custom reorder preserves saved identities and emits no frames",()=>{
  const stored=new Map([["tihulu.remote.panel-details.v1",JSON.stringify({version:1,sizes:{},columns:{},custom:["d1","d0"]})]]);
  const a=setup("granted",{...fullManifest,drums:1,pedals:0},false,true,false,stored);
  a.elements.navSetup.emit("click");
  a.elements.customChoice.value="d1";a.elements.customDown.emit("click");
  a.elements.layoutSave.emit("click");
  assert.deepEqual(JSON.parse(stored.get("tihulu.remote.panel-details.v1")).custom,["d0","d1"]);
  assert.deepEqual(a.elements.customGrid.children,[a.elements.drum0]);
  assert.equal(a.socket.frames.length,0);
});

test("custom grid columns persist and reject invalid or active edits without sending MIDI",()=>{
  const stored=new Map(),a=setup("granted",fullManifest,false,true,false,stored);
  a.elements.navSetup.emit("click");
  a.elements.customColumns.value="3";a.elements.customColumns.emit("change");
  a.elements.layoutSave.emit("click");
  assert.equal(a.elements.customGrid.attributes["data-columns"],"3");
  assert.equal(JSON.parse(stored.get("tihulu.remote.panel-details.v1")).customColumns,"3");
  a.elements.customColumns.value="99";a.elements.customColumns.emit("change");
  assert.equal(a.elements.customColumns.value,"3");
  assert.equal(a.socket.frames.length,0);
  const b=setup("granted",fullManifest,false,true,false,stored);
  assert.equal(b.elements.customGrid.attributes["data-columns"],"3");
  b.elements.customColumns.value="1";b.elements.customColumns.emit("change");
  assert.equal(b.elements.customGrid.attributes["data-columns"],"3");
  assert.equal(b.socket.frames.length,0);
  b.elements.navSetup.emit("click");b.elements.layoutReset.emit("click");
  assert.equal(b.elements.customGrid.attributes["data-columns"],"2");
});

test("fully moved surface hides only empty originals and retains release controls",()=>{
  const stored=new Map(),manifest={...fullManifest,drums:4,pedals:16};
  const a=setup("granted",manifest,false,true,false,stored);
  a.elements.navSetup.emit("click");
  for(const id of ["d2","p4"]){
    a.elements.customAddChoice.value=id;a.elements.customAdd.emit("click");
  }
  assert.equal(a.elements.drumSection.hidden,true);
  assert.equal(a.elements.pedalSection.hidden,true);
  assert.equal(a.elements.customSection.hidden,false);
  assert.equal(a.elements.customDrumRelease.hidden,false);
  assert.equal(a.elements.customPedalRelease.hidden,false);
  a.elements.layoutSave.emit("click");
  const b=setup("granted",manifest,false,true,false,stored);
  assert.equal(b.elements.drumSection.hidden,true);
  b.elements.customDrumEnable.emit("click");
  b.elements.drum2.emit("pointerdown",drumEvent(7));
  assert.equal(b.socket.frames.at(-1).mask,4);b.ack();
  b.elements.customDrumRelease.emit("click");b.step();b.ack();
  assert.equal(b.socket.frames.at(-1).mask,0);
  b.elements.customDrumEnable.emit("click");
  b.elements.navSetup.emit("click");
  b.elements.customChoice.value="d2";b.elements.customRemove.emit("click");
  assert.equal(b.elements.drumSection.hidden,false);
  assert.equal(b.elements.pedalSection.hidden,true);
  assert.equal(b.elements.customDrumRelease.hidden,true);
  assert.equal(b.elements.drumGrid.children.includes(b.elements.drum2),true);
  assert.deepEqual(b.socket.frames.filter(f=>f.kind==="drumPads").map(f=>f.mask),[4,0]);
});

test("custom aliases persist as text without changing note identity",()=>{
  const stored=new Map(),a=setup("granted",fullManifest,false,true,false,stored);
  a.elements.navSetup.emit("click");
  for(const id of ["d2","p4"]){
    a.elements.customAddChoice.value=id;a.elements.customAdd.emit("click");
  }
  a.elements.customChoice.value="d2";a.elements.customChoice.emit("change");
  a.elements.customAlias.value="<Kick & Snare>";a.elements.customAliasApply.emit("click");
  assert.equal(a.elements.drum2.textContent,"<Kick & Snare>");
  a.elements.customChoice.value="p4";a.elements.customChoice.emit("change");
  a.elements.customAlias.value="Drive";a.elements.customAliasApply.emit("click");
  assert.match(a.elements.pedalToggle4.textContent,/^Drive · /);
  a.elements.layoutSave.emit("click");
  assert.deepEqual(JSON.parse(stored.get("tihulu.remote.panel-details.v1")).customAliases,{d2:"<Kick & Snare>",p4:"Drive"});
  assert.equal(a.socket.frames.length,0);
  const b=setup("granted",fullManifest,false,true,false,stored);
  assert.equal(b.elements.drum2.textContent,"<Kick & Snare>");
  b.elements.customDrumEnable.emit("click");b.elements.drum2.emit("pointerdown",drumEvent(8));
  assert.equal(b.socket.frames.at(-1).mask,4);b.ack();
  b.elements.drum2.emit("pointerup",drumEvent(8));b.step();b.ack();
  b.elements.customDrumEnable.emit("click");b.elements.navSetup.emit("click");
  b.elements.customChoice.value="d2";b.elements.customChoice.emit("change");
  b.elements.customAliasClear.emit("click");
  assert.notEqual(b.elements.drum2.textContent,"<Kick & Snare>");
  b.elements.customChoice.value="p4";b.elements.customRemove.emit("click");
  b.elements.layoutSave.emit("click");
  assert.deepEqual(JSON.parse(stored.get("tihulu.remote.panel-details.v1")).customAliases,{});
  assert.deepEqual(b.socket.frames.filter(f=>f.kind==="drumPads").map(f=>f.mask),[4,0]);
});
test("custom alias rejects controls and cannot change outside idle editor",()=>{
  const stored=new Map(),a=setup("granted",fullManifest,false,true,false,stored);
  a.elements.navSetup.emit("click");a.elements.customAddChoice.value="d0";a.elements.customAdd.emit("click");
  a.elements.customChoice.value="d0";a.elements.customChoice.emit("change");
  for(const invalid of ["x".repeat(33),"\u202Ehidden","a\n b","   "]){
    a.elements.customAlias.value=invalid;a.elements.customAliasApply.emit("click");
  }
  a.elements.layoutSave.emit("click");
  assert.deepEqual(JSON.parse(stored.get("tihulu.remote.panel-details.v1")).customAliases,{});
  a.elements.navPlay.emit("click");
  a.elements.customAlias.value="Injected";a.elements.customAliasApply.emit("click");
  assert.notEqual(a.elements.drum0.textContent,"Injected");
  assert.equal(a.socket.frames.length,0);
});

test("malformed stored alias selections fail closed and reset clears unsaved text",()=>{
  for(const bad of [
    {custom:"d0",customAliases:{d0:"Bad"}},
    {custom:["d0"],customAliases:{d1:"Wrong control"}},
    {custom:["d0"],customAliases:{d0:"x".repeat(33)}}
  ]){
    const stored=new Map([["tihulu.remote.panel-details.v1",JSON.stringify({version:1,sizes:{},columns:{},...bad})]]);
    const a=setup("granted",fullManifest,false,true,false,stored);
    assert.equal(a.elements.customSection.hidden,true);
    a.elements.navSetup.emit("click");
    a.elements.customAddChoice.value="d0";a.elements.customAdd.emit("click");
    a.elements.customAlias.value="Unsaved";
    a.elements.layoutReset.emit("click");
    assert.equal(a.elements.customAlias.value,"");
    assert.equal(a.elements.customSection.hidden,true);
    assert.equal(a.socket.frames.length,0);
  }
});


test("device mode menu switches only after old touch release ACK",()=>{
  const a=setup(),e=a.elements;
  const down={pointerId:1,button:0,clientX:25,clientY:25,preventDefault(){}};
  e.pad.emit("pointerdown",down);assert.equal(a.socket.frames.at(-1).kind,"touch");
  e.playMode.value="piano";e.playMode.emit("change");
  assert.equal(e.playMode.disabled,true);assert.equal(e.pianoEnable.disabled,true);
  a.ack();a.step(50);assert.equal(a.socket.frames.at(-1).kind,"release");
  assert.equal(e.playMode.disabled,true);
  a.ack();assert.equal(e.playMode.disabled,false);
  assert.equal(e.playMode.value,"piano");assert.equal(e.touchSection.hidden,true);assert.equal(e.pianoSection.hidden,false);
  assert.equal(e.pianoEnable.disabled,false);assert.equal(e.drumEnable.disabled,true);
  const count=a.socket.frames.length;
  e.pad.emit("pointerdown",down);assert.equal(a.socket.frames.length,count);
  e.pianoEnable.emit("click");assert.equal(a.socket.frames.length,count);
});

test("device mode menu refuses unassigned modes and never auto-arms",()=>{
  const a=setup("granted",{...fullManifest,touch:true,tilt:false,acceleration:false,rotation:false,airDrums:false,drums:0,piano:0,pedals:0},false),e=a.elements;
  assert.equal(e.playMode.children.find(x=>x.value==="gyro").disabled,true);
  e.playMode.value="gyro";e.playMode.emit("change");assert.equal(e.playMode.value,"all");
  e.playMode.value="xy";e.playMode.emit("change");assert.equal(e.playMode.value,"xy");
  assert.equal(a.socket.frames.length,0);
  assert.equal(e.pianoSection.hidden,true);assert.equal(e.touchSection.hidden,false);
});

test("device mode transition with missing release acknowledgement closes without opening next mode",()=>{
  const a=setup(),e=a.elements;
  e.pad.emit("pointerdown",{pointerId:1,button:0,clientX:25,clientY:25,preventDefault(){}});a.ack();
  e.playMode.value="drums";e.playMode.emit("change");a.step(50);
  assert.equal(a.socket.frames.at(-1).kind,"release");
  a.step(350);assert.equal(a.socket.closed,true);
  assert.equal(e.playMode.disabled,true);assert.equal(e.playMode.value,"all");
  assert.equal(e.drumEnable.disabled,true);
});

test("device mode menu keeps motion permission explicit and releases active gyro before selecting pedals",async()=>{
  const a=setup(),e=a.elements;
  e.playMode.value="gyro";e.playMode.emit("change");
  assert.equal(e.tiltSection.hidden,true);assert.equal(e.rotationSection.hidden,false);assert.equal(e.accelSection.hidden,true);
  assert.equal(a.window.events.has("devicemotion"),false);
  await e.rotationStart.emit("click");
  a.window.emit("devicemotion",{rotationRate:{alpha:0,beta:0,gamma:0}});a.step();a.ack();
  e.playMode.value="pedals";e.playMode.emit("change");a.step(50);
  assert.equal(a.socket.frames.at(-1).kind,"rotationRelease");
  a.ack();assert.equal(e.playMode.value,"pedals");assert.equal(e.pedalSection.hidden,false);
  assert.equal(a.window.events.has("devicemotion"),false);
});


test("group browser arms four assigned families but retains a two-family workload limit",()=>{
  const a=setup("granted",{...touchOnly,drums:1,piano:1,pedals:8},false,true,true);
  for(const kind of ["release","drumPads","pianoKeys","pedalboard"]){
    assert.equal(a.socket.frames.at(-1).kind,kind);
    assert.equal(a.elements.playView.hidden,true);
    a.ack();
  }
  assert.equal(a.elements.playView.hidden,false);
  a.elements.navSetup.emit("click");
  a.elements.workloadMode.emit("click");
  a.elements.navPlay.emit("click");
  a.elements.drumEnable.emit("click");
  a.elements.pianoEnable.emit("click");
  a.elements.pedalEnable.emit("click");
  assert.match(a.elements.playWorkloadStatus.textContent,/Combination unavailable/);
  assert.equal(a.elements.pedalEnable.textContent,"Enable pedalboard");
  const b=setup("granted",{...touchOnly,drums:1,piano:1,pedals:8},false,true,true);
  b.ack();b.ack();b.ack();
  assert.equal(b.socket.frames.at(-1).kind,"pedalboard");
  b.step(221);
  assert.equal(b.socket.closed,true);
  assert.equal(b.elements.playView.hidden,true);
});


test("air stick requires neutral and sends mapped bounded pulse",async()=>{
  const a=setup("granted",{...touchOnly,touch:false,drums:2},false);
  a.elements.playMode.value="stick";a.elements.playMode.emit("change");
  await a.elements.airStickStart.emit("click");
  const motion=x=>a.window.emit("devicemotion",{acceleration:{x,y:0,z:0}});
  motion(10);assert.equal(a.socket.frames.length,0);
  motion(0);motion(10);a.step(25);
  assert.equal(a.socket.frames.at(-1).kind,"drumPads");assert.equal(a.socket.frames.at(-1).mask,2);
  a.ack();a.step(80);assert.equal(a.socket.frames.at(-1).mask,0);a.ack();
  a.elements.airStickStop.emit("click");assert.equal(a.window.events.has("devicemotion"),false);
});
test("two sticks with simultaneous strikes wait independently for an idle heartbeat ACK",async()=>{
  const left=pairedKit(new Map(),51),right=pairedKit(new Map(),204);
  for(const stick of [left,right]){
    await stick.elements.airStickStart.emit("click");
    // Idle for a heartbeat, with a steady stream of fresh sensor samples.
    for(let i=0;i<6;i++){
      stick.window.emit("devicemotion",{acceleration:{x:0,y:0,z:0}});
      stick.step(85);
    }
    assert.deepEqual(stick.socket.frames.map(f=>f.kind),["heartbeat"]);
    stick.window.emit("devicemotion",{acceleration:{x:10,y:0,z:0}});
    assert.equal(stick.socket.frames.length,1);
  }
  right.ack(16);
  assert.deepEqual(right.socket.frames.map(f=>f.mask),[undefined,4]);
  assert.equal(left.socket.frames.length,1);
  left.ack(24);
  assert.deepEqual(left.socket.frames.map(f=>f.mask),[undefined,1]);
  left.elements.airStickStop.emit("click");
  left.ack(16);
  assert.deepEqual(left.socket.frames.map(f=>f.mask),[undefined,1,0]);
  assert.equal(right.socket.frames.at(-1).mask,4);
  assert.equal(right.elements.stickLastHit.textContent,"");
  right.ack(16);
  assert.equal(right.elements.stickLastHit.textContent,"Last strike accepted by Mac · Pad 3");
  assert.equal(left.elements.stickLastHit.textContent,"");
  assert.equal(right.elements.drumStatus.hidden,true);
  assert.equal(right.elements.drumPadGuide.hidden,true);
  right.step(50);
  assert.deepEqual(right.socket.frames.map(f=>f.mask),[undefined,4,0]);
  left.ack();right.ack();
  assert.equal(right.socket.closed,undefined);
});

test("an unsent Air Stick pulse expires behind a late heartbeat and is never replayed",async()=>{
  const a=pairedKit(new Map(),255);
  await a.elements.airStickStart.emit("click");
  const motion=x=>a.window.emit("devicemotion",{acceleration:{x,y:0,z:0}});
  for(let i=0;i<6;i++){motion(0);a.step(85);}
  motion(10);a.ack(85);
  assert.match(a.elements.airStickStatus.textContent,/expired/i);
  assert.deepEqual(a.socket.frames.map(f=>f.kind),["heartbeat"]);
  a.step(90);motion(0);motion(10);
  assert.deepEqual(a.socket.frames.map(f=>f.mask),[undefined,1]);
  a.ack();a.step(80);
  assert.equal(a.socket.frames.at(-1).mask,0);
});

test("air stick permission denial does not send attacks",async()=>{
  const a=setup("denied",{...touchOnly,touch:false,drums:1},false);
  a.elements.playMode.value="stick";a.elements.playMode.emit("change");await a.elements.airStickStart.emit("click");
  assert.match(a.elements.airStickStatus.textContent,/denied/);assert.equal(a.window.events.has("devicemotion"),false);
  assert.equal(a.socket.frames.length,0);
});


for(const entry of ["mode picker","piano shortcut"])test("incomplete chords preserve a held piano note through the "+entry,()=>{
  const a=setup("granted",{...touchOnly,touch:false,piano:17},false),e=a.elements;
  e.playMode.value="piano";e.playMode.emit("change");e.pianoEnable.emit("click");
  const finger=drumEvent(1);
  e.piano0.emit("pointerdown",finger);a.step(25);a.ack();
  if(entry==="mode picker"){e.playMode.value="chord";e.playMode.emit("change");}
  else e.pianoChord.emit("click");
  assert.equal(e.playMode.value,"piano");
  assert.equal(e.pianoChord.disabled,true);
  const option=id=>e.playMode.children.find(o=>o.value===id);
  assert.equal(option("chord").disabled,true);
  assert.match(option("chord").textContent,/complete chord/i);
  assert.equal(option("arp").disabled,false);assert.equal(option("seq").disabled,false);
  e.piano0.emit("pointerup",finger);a.step(25);a.ack();
  assert.deepEqual(a.socket.frames.map(f=>[f.kind,f.mask]),[["pianoKeys",1],["pianoKeys",0]]);
});
test("each complete chord admits its own pad and sounds only after explicit play",()=>{
  for(const [index,keys] of [[0,4,7],[2,5,9],[5,9,12],[7,11,14]].entries()){
    const mask=keys.reduce((bits,key)=>bits|(1<<key),0);
    const a=setup("granted",{...touchOnly,touch:false,piano:mask},false),e=a.elements;
    assert.equal(e.pianoChord.disabled,false);
    e.pianoChord.emit("click");assert.equal(e.playMode.value,"chord");
    e.pianoEnable.emit("click");assert.equal(a.socket.frames.length,0);
    const pad=e["chord"+index],finger=drumEvent(1);
    pad.emit("pointerdown",finger);a.step(25);a.ack();
    pad.emit("pointerup",finger);a.step(25);a.ack();
    assert.deepEqual(a.socket.frames.map(f=>f.mask),[mask,0]);
  }
});
test("chord mode uses only authorized complete logical chord and releases it",()=>{
  const a=setup("granted",{...touchOnly,touch:false,piano:145},false);
  a.elements.playMode.value="chord";a.elements.playMode.emit("change");a.elements.pianoEnable.emit("click");
  assert.equal(a.elements.chord0.disabled,false);assert.equal(a.elements.chord1.disabled,true);
  const e={button:0,pointerId:1,preventDefault(){}};
  a.elements.chord0.emit("pointerdown",e);a.step(25);
  assert.equal(a.socket.frames.at(-1).kind,"pianoKeys");assert.equal(a.socket.frames.at(-1).mask,145);a.ack();
  a.elements.chord0.emit("pointerup",e);a.step(25);assert.equal(a.socket.frames.at(-1).mask,0);a.ack();
});
test("step sequencer uses mapped keys, explicit start and stop",()=>{
  const a=setup("granted",{...touchOnly,touch:false,piano:1},false);
  a.elements.playMode.value="seq";a.elements.playMode.emit("change");a.elements.pianoEnable.emit("click");
  a.elements.phraseTempo.value="120";a.elements.phraseStep0.value="0";
  a.elements.phraseStart.emit("click");a.step(25);
  assert.equal(a.socket.frames.at(-1).kind,"pianoKeys");assert.equal(a.socket.frames.at(-1).mask,1);a.ack();
  a.elements.phraseStop.emit("click");a.step(25);assert.equal(a.socket.frames.at(-1).mask,0);a.ack();
  const count=a.socket.frames.length;a.step(100);assert.equal(a.socket.frames.length,count);
});
test("arp selection cannot start with an unmapped chord",()=>{
  const a=setup("granted",{...touchOnly,touch:false,piano:1},false);
  a.elements.playMode.value="arp";a.elements.playMode.emit("change");a.elements.pianoEnable.emit("click");
  a.elements.phraseTempo.value="120";a.elements.arpChoice.value="0";a.elements.phraseStart.emit("click");
  assert.equal(a.socket.frames.length,0);
});


test("active sequencer mode switch cancels loop and waits for release ACK",()=>{
  const a=setup("granted",{...touchOnly,touch:true,piano:1},false);
  a.elements.playMode.value="seq";a.elements.playMode.emit("change");a.elements.pianoEnable.emit("click");
  a.elements.phraseTempo.value="120";a.elements.phraseStep0.value="0";a.elements.phraseStart.emit("click");a.step(25);
  assert.equal(a.socket.frames.at(-1).mask,1);a.ack();
  a.elements.playMode.value="xy";a.elements.playMode.emit("change");a.step(25);
  assert.equal(a.socket.frames.at(-1).kind,"pianoKeys");assert.equal(a.socket.frames.at(-1).mask,0);
  assert.equal(a.elements.playMode.disabled,true);a.ack();
  assert.equal(a.elements.playMode.value,"xy");assert.equal(a.elements.phraseSection.hidden,true);
  const count=a.socket.frames.length;a.step(100);
  assert.equal(a.socket.frames.length,count);
});
test("sequencer refuses overdue notes instead of catching up",()=>{
  const a=setup("granted",{...touchOnly,touch:false,piano:1},false);
  a.elements.playMode.value="seq";a.elements.playMode.emit("change");a.elements.pianoEnable.emit("click");
  a.elements.phraseTempo.value="120";a.elements.phraseStep0.value="0";a.elements.phraseStart.emit("click");a.step(25);a.ack();
  const count=a.socket.frames.length;a.step(400);
  assert.equal(a.socket.closed,true);assert.equal(a.socket.frames.length,count);
});
test("air stick mode departure during permission request cannot arm stale callback",async()=>{
  const a=setup("granted",{...touchOnly,touch:false,drums:1,piano:1},false);
  let resolve;a.window.DeviceMotionEvent.requestPermission=()=>new Promise(r=>resolve=r);
  a.elements.playMode.value="stick";a.elements.playMode.emit("change");
  const permission=a.elements.airStickStart.emit("click");
  a.elements.playMode.value="piano";a.elements.playMode.emit("change");
  resolve("granted");await permission;
  assert.equal(a.window.events.has("devicemotion"),false);
  assert.equal(a.elements.playMode.value,"piano");assert.equal(a.socket.frames.length,0);
});


test("air stick kit edits only assigned visual elements and never sends notes",()=>{
  const stored=new Map(),a=setup("granted",{...touchOnly,touch:false,drums:130},false,true,false,stored);
  a.elements.playMode.value="stick";a.elements.playMode.emit("change");
  assert.equal(a.elements.kitBoard.children[0].hidden,true);assert.equal(a.elements.kitBoard.children[7].hidden,false);
  a.elements.kitEdit.emit("click");a.elements.kitPart.value="7";a.elements.kitPart.emit("change");
  a.elements.kitX.value="60";a.elements.kitX.emit("input");assert.equal(a.elements.kitBoard.children[7].style.left,"60%");
  a.elements.kitRemove.emit("click");assert.equal(a.elements.kitBoard.children[7].hidden,true);
  a.elements.kitAdd.emit("click");assert.equal(a.elements.kitBoard.children[7].hidden,false);
  a.elements.kitSave.emit("click");assert.equal(JSON.parse(stored.get("tihulu.remote.drum-kit.v1"))[7].x,60);
  a.elements.kitPart.value="0";a.elements.kitPart.emit("change");assert.equal(a.elements.kitPart.value,"7");
  assert.equal(a.socket.frames.length,0);
});
test("kit layout editing disabled while air stick armed",async()=>{
  const a=setup("granted",{...touchOnly,touch:false,drums:2},false);
  a.elements.playMode.value="stick";a.elements.playMode.emit("change");a.elements.kitEdit.emit("click");
  await a.elements.airStickStart.emit("click");
  assert.equal(a.elements.kitEditor.hidden,true);assert.equal(a.elements.kitEdit.disabled,true);
  a.elements.kitRemove.emit("click");assert.equal(a.elements.kitBoard.children[1].hidden,false);
  assert.equal(a.socket.frames.length,0);
});


test("piano toolbar arp keyboard selects logical keys without sounding until start",()=>{
  const a=setup("granted",{...touchOnly,touch:false,piano:145},false);
  a.elements.pianoArp.emit("click");a.elements.pianoEnable.emit("click");
  const e={button:0,pointerId:1,preventDefault(){}};
  a.elements.piano4.emit("pointerdown",e);a.elements.piano4.emit("pointerup",e);
  assert.equal(a.elements.pianoBoard.hidden,false);assert.equal(a.socket.frames.length,0);
  a.elements.phraseTempo.value="120";a.elements.arpDirection.value="up";a.elements.arpRate.value="8";
  a.elements.phraseStart.emit("click");a.step(25);
  assert.equal(a.socket.frames.at(-1).kind,"pianoKeys");assert.equal(a.socket.frames.at(-1).mask,16);a.ack();
});
test("optional synth controls do not automatically enable pedals and hide releases them",()=>{
  const a=setup("granted",{...touchOnly,touch:false,piano:1,pedals:1},false);
  a.elements.playMode.value="piano";a.elements.playMode.emit("change");
  assert.equal(a.elements.pedalSection.hidden,true);
  a.elements.pianoSynth.emit("click");assert.equal(a.elements.pedalSection.hidden,false);
  assert.equal(a.socket.frames.length,0);a.elements.pedalEnable.emit("click");a.elements.pedalToggle0.emit("click");a.step(25);
  assert.equal(a.socket.frames.at(-1).mask,1);a.ack();
  a.elements.pianoSynth.emit("click");a.step(25);assert.equal(a.socket.frames.at(-1).kind,"pedalboard");assert.equal(a.socket.frames.at(-1).mask,0);a.ack();
  assert.equal(a.elements.pedalSection.hidden,true);
});


test("synth hidden controls cannot be activated and compact mode is presentation only",()=>{
  const a=setup("granted",{...touchOnly,touch:false,piano:1,pedals:3},false);
  a.elements.playMode.value="piano";a.elements.playMode.emit("change");a.elements.pianoSynth.emit("click");
  a.elements.synthChoiceGrid.children[1].emit("click");assert.equal(a.elements.pedalCell1.hidden,true);
  a.elements.synthCompact.emit("click");assert.equal(a.elements.pedalSection.attributes["data-compact"],"true");
  a.elements.pedalEnable.emit("click");a.elements.pedalToggle1.emit("click");
  assert.equal(a.socket.frames.length,0);
  a.elements.pedalToggle0.emit("click");a.step(25);assert.equal(a.socket.frames.at(-1).mask,1);a.ack();
});

test("kit size migrates older layouts, survives reload and ignores invalid edits",()=>{
  const key="tihulu.remote.drum-kit.v1";
  const legacy=Array.from({length:8},()=>({x:32,y:49,visible:true}));
  const stored=new Map([[key,JSON.stringify(legacy)]]);
  function open() {
    const a=setup("granted",{...touchOnly,touch:false,drums:130},false,true,false,stored);
    a.elements.playMode.value="stick";a.elements.playMode.emit("change");
    a.elements.kitEdit.emit("click");a.elements.kitPart.value="7";a.elements.kitPart.emit("change");
    return a;
  }
  const a=open(), e=a.elements;
  assert.equal(e.kitSize.value,"18");
  assert.equal(e.kitX.value,"32");
  e.kitSize.value="24";e.kitSize.emit("input");
  assert.match(e.kitBoard.children[7].style.width,/24%/);
  assert.match(e.kitBoard.children[1].style.width,/18%/);
  e.kitSize.value="25";e.kitSize.emit("input");assert.equal(e.kitSize.value,"24");
  e.kitSave.emit("click");
  const b=open();assert.equal(b.elements.kitSize.value,"24");assert.equal(b.elements.kitY.value,"49");
  b.elements.kitReset.emit("click");assert.equal(b.elements.kitSize.value,"18");
  assert.equal(a.socket.frames.length+b.socket.frames.length,0);
  legacy[7].size=null;stored.set(key,JSON.stringify(legacy));
  assert.equal(open().elements.kitX.value,"77");
});

test("strike pad selector updates the board immediately and rejects an unmapped pad",()=>{
  const a=setup("granted",{...touchOnly,touch:false,drums:130},false);
  const e=a.elements;e.playMode.value="stick";e.playMode.emit("change");
  for(const choice of ["7","6"]) {
    e.airStickPad.value=choice;e.airStickPad.emit("change");
    assert.equal(e.airStickPad.value,"7");
    assert.equal(e.kitBoard.children[7].attributes["data-selected"],"true");
    assert.equal(e.kitBoard.children[1].attributes["data-selected"],"false");
  }
  assert.equal(a.socket.frames.length,0);
});

test("rotation cancels pending stick permission and removes an armed stick listener",async()=>{
  for(const pending of [true,false]){
    const a=setup("granted",{...touchOnly,touch:false,drums:2},false);
    a.elements.playMode.value="stick";a.elements.playMode.emit("change");
    let resolve;
    if(pending)a.window.DeviceMotionEvent.requestPermission=()=>new Promise(r=>{resolve=r;});
    const started=a.elements.airStickStart.emit("click");
    if(!pending)await started;
    a.window.screen.orientation.emit("change");
    if(pending)resolve("granted");
    await started;
    assert.equal(a.socket.closed,true);
    assert.equal(a.window.events.has("devicemotion"),false);
    assert.equal(a.socket.frames.length,0);
  }
});

test("sixteenth and triplet arpeggios release each note before the next mapped note",()=>{
  for(const [rate,halfStep] of [["16",50],["12",200/3]]){
    const a=setup("granted",{...touchOnly,touch:false,piano:17},false), e=a.elements;
    e.pianoArp.emit("click");e.pianoEnable.emit("click");
    for(const i of [0,4]){
      const event={button:0,pointerId:i+1,preventDefault(){}};
      e["piano"+i].emit("pointerdown",event);e["piano"+i].emit("pointerup",event);
    }
    e.phraseTempo.value="150";e.arpDirection.value="down";e.arpRate.value=rate;
    e.phraseStart.emit("click");
    assert.equal(a.socket.frames.at(-1).mask,16);a.ack(13);
    a.step(36);assert.equal(a.socket.frames.at(-1).mask,16);
    a.step(Math.ceil(halfStep)-49);assert.equal(a.socket.frames.at(-1).mask,0);a.ack(13);
    a.step(Math.ceil(halfStep)-13);assert.equal(a.socket.frames.at(-1).mask,1);a.ack(13);
    e.phraseStop.emit("click");a.step(25);assert.equal(a.socket.frames.at(-1).mask,0);
    assert.equal(a.socket.closed,undefined);
  }
});

test("kit editor rejects pad numbers that wrap a JavaScript bit mask",()=>{
  const a=setup("granted",{...touchOnly,touch:false,drums:3},false),e=a.elements;
  e.playMode.value="stick";e.playMode.emit("change");e.kitEdit.emit("click");
  e.kitPart.value="1";e.kitPart.emit("change");
  for(const invalid of ["33","-31","","1.5"]){
    e.kitPart.value=invalid;e.kitPart.emit("change");assert.equal(e.kitPart.value,"1");
  }
  assert.equal(a.socket.frames.length,0);
});

test("synth dial keeps its first contact and discards it when that control is released",()=>{
  const a=setup("granted",{...touchOnly,touch:false,piano:1,pedals:1},false),e=a.elements;
  e.playMode.value="piano";e.playMode.emit("change");e.pianoSynth.emit("click");e.pedalEnable.emit("click");
  const toggle=()=>{e.pedalToggle0.emit("click");a.step(25);a.ack();};
  const finger=(id,y)=>({pointerId:id,clientY:y,button:0,preventDefault(){}});
  toggle();
  const dial=e.pedalValue0, initial=Number(e.pedalLevel0.value);
  const delta=initial<=80?10:-10;
  dial.emit("pointerdown",finger(1,50));dial.emit("pointerdown",finger(2,50));
  dial.emit("pointermove",finger(2,50-delta));assert.equal(Number(e.pedalLevel0.value),initial);
  dial.emit("pointermove",finger(1,50-delta));assert.equal(Number(e.pedalLevel0.value),initial+delta);
  toggle();toggle();
  dial.emit("pointermove",finger(1,50-2*delta));assert.equal(Number(e.pedalLevel0.value),initial+delta);
  dial.emit("pointerdown",finger(3,50));dial.emit("pointermove",finger(3,50-delta));
  assert.equal(Number(e.pedalLevel0.value),initial+2*delta);
});

test("swing alternates across a one-note arp and absorbs ordinary timer jitter",()=>{
  const a=setup("granted",{...touchOnly,touch:false,piano:1},false), e=a.elements;
  e.pianoArp.emit("click");e.pianoEnable.emit("click");
  e.piano0.emit("keydown",{key:"Enter",preventDefault(){}});e.piano0.emit("keyup",{key:"Enter",preventDefault(){}});
  e.phraseTempo.value="150";e.arpRate.value="16";e.arpSwing.value="99";
  e.phraseStart.emit("click");assert.equal(a.socket.frames.length,0);
  e.arpSwing.value="60";e.phraseStart.emit("click");assert.equal(a.socket.frames.at(-1).mask,1);
  assert.equal(e.arpSwing.disabled,true);
  for(const [elapsed,mask] of [[65,0],[55,1],[40,0],[40,1]]){
    a.ack(13);a.step(elapsed-13);assert.equal(a.socket.frames.at(-1).mask,mask);
  }
  assert.deepEqual(a.socket.sendTimes.slice(-5).map((time,i,times)=>time-times[0]),[0,65,120,160,200]);
  a.ack(13);e.phraseStop.emit("click");a.step(25);assert.equal(a.socket.frames.at(-1).mask,0);
});

test("armed stick retargets between acknowledged strikes and requires fresh neutral motion",async()=>{
  const a=setup("granted",{...touchOnly,touch:false,drums:130},false),e=a.elements;
  e.playMode.value="stick";e.playMode.emit("change");await e.airStickStart.emit("click");
  const motion=x=>a.window.emit("devicemotion",{acceleration:{x,y:0,z:0}});
  motion(0);e.kitBoard.children[7].emit("click");
  motion(10);assert.equal(a.socket.frames.length,0);assert.equal(e.airStickPad.value,"7");
  motion(0);motion(10);a.step(25);assert.equal(a.socket.frames.at(-1).mask,128);
  const attempt=()=>{e.airStickPad.value="1";e.airStickPad.emit("change");};
  attempt();assert.equal(e.airStickPad.value,"7");
  a.ack();a.step(80);assert.equal(a.socket.frames.at(-1).mask,0);
  attempt();assert.equal(e.airStickPad.value,"7");
  a.ack();assert.equal(e.airStickPad.disabled,false);assert.equal(e.kitBoard.children[1].disabled,false);
  attempt();assert.equal(e.airStickPad.value,"1");
  a.step(40);motion(10);assert.equal(a.socket.frames.at(-1).mask,0);
  motion(0);motion(10);a.step(25);assert.equal(a.socket.frames.at(-1).mask,2);
  assert.equal(e.kitEdit.disabled,true);assert.equal(a.socket.closed,undefined);
});

function mockCamera(){
  const events=new Map();let zoom=1;
  const track={readyState:"live",stops:0,stop(){this.stops++;this.readyState="ended";},addEventListener(n,cb){events.set(n,cb);},getCapabilities(){return {zoom:{min:1,max:4,step:.1}}},getSettings(){return {zoom}},async applyConstraints(c){zoom=c.advanced[0].zoom;},events};
  return {track,stream:{getTracks:()=>[track],getVideoTracks:()=>[track]}};
}
test("unpaired browser local camera uses no microphone and hardware zoom",async()=>{
  const c=mockCamera();let requested;
  const a=setup("granted",fullManifest,true,true,false,new Map(),true,{async getUserMedia(options){requested=options;return c.stream},async enumerateDevices(){return [{kind:"videoinput",deviceId:"back",label:"Rear lens"},{kind:"audioinput",deviceId:"mic",label:"Microphone"}]}});
  a.elements.webCameraFacing.value="environment";
  await a.elements.webCameraStart.emit("click");
  assert.equal(requested.audio,false);assert.equal(requested.video.facingMode.exact,"environment");
  assert.equal(a.elements.webCameraVideo.srcObject,c.stream);assert.equal(a.elements.webCameraZoom.disabled,false);assert.equal(a.elements.webCameraZoom.hidden,false);
  await Promise.resolve();await Promise.resolve();
  assert.equal(a.elements.webCameraDevice.children.length,2);
  a.elements.webCameraZoom.value="2.5";await a.elements.webCameraZoom.emit("change");
  assert.equal(c.track.getSettings().zoom,2.5);assert.equal(a.getSocket(),undefined);
  a.elements.webCameraStop.emit("click");assert.equal(c.track.stops,1);assert.equal(a.elements.webCameraVideo.srcObject,null);
});
test("camera completion after pairing is discarded and cannot send sensor data",async()=>{
  const c=mockCamera();let resolve;
  const a=setup("granted",fullManifest,true,true,false,new Map(),true,{getUserMedia:()=>new Promise(r=>resolve=r)});
  const pending=a.elements.webCameraStart.emit("click");
  a.elements.secret.value="aa".repeat(32);a.elements.connect.emit("click");
  resolve(c.stream);await pending;
  assert.equal(c.track.stops,1);assert.equal(a.elements.webCameraVideo.srcObject,null);
  assert.equal(a.getSocket().frames.length,0);assert.equal(a.elements.webCameraStart.disabled,true);
});
test("camera visibility loss stops active stream and permission denial stays neutral",async()=>{
  const c=mockCamera();
  const a=setup("granted",fullManifest,true,true,false,new Map(),true,{getUserMedia:async()=>c.stream});
  await a.elements.webCameraStart.emit("click");a.document.hidden=true;a.document.emit("visibilitychange");
  assert.equal(c.track.stops,1);assert.equal(a.elements.webCameraStart.disabled,true);
  const b=setup("granted",fullManifest,true,true,false,new Map(),true,{getUserMedia:async()=>{throw Error("denied")}});
  await b.elements.webCameraStart.emit("click");assert.match(b.elements.webCameraStatus.textContent,/denied/);assert.equal(b.getSocket(),undefined);
});

test("cancelled camera request cannot overlap a second permission request",async()=>{
  const c=mockCamera();let resolve,count=0;
  const a=setup("granted",fullManifest,true,true,false,new Map(),true,{getUserMedia:()=>{count++;return new Promise(r=>resolve=r)}});
  const pending=a.elements.webCameraStart.emit("click");
  a.elements.webCameraStop.emit("click");await a.elements.webCameraStart.emit("click");
  assert.equal(count,1);assert.equal(a.elements.webCameraStart.disabled,true);
  resolve(c.stream);await pending;
  assert.equal(c.track.stops,1);assert.equal(a.elements.webCameraStart.disabled,false);
});
test("unsupported zoom and invalid selected camera never create bogus controls",async()=>{
  const c=mockCamera();c.track.getCapabilities=()=>({zoom:{min:4,max:1}});
  let count=0;
  const a=setup("granted",fullManifest,true,true,false,new Map(),true,{getUserMedia:async()=>{count++;return c.stream}});
  a.elements.webCameraDevice.value="unlisted";await a.elements.webCameraStart.emit("click");assert.equal(count,0);
  a.elements.webCameraDevice.value="";await a.elements.webCameraStart.emit("click");
  assert.equal(a.elements.webCameraZoom.disabled,true);assert.equal(count,1);
  a.window.emit("pagehide");assert.equal(c.track.stops,1);
});

test("unresolved camera enumeration does not block explicit restart",async()=>{
  const first=mockCamera(),second=mockCamera();let count=0,finishInventory;
  const a=setup("granted",fullManifest,true,true,false,new Map(),true,{getUserMedia:async()=>++count===1?first.stream:second.stream,enumerateDevices:()=>new Promise(r=>finishInventory=r)});
  await a.elements.webCameraStart.emit("click");
  a.elements.webCameraStop.emit("click");
  assert.equal(a.elements.webCameraStart.disabled,false);
  await a.elements.webCameraStart.emit("click");assert.equal(count,2);
  a.elements.webCameraPanel.open=false;a.elements.webCameraPanel.emit("toggle");
  assert.equal(first.track.stops,1);assert.equal(second.track.stops,1);
  finishInventory([]);await Promise.resolve();
  assert.equal(a.elements.webCameraVideo.srcObject,null);
});
test("browser without camera API keeps pairing path usable",()=>{
  const a=setup("granted",fullManifest,true,true,false,new Map(),true,null);
  assert.equal(a.elements.webCameraStart.disabled,true);
  assert.match(a.elements.webCameraStatus.textContent,/unavailable/);
  a.elements.secret.value="aa".repeat(32);a.elements.connect.emit("click");
  assert.ok(a.getSocket());
});

test("paired camera motion helper uses only mapped pedal lane and releases on stop",async()=>{
  const c=mockCamera();
  const a=setup("granted",fullManifest,true,true,false,new Map(),false,{getUserMedia:async()=>c.stream});
  a.elements.playMode.value="camera";a.elements.playMode.emit("change");
  a.elements.webCameraTarget.value="2";await a.elements.webCameraStart.emit("click");
  a.video(0,1);a.step(25);a.video(100,2);
  assert.equal(a.socket.frames.at(-1).kind,"pedalboard");assert.equal(a.socket.frames.at(-1).mask,4);
  a.ack();a.step(25);
  a.elements.webCameraStop.emit("click");
  assert.equal(c.track.stops,1);assert.equal(a.socket.frames.at(-1).mask,0);a.ack();
});
test("stationary camera frames update the player label once and still expose attack and release",async()=>{
  const c=mockCamera();
  const a=setup("granted",fullManifest,true,true,false,new Map(),false,{getUserMedia:async()=>c.stream});
  const e=a.elements;
  e.playMode.value="camera";e.playMode.emit("change");
  await e.webCameraStart.emit("click");
  const writes=[];
  let label=e.webCameraMotionStatus.textContent;
  Object.defineProperty(e.webCameraMotionStatus,"textContent",{
    get(){return label;},
    set(value){writes.push(value);label=value;}
  });
  function frame(pixel,time){
    const sent=a.socket.frames.length;
    a.step(20);a.video(pixel,time);
    if(a.socket.frames.length>sent)a.ack(4);
  }
  for(let i=1;i<=64;i++)frame(40,i);
  assert.deepEqual(writes,["Expression: 0% · neutral"]);
  frame(200,65);
  assert.equal(label,"Expression: 100% · helper active");
  frame(200,66);frame(200,67);
  assert.equal(label,"Expression: 0% · neutral");
  assert.deepEqual(a.socket.frames.filter(f=>f.kind==="pedalboard").map(f=>f.mask),[1,0]);
  assert.equal(a.socket.closed,undefined);
});
test("stale camera frames fail closed without refreshing active helper",async()=>{
  const c=mockCamera();
  const a=setup("granted",fullManifest,true,true,false,new Map(),false,{getUserMedia:async()=>c.stream});
  a.elements.playMode.value="camera";a.elements.playMode.emit("change");
  await a.elements.webCameraStart.emit("click");a.video(0,1);a.step(25);a.video(100,2);a.ack();
  a.step(151);assert.equal(a.socket.closed,true);assert.equal(c.track.stops,1);
});
test("camera mode requires a mapped continuous pedal",()=>{
  const a=setup("granted",{...fullManifest,pedals:56});
  const choice=a.elements.playMode.children.find(x=>x.value==="camera");
  assert.equal(choice.disabled,true);
});

test("camera quiet release clears unsent edges and cannot be deferred by new motion",async()=>{
  const c=mockCamera();
  const a=setup("granted",fullManifest,true,true,false,new Map(),false,{getUserMedia:async()=>c.stream});
  a.elements.playMode.value="camera";a.elements.playMode.emit("change");
  await a.elements.webCameraStart.emit("click");a.video(0,1);a.step(25);a.video(100,2);
  const sent=a.socket.frames.length;
  a.step(25);a.video(100,3);a.step(25);a.video(100,4);
  a.step(50);a.video(0,5);a.step(50);a.video(100,6);
  assert.equal(a.socket.frames.length,sent);
  a.step(51);assert.equal(a.socket.closed,true);assert.equal(c.track.stops,1);
});
test("camera mode excludes manual pedal activation and repeated video frames",async()=>{
  const c=mockCamera();
  const a=setup("granted",fullManifest,true,true,false,new Map(),false,{getUserMedia:async()=>c.stream});
  a.elements.playMode.value="camera";a.elements.playMode.emit("change");
  await a.elements.webCameraStart.emit("click");
  a.elements.pedalEnable.emit("click");a.elements.pedalToggle0.emit("click");
  a.video(0,1);a.step(25);a.video(100,1);
  assert.equal(a.socket.frames.filter(x=>x.kind==="pedalboard"&&x.mask!==0).length,0);
  a.step(126);assert.equal(a.socket.closed,true);
});

test("late release ACK without an intervening tick cannot revive camera helper",async()=>{
  const c=mockCamera();
  const a=setup("granted",fullManifest,true,true,false,new Map(),false,{getUserMedia:async()=>c.stream});
  a.elements.playMode.value="camera";a.elements.playMode.emit("change");
  await a.elements.webCameraStart.emit("click");a.video(0,1);a.step(25);a.video(100,2);a.ack();a.step(25);
  a.elements.webCameraStop.emit("click");
  assert.equal(a.socket.frames.at(-1).mask,0);
  a.ack(150);
  assert.equal(a.socket.closed,true);assert.equal(c.track.stops,1);
});
test("camera mode switch waits for release ACK and stops video",async()=>{
  const c=mockCamera();
  const a=setup("granted",fullManifest,true,true,false,new Map(),false,{getUserMedia:async()=>c.stream});
  a.elements.playMode.value="camera";a.elements.playMode.emit("change");
  await a.elements.webCameraStart.emit("click");a.video(0,1);a.step(25);a.video(100,2);a.ack();a.step(25);
  a.elements.playMode.value="piano";a.elements.playMode.emit("change");
  assert.equal(c.track.stops,1);assert.equal(a.socket.frames.at(-1).mask,0);
  assert.equal(a.elements.playMode.disabled,true);a.ack();
  assert.equal(a.elements.playMode.value,"piano");assert.equal(a.elements.pianoSection.hidden,false);
});

test("camera motion position X is region restricted and settings freeze during capture",async()=>{
  const c=mockCamera(),a=setup("granted",fullManifest,true,true,false,new Map(),false,{getUserMedia:async()=>c.stream});
  a.elements.playMode.value="camera";a.elements.playMode.emit("change");
  a.elements.webCameraMetric.value="x";a.elements.webCameraRegion.value="right";
  await a.elements.webCameraStart.emit("click");
  assert.equal(a.elements.webCameraMetric.disabled,true);
  a.video(0,1);a.step(25);
  const left=new Uint8Array(768);for(let i=0;i<192;i++)if(i%16<8)left.fill(255,i*4,i*4+3);
  a.video(left,2);assert.equal(a.socket.frames.filter(f=>f.kind==="pedalboard"&&f.mask).length,0);
  a.elements.webCameraRegion.value="left"; // scripted mutation must not affect frozen config
  const right=left.slice();for(let i=0;i<192;i++)if(i%16>=12)right.fill(255,i*4,i*4+3);
  a.step(25);a.video(right,3);
  assert.equal(a.socket.frames.at(-1).kind,"pedalboard");
  assert.equal(a.socket.frames.at(-1).levels[0],.88);
});
test("uniform brightness compensation suppresses whole-frame light changes",async()=>{
  const c=mockCamera(),a=setup("granted",fullManifest,true,true,false,new Map(),false,{getUserMedia:async()=>c.stream});
  a.elements.playMode.value="camera";a.elements.playMode.emit("change");
  a.elements.webCameraLight.checked=true;
  await a.elements.webCameraStart.emit("click");
  a.video(0,1);a.step(25);a.video(180,2);
  assert.equal(a.socket.frames.filter(f=>f.kind==="pedalboard"&&f.mask).length,0);
  const patch=new Uint8Array(768).fill(180);for(let i=0;i<48;i++)patch.fill(0,i*4,i*4+3);
  a.step(25);a.video(patch,3);
  assert.equal(a.socket.frames.at(-1).mask,1);
});
test("inverted active zero remains distinct from neutral",async()=>{
  const c=mockCamera(),a=setup("granted",fullManifest,true,true,false,new Map(),false,{getUserMedia:async()=>c.stream});
  a.elements.playMode.value="camera";a.elements.playMode.emit("change");a.elements.webCameraInvert.checked=true;
  await a.elements.webCameraStart.emit("click");a.video(0,1);a.step(25);a.video(255,2);
  assert.equal(a.socket.frames.at(-1).mask,1);assert.equal(a.socket.frames.at(-1).levels[0],0);
  a.ack();a.step(25);a.video(255,3);a.step(25);a.video(255,4);assert.equal(a.socket.frames.at(-1).mask,0);
});

test("quiet startup baseline prevents motion activation until three quiet comparisons",async()=>{
  const c=mockCamera(),a=setup("granted",fullManifest,true,true,false,new Map(),false,{getUserMedia:async()=>c.stream});
  a.elements.playMode.value="camera";a.elements.playMode.emit("change");
  a.elements.webCameraCalibration.value="quiet";
  await a.elements.webCameraStart.emit("click");
  a.video(0,1);a.step(25);a.video(100,2);a.step(25);a.video(0,3);
  assert.equal(a.socket.frames.filter(f=>f.kind==="pedalboard"&&f.mask).length,0);
  for(let i=4;i<=6;i++){a.step(25);a.video(0,i);}
  assert.match(a.elements.webCameraMotionStatus.textContent,/Calibrated/);
  a.step(25);a.video(100,7);
  assert.equal(a.socket.frames.at(-1).kind,"pedalboard");
  assert.equal(a.socket.frames.at(-1).mask,1);
});
test("invalid camera calibration configuration does not request camera",async()=>{
  let requests=0;
  const a=setup("granted",fullManifest,true,true,false,new Map(),false,{getUserMedia:async()=>{requests++;return mockCamera().stream}});
  a.elements.playMode.value="camera";a.elements.playMode.emit("change");a.elements.webCameraCalibration.value="unknown";
  await a.elements.webCameraStart.emit("click");assert.equal(requests,0);
});

test("first quiet camera comparison suppresses active refresh while release is being confirmed",async()=>{
  const c=mockCamera(),a=setup("granted",fullManifest,true,true,false,new Map(),false,{getUserMedia:async()=>c.stream});
  a.elements.playMode.value="camera";a.elements.playMode.emit("change");
  await a.elements.webCameraStart.emit("click");a.video(0,1);a.step(25);a.video(100,2);a.ack();
  const count=a.socket.frames.length;
  a.step(25);a.video(100,3);a.step(25);
  assert.equal(a.socket.frames.length,count);
  a.video(100,4);assert.equal(a.socket.frames.at(-1).mask,0);
});

test("performance zoom is applied and confirmed before the first camera callback",async()=>{
  const c=mockCamera(),a=setup("granted",fullManifest,true,true,false,new Map(),false,{getUserMedia:async()=>c.stream});
  a.elements.playMode.value="camera";a.elements.playMode.emit("change");
  a.elements.webCameraDesiredZoom.value="2.5";
  await a.elements.webCameraStart.emit("click");
  assert.equal(c.track.getSettings().zoom,2.5);
  assert.equal(a.elements.webCameraDesiredZoom.disabled,true);
  a.video(0,1);a.step(25);a.video(100,2);assert.equal(a.socket.frames.at(-1).mask,1);
});
test("out of range or unconfirmed performance zoom stops without sending notes",async()=>{
  for(const value of ["10","2.5"]){
    const c=mockCamera();c.track.applyConstraints=async()=>{};
    const a=setup("granted",fullManifest,true,true,false,new Map(),false,{getUserMedia:async()=>c.stream});
    a.elements.playMode.value="camera";a.elements.playMode.emit("change");
    a.elements.webCameraDesiredZoom.value=value;
    await a.elements.webCameraStart.emit("click");
    assert.equal(c.track.stops,1);assert.equal(a.elements.webCameraVideo.srcObject,null);
    assert.equal(a.socket.frames.filter(f=>f.kind==="pedalboard"&&f.mask).length,0);
  }
});
test("late zoom completion after explicit stop cannot start capture",async()=>{
  const c=mockCamera();let resolve,signal;const entered=new Promise(r=>signal=r);c.track.applyConstraints=()=>new Promise(r=>{resolve=r;signal();});
  const a=setup("granted",fullManifest,true,true,false,new Map(),false,{getUserMedia:async()=>c.stream});
  a.elements.playMode.value="camera";a.elements.playMode.emit("change");a.elements.webCameraDesiredZoom.value="2";
  const start=a.elements.webCameraStart.emit("click");await entered;
  a.elements.webCameraStop.emit("click");resolve();await start;
  a.video(0,1);a.step(25);a.video(100,2);
  assert.equal(c.track.stops,1);assert.equal(a.socket.frames.filter(f=>f.kind==="pedalboard"&&f.mask).length,0);
});

test("hung pre-arm zoom stops camera and never arms when the promise settles",async()=>{
  const c=mockCamera();let resolve,signal;const entered=new Promise(r=>signal=r);c.track.applyConstraints=()=>new Promise(r=>{resolve=r;signal();});
  const a=setup("granted",fullManifest,true,true,false,new Map(),false,{getUserMedia:async()=>c.stream});
  a.elements.playMode.value="camera";a.elements.playMode.emit("change");a.elements.webCameraDesiredZoom.value="2";
  const start=a.elements.webCameraStart.emit("click");await entered;
  a.step(3000);assert.equal(c.track.stops,1);assert.equal(a.elements.webCameraVideo.srcObject,null);
  resolve();await start;
  a.video(0,1);a.step(25);a.video(100,2);
  assert.equal(a.socket.frames.filter(f=>f.kind==="pedalboard"&&f.mask).length,0);
});
test("muted camera track closes the paired helper even before another frame",async()=>{
  const c=mockCamera(),a=setup("granted",fullManifest,true,true,false,new Map(),false,{getUserMedia:async()=>c.stream});
  a.elements.playMode.value="camera";a.elements.playMode.emit("change");
  await a.elements.webCameraStart.emit("click");a.video(0,1);a.step(25);a.video(100,2);
  c.track.events.get("mute")();
  assert.equal(a.socket.closed,true);assert.equal(c.track.stops,1);
});

test("three mapped camera metrics use one atomic pedal snapshot and one release",async()=>{
  const c=mockCamera(),a=setup("granted",fullManifest,true,true,false,new Map(),false,{getUserMedia:async()=>c.stream});
  a.elements.playMode.value="camera";a.elements.playMode.emit("change");
  a.elements.webCameraTarget.value="0";a.elements.webCameraMetric.value="amount";
  a.elements.webCameraExtra1.value="1";a.elements.webCameraExtraMetric1.value="x";
  a.elements.webCameraExtra2.value="2";a.elements.webCameraExtraMetric2.value="y";
  await a.elements.webCameraStart.emit("click");a.video(0,1);a.step(25);a.video(255,2);
  const attack=a.socket.frames.at(-1);assert.equal(attack.kind,"pedalboard");assert.equal(attack.mask,7);
  assert.deepEqual(attack.levels,[1,.5,.5,0,0,0]);
  a.ack();a.step(25);a.video(255,3);a.step(25);a.video(255,4);
  assert.equal(a.socket.frames.at(-1).mask,0);
});
test("camera extra helpers reject duplicate and unassigned lanes before permission",async()=>{
  for(const extra of ["0","2"]){
    let requests=0;const a=setup("granted",{...fullManifest,pedals:3},true,true,false,new Map(),false,{getUserMedia:async()=>{requests++;return mockCamera().stream}});
    a.elements.playMode.value="camera";a.elements.playMode.emit("change");a.elements.webCameraExtra1.value=extra;
    await a.elements.webCameraStart.emit("click");assert.equal(requests,0);
  }
});

test("sensor settings are saved locally without assignment or camera identity and load never starts capture",async()=>{
  const stored=new Map();let requests=0;
  const a=setup("granted",fullManifest,true,true,false,stored,false,{getUserMedia:async()=>{requests++;return mockCamera().stream}});
  a.elements.playMode.value="camera";a.elements.playMode.emit("change");
  a.elements.webCameraMetric.value="y";a.elements.webCameraRegion.value="center";a.elements.webCameraDesiredZoom.value="2";a.elements.webCameraTarget.value="2";
  a.elements.webCameraSave.emit("click");
  const saved=JSON.parse(stored.get("tihulu.remote.camera-settings.v1"));assert.equal(saved.metric,"y");assert.equal(saved.zoom,2);assert.equal("target" in saved,false);assert.equal("deviceId" in saved,false);
  a.elements.webCameraMetric.value="x";a.elements.webCameraTarget.value="1";a.elements.webCameraLoad.emit("click");
  assert.equal(a.elements.webCameraMetric.value,"y");assert.equal(a.elements.webCameraTarget.value,"1");assert.equal(requests,0);
  a.elements.webCameraReset.emit("click");assert.equal(a.elements.webCameraCalibration.value,"quiet");assert.equal(stored.has("tihulu.remote.camera-settings.v1"),false);
});
test("invalid camera profile cannot change settings and cannot be loaded during capture",async()=>{
  const stored=new Map([["tihulu.remote.camera-settings.v1",JSON.stringify({version:1,metric:"x",target:2})]]);
  const c=mockCamera(),a=setup("granted",fullManifest,true,true,false,stored,false,{getUserMedia:async()=>c.stream});
  a.elements.playMode.value="camera";a.elements.playMode.emit("change");a.elements.webCameraMetric.value="amount";
  a.elements.webCameraLoad.emit("click");assert.equal(a.elements.webCameraMetric.value,"amount");assert.match(a.elements.webCameraProfileStatus.textContent,/No valid/);
  await a.elements.webCameraStart.emit("click");
  assert.equal(a.elements.webCameraSave.disabled,true);a.elements.webCameraSave.emit("click");
  assert.equal(JSON.parse(stored.get("tihulu.remote.camera-settings.v1")).target,2);
});

test("first quiet frame cancels camera onset queued behind heartbeat ACK",async()=>{
  const c=mockCamera(),a=setup("granted",fullManifest,true,true,false,new Map(),false,{getUserMedia:async()=>c.stream});
  a.elements.playMode.value="camera";a.elements.playMode.emit("change");
  await a.elements.webCameraStart.emit("click");
  a.step(500);assert.equal(a.socket.frames.at(-1).kind,"heartbeat");
  a.video(0,1);a.step(25);a.video(100,2);a.step(25);a.video(100,3);
  a.ack();a.step(25);
  assert.equal(a.socket.frames.filter(f=>f.kind==="pedalboard"&&f.mask).length,0);
});
test("queued continuous camera attack coalesces latest value without new sequence",async()=>{
  const c=mockCamera(),a=setup("granted",fullManifest,true,true,false,new Map(),false,{getUserMedia:async()=>c.stream});
  a.elements.playMode.value="camera";a.elements.playMode.emit("change");
  await a.elements.webCameraStart.emit("click");
  a.step(500);assert.equal(a.socket.frames.at(-1).kind,"heartbeat");
  a.video(0,1);a.step(25);a.video(100,2);a.step(25);a.video(120,3);
  a.ack();a.step(25);
  const attacks=a.socket.frames.filter(f=>f.kind==="pedalboard"&&f.mask);
  assert.equal(attacks.length,1);assert.equal(attacks[0].levels[0],.27);
});

test("camera helpers independently apply gain and inversion with one atomic snapshot",async()=>{
  const c=mockCamera(),a=setup("granted",fullManifest,true,true,false,new Map(),false,{getUserMedia:async()=>c.stream});
  a.elements.playMode.value="camera";a.elements.playMode.emit("change");
  a.elements.webCameraGain.value="0.5";a.elements.webCameraInvert.checked=true;
  a.elements.webCameraExtra1.value="1";a.elements.webCameraExtraMetric1.value="x";a.elements.webCameraExtraGain1.value="1.5";
  a.elements.webCameraExtra2.value="2";a.elements.webCameraExtraMetric2.value="y";a.elements.webCameraExtraInvert2.checked=true;
  await a.elements.webCameraStart.emit("click");
  a.elements.webCameraExtraGain1.value="2";a.elements.webCameraExtraInvert2.checked=false;
  a.video(0,1);a.step(25);a.video(255,2);
  const attack=a.socket.frames.at(-1);assert.equal(attack.mask,7);assert.deepEqual(attack.levels,[.5,.75,.5,0,0,0]);
  a.ack();a.step(25);a.video(255,3);a.step(25);a.video(255,4);assert.equal(a.socket.frames.at(-1).mask,0);
});
test("invalid extra camera gain refuses permission",async()=>{
  let requests=0;const a=setup("granted",fullManifest,true,true,false,new Map(),false,{getUserMedia:async()=>{requests++;return mockCamera().stream}});
  a.elements.playMode.value="camera";a.elements.playMode.emit("change");a.elements.webCameraExtra1.value="1";a.elements.webCameraExtraGain1.value="Infinity";
  await a.elements.webCameraStart.emit("click");assert.equal(requests,0);
});

test("camera profile v2 persists response preferences but never logical lane assignments",async()=>{
  const stored=new Map(),a=setup("granted",fullManifest,true,true,false,stored,false,{getUserMedia:async()=>mockCamera().stream});
  a.elements.playMode.value="camera";a.elements.playMode.emit("change");
  a.elements.webCameraGain.value="0.5";a.elements.webCameraExtraGain1.value="2";a.elements.webCameraExtraInvert1.checked=true;a.elements.webCameraExtraMetric1.value="y";a.elements.webCameraExtra1.value="2";
  a.elements.webCameraSave.emit("click");
  const p=JSON.parse(stored.get("tihulu.remote.camera-settings.v1"));assert.equal(p.version,2);assert.deepEqual(p.gains,[.5,2,1]);assert.deepEqual(p.extraInvert,[true,false]);assert.equal("assignments" in p,false);
  a.elements.webCameraExtra1.value="1";a.elements.webCameraExtraGain1.value="1";a.elements.webCameraLoad.emit("click");
  assert.equal(a.elements.webCameraExtra1.value,"1");assert.equal(a.elements.webCameraExtraGain1.value,"2");assert.equal(a.elements.webCameraExtraMetric1.value,"y");
});
test("v1 camera profile migrates neutral response defaults and rejects corrupt v2",()=>{
  const old={version:1,calibration:"quiet",facing:"environment",invert:false,light:false,metric:"amount",region:"center",sensitivity:"normal",zoom:null};
  const stored=new Map([["tihulu.remote.camera-settings.v1",JSON.stringify(old)]]);
  const a=setup("granted",fullManifest,true,true,false,stored,false,{getUserMedia:async()=>mockCamera().stream});
  a.elements.playMode.value="camera";a.elements.playMode.emit("change");
  a.elements.webCameraGain.value="2";a.elements.webCameraLoad.emit("click");assert.equal(a.elements.webCameraGain.value,"1");assert.equal(a.elements.webCameraRegion.value,"center");
  stored.set("tihulu.remote.camera-settings.v1",JSON.stringify({...old,version:2,gains:[1,99,1],extraInvert:[false,false],extraMetric:["x","y"]}));
  a.elements.webCameraRegion.value="full";a.elements.webCameraLoad.emit("click");assert.equal(a.elements.webCameraRegion.value,"full");
});

test("camera rotation stops even a calibrated but neutral helper",async()=>{
  const c=mockCamera(),a=setup("granted",fullManifest,true,true,false,new Map(),false,{getUserMedia:async()=>c.stream});
  a.elements.playMode.value="camera";a.elements.playMode.emit("change");
  await a.elements.webCameraStart.emit("click");
  a.video(0,1);a.window.emit("orientationchange");
  assert.equal(a.socket.closed,true);assert.equal(c.track.stops,1);
});
test("changed camera geometry or track zoom cannot reuse the prior motion baseline",async()=>{
  for(const drift of ["geometry","zoom"]){
    const c=mockCamera(),a=setup("granted",fullManifest,true,true,false,new Map(),false,{getUserMedia:async()=>c.stream});
    a.elements.playMode.value="camera";a.elements.playMode.emit("change");
    await a.elements.webCameraStart.emit("click");a.video(0,1,{width:640,height:480});a.step(25);
    if(drift==="zoom")await c.track.applyConstraints({advanced:[{zoom:2}]});
    a.video(255,2,drift==="geometry"?{width:480,height:640}:{width:640,height:480});
    assert.equal(a.socket.closed,true);assert.equal(c.track.stops,1);assert.equal(a.socket.frames.filter(f=>f.kind==="pedalboard"&&f.mask).length,0);
  }
});
test("reported stale capture timestamp closes before motion activation",async()=>{
  const c=mockCamera(),a=setup("granted",fullManifest,true,true,false,new Map(),false,{getUserMedia:async()=>c.stream});
  a.elements.playMode.value="camera";a.elements.playMode.emit("change");
  await a.elements.webCameraStart.emit("click");a.step(200);a.video(255,1,{captureTime:0});
  assert.equal(a.socket.closed,true);assert.equal(c.track.stops,1);assert.equal(a.socket.frames.filter(f=>f.kind==="pedalboard"&&f.mask).length,0);
});

test("synth dial sends the owner's final lift position and ignores cancelled lifts",()=>{
  const a=setup("granted",{...touchOnly,touch:false,piano:1,pedals:1},false);
  const e=a.elements, dial=e.pedalValue0;
  e.playMode.value="piano";e.playMode.emit("change");
  e.pianoSynth.emit("click");e.pedalEnable.emit("click");e.pedalToggle0.emit("click");
  a.step(25);a.ack();
  assert.equal(e.pedalLevel0.value,"100");
  dial.emit("pointerdown",xyEvent(1,0,20));
  dial.emit("pointerup",xyEvent(2,0,35));
  assert.equal(e.pedalLevel0.value,"100");
  dial.emit("pointerup",xyEvent(1,0,55));
  assert.equal(e.pedalLevel0.value,"65");
  a.step(50);
  assert.deepEqual(a.socket.frames.at(-1).levels,[.65,0,0,0,0,0]);a.ack();
  for(const end of ["pointercancel","lostpointercapture"]){
    dial.emit("pointerdown",xyEvent(3,0,20));
    dial.emit(end,xyEvent(3,0,40));
    dial.emit("pointerup",xyEvent(3,0,80));
    assert.equal(e.pedalLevel0.value,"65");
  }
});

test("kit drag preserves the grab offset through lift and ignores cancelled contacts",()=>{
  const stored=new Map(),a=setup("granted",{...touchOnly,touch:false,drums:130},false,true,false,stored);
  const e=a.elements, ride=e.kitBoard.children[7];
  e.playMode.value="stick";e.playMode.emit("change");e.kitEdit.emit("click");
  ride.emit("pointerdown",xyEvent(1,70,20));ride.emit("pointerup",xyEvent(1,70,20));
  assert.deepEqual([e.kitX.value,e.kitY.value],["77","15"]);
  ride.emit("pointerdown",xyEvent(1,70,20));ride.emit("pointerup",xyEvent(2,30,70));
  ride.emit("pointerup",xyEvent(1,60,45));
  assert.deepEqual([e.kitX.value,e.kitY.value],["67","40"]);
  ride.emit("pointerdown",xyEvent(4,67,40));ride.emit("pointermove",xyEvent(4,62,50));
  ride.emit("pointercancel",xyEvent(4,10,20));ride.emit("pointerup",xyEvent(4,10,20));
  ride.emit("pointerdown",xyEvent(5,62,50));ride.emit("lostpointercapture",xyEvent(5,85,80));
  ride.emit("pointerup",xyEvent(5,80,80));
  e.kitSave.emit("click");
  const kit=JSON.parse(stored.get("tihulu.remote.drum-kit.v1"));
  assert.deepEqual([kit[7].x,kit[7].y],[62,50]);
  assert.equal(a.socket.frames.length,0);
});

for(const surface of ["piano","drum","chord","sustain"]){
  for(const first of ["Space","Enter","NumpadEnter"]){
    for(const finish of ["keyup","blur"])test(surface+" keeps independent keyboard holds after lifting "+first+" until "+finish,()=>{
      const a=setup("granted",fullManifest,false);
      const e=a.elements;
      if(surface==="sustain")setHoldPedal(a,3);
      else if(surface==="drum")e.drumEnable.emit("click");
      else{
        if(surface==="chord"){e.playMode.value="chord";e.playMode.emit("change");}
        e.pianoEnable.emit("click");
      }
      const button={piano:e.piano0,drum:e.drum0,chord:e.chord0,sustain:e.pedalToggle3}[surface];
      const mask={piano:1,drum:1,chord:145,sustain:8}[surface];
      const codes=["Space","Enter","NumpadEnter"];
      const keyEvent=code=>({code,key:code==="Space"?" ":"Enter",preventDefault(){}});
      for(const code of codes)button.emit("keydown",keyEvent(code));
      a.step(25);assert.equal(a.socket.frames.at(-1).mask,mask);a.ack();
      const beforeLift=a.socket.frames.length;
      button.emit("keyup",keyEvent(first));a.step(25);
      assert.equal(a.socket.frames.at(-1).mask,mask,"first lift cut the remaining holds");
      if(a.socket.frames.length>beforeLift)a.ack();
      if(finish==="blur")button.emit("blur");
      else for(const code of codes.filter(code=>code!==first))button.emit("keyup",keyEvent(code));
      a.step(25);
      assert.equal(a.socket.frames.at(-1).mask,0);a.ack();
      for(const code of codes)button.emit("keyup",keyEvent(code));
      a.step(25);
      const masks=a.socket.frames.map(frame=>frame.mask);
      assert.deepEqual(masks.filter((value,i)=>value!==masks[i-1]),[mask,0]);
    });
  }
}

for(const layout of ["piano","strips"]){
  for(const [oldID,newID,mask] of [["piano0","piano4",16],["pianoSustain","piano4",16],["piano0","pianoSustain",1<<25]]){
    for(const staleEvent of ["pointerup","pointercancel","lostpointercapture"])test(layout+" ignores "+staleEvent+" from "+oldID+" after capture moves to "+newID,()=>{
      const a=setup(),e=a.elements;
      e.pianoEnable.emit("click");if(layout==="strips")e.pianoStrips.emit("click");
      e[oldID].emit("pointerdown",drumEvent(7));a.ack();
      e[oldID].emit("pointerup",drumEvent(7));a.step(25);a.ack();
      e[newID].emit("pointerdown",drumEvent(7));a.step(25);
      assert.equal(a.socket.frames.at(-1).mask,mask);a.ack();
      e[oldID].emit(staleEvent,drumEvent(7));a.step(25);
      assert.notEqual(a.socket.closed,true);
      assert.equal(a.socket.frames.at(-1).mask,mask);
      e[newID].emit("pointerup",drumEvent(7));a.step(25);
      assert.equal(a.socket.frames.at(-1).mask,0);
    });
  }
}
test("a stale move from the previous strip cannot change the new capture's note",()=>{
  const a=setup(),e=a.elements;e.pianoEnable.emit("click");e.pianoStrips.emit("click");
  e.piano0.emit("pointerdown",drumEvent(7));a.ack();e.piano0.emit("pointerup",drumEvent(7));a.step(25);a.ack();
  e.piano4.emit("pointerdown",drumEvent(7));a.step(25);assert.equal(a.socket.frames.at(-1).mask,16);a.ack();
  e.piano0.emit("pointermove",{...drumEvent(7),clientX:99,clientY:50});a.step(25);assert.equal(a.socket.frames.at(-1).mask,16);
  e.piano4.emit("pointerup",drumEvent(7));a.step(25);assert.equal(a.socket.frames.at(-1).mask,0);
});

for(const lane of [0,1,2]){
  for(const start of ["pending","acknowledged"]){
    for(const staleEvent of ["pointermove","pointerup","fresh contact"])test("global release retires synth dial "+lane+" ("+start+", "+staleEvent+")",()=>{
      const a=setup("granted",{...touchOnly,touch:false,piano:1,pedals:7},false),e=a.elements;
      const dial=e["pedalValue"+lane], slider=e["pedalLevel"+lane], toggle=e["pedalToggle"+lane];
      e.playMode.value="piano";e.playMode.emit("change");e.pianoSynth.emit("click");
      e.pedalEnable.emit("click");toggle.emit("click");a.step(25);
      assert.equal(a.socket.frames.at(-1).mask,1<<lane);
      const initial=Number(slider.value),delta=initial<=70?15:-15;
      dial.emit("pointerdown",xyEvent(7,0,50));
      if(start==="acknowledged")a.ack();
      e.releaseAll.emit("click");
      if(start==="pending")a.ack();
      a.step(25);assert.equal(a.socket.frames.at(-1).mask,0);a.ack();
      assert.match(e.status.textContent,/required Mac acknowledgments received/);
      e.pedalEnable.emit("click");toggle.emit("click");a.step(25);
      assert.equal(a.socket.frames.at(-1).mask,1<<lane);a.ack();
      if(staleEvent!=="fresh contact"){
        dial.emit(staleEvent,xyEvent(7,0,50-delta));
        assert.equal(Number(slider.value),initial,"retired gesture changed the new activation");
        a.step(50);
        assert.equal(a.socket.frames.at(-1).levels[lane],initial/100);a.ack();
      }
      dial.emit("pointerdown",xyEvent(8,0,50));
      dial.emit("pointerup",xyEvent(8,0,50-delta));
      assert.equal(Number(slider.value),initial+delta,"new capture must accept a fresh gesture");
      a.step(50);assert.equal(a.socket.frames.at(-1).levels[lane],(initial+delta)/100);a.ack();
      e.releaseAll.emit("click");a.step(25);
      assert.equal(a.socket.frames.at(-1).mask,0);a.ack();
      assert.notEqual(a.socket.closed,true);
    });
  }
}

const macKitFixture=()=>({version:1,parts:[
  [50,79,14,true],[26.5,64,11,true],[13,40,9,true],[80,40,9,false],
  [78,66,12,true],[44,40,10,true],[22,16,10,true],[76,15,12,false]
].map(([x,y,radius,visible],slot)=>({slot,x,y,radius,visible}))});
const macKitStorageKey="tihulu.remote.mac-kit.v1";
function importFixture(stored, value=macKitFixture()){
  const a=setup("granted",fullManifest,false,true,false,stored,true);
  a.elements.kitCode.value=typeof value==="string"?value:JSON.stringify(value);
  a.elements.kitImport.emit("click");
  return a;
}
function pairedKit(stored,drums=255){
  const a=setup("granted",{...touchOnly,touch:false,drums},false,true,false,stored);
  a.elements.playMode.value="stick";a.elements.playMode.emit("change");
  return a;
}
test("Mac kit import preserves exact geometry, separate browser layout, and authorized visible pad choices",async()=>{
  const legacy=JSON.stringify(Array.from({length:8},()=>({x:32,y:49,size:18,visible:true})));
  const stored=new Map([["tihulu.remote.drum-kit.v1",legacy]]);
  const imported=importFixture(stored), e=imported.elements;
  assert.match(e.kitImportStatus.textContent,/Mac kit imported/);
  assert.equal(e.kitCode.value,"");assert.equal(imported.getSocket(),undefined);
  assert.deepEqual(JSON.parse(stored.get(macKitStorageKey)),macKitFixture());
  const a=pairedKit(stored,130),k=a.elements;
  assert.equal(k.kitBoard.attributes["data-mac-layout"],"true");
  assert.equal(k.kitBoard.children[1].style.left,"26.5%");
  assert.equal(k.kitBoard.children[1].style.top,"64%");
  assert.equal(k.kitBoard.children[1].style.width,"22%");
  assert.equal(k.kitBoard.children[7].hidden,true);
  assert.equal(k.kitBoard.children[0].hidden,true);
  assert.deepEqual(k.airStickPad.children.map(o=>o.value),["1"]);
  assert.equal(k.kitEdit.disabled,true);
  k.airStickPad.value="7";k.airStickPad.emit("change");
  assert.equal(k.airStickPad.value,"1");
  assert.equal(a.socket.frames.length,0);
  await k.airStickStart.emit("click");
  const motion=x=>a.window.emit("devicemotion",{acceleration:{x,y:0,z:0}});
  motion(0);motion(10);a.step(25);
  assert.equal(a.socket.frames.at(-1).mask,2);
  a.ack();a.step(80);assert.equal(a.socket.frames.at(-1).mask,0);a.ack();
  k.airStickStop.emit("click");
  assert.equal(stored.get("tihulu.remote.drum-kit.v1"),legacy);
});
for(const [name,mutate] of [
  ["version",v=>v.version=2],["extra route",v=>v.parts[0].midi=60],
  ["duplicate slot",v=>v.parts[1].slot=0],["out of bounds",v=>v.parts[0].x=0],
  ["invalid radius",v=>v.parts[0].radius=20],["all hidden",v=>v.parts.forEach(p=>p.visible=false)],
  ["string coordinate",v=>v.parts[0].x="50"],["missing part",v=>v.parts.pop()]
])test("Mac kit rejects "+name+" without replacing a saved layout",()=>{
  const original=JSON.stringify(macKitFixture()),stored=new Map([[macKitStorageKey,original]]);
  const invalid=macKitFixture();mutate(invalid);
  const a=importFixture(stored,invalid);
  assert.match(a.elements.kitImportStatus.textContent,/Invalid kit code/);
  assert.equal(stored.get(macKitStorageKey),original);
  assert.equal(a.getSocket(),undefined);
});
test("Mac kit rejects oversized and malformed JSON",()=>{
  const stored=new Map();
  for(const value of ["{not json"," ".repeat(2049)]){
    const a=importFixture(stored,value);
    assert.match(a.elements.kitImportStatus.textContent,/Invalid kit code/);
    assert.equal(stored.has(macKitStorageKey),false);
  }
});
test("hidden-only Mac assignments cannot arm and local layout restores without sending MIDI",async()=>{
  const stored=new Map([[macKitStorageKey,JSON.stringify(macKitFixture())]]);
  const a=pairedKit(stored,128),e=a.elements;
  assert.equal(e.airStickStart.disabled,true);
  assert.equal(e.airStickPad.disabled,true);
  assert.match(e.kitMacInfo.textContent,/No visible Mac kit parts/);
  await e.airStickStart.emit("click");
  assert.equal(a.window.events.has("devicemotion"),false);
  e.kitMacUseLocal.emit("click");
  assert.equal(e.kitBoard.attributes["data-mac-layout"],"false");
  assert.equal(e.kitBoard.children[7].hidden,false);
  assert.equal(e.airStickPad.value,"7");assert.equal(e.airStickStart.disabled,false);
  assert.equal(stored.has(macKitStorageKey),false);assert.equal(a.socket.frames.length,0);
});
test("Mac kit cannot be changed while paired or armed",async()=>{
  const original=JSON.stringify(macKitFixture()),stored=new Map([[macKitStorageKey,original]]);
  const a=pairedKit(stored,130),e=a.elements;
  await e.airStickStart.emit("click");
  assert.equal(e.kitMacUseLocal.disabled,true);assert.equal(e.kitImport.disabled,true);
  e.kitCode.value=JSON.stringify({...macKitFixture(),version:2});
  e.kitImport.emit("click");e.kitForget.emit("click");e.kitMacUseLocal.emit("click");
  assert.equal(stored.get(macKitStorageKey),original);
  assert.equal(e.kitBoard.attributes["data-mac-layout"],"true");
  assert.equal(a.socket.frames.length,0);
});
test("malformed stored Mac geometry falls back to the original browser kit",()=>{
  const a=pairedKit(new Map([[macKitStorageKey,"{}"]]),128),e=a.elements;
  assert.equal(e.kitBoard.attributes["data-mac-layout"],"false");
  assert.equal(e.kitBoard.children[7].hidden,false);
  assert.equal(e.airStickPad.value,"7");
});

test("air stick shows when a strike consumes the armed gesture and when it rearms",async()=>{
  const a=pairedKit(new Map(),2),status=a.elements.airStickStatus;
  const motion=x=>a.window.emit("devicemotion",{acceleration:{x,y:0,z:0}});
  await a.elements.airStickStart.emit("click");
  motion(0);assert.match(status.textContent,/ready|armed/i);
  motion(10);assert.match(status.textContent,/hold still/i);
  a.step(25);assert.equal(a.socket.frames.at(-1).mask,2);
  motion(10);assert.match(status.textContent,/hold still/i);
  motion(0);motion(10);assert.match(status.textContent,/skipped/i);
  a.ack();a.step(80);assert.equal(a.socket.frames.at(-1).mask,0);a.ack();
  a.step(90);motion(0);assert.match(status.textContent,/ready|armed/i);
  motion(10);a.step(25);assert.equal(a.socket.frames.at(-1).mask,2);
  a.ack();a.step(80);assert.equal(a.socket.frames.at(-1).mask,0);a.ack();
  a.elements.airStickStop.emit("click");assert.equal(status.textContent,"Off.");
});

test("stationary air stick updates readiness once per transition",async()=>{
  const a=pairedKit(new Map(),1),status=a.elements.airStickStatus;
  await a.elements.airStickStart.emit("click");
  let value=status.textContent,writes=0;
  Object.defineProperty(status,"textContent",{get:()=>value,set:text=>{value=text;writes++;}});
  for(let i=0;i<600;i++)a.window.emit("devicemotion",{acceleration:{x:0,y:0,z:0}});
  assert.equal(writes,1);
  assert.equal(a.socket.frames.length,0);
});

test("choosing an Air Stick pad preserves unchanged visible and accessible names",()=>{
  const a=setup("granted",{...touchOnly,touch:false,drums:3},false);
  const e=a.elements;
  e.playMode.value="stick";e.playMode.emit("change");
  let textWrites=0,accessibleWrites=0;
  for(const button of e.kitBoard.children){
    let label=button.textContent;
    Object.defineProperty(button,"textContent",{
      get(){return label;},set(value){textWrites++;label=value;}
    });
    const setAttribute=button.setAttribute.bind(button);
    button.setAttribute=(name,value)=>{
      if(name==="aria-label")accessibleWrites++;
      setAttribute(name,value);
    };
  }
  for(let turn=0;turn<64;turn++){
    const slot=(turn+1)%2;
    e.kitBoard.children[slot].emit("click");
    assert.equal(e.airStickPad.value,String(slot));
    assert.equal(e.kitBoard.children[slot].attributes["data-selected"],"true");
  }
  assert.equal(a.socket.frames.length,0);
  assert.deepEqual({textWrites,accessibleWrites},{textWrites:0,accessibleWrites:0});
});

test("camera inventory preserves the selected lens for an explicit restart",async()=>{
  const requests=[];
  const front={kind:"videoinput",deviceId:"front",label:"Front"};
  const rear={kind:"videoinput",deviceId:"rear",label:"Rear"};
  let devices=[front,rear];
  const a=setup("granted",fullManifest,true,true,false,new Map(),true,{
    async getUserMedia(options){requests.push(options);return mockCamera().stream;},
    async enumerateDevices(){return devices;}
  });
  const e=a.elements;
  async function capture(){
    await e.webCameraStart.emit("click");
    await Promise.resolve();await Promise.resolve();
    e.webCameraStop.emit("click");
  }
  await capture();
  e.webCameraDevice.value="rear";
  devices=[rear,front];
  await capture();await capture();
  assert.deepEqual(requests.slice(1).map(r=>r.video.deviceId?.exact),["rear","rear"]);
  devices=[front];
  await capture();
  assert.equal(e.webCameraDevice.value,"");
  await capture();
  assert.equal(requests.at(-1).video.facingMode.exact,"environment");
  e.webCameraDevice.value="front";e.webCameraFacing.value="user";e.webCameraFacing.emit("change");
  await capture();
  assert.equal(requests.at(-1).video.facingMode.exact,"user");
  assert.equal(requests.length,6);
  assert.ok(requests.every(r=>r.audio===false));
  assert.equal(a.getSocket(),undefined);
});

for(const late of ["resolve","reject"])test("timed-out zoom permits restart and stale "+late+" respects a new capture request",async()=>{
  const first=mockCamera(),second=mockCamera();
  let requests=0,settle,entered,grant;
  const zoomStarted=new Promise(r=>entered=r);
  first.track.applyConstraints=()=>new Promise((resolve,reject)=>{
    settle=late==="resolve"?resolve:()=>reject(Error("retired zoom"));
    entered();
  });
  const a=setup("granted",fullManifest,true,true,false,new Map(),false,{
    getUserMedia(){return ++requests===1?Promise.resolve(first.stream):new Promise(r=>grant=r);}
  });
  const e=a.elements;e.playMode.value="camera";e.playMode.emit("change");
  e.webCameraDesiredZoom.value="2";
  const oldStart=e.webCameraStart.emit("click");await zoomStarted;
  for(let i=0;i<120;i++){
    const sent=a.socket.frames.length;a.step(25);
    if(a.socket.frames.length>sent){assert.equal(a.socket.frames.at(-1).kind,"heartbeat");a.ack(0);}
  }
  assert.equal(first.track.stops,1);
  assert.equal(a.socket.closed,undefined);
  assert.equal(e.webCameraStart.disabled,false);
  const retry=e.webCameraStart.emit("click");assert.equal(requests,2);
  settle();await oldStart;
  await e.webCameraStart.emit("click");assert.equal(requests,2);
  assert.equal(e.webCameraStart.disabled,true);
  grant(second.stream);await retry;
  assert.equal(first.track.stops,1);assert.equal(second.track.stops,0);
  assert.equal(e.webCameraVideo.srcObject,second.stream);
  assert.equal(a.socket.frames.filter(f=>f.kind==="pedalboard"&&f.mask).length,0);
  a.video(0,1);a.step(25);a.video(200,2);
  assert.equal(a.socket.frames.at(-1).mask,1);a.ack();a.step(25);
  e.webCameraStop.emit("click");assert.equal(second.track.stops,1);
  assert.equal(a.socket.frames.at(-1).mask,0);
});

for(const region of ["left","right","center"])test("compensated "+region+" camera helper ignores motion outside its region",async()=>{
  const camera=mockCamera(),a=setup("granted",fullManifest,true,true,false,new Map(),false,{getUserMedia:async()=>camera.stream});
  const e=a.elements;e.playMode.value="camera";e.playMode.emit("change");
  e.webCameraRegion.value=region;e.webCameraLight.checked=true;e.webCameraCalibration.value="direct";
  await e.webCameraStart.emit("click");
  const frame=(inside,outside,accent=false)=>{
    const bytes=new Uint8Array(768);
    for(let i=0;i<192;i++){
      const x=i%16,y=Math.floor(i/16);
      const selected=region==="left"?x<8:region==="right"?x>=8:x>=4&&x<12&&y>=3&&y<9;
      const level=selected?(accent&&x%2===0?255:inside):outside;
      bytes.fill(level,i*4,i*4+3);
    }
    return bytes;
  };
  a.video(frame(0,0),1);a.step(25);a.video(frame(0,180),2);
  assert.equal(a.socket.frames.filter(f=>f.kind==="pedalboard"&&f.mask).length,0);
  a.step(25);a.video(frame(80,180),3);
  assert.equal(a.socket.frames.filter(f=>f.kind==="pedalboard"&&f.mask).length,0);
  a.step(25);a.video(frame(80,180,true),4);
  assert.equal(a.socket.frames.at(-1).mask,1);a.ack();a.step(25);
  e.webCameraStop.emit("click");assert.equal(a.socket.frames.at(-1).mask,0);
});

for(const mode of ["arp","seq"])test("empty "+mode+" explains how to prepare the first note",()=>{
  const a=setup("granted",{...touchOnly,touch:false,piano:17},false),e=a.elements;
  e.playMode.value=mode;e.playMode.emit("change");e.pianoEnable.emit("click");
  assert.equal(e.phraseStart.disabled,true);
  assert.match(e.phraseStatus.textContent,mode==="seq"?/choose a note.*step/i:/tap.*key/i);
  const select=()=>{
    if(mode==="seq"){
      e.phraseStep0.value=e.phraseStep0.value==="-1"?"4":"-1";e.phraseStep0.emit("change");
    }else{
      const finger=drumEvent(1);
      e.piano4.emit("pointerdown",finger);e.piano4.emit("pointerup",finger);
    }
  };
  select();assert.equal(e.phraseStart.disabled,false);assert.match(e.phraseStatus.textContent,/ready/i);
  select();assert.equal(e.phraseStart.disabled,true);
  select();assert.equal(a.socket.frames.length,0);
  e.phraseTempo.value="120";e.phraseStart.emit("click");a.step(25);a.ack();
  assert.match(e.phraseStatus.textContent,/playing/i);
  e.phraseStop.emit("click");a.step(25);a.ack();
  assert.deepEqual(a.socket.frames.map(f=>f.mask),[16,0]);
});

for (const cause of ["backlog", "disconnect", "host close", "send exception", "socket error", "missing release ACK", "orientation", "acceleration"]) {
  test("paired recovery distinguishes local disconnect from MIDI release: " + cause, async () => {
    const a = setup();
    if (cause === "orientation") {
      await a.elements.motionStart.emit("click");
      a.orientation(); a.step(); a.ack(); a.step(250);
    } else if (cause === "acceleration") {
      await a.elements.accelStart.emit("click");
      a.window.emit("devicemotion", {acceleration:{x:1,y:0,z:0}}); a.step(); a.ack();
      a.window.emit("devicemotion", {acceleration:null});
    } else {
      a.elements.drumEnable.emit("click");
      a.elements.drum0.emit("pointerdown", drumEvent(1)); a.ack();
      if (cause === "host close") a.socket.onclose();
      else if (cause === "send exception") {
        const attempted = [];
        a.socket.send = data => {
          attempted.push(JSON.parse(data));
          throw new Error("transport unavailable");
        };
        a.elements.drum0.emit("pointerup", drumEvent(1));
        a.step();
        assert.deepEqual(attempted.map(f => [f.kind, f.mask]), [["drumPads", 0]]);
      } else if (cause === "socket error") {
        a.socket.onerror();
        a.socket.onclose?.();
      } else if (cause === "missing release ACK") {
        a.elements.drum0.emit("pointerup", drumEvent(1));
        a.step();
        assert.equal(a.socket.frames.at(-1).mask, 0);
        a.step(221);
      }
      else if (cause === "disconnect") a.elements.disconnect.emit("click");
      else {
        a.socket.bufferedAmount = 257;
        a.elements.drum0.emit("pointerup", drumEvent(1)); a.step();
      }
    }
    assert.equal(a.socket.closed, true);
    assert.match(a.elements.status.textContent, /release unconfirmed/i);
    assert.match(a.elements.status.textContent, /check.*Mac.*new invitation/i);
    assert.equal(a.elements.connect.disabled, false);
    const count = a.socket.frames.length;
    a.step(500);
    assert.equal(a.socket.frames.length, count);
  });
}

for(const capability of ["no setter","no reading","outside range"]) {
  test("local camera preview remains usable with read-only zoom: "+capability,async()=>{
    const c=mockCamera();
    if(capability==="no setter")delete c.track.applyConstraints;
    else c.track.getSettings=()=>capability==="no reading"?{}:{zoom:8};
    const a=setup("granted",fullManifest,true,true,false,new Map(),true,{getUserMedia:async()=>c.stream});
    await a.elements.webCameraStart.emit("click");
    assert.equal(a.elements.webCameraVideo.srcObject,c.stream);
    assert.equal(a.elements.webCameraZoom.disabled,true);
    assert.equal(a.getSocket(),undefined);
    a.elements.webCameraStop.emit("click");
    assert.equal(c.track.stops,1);
  });
}

for(const lane of [0,1,2])test("a moving pedal updates only its displayed percentage on lane "+lane,()=>{
  const a=setup(),other=(lane+1)%3;
  a.elements.pedalEnable.emit("click");
  for(const i of [other,lane]){
    a.elements["pedalToggle"+i].emit("click");a.step(50);a.ack();
  }
  const otherLevel=Number(a.elements["pedalLevel"+other].value)/100;
  const writes=[];
  for(const [prefix,count] of [["pedalToggle",6],["pedalValue",3]]){
    for(let i=0;i<count;i++){
      const id=prefix+i,element=a.elements[id];let current=element.textContent;
      Object.defineProperty(element,"textContent",{get:()=>current,set:value=>{writes.push(id);current=value;}});
    }
  }
  const slider=a.elements["pedalLevel"+lane];
  for(const level of [75,75,43]){
    slider.value=String(level);slider.emit("input");a.step(50);a.ack();
    const frame=a.socket.frames.at(-1);
    assert.equal(frame.mask,(1<<lane)|(1<<other));assert.equal(frame.levels[lane],level/100);
    assert.equal(frame.levels[other],otherLevel);
  }
  assert.deepEqual(writes,["pedalValue"+lane,"pedalValue"+lane]);
  a.elements["pedalToggle"+lane].emit("click");a.step(50);
  a.ack();a.step(50);
  assert.equal(a.socket.frames.filter(frame=>frame.kind==="pedalboard").at(-1).mask,1<<other);
  assert.equal(a.elements["pedalToggle"+lane].textContent,"Activate");
});

test("pairing error retains certificate guidance before any MIDI admission", () => {
  const a = setup("granted", fullManifest, false, false, false, new Map(), true);
  a.elements.secret.value = "aa".repeat(32);
  a.elements.connect.emit("click");
  a.getSocket().onerror();
  assert.match(a.elements.status.textContent, /do not bypass certificate validation/i);
  assert.doesNotMatch(a.elements.status.textContent, /MIDI release unconfirmed/i);
  assert.equal(a.elements.connect.disabled, false);
});

function webcamImage(...rects) {
  const bytes=new Uint8Array(32*24*4);
  for(const [x,y,w=3,h=3] of rects) for(let j=y;j<y+h;j++) for(let i=x;i<x+w;i++) {
    const p=(j*32+i)*4;
    bytes[p]=180; bytes[p+1]=125; bytes[p+2]=92; bytes[p+3]=255;
  }
  return bytes;
}
function musicAPI() {
  const notes=[], contexts=[], messages=[];
  const param=()=>({value:0,setValueAtTime(v){this.value=v;},setTargetAtTime(v){this.target=v;},cancelScheduledValues(){}});
  class AudioContext {
    constructor(){this.currentTime=0; this.destination={}; contexts.push(this);}
    createOscillator(){let v={frequency:param(),detune:param(),connect(){},disconnect(){v.disconnected=true},start(){notes.push(v)},stop(){v.stopped=true}};return v;}
    createGain(){return {gain:param(),connect(target){if (target) target.source=this;},disconnect(){}};}
    createBiquadFilter(){return {frequency:param(),connect(){},disconnect(){}};}
    async resume(){} async close(){this.closed=true;}
  }
  function port(id) {const listeners=new Map();return {id,name:id,state:"connected",addEventListener:(e,f)=>listeners.set(e,f),removeEventListener:e=>listeners.delete(e),emit:(e,v)=>listeners.get(e)?.(v),async open(){},async close(){},send(v){if(this.fail)throw Error("unavailable");messages.push([id,...v]);}};}
  const io=port("access"), k1=port("keys-A"),k2=port("keys-B"),out1=port("bus-A"),out2=port("bus-B");
  io.inputs=new Map([k1,k2].map(p=>[p.id,p]));io.outputs=new Map([out1,out2].map(p=>[p.id,p]));
  return {AudioContext,requestMIDIAccess:async()=>io,notes,contexts,messages,io,k1,k2,out1,out2};
}
function webcamPlayer({solo=false,manifest=fullManifest,api=musicAPI()}={}) {
  const camera=mockCamera();camera.requests=0;
  const a=setup("granted",manifest,true,true,false,new Map(),solo,{getUserMedia:async()=>{camera.requests++;return camera.stream}},{...api,solo});
  const e=a.elements;
  if(!solo){e.playMode.value="webcam";e.playMode.emit("change");}
  let clock=0, outstanding=false;
  if (!solo) {
    const send=a.socket.send.bind(a.socket), accept=a.ack;
    a.socket.send = data => {outstanding=true;send(data);};
    a.ack = () => {if(outstanding){outstanding=false;accept(13);}};
  }
  a.frame=(...rects)=>{
    a.ack?.();a.step(44);a.ack?.();a.video(webcamImage(...rects),++clock/16);
    a.ack?.();a.step(18);a.ack?.();
  };
  a.arm=async(role,hands=1)=>{
    e.wmRole.value=role;e.wmRole.emit("change");e.wmHands.value=String(hands);e.wmHands.emit("change");
    await e.webCameraStart.emit("click");
    for(let i=0;i<7;i++)a.frame();
  };
  return Object.assign(a,{api,e,camera});
}
for(const count of [1,2]) {
  test("Webcam Music notes only, "+count+" playing zones and assigned notes",async()=>{
    const a=webcamPlayer({manifest:{...fullManifest,piano:33,pedals:0}});
    await a.arm("notes",count);
    const hands=count===2?[[4,17],[24,3]]:[[4,17]];
    a.frame(...hands);a.frame(...hands);
    assert.deepEqual(a.socket.frames.filter(f=>f.kind!=="heartbeat").map(f=>[f.kind,f.mask]),[["pianoKeys",count===2?33:1]]);
    a.ack(); if(count===2){a.frame(hands[1]);assert.equal(a.socket.frames.at(-1).mask,32);a.ack();}
    a.frame();assert.equal(a.socket.frames.at(-1).mask,0);
    assert.equal(a.api.contexts.length,0);
  });
  test("Webcam Music helpers only, "+count+" playing zones",async()=>{
    const a=webcamPlayer({manifest:{...fullManifest,piano:0,pedals:5}});
    assert.equal(a.e.wmLane.value,"0");assert.equal(a.e.wmSecond.value,"2");
    await a.arm("helper",count);
    const hands=count===2?[[4,16],[22,4]]:[[4,16]];
    a.frame(...hands);a.frame(...hands);const last=a.socket.frames.at(-1);
    assert.equal(last.kind,"pedalboard");assert.equal(last.mask,count===2?5:1);
    a.ack(); if(count===2){a.frame(hands[1]);assert.equal(a.socket.frames.at(-1).mask,4);a.ack();}
    a.frame();assert.equal(a.socket.frames.at(-1).mask,0);
    assert.ok(a.socket.frames.every(f=>f.kind==="pedalboard"||f.kind==="heartbeat"));assert.equal(a.api.contexts.length,0);
  });
  test("Webcam Music local synth, "+count+" playing zones with no Jam MIDI",async()=>{
    const a=webcamPlayer();
    await a.arm("synth",count);
    const hands=count===2?[[4,17],[24,2]]:[[4,17]];
    a.frame(...hands);a.frame(...hands);
    assert.equal(a.api.notes.length,count);assert.ok(a.api.notes.every(v=>v.frequency.value>0&&!v.stopped));
    a.e.webCameraStop.emit("click");
    assert.ok(a.api.contexts[0].closed);assert.ok(a.api.notes.every(v=>v.stopped));
    assert.ok(a.socket.frames.every(f=>f.kind==="heartbeat"));assert.equal(a.camera.track.stops,1);
  });
}
test("Webcam Music unison, ambiguity, fresh neutral and other Jam player",async()=>{
  const a=webcamPlayer(), b=webcamPlayer();
  await a.arm("notes",2);await b.arm("notes",1);
  for(const p of [a,b]){p.frame([4,4],...(p===a?[[23,4]]:[]));p.frame([4,4],...(p===a?[[23,4]]:[]));p.ack();}
  const held=a.socket.frames.at(-1).mask;assert.equal(held,b.socket.frames.at(-1).mask);assert.equal(held&(held-1),0);
  a.frame([23,4]);assert.equal(a.socket.frames.at(-1).mask,held);
  if(a.socket.frames.at(-1).kind==="pianoKeys")a.ack();
  // One connected component crossing both zones cannot play both hands.
  a.frame([12,4,8,4]);assert.equal(a.socket.frames.at(-1).mask,0);a.ack();
  a.frame([23,4]);a.frame([23,4]);assert.equal(a.socket.frames.filter(f=>f.kind==="pianoKeys").at(-1).mask,0);
  a.frame();a.frame();a.frame([23,4]);a.frame([23,4]);assert.equal(a.socket.frames.at(-1).mask,held);
  a.e.webCameraStop.emit("click");assert.equal(b.socket.frames.at(-1).mask,held);assert.equal(b.camera.track.stops,0);
});
test("Webcam Music refuses unavailable or repeated Helper assignments",async()=>{
  const a=webcamPlayer({manifest:{...fullManifest,pedals:1}});
  await a.arm("helper",2);
  assert.match(a.e.wmStatus.textContent,/different assigned control/);
  assert.equal(a.e.webCameraVideo.srcObject,null);assert.ok(a.socket.frames.every(f=>f.kind==="heartbeat"));
});
test("Webcam Music local MIDI outputs keep channels and retry only the original port",async()=>{
  const a=webcamPlayer({solo:true});
  await a.e.wmFindInput.emit("click");
  a.e.wmOutput.value="bus-A";a.e.wmChannel.value="5";
  await a.arm("notes",2);
  a.frame([4,17],[24,3]);a.frame([4,17],[24,3]);
  assert.deepEqual(a.api.messages.map(m=>m.slice(0,2)),[["bus-A",0x94],["bus-A",0x94]]);
  a.api.out1.fail=true;a.e.webCameraStop.emit("click");assert.equal(a.e.wmRetry.hidden,false);
  a.e.wmOutput.value="bus-B";a.e.wmRetry.emit("click");assert.equal(a.api.messages.length,2);
  a.api.out1.fail=false;a.e.wmRetry.emit("click");assert.equal(a.e.wmRetry.hidden,true);
  assert.deepEqual(a.api.messages.slice(2).map(m=>m.slice(0,2)),[["bus-A",0x84],["bus-A",0x84]]);
});
test("Local MIDI route test opens no camera and sends one short note only to the selected receiver",async()=>{
  const a=webcamPlayer({solo:true}), {e,api}=a;
  e.wmRole.value="notes";e.wmRole.emit("change");
  assert.equal(e.wmFindInput.textContent,"Find MIDI destinations");
  assert.equal(e.webCameraStart.disabled,true);
  await e.wmFindInput.emit("click");
  assert.equal(api.messages.length,0);
  e.wmOutput.value="bus-B";e.wmChannel.value="12";e.wmOutput.emit("change");
  assert.equal(e.wmTestOutput.disabled,false);
  e.wmTestOutput.emit("click");e.wmTestOutput.emit("click");
  assert.equal(e.webCameraStart.disabled,true);
  assert.equal(e.wmRole.disabled,true);
  await e.webCameraStart.emit("click");
  a.step(249);assert.deepEqual(api.messages,[["bus-B",0x9b,60,90]]);
  a.step(1);assert.deepEqual(api.messages.at(-1),["bus-B",0x8b,60,0]);
  assert.equal(e.webCameraStart.disabled,false);
  assert.equal(a.camera.requests,0);assert.equal(api.contexts.length,0);
  assert.match(e.wmInputStatus.textContent,/bus-B.*channel 12/);
});
test("Interrupted route check releases only its original port and blocks a new note until cleanup",async()=>{
  const a=webcamPlayer({solo:true}), {e,api}=a;
  await e.wmFindInput.emit("click");
  e.wmRole.value="notes";e.wmOutput.value="bus-A";e.wmChannel.value="1";e.wmRole.emit("change");
  e.wmTestOutput.emit("click");api.out1.state="disconnected";api.io.emit("statechange");
  assert.equal(e.wmRetry.hidden,false);
  e.wmOutput.value="bus-B";e.wmOutput.emit("change");e.wmTestOutput.emit("click");
  a.step(260);assert.deepEqual(api.messages,[["bus-A",0x90,60,90]]);
  api.out1.state="connected";api.io.emit("statechange");e.wmRetry.emit("click");
  assert.deepEqual(api.messages.at(-1),["bus-A",0x80,60,0]);assert.equal(e.wmRetry.hidden,true);
  e.wmTestOutput.emit("click");a.window.emit("blur");a.step(300);
  assert.deepEqual(api.messages.slice(2),[["bus-B",0x90,60,90],["bus-B",0x80,60,0]]);
});
for (const name of ["NoSpeaker Haptic MIDI In", "Logic Pro Virtual In", "IAC Driver Bus 1", "External synth"]) {
  test("Webcam MIDI destination and test feedback follow the selected receiver: " + name, async () => {
    const api = musicAPI();
    api.out2.name = name;
    const player = webcamPlayer({solo:true, api});
    const e = player.e;
    e.wmRole.value = "notes";
    e.wmRole.emit("change");
    await e.wmFindInput.emit("click");
    assert.ok(e.wmOutput.children.some(option => option.value === api.out2.id && option.textContent.includes(name)));
    e.wmOutput.value = api.out2.id;
    e.wmChannel.value = "7";
    e.wmOutput.emit("change");
    if (name === "NoSpeaker Haptic MIDI In") {
      assert.match(e.wmHint.textContent, /trackpad|vibrat/i);
    } else if (name === "External synth") {
      assert.doesNotMatch(e.wmHint.textContent, /Logic|IAC/i);
    } else {
      assert.ok(e.wmHint.textContent.includes(name));
      assert.match(e.wmHint.textContent, /track|instrument/i);
    }
    assert.deepEqual(api.messages, []);
    assert.equal(e.wmTestOutput.disabled, false);
    e.wmTestOutput.emit("click");
    assert.ok(e.wmInputStatus.textContent.includes(name));
    assert.match(e.wmInputStatus.textContent, /channel 7/i);
    assert.doesNotMatch(e.wmInputStatus.textContent, /listen on the armed Logic track/i);
    player.step(250);
    assert.deepEqual(api.messages, [[api.out2.id, 0x96, 60, 90], [api.out2.id, 0x86, 60, 0]]);
    assert.equal(player.camera.requests, 0);
    assert.equal(api.contexts.length, 0);
  });
}

test("Losing a completed test destination clears its feedback without testing another output", async () => {
  const player = webcamPlayer({solo:true});
  const {api, e} = player;
  e.wmRole.value = "notes";
  e.wmRole.emit("change");
  await e.wmFindInput.emit("click");
  e.wmOutput.value = api.out1.id;
  e.wmChannel.value = "4";
  e.wmOutput.emit("change");
  e.wmTestOutput.emit("click");
  player.step(250);
  assert.ok(e.wmInputStatus.textContent.includes(api.out1.name));
  api.out1.state = "disconnected";
  api.io.emit("statechange");
  assert.equal(e.wmOutput.value, "");
  assert.equal(e.wmTestOutput.disabled, true);
  assert.ok(!e.wmInputStatus.textContent.includes(api.out1.name));
  assert.deepEqual(api.messages, [[api.out1.id, 0x93, 60, 90], [api.out1.id, 0x83, 60, 0]]);
});

test("Rescanning destinations keeps a failed test-note release visible on its original output", async () => {
  const player = webcamPlayer({solo:true});
  const {api, e} = player;
  e.wmRole.value = "notes";
  e.wmRole.emit("change");
  await e.wmFindInput.emit("click");
  e.wmOutput.value = api.out1.id;
  e.wmChannel.value = "2";
  e.wmOutput.emit("change");
  e.wmTestOutput.emit("click");
  api.out1.fail = true;
  player.step(250);
  await e.wmFindInput.emit("click");
  assert.equal(e.wmRetry.hidden, false);
  assert.match(e.wmInputStatus.textContent, /release pending/i);
  assert.deepEqual(api.messages, [[api.out1.id, 0x91, 60, 90]]);
  e.wmOutput.value = api.out2.id;
  e.wmOutput.emit("change");
  api.out1.fail = false;
  e.wmRetry.emit("click");
  assert.equal(e.wmRetry.hidden, true);
  assert.deepEqual(api.messages.at(-1), [api.out1.id, 0x81, 60, 0]);
});

test("Logic shortcut selects its unique named input and waits for an explicit test or gesture", async () => {
  const api = musicAPI();
  api.out1.name = "NoSpeaker Haptic MIDI In";
  api.out2.name = "  LOGIC PRO VIRTUAL IN  ";
  const player = webcamPlayer({solo:true, api});
  const e = player.e;
  e.wmChannel.value = "1";
  for (const role of ["helper", "notes"]) {
    e.wmRole.value = role;
    e.wmRole.emit("change");
    await e.wmUseLogic.emit("click");
    assert.equal(e.wmOutput.value, api.out2.id);
    assert.equal(e.wmTestOutput.hidden, role === "helper");
    assert.equal(e.webCameraStart.disabled, false);
    assert.match(e.wmHint.textContent, role === "helper" ? /both keyboard and camera MIDI inputs.*same MIDI channel/ : /record-enable.*instrument/i);
    assert.deepEqual(api.messages, []);
    assert.equal(player.camera.requests, 0);
  }
});

for (const ambiguous of [false, true]) {
  test("Logic shortcut requires a manual choice when its input is " + (ambiguous ? "ambiguous" : "absent"), async () => {
    const api = musicAPI();
    api.out1.name = ambiguous ? "Logic Pro Virtual In" : "NoSpeaker Haptic MIDI In";
    api.out2.name = ambiguous ? "LOGIC PRO VIRTUAL IN" : "IAC Driver Bus 1";
    const player = webcamPlayer({solo:true, api});
    const e = player.e;
    e.wmRole.value = "notes";
    e.wmRole.emit("change");
    await e.wmFindInput.emit("click");
    e.wmOutput.value = api.out1.id;
    e.wmOutput.emit("change");
    await e.wmUseLogic.emit("click");
    assert.equal(e.wmOutput.value, "");
    assert.equal(e.webCameraStart.disabled, true);
    assert.equal(e.wmTestOutput.disabled, true);
    assert.match(e.wmInputStatus.textContent, ambiguous ? /choose|select/i : /settings.*MIDI.*inputs/i);
    assert.deepEqual(api.messages, []);
    assert.equal(player.camera.requests, 0);
  });
}

for (const change of ["role", "destination"]) {
  test("Late Logic shortcut permission preserves the musician's newer " + change, async () => {
    const api = musicAPI();
    api.out2.name = "Logic Pro Virtual In";
    let count = 0, finishPermission;
    api.requestMIDIAccess = () => ++count === 1 ? Promise.resolve(api.io) : new Promise(resolve => { finishPermission = resolve; });
    const player = webcamPlayer({solo:true, api});
    const e = player.e;
    e.wmRole.value = "notes";
    e.wmRole.emit("change");
    await e.wmFindInput.emit("click");
    const pending = e.wmUseLogic.emit("click");
    if (change === "destination") {
      e.wmOutput.value = api.out1.id;
      e.wmOutput.emit("change");
    } else {
      e.wmRole.value = "synth";
      e.wmRole.emit("change");
    }
    finishPermission(api.io);
    await pending;
    assert.equal(e.wmOutput.value, change === "destination" ? api.out1.id : "");
    assert.equal(e.wmRole.value, change === "destination" ? "notes" : "synth");
    assert.deepEqual(api.messages, []);
  });
}

test("Mac players without Web MIDI can discover the native DAW path for each camera role",async()=>{
  const a=webcamPlayer({solo:true,api:{AudioContext:musicAPI().AudioContext}}), {e}=a;
  assert.deepEqual(e.wmRole.children.map(o=>o.value),["synth","notes","helper"]);
  for(const [role,entry] of [["notes","Mac camera → DAW notes"],["helper","Mac camera → DAW keyboard Helper"]]){
    e.wmRole.value=role;e.wmRole.emit("change");
    assert.ok(e.wmHint.textContent.includes(entry));assert.equal(e.wmKeyboard.hidden,true);
    assert.equal(e.webCameraStart.disabled,true);await e.webCameraStart.emit("click");assert.equal(a.camera.requests,0);
  }
  e.wmRole.value="synth";e.wmRole.emit("change");assert.equal(e.webCameraStart.disabled,false);
});
test("Solo MIDI scanning distinguishes unavailable outputs from keyboard inputs",async()=>{
  const api=musicAPI();api.io.outputs.clear();
  const a=webcamPlayer({solo:true,api}), {e}=a;
  await e.wmFindInput.emit("click");assert.match(e.wmInputStatus.textContent,/Select the keyboard/);
  e.wmRole.value="helper";e.wmRole.emit("change");await e.wmFindInput.emit("click");
  assert.match(e.wmInputStatus.textContent,/No connected MIDI outputs/);
  assert.match(e.wmInputStatus.textContent,/settings.*MIDI.*inputs/i);
  assert.match(e.wmHint.textContent,/Use Logic Pro Virtual In/);
  assert.equal(e.wmTestOutput.hidden,true);assert.equal(e.webCameraStart.disabled,true);assert.equal(a.camera.requests,0);
});
test("Paired Webcam Helper offers the mapped sustain switch without Web MIDI and releases when the hand lowers",async()=>{
  const a=webcamPlayer({manifest:{...fullManifest,piano:0,pedals:8},api:{}}), {e}=a;
  assert.deepEqual(e.wmRole.children.map(o=>o.value),["helper","synth"]);
  assert.equal(e.wmLane.value,"3");assert.match(e.wmLane.children[0].textContent,/Sustain/);
  assert.match(e.wmHint.textContent,/paired Mac/);assert.match(e.wmHint.textContent,/enable both MIDI inputs on the DAW instrument track/);
  await a.arm("helper");a.frame([6,3]);a.frame([6,3]);
  const active=a.socket.frames.filter(f=>f.kind==="pedalboard").at(-1);
  assert.equal(active.mask,8);assert.deepEqual(active.levels,[0,0,0,1,0,0]);
  a.frame([6,18]);a.frame([6,18]);assert.equal(a.socket.frames.filter(f=>f.kind==="pedalboard").at(-1).mask,0);
  a.frame([6,3]);a.frame([6,3]);a.frame();
  assert.equal(a.socket.frames.filter(f=>f.kind==="pedalboard").at(-1).mask,0);
  assert.ok(a.socket.frames.every(f=>f.kind==="pedalboard"||f.kind==="heartbeat"));
});
test("Camera status distinguishes idle, permission denial and an insecure LAN origin",async()=>{
  const insecure=setup("granted",fullManifest,true,true,false,new Map(),true,{getUserMedia:async()=>assert.fail("unexpected camera request")},{solo:true,secure:false});
  assert.match(insecure.elements.webCameraStatus.textContent,/trusted HTTPS Controller URL/);
  assert.equal(insecure.elements.webCameraStart.disabled,true);await insecure.elements.webCameraStart.emit("click");
  const denied=setup("granted",fullManifest,true,true,false,new Map(),true,{getUserMedia:async()=>{
    const error=new Error("test");error.name="NotAllowedError";throw error;
  }},{solo:true,AudioContext:musicAPI().AudioContext});
  await denied.elements.webCameraStart.emit("click");
  assert.match(denied.elements.webCameraStatus.textContent,/permission denied.*this site/);
  assert.doesNotMatch(denied.elements.webCameraStatus.textContent,/HTTPS/);assert.equal(denied.elements.webCameraStart.disabled,false);
});
test("Webcam Music standalone pitch and sustain Helper releases no keyboard notes",async()=>{
  const a=webcamPlayer({solo:true});
  await a.e.wmFindInput.emit("click");a.e.wmChannel.value="2";a.e.wmOutput.value="bus-B";
  a.e.wmLane.value="3";a.e.wmSecond.value="4";
  await a.arm("helper",2);a.frame([4,4],[22,3]);a.frame([4,4],[22,3]);
  assert.ok(a.api.messages.some(m=>m[1]===0xe1));assert.ok(a.api.messages.some(m=>m[1]===0xb1&&m[2]===64&&m[3]===127));
  a.e.webCameraStop.emit("click");
  assert.deepEqual(a.api.messages.slice(-2),[["bus-B",0xe1,0,64],["bus-B",0xb1,64,0]]);
  assert.ok(a.api.messages.every(m=>m[1]===0xe1||m[1]===0xb1));
});
test("Webcam synth listens only to selected MIDI input, honors sustain and releases it on unplug",async()=>{
  const a=webcamPlayer({solo:true});await a.e.wmFindInput.emit("click");a.e.wmInput.value="keys-B";
  await a.arm("synth");a.frame([4,8]);a.frame([4,8]);
  const {k1,k2,notes,io}=a.api;
  k1.emit("midimessage",{data:[0x90,60,95]});assert.equal(notes.length,1);
  for(const data of [[0x90,64,80],[0xb0,64,127],[0x80,64,0]])k2.emit("midimessage",{data});
  assert.equal(notes.length,2);assert.ok(!notes[1].stopped);
  k2.state="disconnected";io.emit("statechange");
  assert.ok(notes[1].stopped);assert.ok(!notes[0].stopped);
  a.step(151);assert.equal(a.camera.track.stops,0);assert.ok(!a.api.contexts[0].closed);assert.ok(notes[0].stopped);
  a.step(3000);assert.ok(a.api.contexts[0].closed);assert.equal(a.camera.track.stops,1);
  assert.equal(a.getSocket(),undefined);
});

test("Solo first frame may arrive after three seconds and trigger calibration",async()=>{
  const a=webcamPlayer({solo:true});
  await a.e.webCameraStart.emit("click");a.step(4200);
  assert.equal(a.camera.track.stops,0);
  for(let i=0;i<7;i++)a.frame();
  assert.match(a.e.wmStatus.textContent,/Ready/);
  a.e.webCameraStop.emit("click");assert.equal(a.camera.track.stops,1);
});

test("Solo camera opening with no frame times out without a competing generic stop message",async()=>{
  const a=webcamPlayer({solo:true});
  await a.e.webCameraStart.emit("click");a.step(8000);
  assert.equal(a.camera.track.stops,1);
  assert.match(a.e.webCameraStatus.textContent,/sent no video.*Start Webcam Music/);
  assert.equal(a.e.wmStatus.textContent,"");assert.equal(a.camera.requests,1);
});

test("A brief solo camera interruption releases hand voices and preserves independent keyboard notes",async()=>{
  const a=await keyboardCameraSynth({hands:1});
  a.key(0x90,48,110);a.frame([4,17]);a.frame([4,17]);
  assert.deepEqual(a.activePitches(),[48,62]);
  a.step(150);assert.deepEqual(a.activePitches(),[48]);assert.equal(a.camera.track.stops,0);
  for(let i=0;i<4;i++)a.frame([4,17]);
  assert.deepEqual(a.activePitches(),[48]);assert.match(a.e.wmStatus.textContent,/Clear the playing area/);
  a.frame();a.frame();a.frame([4,17]);a.frame([4,17]);
  assert.deepEqual(a.activePitches(),[48,62]);assert.equal(a.camera.requests,1);
  a.e.webCameraStop.emit("click");assert.deepEqual(a.activePitches(),[]);
});

for(const role of ["notes","helper"])test("Late frame ahead of a timer neutralizes only the selected MIDI "+role+" route",async()=>{
  const a=webcamPlayer({solo:true});
  await a.e.wmFindInput.emit("click");a.e.wmChannel.value="2";a.e.wmOutput.value="bus-B";
  a.e.wmLane.value="3";
  await a.arm(role);a.frame([4,17]);a.frame([4,17]);
  const held=[...a.api.messages.at(-1)];
  assert.equal(held[0],"bus-B");assert.equal(held[1],role==="notes"?0x91:0xe1);
  a.step(160,false);a.video(webcamImage([4,17]),1);
  const released=role==="notes"?["bus-B",0x81,held[2],0]:["bus-B",0xe1,0,64];
  assert.deepEqual(a.api.messages.at(-1),released);const count=a.api.messages.length;
  for(let i=0;i<5;i++){a.step(60);a.video(webcamImage([4,17]),1.1+i/16);}
  assert.equal(a.api.messages.length,count);assert.equal(a.camera.track.stops,0);
  for(let i=0;i<30;i++){a.step(100);a.video(webcamImage(),1.35);}
  assert.equal(a.camera.track.stops,1);assert.equal(a.api.messages.length,count);
  assert.match(a.e.webCameraStatus.textContent,/stopped sending video.*Start Webcam Music/);
});

test("Solo interruption keeps a failed MIDI release on its original output until explicit retry",async()=>{
  const a=webcamPlayer({solo:true}),{e,api}=a;
  await e.wmFindInput.emit("click");e.wmOutput.value="bus-B";e.wmChannel.value="2";
  await a.arm("notes");a.frame([4,17]);a.frame([4,17]);
  assert.deepEqual(api.messages,[["bus-B",0x91,62,90]]);
  api.out2.fail=true;a.step(150);
  assert.equal(a.camera.track.stops,1);assert.equal(e.wmRetry.hidden,false);
  e.wmOutput.value="bus-A";e.wmRetry.emit("click");
  assert.equal(api.messages.length,1);assert.equal(e.wmRetry.hidden,false);
  api.out2.fail=false;e.wmRetry.emit("click");
  assert.deepEqual(api.messages.at(-1),["bus-B",0x81,62,0]);assert.equal(e.wmRetry.hidden,true);
});

test("Expired capture timestamps cannot retrigger or extend a frozen solo camera",async()=>{
  const a=await keyboardCameraSynth({hands:1});
  a.frame([4,17]);a.frame([4,17]);
  assert.deepEqual(a.activePitches(),[62]);
  for(let i=0;i<15;i++){a.step(100);a.video(webcamImage([4,17]),1+i/10,{captureTime:0});}
  assert.equal(a.camera.track.stops,0);assert.deepEqual(a.activePitches(),[]);
  for(let i=15;i<31;i++){a.step(100);a.video(webcamImage([4,17]),1+i/10,{captureTime:0});}
  assert.equal(a.camera.track.stops,1);assert.match(a.e.webCameraStatus.textContent,/stopped sending video/);
});

test("A playback rejection from a stopped capture cannot affect the next camera",async()=>{
  let rejectPlayback,requests=0;
  const cameras=[mockCamera(),mockCamera()],api=musicAPI();
  const a=setup("granted",fullManifest,true,true,false,new Map(),true,
    {getUserMedia:async()=>cameras[requests++].stream},{...api,solo:true});
  const e=a.elements;
  e.webCameraVideo.play=()=>new Promise((_,reject)=>{rejectPlayback=reject;});
  await e.webCameraStart.emit("click");e.webCameraStop.emit("click");
  e.webCameraVideo.play=async()=>{};await e.webCameraStart.emit("click");rejectPlayback(Error("old capture"));
  await Promise.resolve();assert.equal(e.webCameraVideo.srcObject,cameras[1].stream);
  assert.equal(cameras[1].track.stops,0);a.window.emit("pagehide");assert.equal(cameras[1].track.stops,1);
});

test("Blocked playback makes the local start action available without a second capture request",async()=>{
  const a=webcamPlayer({solo:true});
  a.e.webCameraVideo.play=async()=>{throw Error("blocked");};
  await a.e.webCameraStart.emit("click");
  assert.match(a.e.webCameraStatus.textContent,/playback could not start.*Start Webcam Music/);
  assert.equal(a.e.wmStatus.textContent,"");assert.equal(a.e.webCameraStart.disabled,false);
  assert.equal(a.camera.track.stops,1);assert.equal(a.camera.requests,1);
});

test("Webcam MIDI synth can accept native hand-pose or keyboard input without acquiring the camera",async()=>{
  for (const solo of [true,false]) {
    const a=webcamPlayer({solo});
    const {e,api}=a;
    e.wmRole.value="synth";e.wmRole.emit("change");await e.wmFindInput.emit("click");
    e.wmInput.value="keys-A";e.wmInput.emit("change");e.wmInputPlay.emit("click");
    assert.equal(a.camera.requests,0);assert.equal(e.webCameraStart.disabled,true);
    await e.webCameraStart.emit("click");assert.equal(a.camera.requests,0);
    api.k2.emit("midimessage",{data:[0x90,48,100]});assert.equal(api.notes.length,0);
    api.k1.emit("midimessage",{data:[0x90,60,100]});assert.equal(api.notes.length,1);
    api.k1.state="disconnected";api.io.emit("statechange");
    assert.ok(api.notes[0].stopped);assert.ok(api.contexts[0].closed);assert.equal(a.camera.requests,0);
    assert.match(e.wmInputStatus.textContent,/select another MIDI input/i);
    e.wmInput.value="keys-B";e.wmInput.emit("change");e.wmInputPlay.emit("click");
    api.k2.emit("midimessage",{data:[0x90,65,100]});assert.ok(api.notes.length > 1);
    assert.equal(a.camera.requests,0);e.wmInputPlay.emit("click");
    assert.ok((a.socket?.frames||[]).every(f=>f.kind==="heartbeat"));assert.equal(api.messages.length,0);
  }
});
test("Webcam keyboard wheel and CC1 vibrato follow their channel and leave camera voices in tune",async()=>{
  const a=webcamPlayer({solo:true}), {e,api}=a;
  await e.wmFindInput.emit("click");e.wmInput.value="keys-B";
  await a.arm("synth");a.frame([3,5]);a.frame([3,5]);
  const midi=(...data)=>api.k2.emit("midimessage",{data});
  midi(0x90,60,90);midi(0x91,64,90);midi(0xe1,127,127);midi(0xb1,1,127);
  const [hand,first,second,lfo]=api.notes;
  assert.equal(first.detune.value,0);assert.equal(first.detune.target,undefined);assert.equal(hand.detune.target,undefined);
  assert.equal(second.detune.target,200);assert.equal(lfo.frequency.value,5.5);assert.equal(second.detune.source.gain.target,45);
  midi(0x91,65,90);const next=api.notes.at(-1);assert.equal(next.detune.value,200);assert.equal(next.detune.source,second.detune.source);
  midi(0xe1,0,0);assert.equal(second.detune.target,-200);
  midi(0xb1,121,0);assert.equal(second.detune.target,0);assert.equal(second.detune.source.gain.target,0);assert.ok(!hand.stopped);
  api.k2.state="disconnected";api.io.emit("statechange");assert.ok(lfo.stopped);assert.ok(!hand.stopped);
  assert.match(e.wmInputStatus.textContent,/camera session stays active/i);
  e.webCameraStop.emit("click");assert.ok(hand.stopped);
});

for (const event of ["ended","mute"]) {
  test("Webcam Music camera "+event+" gives route-specific recovery and isolates the second player",async()=>{
    const solo=webcamPlayer({solo:true}), jam=webcamPlayer(), peer=webcamPlayer();
    await solo.e.wmFindInput.emit("click");
    solo.e.wmInput.value="keys-B";
    await solo.arm("synth");await jam.arm("notes");await peer.arm("notes");
    for(const player of [solo,jam,peer]){player.frame([4,8]);player.frame([4,8]);}
    for(const data of [[0x90,60,95],[0xb0,64,127],[0xe0,127,127],[0xb0,1,80],[0x80,60,0]]) {
      solo.api.k2.emit("midimessage",{data});
    }
    const held=peer.socket.frames.at(-1).mask;
    assert.ok(held>0);assert.ok(solo.api.notes.some(note=>!note.stopped));
    for(const player of [solo,jam])player.camera.track.events.get(event)();
    assert.ok(solo.api.contexts[0].closed);assert.ok(solo.api.notes.every(note=>note.stopped));
    assert.match(solo.e.webCameraStatus.textContent,/Start explicitly again/);
    assert.equal(solo.e.webCameraStart.disabled,false);
    assert.match(jam.e.status.textContent,/MIDI release unconfirmed.*new invitation/);
    assert.equal(peer.camera.track.stops,0);assert.equal(peer.socket.frames.at(-1).mask,held);
  });
}

async function keyboardCameraSynth({hands=2,inputOnly=false,tone="flute"}={}) {
  const a=webcamPlayer({solo:true});
  await a.e.wmFindInput.emit("click");
  a.e.wmInput.value="keys-A";a.e.wmInput.emit("change");
  a.e.wmTone.value=tone;
  if(inputOnly) a.e.wmInputPlay.emit("click");
  else await a.arm("synth",hands);
  a.key=(status,n,value)=>a.api.k1.emit("midimessage",{data:[status,n,value]});
  a.activePitches=()=>a.api.notes.filter(osc=>!osc.stopped).map(osc=>
    Math.round(69+12*Math.log2(osc.frequency.value/440))).sort((a,b)=>a-b);
  return a;
}

for(const hands of [1,2]) {
  test("Webcam polyphony reserves "+hands+" sounding hand zones during a full keyboard chord",async()=>{
    const a=await keyboardCameraSynth({hands});
    for(let n=36;n<54;n++)a.key(0x90,n,88);
    const markers=hands===1?[[4,17]]:[[4,17],[24,3]];
    a.frame(...markers);a.frame(...markers);
    const keys=Array.from({length:18-hands},(_,i)=>36+i);
    assert.deepEqual(a.activePitches(),keys.concat(hands===1?[62]:[62,74]));
    assert.equal(a.e.wmHandNotes.textContent,hands===1?"Hand · D4":"Left · D4   Right · D5");
    assert.equal(a.api.messages.length,0);
    if(hands===2){
      a.frame(markers[1]);assert.deepEqual(a.activePitches(),keys.concat([74]));
      assert.equal(a.e.wmHandNotes.textContent,"Left · —   Right · D5");
    }
    a.frame();assert.deepEqual(a.activePitches(),keys);
    assert.equal(a.e.wmHandNotes.textContent,"");
    a.e.webCameraStop.emit("click");assert.deepEqual(a.activePitches(),[]);
  });
}

test("Webcam polyphony keeps 18 keyboard-only notes and never plays a previously refused onset later",async()=>{
  const a=await keyboardCameraSynth({inputOnly:true});
  for(let n=40;n<58;n++)a.key(0x90,n,96);
  assert.equal(a.activePitches().length,18);
  a.key(0x90,90,90);assert.equal(a.activePitches().includes(90),false);
  assert.match(a.e.wmVoiceNotice.textContent,/18 keyboard voices/);
  a.key(0x80,40,0);
  assert.equal(a.activePitches().includes(90),false);
  assert.equal(a.e.wmVoiceNotice.textContent,"");
  a.key(0x90,90,90);assert.ok(a.activePitches().includes(90));
  assert.equal(a.camera.requests,0);
});

test("Webcam polyphony reuses the oldest pedal-held note on the requesting channel",async()=>{
  const a=await keyboardCameraSynth();
  for(let n=36;n<=50;n++)a.key(n===36?0x91:0x90,n,89);
  a.key(0x90,51,95);a.key(0xb1,64,127);a.key(0x81,36,0);
  a.key(0xb0,64,127);a.key(0x80,40,0);a.key(0x80,43,0);
  a.key(0x90,81,101);
  assert.ok(a.activePitches().includes(81));assert.ok(!a.activePitches().includes(40));
  for(const n of [36,41,43]) assert.ok(a.activePitches().includes(n));
  a.key(0x90,82,101);assert.ok(a.activePitches().includes(82));assert.ok(!a.activePitches().includes(43));
  a.key(0x90,83,101);assert.ok(!a.activePitches().includes(83));
  assert.match(a.e.wmVoiceNotice.textContent,/16 keyboard voices/);
  a.key(0xb0,64,0);assert.ok(a.activePitches().includes(36));assert.ok(a.activePitches().includes(81));
  a.key(0xb1,64,0);assert.ok(!a.activePitches().includes(36));assert.equal(a.e.wmVoiceNotice.textContent,"");
});

test("Webcam polyphony retriggers a sustained key without allocating an oscillator for every attack",async()=>{
  const a=await keyboardCameraSynth({inputOnly:true});
  a.key(0xb0,64,127);
  for(let i=0;i<512;i++){a.key(0x90,64,70+i%50);a.key(0x80,64,0);}
  assert.deepEqual(a.activePitches(),[64]);
  assert.equal(a.api.notes.length,1);
  a.key(0x90,64,100);a.key(0xb0,64,0);
  assert.deepEqual(a.activePitches(),[64]);
  a.key(0x80,64,0);assert.deepEqual(a.activePitches(),[]);
});

test("Webcam polyphony bounds fading audio nodes during fast MIDI staccato and disposes them on Stop",async()=>{
  const a=await keyboardCameraSynth({inputOnly:true});
  for(let i=0;i<256;i++){const n=36+i%48;a.key(0x90,n,90);a.key(0x80,n,0);}
  assert.deepEqual(a.activePitches(),[]);
  assert.ok(a.api.notes.filter(v=>!v.disconnected).length<=18);
  a.e.wmInputPlay.emit("click");
  assert.ok(a.api.notes.every(v=>v.disconnected));assert.ok(a.api.contexts[0].closed);
});

test("Webcam polyphony shows sounding bass octaves, preserves a held hand on keyboard unplug and clears on loss",async()=>{
  const a=await keyboardCameraSynth({tone:"bass"});
  a.frame([4,17],[24,3]);a.frame([4,17],[24,3]);
  assert.equal(a.e.wmHandNotes.textContent,"Left · D3   Right · D4");
  a.key(0x90,36,90);a.key(0xb0,64,127);a.key(0x80,36,0);
  a.api.k1.state="disconnected";a.api.io.emit("statechange");
  assert.deepEqual(a.activePitches(),[50,62]);
  assert.equal(a.e.wmHandNotes.textContent,"Left · D3   Right · D4");
  a.camera.track.events.get("ended")();
  assert.equal(a.e.wmHandNotes.textContent,"");assert.equal(a.e.wmVoiceNotice.textContent,"");
  assert.ok(a.api.contexts[0].closed);
});

test("Webcam polyphony reopens a full keyboard channel only when its own sustain can yield or a voice is free",async()=>{
  const a=await keyboardCameraSynth({inputOnly:true});
  for(let n=36;n<54;n++)a.key(n===36?0x91:0x90,n,89);
  a.key(0xb0,64,127);a.key(0xb1,64,127);a.key(0x90,72,95);
  assert.match(a.e.wmVoiceNotice.textContent,/18 keyboard voices/);
  a.key(0x81,36,0);a.key(0x91,65,90);
  assert.match(a.e.wmVoiceNotice.textContent,/18 keyboard voices/);
  a.key(0x80,40,0);
  assert.equal(a.e.wmVoiceNotice.textContent,"");assert.ok(!a.activePitches().includes(72));
  a.key(0x90,72,95);assert.ok(a.activePitches().includes(72));
  assert.ok(a.activePitches().includes(65));
});

async function pairedHandsFixture({manifest, load}={}) {
  const {createPairedGestureMapper}=await import("../Resources/gesture-player/music.mjs");
  let result={landmarks:[]}, closed=0, count=0, waiting=null, inferenceMS=0, captureAt=null;
  const detector={
    async detect(_video,time){
      captureAt=time;
      if(waiting)await waiting;
      if(inferenceMS)a.step(inferenceMS,false);
      return result;
    },
    close(){closed++;}
  };
  const music={createPairedGestureMapper,createPairedHandDetector(hands){
    count=hands;detector.ready=load ? Promise.resolve().then(()=>load(detector)) : Promise.resolve();return detector;
  }};
  const a=webcamPlayer({manifest,api:{...musicAPI(),pairedModules:{music}}});
  const frame=async()=>{a.frame();await new Promise(resolve=>setImmediate(resolve));};
  function show(height,pinched){
    if(height===null){result={landmarks:[]};return;}
    const points=Array.from({length:21},()=>({x:.4,y:1-height}));
    points[0].y+=.08;points[9].y-=.08;
    points[8].x += (pinched ? .1 : .6) * .24 / (4/3);
    result={landmarks:[points]};
  }
  return {a,show,frame,hold:promise=>{waiting=promise;},delay:ms=>{inferenceMS=ms;},captured:()=>captureAt,closed:()=>closed,count:()=>count};
}
test("Paired fresh capture cadence keeps a held pinch through ordinary inference time",async()=>{
  const {a,show,delay}=await pairedHandsFixture({manifest:{...fullManifest,piano:33,pedals:0}});
  await a.arm("notes",1);
  delay(80);
  let media=10;
  async function frame(){
    a.ack();a.step(40,false);a.video(webcamImage(),++media);
    await new Promise(resolve=>setImmediate(resolve));
    a.ack();a.step(0);a.ack();
  }
  show(.8,false);await frame();
  show(.8,true);await frame();
  const pitches=()=>a.socket.frames.filter(f=>f.kind==="pianoKeys").map(f=>f.mask);
  assert.equal(pitches().at(-1),32,"Inference time discarded the fresh open-to-pinch gesture");
  for(let i=0;i<6;i++)await frame();
  assert.equal(a.socket.closed,undefined);
  assert.ok(pitches().every(mask=>mask===32),"Inference time released a held pinch");
  a.e.webCameraStop.emit("click");a.ack();
  assert.equal(pitches().at(-1),0);
});
test("Paired repeated capture timestamps preserve the last gesture and expire it on schedule",async()=>{
  const {a,show,frame,captured}=await pairedHandsFixture({manifest:{...fullManifest,piano:33,pedals:0}});
  await a.arm("notes",1);
  show(.8,false);await frame();await frame();show(.8,true);await frame();await frame();
  const captureTime=captured();
  const pitches=()=>a.socket.frames.filter(f=>f.kind==="pianoKeys").map(f=>f.mask);
  assert.equal(pitches().at(-1),32);
  show(.8,false);a.ack();a.step(40);a.ack();a.video(webcamImage(),10,{captureTime});
  await new Promise(resolve=>setImmediate(resolve));a.ack();
  assert.equal(pitches().at(-1),32,"An already processed capture changed the current gesture");
  a.step(110);a.ack();
  assert.equal(a.socket.closed,undefined);
  assert.equal(pitches().at(-1),0,"Repeated capture renewed the deadline");
});
test("Paired hand landmarks pinch only authorized sparse keys and release on hand loss",async()=>{
  const {a,show,frame,closed,count}=await pairedHandsFixture({manifest:{...fullManifest,piano:33,pedals:0}});
  await a.arm("notes",1);assert.equal(count(),1);
  assert.equal(a.e.wmTrackingLabel.hidden,false);
  show(.8,true);await frame();await frame();assert.equal(a.socket.frames.filter(f=>f.kind==="pianoKeys"&&f.mask).length,0);
  show(.8,false);await frame();await frame();show(.8,true);await frame();await frame();
  assert.ok(a.socket.frames.some(f=>f.kind==="pianoKeys"&&f.mask===32));
  assert.match(a.e.wmStatus.textContent,/1 hand detected/);
  show(null);for(let i=0;i<4;i++)await frame();assert.equal(a.socket.frames.filter(f=>f.kind==="pianoKeys").at(-1).mask,0);
  a.e.webCameraStop.emit("click");assert.equal(closed(),1);
  assert.equal(a.camera.track.stops,1);
});
test("Paired held pinch survives one empty landmark result without sending a release or a second attack",async()=>{
  const {a,show,frame}=await pairedHandsFixture({manifest:{...fullManifest,piano:33,pedals:0}});
  await a.arm("notes",1);
  show(.8,false);await frame();await frame();
  show(.8,true);await frame();await frame();
  const sent=()=>a.socket.frames.filter(f=>f.kind==="pianoKeys").map(f=>f.mask);
  assert.equal(sent().at(-1),32);
  const before=sent().length;
  show(null);await frame();
  show(.8,true);await frame();
  assert.equal(sent().at(-1),32);
  assert.ok(sent().slice(before).every(mask=>mask===32),"Missing landmarks interrupted the host note");
  show(.8,false);await frame();await frame();
  assert.equal(sent().at(-1),0);
});
test("Paired landmark Helper drives only its mapped pedal and releases when the hand leaves",async()=>{
  const {a,show,frame}=await pairedHandsFixture({manifest:{...fullManifest,piano:0,pedals:4}});
  a.e.wmLane.value="2";await a.arm("helper",1);
  show(.65,false);await frame();await frame();
  assert.ok(a.socket.frames.some(f=>f.kind==="pedalboard"&&f.mask===4));
  show(null);await frame();await frame();assert.ok(a.socket.frames.some(f=>f.kind==="pedalboard"&&f.mask===0));
});
test("Stopping while the paired model is loading closes the late detector without acquiring a camera",async()=>{
  let finish;
  const started=new Promise(resolve=>{finish=resolve;});
  let release;
  const {a,closed}=await pairedHandsFixture({load:detector=>{
    finish();return new Promise(r=>{release=()=>r(detector);});
  }});
  const opening=a.e.webCameraStart.emit("click");
  await started;a.e.webCameraStop.emit("click");release();await opening;
  assert.equal(closed(),1);assert.equal(a.camera.requests,0);
  assert.equal(a.socket.frames.filter(f=>f.kind==="pianoKeys"&&f.mask).length,0);
});
test("A failed paired model names the explicit fallback without requesting a camera",async()=>{
  const {a}=await pairedHandsFixture({load:()=>{throw Error("model unavailable");}});
  await a.e.webCameraStart.emit("click");
  assert.equal(a.camera.requests,0);assert.match(a.e.webCameraStatus.textContent,/Background zones/);
  a.ack();a.step(50);a.ack();
  a.e.wmTracking.value="zones";a.e.wmTracking.emit("change");await a.arm("notes");
  assert.equal(a.camera.requests,1);
});

test("Paused landmark inference releases its last pitch while video and ACKs continue; a held pinch cannot retrigger",async()=>{
  const {a,show,frame,hold}=await pairedHandsFixture({manifest:{...fullManifest,piano:33,pedals:0}});
  await a.arm("notes",1);
  show(.8,false);await frame();await frame();show(.8,true);await frame();await frame();
  const playingEdges=()=>a.socket.frames.filter(f=>f.kind==="pianoKeys")
    .map(f=>f.mask).filter((mask,i,masks)=>mask && (!i || !masks[i-1])).length;
  assert.equal(playingEdges(),1);
  let resume;hold(new Promise(resolve=>{resume=resolve;}));
  for(let i=0;i<7;i++) await frame();
  assert.equal(a.socket.closed,undefined);
  assert.equal(a.socket.frames.filter(f=>f.kind==="pianoKeys").at(-1).mask,0);
  hold(null);resume();await new Promise(resolve=>setImmediate(resolve));
  await frame();await frame();
  assert.equal(playingEdges(),1);
  show(.8,false);await frame();await frame();show(.8,true);await frame();await frame();
  assert.equal(playingEdges(),2);
});
test("Paired landmark synth plays local voices without adding camera notes to the host transport",async()=>{
  const {a,show,frame,closed}=await pairedHandsFixture();
  await a.arm("synth",1);
  show(.5,false);await frame();await frame();show(.5,true);await frame();await frame();
  assert.ok(a.api.contexts[0]);assert.ok(a.api.notes.some(v=>!v.disconnected));
  assert.match(a.e.wmHandNotes.textContent,/Hand/);
  assert.ok(a.socket.frames.every(f=>f.kind==="heartbeat"));
  a.e.webCameraStop.emit("click");assert.equal(closed(),1);assert.ok(a.api.contexts[0].closed);
});

test("A drum player's instrument chooser offers taps and Air stick without starting motion or notes",()=>{
  const a=setup("granted",{...fullManifest,piano:0,pedals:0,touch:false,rotation:false,acceleration:false,tilt:false,airDrums:false,drums:255});
  const cards=a.elements.instrumentCards.children;
  assert.deepEqual(Array.from(cards,b=>b.getAttribute("data-mode")),["drums","stick"]);
  assert.equal(a.elements.playView.getAttribute("data-choosing"),"true");
  cards[1].emit("click");
  assert.equal(a.elements.playMode.value,"stick");
  assert.equal(a.elements.instrumentMenu.open,false);
  assert.equal(a.elements.playView.getAttribute("data-choosing"),"false");
  assert.equal(a.elements.airStickStart.disabled,false);
  assert.ok(!a.socket.frames.some(f=>f.mask>0));
  a.elements.combinedControls.emit("click");
  assert.equal(a.elements.playMode.value,"all");
  assert.equal(a.elements.playView.getAttribute("data-choosing"),"false");
});

test("Paired camera can link authorised effect boxes to the first hand and release them together",async()=>{
  const {a,show,frame}=await pairedHandsFixture({manifest:{...fullManifest,piano:0,pedals:7}});
  a.e.wmRole.value="helper";a.e.wmRole.emit("change");
  a.e.wmLane.value="0";a.e.wmLane.emit("change");
  assert.equal(a.e.wmLinkRow0.hidden,true);
  assert.equal(a.e.wmLinkRow2.hidden,false);
  assert.equal(a.e.wmLinkRow3.hidden,true);
  a.e.wmLink2.checked=true;
  await a.arm("helper",1);
  show(.7,false);await frame();await frame();
  const active=a.socket.frames.filter(f=>f.kind==="pedalboard"&&f.mask);
  assert.ok(active.length);
  assert.ok(active.every(f=>f.mask===5 && f.levels[0]===f.levels[2] && f.levels[1]===0));
  show(null);await frame();await frame();
  assert.equal(a.socket.frames.filter(f=>f.kind==="pedalboard").at(-1).mask,0);
});

// The current Mac bundle shares the local Air Drums detector. Its transport still
// owns the fixed-length note and ACK lane; a detector hit alone cannot bypass it.
function sharedAirStick(stored=new Map(),module=import('../Resources/gesture-player/drums.mjs')) {
  const a=setup('granted',{...touchOnly,touch:false,drums:3},false,true,false,stored,false,null,{airDrumModule:module});
  a.elements.playMode.value='stick';a.elements.playMode.emit('change');
  a.motion=(x,ms=0)=>{if(ms)a.step(ms);a.window.emit('devicemotion',{acceleration:{x,y:0,z:0}});};
  return a;
}

test('paired Air Stick shares saved sensitivity and response without activating the device',async()=>{
  const stored=new Map(),a=sharedAirStick(stored),e=a.elements;
  assert.equal(e.airStickSensitivity.value,'8');assert.equal(e.airStickResponse.value,'rebound');
  e.airStickSensitivity.value='6';e.airStickSensitivity.emit('change');
  e.airStickResponse.value='quiet';e.airStickResponse.emit('change');
  assert.deepEqual(JSON.parse(stored.get('tihulu.remote.air-stick.v1')),{version:1,threshold:6,response:'quiet'});
  assert.equal(a.socket.frames.length,0);assert.equal(a.window.events.has('devicemotion'),false);
  const reopened=sharedAirStick(stored);
  assert.equal(reopened.elements.airStickSensitivity.value,'6');assert.equal(reopened.elements.airStickResponse.value,'quiet');
  await a.elements.airStickStart.emit('click');
  assert.equal(e.airStickSensitivity.disabled,true);assert.equal(e.airStickResponse.disabled,true);
  e.airStickSensitivity.value='11';e.airStickSensitivity.emit('change');
  e.airStickResponse.value='rebound';e.airStickResponse.emit('change');
  assert.equal(e.airStickSensitivity.value,'6');assert.equal(e.airStickResponse.value,'quiet');
  a.motion(7);assert.equal(a.socket.frames.length,0,'A high initial sample cannot arm the instrument.');
  a.motion(0,5);a.motion(0,70);a.motion(7,5);
  assert.equal(a.socket.frames.at(-1).mask,1,'Soft sensitivity should accept a deliberate 7 m/s² stroke.');
  a.ack();a.step(67);assert.equal(a.socket.frames.at(-1).mask,0);a.ack();
  a.elements.airStickStop.emit('click');
  assert.equal(a.window.events.has('devicemotion'),false);
});

test('a stopped paired Air Stick cannot activate after its shared detector finishes loading',async()=>{
  let releaseModule;
  const module=new Promise(resolve=>{releaseModule=resolve;});
  const a=sharedAirStick(new Map(),module);
  const starting=a.elements.airStickStart.emit('click');
  await new Promise(resolve=>setImmediate(resolve));
  assert.match(a.elements.airStickStatus.textContent,/Preparing/);
  a.elements.airStickStop.emit('click');
  releaseModule(await import('../Resources/gesture-player/drums.mjs'));
  await starting;
  assert.equal(a.window.events.has('devicemotion'),false);
  assert.equal(a.socket.frames.length,0);assert.equal(a.elements.airStickStart.disabled,false);
});

test('shared Air Stick load failure leaves no motion listener, queued attack or disabled recovery button',async()=>{
  const a=sharedAirStick(new Map(),Promise.reject(new Error('Fixture asset unavailable')));
  await a.elements.airStickStart.emit('click');
  assert.match(a.elements.airStickStatus.textContent,/could not load/);
  assert.equal(a.window.events.has('devicemotion'),false);assert.equal(a.socket.frames.length,0);
  assert.equal(a.elements.airStickStart.disabled,false);
});

test('corrupt paired Air Stick settings do not become sensor thresholds',()=>{
  for(const record of [null,{}, {version:1,threshold:0,response:'rebound'}, {version:1,threshold:8,response:'invalid'}]){
    const a=sharedAirStick(new Map([['tihulu.remote.air-stick.v1',JSON.stringify(record)]]));
    assert.equal(a.elements.airStickSensitivity.value,'8');assert.equal(a.elements.airStickResponse.value,'rebound');
    assert.equal(a.socket.frames.length,0);
  }
});

test('paired rebound rolls need no repeated neutral dwell and preserve a separate bounded release for every strike',async()=>{
  const a=sharedAirStick();await a.elements.airStickStart.emit('click');
  a.motion(0);a.motion(0,70);a.motion(12,10);
  for(let n=0;n<6;n++){
    assert.equal(a.socket.frames.filter(f=>f.kind==='drumPads'&&f.mask===1).length,n+1);
    a.ack(13);a.motion(4,3);a.motion(-5,16);a.motion(-8,16);
    assert.equal(a.socket.frames.filter(f=>f.mask===1).length,n+1,'The return movement must stay silent.');
    a.motion(-4,16);a.motion(4,16);
    assert.equal(a.socket.frames.at(-1).mask,0,'Each fixed 80 ms pulse releases independently.');
    a.ack(13);
    if(n<5){a.motion(4,19);a.motion(12,48);}
  }
  assert.deepEqual(a.socket.frames.filter(f=>f.kind==='drumPads').map(f=>f.mask),Array.from({length:6},()=>[1,0]).flat());
  assert.equal(a.socket.closed,undefined);
  a.elements.airStickStop.emit('click');assert.equal(a.window.events.has('devicemotion'),false);
});

test('a rebound stroke inside the paired transport interval is consumed and never replayed when the interval clears',async()=>{
  const a=sharedAirStick();await a.elements.airStickStart.emit('click');
  a.motion(0);a.motion(0,70);a.motion(12,10);a.ack(13);
  a.motion(4,3);a.motion(-5,16);a.motion(-8,16);a.motion(-3.5,16);a.motion(4,16);
  assert.equal(a.socket.frames.at(-1).mask,0);a.ack(13);
  a.motion(12,7); // 100 ms after the first onset: valid local gesture, too early for paired transport.
  assert.match(a.elements.airStickStatus.textContent,/skipped/);
  a.motion(12,60);
  assert.deepEqual(a.socket.frames.filter(f=>f.kind==='drumPads').map(f=>f.mask),[1,0]);
  a.motion(-5,12);a.motion(-8,16);a.motion(4,32);a.motion(12,20);
  assert.equal(a.socket.frames.at(-1).mask,1,'A new measured rebound can sound after the paired interval.');
  a.elements.airStickStop.emit('click');a.ack();
  assert.equal(a.socket.frames.at(-1).mask,0,'Stop retains immediate release priority.');
});

test('shared Air Stick pad retargeting clears rebound history before sounding a new assigned pad',async()=>{
  const a=sharedAirStick();await a.elements.airStickStart.emit('click');
  a.motion(0);a.motion(0,70);a.motion(12,10);a.ack(13);
  a.motion(-5,19);a.motion(-8,16);a.motion(4,32);a.ack(13);
  a.elements.airStickPad.value='1';a.elements.airStickPad.emit('change');
  a.motion(12,67);assert.equal(a.socket.frames.filter(f=>f.mask===2).length,0);
  a.motion(0,5);a.motion(0,70);a.motion(12,5);
  assert.equal(a.socket.frames.at(-1).mask,2);
  a.elements.airStickStop.emit('click');a.ack();assert.equal(a.socket.frames.at(-1).mask,0);
});

for (const camera of [false,true]) {
  test("MIDI open failure explains the surviving session, camera="+camera,async()=>{
    const a=webcamPlayer({solo:true}), {e,api}=a;
    let rejectOpen;
    api.k1.open=()=>new Promise((_,reject)=>{rejectOpen=reject;});
    await e.wmFindInput.emit("click");
    e.wmInput.value="keys-A";e.wmInput.emit("change");
    if (camera) await a.arm("synth"); else e.wmInputPlay.emit("click");
    rejectOpen(Error("unavailable"));await Promise.resolve();
    assert.match(e.wmInputStatus.textContent,/MIDI input could not open/);
    if (camera) {
      assert.match(e.wmInputStatus.textContent,/Stop Webcam Music/);
      assert.equal(a.camera.track.stops,0);
      a.frame([3,5]);a.frame([3,5]);assert.ok(api.notes.length>0);
      e.webCameraStop.emit("click");
    } else {
      assert.match(e.wmInputStatus.textContent,/Select another MIDI input/);
      assert.ok(api.contexts[0].closed);assert.equal(a.camera.requests,0);
    }
  });
}
test("A retired MIDI open rejection leaves a replacement keyboard playing",async()=>{
  const a=webcamPlayer({solo:true}), {e,api}=a;
  let rejectOpen;
  api.k1.open=()=>new Promise((_,reject)=>{rejectOpen=reject;});
  await e.wmFindInput.emit("click");
  e.wmInput.value="keys-A";e.wmInput.emit("change");e.wmInputPlay.emit("click");
  e.wmInputPlay.emit("click");
  e.wmInput.value="keys-B";e.wmInput.emit("change");e.wmInputPlay.emit("click");
  const status=e.wmInputStatus.textContent;
  rejectOpen(Error("retired"));await Promise.resolve();
  api.k2.emit("midimessage",{data:[0x90,64,100]});
  assert.equal(e.wmInputStatus.textContent,status);assert.ok(api.notes.length>0);
  assert.equal(a.camera.requests,0);e.wmInputPlay.emit("click");
});
