import test from "node:test";
import assert from "node:assert/strict";
import {createGestureOutput} from "../Resources/gesture-player/output.mjs";
import {createExpressiveHelpers, createExpressiveHelperBank, expressiveControllerIDs,
  helperGestureOptions, defaultHelperGesture, resolveHelperGestures} from "../Resources/gesture-player/expressive-helpers.mjs";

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

test("every legacy keyboard Helper selection sends only its chosen controllers, with independent expression and modulation", () => {
  const all = ["modulation","expression","filter","pitch","sustain"];
  for (let mask=0; mask<32; mask++) {
    const selected = all.filter((_,index) => mask & (1<<index));
    const mapper = createExpressiveHelpers({mode:"keyboard",controllers:selected});
    const pose = hand({x:.33,pinched:true,proximity:.22,expression:.78});
    const controls = mapper.update(pose);
    assert.deepEqual(Object.keys(controls).sort(), [...selected].sort());
    if (selected.includes("modulation")) assert.equal(controls.modulation,.78);
    if (selected.includes("expression")) assert.equal(controls.expression,selected.includes("modulation") ? .22 : .78);
    assert.deepEqual(mapper.update(null),{});
  }
});

test("held finger chord can combine height-expression, distance-modulation and wrist-filter through a brief lost frame", () => {
  const mapper = createExpressiveHelpers({mode:"chord",controllers:["modulation","expression","filter"]});
  const pose = hand({identity:"Left",proximity:.25,expression:.8});
  assert.deepEqual(mapper.update(pose), {expression:.8,modulation:.25,filter:.4});
  assert.deepEqual(mapper.update({...pose,proximity:.75}), {expression:.8,modulation:.75,filter:.4});
  assert.deepEqual(mapper.update({identity:"Left",missingUntil:250}), {expression:.8,modulation:.75,filter:.4});
  assert.deepEqual(mapper.update(null),{});
  assert.deepEqual(mapper.update({identity:"Right",missingUntil:250}),{});
});

test("every combination of the nine effects has only its selected outputs in keyboard and chord modes", () => {
  const all=expressiveControllerIDs;
  for (const mode of ["keyboard","chord"]) for (let mask=0;mask<2**all.length;mask++) {
    const controllers=all.filter((_,index)=>mask & (1<<index));
    const helper=createExpressiveHelpers({mode,controllers});
    const controls=helper.update(hand({pinched:true,x:.33,expression:.78,proximity:.22,aperture:.6}));
    assert.deepEqual(Object.keys(controls).sort(),[...controllers].sort(),mode+" "+controllers.join(","));
    if (controllers.includes("vibrato")) assert.equal(controls.vibrato,.22);
    if (controllers.includes("volume")) assert.equal(controls.volume,.78);
    if (controllers.includes("wah")) assert.equal(controls.wah,.33);
    if (controllers.includes("portamento")) assert.equal(controls.portamento,.6);
    assert.deepEqual(helper.update(null),{});
  }
});

test("two banks can divide all nine effects with separate responses and a single owner per controller", () => {
  const left=hand({slot:0,trackID:1,expression:.9,proximity:.3,aperture:.8,x:.2});
  const right=hand({slot:1,trackID:2,expression:.6,proximity:.4,aperture:.7,x:.8,pinched:true});
  const bank=createExpressiveHelperBank({assignments:[
    {slot:0,mode:"keyboard",controllers:["vibrato","volume","wah","portamento"],releasePolicy:"keep"},
    {slot:1,mode:"chord",controllers:["modulation","expression","filter","pitch","sustain"],sensitivity:2}
  ]});
  const all=bank.update([right,left]);
  assert.deepEqual(Object.keys(all).sort(),[...expressiveControllerIDs].sort());
  assert.deepEqual(left.controls,{vibrato:.3,volume:.9,wah:.2,portamento:.8});
  assert.equal(right.controls.expression,.7);
  assert.ok(Math.abs(right.controls.modulation-.3)<1e-12);
  assert.deepEqual(bank.update([]),left.controls);
  bank.reset();assert.deepEqual(bank.update([]),{});
  for (const controller of expressiveControllerIDs)
    assert.throws(()=>createExpressiveHelperBank({assignments:[
      {slot:0,mode:"keyboard",controllers:[controller]},{slot:1,mode:"chord",controllers:[controller]}
    ]}),/only one hand/);
});

