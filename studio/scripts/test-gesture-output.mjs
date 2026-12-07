import test from "node:test";
import assert from "node:assert/strict";
import {getGestureLegend} from "../Resources/gesture-player/music.mjs";
import {createGestureOutput} from "../Resources/gesture-player/output.mjs";

function receiver(id="logic") {
  return {id,name:id,state:"connected",messages:[],send(message){this.messages.push([...message]);}};
}

test("shared camera pitch has a single scoped note lifecycle; common chord tones survive",async()=>{
  const port=receiver(), out=await createGestureOutput({mode:"midi",port,channel:3});
  assert.deepEqual(port.messages,[]);
  out.update([60,60,64,67]);out.update([60,67]);out.update([60,67]);
  assert.deepEqual(port.messages,[[0x92,60,90],[0x92,64,90],[0x92,67,90],[0x82,64,0]]);
  await out.close();await out.close();out.silence();
  assert.deepEqual(port.messages.slice(-2),[[0x82,60,0],[0x82,67,0]]);
  assert.throws(()=>out.update([]),/closed/);
});

test("microtonal triad gets independent bends, neutralizes after note off and retains common voices", async()=>{
  const port=receiver(),out=await createGestureOutput({mode:"midi",port,microtonal:true});
  out.update([60,63.5,67]);
  assert.deepEqual(port.messages,[[0xe1,0,64],[0x91,60,90],[0xe2,0,48],[0x92,64,90],[0xe3,0,64],[0x93,67,90]]);
  out.update([60,67,69.25]);
  assert.deepEqual(port.messages.slice(6),[[0x82,64,0],[0xe2,0,64],[0xe2,0,72],[0x92,69,90]]);
  await out.close();
  assert.deepEqual(port.messages.slice(-4),[[0x81,60,0],[0x83,67,0],[0x82,69,0],[0xe2,0,64]]);
});

test("two independent Helpers can release one without centering the other",async()=>{
  const port=receiver(),out=await createGestureOutput({mode:"midi",port,helper:"pitch",secondHelper:"sustain"});
  out.update([],1,1);out.update([],1,.5);out.update([],null,.5);out.update([],null,.4);
  assert.deepEqual(port.messages,[[0xe0,127,127],[0xb0,64,127],[0xe0,0,64],[0xb0,64,0]]);
  await out.close();assert.equal(port.messages.length,4);
  await assert.rejects(createGestureOutput({mode:"midi",port,helper:"pitch",secondHelper:"pitch"}),/distinct/);
});

test("split notes skip the drum channel and leave keyboard pitch bend on the selected channel",async()=>{
  const port=receiver(),out=await createGestureOutput({mode:"midi",port,channel:9,splitHelper:true,helper:"pitch"});
  out.update([60],1);out.update([60],null);
  assert.deepEqual(port.messages,[[0xe8,127,127],[0x9a,60,90],[0xe8,0,64]]);
  await out.close();assert.deepEqual(port.messages.at(-1),[0x8a,60,0]);
});

test("expression and filter return to their original neutral values on release",async()=>{
  const port=receiver(),out=await createGestureOutput({mode:"midi",port,channel:16,helper:"filter",secondHelper:"expression"});
  out.update([],.2,.25);out.update([],.2,.25);out.silence();out.silence();
  assert.deepEqual(port.messages,[[0xbf,74,25],[0xbf,11,32],[0xbf,74,64],[0xbf,11,127]]);
});

test("reject incompatible or malformed pitches and release the playing MIDI notes",async()=>{
  const port=receiver(),out=await createGestureOutput({mode:"midi",port});
  out.update([60]);assert.throws(()=>out.update([60.5]),/microtonal/);
  assert.deepEqual(port.messages,[[0x90,60,90],[0x80,60,0]]);
  assert.throws(()=>out.update([128]),/range/);
  assert.throws(()=>out.update([NaN]),/range/);
  assert.throws(()=>out.update(Array.from({length:25},(_,i)=>i)),/Too many/);
  assert.throws(()=>out.update([60],NaN),/Invalid helper value/);
  assert.equal(port.messages.length,2);
});

