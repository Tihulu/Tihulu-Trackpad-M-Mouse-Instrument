import test from 'node:test';
import assert from 'node:assert/strict';
import {decodeMidi,encodeMidi,BluetoothMidi} from '../../docs/mobile-studio/bluetooth-midi.mjs';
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
