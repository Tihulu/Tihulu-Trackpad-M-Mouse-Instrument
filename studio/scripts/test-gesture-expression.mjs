import test from "node:test";
import assert from "node:assert/strict";
import {createGestureOutput} from "../Resources/gesture-player/output.mjs";

function receiver(id="instrument") {
  return {id, state:"connected", messages:[], send(bytes){this.messages.push([...bytes]);}};
}
function bend(channel, amount) { return [0xe0 + channel-1, amount & 127, amount >> 7]; }
function cc(channel, id, level) { return [0xb0 + channel-1, id, level]; }
function on(channel, key) { return [0x90 + channel-1, key, 90]; }
function off(channel, key) { return [0x80 + channel-1, key, 0]; }
function create(port, options={}) {
  return createGestureOutput({port,mode:"midi",microtonal:true,helperTarget:"camera",...options});
}

for (const [id,number,neutral] of [["modulation",1,0],["filter",74,64],["expression",11,127]]) {
  test("camera "+id+" follows only allocated chord members before attack and through turnover",async()=>{
    const port=receiver(), out=await create(port,{channel:9,helper:id});
    out.update([],.75);
    assert.deepEqual(port.messages,[]);
    out.update([60,63.5],.75);
    assert.deepEqual(port.messages,[
      bend(11,8192),cc(11,number,95),on(11,60),bend(12,6144),cc(12,number,95),on(12,64)
    ]);
    port.messages.length=0;
    for(let i=0;i<48;i++) out.update([60,63.5],.75);
    assert.deepEqual(port.messages,[]);
    out.update([60,63.5],.25);
    assert.deepEqual(port.messages,[cc(11,number,32),cc(12,number,32)]);
    port.messages.length=0;
    out.update([63.5,67],.25);
    assert.deepEqual(port.messages,[off(11,60),cc(11,number,neutral),bend(11,8192),cc(11,number,32),on(11,67)]);
    port.messages.length=0;
    out.update([63.5,67],null);
    assert.deepEqual(port.messages,[cc(12,number,neutral),cc(11,number,neutral)]);
    port.messages.length=0;await out.close();
    assert.deepEqual(port.messages,[off(12,64),bend(12,8192),off(11,67)]);
  });
}

test("both camera wheel extremes preserve all chord intervals and release restores each member's tuning", async()=>{
  const port=receiver(),out=await create(port,{channel:16,helper:"pitch"});
  out.update([60.25,63.5,67],1);
  const offsets=[1024,-2048,0], keys=[60,64,67];
  assert.deepEqual(port.messages,offsets.flatMap((offset,i)=>[bend(i+1,8192+offset+6143),on(i+1,keys[i])]));
  port.messages.length=0;
  out.update([60.25,63.5,67],0);
  assert.deepEqual(port.messages,offsets.map((offset,i)=>bend(i+1,8192+offset-6144)));
  port.messages.length=0;
  out.update([60.25,63.5,67],null);
  out.update([60.25,63.5,67],null);
  assert.deepEqual(port.messages,offsets.map((offset,i)=>bend(i+1,8192+offset)));
  port.messages.length=0;await out.close();
  assert.deepEqual(port.messages,[off(1,60),bend(1,8192),off(2,64),bend(2,8192),off(3,67)]);
});

test("a held camera pedal keeps member tuning and expression until its own pedal releases",async()=>{
  const port=receiver(),out=await create(port,{helper:"sustain",secondHelper:"pitch"});
  out.update([60.25],1,0.5);out.update([],1,.5);
  port.messages.length=0;
  out.update([63.5],1,0);
  assert.deepEqual(port.messages,[bend(2,3072),bend(3,0),cc(3,64,127),on(3,64)]);
  port.messages.length=0;
  out.update([63.5],null,null);
  assert.deepEqual(port.messages,[cc(2,64,0),off(2,60),bend(2,8192),bend(3,6144),cc(3,64,0)]);
  port.messages.length=0;await out.close();
  assert.deepEqual(port.messages,[off(3,64),bend(3,8192)]);
});

test("camera sustain reattacks release only that member's pedal without flooding other voices",async()=>{
  const port=receiver(),out=await create(port,{helper:"sustain"});
  out.update([60.25,65.25],1);
  port.messages.length=0;
  for(let i=0;i<32;i++){
    out.update([65.25],1);out.update([60.25,65.25],1);
  }
  assert.equal(port.messages.length,4*32);
  for(let i=0;i<port.messages.length;i+=4) assert.deepEqual(port.messages.slice(i,i+4),[
    cc(2,64,0),off(2,60),cc(2,64,127),on(2,60)
  ]);
  await out.close();
});

