import test from "node:test";
import assert from "node:assert/strict";
import {getGestureLegend,defaultFingerSlots} from "../Resources/gesture-player/music.mjs";
import {studioScales} from "../Resources/gesture-player/scale-catalog.mjs";
import {createGestureOutput} from "../Resources/gesture-player/output.mjs";

const world=Object.entries(studioScales).filter(([id])=>!id.startsWith("classical.")&&!id.startsWith("jazz."));
const receiver=()=>({id:"world-audit",state:"connected",messages:[],send(bytes){this.messages.push([...bytes]);}});
const isKind=(message,kind)=>(message[0]>>4)===kind;
const bendValue=message=>message[1]+(message[2]<<7);

function audio() {
  const param=()=>({value:0,setTargetAtTime(value){this.value=value;},cancelScheduledValues(){},cancelAndHoldAtTime(){}});
  const node=()=>({connections:new Set(),connect(target){this.connections.add(target);},disconnect(target){
    if(target)this.connections.delete(target);else this.connections.clear();}});
  const oscillators=[];
  const context={state:"running",currentTime:1,sampleRate:48000,destination:node(),
    createGain:()=>({...node(),gain:param()}),createBiquadFilter:()=>({...node(),frequency:param(),Q:param()}),
    createOscillator(){const oscillator={...node(),frequency:param(),detune:param(),stops:0,
      start(){},stop(){this.stops++;}};oscillators.push(oscillator);return oscillator;},
    async close(){this.state="closed";}};
  return {context,oscillators};
}

test("Furkan's Ney preserves the eight pitches from A4 in the Turkish group",()=>{
  const ney=studioScales["tr.furkans-ney"];
  assert.equal(ney.label,"Furkan's Ney");
  assert.equal(ney.group,studioScales["tr.rast"].group);
  assert.equal(ney.equalDivisions,53);
  assert.equal(ney.octavePeriodic,true);
  assert.deepEqual(ney.steps.map(step=>Math.round(69+step)),[69,71,72,73,74,75,76,79]);
  [0,9,13,17,22,26,31,44].forEach((n,i)=>assert.ok(Math.abs(ney.steps[i]-n*12/53)<1e-10));
});

test("every native-exported World degree retains an independent synth frequency and MIDI bend",async()=>{
  assert.equal(world.length,101);
  assert.equal(Object.keys(studioScales).length,134);
  for(const [id,scale] of world) {
    for(let start=0;start<scale.steps.length;start+=12) {
      const pitches=scale.steps.slice(start,start+12).map(step=>48+step);
      const port=receiver(),fixture=audio();
      const midi=await createGestureOutput({mode:"midi",port,channel:1,microtonal:true,helper:null});
      const synth=await createGestureOutput({mode:"synth",helper:null,audioFactory:()=>fixture.context});
      try {
        assert.equal(midi.update(pitches),0,id+" refused an available member");
        synth.update(pitches);
        const attacks=port.messages.filter(message=>isKind(message,9));
        assert.equal(attacks.length,pitches.length,id);
        assert.equal(new Set(attacks.map(message=>message[0]&15)).size,pitches.length,id);
        assert.equal(fixture.oscillators.length,pitches.length+1,id);
        attacks.forEach((note,index)=>{
          const channel=note[0]&15;
          const bend=port.messages.find(message=>message[0]===(0xe0|channel));
          assert.ok(bend,id+" lacks a per-note bend");
          const actual=note[1]+(bendValue(bend)-8192)/4096;
          assert.ok(Math.abs(actual-pitches[index])*100<.013,id+" altered a chord member");
          const expected=440*2**((pitches[index]-69)/12);
          assert.equal(fixture.oscillators[index+1].frequency.value,expected,id);
        });
      } finally {await midi.close();await synth.close();}
      assert.equal(port.messages.filter(message=>isKind(message,8)).length,pitches.length,id);
      assert.ok(fixture.oscillators.every(oscillator=>oscillator.connections.size===0),id);
    }
  }
});

test("the score and AEU song references keep written microtonal notes distinct",()=>{
  const score=studioScales["tr.nihavend-song53"],aeu=studioScales["tr.nihavend-song-aeu"];
  const steps=[0,9,13,22,26,31,35,39,44,48];
  assert.equal(score.equalDivisions,53);assert.equal(aeu.equalDivisions,undefined);
  score.steps.forEach((value,i)=>assert.ok(Math.abs(value-steps[i]*12/53)<1e-12));
  const ratios=[1,9/8,32/27,4/3,1024/729,3/2,128/81,32768/19683,16/9,4096/2187];
  aeu.steps.forEach((value,i)=>assert.ok(Math.abs(2**(value/12)-ratios[i])<1e-12));
  assert.ok(Math.abs(score.steps[9]-(11+9.433962264/100))>.22,"Initial F-sharp proposal silently replaced the score");
  assert.ok(!score.steps.includes(4),"XML grace accidental was dropped");
  assert.ok(Math.abs(score.steps[7]-8.5)>.3,"A one-comma flat became a literal quarter-tone flat");
});

