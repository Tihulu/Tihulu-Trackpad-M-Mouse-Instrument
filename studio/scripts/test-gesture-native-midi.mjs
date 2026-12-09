// SPDX-License-Identifier: AGPL-3.0-or-later
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import test from "node:test";

const script = readFileSync(new URL("../Resources/studio-midi.js",import.meta.url),"utf8");
function fixture(reply) {
  const calls = [];
  const navigator = {};
  const window = {webkit:{messageHandlers:{tihuluMIDI:{async postMessage(message) {
    const value = JSON.parse(JSON.stringify(message));
    calls.push(value);
    if (value.op === "open") return {output:{id:"studio-out",name:"Tihulu Hand Studio Out"},
      inputs:[{id:"keys",name:"USB keyboard"}]};
    return reply ? reply(value) : true;
  }}}}};
  vm.runInNewContext(script,{window,navigator,Event,EventTarget,DOMException,performance,Uint8Array});
  return {window,navigator,calls};
}

test("studio access opens on demand once and sends channel voice messages in wire order",async()=>{
  const {navigator,calls} = fixture();
  assert.equal(calls.length,0);
  await assert.rejects(navigator.requestMIDIAccess({sysex:true}),/unavailable/);
  const [a,b] = await Promise.all([navigator.requestMIDIAccess(),navigator.requestMIDIAccess()]);
  assert.equal(a,b);
  assert.equal(calls.filter(x => x.op === "open").length,1);
  const port = a.outputs.get("studio-out");
  port.send([0x92,62,98]); port.send([0xe2,1,82]); port.send([0xc2,5]); port.send(Uint8Array.from([0x82,62,0]));
  assert.deepEqual(calls.filter(x=>x.op==="send").map(x=>x.bytes),[[146,62,98],[226,1,82],[194,5],[130,62,0]]);
  for(const invalid of [[0xf0,1,2],[0x90,128,3],[0x90,2],[0xc0,4,0],[0x90,1.1,19]]) {
    assert.throws(()=>port.send(invalid),/channel voice/);
  }
});

test("USB MIDI works with gamepad property and camera event listeners; detaching stops the input",async()=>{
  const {navigator,window,calls} = fixture(), access = await navigator.requestMIDIAccess();
  const input = access.inputs.get("keys"), received=[];
  const listener = e=>received.push([...e.data]);
  input.addEventListener("midimessage",listener);
  await input.open();
  input.onmidimessage = listener;
  window.TihuluStudioMIDI.receive("keys",[0x91,62,95]);
  input.removeEventListener("midimessage",listener);
  window.TihuluStudioMIDI.receive("keys",[0x81,62,0]);
  input.onmidimessage = null;
  window.TihuluStudioMIDI.receive("keys",[0x91,70,110]);
  assert.deepEqual(received,[[145,62,95],[145,62,95],[129,62,0]]);
  assert.deepEqual(calls.filter(x=>x.op==="input").map(x=>x.enabled),[true,false]);
});

test("input unplug drops old callbacks and emits both port and access state changes",async()=>{
  const {navigator,window} = fixture(), a=await navigator.requestMIDIAccess(), old=a.inputs.get("keys");
  let message=0;
  old.onmidimessage=()=>{message++};
  await old.open();
  let portChanges=0, accessChanges=0;
  old.addEventListener("statechange",()=>{portChanges++});
  a.onstatechange=()=>{accessChanges++};
  window.TihuluStudioMIDI.setPorts([]);
  window.TihuluStudioMIDI.receive("keys",[144,60,100]);
  assert.equal(old.state,"disconnected");
  await assert.rejects(old.open(),/unavailable/);
  window.TihuluStudioMIDI.setPorts([{id:"keys",name:"USB keyboard"}]);
  assert.notEqual(a.inputs.get("keys"),old);
  assert.deepEqual([message,portChanges,accessChanges],[0,1,2]);
});

test("native send failure disconnects the owning output and explicit access recovers a fresh object",async()=>{
  const {navigator,calls}=fixture(m=>m.op!=="send");
  const a=await navigator.requestMIDIAccess(), old=a.outputs.get("studio-out");
  old.send([144,60,100]);
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(old.state,"disconnected");
  assert.equal(a.outputs.size,0);
  assert.throws(()=>old.send([128,60,0]),/unavailable/);
  const next=await navigator.requestMIDIAccess();
  assert.notEqual(next.outputs.get("studio-out"),old);
  assert.equal(calls.filter(x=>x.op==="open").length,2);
});

test('Pocket refreshes real destinations and sends only to the explicitly selected endpoint',async()=>{
  let physical=[{id:'destination-48',name:'IAC Bus 1'},{id:'destination-51',name:'Paired BLE instrument'}];
  const sent=[];
  let panels=0;
  const navigator={};
  const window={webkit:{messageHandlers:{
    tihuluPocketPairing:{postMessage(command){assert.equal(command,'open');panels++;return true;}},
    tihuluMIDI:{async postMessage(packet){
      if(packet.op==='open')return {output:{id:'studio-out',name:'Pocket Out'},inputs:[],outputs:physical};
      if(packet.op==='destinations')return physical;
      if(packet.op==='send'){sent.push([packet.id,...packet.bytes]);return true;}
    }}
  }}};
  vm.runInNewContext(script,{window,navigator,Event,EventTarget,DOMException,performance,Uint8Array});
  await window.TihuluPocketDaw.openBluetoothSetup();
  assert.equal(panels,1);
  await window.TihuluPocketDaw.refreshSystemDevices();
  const access=await navigator.requestMIDIAccess();
  assert.deepEqual([...access.outputs.keys()],['studio-out','destination-48','destination-51']);
  const chosen=access.outputs.get('destination-51');
  chosen.send([0x96,60,99]);chosen.send([0x86,60,0]);
  assert.deepEqual(sent,[['destination-51',0x96,60,99],['destination-51',0x86,60,0]]);
  physical=[physical[0]];
  await window.TihuluPocketDaw.refreshSystemDevices();
  assert.equal(chosen.state,'disconnected');
  assert.throws(()=>chosen.send([0x96,60,9]));
  assert.equal(access.outputs.get('studio-out').state,'connected');
  assert.equal(sent.length,2);
});
