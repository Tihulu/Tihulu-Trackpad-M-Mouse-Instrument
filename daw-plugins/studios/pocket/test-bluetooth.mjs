// SPDX-License-Identifier: AGPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import {BluetoothMidi,BLE_ID} from '../../../studio/Resources/mobile-studio/bluetooth-midi.mjs';
import {readFile} from 'node:fs/promises';

// The offline editor serves .js files as ES modules in a browser. Use their
// module source directly so this test also works in Node 18/20 without a type
// override or a package.json that would change the rest of the repository.
const source = name => readFile(new URL('../../../studio/Resources/mobile-studio/' + name, import.meta.url), 'utf8');
const moduleUrl = text => 'data:text/javascript;base64,' + Buffer.from(text).toString('base64');
const controlsUrl = moduleUrl(await source('panel-controls.js'));
const {MidiManager} = await import(moduleUrl((await source('midi.js')).replace('./panel-controls.js', controlsUrl)));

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
