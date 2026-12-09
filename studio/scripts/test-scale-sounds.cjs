// SPDX-License-Identifier: AGPL-3.0-or-later
// node --test studio/scripts/test-scale-sounds.cjs
// SCALE_STUDIO_URL=https://host/scale-piano/ verifies the same published modules.
// CHROME_BIN or PEN_CHROME_BIN selects the browser; no WebDriver package is needed.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),http=require('node:http'),os=require('node:os'),path=require('node:path');
const {launchChrome}=require('./test-gesture-pen-camera.cjs');
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));

async function localPiano(){
  const root=path.resolve(__dirname,'../Resources');
  const server=http.createServer((request,response)=>{
    const name=decodeURIComponent(new URL(request.url,'http://localhost').pathname);
    const file=path.resolve(root,'.'+name);
    if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){
      response.writeHead(404).end();return;
    }
    response.setHeader('Cache-Control','no-store');
    response.setHeader('Content-Type',({'.js':'text/javascript','.mjs':'text/javascript','.flac':'audio/flac',
      '.html':'text/html','.css':'text/css','.json':'application/json'})[path.extname(file)]||'application/octet-stream');
    fs.createReadStream(file).pipe(response);
  });
  await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
  // Loading a module as a document leaves the UI inert, while imports still use
  // precisely the relative resource paths used by every embedded piano page.
  return {server,url:'http://127.0.0.1:'+server.address().port+'/scale-piano/engine.js'};
}

