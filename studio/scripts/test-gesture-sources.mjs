import test from "node:test";
import assert from "node:assert/strict";
import {createGestureOutput} from "../Resources/gesture-player/output.mjs";

function port() {return {id:"owned",state:"connected",messages:[],send(message){this.messages.push([...message]);}};}
const on=messages=>messages.filter(message=>(message[0]>>4)===9);
const off=messages=>messages.filter(message=>(message[0]>>4)===8);

test("camera, song melody and accompaniment retain shared tones until every owner releases",async()=>{
  const receiver=port(),out=await createGestureOutput({mode:"midi",port:receiver,helper:null});
  out.update([60,64]);out.updateSource("song:melody",[64,67]);
  assert.deepEqual(on(receiver.messages),[[0x90,60,90],[0x90,64,90],[0x90,67,90]]);
  receiver.messages=[];out.releaseSource("camera");
  assert.deepEqual(receiver.messages,[[0x80,60,0]]);
  out.updateSources({"song:melody":{pitches:[69],velocity:72},"song:accompaniment":{pitches:[64,67]}});
  assert.deepEqual(receiver.messages,[[0x80,60,0],[0x90,69,72]],"Atomic lane handoff must not release common voices");
  out.releaseSource("song:melody");
  assert.deepEqual(receiver.messages.at(-1),[0x80,69,0]);
  await out.close();assert.deepEqual(off(receiver.messages).slice(-2),[[0x80,64,0],[0x80,67,0]]);
});

test("per-source rearticulation preserves another owner's melody and exact microtonal member",async()=>{
  const receiver=port(),out=await createGestureOutput({mode:"midi",port:receiver,helper:null,microtonal:true});
  out.update([60.25,64.5]);out.updateSource("song:melody",[60.25]);receiver.messages=[];
  out.updateControls([60.25,64.5],{}, {rearticulate:true});
  assert.deepEqual(receiver.messages,[[0x82,65,0],[0x92,65,90]]);
  receiver.messages=[];
  out.updateControls([60.25,64.5],{}, {rearticulatePitches:[60.25]});
  assert.deepEqual(receiver.messages,[]);
  out.releaseSource("song:melody");receiver.messages=[];
  out.updateControls([60.25,64.5],{}, {rearticulatePitches:[60.25]});
  assert.deepEqual(receiver.messages,[[0x81,60,0],[0x91,60,90]]);
  await out.close();
});

test("malformed source updates are atomic and panic forgets every prior owner",async()=>{
  const receiver=port(),out=await createGestureOutput({mode:"midi",port:receiver,helper:null});
  out.updateSource("camera",[60]);out.updateSource("song:melody",[64]);receiver.messages=[];
  assert.throws(()=>out.updateSources({"song:melody":{pitches:[67]},bad:{pitches:[NaN]}}),/range/);
  assert.deepEqual(receiver.messages,[]);
  const epoch=out.panicEpoch;out.silence();assert.equal(out.panicEpoch,epoch+1);
  assert.deepEqual(off(receiver.messages),[[0x80,60,0],[0x80,64,0]]);
  receiver.messages=[];out.updateSource("song:melody",[67]);
  assert.deepEqual(receiver.messages,[[0x90,67,90]]);
  await out.close();
});

test("source velocity is per note and zero velocity is a rest, never a stuck MIDI note-on",async()=>{
  const receiver=port(),out=await createGestureOutput({mode:"midi",port:receiver,helper:null});
  out.updateSource("song:melody",[{pitch:60,velocity:45},{pitch:64,velocity:0},{pitch:67,velocity:100}]);
  assert.deepEqual(receiver.messages,[[0x90,60,45],[0x90,67,100]]);
  out.updateSource("song:melody",[60],{velocity:62,rearticulatePitches:[60]});
  assert.deepEqual(receiver.messages.slice(-3),[[0x80,60,0],[0x90,60,62],[0x80,67,0]]);
  await out.close();
});

test("all nine MIDI helpers own distinct messages with safe composite defaults",async()=>{
  const receiver=port(),controllers=["vibrato","pitch","expression","volume","sustain","portamento","filter","wah","modulation"];
  const out=await createGestureOutput({mode:"midi",port:receiver,controllers});
  out.updateControls([],{vibrato:.5,pitch:.5,expression:.5,volume:.5,sustain:1,portamento:.5,filter:.5,wah:.5,modulation:.5});
  assert.deepEqual(receiver.messages,[[0xb0,76,96],[0xb0,77,64],[0xe0,0,64],[0xb0,11,64],
    [0xb0,7,64],[0xb0,64,127],[0xb0,5,64],[0xb0,65,127],[0xb0,74,64],[0xb0,4,64],[0xb0,1,64]]);
  receiver.messages=[];out.silence();
  assert.ok(receiver.messages.some(message=>message[1]===77 && message[2]===0));
  assert.ok(receiver.messages.some(message=>message[1]===76 && message[2]===64));
  assert.ok(receiver.messages.some(message=>message[1]===65 && message[2]===0));
  assert.ok(receiver.messages.some(message=>message[1]===5 && message[2]===0));
  assert.ok(receiver.messages.some(message=>message[1]===7 && message[2]===127));
  assert.ok(!receiver.messages.some(message=>[120,121,123].includes(message[1])));
  await out.close();
});

