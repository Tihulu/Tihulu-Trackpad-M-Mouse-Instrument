// SPDX-License-Identifier: AGPL-3.0-or-later
import test from 'node:test';
import assert from 'node:assert/strict';
import {createPlayer} from '../../docs/gamepad-studio/core.js';
import {Performance} from '../../docs/gamepad-studio/performance.js';
import {Sequencer} from '../../docs/gamepad-studio/sequencer.js';
import {normalizeAccompaniment,syncAccompaniment} from '../../docs/gamepad-studio/gamepad-accompaniment.js';

function rig() {
  const players=[0,1,2,3].map(createPlayer), live=[], events=[], out=new Map(), sound=new Map();
  const player=players[1];
  player.output='both';player.midiOutput='out';
  const perf=new Performance({
    getPlayers:()=>players,
    midi:{noteOn:(port,channel,n,v,key)=>out.set(key,n),noteOff:(port,channel,n,key)=>out.delete(key),panic:()=>out.clear()},
    audio:{noteOn:(n,v,slot,key,tone)=>sound.set(key,[n,tone]),noteOff:(n,slot,key)=>sound.delete(key),panic:()=>sound.clear()}
  });
  perf.looper={noteOn:(key,gesture)=>events.push(gesture),noteOff(){}};
  perf.onPadStrike=(slot,index,notes)=>live.push({slot,index,notes});
  perf.running=true;
  return {players,player,perf,live,events,out,sound};
}

test('only sounded manual pad attacks enter a custom set, keeping fractional pitches and latch releases independent',()=>{
  const {player,perf,live,events,out,sound}=rig();
  const notes=[52,60.4192,68];
  player.buttons[0]={type:'chord',notes,sound:'oud',mode:'toggle'};
  perf.button(1,0,true);perf.button(1,0,true);perf.button(1,0,false);
  assert.deepEqual(live,[{slot:1,index:0,notes}]);
  const button=structuredClone(player.buttons[0]);
  assert.equal(perf.customSetChord(1,{notes,sound:'kanun'}),true);
  assert.deepEqual([...out.values()],[...notes,...notes]);
  assert.deepEqual([...sound.values()].slice(-3),notes.map(n=>[n,'kanun']));
  perf.customSetChord(1,null);
  assert.deepEqual([...out.values()],notes);
  assert.deepEqual([...sound.values()],notes.map(n=>[n,'oud']));
  assert.deepEqual(player.buttons[0],button);
  assert.ok(perf.isPadLatched(1,0));
  perf.button(1,0,true);perf.button(1,0,false);
  assert.equal(sound.size+out.size,0);
  perf.songButton(1,0,true);perf.songButton(1,0,false,true);
  perf.replayGesture('take',events[0]);perf.releaseLoopGesture('take',events[0]);
  assert.equal(events.length,1);
  assert.equal(live.length,1);
  perf.customSetChord(1,{notes:[77.125]});perf.panic();
  assert.equal(perf.active.size+sound.size+out.size,0);
});

test('custom steps keep the drum clock and bass in phase with the arpeggio, then restore other hands on stop',()=>{
  const {players,player,perf,out,sound}=rig();
  player.accompaniment=normalizeAccompaniment({source:1,arp:'up',bass:'root',dry:false,drums:{enabled:true,trigger:'notes'}},1);
  let now=0;
  const grid=[],hits=[];
  const clock=new Sequencer({slotCount:12,clock:()=>now,setTimer:()=>0,clearTimer(){},
    onGrid:i=>grid.push(i),onNoteOn:(part,n)=>hits.push([part,n])});
  clock.setBpm(120);perf.setSequenceTransport(clock);syncAccompaniment(clock,players);clock.start();
  perf.button(1,12,true);
  const held=player.buttons[12].notes;
  const first=[48,55.25,64],next=[47,54,62];
  perf.customSetChord(1,{notes:first});
  assert.deepEqual(clock.state(6).chord,first);
  assert.deepEqual(clock.state(7).chord,first);
  assert.equal(out.size+sound.size,0);
  now=125;clock.refreshClock();
  now=249;perf.customSetChord(1,null,true);perf.customSetChord(1,{notes:next});
  now=250;clock.refreshClock();
  assert.deepEqual(grid,[0,1,2]);
  assert.deepEqual(hits.slice(-2),[[6,54],[7,47]]);
  perf.customSetChord(1,null);
  assert.deepEqual(clock.state(6).chord,held);
  perf.button(1,12,false);
  assert.deepEqual(clock.state(6).chord,[]);
  assert.equal(perf.drumGateOpen(1),false);
  assert.equal(clock.hasTransition(1),false);
});
