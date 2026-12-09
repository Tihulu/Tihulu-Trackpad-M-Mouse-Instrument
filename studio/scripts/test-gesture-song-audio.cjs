const {test}=require("node:test");
const assert=require("node:assert/strict");
const {spawn}=require("node:child_process");
const http=require("node:http"),fs=require("node:fs"),os=require("node:os"),path=require("node:path");

async function rehearse() {
  const {createGestureOutput}=await import("./output.mjs");
  const {createSongDraft,songStyles,songChordDefinition,songChordPitches}=await import("./song-library.mjs");
  const rate=48000,frames=14400;
  const check=(condition,message)=>{if(!condition)throw Error(message);};
  async function render(pitches) {
    const offline=new OfflineAudioContext(1,frames,rate);
    const context={state:"running",sampleRate:rate,destination:offline.destination,
      get currentTime(){return offline.currentTime;},close:async()=>{},
      createGain:offline.createGain.bind(offline),createBiquadFilter:offline.createBiquadFilter.bind(offline),
      createOscillator:offline.createOscillator.bind(offline)};
    const output=await createGestureOutput({mode:"synth",tone:"sine",helper:null,audioFactory:()=>context});
    // Exercise the same atomic ownership merge used by camera + accompaniment.
    output.updateSources({camera:{pitches:pitches.slice(0,1)},"song:accompaniment":{pitches:pitches.slice(1)}});
    const rendered=await offline.startRendering();await output.close();return rendered.getChannelData(0);
  }
  function frequency(samples) {
    const crossings=[];
    for(let i=3361;i<12480;i++)if(samples[i-1]<0&&samples[i]>=0)
      crossings.push(i-samples[i]/(samples[i]-samples[i-1]));
    check(crossings.length>3,"A chord voice rendered silence or no stable tone");
    return (crossings.length-1)*rate/(crossings.at(-1)-crossings[0]);
  }
  const cache=new Map(),draft=createSongDraft();
  let chordCount=0,voiceCount=0,maxCentsError=0,maxSuperpositionError=0;
  for(const style of Object.keys(songStyles)) {
    draft.style=style;
    for(const bank of ["main","meyan"])for(let finger=1;finger<=5;finger++) {
      const pitches=songChordPitches(songChordDefinition(draft,bank,finger)),sum=new Float64Array(frames);
      for(const pitch of pitches) {
        if(!cache.has(pitch)) {
          const samples=await render([pitch]),measured=frequency(samples),expected=440*2**((pitch-69)/12);
          const error=Math.abs(1200*Math.log2(measured/expected));
          check(error<.1,"Rendered chord pitch differs from its authored cents: "+pitch+" / "+error);
          maxCentsError=Math.max(maxCentsError,error);cache.set(pitch,samples);
        }
        const samples=cache.get(pitch);
        for(let i=0;i<frames;i++)sum[i]+=samples[i];
        voiceCount++;
      }
      const combined=await render(pitches);
      let error=0;for(let i=0;i<frames;i++)error=Math.max(error,Math.abs(combined[i]-sum[i]));
      check(error<1e-5,"Chord voices changed or disappeared in the shared synth: "+style+"/"+bank+"/"+finger+" / "+error);
      maxSuperpositionError=Math.max(maxSuperpositionError,error);chordCount++;
    }
  }
  async function expressiveChord(pitches,reference=false) {
    const offline=new OfflineAudioContext(1,rate,rate),sources=[];
    const context={state:"running",sampleRate:rate,destination:offline.destination,
      get currentTime(){return offline.currentTime;},close:async()=>{},
      createGain:offline.createGain.bind(offline),createBiquadFilter:offline.createBiquadFilter.bind(offline),
      createOscillator(){const oscillator=offline.createOscillator();sources.push(oscillator);return oscillator;}};
    const levels={pitch:.75,vibrato:.5,modulation:.75,sustain:1},baselineDepth=7;
    const expectedBend=(Math.round(levels.pitch*16383)-8192)/8192*200;
    const expectedDepth=baselineDepth+40*Math.round(levels.vibrato*127)/127+42*Math.round(levels.modulation*127)/127;
    const expectedRate=5.3+4*Math.round(levels.vibrato*127)/127;
    const expectedFrequencies=pitches.map(pitch=>440*2**((pitch-69)/12));
    let output,release;
    function target(parameter,value,time) {
      if(parameter.cancelAndHoldAtTime)parameter.cancelAndHoldAtTime(time);else parameter.cancelScheduledValues(time);
      parameter.setTargetAtTime(value,time,.012);
    }
    if(reference) {
      // Independent Web Audio graph: tuned carriers + common bend + additive
      // rate/depth LFO. No product envelope/helper implementation is reused.
      const filter=context.createBiquadFilter(),mixer=context.createGain(),lfo=context.createOscillator(),depth=context.createGain();
      filter.type="lowpass";filter.Q.value=.7;filter.frequency.value=250*2**(64/127*6);
      mixer.gain.value=.085;filter.connect(mixer);mixer.connect(context.destination);
      lfo.frequency.value=5.3;depth.gain.value=baselineDepth;lfo.connect(depth);lfo.start();
      target(lfo.frequency,expectedRate,0);target(depth.gain,expectedDepth,0);
      const voices=expectedFrequencies.map(frequency=>{
        const oscillator=context.createOscillator(),amp=context.createGain();
        oscillator.type="sine";oscillator.frequency.value=frequency;oscillator.detune.value=expectedBend;
        amp.gain.value=0;amp.gain.setTargetAtTime(1,0,.004);
        depth.connect(oscillator.detune);oscillator.connect(amp);amp.connect(filter);oscillator.start();
        return {oscillator,amp};
      });
      release=()=>{
        const now=context.currentTime;target(lfo.frequency,5.3,now);target(depth.gain,baselineDepth,now);
        for(const {oscillator,amp} of voices){
          target(oscillator.detune,0,now);
          if(amp.gain.cancelAndHoldAtTime)amp.gain.cancelAndHoldAtTime(now);else amp.gain.cancelScheduledValues(now);
          amp.gain.setTargetAtTime(0,now,.005);oscillator.stop(now+.035);
        }
      };
    } else {
      output=await createGestureOutput({mode:"synth",tone:"sine",controllers:["pitch","vibrato","modulation","sustain"],
        synth:{vibratoDepth:baselineDepth},audioFactory:()=>context});
      output.updateControls(pitches,levels);
      release=()=>output.updateControls([],{pitch:.5,vibrato:0,modulation:0,sustain:0});
    }
    function checkCarriers() {
      const actual=sources.slice(1).map(oscillator=>oscillator.frequency.value);
      check(actual.length===expectedFrequencies.length && actual.every((value,i)=>value===Math.fround(expectedFrequencies[i])),
        "A combined helper changed a carrier's authored makam frequency");
    }
    checkCarriers();
    const lift=offline.suspend(.3).then(()=>{if(output)output.updateControls([],levels);checkCarriers();return offline.resume();});
    const pedalUp=offline.suspend(.65).then(()=>{release();checkCarriers();return offline.resume();});
    const buffer=await offline.startRendering();await Promise.all([lift,pedalUp]);await output?.close();
    return {samples:buffer.getChannelData(0),expectedFrequencies,expectedBend,expectedDepth,expectedRate};
  }
  const expressive=[];draft.style="western";
  for(const finger of [1,5]) {
    const chord=songChordDefinition(draft,"main",finger),pitches=songChordPitches(chord);
    const actual=await expressiveChord(pitches),expected=await expressiveChord(pitches,true);
    let error=0,held=0,released=0;
    for(let i=0;i<rate;i++)error=Math.max(error,Math.abs(actual.samples[i]-expected.samples[i]));
    for(let i=19200;i<24000;i++)held+=actual.samples[i]**2;
    for(let i=40800;i<45600;i++)released+=actual.samples[i]**2;
    const heldRMS=Math.sqrt(held/4800),releasedRMS=Math.sqrt(released/4800);
    check(error<1e-5,chord.name+" lost additive tuning/bend/vibrato behavior: "+error);
    check(heldRMS>.005,chord.name+" did not sustain after gesture release");
    check(releasedRMS===0,chord.name+" did not release after pedal-up");
    expressive.push({chord:chord.name,voices:pitches.length,baseHz:actual.expectedFrequencies,
      bendCents:actual.expectedBend,vibratoDepthCents:actual.expectedDepth,vibratoRateHz:actual.expectedRate,
      maxWaveformError:error,heldRMS,releasedRMS});
  }
  return {chordCount,voiceCount,distinctPitches:cache.size,maxCentsError,maxSuperpositionError,expressive};
}