async function renderCatalog(){
  const {PianoEngine,PIANO_PRESETS}=await import('./engine.js');
  const rate=32000,pitch=60.25,fundamental=440*2**((pitch-69)/12);
  const offline=(seconds,sampleRate=rate)=>{
    const context=new OfflineAudioContext(1,Math.ceil(seconds*sampleRate),sampleRate);
    Object.defineProperty(context,'state',{get:()=>'running'});return context;
  };
  function rms(data,start,end,sampleRate=rate){
    let sum=0;const first=Math.floor(start*sampleRate),last=Math.floor(end*sampleRate);
    for(let i=first;i<last;i++)sum+=data[i]**2;return Math.sqrt(sum/(last-first));
  }
  function amplitude(data,start,end,hz){
    const first=Math.floor(start*rate),length=Math.floor((end-start)*rate);
    const coefficient=2*Math.cos(2*Math.PI*hz/rate);
    let previous=0,before=0;
    for(let i=0;i<length;i++){
      const value=data[first+i]*(.5-.5*Math.cos(2*Math.PI*i/(length-1)))+coefficient*previous-before;
      before=previous;previous=value;
    }
    return 4*Math.sqrt(Math.max(0,previous**2+before**2-coefficient*previous*before))/length;
  }
  function pitchError(data,start,end){
    const scores=[];
    for(let cents=-30;cents<=30;cents+=1.5)scores.push(amplitude(data,start,end,fundamental*2**(cents/1200)));
    let best=0;for(let i=1;i<scores.length;i++)if(scores[i]>scores[best])best=i;
    const [a,b,c]=scores.slice(Math.max(0,best-1),best+2);
    const delta=best>0&&best<scores.length-1 ? .5*(a-c)/(a-2*b+c) : 0;
    return -30+1.5*(best+delta);
  }
  const records=[],buffers=new Map();
  for(const sound of PIANO_PRESETS){
    const context=offline(8),status=[];
    const engine=new PianoEngine({createContext:()=>context,onStatus:text=>status.push(text)});
    engine.configure({preset:sound.id});await engine.startAudio();
    if(sound.kind==='sample')await engine.preloadSamples();
    engine.noteOn('catalog',pitch,110);
    const data=(await context.startRendering()).getChannelData(0);
    let peak=0,finite=true;for(const value of data){finite=finite&&Number.isFinite(value);peak=Math.max(peak,Math.abs(value));}
    const early=rms(data,.08,.23),body=rms(data,1.8,2.4),late=rms(data,6.6,7.2);
    // Measure quick damping while it is audible, and sustained voices after
    // their attack. This is measured PCM, not a reconstruction of preset fields.
    const window=sound.id==='muted-guitar'?[.04,.18]:[.30,.65];
    const cents=pitchError(data,...window);
    records.push({id:sound.id,peak,finite,early,body,late,cents,status});buffers.set(sound.id,data);
  }
  const ratio=(id,mode,start=.3,end=.65)=>{
    const data=buffers.get(id);return amplitude(data,start,end,fundamental*mode)/amplitude(data,start,end,fundamental);
  };
  const spectra={
    clarinetOdd:ratio('clarinet',3)/ratio('clarinet',2),
    fluteSecond:ratio('flute',2),violinSecond:ratio('violin',2),
    oboeThird:ratio('oboe',3),fluteThird:ratio('flute',3),
    bassAttackSixth:ratio('finger-bass',6,.06,.18),bassBodySixth:ratio('finger-bass',6,.70,.90),
    celestaMode:ratio('celesta',2.75),celestaInteger:ratio('celesta',3),
    glockMode:ratio('glockenspiel',2.76),glockInteger:ratio('glockenspiel',3),
    bellMode:ratio('tubular-bell',2.76),bellInteger:ratio('tubular-bell',3),
    vibraphoneMode:ratio('vibraphone',3.98,.2,.9),marimbaMode:ratio('marimba',10.05,.2,.9),
    padAttack:rms(buffers.get('glass-pad'),.02,.08),padBody:rms(buffers.get('glass-pad'),.5,.8),
  };
  // A full keyboard span and a dense chord catch clipping, unsupported modes
  // and high-register mode culling; the actual graph/compressor is exercised.
  const ranges=[];
  for(const sound of PIANO_PRESETS){
    const context=offline(.65,44100),engine=new PianoEngine({createContext:()=>context});
    engine.configure({preset:sound.id});await engine.startAudio();
    if(sound.kind==='sample')await engine.preloadSamples();
    for(const note of [0,24,36,43,48,52,55,60,64,67,72,76,79,84,108,127])engine.noteOn('range:'+note,note,127);
    const data=(await context.startRendering()).getChannelData(0);
    let peak=0,finite=true;for(const value of data){finite=finite&&Number.isFinite(value);peak=Math.max(peak,Math.abs(value));}
    ranges.push({id:sound.id,peak,finite,energy:rms(data,.05,.6,44100)});
  }
  const lowRate=offline(.1,16000),top=new PianoEngine({createContext:()=>lowRate});
  top.configure({preset:'celesta'});top.noteOn('above-nyquist',127,127);
  const inaudible=await lowRate.startRendering();
  return {records,spectra,ranges,lowRate:{finite:[...inaudible.getChannelData(0)].every(Number.isFinite),live:top.synth.live.size}};
}

