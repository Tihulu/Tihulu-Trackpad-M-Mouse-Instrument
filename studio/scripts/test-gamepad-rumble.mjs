import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
import {ControllerRumble, effect, findRumblePad} from '../Resources/gamepad-studio/rumble.mjs';

const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-10, actual + ' vs ' + expected);

test('quiet kicks, snares and bass retain their own motor balance at the selected intensity', () => {
  for (const [part,note,deep] of [['drum',36,true],['drum',38,false],['bass',49,true]]) {
    for (const [gain,deepMix,brightMix,deepMs,brightMs,bassMs] of [
      [.2,.28,.24,76,42,100], [.5,.28,.24,76,42,100],
      [.8,.472,.456,94,52,124], [1,.6,.6,106,59,140]
    ]) {
      for (const velocity of [1,32,64,127]) {
        const pulse = effect(part,note,velocity,gain);
        const peak = gain * (.2 + .8 * velocity / 127);
        near(pulse.strongMagnitude, peak * (deep ? 1 : brightMix));
        near(pulse.weakMagnitude, peak * (deep ? deepMix : 1));
        assert.equal(pulse.duration,part==='bass'?bassMs:deep?deepMs:brightMs);
      }
      assert.equal(effect(part,note,0,gain),null);
    }
    assert.equal(effect(part,note,127,0),null);
  }
  assert.equal(effect('synth',36,80,1),null);
  for (const gain of [-1,NaN,Infinity,undefined]) assert.equal(effect('drum',36,127,gain),null);
  assert.deepEqual(effect('drum',36,500,8),effect('drum',36,127,1));
});

test('legacy pulse-only actuators receive MIDI return dynamics once and an explicit full-intensity manual test', async () => {
  const calls = [];
  const pad = {connected:true,hapticActuators:[{pulse:(strength,duration) => calls.push({strength,duration})}]};
  const receiver = new ControllerRumble(() => pad, {enabled:true,listen:true,gain:.5}, {setTimeout:()=>1,clearTimeout(){}});
  for (const status of [0x99,0x91]) {
    assert.equal(receiver.receive([status,41,1]),true);
    receiver.flush();
    near(calls.at(-1).strength,.5 * (.2 + .8 / 127));
    const count = calls.length;
    receiver.receive([status,41,0]);
    receiver.receive([status-0x10,41,96]);
    receiver.flush();
    assert.equal(calls.length,count);
  }
  await receiver.testSelected();
  assert.equal(calls.at(-1).duration,550);
  near(calls.at(-1).strength,.5);
  receiver.update({...receiver.config,enabled:false,gain:1});
  await receiver.testSelected();
  assert.equal(calls.at(-1).duration,550);
  near(calls.at(-1).strength,1);
});

test('rumble follows the assigned physical controller across sparse live-window snapshots', () => {
  const state={index:3,id:'assigned'};
  const unsupported={...state,connected:true};
  const supported={...state,connected:true,hapticActuators:[{pulse(){}}]};
  const wrongIdentity={index:3,id:'replacement',connected:true,vibrationActuator:{playEffect(){}}};
  const snapshot=pads=>({navigator:{getGamepads:()=>pads}});
  assert.equal(findRumblePad(state,[snapshot([wrongIdentity]),snapshot([null,unsupported]),snapshot([supported])]),supported);
  assert.equal(findRumblePad(state,[snapshot([wrongIdentity]),snapshot([unsupported])]),unsupported);
  assert.equal(findRumblePad(state,[snapshot([{...supported,connected:false}])]),null);
});