for(const id of ["tr.nihavend-song53","tr.nihavend-song-aeu"])
test(id+" preserves all chord-member tunings through bend, vibrato and sustain",async()=>{
  const pitches=studioScales[id].steps.map(step=>67+step);
  const controllers=["pitch","vibrato","sustain"],port=receiver(),fixture=audio();
  const midi=await createGestureOutput({mode:"midi",port,microtonal:true,helperTarget:"camera",controllers});
  const synth=await createGestureOutput({mode:"synth",controllers,audioFactory:()=>fixture.context});
  try {
    midi.updateControls(pitches,{});synth.updateControls(pitches,{});
    const attacks=port.messages.filter(message=>isKind(message,9));
    const channels=attacks.map(message=>message[0]&15);
    const initial=channels.map(channel=>bendValue(port.messages.find(message=>message[0]===(0xe0|channel))));
    const frequencies=fixture.oscillators.slice(1).map(oscillator=>oscillator.frequency.value);
    const count=port.messages.length;
    const controls={pitch:.75,vibrato:.6,sustain:1};
    midi.updateControls(pitches,controls);synth.updateControls(pitches,controls);
    const after=port.messages.slice(count);
    assert.ok(after.every(message=>!isKind(message,9)),"Controls retriggered the chord");
    const shifts=channels.map((channel,index)=>{
      const bend=after.find(message=>message[0]===(0xe0|channel));
      assert.ok(bend);return bendValue(bend)-initial[index];
    });
    assert.equal(new Set(shifts).size,1,"Wheel changed the intervals between voices");
    for(const channel of channels) assert.ok(after.some(message=>message[0]===(0xb0|channel)&&message[1]===77&&message[2]>0));
    assert.deepEqual(fixture.oscillators.slice(1).map(oscillator=>oscillator.frequency.value),frequencies);
    assert.ok(fixture.oscillators.slice(1).every(oscillator=>oscillator.detune.value>99));
    midi.updateControls([],controls);synth.updateControls([],controls);
    assert.equal(port.messages.filter(message=>isKind(message,8)).length,0,"Lift lost a sustained member");
    assert.ok(fixture.oscillators.slice(1).every(oscillator=>oscillator.stops===0));
    midi.updateControls([],{});synth.updateControls([],{});
    assert.equal(port.messages.filter(message=>isKind(message,8)).length,pitches.length);
    for(const channel of channels) {
      assert.equal(bendValue(port.messages.filter(message=>message[0]===(0xe0|channel)).at(-1)),8192);
      assert.equal(port.messages.filter(message=>message[0]===(0xb0|channel)&&message[1]===77).at(-1)[2],0);
    }
    assert.ok(fixture.oscillators.slice(1).every(oscillator=>oscillator.stops>0));
  } finally {await midi.close();await synth.close();}
});

test("per-finger octave changes double each synth frequency while retaining every MIDI cent offset",async()=>{
  const slot={name:"Independent voices",notes:[
    {midi:60,cents:-17},{midi:64,cents:13.25},{midi:67,cents:-4.125}
  ],inversion:1};
  const chord = octaveOffset => getGestureLegend({
    chordSlots:[{...slot,octaveOffset},...defaultFingerSlots.slice(1)]
  }).fingers[0].pitches;
  const base=chord(0),high=chord(1);
  const fixture=audio(),port=receiver();
  const synth=await createGestureOutput({mode:"synth",helper:null,audioFactory:()=>fixture.context});
  const midi=await createGestureOutput({mode:"midi",microtonal:true,helper:null,port});
  try {
    midi.update(base);synth.update(base);
    const first=fixture.oscillators.slice(1).map(osc=>osc.frequency.value);
    midi.update(high);synth.update(high);
    const frequencies=fixture.oscillators.slice(-high.length).map(osc=>osc.frequency.value);
    assert.equal(first.length,high.length);
    for (const [index,pitch] of high.entries()) {
      assert.ok(Math.abs(frequencies[index]-2*first[index])<1e-8);
      assert.ok(Math.abs(frequencies[index]-440*2**((pitch-69)/12))<1e-8);
    }
    assert.equal(port.messages.filter(msg=>isKind(msg,8)).length,base.length);
    const attacks=port.messages.filter(msg=>isKind(msg,9)).slice(-high.length);
    assert.equal(new Set(attacks.map(msg=>msg[0]&15)).size,high.length);
    for(const [index,msg] of attacks.entries()) {
      const channel=msg[0]&15;
      const bend=port.messages.filter(m=>m[0]===(0xe0|channel)).at(-1);
      assert.ok(Math.abs(msg[1]+(bendValue(bend)-8192)/4096-high[index])<.00013);
    }
  } finally {await midi.close();await synth.close();}
  assert.equal(port.messages.filter(m=>isKind(m,8)).length,base.length+high.length);
});
