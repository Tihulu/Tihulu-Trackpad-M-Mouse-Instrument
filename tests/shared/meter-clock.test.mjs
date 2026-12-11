// SPDX-License-Identifier: AGPL-3.0-or-later
import test from 'node:test';
import assert from 'node:assert/strict';
import {Sequencer as Pocket} from '../../docs/mobile-studio/sequencer.js';
import {Sequencer as Gamepad} from '../../docs/gamepad-studio/sequencer.js';
import {Sequencer as Hand} from '../../docs/camera/accompaniment-clock.mjs';
import {PerformanceLoop as PocketLoop} from '../../docs/mobile-studio/performance-loop.mjs';
import {PerformanceLoop as GamepadLoop} from '../../docs/gamepad-studio/performance-loop.mjs';

const chord=[60,64,67];
function setup(Type,meter) {
  let now=0, serial=0;
  const timers=new Map(), drums=[], beats=[], attacks=[], releases=[];
  const seq=new Type({
    meter,clock:()=>now,
    setTimer(fn,delay){timers.set(++serial,{fn,at:now+delay});return serial;},
    clearTimer:id=>timers.delete(id),
    onGrid:step=>drums.push([now,step]),
    onBeat:(beat,accent)=>beats.push([now,beat,accent]),
    onNoteOn:(slot,note,velocity)=>attacks.push([now,slot,note,velocity]),
    onNoteOff:(slot,note)=>releases.push([now,slot,note]),
  });
  function at(end) {
    while(timers.size){
      const [id,event]=[...timers].sort((a,b)=>a[1].at-b[1].at)[0];
      if(event.at>end)break;
      now=event.at;timers.delete(id);event.fn();
      assert.ok(serial<5000,'runaway timer');
    }
    now=end;
  }
  seq.setBpm(120);
  seq.start();
  return {seq,at,drums,beats,attacks,releases,timers};
}

