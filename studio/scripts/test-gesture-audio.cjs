const {test} = require("node:test");
const assert = require("node:assert/strict");
const {spawn} = require("node:child_process");
const http = require("node:http");
const fs = require("node:fs"), os = require("node:os"), path = require("node:path");

async function rehearse(frame, scenario) {
  const win=frame.contentWindow, doc=frame.contentDocument;
  const get=id=>doc.getElementById(id);
  const check=(condition,message)=>{if(!condition)throw Error(message);};
  const tick=()=>new Promise(resolve=>setTimeout(resolve,10));
  if (scenario === "render") {
    const {createGestureOutput}=await import("./output.mjs");
    const offline=new OfflineAudioContext(1,48000,48000);
    const context={state:"running",destination:offline.destination,
      get currentTime(){return offline.currentTime;},close:async()=>{},
      createGain:offline.createGain.bind(offline),
      createBiquadFilter:offline.createBiquadFilter.bind(offline),
      createOscillator:offline.createOscillator.bind(offline)};
    const out=await createGestureOutput({mode:"synth",tone:"sine",helper:null,audioFactory:()=>context});
    const pitch=60+72/53; // Lowered-two-comma Ussak second degree.
    out.update([pitch]);
    const paused=offline.suspend(.5).then(()=>{out.silence();return offline.resume();});
    const rendered=await offline.startRendering();
    await paused;
    const samples=rendered.getChannelData(0);
    const rms=(a,b)=>Math.sqrt(samples.slice(a,b).reduce((sum,value)=>sum+value*value,0)/(b-a));
    const active=rms(4800,19200), silent=rms(33600,43200);
    const crossings=[];
    for(let i=4801;i<19200;i++)if(samples[i-1]<0&&samples[i]>=0)
      crossings.push(i-samples[i]/(samples[i]-samples[i-1]));
    const measured=(crossings.length-1)*48000/(crossings.at(-1)-crossings[0]);
    const expected=440*2**((pitch-69)/12);
    check(active>.01,"Standalone synth rendered silence");
    check(silent<1e-8,"Released camera note left an audio tail");
    check(Math.abs(1200*Math.log2(measured/expected))<.1,"Rendered makam pitch differs from its scale");
    document.body.dataset.measurement=JSON.stringify({rms:active,releasedRMS:silent,hz:measured,expectedHz:expected});
    await out.close();
    return;
  }

  const contexts=[];
  win.AudioContext=class extends win.EventTarget {
    constructor(){super();contexts.push(this);this.state="suspended";this.currentTime=1;this.destination={};this.oscillators=[];this.pending=[];this.allowed=false;}
    resume(){
      if(!this.allowed)return new Promise(resolve=>this.pending.push(resolve));
      this.state="running";this.dispatchEvent(new win.Event("statechange"));
      for(const resolve of this.pending.splice(0))resolve();
      return Promise.resolve();
    }
    async close(){this.state="closed";for(const resolve of this.pending.splice(0))resolve();}
    parameter(){return {value:0,setTargetAtTime(value){this.value=value;},cancelScheduledValues(){}};}
    node(){return {connect(){},disconnect(){}};}
    createGain(){return {...this.node(),gain:this.parameter()};}
    createBiquadFilter(){return {...this.node(),frequency:this.parameter(),Q:this.parameter()};}
    createOscillator(){const osc={...this.node(),frequency:this.parameter(),detune:this.parameter(),stops:0,start(){},stop(){this.stops++;}};this.oscillators.push(osc);return osc;}
  };
  get("testSound").click();await tick();
  const first=contexts[0];
  check(first && !get("resumeSound").hidden && !get("stop").disabled,"Blocked audio offers neither resume nor Stop");
  check(!get("synthReceipt").textContent && first.oscillators.length===1,"Blocked audio was reported as sounding");
  first.allowed=true;get("resumeSound").click();await tick();
  check(get("resumeSound").hidden && first.oscillators.length===2 && get("synthReceipt").textContent.includes("C4"),"Explicit sound activation did not play exactly one test note");
  first.state="interrupted";first.dispatchEvent(new win.Event("statechange"));
  check(!get("resumeSound").hidden && first.oscillators[1].stops===1,"Audio interruption left a delayed voice or no recovery control");
  get("stop").click();await tick();
  check(first.state==="closed" && !get("start").disabled,"Stop failed after audio interruption");

  let cameraRequests=0;
  const track=Object.assign(new win.EventTarget(),{label:"Audio fixture camera",muted:false,readyState:"live",stop(){this.readyState="ended";}});
  win.navigator.mediaDevices.getUserMedia=async()=>{cameraRequests++;return {getVideoTracks:()=>[track],getTracks:()=>[track]};};
  const video=get("video");
  Object.defineProperties(video,{srcObject:{value:null,writable:true},videoWidth:{value:640},videoHeight:{value:480},readyState:{value:4}});
  video.play=async()=>{};video.requestVideoFrameCallback=()=>1;video.cancelVideoFrameCallback=()=>{};
  video.getVideoPlaybackQuality=()=>({totalVideoFrames:0,droppedVideoFrames:0});
  get("start").click();await tick();
  check(cameraRequests===1 && !get("resumeSound").hidden && !get("stop").disabled,"Pending audio activation blocked the camera lifecycle");
  const last=contexts.at(-1);
  get("stop").click();await tick();
  check(last.state==="closed" && track.readyState==="ended" && !get("start").disabled,"Stop left pending audio or capture running");
}