async function renderLifecycle(){
  const {PianoEngine,PIANO_PRESETS}=await import('./engine.js');
  const rate=32000;
  function offline(seconds){
    const context=new OfflineAudioContext(1,Math.ceil(rate*seconds),rate);
    context.testState='running';Object.defineProperty(context,'state',{get:()=>context.testState});return context;
  }
  const bank=context=>{
    const buffer=context.createBuffer(1,rate,rate),data=buffer.getChannelData(0);
    for(let i=0;i<data.length;i++)data[i]=.3*Math.sin(2*Math.PI*261.625565*i/rate);
    return [{midi:60,buffer}];
  };
  const energy=buffer=>buffer.getChannelData(0).reduce((sum,value)=>sum+value*value,0);
  const tick=async()=>{await Promise.resolve();await Promise.resolve();await Promise.resolve();};
  // A held cold sample must never attack after the player selects another sound.
  const switchedContext=offline(.4);let resolveSwitch;
  const switched=new PianoEngine({createContext:()=>switchedContext,loadSamples:()=>new Promise(resolve=>{resolveSwitch=resolve;})});
  switched.configure({preset:'kanun-sampled'});switched.noteOn('old-sound',60,110);await tick();
  const switchTask=switched.preloadSamples();switched.configure({preset:'drawbar-organ'});
  resolveSwitch(bank(switchedContext));await switchTask;await tick();
  const selected={active:switched.activeCount,live:switched.synth.live.size,audio:energy(await switchedContext.startRendering())};
  // A browser can close/recreate audio while old downloads are pending. New
  // attacks and cache state belong only to the current decoded audio context.
  const replaced=[];
  for(const rejectOld of [false,true]){
    const oldContext=offline(.4),newContext=offline(.4),contexts=[oldContext,newContext],pending=[];
    const engine=new PianoEngine({createContext:()=>contexts.shift(),loadSamples:context=>new Promise((resolve,reject)=>pending.push({context,resolve,reject}))});
    engine.configure({preset:'kanun-sampled'});engine.noteOn('old-context',60,110);await tick();
    const oldSynth=engine.synth,oldTask=engine.preloadSamples();oldContext.testState='closed';
    engine.noteOn('new-context',60,110);await tick();const newTask=engine.preloadSamples();
    const currentBank=bank(newContext);pending[1].resolve(currentBank);await newTask;await tick();
    if(rejectOld)pending[0].reject(Error('Stale download failed'));else pending[0].resolve(bank(oldContext));
    await oldTask;await tick();
    replaced.push({rejectOld,cacheCurrent:engine.sampleBank===currentBank,taskCurrent:engine.sampleTask===newTask,
      oldLive:oldSynth.live.size,newLive:engine.synth.live.size,
      oldAudio:energy(await oldContext.startRendering()),newAudio:energy(await newContext.startRendering())});
  }
  const canceledContext=offline(.3);let resolveCanceled;
  const canceled=new PianoEngine({createContext:()=>canceledContext,loadSamples:()=>new Promise(resolve=>{resolveCanceled=resolve;})});
  canceled.configure({preset:'kanun-sampled'});canceled.noteOn('lifted-before-load',60,110);canceled.noteOff('lifted-before-load');await tick();
  const canceledTask=canceled.preloadSamples();resolveCanceled(bank(canceledContext));await canceledTask;await tick();
  const canceledAudio=energy(await canceledContext.startRendering());
  const failureContext=offline(.1),sampleStatus=[];let rejectSample;
  const failed=new PianoEngine({createContext:()=>failureContext,onStatus:message=>sampleStatus.push(message),
    loadSamples:()=>new Promise((resolve,reject)=>{rejectSample=reject;})});
  failed.configure({preset:'kanun-sampled'});failed.noteOn('obsolete-download',60,110);await tick();
  const failureTask=failed.preloadSamples();failed.configure({preset:'drawbar-organ'});
  rejectSample(Error('Obsolete sample request'));await failureTask;
  const oldResumeContext=offline(.1),newResumeContext=offline(.1),resumeContexts=[oldResumeContext,newResumeContext],resumeStatus=[];
  oldResumeContext.testState=newResumeContext.testState='suspended';let rejectResume,resolveResume;
  oldResumeContext.resume=()=>new Promise((resolve,reject)=>{rejectResume=reject;});
  newResumeContext.resume=()=>new Promise(resolve=>{resolveResume=resolve;});
  const resuming=new PianoEngine({createContext:()=>resumeContexts.shift(),onStatus:message=>resumeStatus.push(message)});
  const firstResume=resuming.startAudio();oldResumeContext.testState='closed';const secondResume=resuming.startAudio();
  rejectResume(Error('Obsolete context resume'));const firstResumed=await firstResume;
  const latestResumeRetained=resuming.starting===secondResume;
  newResumeContext.testState='running';resolveResume();const secondResumed=await secondResume;
  const wire=[],midi=new PianoEngine({createContext:()=>{throw Error('MIDI must not request local audio');}});
  midi.configure({mode:'midi',output:{id:'instrument-audit',state:'connected',send:bytes=>wire.push([...bytes])}});
  for(const sound of PIANO_PRESETS){midi.configure({preset:sound.id});midi.noteOn(sound.id,60.25,100);midi.noteOff(sound.id);}
  midi.panic();
  const messages={programs:wire.filter(bytes=>(bytes[0]&240)===192),banks:wire.filter(bytes=>(bytes[0]&240)===176&&[0,32].includes(bytes[1])),
    ons:wire.filter(bytes=>(bytes[0]&240)===144&&bytes[2]>0).length,offs:wire.filter(bytes=>(bytes[0]&240)===128).length};
  // Panic must shorten an already releasing pad without bringing back its level.
  const releaseContext=offline(2.5),releaseEngine=new PianoEngine({createContext:()=>releaseContext});
  releaseEngine.configure({preset:'glass-pad'});releaseEngine.noteOn('release',60,110);
  const lift=releaseContext.suspend(.7),panic=releaseContext.suspend(.9),rendering=releaseContext.startRendering();
  await lift;releaseEngine.noteOff('release');await releaseContext.resume();
  await panic;releaseEngine.panic();await releaseContext.resume();
  const released=(await rendering).getChannelData(0);let tail=0;for(let i=rate*1.1;i<released.length;i++)tail+=released[i]**2;
  return {selected,replaced,canceledAudio,messages,panicTail:tail,
    staleStatus:{sampleStatus,resumeStatus,firstResumed,secondResumed,latestResumeRetained,startingCleared:resuming.starting===null}};
}

