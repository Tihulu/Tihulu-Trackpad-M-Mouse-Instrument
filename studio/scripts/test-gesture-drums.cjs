const {test} = require("node:test");
const assert = require("node:assert/strict");
const {execFileSync} = require("node:child_process");
const fs = require("node:fs"), os = require("node:os"), path = require("node:path");
const {pathToFileURL} = require("node:url");

async function rehearse(frame) {
  const win = frame.contentWindow, doc = frame.contentDocument;
  const get = id => doc.getElementById(id);
  const check = (condition, message) => { if (!condition) throw Error(message); };
  const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
  let context;
  win.AudioContext = class {
    constructor() { context=this; this.state="suspended"; this.currentTime=1; this.sampleRate=100; this.destination={}; this.sources=[]; }
    async resume() { this.state="running"; }
    async close() { this.state="closed"; }
    parameter() { return {value:0,setValueAtTime(){},exponentialRampToValueAtTime(){}}; }
    node() { return {connect(){},disconnect(){this.detached=true;}}; }
    createGain() { return {...this.node(),gain:this.parameter()}; }
    createBiquadFilter() { return {...this.node(),frequency:this.parameter()}; }
    createBuffer(channels,length) { return {getChannelData:()=>new Float32Array(length)}; }
    createOscillator() {
      const source={...this.node(),frequency:this.parameter(),start(){},stop(){}};
      this.sources.push(source); return source;
    }
    createBufferSource() { return this.createOscillator(); }
  };
  const pads=[...get("pads").children];
  check(pads.length===8 && pads.every(pad=>pad.disabled), "Pads sounded before audio activation");
  for (const [width,height] of [[320,568],[390,844],[768,1024],[1280,800]]) {
    frame.style.width=width+"px"; frame.style.height=height+"px";
    check(doc.documentElement.scrollWidth<=width, "Drum layout overflow at "+width);
    check(pads.every(pad=>pad.getBoundingClientRect().height>=44), "Touch target too small");
    const sound=get("enableSound").getBoundingClientRect();
    check(sound.top>=0 && sound.bottom<=height, "Enable sound unreachable");
  }
  get("enableSound").click(); await wait(20);
  check(context.sources.length===1 && pads.every(pad=>!pad.disabled), "Audio activation or test kick failed");
  for (const [index,pointerId] of [[0,1],[1,2]]) {
    pads[index].dispatchEvent(new win.PointerEvent("pointerdown",{bubbles:true,cancelable:true,pointerType:"touch",pointerId,button:0}));
    pads[index].dispatchEvent(new win.MouseEvent("click",{bubbles:true,detail:1}));
  }
  check(context.sources.length===4, "Multitouch or duplicate synthesized click failed");
  get("enableSound").focus();
  get("enableSound").dispatchEvent(new win.KeyboardEvent("keydown",{key:"a",bubbles:true}));
  check(context.sources.length===5, "Keyboard stopped working after clicking Enable sound");
  pads[2].click(); check(context.sources.length===6, "Accessible pad click failed");
  let time=0;
  Object.defineProperty(win.performance,"now",{value:()=>time});
  win.DeviceMotionEvent=class { static async requestPermission(){return "granted";} };
  get("startMotion").click(); await wait(20);
  const motion=(x,now)=>{
    time=now; const event=new win.Event("devicemotion");
    Object.defineProperty(event,"acceleration",{value:{x,y:0,z:0}}); win.dispatchEvent(event);
  };
  motion(0,0); motion(0,70); motion(12,80);
  check(context.sources.length===7 && get("motionStatus").textContent.includes("Strike played"), "Motion did not trigger local sound");
  motion(20,90); check(context.sources.length===7, "One movement double-triggered");
  get("strikePad").value="snare"; get("strikePad").dispatchEvent(new win.Event("change"));
  motion(20,100); check(context.sources.length===7, "Changing pad inherited armed strike");
  motion(0,110); motion(0,180); motion(12,190);
  check(context.sources.length===9, "Selected snare was not rendered");
  context.state="suspended"; await wait(250);
  check(get("soundStatus").textContent.includes("Audio paused") && pads.every(pad=>pad.disabled), "Audio suspension has no resume feedback");
  check(context.sources.every(source=>source.detached), "Suspension left delayed percussion voices");
  get("enableSound").click(); await wait(20);
  check(context.state==="running" && !pads[0].disabled, "Explicit audio resume failed");
  get("stopMotion").click();
  let grant;
  win.DeviceMotionEvent.requestPermission=()=>new Promise(resolve=>{grant=resolve;});
  get("startMotion").click(); get("stopMotion").click(); grant("granted"); await wait(20);
  check(get("motionStatus").textContent==="Motion off" && !get("startMotion").disabled, "Late permission restarted a stopped stick");
  get("stop").click();
  check(context.sources.every(source=>source.detached), "Stop left a percussion voice");
  context.state="suspended";
  let releaseAudio;
  context.resume=()=>new Promise(resolve=>{releaseAudio=resolve;});
  const held=context, previousHits=held.sources.length;
  get("enableSound").click(); await wait(20);
  check(!get("enableSound").disabled && !get("stop").disabled, "Pending browser resume disabled recovery controls");
  get("stop").click(); await wait(20);
  check(held.state==="closed" && !get("enableSound").disabled, "Stop could not close a pending audio context");
  releaseAudio(); await wait(20);
  check(held.sources.length===previousHits, "Cancelled audio activation played a late drum");
  get("enableSound").click(); await wait(20);
  check(context!==held && context.state==="running" && context.sources.length===1, "A cancelled activation blocked the next explicit start");
}

