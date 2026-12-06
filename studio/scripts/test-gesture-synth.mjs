import test from "node:test";
import assert from "node:assert/strict";
import {createGestureOutput, defaultSynthSettings, normalizeSynthSettings} from "../Resources/gesture-player/output.mjs";

function audio() {
  const nodes=[], oscillators=[], delays=[], compressors=[], events=new EventTarget();
  const param=()=>({value:0,events:[],
    setTargetAtTime(value,time,constant){this.value=value;this.events.push({value,time,constant});},
    setValueAtTime(value,time){this.value=value;this.events.push({value,time});},
    exponentialRampToValueAtTime(value,time){this.value=value;this.events.push({value,time,ramp:"exponential"});},
    cancelScheduledValues(time){this.events=this.events.filter(event=>event.time<time);},
    cancelAndHoldAtTime(time){this.cancelScheduledValues(time);}});
  function node(kind) {
    const result={kind,connections:new Set(),connect(other){this.connections.add(other);},
      disconnect(other){if(other)this.connections.delete(other);else this.connections.clear();}};
    nodes.push(result); return result;
  }
  const context={state:"running",currentTime:0,sampleRate:48000,destination:node("destination"),closed:0,
    addEventListener:events.addEventListener.bind(events),removeEventListener:events.removeEventListener.bind(events),
    createGain:()=>({...node("gain"),gain:param()}),
    createBiquadFilter:()=>({...node("filter"),frequency:param(),Q:param()}),
    createOscillator(){
      const source={...node("oscillator"),frequency:param(),detune:param(),starts:[],stops:[],
        start(time=context.currentTime){this.starts.push(time);},stop(time=context.currentTime){this.stops.push(time);}};
      oscillators.push(source); return source;
    },
    createDelay(maximum){const delay={...node("delay"),delayTime:param(),maximum};delays.push(delay);return delay;},
    createDynamicsCompressor(){
      const compressor={...node("compressor"),threshold:param(),ratio:param(),attack:param(),release:param()};
      compressors.push(compressor);return compressor;
    },
    async resume(){this.state="running";events.dispatchEvent(new Event("statechange"));},
    async close(){this.closed++;this.state="closed";}
  };
  function interrupt(){context.state="interrupted";events.dispatchEvent(new Event("statechange"));}
  return {context,nodes,oscillators,delays,compressors,interrupt};
}
const pitchFor=oscillator=>69+12*Math.log2(oscillator.frequency.value/440);
const audibleVoices=fixture=>fixture.oscillators.slice(1).filter(source=>source.connections.size>0);

test("synth settings have stable defaults, validate before allocation and clamp finite values",async()=>{
  assert.deepEqual(normalizeSynthSettings(),defaultSynthSettings);
  assert.ok(Object.isFrozen(defaultSynthSettings));
  const normalized=normalizeSynthSettings({attack:10,release:-2,cutoff:1e9,delayFeedback:100,compressorRatio:0,arpRate:100});
  assert.ok(Object.isFrozen(normalized));
  assert.deepEqual([normalized.attack,normalized.release,normalized.cutoff,normalized.delayFeedback,normalized.compressorRatio,normalized.arpRate],[4,0,16000,.85,1,12]);
  for (const patch of [null,[],{unknown:1},{attack:NaN},{sustain:Infinity},{cutoff:"440"},{filterType:"highpass"},{arpMode:"random"}])
    assert.throws(()=>normalizeSynthSettings(patch),/synth setting/i);
  let allocated=false;
  await assert.rejects(createGestureOutput({mode:"synth",synth:{delayTime:NaN},audioFactory:()=>{allocated=true;}}),/synth setting/i);
  assert.equal(allocated,false);
});

test("defaults retain the existing dry signal path, envelope and exact fractional pitch",async()=>{
  const fixture=audio(),out=await createGestureOutput({mode:"synth",helper:null,audioFactory:()=>fixture.context});
  assert.equal(fixture.delays.length,0);assert.equal(fixture.compressors.length,0);
  assert.equal(fixture.oscillators[0].frequency.value,5.3);
  out.update([60+72/53]);
  const voice=fixture.oscillators[1],amp=[...voice.connections][0];
  assert.equal(voice.frequency.value,440*2**((60+72/53-69)/12));
  assert.deepEqual(amp.gain.events,[{value:1,time:0,constant:.004}]);
  assert.equal([...amp.connections][0].frequency.value,defaultSynthSettings.cutoff);
  fixture.context.currentTime=.5;out.update([]);
  assert.equal(voice.stops[0],.535);
  assert.deepEqual(amp.gain.events.at(-1),{value:0,time:.5,constant:.005});
  await out.close();assert.equal(fixture.context.closed,1);
});

