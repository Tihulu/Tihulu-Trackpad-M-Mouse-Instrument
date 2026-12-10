import test from "node:test";
import assert from "node:assert/strict";
import {createGestureOutput,handTones,handToneGroups,isHandTone} from "../Resources/gesture-player/output.mjs";

// Track ownership, pitch automation and teardown here. test-gesture-audio.cjs
// checks the actual samples rendered by the browser for the same catalogue.
function audio() {
  const nodes=[],oscillators=[],air=[],waves=[],buffers=[];
  const param=()=>({value:0,cancelScheduledValues(){},setValueAtTime(v){this.value=v;},
    setTargetAtTime(v){this.value=v;},exponentialRampToValueAtTime(v,end){this.value=v;this.end=end;}});
  function node(props={}) {
    const value={...props,outputs:new Set(),connect(other){this.outputs.add(other);},
      disconnect(other){if (other) this.outputs.delete(other);else this.outputs.clear();}};
    nodes.push(value);return value;
  }
  function source(list) {
    const value=node({start(){this.started=true;},stop(time){this.stopAt=time;},
      frequency:param(),detune:param(),setPeriodicWave(wave){this.wave=wave;}});
    list.push(value);return value;
  }
  const context=Object.assign(new EventTarget(),{
    currentTime:0,state:"running",sampleRate:48000,destination:{},
    createGain:()=>node({gain:param()}),createBiquadFilter:()=>node({frequency:param(),Q:param()}),
    createOscillator:()=>source(oscillators),createBufferSource:()=>source(air),
    createPeriodicWave(real,imaginary){waves.push(imaginary);return imaginary;},
    createBuffer(_,count){const data=new Float32Array(count);buffers.push(data);return {duration:1,getChannelData:()=>data};},
    async close(){this.state="closed";}
  });
  return {context,nodes,oscillators,air,waves,buffers,
    open:(tone,controllers=[])=>createGestureOutput({mode:"synth",tone,controllers,audioFactory:()=>context})};
}

test("Hand catalogues are bilingual, unique and playable offline, with all three original tone IDs",async()=>{
  const ids=handTones.map(t=>t.id);
  assert.equal(new Set(ids).size,ids.length);
  assert.deepEqual(ids.slice(0,3),["triangle","sine","sawtooth"]);
  assert.deepEqual(handTones.filter(t=>t.group==="turkish").map(t=>t.id),["baglama","oud","kanun","ney","tanbur","kemence","mey"]);
  assert.ok(handTones.length>=52);
  const groups=new Set(handToneGroups.map(t=>t.id));
  assert.deepEqual(new Set(handTones.map(t=>t.group)),groups);
  assert.ok([...handTones,...handToneGroups].every(t=>t.name.en && t.name.tr && Object.isFrozen(t.name)));
  const models=handTones.filter(t=>t.kind!=="wave");
  assert.equal(new Set(models.map(t=>JSON.stringify([t.ratios,t.partials,t.adsr]))).size,models.length);
  for (const invalid of ["kanun-sampled","constructor","__proto__","",null,{},7]) {
    assert.equal(isHandTone(invalid),false);
    await assert.rejects(createGestureOutput({mode:"synth",tone:invalid,audioFactory:()=>assert.fail("allocated audio")}),/tone/);
  }
  const sent=[];
  const out=await createGestureOutput({mode:"midi",port:{id:"port",state:"connected",send:data=>sent.push(data)}});
  assert.throws(()=>out.setTone("oud"),/device synth/);
  assert.equal(out.tone,null);
  await out.close();assert.deepEqual(sent,[]);
});

