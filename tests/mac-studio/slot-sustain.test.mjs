// SPDX-License-Identifier: AGPL-3.0-or-later
import test from 'node:test';
import assert from 'node:assert/strict';
import {Performance} from '../../docs/mac-studio/performance.js';
import {setup,touchbarSlot} from '../../docs/mac-studio/settings.js';

const slot=6;
const owner='bar:slot:6';
function instrument() {
  const prefs=setup(), controls=new Set(), changes=[], events=[];
  const engine={running:true,
    setHelper(target,level,key){assert.equal(target,'sustain');assert.equal(level,1);controls.add(key);events.push(['down',key]);},
    releaseHelper(key){controls.delete(key);events.push(['up',key]);},
    panic(){controls.clear();}};
  const player=new Performance({engine,settings:()=>prefs,onSlot:(i,active,locked)=>changes.push([i,active,!!locked])});
  function point(down,x,{y=.5,width=100,id=1,cancelled=false}={}) {
    player.slot(slot,down,x,'screen',id,cancelled,{x,y,width});
  }
  return {prefs,player,engine,controls,events,changes,point};
}

test('sustain defaults to hold and slide while explicit saved release modes round trip',()=>{
  assert.equal(setup().slots[slot].release,'slide');
  for (const release of ['spring','keep','slide']) {
    const stored=setup();stored.slots[slot].release=release;
    assert.equal(setup(JSON.parse(JSON.stringify(stored))).slots[slot].release,release);
  }
  assert.equal(touchbarSlot({action:'sustain'},1).release,'slide');
  assert.equal(touchbarSlot({action:'cc',release:'slide'},slot).release,'spring');
});

test('a sustain slot holds, slides to lock, unlocks on the next press, and rejects cancelled/outside gestures',()=>{
  const {player,controls,events,changes,point}=instrument();
  point(true,.1);point(true,.9);
  assert.ok(controls.has(owner));point(false,.1);assert.ok(!controls.has(owner));
  point(true,.1);point(true,.9);point(false,.9);
  assert.deepEqual(changes.at(-1),[slot,true,true]);assert.ok(controls.has(owner));
  assert.deepEqual(events,[['down',owner],['up',owner],['down',owner]]);
  point(true,.2);assert.ok(!controls.has(owner));point(false,.9);
  assert.deepEqual(player.slotState(slot),{active:false,locked:false});
  for (const [end,options] of [[.9,{cancelled:true}],[.9,{y:-.1}],[1.05,{}],[.25,{}]]) {
    point(true,.1);point(false,end,options);assert.ok(!controls.has(owner));
  }
  point(true,.1,{width:55});point(false,.95,{width:55});assert.ok(!controls.has(owner));
  player.slot(slot,true,1,'function-key',slot);
  player.slot(slot,false,undefined,'function-key',slot);
  assert.ok(!controls.has(owner));assert.equal(player.slots.size,0);
});

test('latch and physical key holds have independent lifetimes and release on panic or edit',()=>{
  const {player,controls,point,prefs}=instrument();
  const key=down=>player.slot(slot,down,1,'function-key',slot);
  key(true);point(true,.1);point(false,.95);
  point(true,.2,{id:2});point(false,.2,{id:2});assert.ok(controls.has(owner));
  key(false);assert.ok(!controls.has(owner));
  key(true);player.toggleSlotLock(slot);player.toggleSlotLock(slot);
  assert.deepEqual(player.slotState(slot),{active:true,locked:false});
  key(false);assert.ok(!controls.has(owner));
  player.toggleSlotLock(slot);assert.deepEqual(player.slotState(slot),{active:true,locked:true});
  player.clearSlot(slot);assert.ok(!controls.has(owner));
  player.toggleSlotLock(slot);player.panic();assert.ok(!controls.has(owner));
  prefs.slots[slot].release='spring';player.toggleSlotLock(slot);
  assert.equal(player.slots.size,0);
});

test('a late audio start cannot reinstate a cancelled or reassigned pedal',async()=>{
  const {player,engine,controls,point}=instrument();
  engine.running=false;let complete;
  engine.start=()=>new Promise(resolve=>{complete=resolve;});
  point(true,.1);point(false,.9,{cancelled:true});
  point(true,.1);point(false,.95);player.clearSlot(slot);
  complete(true);await player.starting;await Promise.resolve();
  assert.ok(!controls.has(owner));
});