test("live ADSR changes preserve held voice ownership and use the selected normal release",async()=>{
  const fixture=audio(),out=await createGestureOutput({mode:"synth",helper:null,
    synth:{attack:.3,decay:.6,sustain:.25,release:1.4},audioFactory:()=>fixture.context});
  out.update([64.25]);
  const voice=fixture.oscillators[1],amp=[...voice.connections][0];
  assert.deepEqual(amp.gain.events,[{value:1,time:0,constant:.3/3},{value:.25,time:.3,constant:.6/3}]);
  fixture.context.currentTime=.8;
  const changed=out.configureSynth({sustain:.4,release:.7});
  assert.equal(changed.sustain,.4);assert.equal(out.synthSettings.release,.7);
  assert.equal(fixture.oscillators.length,2);
  assert.deepEqual(amp.gain.events.at(-1),{value:.4,time:.8,constant:.6/3});
  assert.throws(()=>out.configureSynth({sustain:NaN}),/synth setting/i);
  assert.equal(out.synthSettings.sustain,.4);assert.equal(voice.stops.length,0);
  fixture.context.currentTime=1;out.update([]);
  assert.equal(voice.stops.at(-1),1.7);
  await out.close();
});

test("filter and vibrato knobs combine with helpers and return to their configured baseline",async()=>{
  const fixture=audio(),out=await createGestureOutput({mode:"synth",
    controllers:["filter","modulation","expression","pitch"],
    synth:{cutoff:1000,vibratoDepth:12},audioFactory:()=>fixture.context});
  out.updateControls([69.5],{filter:1,modulation:1,expression:.5,pitch:1});
  const voice=fixture.oscillators[1],filter=[...[...voice.connections][0].connections][0];
  const mixer=[...filter.connections][0],vibrato=fixture.oscillators[0],depth=[...vibrato.connections][0];
  assert.equal(filter.frequency.value,1000*2**((127-64)/127*6));
  assert.equal(depth.gain.value,54);assert.ok(voice.detune.value>199);
  out.configureSynth({filterType:"bandpass",cutoff:800,resonance:5,vibratoRate:7,vibratoDepth:20});
  assert.equal(fixture.oscillators.length,2);assert.equal(filter.type,"bandpass");
  assert.equal(filter.Q.value,5);assert.equal(vibrato.frequency.value,7);assert.equal(depth.gain.value,62);
  out.updateControls([69.5],{});
  assert.equal(filter.frequency.value,800);assert.equal(depth.gain.value,20);
  assert.equal(mixer.gain.value,.085);assert.equal(voice.detune.value,0);
  assert.equal(voice.frequency.value,440*2**(.5/12));
  await out.close();
});

test("delay and compressor stay bounded through live changes and panic discards old echoes",async()=>{
  const fixture=audio(),out=await createGestureOutput({mode:"synth",helper:null,audioFactory:()=>fixture.context});
  out.update([60]);
  const voice=fixture.oscillators[1],filter=[...[...voice.connections][0].connections][0],mixer=[...filter.connections][0];
  out.configureSynth({delayMix:.5,delayFeedback:.8,delayTime:.2,compressorRatio:8,compressorThreshold:-36});
  assert.equal(fixture.delays.length,1);assert.equal(fixture.compressors.length,1);
  const delay=fixture.delays[0],compressor=fixture.compressors[0];
  assert.equal(delay.maximum,1);assert.equal(delay.delayTime.value,.2);
  assert.equal(compressor.ratio.value,8);assert.equal(compressor.threshold.value,-36);
  const feedback=[...delay.connections].find(node=>node.connections.has(delay));
  const wet=[...delay.connections].find(node=>node!==feedback);
  assert.equal(feedback.gain.value,.8);assert.equal(wet.gain.value,.5*(1-.8));
  for(let i=0;i<100;i++)out.configureSynth({delayTime:.1+i*.001,delayFeedback:i/100,compressorAttack:i/200});
  assert.equal(fixture.delays.length,1);assert.equal(fixture.compressors.length,1);
  assert.equal(feedback.gain.value,.85);assert.equal(compressor.attack.value,.495);
  out.silence();
  assert.equal(delay.connections.size,0);assert.equal(feedback.connections.size,0);assert.equal(compressor.connections.size,0);
  assert.deepEqual([...mixer.connections],[fixture.context.destination]);
  out.update([]);out.update([]);
  assert.equal(fixture.delays.length,1,"Empty frames must not reactivate retired echoes");
  out.update([64]);
  assert.equal(voice.connections.size,0,"A fresh effect graph must not receive the panic fade");
  assert.equal(filter.connections.size,0,"A fresh effect graph must not receive the old filter state");
  assert.equal(fixture.delays.length,2);assert.notEqual(fixture.delays[1],delay);
  out.configureSynth({delayMix:0,compressorRatio:1});
  assert.equal(fixture.delays[1].connections.size,0);assert.equal(fixture.compressors[1].connections.size,0);
  assert.deepEqual([...mixer.connections],[fixture.context.destination]);
  await out.close();
  assert.ok(fixture.nodes.every(node=>node.connections.size===0));
});

