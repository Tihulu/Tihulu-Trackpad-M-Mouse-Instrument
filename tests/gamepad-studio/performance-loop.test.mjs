// SPDX-License-Identifier: AGPL-3.0-or-later
import test from 'node:test';
import assert from 'node:assert/strict';
import {Performance} from '../../docs/gamepad-studio/performance.js';
import {PerformanceLoop} from '../../docs/gamepad-studio/performance-loop.mjs';
import {Sequencer} from '../../docs/gamepad-studio/sequencer.js';
import {MidiManager} from '../../docs/gamepad-studio/midi.js';
import {createPlayer} from '../../docs/gamepad-studio/core.js';

test('a three-bar Xbox take replays pitches, manual drums and pedal with separate live owners',()=>{
  let now=0;
  const players=[0,1,2,3].map(createPlayer);
  const notes=[55,58-0.0566,62+0.0189];
  Object.assign(players[0],{role:'pads',midiOutput:'port',output:'both',channel:1,worldBank:{midi:'voices',members:[5,6,7]}});
  players[0].buttons[0]={type:'chord',notes,mode:'hold'};
  Object.assign(players[1],{midiOutput:'port',output:'both',channel:10});
  players[1].buttons[0]={type:'drum',note:38,drum:'snare'};
  const messages=[],hits=[],starts=[];
  const midi=new MidiManager();
  midi.access={inputs:new Map(),outputs:new Map([['port',{id:'port',state:'connected',send:b=>messages.push([...b])}]])};
  const audio={noteOn:(n,v,slot,key)=>starts.push({n,key}),noteOff(){},setControl(){},releasePrefix(){},panic(){},playDrum:id=>hits.push(id)};
  const perf=new Performance({audio,midi,getPlayers:()=>players});
  perf.running=true;
  const seq=new Sequencer({slotCount:12,clock:()=>now,setTimer:()=>0,clearTimer(){}});
  const loop=new PerformanceLoop({transport:seq,noteOn:(k,d)=>perf.replayGesture(k,d),noteOff:(k,d)=>perf.releaseLoopGesture(k,d),
    drum:d=>perf.replayGesture('snare',d),release:()=>perf.releaseLoopVoices()});
  perf.looper=loop;perf.setSequenceTransport(seq);
  seq.setBpm(120);seq.start();loop.record(3);
  now=100;perf.button(0,0,true);perf.setPedal(0,true,'record');perf.button(1,0,true);perf.button(1,0,false);
  now=300;perf.button(0,0,false);perf.setPedal(0,false,'record');
  assert.equal(loop.take.notes.length,2);assert.equal(loop.take.drums.length,1);
  now=6000;loop.refresh();assert.equal(loop.state,'playing');
  now=6100;loop.refresh();
  assert.deepEqual(starts.filter(t=>t.key.includes(':loop:')).map(t=>t.n),notes);
  assert.deepEqual(hits,['snare','snare']);
  assert.equal(midi.sustainActive('port',1),true);
  perf.releaseHands();
  assert.ok([...perf.active.keys()].some(k=>k.startsWith('p0:loop:')));
  perf.setPedal(0,true,'still-playing');perf.button(0,0,true);
  loop.stop();
  assert.equal(midi.sustainActive('port',1),true);
  assert.ok(perf.active.has('p0:gamepad:0'));
  assert.ok(![...perf.active.keys()].some(k=>k.includes(':loop:')));
  assert.equal(loop.take.notes.length,2);
  perf.button(0,0,false);perf.setPedal(0,false,'still-playing');
  assert.equal(midi.sustainActive('port',1),false);
  perf.running=false;perf.panic();
});