test("smoothing uses elapsed time, bend sensitivity is relative and pedal releases stay immediate", () => {
  const controllers=["vibrato","pitch","volume","portamento","sustain"];
  const fast=createExpressiveHelpers({mode:"keyboard",controllers,sensitivity:2,smoothing:.8});
  const slow=createExpressiveHelpers({mode:"keyboard",controllers,sensitivity:2,smoothing:.8});
  const start=hand({timestamp:0,pinched:true,x:.2,expression:.5,proximity:.5,aperture:.5});
  fast.update(start);slow.update(start);
  const target=hand({pinched:true,x:.3,expression:.7,proximity:.65,aperture:.8});
  fast.update({...target,timestamp:50});
  const quicker=fast.update({...target,timestamp:100}), slower=slow.update({...target,timestamp:100});
  for (const id of controllers) assert.ok(Math.abs(quicker[id]-slower[id])<1e-12,id);
  assert.ok(quicker.pitch>.75 && quicker.pitch<.91);
  assert.ok(quicker.volume>.75 && quicker.volume<.9);
  const fist=fast.update({...target,timestamp:101,stableCount:0});
  assert.equal(fist.sustain,1);assert.equal(fist.pitch,undefined);assert.equal(fist.portamento,0);
  assert.equal(fast.update({...target,timestamp:102}).sustain,0);
  assert.deepEqual(fast.update(null),{});
  for (const options of [{sensitivity:.24},{sensitivity:4.01},{sensitivity:NaN},{sensitivity:"1"},
    {smoothing:-.01},{smoothing:.951},{smoothing:Infinity}])
    assert.throws(()=>createExpressiveHelpers({mode:"keyboard",...options}),/valid/);
});

test("Keep Last Value retains each new continuous effect but resets the pedal, track and explicit stop", () => {
  const helper=createExpressiveHelpers({mode:"keyboard",controllers:expressiveControllerIDs,
    releasePolicy:"keep",sustainMode:"latch",smoothing:.9});
  const pose=hand({trackID:1,timestamp:0,pinched:true,x:.4,proximity:.25,aperture:.8});
  helper.update(pose);
  const latched=helper.update({...pose,timestamp:100,stableCount:0});
  assert.equal(latched.sustain,1);
  const retained=helper.update(null);
  assert.deepEqual(Object.keys(retained).sort(),expressiveControllerIDs.filter(id=>id!=="sustain").sort());
  assert.equal(retained.vibrato,.25);assert.equal(retained.portamento,0);
  const newTrack=helper.update({...pose,trackID:2,proximity:.9,timestamp:200,stableCount:0,pinched:false});
  assert.equal(newTrack.sustain,0);
  // A new observation after lifting can continue the intentionally kept value;
  // Stop clears that value even when Keep was selected.
  helper.reset();assert.deepEqual(helper.update(null),{});
  assert.equal(helper.update({...pose,trackID:3,proximity:.9}).vibrato,.9);
});

test("unchecked controls pass physical pedal and wheel exactly; hand loss leaves them and stop releases only forwarded controls", async () => {
  const p=port(), k=new Keyboard();
  const out=await createGestureOutput({mode:"midi",port:p,channel:2,keyboardInput:k,controllers:["expression"]});
  k.midi(145,63,90);
  k.midi(177,64,88);  // A physical half-pedal retains the original MIDI value.
  k.midi(225,23,77);
  k.midi(177,1,42);
  k.midi(177,1,0);
  assert.deepEqual(p.sent,[[145,63,90],[177,64,88],[225,23,77],[177,1,42],[177,1,0]]);
  p.sent=[];
  out.updateControls([],{expression:.6}); out.silence();
  assert.deepEqual(p.sent,[[177,11,76],[177,11,127]]);
  p.sent=[]; await out.close();
  assert.deepEqual(p.sent,[[129,63,0],[177,64,0],[225,0,64]]);
});