test("live changes retain held courses, pedal and helpers; only a fresh strike gets the new model",async()=>{
  const f=audio(),out=await f.open("kanun",["pitch","sustain","vibrato"]);
  const notes=[57,57+12*17/53,57+12*31/53];
  out.updateControls(notes,{pitch:.75,sustain:1,vibrato:.5});
  const courses=f.oscillators.slice(1);
  assert.equal(courses.length,6);assert.equal(f.air.length,3);
  assert.equal(f.waves.length,1);assert.equal(f.buffers.length,1);
  const depth=[...f.oscillators[0].outputs][0],bend=(Math.round(.75*16383)-8192)/8192*200;
  for (let i=0;i<notes.length;i++) {
    const [a,b]=courses.slice(2*i,2*i+2);
    assert.equal(a.frequency.value,440*2**((notes[i]-69)/12));
    assert.equal(a.frequency.value,b.frequency.value);
    assert.ok(Math.abs(.68*a.detune.value+.32*b.detune.value-bend)<1e-10);
    assert.ok(Math.abs(b.detune.value-a.detune.value-7)<1e-10);
    assert.ok(depth.outputs.has(a.detune)&&depth.outputs.has(b.detune));
  }
  const settings=out.configureSynth({resonance:2.5});
  assert.equal(out.setTone("ney"),"ney");
  assert.throws(()=>out.setTone("unknown"),/tone/);
  assert.equal(out.tone,"ney");assert.equal(out.synthSettings,settings);
  out.updateControls(notes,{sustain:1});
  assert.equal(f.oscillators.length,7);
  out.updateControls([],{sustain:1});
  assert.ok(courses.every(c=>c.stopAt===undefined));
  out.updateControls([57],{sustain:1});
  assert.equal(f.oscillators.length,8);
  assert.ok(courses.slice(0,2).every(c=>c.stopAt===.008));
  assert.ok(courses.slice(2).every(c=>c.stopAt===undefined));
  assert.notEqual(f.oscillators.at(-1).wave,courses[0].wave);
  out.updateControls([],{});
  assert.ok(courses.slice(2).every(c=>c.stopAt===.57));
  assert.equal(f.oscillators.at(-1).stopAt,.19);
  out.silence();assert.equal(depth.outputs.size,0);
  await out.close();assert.ok(f.nodes.every(n=>n.outputs.size===0));
  assert.throws(()=>out.setTone("oud"),/closed/);
});

test("bell modes glide together and tone changes do not glide a departing instrument into a new attack",async()=>{
  const f=audio(),out=await f.open("glockenspiel",["portamento","pitch"]);
  out.updateControls([57.3],{portamento:1,pitch:.7});
  const modes=f.oscillators.slice(1),ratios=[1,2.76,5.4,8.93,13.34];
  assert.equal(modes.length,ratios.length);
  f.context.currentTime=1;
  out.updateControls([60.6],{portamento:1,pitch:1});
  for (const [i,source] of modes.entries()) {
    assert.equal(source.frequency.end,1.6);
    assert.equal(source.frequency.value,440*2**((60.6-69)/12)*ratios[i]);
    assert.ok(source.detune.value>199);
  }
  out.setTone("triangle");out.updateControls([62],{portamento:1});
  assert.equal(f.oscillators.at(-1).type,"triangle");
  assert.ok(modes.every(source=>source.stopAt>1));
  f.context.state="interrupted";f.context.dispatchEvent(new Event("statechange"));
  assert.ok(f.oscillators.slice(1).every(source=>source.outputs.size===0));
  await out.close();
});

test("repeated sustained chords stay bounded and source removal stops every pitched and noise layer",async()=>{
  const f=audio(),out=await f.open("baglama",["sustain"]);
  out.update([],1);
  for (let i=0;i<130;i++) {
    const pitch=44+i%32;
    out.updateSource("song:melody",[pitch,pitch+4.1,pitch+7.02],{rearticulate:true});
  }
  const active=node=>node.outputs.size>0;
  assert.ok(f.oscillators.slice(1).filter(active).length<=48);
  assert.ok(f.air.filter(active).length<=24);
  assert.equal(f.waves.length,1);assert.equal(f.buffers.length,1);
  out.releaseSource("song:melody");
  assert.ok(f.oscillators.slice(1).every(node=>!active(node)));
  assert.ok(f.air.every(node=>!active(node)));
  await out.close();assert.ok(f.nodes.every(node=>!active(node)));
});
