// SPDX-License-Identifier: AGPL-3.0-only
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import test from 'node:test';

const script = readFileSync(new URL('./mac-controller.js',import.meta.url),'utf8');

test('only the embedded Mac view replaces input; motors follow the controller identity through reconnection',async () => {
  const hardware = {}, browser = new EventTarget();
  vm.runInNewContext(script,{window:browser,navigator:hardware});
  assert.equal(hardware.getGamepads,undefined);
  const callbacks = new Map(), commands = [];
  browser.tihuluEmbeddedGamepad = true;
  browser.__JUCE__ = {backend:{
    addEventListener(name,fn){ callbacks.set(name,fn); },
    emitEvent(name,message) {
      assert.equal(name,'tihuluMotorRequest');
      commands.push(message);
      callbacks.get('tihuluMotorReply')({request:message.request,ok:message.identity !== 'left-old'});
    }
  }};
  vm.runInNewContext(script,{window:browser,navigator:hardware,performance,Event,setTimeout,clearTimeout});
  const pad = (name,identity,motor) => ({name,identity,motor,buttons:[0.8],axes:[0,1]});
  const give = data => callbacks.get('tihuluControllerFrame')(data);
  give([pad('Xbox','left-old',true),null,pad('Xbox','right',true),pad('generic','fourth',false)]);
  const old = hardware.getGamepads()[0], p3 = hardware.getGamepads()[2];
  assert.equal(old.buttons[0].pressed,true);
  assert.equal(hardware.getGamepads()[3].vibrationActuator,null);
  assert.equal(await p3.vibrationActuator.playEffect('dual-rumble',{duration:42,strongMagnitude:0.9,weakMagnitude:0.3}),'complete');
  assert.equal(commands[0].index,2);
  assert.equal(commands[0].strong,0.9);
  const lost = [];
  browser.addEventListener('gamepaddisconnected',e => lost.push(e.gamepad.identity));
  give([pad('Xbox','left-new',true),null,pad('Xbox','right',true),null]);
  assert.deepEqual(lost,['left-old','fourth']);
  assert.equal(await old.vibrationActuator.reset(),'not-supported');
  assert.equal(commands.at(-1).identity,'left-old');
  await hardware.getGamepads()[0].vibrationActuator.reset();
  assert.equal(commands.at(-1).identity,'left-new');
  browser.dispatchEvent(new Event('pagehide'));
  assert.equal(hardware.getGamepads().length,0);
});