test("panel adoption transfers keyboard control cleanup exactly once while preserving other forwarded controls", async () => {
  const p=port(), k=new Keyboard();
  const out=await createGestureOutput({mode:"midi",port:p,channel:2,keyboardInput:k,controllers:[]});
  k.midi(145,63,90);k.midi(177,64,88);k.midi(225,23,77);k.midi(177,1,42);
  out.panelControl("sustain",1,"pedal");out.panelControl("pitch",.75,"wheel");
  out.releasePanelControl("pedal");out.releasePanelControl("wheel");
  assert.deepEqual(p.sent.filter(bytes=>bytes[0]===177&&bytes[1]===64).at(-1),[177,64,88]);
  p.sent=[];await out.close();
  assert.equal(p.sent.length,4,"bridge and panel must not duplicate the same control release");
  for(const expected of [[129,63,0],[177,64,0],[225,0,64],[177,1,0]])
    assert.equal(p.sent.filter(bytes=>JSON.stringify(bytes)===JSON.stringify(expected)).length,1);
});

test("passthrough sustain cleanup retries on the same output without repeating successful physical wheel cleanup", async () => {
  const p=port(), k=new Keyboard();
  const out=await createGestureOutput({mode:"midi",port:p,keyboardInput:k,controllers:[]});
  k.midi(176,64,127); k.midi(224,1,71);
  p.send=function(bytes){if (bytes[0]===176 && bytes[1]===64 && bytes[2]===0) throw Error("missing"); this.sent.push(bytes);};
  await assert.rejects(out.close(),/missing/);
  assert.deepEqual(p.sent.at(-1),[224,0,64]);
  await assert.rejects(out.close({...port(),id:"elsewhere"}),/original MIDI/);
  const restored=port(); await out.close(restored);
  assert.deepEqual(restored.sent,[[176,64,0]]);
});

test("two Helper banks own independent controllers and one missing hand cannot reset the other", () => {
  const bank = createExpressiveHelperBank({assignments:[
    {slot:0,mode:"keyboard",controllers:["modulation","filter"],releasePolicy:"keep"},
    {slot:1,mode:"keyboard",controllers:["expression","pitch","sustain"]}
  ]});
  const left=hand({slot:0,trackID:1,expression:.2,filter:.7});
  const right=hand({slot:1,trackID:2,expression:.9,pinched:true});
  assert.deepEqual(bank.update([right,left]),{modulation:.2,filter:.7,expression:.9,sustain:0,pitch:.5});
  assert.deepEqual(left.controls,{modulation:.2,filter:.7});
  assert.deepEqual(right.controls,{expression:.9,sustain:0,pitch:.5});
  const moved=hand({slot:1,trackID:2,expression:.4,pinched:true,x:.6});
  const one=bank.update([moved]);
  assert.equal(one.modulation,.2);assert.equal(one.filter,.7);
  assert.equal(one.expression,.4);assert.ok(one.pitch>.5);
  assert.deepEqual(bank.update([]),{modulation:.2,filter:.7});
  assert.deepEqual(bank.reset(),{});
  assert.deepEqual(bank.update([]),{});
  assert.throws(()=>createExpressiveHelperBank({assignments:[
    {slot:0,mode:"keyboard",controllers:["pitch"]}, {slot:1,mode:"keyboard",controllers:["pitch"]}
  ]}),/only one hand/);
  assert.doesNotThrow(()=>createExpressiveHelperBank({assignments:[
    {slot:0,mode:"keyboard",controllers:[]}, {slot:1,mode:"keyboard",controllers:["filter"]}
  ]}));
});

test("Keep Last Value retains continuous effects and resumes bend from that value, but never keeps the pedal", () => {
  const selected=["modulation","expression","filter","pitch","sustain"];
  for (const releasePolicy of ["return","keep"]) {
    const helper=createExpressiveHelpers({mode:"keyboard",controllers:selected,releasePolicy,sustainMode:"latch"});
    helper.update(hand({pinched:true,proximity:.3,x:.4}));
    const bent=helper.update(hand({pinched:true,proximity:.3,x:.55})).pitch;
    const opened=helper.update(hand({proximity:.3}));
    assert.equal(opened.pitch,releasePolicy === "keep" ? bent : undefined);
    assert.equal(helper.update(hand({stableCount:0,proximity:.3})).sustain,1);
    const lifted=helper.update(null);
    assert.equal(lifted.sustain,undefined);
    assert.deepEqual(lifted,releasePolicy === "keep" ? {modulation:.6,expression:.3,filter:.4,pitch:bent} : {});
    const resumed=helper.update(hand({x:.25,pinched:true,proximity:.3}));
    assert.equal(resumed.pitch,releasePolicy === "keep" ? bent : .5);
    assert.equal(resumed.sustain,0);
    helper.reset();assert.deepEqual(helper.update(null),{});
  }
});