test("partial Note Off failure does not release other people's channels; retry requires original port",async()=>{
  const port=receiver(),out=await createGestureOutput({mode:"midi",port,microtonal:true,helper:"pitch"});
  out.update([60.5,67],.75);
  const normalSend=port.send;
  port.send=function(msg){if(msg[0]===0x81)throw Error("lost");normalSend.call(this,msg);};
  await assert.rejects(out.close(),/Release pending/);
  assert.deepEqual(port.messages.slice(-2),[[0x82,67,0],[0xe0,0,64]]);
  const other=receiver("other");assert.throws(()=>out.silence(other),/original MIDI/);assert.deepEqual(other.messages,[]);
  const same=receiver();await out.close(same);
  assert.deepEqual(same.messages,[[0x81,61,0],[0xe1,0,64]]);
});

test("uncertain pitch bend from a failed onset is neutralized even when no note was sent",async()=>{
  const port=receiver(),out=await createGestureOutput({mode:"midi",port,microtonal:true});
  port.send=function(msg){if(msg[0]===0xe1 && msg[2]!==64)throw Error("lost");this.messages.push(msg);};
  assert.throws(()=>out.update([60.5]),/lost/);
  assert.deepEqual(port.messages,[[0xe1,0,64]]);
});

function audioFixture(){
  const param=()=>({value:0,setTargetAtTime(v){this.value=v;},cancelScheduledValues(){}});
  const node=()=>({connect(){},disconnect(){this.disconnected=true;}});
  const oscillators=[];
  const ctx={state:"running",currentTime:1,destination:node(),closed:0,
    createGain:()=>({...node(),gain:param()}),createBiquadFilter:()=>({...node(),frequency:param(),Q:param()}),
    createOscillator(){const osc={...node(),frequency:param(),detune:param(),starts:0,stops:0,start(){this.starts++;},stop(){this.stops++;}};oscillators.push(osc);return osc;},
    async close(){this.closed++;this.state="closed";}};
  return {ctx,oscillators};
}

test("local oscillator receives exact fractional pitch, scoped release and pitch Helper without MIDI",async()=>{
  const {ctx,oscillators}=audioFixture();
  const out=await createGestureOutput({mode:"synth",tone:"sine",helper:"pitch",audioFactory:()=>ctx});
  assert.equal(oscillators.length,1); // Control-rate vibrato oscillator is never connected to the speakers.
  out.update([69.5,76],1);
  assert.equal(oscillators[1].frequency.value,440*2**(.5/12));
  assert.ok(oscillators[1].detune.value>199);
  out.update([76],null);assert.equal(oscillators[1].stops,1);assert.equal(oscillators[2].stops,0);
  assert.equal(oscillators[2].detune.value,0);
  await out.close();assert.equal(ctx.closed,1);assert.equal(oscillators[2].stops,1);
});

test("local sustained arpeggio is voice bounded and pedal release frees lifted notes",async()=>{
  const {ctx,oscillators}=audioFixture();
  const out=await createGestureOutput({mode:"synth",helper:"sustain",audioFactory:()=>ctx});
  for(let n=40;n<80;n++)out.update([n],1);
  assert.equal(oscillators.slice(1).filter(o=>!o.stops).length,12);
  out.update([79],null);assert.equal(oscillators.slice(1).filter(o=>!o.stops).length,1);
  await out.close();assert.equal(oscillators.filter(o=>!o.stops).length,0);
});

test("repeated synth pinch releases and reattacks under sustain reuse their oscillator",async()=>{
  const {ctx,oscillators}=audioFixture();
  const out=await createGestureOutput({mode:"synth",helper:"sustain",audioFactory:()=>ctx});
  for(let i=0;i<512;i++) { out.update([60],1); out.update([],1); }
  assert.equal(oscillators.length,2);
  assert.equal(oscillators[1].stops,0);
  out.update([],null);
  assert.equal(oscillators[1].stops,1);
  await out.close();
});