async function renderTurkish(){
  const {PianoEngine,PIANO_PRESETS}=await import('./engine.js');
  const {loadKanun}=await import('./samples.js');
  const {PIANO_SAMPLE_BANKS}=await import('./sound-bank.js');
  const rate=32000;
  const offline=seconds=>{
    const context=new OfflineAudioContext(1,Math.ceil(rate*seconds),rate);
    Object.defineProperty(context,'state',{get:()=>'running'});return context;
  };
  const bank=await loadKanun(offline(1));
  function rms(data,start,end){
    const first=Math.floor(start*rate),last=Math.floor(end*rate);let sum=0;
    for(let i=first;i<last;i++)sum+=data[i]**2;return Math.sqrt(sum/(last-first));
  }
  function amplitude(data,start,end,hz){
    const first=Math.floor(start*rate),length=Math.floor((end-start)*rate),coefficient=2*Math.cos(2*Math.PI*hz/rate);
    let previous=0,before=0;
    for(let i=0;i<length;i++){
      const current=data[first+i]*(.5-.5*Math.cos(2*Math.PI*i/(length-1)))+coefficient*previous-before;
      before=previous;previous=current;
    }
    return 4*Math.sqrt(Math.max(0,previous**2+before**2-coefficient*previous*before))/length;
  }
  function cents(data,start,end,expected,range=40){
    const scores=[];
    for(let cent=-range;cent<=range;cent++)scores.push(amplitude(data,start,end,expected*2**(cent/1200)));
    let best=0;for(let i=1;i<scores.length;i++)if(scores[i]>scores[best])best=i;
    const [a,b,c]=scores.slice(Math.max(0,best-1),best+2);
    return best-range+(best>0&&best<scores.length-1?.5*(a-c)/(a-2*b+c):0);
  }
  async function render(id,pitch,seconds=8,wheel=0,samples=bank){
    const context=offline(seconds),engine=new PianoEngine({createContext:()=>context,loadSamples:async()=>samples});
    engine.configure({preset:id});await engine.startAudio();
    if(id==='kanun-sampled')await engine.preloadSamples();
    if(wheel)engine.control('pitch',wheel/2);
    engine.noteOn('turkish-audit',pitch,110);
    return (await context.startRendering()).getChannelData(0);
  }
  const instruments=[];
  for(const id of ['baglama','oud','kanun-sampled','kanun','ney','tanbur','kemence','mey']){
    const patch=PIANO_PRESETS.find(sound=>sound.id===id),notes=[];
    for(const pitch of [53.17,60.25,69.25]){
      const data=await render(id,pitch),fundamental=440*2**((pitch-69)/12);
      const harmonics=Array.from({length:16},(_,i)=>amplitude(data,.3,.7,fundamental*(i+1)));
      const total=harmonics.reduce((sum,h)=>sum+h*h,0),high=harmonics.slice(3).reduce((sum,h)=>sum+h*h,0);
      const noise=Array.from({length:16},(_,i)=>amplitude(data,.8,1.3,fundamental*(1.4+i*.5))).reduce((sum,h)=>sum+h*h,0);
      const tonal=Array.from({length:7},(_,i)=>amplitude(data,.8,1.3,fundamental*(i+1))).reduce((sum,h)=>sum+h*h,0);
      const onset=Array.from({length:70},(_,i)=>rms(data,i*.01,i*.01+.02)),onsetPeak=Math.max(...onset);
      let peak=0;for(const value of data)peak=Math.max(peak,Math.abs(value));
      notes.push({pitch,peak,attack90:onset.findIndex(value=>value>=onsetPeak*.9)*.01,
        early:rms(data,.05,.2),body:rms(data,1.8,2.4),late:rms(data,6.6,7.2),
        pitchCents:cents(data,.3,.65,fundamental),harmonics:harmonics.map(h=>h/harmonics[0]),
        harmonicCentroid:harmonics.reduce((sum,h,i)=>sum+h*(i+1),0)/harmonics.reduce((sum,h)=>sum+h,0),
        highFraction:Math.sqrt(high/total),noiseFraction:tonal>1e-12?Math.sqrt(noise/tonal):null});
    }
    instruments.push({id,name:patch.name,kind:patch.kind,notes});
  }
  // Measure the graph's real compressor look-ahead using a known nonzero onset,
  // so every F0 window refers to the same recorded body after transposition.
  const probeContext=offline(.05),probe=probeContext.createBuffer(1,rate,rate);
  probe.getChannelData(0).fill(.1);
  const onset=await render('kanun-sampled',60,.05,0,[{midi:60,buffer:probe}]);
  const latencyFrames=onset.findIndex(value=>Math.abs(value)>1e-9),delay=latencyFrames/rate;
  const anchors=[];
  for(let index=0;index<bank.length;index++){
    const reference=PIANO_SAMPLE_BANKS.kanun[index],recording=bank[index];
    const key=Number(reference.file.match(/-(\d+)\.flac$/)[1]),pitch=key+.37;
    for(const wheel of [0,1.5]){
      const speed=2**((pitch+wheel-recording.midi)/12),expected=440*2**((pitch+wheel-69)/12);
      const end=Math.min(.65,recording.buffer.duration-1/rate);
      const data=await render('kanun-sampled',pitch,delay+Math.max(.7,end)/speed+.03,wheel);
      const window=(start,finish,range=40)=>cents(data,delay+start/speed,delay+finish/speed,expected,range);
      anchors.push({file:reference.file,root:recording.midi,pitch,wheel,bodyCents:window(.12,.32),
        earlyCents:window(.09,.18,80),middleCents:window(.20,Math.min(.42,end),80),
        lateCents:end>.32?window(.30,end,80):null,
        attackRMS:rms(data,delay+.05/speed,delay+.2/speed)});
    }
  }
  return {instruments,anchors,latencyFrames,sampleRate:rate};
}