test("member pedal-up failure preserves affected note and bend debt while other members can close",async()=>{
  const port=receiver(),out=await create(port,{helper:"sustain",secondHelper:"filter"});
  out.update([60.25,64.25],1,.75);out.update([],1,.75);
  port.messages.length=0;
  const send=port.send;
  port.send=function(bytes){if(bytes[0]===0xb1&&bytes[1]===64&&bytes[2]===0)throw Error("busy");send.call(this,bytes);};
  await assert.rejects(out.close(),/Release pending/);
  assert.deepEqual(port.messages,[cc(3,64,0),off(3,64),bend(3,8192),cc(3,74,64)]);
  const wrong=receiver("other");await assert.rejects(out.close(wrong),/original MIDI/);
  assert.deepEqual(wrong.messages,[]);
  const same=receiver();await out.close(same);
  assert.deepEqual(same.messages,[cc(2,64,0),off(2,60),bend(2,8192),cc(2,74,64)]);
});

test("failed expression before attack resets only the possibly configured channel",async()=>{
  const port=receiver(),out=await create(port,{helper:"expression"});
  const send=port.send;
  port.send=function(bytes){if(bytes[0]===0xb1&&bytes[1]===11&&bytes[2]===32) throw Error("lost CC");send.call(this,bytes);};
  assert.throws(()=>out.update([60.25],.25),/lost CC/);
  assert.deepEqual(port.messages,[bend(2,9216),bend(2,8192),cc(2,11,127)]);
  assert.ok(!port.messages.some(bytes=>[8,9].includes(bytes[0]>>4)));
  await out.close();
});

test("explicit keyboard pedal on the primary channel leaves camera key duration independent",async()=>{
  const port=receiver(),out=await create(port,{helper:"sustain",helperTarget:"keyboard"});
  out.update([60.25],1);out.update([],1);
  assert.deepEqual(port.messages,[cc(1,64,127),bend(2,9216),on(2,60),off(2,60),bend(2,8192)]);
  await out.close();
  assert.deepEqual(port.messages.at(-1),cc(1,64,0));
});

test("explicit keyboard wheel keeps its full range on the selected channel and leaves member tuning intact",async()=>{
  const port=receiver(),out=await create(port,{helper:"pitch",helperTarget:"keyboard"});
  out.update([62.25],1);out.update([62.25],0);out.update([62.25],null);
  assert.deepEqual(port.messages,[bend(1,16383),bend(2,9216),on(2,62),bend(1,0),bend(1,8192)]);
  await out.close();
});

test("keyboard-only pedal debt cannot keep a camera member sounding after Stop",async()=>{
  const port=receiver(),out=await create(port,{helper:"sustain",helperTarget:"keyboard"});
  out.update([61.25],1);port.messages.length=0;
  const send=port.send;
  port.send=function(bytes){if(bytes[0]===0xb0&&bytes[1]===64)throw Error("lost pedal");send.call(this,bytes);};
  await assert.rejects(out.close(),/Release pending/);
  assert.deepEqual(port.messages,[off(2,61),bend(2,8192)]);
  const same=receiver();await out.close(same);
  assert.deepEqual(same.messages,[cc(1,64,0)]);
});

test("failed wheel delivery retains only a member's pending center after its note off succeeds",async()=>{
  const port=receiver(),out=await create(port,{helper:"pitch"});
  out.update([60.25,63.5],.5);port.messages.length=0;
  const send=port.send;
  port.send=function(bytes){if(bytes[0]===0xe2)throw Error("lost wheel");send.call(this,bytes);};
  assert.throws(()=>out.update([60.25,63.5],1),/Release pending/);
  assert.deepEqual(port.messages,[bend(2,15359),off(2,60),bend(2,8192),off(3,64)]);
  const same=receiver();await out.close(same);
  assert.deepEqual(same.messages,[bend(3,8192)]);
});

test("opposite nearest-key rounding, both extreme pitch bends and channels skip CH10",async()=>{
  const port=receiver(),out=await create(port,{channel:8,helper:"pitch"});
  const pitches=[60.499999,63.5];
  out.update(pitches,1);
  assert.deepEqual(port.messages,[bend(9,16383),on(9,60),bend(11,12287),on(11,64)]);
  port.messages.length=0;
  out.update(pitches,0);
  assert.deepEqual(port.messages,[bend(9,4096),bend(11,0)]);
  await out.close();
});

test("a full set of camera-pedal members leaves unrelated channels untouched while pitches wait for pedal-up",async()=>{
  const port=receiver(),out=await create(port,{helper:"sustain"});
  for(let i=0;i<14;i++) out.update([30.25+i],1);
  const owned=new Set(port.messages.map(msg=>msg[0]&15));
  assert.equal(owned.size,14);
  assert.equal(owned.has(0)||owned.has(9),false);
  port.messages.length=0;
  assert.equal(out.update([80.25],1),1);
  assert.deepEqual(port.messages,[]);
  assert.equal(out.update([80.25],null),0);
  assert.deepEqual(port.messages.slice(-2),[bend(2,9216),on(2,80)]);
  const pedalUps=port.messages.filter(([status,id,value])=>(status>>4)===11&&id===64&&value===0);
  assert.equal(new Set(pedalUps.map(msg=>msg[0])).size,14);
  assert.equal(port.messages.some(msg=>!owned.has(msg[0]&15)),false);
  await out.close();
});