test("same-hand chord sustain uses thumb-middle pinch, and a fist or missing observation clears its latch", () => {
  const helper=createExpressiveHelpers({mode:"chord",controllers:["pitch","sustain"],sustainMode:"latch"});
  assert.equal(helper.update(hand({sustainPinched:true})).sustain,0);
  helper.update(hand());
  const pedal=helper.update(hand({sustainPinched:true,pinched:true}));
  assert.deepEqual(pedal,{sustain:1});
  assert.equal(helper.update(hand()).sustain,1);
  assert.equal(helper.update(hand({stableCount:0,sustainPinched:true})).sustain,0);
  helper.update(hand());helper.update(hand({sustainPinched:true}));
  assert.equal(helper.update({missingUntil:250}).sustain,undefined);
  assert.equal(helper.update(hand({sustainPinched:true})).sustain,0);
  helper.update(hand());
  assert.equal(helper.update(hand({sustainPinched:true})).sustain,1);
  assert.deepEqual(helper.update(null),{});
});

test("a new camera track cannot inherit an old hand's pedal latch or bend anchor", () => {
  const helper=createExpressiveHelpers({mode:"keyboard",controllers:["sustain","pitch"],releasePolicy:"keep",sustainMode:"latch"});
  helper.update(hand({identity:"Left",trackID:1,pinched:true,x:.2}));
  helper.update(hand({identity:"Left",trackID:1,pinched:true,x:.4}));
  assert.equal(helper.update(hand({identity:"Left",trackID:1,stableCount:0})).sustain,1);
  const replacement=helper.update(hand({identity:"Left",trackID:2,stableCount:0}));
  assert.deepEqual(replacement,{sustain:0});
  assert.throws(()=>createExpressiveHelpers({mode:"keyboard",releasePolicy:"indefinitely"}),/valid/);
});

test("Stop releases retained continuous MIDI controls and held notes under Keep Last Value", async () => {
  const p=port(),selected=["modulation","expression","filter","pitch","sustain"];
  const helper=createExpressiveHelpers({mode:"keyboard",controllers:selected,releasePolicy:"keep"});
  const out=await createGestureOutput({mode:"midi",port:p,controllers:selected});
  out.updateControls([60],helper.update(hand({pinched:true,x:.2,proximity:.3})));
  out.updateControls([60],helper.update(hand({pinched:true,x:.4,proximity:.3})));
  const start=p.sent.length;
  out.updateControls([60],helper.update(null));
  assert.equal(p.sent.length,start,"lifting the hand reset a continuous controller");
  helper.reset();out.silence();
  const released=p.sent.slice(start);
  for (const message of [[176,1,0],[176,11,127],[176,74,64],[224,0,64],[128,60,0]])
    assert.ok(released.some(value=>JSON.stringify(value)===JSON.stringify(message)),JSON.stringify(message));
  assert.deepEqual(helper.update(null),{});
  await out.close();
});