for (const [scenario,title] of Object.entries({
  activation:"camera and test sound expose blocked audio, resume explicitly and clean up while resume is pending",
  render:"standalone synth renders an exact makam pitch and returns to silence without MIDI"
})) test(title,async()=>{
  const directory=fs.mkdtempSync(path.join(os.tmpdir(),"tihulu-audio-"));
  let server, browser, timer;
  try{
    const source=path.join(__dirname,"../Resources/gesture-player");
    for(const name of fs.readdirSync(source))if(/\.(html|css|mjs)$/.test(name))
      fs.copyFileSync(path.join(source,name),path.join(directory,name));
    fs.writeFileSync(path.join(directory,"standalone-tracker.mjs"),"export async function loadPlayerTracker(){return {detect(){return {landmarks:[]};},close(){}};}");
    const driver='const report=value=>fetch("/result",{method:"POST",body:JSON.stringify(value)});'+
      'const frame=document.querySelector("iframe");frame.onload=()=>('+rehearse+')(frame,'+JSON.stringify(scenario)+')'+
      '.then(()=>report({result:"pass",measurement:document.body.dataset.measurement}),error=>report({result:error.stack}));';
    const file=path.join(directory,"fixture.html");
    fs.writeFileSync(file,'<!doctype html><body><iframe src="index.html" allow="autoplay; camera"></iframe><script>'+driver+'</script></body>');
    const binary=[process.env.CHROME_BIN,"/usr/bin/google-chrome","/usr/bin/chromium","/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"].find(value=>value&&fs.existsSync(value));
    assert.ok(binary,"A Chrome or Chromium executable is required.");
    // OfflineAudioContext renders on another thread. Wait for its actual completion
    // receipt instead of ending the browser when a virtual-time budget is exhausted.
    let finish, fail;
    const completion=new Promise((resolve,reject)=>{finish=resolve;fail=reject;});
    const files=new Map(fs.readdirSync(directory).map(name=>["/"+name,path.join(directory,name)]));
    server=http.createServer((request,response)=>{
      if(request.method==="POST" && request.url==="/result"){
        let body="";
        request.setEncoding("utf8");
        request.on("data",chunk=>{body+=chunk;});
        request.on("end",()=>{
          response.end("ok");
          try{finish(JSON.parse(body));}catch(error){fail(error);}
        });
        return;
      }
      const source=files.get(request.url);
      if(!source){response.writeHead(404);response.end();return;}
      response.setHeader("Content-Type",source.endsWith(".css")?"text/css":source.endsWith(".mjs")?"text/javascript":"text/html");
      response.end(fs.readFileSync(source));
    });
    await new Promise((resolve,reject)=>{server.once("error",reject);server.listen(0,"127.0.0.1",resolve);});
    const args=["--headless","--disable-gpu","--disable-dev-shm-usage","--no-first-run","--disable-background-networking",
      "--autoplay-policy=no-user-gesture-required","--user-data-dir="+path.join(directory,"profile"),
      "http://127.0.0.1:"+server.address().port+"/fixture.html"];
    if(process.getuid?.()===0||process.env.CHROME_NO_SANDBOX==="1")args.unshift("--no-sandbox");
    browser=spawn(binary,args,{stdio:["ignore","ignore","pipe"]});
    let diagnostic="";
    browser.stderr.setEncoding("utf8");
    browser.stderr.on("data",chunk=>{diagnostic=(diagnostic+chunk).slice(-20000);});
    browser.once("error",fail);
    browser.once("exit",(code,signal)=>fail(Error("Browser ended before audio receipt "+(signal??code)+"\n"+diagnostic)));
    timer=setTimeout(()=>fail(Error("Timed out waiting for the browser audio receipt\n"+diagnostic)),20000);
    const result=await completion;
    assert.equal(result.result,"pass");
    if(result.measurement)console.log(result.measurement);
  }finally{
    clearTimeout(timer);
    if(browser && browser.exitCode===null && browser.signalCode===null){
      const exited=new Promise(resolve=>browser.once("exit",resolve));
      browser.kill();await exited;
    }
    if(server)await new Promise(resolve=>server.close(resolve));
    fs.rmSync(directory,{recursive:true,force:true});
  }
});