test('Scale Piano renders distinct families, tuned pitches, physical decay and safe sound/context transitions',{timeout:120000},async t=>{
  const directory=fs.mkdtempSync(path.join(os.tmpdir(),'tihulu-scale-audio-'));
  let local,chrome,call;
  try{
    local=process.env.SCALE_STUDIO_URL?null:await localPiano();
    const url=process.env.SCALE_STUDIO_URL||local.url;
    ({chrome,call}=launchChrome(directory));
    const {targetId}=await call('Target.createTarget',{url:'about:blank'});
    const {sessionId}=await call('Target.attachToTarget',{targetId,flatten:true});
    const send=(method,params={})=>call(method,params,sessionId);
    await send('Page.enable');await send('Page.navigate',{url});
    async function read(expression){
      const response=await send('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true,userGesture:true});
      if(response.exceptionDetails)throw Error(response.exceptionDetails.exception?.description||response.exceptionDetails.text);
      return response.result.value;
    }
    const deadline=Date.now()+15000;let ready=false;
    while(!ready&&Date.now()<deadline){
      try{ready=await read("location.href!=='about:blank' && document.readyState==='complete'");}catch{}
      if(!ready)await pause(50);
    }
    assert.ok(ready,'Scale Piano resource origin did not load');
    const catalog=await read('('+renderCatalog.toString()+')()');
    if(process.env.SCALE_SOUND_REPORT)fs.writeFileSync(process.env.SCALE_SOUND_REPORT,JSON.stringify({catalog},null,2)+'\n');
    assert.equal(catalog.records.length,50);assert.equal(catalog.ranges.length,50);
    for(const sound of catalog.records){
      assert.deepEqual(sound.status,[],sound.id);assert.ok(sound.finite,sound.id+' nonfinite waveform');
      assert.ok(sound.peak>.001&&sound.peak<1,sound.id+' invalid peak '+sound.peak);
      assert.ok(Math.abs(sound.cents)<12,sound.id+' tuning error '+sound.cents+' cents');
    }
    const byId=new Map(catalog.records.map(record=>[record.id,record]));
    const plucked=['grand-piano','electric-piano','baglama','oud','kanun','tanbur','bright-piano','upright-piano','reed-electric-piano',
      'clavinet','harpsichord','nylon-guitar','steel-guitar','muted-guitar','harp','mandolin','pulse-keys',
      'marimba','vibraphone','glockenspiel','tubular-bell','celesta','finger-bass','picked-bass','acoustic-bass'];
    for(const id of plucked){const sound=byId.get(id);assert.ok(sound.late<=sound.body*.35,id+' should decay while held: '+JSON.stringify(sound));}
    for(const id of ['drawbar-organ','church-organ','reed-organ','ney','mey','flute','clarinet','oboe','bassoon','trumpet','french-horn','trombone','kemence']){
      const sound=byId.get(id);assert.ok(sound.late>sound.body*.7&&sound.late<sound.body*1.4,id+' lost sustained body: '+JSON.stringify(sound));
    }
    const s=catalog.spectra;
    assert.ok(s.clarinetOdd>10,'Clarinet lost its odd-harmonic emphasis');
    assert.ok(s.violinSecond>s.fluteSecond*5,'Bowed string and flute timbres collapsed');
    assert.ok(s.oboeThird>s.fluteThird*3,'Oboe and flute timbres collapsed');
    assert.ok(s.bassBodySixth<s.bassAttackSixth*.85,'A plucked bass must lose brightness after its attack');
    for(const name of ['celesta','glock','bell'])assert.ok(s[name+'Mode']>.10&&s[name+'Mode']>s[name+'Integer']*8,name+' must render its actual inharmonic mode');
    assert.ok(s.vibraphoneMode>.15&&s.marimbaMode>.025,'Struck bars lost their upper modes');
    assert.ok(s.padBody>s.padAttack*2.5,'Pad lost its gradual attack');
    for(const sound of catalog.ranges)assert.ok(sound.finite&&sound.peak<1&&sound.energy>.001,'Keyboard span / dense chord: '+JSON.stringify(sound));
    assert.deepEqual(catalog.lowRate,{finite:true,live:0});
    const lifecycle=await read('('+renderLifecycle.toString()+')()');
    assert.deepEqual(lifecycle.selected,{active:0,live:0,audio:0});
    assert.equal(lifecycle.canceledAudio,0);assert.equal(lifecycle.panicTail,0);
    assert.deepEqual(lifecycle.staleStatus,{sampleStatus:[],resumeStatus:[],firstResumed:false,secondResumed:true,latestResumeRetained:true,startingCleared:true});
    for(const context of lifecycle.replaced){
      assert.ok(context.cacheCurrent&&context.taskCurrent,JSON.stringify(context));
      assert.equal(context.oldLive,0);assert.equal(context.newLive,1);assert.equal(context.oldAudio,0);assert.ok(context.newAudio>1);
    }
    assert.deepEqual(lifecycle.messages,{programs:[],banks:[],ons:50,offs:50});
    const turkish=await read('('+renderTurkish.toString()+')()');
    if(process.env.SCALE_SOUND_REPORT)fs.writeFileSync(process.env.SCALE_SOUND_REPORT,JSON.stringify({catalog,lifecycle,turkish},null,2)+'\n');
    assert.equal(turkish.instruments.length,8);assert.equal(turkish.anchors.length,36);
    const turkishById=new Map(turkish.instruments.map(instrument=>[instrument.id,instrument.notes[1]]));
    for(const instrument of turkish.instruments)for(const note of instrument.notes){
      assert.ok(note.peak>.01&&note.peak<.2,instrument.id+' unusable level: '+JSON.stringify(note));
      assert.ok(Math.abs(note.pitchCents)<8,instrument.id+' fractional tuning: '+JSON.stringify(note));
      if(['ney','mey','kemence'].includes(instrument.id)){
        assert.ok(note.late>note.body*.9&&note.late<note.body*1.1,instrument.id+' should sustain');
        assert.ok(note.noiseFraction>.001,instrument.id+' lost breath/bow noise');
      }else if(instrument.id==='kanun-sampled')assert.equal(note.late,0,'Recorded pluck must finish');
      else assert.ok(note.late<note.body*.25,instrument.id+' held pluck no longer decays');
    }
    const ba=turkishById.get('baglama'),ud=turkishById.get('oud'),ka=turkishById.get('kanun'),ta=turkishById.get('tanbur');
    const ne=turkishById.get('ney'),me=turkishById.get('mey'),ke=turkishById.get('kemence'),recorded=turkishById.get('kanun-sampled');
    assert.ok(ba.highFraction>ud.highFraction*2&&ka.highFraction>ud.highFraction*2,'Baglama/kanun must retain a brighter pluck than oud');
    assert.ok(ta.late/ta.body>ka.late/ka.body*2&&ta.late/ta.body>ba.late/ba.body*5,'Tanbur must retain its longer ringing tail');
    assert.ok(ud.late/ud.body<ba.late/ba.body*.5,'Oud must damp more quickly than baglama');
    assert.ok(me.harmonics[2]>ne.harmonics[2]*2.5,'Mey lost its reed-rich third harmonic');
    assert.ok(ke.harmonics[1]>me.harmonics[1]*5,'Kemence lost its bowed even-harmonic body');
    assert.ok(ne.noiseFraction>me.noiseFraction*1.25,'Ney lost its distinct breath component');
    assert.ok(recorded.early>ka.early*.5&&recorded.early<ka.early*2,'Do not mask the recorded pluck with an arbitrary gain boost');
    assert.ok(turkish.latencyFrames>=0&&turkish.latencyFrames<turkish.sampleRate*.025);
    for(const anchor of turkish.anchors)assert.ok(Math.abs(anchor.bodyCents)<8,'Recorded Kanun stable-body tuning: '+JSON.stringify(anchor));
    t.diagnostic(JSON.stringify({sounds:catalog.records.length,largestPitchErrorCents:Math.max(...catalog.records.map(sound=>Math.abs(sound.cents))),
      denseChordPeak:Math.max(...catalog.ranges.map(sound=>sound.peak)),decayingSounds:plucked.length,
      grandHeldDecay:byId.get('grand-piano').late/byId.get('grand-piano').body,spectra:s,lifecycle,
      turkish:{instruments:turkish.instruments.map(instrument=>({id:instrument.id,...instrument.notes[1]})),
        calibratedAnchors:18,measuredAnchorPitches:turkish.anchors.length,
        largestBodyErrorCents:Math.max(...turkish.anchors.map(anchor=>Math.abs(anchor.bodyCents))),
        largestLateDriftCents:Math.max(...turkish.anchors.map(anchor=>Math.abs(anchor.lateCents??0)))}}));
  }finally{
    if(chrome&&chrome.exitCode===null&&!chrome.signalCode){
      const exited=new Promise(resolve=>chrome.once('exit',resolve));
      await call('Browser.close').catch(()=>chrome.kill());await Promise.race([exited,pause(1500)]);
    }
    if(local)await new Promise(resolve=>local.server.close(resolve));
    fs.rmSync(directory,{recursive:true,force:true,maxRetries:5,retryDelay:100});
  }
});