for (const [mode,expected] of Object.entries({up:[60.5,64.25,67,60.5,64.25],down:[67,64.25,60.5,67,64.25],
  upDown:[60.5,64.25,67,64.25,60.5],asPlayed:[67,60.5,64.25,67,60.5]}))
test("arpeggiator "+mode+" plays exact fractional pitches without camera-frame retriggers",async t=>{
  t.mock.timers.enable({apis:["setInterval"]});
  const fixture=audio(),out=await createGestureOutput({mode:"synth",helper:null,synth:{arpMode:mode,arpRate:4},audioFactory:()=>fixture.context});
  try {
    out.update([67,60.5,64.25]);
    for(let i=1;i<expected.length;i++) {
      out.update([67,60.5,64.25]);out.update([67,60.5,64.25]);
      fixture.context.currentTime=i*.25+.000001;t.mock.timers.tick(250);
    }
    assert.equal(fixture.oscillators.length,expected.length+1);
    fixture.oscillators.slice(1).forEach((voice,i)=>assert.ok(Math.abs(pitchFor(voice)-expected[i])<1e-12));
    await out.close();const count=fixture.oscillators.length;
    fixture.context.currentTime=100;t.mock.timers.tick(100000);
    assert.equal(fixture.oscillators.length,count);
  } finally {await out.close();}
});

test("arp skips stalled time, bounds long tails and releases latched input on pedal-up",async t=>{
  t.mock.timers.enable({apis:["setInterval"]});
  const fixture=audio(),out=await createGestureOutput({mode:"synth",helper:"sustain",
    synth:{arpMode:"up",arpRate:12,release:4},audioFactory:()=>fixture.context});
  try {
    out.update([60.25,64.5,67],1);
    fixture.context.currentTime=10000;t.mock.timers.tick(20);
    assert.equal(fixture.oscillators.length,3,"A delayed scheduler must play at most one new step");
    for(let i=0;i<100;i++) {
      fixture.context.currentTime+=.1;t.mock.timers.tick(100);
      assert.ok(audibleVoices(fixture).length<=13,"Arp tails exceeded their ownership bound");
    }
    out.update([],1);const latched=fixture.oscillators.length;
    fixture.context.currentTime+=.2;t.mock.timers.tick(200);
    assert.equal(fixture.oscillators.length,latched+1);
    out.update([],null);const released=fixture.oscillators.length;
    fixture.context.currentTime+=1;t.mock.timers.tick(1000);
    assert.equal(fixture.oscillators.length,released);
    out.silence();assert.equal(audibleVoices(fixture).length,0);
  } finally {await out.close();}
});

