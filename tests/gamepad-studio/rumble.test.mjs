import test from 'node:test';
import assert from 'node:assert/strict';
import {ControllerRumble, effect} from '../../docs/gamepad-studio/rumble.mjs';
test('velocity, motor balance, four-way routing and terminal Logic return',()=>{
  const calls=[], timers={setTimeout:()=>42,clearTimeout(){}};
  const getPad=slot=>({connected:true,vibrationActuator:{playEffect:(type,params)=>calls.push({slot,type,...params})}});
  const r=new ControllerRumble(getPad,{},timers);
  r.hit('drum',36,120,0);r.flush();assert.equal(calls.length,0);
  r.update({enabled:true,shared:true,slots:[true,true,true,true],listen:true});
  assert.equal(r.receive([0x99,36,64]),true);assert.equal(r.receive([0x91,40,120]),true);
  assert.equal(r.receive([0x92,40,120]),false);assert.equal(r.receive([0x89,36,0]),true);
  r.flush();assert.deepEqual(calls.map(x=>x.slot),[0,1,2,3]);assert.equal(calls[0].duration,100);
  calls.length=0;r.update({enabled:true,slots:[true,false,true,false],listen:true});
  r.hit('drum',38,35,3);r.flush();assert.deepEqual(calls.map(x=>x.slot),[3]);
  calls.length=0;r.receive([0x99,38,120]);r.flush();assert.deepEqual(calls.map(x=>x.slot),[0,2]);
  r.receive([0x99,38,0]);r.flush();assert.equal(calls.length,2);
  assert.ok(effect('drum',38,35,1).weakMagnitude<effect('drum',38,127,1).weakMagnitude);
  assert.ok(effect('bass',40,100,1).strongMagnitude>effect('drum',42,100,1).strongMagnitude);
});