test("each continuous Helper can follow any measured axis or finger switch without changing another output", () => {
  const pose=hand({expression:.91,x:.23,proximity:.74,filter:.36,aperture:.82});
  const axes={height:.91,sideways:.23,proximity:.74,wrist:.36,aperture:.82};
  for (const mode of ["chord","keyboard"]) {
    for (const id of expressiveControllerIDs.filter(id=>id !== "sustain")) {
      for (const [gesture,expected] of Object.entries(axes)) {
        const mapper=createExpressiveHelpers({mode,controllers:[id],gestures:{[id]:gesture}});
        assert.deepEqual(mapper.update(pose),{[id]:expected},id+" from "+gesture);
        assert.deepEqual(mapper.update(null),{});
      }
      const switches={indexPinch:{pinched:true},middlePinch:{sustainPinched:true}};
      if (mode === "keyboard") switches.fist={fist:true,stableCount:0};
      for (const [gesture,fields] of Object.entries(switches)) {
        const mapper=createExpressiveHelpers({mode,controllers:[id],gestures:{[id]:gesture}});
        const resting=id === "pitch" ? .5 : 0;
        assert.deepEqual(mapper.update(pose),{[id]:resting});
        assert.deepEqual(mapper.update({...pose,...fields}),{[id]:1});
        assert.deepEqual(mapper.update(pose),{[id]:resting});
      }
    }
  }
  const bank=createExpressiveHelperBank({assignments:[
    {slot:0,mode:"chord",controllers:["expression","modulation"],gestures:{expression:"sideways",modulation:"sideways"}},
    {slot:1,mode:"keyboard",controllers:["filter"],gestures:{filter:"height"}}
  ]});
  assert.deepEqual(bank.update([{...pose,slot:1},{...pose,slot:0}]),{expression:.23,modulation:.23,filter:.91});
  assert.deepEqual(bank.update([{...pose,slot:0,x:.65}]),{expression:.65,modulation:.65});
});

test("sustain can use each axis with hysteresis, deliberate rearming, latch and safe loss", () => {
  for (const [gesture,property] of Object.entries({height:"expression",sideways:"x",proximity:"proximity",wrist:"filter",aperture:"aperture"})) {
    for (const mode of ["chord","keyboard"]) for (const sustainMode of ["hold","latch"]) {
      const helper=createExpressiveHelpers({mode,controllers:["sustain"],gestures:{sustain:gesture},
        releasePolicy:"keep",smoothing:.95,sustainMode});
      const sample=value=>helper.update(hand({[property]:value})).sustain;
      assert.equal(sample(.85),0,"a hand appearing over the trigger cannot start the pedal");
      assert.equal(sample(.5),0);assert.equal(sample(.7),0);
      assert.equal(sample(.45),0);assert.equal(sample(.64),0);assert.equal(sample(.65),1);
      for (const value of [.6,.46,.65]) assert.equal(sample(value),1);
      assert.equal(sample(.45),sustainMode === "latch" ? 1 : 0);
      if (sustainMode === "latch") {assert.equal(sample(.65),0);sample(.3);assert.equal(sample(.7),1);}
      assert.deepEqual(helper.update({missingUntil:180}),{});
      assert.equal(sample(.8),0);assert.deepEqual(helper.update(null),{});
    }
  }
  const sw=createExpressiveHelpers({mode:"chord",controllers:["pitch","sustain"],gestures:{sustain:"indexPinch"}});
  sw.update(hand());sw.update(hand({pinched:true,x:.3}));
  const both=sw.update(hand({pinched:true,x:.5}));assert.equal(both.sustain,1);assert.ok(both.pitch>.85);
  assert.equal(sw.update(hand({sustainPinched:true})).sustain,0);
  const expressionPedal=createExpressiveHelpers({mode:"keyboard",controllers:["sustain"],sensitivity:2,gestures:{sustain:"height"}});
  expressionPedal.update(hand({expression:.45}));assert.equal(expressionPedal.update(hand({expression:.58})).sustain,1);
});

test("gesture selections accept stored inactive overrides and reject invalid or incompatible mappings", () => {
  for (const mode of ["chord","keyboard"]) for (const id of expressiveControllerIDs) {
    assert.ok(helperGestureOptions(mode,id).includes(defaultHelperGesture(mode,id,[])));
    for (const gesture of helperGestureOptions(mode,id)) {
      assert.equal(resolveHelperGestures(mode,[id],{[id]:gesture})[id],gesture);
      assert.deepEqual(resolveHelperGestures(mode,[],{[id]:gesture}),{});
    }
  }
  for (const gestures of [null,[],"height",new Date(),{filter:"pinchSlide"},{wu:"height"},{sustain:"fist"},
    {expression:["height"]}, {pitch:"other"},JSON.parse('{"__proto__":"height"}')]) {
    assert.throws(()=>createExpressiveHelpers({mode:"chord",controllers:["filter"],gestures}),/valid/);
  }
  const map={pitch:"wrist"};
  const mapper=createExpressiveHelpers({mode:"keyboard",controllers:["pitch"],gestures:map});
  map.pitch="sideways";assert.equal(mapper.update(hand({filter:.3,x:.7})).pitch,.3);
});
