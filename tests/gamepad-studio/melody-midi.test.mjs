import test from 'node:test';
import assert from 'node:assert/strict';
import {MelodyMidi} from '../../docs/gamepad-studio/melody-midi.js';

function setup() {
  const packets=[], debt=[];
  const engine = new MelodyMidi({
    send:(port, bytes)=>{packets.push([port,...bytes]);return true;},
    remember:(...args)=>debt.push(args),
  });
  const events=()=>packets.filter(([,s])=>(s & 240)!==176).map(([, ...bytes])=>bytes);
  return {engine,packets,debt,events};
}

test('melodic Xbox pad uses its own selected port and channel for both tuning and gate',()=>{
  const {engine,packets,events}=setup();
  assert.ok(engine.noteOn('Logic',4,69.4,79,'pad:A'));
  assert.deepEqual(packets.slice(0,6).map(([,s,c,v])=>[s,c,v]),[
    [0xb3,101,0],[0xb3,100,0],[0xb3,6,2],[0xb3,38,0],[0xb3,101,127],[0xb3,100,127],
  ]);
  engine.noteOff('pad:A');
  assert.deepEqual(events(),[[0xe3,102,76],[0x93,69,79],[0x83,69,0],[0xe3,0,64]]);
  assert.ok(packets.every(([id])=>id==='Logic'));
});

test('last pad takes over and releases to earlier pitch and velocity; pedal never bends an old held note',()=>{
  const {engine,events,packets}=setup();
  engine.control('p',[0xb1,64,127]);
  engine.noteOn('p',2,64.25,90,'first');
  engine.noteOn('p',2,67-.25,57,'second');
  engine.noteOff('second');engine.noteOff('first');
  assert.ok(engine.ownsChannel('p',2)); assert.ok(engine.sustainActive('p',2));
  engine.noteOn('p',2,70,80,'new');
  engine.noteOff('new');engine.control('p',[0xb1,64,0]);
  assert.deepEqual(events(),[[0xe1,0,72],[0x91,64,90],[0x81,64,0],
    [0xe1,0,56],[0x91,67,57],[0x81,67,0],[0xe1,0,72],[0x91,64,90],[0x81,64,0],
    [0xe1,0,64],[0x91,70,80],[0x81,70,0],[0xe1,0,64]]);
  assert.ok(!packets.some(([,s,c,v])=>s===0xb1 && c===64 && v>=64));
  assert.equal(engine.voices.size,0);
});

test('release a group without re-sounding removed pads, keep another destination independent',()=>{
  const {engine,events}=setup();
  engine.noteOn('p',1,61.1,82,'p0:a');engine.noteOn('p',1,64.3,83,'p0:b');
  engine.noteOn('q',4,72.5,88,'p1:a');engine.releaseWhere(v=>v.owner.startsWith('p0:'));
  assert.deepEqual(events().slice(-2),[[0x80,64,0],[0xe0,0,64]]);
  assert.equal(engine.voices.size,1);assert.ok(engine.ownsChannel('q',4));
  engine.clear('q');assert.equal(engine.voices.size,0);assert.equal(engine.ownsChannel('q',4),false);
});

test('send the wheel bend plus tuning once; restore the neutral pitch after the last release',()=>{
  const {engine,events}=setup();
  engine.noteOn('p',1,60.25,80,'held');
  assert.equal(engine.control('p',[0xe0,127,127]),true);
  assert.deepEqual(events().at(-1),[0xe0,127,119]);
  assert.equal(engine.control('p',[0xb0,11,96]),false);
  engine.releaseOwner('held');assert.deepEqual(events().at(-1),[0xe0,0,64]);
});