test("drum surface supports phone layout, touch, keyboard, motion, audio resume and cancelled permission", () => {
  const directory=fs.mkdtempSync(path.join(os.tmpdir(),"tihulu-drums-"));
  try {
    const source=path.join(__dirname,"../Resources/gesture-player");
    for (const name of ["drums.html","drums.css","camera-language.mjs","drums.mjs","drum-player.mjs",
      "performance-timers.mjs","drum-midi.mjs","pen-camera.mjs","pen-tracker.mjs","pen-shaft-vision.mjs","pen-color-shafts.mjs","pen-kit.mjs"])
      fs.copyFileSync(path.join(source,name),path.join(directory,name));
    const driver='const frame=document.querySelector("iframe"); frame.onload=()=>('+rehearse+')(frame).then(()=>document.body.dataset.result="pass",error=>document.body.dataset.result=error.message);';
    const file=path.join(directory,"fixture.html");
    fs.writeFileSync(file,'<!doctype html><body><iframe src="drums.html" allow="autoplay; accelerometer"></iframe><script>'+driver+'</script></body>');
    const executable=[process.env.CHROME_BIN,"/usr/bin/google-chrome","/usr/bin/chromium",
      "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"].find(value=>value && fs.existsSync(value));
    assert.ok(executable,"Chromium is required");
    const args=["--headless","--disable-gpu","--disable-dev-shm-usage","--no-first-run","--allow-file-access-from-files",
      "--autoplay-policy=no-user-gesture-required","--window-size=1400,1200","--force-device-scale-factor=1",
      "--virtual-time-budget=4000","--user-data-dir="+path.join(directory,"profile"),"--dump-dom",pathToFileURL(file).href];
    if (process.getuid?.()===0 || process.env.CHROME_NO_SANDBOX==="1") args.unshift("--no-sandbox");
    const dom=execFileSync(executable,args,{encoding:"utf8",stdio:["ignore","pipe","pipe"],timeout:20000});
    assert.equal(dom.match(/<body[^>]* data-result="([^"]+)"/)?.[1],"pass");
  } finally { fs.rmSync(directory,{recursive:true,force:true}); }
});