test("partial companion CC cleanup retains debt and retries only the owned member",async()=>{
  const receiver=port(),out=await createGestureOutput({mode:"midi",port:receiver,microtonal:true,helperTarget:"camera",controllers:["vibrato","portamento"]});
  out.updateControls([60.25],{vibrato:1,portamento:1});
  const normal=receiver.send;receiver.send=function(message){if(message[1]===76 && message[2]===64)throw Error("Disconnected");normal.call(this,message);};
  await assert.rejects(out.close(),/Release pending/);
  const same=port();await out.close(same);
  assert.deepEqual(same.messages,[[0xb1,77,0],[0xb1,76,64],[0xb1,65,0],[0xb1,5,0]]);
  assert.ok(same.messages.every(message=>(message[0]&15)===1));
});

test("physical keyboard volume, wah and portamento stay independent and articulation is consumed once",async()=>{
  const receiver=port(),keyboard=Object.assign(new EventTarget(),{id:"physical",name:"Keyboard",type:"input",state:"connected"});
  const out=await createGestureOutput({mode:"midi",port:receiver,keyboardInput:keyboard,controllers:["volume","wah","portamento"]});
  const cc=(number,value)=>keyboard.dispatchEvent(Object.assign(new Event("midimessage"),{data:[0xb0,number,value]}));
  out.updateControls([60],{volume:.5,wah:.5});receiver.messages=[];
  cc(7,64);cc(4,32);
  assert.deepEqual(receiver.messages,[[0xb0,7,32],[0xb0,4,96]]);
  receiver.messages=[];cc(5,80);
  assert.ok(!receiver.messages.some(message=>message[1]===65 && message[2]===127),"Physical time alone must not enable portamento");
  cc(65,127);assert.deepEqual(receiver.messages.slice(-2),[[0xb0,5,80],[0xb0,65,127]]);
  cc(65,0);assert.deepEqual(receiver.messages.slice(-2),[[0xb0,65,0],[0xb0,5,0]]);
  out.updateControls([60],{}, {rearticulatePitches:[60]});receiver.messages=[];
  cc(7,100);
  assert.deepEqual(receiver.messages,[[0xb0,7,100]],"A later controller message must not replay an old attack edge");
  await out.close();
});

test("piano keys and transport can own the same pitch independently within a bounded source count",async()=>{
  const receiver=port(),out=await createGestureOutput({mode:"midi",port:receiver,helper:null});
  for(let i=0;i<64;i++)out.updateSource("key:"+i,[60]);
  assert.deepEqual(receiver.messages,[[0x90,60,90]]);
  assert.throws(()=>out.updateSource("key:overflow",[60]),/Too many.*sources/);
  for(let i=0;i<63;i++)out.releaseSource("key:"+i);
  assert.equal(receiver.messages.length,1);
  out.releaseSource("key:63");assert.deepEqual(receiver.messages.at(-1),[0x80,60,0]);
  await out.close();
});

test("full finger voicings have priority over doubled accompaniment without silencing the camera",async()=>{
  const receiver=port(), out=await createGestureOutput({mode:"midi",port:receiver,helper:null});
  const chord=Array.from({length:12},(_,i)=>48+i);
  out.updateSource("accompaniment:arp",chord.map(n=>n+12));
  out.updateSource("accompaniment:bass",[36]);
  const epoch=out.panicEpoch;
  assert.equal(out.update(chord),0);
  assert.equal(out.panicEpoch,epoch);
  assert.ok(chord.every(n=>on(receiver.messages).some(([,note])=>note===n)));
  const sounding=new Set();
  for(const [status,note] of receiver.messages){
    if((status>>4)===9)sounding.add(note);
    if((status>>4)===8)sounding.delete(note);
  }
  assert.ok(sounding.has(36));assert.equal(sounding.size,24);
  await out.close();assert.equal(on(receiver.messages).length,off(receiver.messages).length);
});

test("automatic pulses yield MIDI members to the next microtonal finger chord under sustain",async()=>{
  const receiver=port(), out=await createGestureOutput({mode:"midi",port:receiver,channel:1,microtonal:true,helper:"sustain",helperTarget:"camera"});
  const old=Array.from({length:7},(_,i)=>45.2+i), arp=Array.from({length:7},(_,i)=>74.3+i);
  out.update(old,1);
  out.updateSource("accompaniment:arp",arp);
  const next=[60.25,64.15,67.35];
  assert.equal(out.update(next,1),0);
  assert.ok(next.every(n=>on(receiver.messages).some(([,key])=>key===Math.round(n))));
  assert.equal(off(receiver.messages).filter(([,key])=>old.some(n=>Math.round(n)===key)).length,0);
  const held=receiver.messages.length;
  for(let i=0;i<5;i++)assert.equal(out.update(next,1),0);
  assert.equal(receiver.messages.length,held,"Steady held fingers rearticulated voices");
  out.update([],0);await out.close();
  assert.equal(on(receiver.messages).length,off(receiver.messages).length);
});
