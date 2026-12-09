import test from 'node:test';
import assert from 'node:assert/strict';
import {decodeMidi,encodeMidi,BluetoothMidi,BLE_ID} from '../../docs/mobile-studio/bluetooth-midi.mjs';
import {MidiManager} from '../../docs/mobile-studio/midi.js';
test('BLE MIDI preserves note velocity, bend and running status',()=>{
  for(const bytes of [[0x99,36,95],[0x89,36,0],[0xe2,17,100],[0xc1,32]]) {
    const packet=encodeMidi(bytes,8201);assert.deepEqual(decodeMidi(new DataView(packet.buffer)),[bytes]);
  }
  const bytes=Uint8Array.of(128,130,0x90,60,55,131,62,81,132,0x80,60,0);
  assert.deepEqual(decodeMidi(new DataView(bytes.buffer)),[[144,60,55],[144,62,81],[128,60,0]]);
});
test('GATT MIDI writes are serialized; closing cancels queued writes',async()=>{
  let finish; const writes=[];
  const ble=new BluetoothMidi({onClose(){}});
  ble.io={properties:{writeWithoutResponse:true},removeEventListener(){},writeValueWithoutResponse(packet){
    writes.push([...packet].slice(2)); return new Promise(resolve=>{finish=resolve;});
  }};
  ble.send([144,60,120]);ble.send([128,60,0]);assert.equal(writes.length,1);
  finish();await new Promise(setImmediate);assert.equal(writes.length,2);
  ble.send([144,61,120]);ble.close();finish();await new Promise(setImmediate);assert.equal(writes.length,2);
});

test('manual disconnect releases owned notes and waits for ordered GATT writes', async()=>{
  const writes=[], pending=[];
  const device={gatt:{connected:true,disconnect(){this.connected=false;}},removeEventListener(){}};
  const ble=new BluetoothMidi({onClose(){}});
  ble.device=device;
  ble.io={properties:{writeWithoutResponse:true},removeEventListener(){},writeValueWithoutResponse(packet){
    writes.push([...packet].slice(2));
    return new Promise(resolve=>pending.push(resolve));
  }};
  const midi=new MidiManager();
  midi.setBluetoothPort({id:BLE_ID, name:'Synth', state:'connected', send:bytes=>ble.send(bytes)});
  midi.noteOn(BLE_ID,3,61,97,'chord');
  midi.control(BLE_ID,3,'sustain',1,'pedal');
  midi.setBluetoothPort(null);
  const closed=ble.finishAndClose();
  for(let i=0;i<4;i++) {
    assert.equal(device.gatt.connected,true);
    assert.ok(pending.length,'expected a pending GATT write');
    pending.shift()();
    await new Promise(setImmediate);
  }
  await closed;
  assert.equal(device.gatt.connected,false);
  assert.deepEqual(writes,[[146,61,97],[178,64,127],[130,61,0],[178,64,0]]);
  midi.setBluetoothPort({id:BLE_ID,name:'Other synth',state:'connected',send(){assert.fail('stale device MIDI');}});
  assert.equal(midi.sustainActive(BLE_ID,3),false);
});

test('unexpected device loss clears local sustain and cannot send cleanup to a new device', ()=>{
  const midi=new MidiManager(), writes=[];
  const oldPort={id:BLE_ID, name:'First synth', state:'connected', send:bytes=>writes.push([...bytes])};
  midi.setBluetoothPort(oldPort);
  midi.control(BLE_ID,2,'sustain',1,'pedal');
  midi.noteOn(BLE_ID,2,45,91,'bass');
  assert.equal(midi.sustainActive(BLE_ID,2),true);
  oldPort.send=()=>{throw Error('GATT disconnected');};
  midi.setBluetoothPort(null);
  const replacement=[];
  midi.setBluetoothPort({id:BLE_ID, name:'Second synth', state:'connected', send:bytes=>replacement.push([...bytes])});
  assert.equal(midi.sustainActive(BLE_ID,2),false);
  assert.deepEqual(replacement,[]);
  assert.deepEqual(writes,[[177,64,127],[145,45,91]]);
});