for (const action of ['disconnect','stop']) test(action+' cancels a late motor fallback without resuming released vibration', async () => {
  let resolveEffect, resets=0, fallback=0, otherHits=0;
  const motor={effects:['dual-rumble'],playEffect:()=>new Promise(resolve=>{resolveEffect=resolve;}),
    pulse:()=>{fallback++;return true;},reset:()=>{resets++;}};
  const other={pulse:()=>{otherHits++;return true;},reset(){}};
  const pads=[{connected:true,vibrationActuator:motor},{connected:true,hapticActuators:[other]}];
  const reports=[];
  const receiver=new ControllerRumble(slot=>pads[slot],{enabled:true,slots:[true,true]},
    {setTimeout:()=>1,clearTimeout(){}},(...args)=>reports.push(args));
  receiver.hit('drum',36,80,0);receiver.hit('drum',38,80,1);receiver.flush();
  assert.equal(otherHits,1);
  receiver.hit('drum',36,90,0);
  if(action==='disconnect')receiver.disconnect(0);else receiver.stop();
  assert.equal(receiver.pending.has(0),false);
  assert.equal(resets,1);
  resolveEffect('not-supported');
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(fallback,0);
  assert.deepEqual(reports,[]);
  if(action==='disconnect') {
    assert.equal(receiver.motors.get(1),other);
    receiver.hit('drum',38,90,1);receiver.flush();
    assert.equal(otherHits,2);
  } else assert.equal(receiver.motors.size,0);
});


test('standalone WK and DAW editor bridges forward shaped intensities without a second curve', async () => {
  const pulse = effect('drum',36,1,.8);
  const swift = await readFile(new URL('../Sources/NoSpeakerStudio/StudioGamepadInput.swift',import.meta.url),'utf8');
  const source = swift.match(/static let pageAdapter = #"""([\s\S]*?)"""/);
  assert.ok(source,'Standalone Gamepad bridge script missing');
  const calls = [], window = {dispatchEvent(){}};
  const context = {window,navigator:{},document:{addEventListener(){}},
    Event:class {constructor(type){this.type=type;}},performance:{now:()=>1}};
  window.webkit = {messageHandlers:{
    tihuluRumble:{postMessage:async request=>{calls.push(request);return true;}},
    tihuluStudioWindow:{postMessage:async()=>false}
  }};
  vm.runInNewContext(source[1],context);
  context.window.TihuluGamepads.update([{id:'Native Xbox',index:0,connected:true,motor:'stable-identity',buttons:[0],axes:[0,0]}]);
  const actuator = context.navigator.getGamepads()[0].vibrationActuator;
  assert.equal(await actuator.playEffect('dual-rumble',pulse),'complete');
  near(calls[0].strong,pulse.strongMagnitude);
  near(calls[0].weak,pulse.weakMagnitude);
  assert.equal(calls[0].duration,94);
  assert.equal(calls[0].identity,'stable-identity');
  await actuator.reset();
  assert.equal(calls[1].action,'reset');

  const dawSource = await readFile(new URL('../../daw-plugins/studios/gamepad/mac-controller.js',import.meta.url),'utf8');
  const dawCalls = [], callbacks = {};
  const dawWindow = {tihuluEmbeddedGamepad:true,dispatchEvent(){},addEventListener(){},
    __JUCE__:{backend:{
      addEventListener:(name,receive)=>callbacks[name]=receive,
      emitEvent:(name,request)=>{
        dawCalls.push(request);
        callbacks.tihuluMotorReply({request:request.request,ok:true});
      }
    }}
  };
  const daw = {window:dawWindow,navigator:{},performance:{now:()=>1},setTimeout,clearTimeout,Event:context.Event};
  vm.runInNewContext(dawSource,daw);
  callbacks.tihuluControllerFrame([{name:'DAW Xbox',identity:'daw-identity',motor:true,buttons:[0],axes:[0,0]}]);
  assert.equal(await daw.navigator.getGamepads()[0].vibrationActuator.playEffect('dual-rumble',pulse),'complete');
  near(dawCalls[0].strong,pulse.strongMagnitude);
  near(dawCalls[0].weak,pulse.weakMagnitude);
  assert.equal(dawCalls[0].duration,94);
  assert.equal(dawCalls[0].identity,'daw-identity');
});