test("switching arp mode live never revives cleared or interrupted gestures",async t=>{
  t.mock.timers.enable({apis:["setInterval"]});
  const fixture=audio(),out=await createGestureOutput({mode:"synth",helper:null,
    synth:{delayMix:.4,compressorRatio:4},audioFactory:()=>fixture.context});
  try {
    out.update([60.25,64.5]);out.configureSynth({arpMode:"down"});
    assert.equal(pitchFor(fixture.oscillators.at(-1)),64.5);
    out.configureSynth({arpRate:8});
    fixture.context.currentTime=.13;t.mock.timers.tick(140);
    assert.equal(pitchFor(fixture.oscillators.at(-1)),60.25);
    fixture.interrupt();const before=fixture.oscillators.length;
    assert.equal(audibleVoices(fixture).length,0);
    assert.ok(fixture.delays.every(node=>node.connections.size===0));
    await out.resumeAudio();fixture.context.currentTime=5;t.mock.timers.tick(5000);
    out.configureSynth({arpMode:"off"});
    assert.equal(fixture.oscillators.length,before);
    out.update([69.5]);assert.equal(fixture.oscillators.length,before+1);
    out.silence();out.configureSynth({arpMode:"up"});
    assert.equal(fixture.oscillators.length,before+1);
  } finally {await out.close();}
});

test("Stop owns pending audio activation with effects enabled and MIDI remains independent",async()=>{
  const fixture=audio();fixture.context.state="suspended";
  let settle;fixture.context.resume=()=>new Promise(resolve=>{settle=resolve;});
  const out=await createGestureOutput({mode:"synth",synth:{delayMix:1,compressorRatio:20,arpMode:"up"},audioFactory:()=>fixture.context});
  out.update([60]);assert.equal(fixture.oscillators.length,1);
  await out.close();settle();await Promise.resolve();
  assert.equal(fixture.context.closed,1);assert.ok(fixture.nodes.every(node=>node.connections.size===0));
  assert.throws(()=>out.configureSynth({delayMix:0}),/closed/);
  const messages=[],port={id:"fixture",state:"connected",send:value=>messages.push(value)};
  const midi=await createGestureOutput({mode:"midi",port});
  assert.equal(midi.synthSettings,null);
  assert.throws(()=>midi.configureSynth({arpMode:"up"}),/device synth/);
  assert.deepEqual(messages,[]);await midi.close();
});

test("nine local helpers keep volume/expression, wah/filter and vibrato/modulation independent",async()=>{
  const fixture=audio(),out=await createGestureOutput({mode:"synth",audioFactory:()=>fixture.context,
    controllers:["volume","expression","filter","wah","vibrato","modulation","pitch","portamento","sustain"]});
  out.updateControls([69.5],{volume:.5,expression:.5,filter:.5,wah:.5,vibrato:1,modulation:1,pitch:.5});
  const voice=fixture.oscillators[1],amp=[...voice.connections][0],filter=[...amp.connections][0];
  const wah=[...filter.connections][0],mixer=[...wah.connections][0];
  const lfo=fixture.oscillators[0],depth=[...lfo.connections][0];
  assert.equal(wah.type,"bandpass");assert.equal(filter.type,"lowpass");
  assert.equal(mixer.gain.value,.085*(64/127)*(64/127));
  assert.equal(depth.gain.value,82);assert.equal(lfo.frequency.value,9.3);
  assert.equal(voice.frequency.value,440*2**(.5/12));
  out.updateControls([69.5],{volume:.5,expression:1,vibrato:1});
  assert.equal(wah.connections.size,0);assert.equal([...filter.connections][0],mixer);
  assert.equal(mixer.gain.value,.085*64/127);assert.equal(depth.gain.value,40);
  out.updateControls([69.5],{});
  assert.equal(mixer.gain.value,.085);assert.equal(depth.gain.value,0);assert.equal(lfo.frequency.value,5.3);
  await out.close();
});

test("portamento glides only departing voices and keeps tuning, bend and LFO on separate parameters",async()=>{
  const fixture=audio(),out=await createGestureOutput({mode:"synth",audioFactory:()=>fixture.context,
    controllers:["portamento","pitch","vibrato","modulation"]});
  out.updateControls([60.25,69.5],{portamento:1,pitch:.75,vibrato:.5,modulation:.5});
  const common=fixture.oscillators[1],gliding=fixture.oscillators[2],bend=gliding.detune.value;
  fixture.context.currentTime=.5;
  out.updateControls([60.25,72.25],{portamento:1,pitch:.75,vibrato:.5,modulation:.5});
  assert.equal(fixture.oscillators.length,3);assert.equal(common.frequency.value,440*2**((60.25-69)/12));
  assert.deepEqual(gliding.frequency.events.at(-1),{value:440*2**((72.25-69)/12),time:1.1,ramp:"exponential"});
  assert.equal(gliding.detune.value,bend);assert.equal(gliding.stops.length,0);
  await out.close();
});

