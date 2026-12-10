const {gestureFixture, gestureFixtureFiles} = require('./gesture-fixture.cjs');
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
  if (scenario === "instruments") {
    const {createGestureOutput,handTones}=await import("./output.mjs");
    const rate=32000;
    // SymbTr 53-step C-sharp, E, G-sharp, deliberately not rounded MIDI.
    const pitches=[17,31,48].map(step=>57+12*step/53);
    const expected=pitches.map(pitch=>440*2**((pitch-69)/12));
    const rms=(data,from,to)=>{
      let sum=0;
      for (let i=from;i<to;i++) sum+=data[i]**2;
      return Math.sqrt(sum/(to-from));
    };
    function component(data,hz) {
      // Hann window separates the three fundamentals even when the instrument
      // has a short plucked envelope or an unpitched breath transient.
      const start=rate*.02, count=rate*.25;
      let real=0,imaginary=0;
      for (let i=0;i<count;i++) {
        const sample=data[start+i]*(1-Math.cos(2*Math.PI*i/count));
        const phase=2*Math.PI*i*hz/rate;
        real+=sample*Math.cos(phase);imaginary+=sample*Math.sin(phase);
      }
      return 2*Math.hypot(real,imaginary)/count;
    }
    const results={};
    for (const {id} of handTones) {
      const offline=new OfflineAudioContext(1,rate,rate);
      const context={state:"running",sampleRate:rate,destination:offline.destination,
        get currentTime(){return offline.currentTime;},close:async()=>{}};
      for (const method of ["createGain","createBiquadFilter","createOscillator","createPeriodicWave","createBuffer","createBufferSource"])
        context[method]=offline[method].bind(offline);
      const out=await createGestureOutput({mode:"synth",tone:id,helper:null,audioFactory:()=>context});
      out.update(pitches);
      const paused=offline.suspend(.72).then(()=>{out.silence();return offline.resume();});
      const buffer=await offline.startRendering();
      await paused;await out.close();
      const data=buffer.getChannelData(0);
      const attack=rms(data,320,3200),body=rms(data,16000,20800);
      const components=expected.map(hz=>component(data,hz));
      const silent=rms(data,27200,32000);
      check(data.every(value=>Number.isFinite(value)&&Math.abs(value)<1),id+" clipped or became non-finite");
      check(Math.min(...components)>.00025,id+" lost a member of the tuned chord: "+components);
      check(silent<1e-7,id+" continued after panic: "+silent);
      results[id]={attack,body,weakest:Math.min(...components)};
    }
    check(results.oud.attack>results.oud.body*2,"Oud did not decay like a plucked string");
    check(results.ney.body>results.ney.attack,"Ney did not sustain after its breath attack");
    check(results["warm-pad"].body>results["warm-pad"].attack*1.5,"Pad did not swell in");
    document.body.dataset.measurement=JSON.stringify({tones:handTones.length,expected,
      weakestPartial:Math.min(...Object.values(results).map(x=>x.weakest)),oud:results.oud,ney:results.ney});
    return;
  }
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

  if (scenario === "synth") {
    const {createGestureOutput}=await import("./output.mjs");
    const rate=48000;
    function offlineContext(seconds) {
      const offline=new OfflineAudioContext(1,Math.round(seconds*rate),rate);
      const context={state:"running",sampleRate:rate,destination:offline.destination,
        get currentTime(){return offline.currentTime;},close:async()=>{},
        createGain:offline.createGain.bind(offline),createBiquadFilter:offline.createBiquadFilter.bind(offline),
        createOscillator:offline.createOscillator.bind(offline),createDelay:offline.createDelay.bind(offline),
        createDynamicsCompressor:offline.createDynamicsCompressor.bind(offline)};
      return {offline,context};
    }
    async function render(settings={},events=[],pitches=[69],seconds=1.2) {
      const {offline,context}=offlineContext(seconds);
      const out=await createGestureOutput({mode:"synth",tone:"sine",helper:null,synth:settings,audioFactory:()=>context});
      out.update(pitches);
      const pending=events.map(([at,action])=>offline.suspend(at).then(async()=>{await action(out);return offline.resume();}));
      const buffer=await offline.startRendering();await Promise.all(pending);await out.close();
      return buffer.getChannelData(0);
    }
    const rms=(samples,a,b)=>{
      const from=Math.round(a*rate),to=Math.round(b*rate);
      let sum=0;for(let i=from;i<to;i++)sum+=samples[i]*samples[i];
      return Math.sqrt(sum/(to-from));
    };
    // Independent reference for the shipped pre-control signal path and envelope.
    const legacy=await (async()=>{
      const {offline,context}=offlineContext(1.2);
      const osc=context.createOscillator(),amp=context.createGain(),filter=context.createBiquadFilter(),mixer=context.createGain();
      const vibrato=context.createOscillator(),depth=context.createGain();
      vibrato.frequency.value=5.3;depth.gain.value=0;vibrato.connect(depth);depth.connect(osc.detune);vibrato.start();
      osc.type="sine";osc.frequency.value=440;amp.gain.value=0;amp.gain.setTargetAtTime(1,0,.004);
      filter.type="lowpass";filter.Q.value=.7;filter.frequency.value=250*2**(64/127*6);mixer.gain.value=.085;
      osc.connect(amp);amp.connect(filter);filter.connect(mixer);mixer.connect(context.destination);osc.start();
      const paused=offline.suspend(.5).then(()=>{
        const now=context.currentTime;amp.gain.cancelScheduledValues(now);amp.gain.setTargetAtTime(0,now,.005);
        osc.stop(now+.035);return offline.resume();
      });
      const buffer=await offline.startRendering();await paused;return buffer.getChannelData(0);
    })();
    const defaults=await render({},[[.5,out=>out.silence()]]);
    let defaultError=0;for(let i=0;i<legacy.length;i++)defaultError=Math.max(defaultError,Math.abs(legacy[i]-defaults[i]));
    check(defaultError<1e-8,"Default synth changed the previously shipped waveform: "+defaultError);

    const envelope=await render({attack:.15,decay:.12,sustain:.2,release:.5},[[.5,out=>out.update([])]]);
    const envelopeLevels={early:rms(envelope,0,.01),peak:rms(envelope,.1,.14),sustain:rms(envelope,.35,.45),
      release:rms(envelope,.55,.6),ended:rms(envelope,1.05,1.15)};
    check(envelopeLevels.early<envelopeLevels.peak*.3,"Attack control did not soften the onset");
    check(envelopeLevels.sustain<envelopeLevels.peak*.35 && envelopeLevels.sustain>envelopeLevels.peak*.15,
      "Decay/sustain did not reach the selected held level");
    check(envelopeLevels.release>1e-4 && envelopeLevels.ended<1e-8,"Release control did not finish in silence");

    const open=await render({cutoff:8000},[],[81]),closed=await render({cutoff:100},[],[81]);
    const filterRatio=rms(closed,.1,.4)/rms(open,.1,.4);
    check(filterRatio<.05,"Filter cutoff did not attenuate the selected frequency");
    const band=await render({filterType:"bandpass",cutoff:880,resonance:5},[],[81]);
    const bandAway=await render({filterType:"bandpass",cutoff:100,resonance:5},[],[81]);
    check(rms(band,.1,.4)>rms(bandAway,.1,.4)*10,"Bandpass/resonance did not select its frequency band");

    const vibrato=await render({vibratoDepth:60,vibratoRate:4});
    const crossings=[];
    for(let i=7201;i<45600;i++)if(vibrato[i-1]<0&&vibrato[i]>=0)
      crossings.push(i-vibrato[i]/(vibrato[i]-vibrato[i-1]));
    const cents=crossings.slice(1).map((value,i)=>1200*Math.log2(rate/(value-crossings[i])/440));
    const vibratoRange=[Math.min(...cents),Math.max(...cents)];
    check(vibratoRange[0]<-45 && vibratoRange[1]>45,"Vibrato rate/depth did not modulate the rendered pitch");

    const echo=await render({attack:0,release:.01,delayMix:1,delayTime:.12,delayFeedback:.5},
      [[.04,out=>out.update([])],[.45,out=>out.silence()]],[69],.8);
    const delayLevels={before:rms(echo,.01,.08),first:rms(echo,.13,.145),second:rms(echo,.25,.265),
      stopped:rms(echo,.55,.75)};
    check(delayLevels.before<1e-8 && delayLevels.first>.01,"Delay time/mix did not produce the first echo");
    check(delayLevels.second/delayLevels.first>.45 && delayLevels.second/delayLevels.first<.55,
      "Delay feedback did not decay at the selected level");
    check(delayLevels.stopped<1e-8,"Panic left a queued delay tail");
    const emptyAfterPanic=await render({delayMix:1,delayTime:.1,delayFeedback:.5},
      [[.3,out=>out.silence()],[.31,out=>out.update([])]],[69],.8);
    const emptyFrameRMS=rms(emptyAfterPanic,.415,.43);
    check(emptyFrameRMS===0,"An empty camera frame replayed the panic fade through a new delay");
    const afterPanic=await render({delayMix:1,delayTime:.1,delayFeedback:.5},
      [[.3,out=>out.silence()],[.31,out=>out.update([76.5])]],[69],.8);
    const freshOnly=await render({delayMix:1,delayTime:.1,delayFeedback:.5},
      [[.31,out=>out.update([76.5])]],[],.8);
    let freshError=0;
    for(let i=19200;i<36000;i++)freshError=Math.max(freshError,Math.abs(afterPanic[i]-freshOnly[i]));
    check(freshError<1e-8,"A fresh gesture replayed a retired voice or filter tail: "+freshError);
    const stopped=await render({release:4,delayMix:1,delayFeedback:.85,delayTime:.1,compressorRatio:12},
      [[.3,out=>out.close()]],[69],.8);
    const stoppedRMS=rms(stopped,.4,.75);
    check(rms(stopped,.15,.25)>1e-4 && stoppedRMS===0,"Stop left sound from a long release or effects graph");

    const chord=Array.from({length:12},(_,i)=>69+i*.001);
    const uncompressed=await render({},[],chord),compressed=await render({compressorRatio:12,compressorThreshold:-30,
      compressorAttack:.003,compressorRelease:.05},[],chord);
    const compressionRatio=rms(compressed,.1,.4)/rms(uncompressed,.1,.4);
    check(compressionRatio>.01 && compressionRatio<.8,"Compressor did not control a loud owned chord: "+compressionRatio);
    document.body.dataset.measurement=JSON.stringify({defaultError,envelope:envelopeLevels,filterRatio,
      vibratoRange,delay:delayLevels,emptyFrameRMS,freshError,stoppedRMS,compressionRatio});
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
  render:"standalone synth renders an exact makam pitch and returns to silence without MIDI",
  instruments:"every Hand Studio instrument renders a tuned three-note chord and goes quiet on panic",
  synth:"ADSR, filter, vibrato, delay and compressor render audible controls while defaults and panic remain exact"
})) test(title,async()=>{
  const {root, directory} = gestureFixture("tihulu-audio-");
  let server, browser, timer;
  try{
    const source=path.join(__dirname,"../Resources/gesture-player");
    for(const name of fs.readdirSync(source))if(/\.(html|css|m?js)$/.test(name))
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
    const files=gestureFixtureFiles(root);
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
      response.setHeader("Content-Type",source.endsWith(".css")?"text/css":/\.(?:mjs|js)$/.test(source)?"text/javascript":"text/html");
      response.end(fs.readFileSync(source));
    });
    await new Promise((resolve,reject)=>{server.once("error",reject);server.listen(0,"127.0.0.1",resolve);});
    const args=["--headless","--disable-gpu","--disable-dev-shm-usage","--no-first-run","--disable-background-networking",
      "--autoplay-policy=no-user-gesture-required","--user-data-dir="+path.join(directory,"profile"),
      "http://127.0.0.1:"+server.address().port+"/gesture/fixture.html"];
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
    // Chromium helpers can finish their last profile write after the main process exits.
    fs.rmSync(root,{recursive:true,force:true,maxRetries:5,retryDelay:100});
  }
});