for(const [name,Type] of Object.entries({Pocket,Gamepad,Hand})) {
  test(name+' 9/8 counts 18 sixteenths and gives the arp a short final quarter',()=>{
    const {seq,at,drums,beats,attacks,releases,timers}=setup(Type,'9/8');
    seq.configure(0,{enabled:true,part:'synth',pattern:'up',rate:'1/4',gate:.72});
    seq.configure(1,{enabled:true,source:0,part:'bass',pattern:'octave',rate:'1/8'});
    seq.setMetronome(true);
    seq.setChord(0,chord,{gridEnabled:true});
    assert.deepEqual(seq.meter.groups,[2,2,2,3]);
    at(2250);
    assert.deepEqual(drums,Array.from({length:19},(_,i)=>[i*125,i%18]));
    assert.deepEqual(beats,Array.from({length:10},(_,i)=>[i*250,i%9,[0,2,4,6].includes(i%9)]));
    const arp=attacks.filter(a=>a[1]===0);
    assert.deepEqual(arp.map(([t,,n])=>[t,n]),[[0,60],[500,64],[1000,67],[1500,60],[2000,64],[2250,60]]);
    assert.ok(releases.some(([t,s])=>s===0&&t===2180));
    const bass=attacks.filter(a=>a[1]===1);
    assert.deepEqual(bass.map(a=>a[2]),[36,48,36,48,36,48,36,48,36,36]);
    assert.ok(bass[0][3]>bass[2][3]&&bass[2][3]>bass[1][3]);
    assert.equal(seq.state(0).step,0);
    at(22500);
    assert.equal(drums.length,181);
    assert.equal(attacks.length,10*(5+9)+2);
    assert.deepEqual(beats.at(-1),[22500,0,true]);
    seq.stop();assert.equal(timers.size,0);
  });

  test(name+' 5/4 keeps fractional phase across a BPM edit and accents 3+2',()=>{
    const {seq,at,drums,beats,attacks}=setup(Type,'5/4');
    seq.configure(0,{enabled:true,part:'synth',pattern:'up',rate:'1/4'});
    seq.setMetronome(true);seq.setChord(0,chord,{gridEnabled:true});
    at(775);seq.setBpm(60);at(4224);
    assert.deepEqual(drums.at(-1),[3975,19]);
    assert.deepEqual(beats,[[0,0,true],[500,1,false],[1225,2,false],[2225,3,true],[3225,4,false]]);
    at(4225);
    assert.deepEqual(drums.at(-1),[4225,0]);
    assert.deepEqual(beats.at(-1),[4225,0,true]);
    assert.deepEqual(attacks.map(a=>a[2]),[60,64,67,60,64,60]);
    seq.stop();
  });

  test(name+' joins a running 7/16 bar and preserves smooth changes at the downbeat',()=>{
    const {seq,at,drums,attacks}=setup(Type,'7/16');
    seq.setGridEnabled(true);at(600);
    seq.configure(0,{enabled:true,part:'synth',pattern:'up',rate:'1/4'});
    seq.setChord(0,chord);
    at(850);
    seq.transition(0,[62,65,69],{smooth:true},next=>seq.setChord(0,next));
    at(875);
    assert.deepEqual(attacks.map(a=>a.slice(0,3)),[[875,0,62]]);
    at(1375);assert.equal(seq.state(0).step,4);
    assert.equal(seq.setMeter('7/16'),false);
    assert.equal(seq.setMeter('5/4'),true);
    assert.equal(seq.barSteps,20);
    at(2500);
    assert.deepEqual(drums.map(a=>a[0]),Array.from({length:21},(_,i)=>i*125));
    assert.deepEqual(attacks.map(a=>a[0]),[875,1375,1500,2000,2500]);
    assert.deepEqual(drums.at(-1),[2500,0]);
    seq.stop();
  });

  test(name+' preserves legacy 4/4 voicing across bars and supports custom group accents',()=>{
    const {seq,at,beats,attacks}=setup(Type);
    seq.configure(0,{enabled:true,part:'synth',pattern:'up',rate:'1/8'});
    seq.setMetronome(true);seq.setChord(0,chord);
    at(2000);
    assert.equal(seq.state(0).step,8);
    assert.deepEqual(attacks.at(-1),[2000,0,67,110]);
    assert.deepEqual(beats.map(b=>b[2]),[true,false,false,false,true]);
    seq.setMeter({numerator:4,denominator:4,groups:[3,1]});at(4000);
    assert.deepEqual(beats.slice(5),[[2500,1,false],[3000,2,false],[3500,3,true],[4000,0,true]]);
    assert.equal(attacks.filter(a=>a[0]===2000).length,1);
    assert.equal(seq.state(0).step,0);
    seq.stop();
  });
}

for(const [name,Type,Loop] of [['Pocket',Pocket,PocketLoop],['Gamepad',Gamepad,GamepadLoop]]) {
  test(name+' records and replays at 9/8 bar boundaries and protects takes on meter changes',()=>{
    const {seq,at,timers}=setup(Type,'9/8');
    const played=[];
    const loop=new Loop({transport:seq,noteOn:(_,n)=>played.push(n),noteOff(){},drum(){}});
    seq.setGridEnabled(true);at(300);
    assert.equal(loop.record(1),true);
    assert.equal(seq.setMeter('5/4'),false);
    loop.noteOn('held',60.25);
    at(2249);assert.equal(loop.state,'armed');
    at(2250);assert.equal(loop.state,'recording');
    at(2350);loop.noteOff('held');
    assert.equal(seq.setMeter('5/4'),false);
    at(4499);assert.equal(loop.state,'recording');
    at(4500);assert.deepEqual(played,[60.25]);
    assert.equal(seq.setMeter('5/4'),false);
    loop.stop();const take=loop.take;
    assert.equal(seq.setMeter('5/4'),true);
    assert.equal(loop.canPlay,false);
    assert.equal(loop.play(),false);assert.equal(loop.take,take);
    seq.setMeter({numerator:9,denominator:8,groups:[3,3,3]});
    assert.equal(loop.play(),true);
    at(6750);assert.deepEqual(played,[60.25,60.25,60.25]);
    seq.stop();assert.equal(timers.size,0);
  });
}