test("concurrent synth close calls close once and fence new updates",async()=>{
  const {ctx}=audioFixture(),out=await createGestureOutput({mode:"synth",audioFactory:()=>ctx});
  const first=out.close(), second=out.close();
  assert.throws(()=>out.update([60]),/closed/);
  await Promise.all([first,second]);assert.equal(ctx.closed,1);
});

test("blocked audio activation keeps Stop available and an explicit later gesture can enable the synth", async () => {
  const {ctx,oscillators}=audioFixture();
  ctx.state="suspended";
  let permitted=false, settleInitial;
  ctx.resume=() => {
    if (!permitted) return new Promise(resolve=>{settleInitial=resolve;});
    ctx.state="running";
    settleInitial?.();
    return Promise.resolve();
  };
  const out=await createGestureOutput({mode:"synth",audioFactory:()=>ctx});
  assert.equal(out.audioState,"suspended");
  out.update([60]);
  assert.equal(oscillators.length,1);
  permitted=true;
  assert.equal(await out.resumeAudio(),true);
  out.update([60]);
  assert.equal(oscillators.length,2);
  await out.close();
  assert.equal(ctx.closed,1);
  await assert.rejects(out.resumeAudio(),/closed/);
});

test("interrupted synth retires held voices and plays only a fresh gesture after recovery", async () => {
  const {ctx,oscillators}=audioFixture(), events=new EventTarget(), states=[];
  ctx.addEventListener=events.addEventListener.bind(events);
  ctx.removeEventListener=events.removeEventListener.bind(events);
  ctx.resume=async()=>{ctx.state="running";events.dispatchEvent(new Event("statechange"));};
  const out=await createGestureOutput({mode:"synth",helper:"sustain",audioFactory:()=>ctx,onAudioState:state=>states.push(state)});
  out.update([60],1);
  ctx.state="interrupted"; events.dispatchEvent(new Event("statechange"));
  assert.equal(oscillators[1].stops,1);
  out.update([67],1);
  assert.equal(oscillators.length,2);
  await out.resumeAudio();
  assert.equal(oscillators.length,2);
  out.update([64],null);
  assert.equal(oscillators.length,3);
  assert.equal(oscillators[2].frequency.value,440*2**((64-69)/12));
  await out.close();
  const count=states.length;
  events.dispatchEvent(new Event("statechange"));
  assert.equal(states.length,count);
  assert.ok(states.includes("interrupted"));
});

test("audio interruption disconnects already fading notes and drops their completion callbacks", async () => {
  const {ctx,oscillators}=audioFixture(), events=new EventTarget();
  ctx.addEventListener=events.addEventListener.bind(events);
  ctx.removeEventListener=events.removeEventListener.bind(events);
  ctx.resume=async()=>{ctx.state="running";};
  const out=await createGestureOutput({mode:"synth",audioFactory:()=>ctx});
  out.update([60]);
  out.update([]);
  const fadingVoice=oscillators[1];
  assert.equal(fadingVoice.stops,1);
  assert.equal(fadingVoice.disconnected,undefined);
  assert.equal(typeof fadingVoice.onended,"function");
  ctx.state="interrupted";
  events.dispatchEvent(new Event("statechange"));
  assert.equal(fadingVoice.disconnected,true);
  assert.equal(fadingVoice.onended,null);
  await out.resumeAudio();
  assert.equal(oscillators.length,2);
  out.update([64]);
  assert.equal(oscillators.length,3);
  await out.close();
  assert.equal(oscillators[2].onended,null);
});

test("Stop closes a synth whose first resume promise is still pending", async () => {
  const {ctx,oscillators}=audioFixture();
  ctx.state="suspended";
  let settle;
  ctx.resume=()=>new Promise(resolve=>{settle=resolve;});
  const out=await createGestureOutput({mode:"synth",audioFactory:()=>ctx});
  await out.close();
  settle();
  await Promise.resolve();
  assert.equal(ctx.closed,1);
  assert.equal(oscillators.filter(voice=>!voice.stops).length,0);
  assert.throws(()=>out.update([60]),/closed/);
});