test("audio interruption discards every source before a later song lane can restart",async()=>{
  const fixture=audio(),out=await createGestureOutput({mode:"synth",helper:null,audioFactory:()=>fixture.context});
  out.update([60.25]);out.updateSource("song:melody",[67.5]);
  const before=fixture.oscillators.length,epoch=out.panicEpoch;
  fixture.interrupt();assert.ok(out.panicEpoch>epoch);
  out.update([61.25]); // An attempted gesture while audio is paused is not a future owner.
  await out.resumeAudio();out.updateSource("song:melody",[69.25]);
  assert.equal(fixture.oscillators.length,before+1);
  assert.equal(pitchFor(fixture.oscillators.at(-1)),69.25);
  await out.close();
});

test("releasing a song source clears its latched voices without releasing the camera pedal",async()=>{
  const fixture=audio(),out=await createGestureOutput({mode:"synth",helper:"sustain",audioFactory:()=>fixture.context});
  out.update([60.25],1);out.updateSource("song:melody",[64.5]);out.updateSource("song:melody",[]);
  const camera=fixture.oscillators[1],song=fixture.oscillators[2];
  assert.equal(song.stops.length,0);out.releaseSource("song:melody");
  assert.equal(song.connections.size,0);assert.equal(camera.stops.length,0);
  await out.close();
});

test("source release removes latched arpeggio keys so a timer cannot recreate stopped song notes",async t=>{
  t.mock.timers.enable({apis:["setInterval"]});
  const fixture=audio(),out=await createGestureOutput({mode:"synth",helper:"sustain",synth:{arpMode:"up"},audioFactory:()=>fixture.context});
  try {
    out.update([67],1);out.updateSource("song:accompaniment",[60.25,64.5]);
    fixture.context.currentTime=.5;t.mock.timers.tick(500);
    out.releaseSource("song:accompaniment");const before=fixture.oscillators.length;
    for(let i=0;i<8;i++){fixture.context.currentTime+=.25;t.mock.timers.tick(250);}
    assert.ok(fixture.oscillators.slice(before).every(voice=>Math.abs(pitchFor(voice)-67)<1e-12));
    out.releaseSource("camera");const after=fixture.oscillators.length;
    fixture.context.currentTime+=10;t.mock.timers.tick(10000);assert.equal(fixture.oscillators.length,after);
  } finally {await out.close();}
});

test("a twelve-note song chord plus melody receives extended bounded voices and proportional headroom",async()=>{
  const fixture=audio(),out=await createGestureOutput({mode:"synth",helper:null,audioFactory:()=>fixture.context});
  out.updateSources({"song:accompaniment":{pitches:Array.from({length:12},(_,i)=>48+i)},"song:melody":{pitches:[72.25]}});
  assert.equal(fixture.oscillators.length,14);
  const filter=[...[...fixture.oscillators[1].connections][0].connections][0],mixer=[...filter.connections][0];
  assert.ok(Math.abs(mixer.gain.value-.085*12/13)<1e-12);
  out.releaseSource("song:accompaniment");assert.equal(mixer.gain.value,.085);
  await out.close();
});

test("shared sustained arp steps keep their remaining owner and retained per-source velocity",async t=>{
  t.mock.timers.enable({apis:["setInterval"]});
  const fixture=audio(),out=await createGestureOutput({mode:"synth",helper:"sustain",synth:{arpMode:"up"},audioFactory:()=>fixture.context});
  try {
    out.update([60.25],1);out.updateSource("song:melody",[60.25],{velocity:45});
    out.update([],1);out.updateSource("song:melody",[]);
    const original=fixture.oscillators[1];out.releaseSource("camera");
    assert.equal(original.stops.length,0,"The current step still belongs to the latched song lane");
    fixture.context.currentTime=.2501;t.mock.timers.tick(260);
    const next=fixture.oscillators.at(-1),amp=[...next.connections][0];
    assert.equal(amp.gain.events[0].value,.5,"A retained low-velocity source must not jump to default velocity");
    out.releaseSource("song:melody");assert.equal(next.connections.size,0);
    const count=fixture.oscillators.length;fixture.context.currentTime=20;t.mock.timers.tick(20000);
    assert.equal(fixture.oscillators.length,count);
  } finally {await out.close();}
});
