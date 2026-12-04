import test from "node:test";
import assert from "node:assert/strict";
import {createGestureOutput} from "../Resources/gesture-player/output.mjs";
import {createExpressiveHelpers} from "../Resources/gesture-player/expressive-helpers.mjs";

function port() {
  return {type:"output",state:"connected",id:"logic",sent:[],send(bytes){this.sent.push([...bytes]);}};
}
class Keyboard extends EventTarget {
  type="input"; state="connected";
  midi(...data) { const event=new Event("midimessage"); event.data=data; this.dispatchEvent(event); }
}
const ids=["modulation","filter","pitch","sustain"];
const hand=(values={})=>({x:.5,y:.5,expression:.6,filter:.4,pinched:false,stableCount:4,...values});

test("one palm moves expression and filter together without reattacking the held chord",async()=>{
  const p=port(), mapper=createExpressiveHelpers({mode:"chord"});
  const out=await createGestureOutput({mode:"midi",port:p,controllers:["expression","filter"],helperTarget:"camera"});
  out.updateControls([60,64,67],mapper.update(hand()));
  const attackCount=p.sent.length;
  out.updateControls([60,64,67],mapper.update(hand({filter:.8,expression:1})));
  assert.deepEqual(p.sent.slice(attackCount),[[176,11,127],[176,74,102]]);
  await out.close();
  assert.equal(p.sent.filter(([b])=>b===128).length,3);
});
test("microtonal chord expression is delivered to each member without disturbing tuning",async()=>{
  const p=port();
  const out=await createGestureOutput({mode:"midi",port:p,microtonal:true,controllers:["expression","filter"],helperTarget:"camera"});
  out.updateControls([60.25,63.5,67],{expression:.8,filter:.9});
  assert.ok(p.sent.some(([b,cc,v])=>b===177&&cc===74&&v===114));
  assert.ok(p.sent.some(([b,a,c])=>b===225&&a===0&&c===72));
  const from=p.sent.length;
  out.updateControls([60.25,63.5,67],{expression:.4,filter:.2});
  assert.equal(p.sent.length-from,6);
  assert.ok(p.sent.slice(from).every(([b])=>b>=177&&b<=179));
  await out.close();
});
test("pinch bends relative to its start and returns on release; a fist cannot also bend",()=>{
  const x=createExpressiveHelpers({mode:"keyboard"});
  assert.equal(x.update(hand({pinched:true,x:.2})).pitch,.5);
  assert.ok(x.update(hand({pinched:true,x:.3})).pitch>.65);
  assert.equal(x.update(hand()).pitch,undefined);
  const pedal=x.update(hand({pinched:true,stableCount:0}));
  assert.equal(pedal.sustain,1);assert.equal(pedal.pitch,undefined);
  assert.equal(x.update(hand()).sustain,0);
  assert.deepEqual(x.update(null),{});
});
test("latch toggles only on rising fist edges after a recognized non-fist and resets on loss",()=>{
  const x=createExpressiveHelpers({mode:"keyboard",sustainMode:"latch"});
  assert.equal(x.update(hand({stableCount:0})).sustain,0);
  x.update(hand());
  for(let i=0;i<3;i++)assert.equal(x.update(hand({stableCount:0})).sustain,1);
  assert.equal(x.update(hand()).sustain,1);
  assert.equal(x.update(hand({stableCount:0})).sustain,0);
  x.update(hand());x.update(hand({stableCount:0}));assert.deepEqual(x.update(null),{});
  assert.equal(x.update(hand()).sustain,0);
});
test("a camera pedal release and loss cannot cut a physical pedal, move its wheel or stop held keyboard notes",async()=>{
  const p=port(), k=new Keyboard();
  const out=await createGestureOutput({mode:"midi",port:p,channel:2,keyboardInput:k,controllers:ids});
  k.midi(145,61,89);k.midi(177,64,127);k.midi(225,0,80);k.midi(177,74,83);k.midi(177,1,30);
  out.updateControls([],{sustain:1,pitch:.75,filter:.7,modulation:.5});
  assert.equal(p.sent.filter(([b])=>b===225).at(-1)[2],111);
  const from=p.sent.length;
  out.updateControls([],{sustain:0});out.silence();
  assert.ok(!p.sent.slice(from).some(([s,c])=>s===129 || s===177&&c===64));
  assert.deepEqual(p.sent.filter(([b])=>b===225).at(-1),[225,0,80]);
  assert.deepEqual(p.sent.filter(([b,c])=>b===177&&c===74).at(-1),[177,74,83]);
  k.midi(129,61,27);k.midi(177,64,0);
  assert.deepEqual(p.sent.slice(-2),[[129,61,27],[177,64,0]]);
  await out.close();
});
test("disconnect stops the keyboard bridge and releases only notes belonging to its selected channel",async()=>{
  const p=port(),k=new Keyboard();let errors=0;
  const out=await createGestureOutput({mode:"midi",port:p,keyboardInput:k,controllers:ids,onKeyboardError:()=>errors++});
  k.midi(145,50,80);k.midi(144,60,90);k.midi(176,64,127);k.midi(144,63,90);
  k.state="disconnected";k.dispatchEvent(new Event("statechange"));
  assert.equal(errors,1);assert.ok(p.sent.some(([s,c,v])=>s===176&&c===64&&v===0));
  assert.deepEqual(p.sent.filter(([b])=>(b&240)===128),[[128,60,0],[128,63,0]]);
  assert.ok(p.sent.every(([b,c])=>(b&15)===0&&c!==123));
  const before=p.sent.length;k.midi(144,65,99);await out.close();assert.equal(before,p.sent.length);
});
test("a held keyboard note whose release failed is retried on its original MIDI destination",async()=>{
  const p=port(),k=new Keyboard();
  const out=await createGestureOutput({mode:"midi",port:p,keyboardInput:k,controllers:ids});
  k.midi(144,61,100);k.midi(176,64,127);p.state="disconnected";
  await assert.rejects(out.close());
  const replacement=port();await out.close(replacement);
  assert.ok(replacement.sent.some(([s,k])=>s===128&&k===61));
  assert.ok(replacement.sent.some(([s,k,v])=>s===176&&k===64&&v===0));
});
test("positional helper and second helper remain compatible",async()=>{
  const p=port(),out=await createGestureOutput({mode:"midi",port:p,helper:"filter",secondHelper:"pitch"});
  out.update([60],1,.5);
  assert.deepEqual(p.sent,[[176,74,127],[224,0,64],[144,60,90]]);
  await out.close();
});
test("the same named virtual MIDI bus cannot feed itself through the keyboard bridge",async()=>{
  const p=port(),k=new Keyboard();
  Object.assign(k,{name:"IAC Driver Bus 1",id:"bus-in"});
  Object.assign(p,{name:"IAC Driver Bus 1",id:"bus-out"});
  await assert.rejects(createGestureOutput({mode:"midi",port:p,keyboardInput:k,controllers:ids}),/feedback/);
  assert.deepEqual(p.sent,[]);
});