test("own pedal holds lifted fractional members while new notes take other members",async()=>{
  const port=receiver(),out=await createGestureOutput({mode:"midi",port,channel:8,microtonal:true,helper:"modulation",secondHelper:"sustain"});
  out.update([60.25,63.5],null,1);
  assert.deepEqual(port.messages,[[0xb7,64,127],[0xe8,0,72],[0x98,60,90],[0xea,0,48],[0x9a,64,90]]);
  port.messages=[];
  out.update([63.5],null,.5); // Within pedal hysteresis.
  assert.deepEqual(port.messages,[]);
  out.update([67.25,63.5],null,1);
  assert.deepEqual(port.messages,[[0xeb,0,72],[0x9b,67,90]]);
  port.messages=[];
  out.update([63.5],null,null);
  assert.deepEqual(port.messages,[[0xb7,64,0],[0x88,60,0],[0xe8,0,64],[0x8b,67,0],[0xeb,0,64]]);
  port.messages=[];
  await out.close();
  assert.deepEqual(port.messages,[[0x8a,64,0],[0xea,0,64]]);
});

test("retriggers during microtonal sustain are balanced on the same member without changing its bend", async()=>{
  const port=receiver(),out=await createGestureOutput({mode:"midi",port,microtonal:true,helper:"sustain"});
  out.update([60.25,60.375],1);
  const start=port.messages.length;
  for(let i=0;i<64;i++) {out.update([60.375],1);out.update([60.25,60.375],1);}
  const retriggers=port.messages.slice(start);
  assert.equal(retriggers.length,128);
  for(let i=0;i<retriggers.length;i+=2) assert.deepEqual(retriggers.slice(i,i+2),[[0x81,60,0],[0x91,60,90]]);
  port.messages=[];await out.close();
  assert.deepEqual(port.messages,[[0xb0,64,0],[0x81,60,0],[0xe1,0,64],[0x82,60,0],[0xe2,0,64]]);
});

test("saturated microtonal sustain waits, keeps held notes and drops withdrawn waiting gestures",async()=>{
  const port=receiver(),out=await createGestureOutput({mode:"midi",port,microtonal:true,helper:"sustain"});
  const held=30.25,waiting=80.25,withdrawn=81.25;
  out.update([held],1);
  // Fourteen available members when the primary channel and drums are excluded.
  for(let i=0;i<13;i++) assert.equal(out.update([held,40.25+i],1),0);
  const noteOns=port.messages.filter(m=>(m[0]>>4)===9);
  assert.equal(new Set(noteOns.map(m=>m[0])).size,14);
  assert.ok(noteOns.every(m=>m[0]!==0x90 && m[0]!==0x99));
  port.messages=[];
  assert.equal(out.update([held,waiting,withdrawn],1),2);
  assert.equal(out.update([held,waiting],1),1);
  assert.deepEqual(port.messages,[]);
  assert.equal(out.update([held,waiting],0),0);
  assert.deepEqual(port.messages[0],[0xb0,64,0]);
  assert.ok(!port.messages.some(m=>m[0]===0x81 && m[1]===30));
  assert.deepEqual(port.messages.filter(m=>(m[0]>>4)===9),[[0x92,80,90]]);
  await out.close();
});

test("failed primary pedal release freezes note and bend debt until the original destination confirms pedal-up",async()=>{
  const port=receiver(),out=await createGestureOutput({mode:"midi",port,channel:16,microtonal:true,helper:"sustain",secondHelper:"filter"});
  out.update([70.25,72.5],1,.3);out.update([],1,.3);
  port.messages=[];
  const send=port.send;port.send=function(msg){if(msg[0]===0xbf && msg[1]===64)throw Error("lost pedal");send.call(this,msg);};
  await assert.rejects(out.close(),/Release pending/);
  assert.deepEqual(port.messages,[[0xbf,74,64]]);
  const other=receiver("elsewhere");
  assert.throws(()=>out.silence(other),/original MIDI destination/);
  assert.deepEqual(other.messages,[]);
  const reconnected=receiver();await out.close(reconnected);
  assert.deepEqual(reconnected.messages,[[0xbf,64,0],[0x80,70,0],[0xe0,0,64],[0x81,73,0],[0xe1,0,64]]);
});