test("all authored chords and expressive Gm/D7 render exact tuning, additive bend/vibrato and scoped sustain",async()=>{
  const directory=fs.mkdtempSync(path.join(os.tmpdir(),"tihulu-song-audio-"));
  let server,browser,timer;
  try {
    const source=path.join(__dirname,"../Resources/gesture-player");
    let finish,fail;
    const completion=new Promise((resolve,reject)=>{finish=resolve;fail=reject;});
    const fixture='<!doctype html><script type="module">('+rehearse+')().then(measurement=>fetch("/result",{method:"POST",body:JSON.stringify({result:"pass",measurement})}),error=>fetch("/result",{method:"POST",body:JSON.stringify({result:error.stack})}));</script>';
    server=http.createServer((request,response)=>{
      if(request.method==="POST" && request.url==="/result") {
        let body="";request.setEncoding("utf8");request.on("data",chunk=>{body+=chunk;});
        request.on("end",()=>{response.end("ok");try{finish(JSON.parse(body));}catch(error){fail(error);}});return;
      }
      if(request.url==="/fixture.html"){response.setHeader("Content-Type","text/html");response.end(fixture);return;}
      const name=request.url?.slice(1);
      if(!name || !/^[a-zA-Z0-9._-]+\.m?js$/.test(name) || !fs.existsSync(path.join(source,name))) {
        response.writeHead(404).end();return;
      }
      response.setHeader("Content-Type","text/javascript");response.end(fs.readFileSync(path.join(source,name)));
    });
    await new Promise((resolve,reject)=>{server.once("error",reject);server.listen(0,"127.0.0.1",resolve);});
    const binary=[process.env.CHROME_BIN,"/usr/bin/google-chrome","/usr/bin/chromium","/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"].find(value=>value&&fs.existsSync(value));
    assert.ok(binary,"A Chrome or Chromium executable is required.");
    const args=["--headless","--disable-gpu","--disable-dev-shm-usage","--no-first-run","--disable-background-networking","--remote-debugging-pipe",
      "--autoplay-policy=no-user-gesture-required","--user-data-dir="+path.join(directory,"profile"),
      "http://127.0.0.1:"+server.address().port+"/fixture.html"];
    if(process.getuid?.()===0||process.env.CHROME_NO_SANDBOX==="1")args.unshift("--no-sandbox");
    browser=spawn(binary,args,{stdio:["ignore","ignore","pipe","pipe","pipe"]});
    browser.stdio[3].on("error",()=>{});
    browser.stdio[4].resume();
    let diagnostic="";browser.stderr.setEncoding("utf8");browser.stderr.on("data",chunk=>{diagnostic=(diagnostic+chunk).slice(-20000);});
    browser.once("error",fail);browser.once("exit",(code,signal)=>fail(Error("Browser ended before song audio receipt "+(signal??code)+"\n"+diagnostic)));
    timer=setTimeout(()=>fail(Error("Timed out waiting for song audio receipt\n"+diagnostic)),20000);
    const result=await completion;assert.equal(result.result,"pass");console.log(JSON.stringify(result.measurement));
    assert.equal(result.measurement.chordCount,30);
  } finally {
    clearTimeout(timer);
    if(browser?.pid && browser.exitCode===null && browser.signalCode===null) {
      const exited=new Promise(resolve=>browser.once("exit",resolve));
      // Ask the browser to close its profile and children before removing the directory.
      browser.stdio[3].write(JSON.stringify({id:1,method:"Browser.close"})+"\0");
      const fallback=setTimeout(()=>browser.kill(),3000);
      await exited;
      clearTimeout(fallback);
    }
    if(server)await new Promise(resolve=>server.close(resolve));
    // Chrome can still flush its profile briefly after the main process exits.
    fs.rmSync(directory,{recursive:true,force:true,maxRetries:8,retryDelay:100});
  }
});