test("a player that did not send sustain never emits a pedal release on another musician's behalf",async()=>{
  const port=receiver(),out=await createGestureOutput({mode:"midi",port,microtonal:true,helper:"sustain"});
  out.update([60.25],null);out.update([],null);await out.close();
  assert.deepEqual(port.messages,[[0xe1,0,72],[0x91,60,90],[0x81,60,0],[0xe1,0,64]]);
});

test("three native 128-EDO degrees on the same MIDI key retain independent tuning under wheel and pedal", async () => {
  const pitches = getGestureLegend({scale:"edo.128"}).fingers[0].pitches;
  assert.deepEqual(pitches, [60, 60.1875, 60.375]);
  const port = receiver(), out = await createGestureOutput({mode:"midi", port, microtonal:true,
    helperTarget:"camera", controllers:["pitch","sustain"]});
  out.updateControls(pitches, {pitch:.5, sustain:1});
  const messages = type => port.messages.filter(bytes => (bytes[0] & 0xf0) === type);
  const on = messages(0x90);
  assert.deepEqual(on, [[0x91,60,90],[0x92,60,90],[0x93,60,90]]);
  const bends = () => messages(0xe0).map(([,lo,hi]) => (hi << 7) | lo);
  assert.deepEqual(bends(), [8192,8960,9728]);
  port.messages.length = 0;
  out.updateControls([], {pitch:1, sustain:1});
  assert.deepEqual(bends(), [14335,15103,15871]);
  assert.deepEqual(messages(0x80), []);
  out.silence();
  assert.deepEqual(messages(0x80), [[0x81,60,0],[0x82,60,0],[0x83,60,0]]);
  assert.deepEqual(bends().slice(-3), [8192,8192,8192]);
  await out.close();
});

test("sequencer channel 10 and microtonal chord owners release independently and retry the original port",async()=>{
  const port=receiver(), out=await createGestureOutput({mode:"midi",port,channel:1,microtonal:true,helper:null});
  const triad=[55,55+13*12/53,55+31*12/53];
  out.updateSource("accompaniment:arp",triad,{velocity:100});
  out.drumHit({id:"kick",note:36,velocity:112});
  out.drumHit({id:"hat",note:42,velocity:88});
  const attacks=port.messages.filter(([s])=>(s>>4)===9);
  for(const [i,target] of triad.entries()){
    const [s,n]=attacks[i], bend=port.messages.findLast(([status])=>status===0xe0+(s&15));
    assert.ok(Math.abs(n+(bend[1]+128*bend[2]-8192)/4096-target)<.00013);
  }
  assert.deepEqual(attacks.slice(-2),[[0x99,36,112],[0x99,42,88]]);
  out.releaseSource("accompaniment:arp");
  assert.equal(port.messages.filter(([s])=>(s>>4)===8 && s!==0x89).length,3);
  assert.equal(port.messages.some(([s])=>s===0x89),false);
  port.state="disconnected";
  await assert.rejects(out.close(),/Reconnect/);
  const replacement=receiver("other");
  await assert.rejects(out.close(replacement),/original/);
  assert.equal(replacement.messages.length,0);
  const original=receiver();
  await out.close(original);
  assert.deepEqual(original.messages,[[0x89,36,0],[0x89,42,0]]);
});

function noteAndBend(port) {
  return port.messages.filter(([status]) => (status & 0xf0) !== 0xb0);
}
function rangeSetup(port,channel) {
  return port.messages.filter(([status,cc])=>status===0xb0+channel-1 && [101,100,6,38].includes(cc));
}
test("camera melody sends the highest played note and its cents on the selected channel; held notes resume",async()=>{
  const port=receiver(),out=await createGestureOutput({mode:"midi",port,channel:4,midiTuning:"melody",helper:null});
  out.updateSource("audition:chord",[60.25,{pitch:64.4,velocity:72}]);
  out.updateSource("accompaniment:arp",[78]);
  out.updateSource("song:accompaniment",[82]);
  assert.deepEqual(noteAndBend(port),[[0xe3,102,76],[0x93,64,72]]);
  out.updateSource("camera",[67.25]);
  out.releaseSource("camera");
  assert.deepEqual(noteAndBend(port).slice(-4),[[0x83,67,0],[0xe3,0,64],[0xe3,102,76],[0x93,64,72]]);
  assert.deepEqual(rangeSetup(port,4),[[0xb3,101,0],[0xb3,100,0],[0xb3,6,2],[0xb3,38,0],[0xb3,101,127],[0xb3,100,127]]);
  await out.close();
  assert.deepEqual(noteAndBend(port).slice(-2),[[0x83,64,0],[0xe3,0,64]]);
  assert.ok(port.messages.every(([status])=>(status&15)===3));
});

test("single-channel camera bend and pedal stay independent of base tuning across note changes",async()=>{
  const port=receiver(),out=await createGestureOutput({mode:"midi",port,midiTuning:"melody",microtonal:true,
    helperTarget:"camera",controllers:["sustain","pitch","expression"]});
  out.updateControls([60.25],{sustain:1,pitch:.5,expression:.75});
  out.updateControls([],{sustain:1,pitch:1,expression:.75});
  assert.deepEqual(noteAndBend(port),[[0xe0,0,72],[0x90,60,90],[0xe0,127,119]]);
  out.updateControls([62.25],{sustain:1,pitch:0,expression:.75});
  assert.deepEqual(noteAndBend(port).slice(-4),[[0x80,60,0],[0xe0,0,64],[0xe0,0,24],[0x90,62,90]]);
  out.updateControls([],{sustain:0,pitch:.5,expression:.75});
  assert.deepEqual(noteAndBend(port).slice(-2),[[0x80,62,0],[0xe0,0,64]]);
  assert.ok(!port.messages.some(([s,c])=>s===0xb0 && c===64));
  out.updateControls([65],{sustain:0,pitch:.5,expression:.75});
  assert.equal(rangeSetup(port,1).length,12);
  await out.close();
  assert.ok(port.messages.some(([s,c,v])=>s===0xb0 && c===11 && v===127));
});

test("explicit poly tuning sets RPN0 ±2 on members used by each phrase, preserving channel 10 and integer-only MIDI",async()=>{
  const port=receiver(),out=await createGestureOutput({mode:"midi",port,channel:8,microtonal:true,midiTuning:"poly",helper:null});
  out.update([60,64.4,66.65]);
  for(const ch of [9,11,12]) {
    assert.equal(rangeSetup(port,ch).length,6);
    const events=port.messages.filter(([s])=>(s&15)===ch-1);
    assert.deepEqual(events.slice(-2).map(([s])=>s&0xf0),[0xe0,0x90]);
  }
  out.update([60]);out.update([60,64.4]);assert.equal(rangeSetup(port,11).length,6);
  out.update([]);out.update([60]);assert.equal(rangeSetup(port,9).length,12);
  out.drumHit({note:36,velocity:84});await out.close();
  assert.deepEqual(port.messages.filter(([s])=>(s&15)===9),[[0x99,36,84],[0x89,36,0]]);
  const standardPort=receiver(),standard=await createGestureOutput({mode:"midi",port:standardPort,midiTuning:"poly",helper:null});
  standard.update([60,64]);assert.deepEqual(standardPort.messages,[[0x90,60,90],[0x90,64,90]]);
  await standard.close();
});

test("failure selecting the bend range releases RPN on the original destination after reconnect",async()=>{
  const port=receiver(),out=await createGestureOutput({mode:"midi",port,channel:2,midiTuning:"melody",helper:null});
  port.send=function(message){this.messages.push(message);if(message[1]===6){this.state="disconnected";throw Error("disconnected");}};
  assert.throws(()=>out.update([69.4]),/Release pending/);
  const reconnected=receiver();
  await out.close(reconnected);
  assert.deepEqual(reconnected.messages,[[0xb1,101,127],[0xb1,100,127]]);
  assert.ok(!port.messages.some(([s])=>(s&0xf0)===0x90));
  await assert.rejects(createGestureOutput({mode:"midi",port:reconnected,channel:10,midiTuning:"melody"}),/Channel 10/);
});
