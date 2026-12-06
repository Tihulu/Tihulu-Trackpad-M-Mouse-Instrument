import test from 'node:test';
import assert from 'node:assert/strict';
import {PerformanceLoop} from '../../docs/mobile-studio/performance-loop.mjs';
import {Sequencer} from '../../docs/mobile-studio/sequencer.js';

function setup(){
  let time=0;
  const events=[];
  const transport=new Sequencer({clock:()=>time,setTimer:()=>0,clearTimer(){}});
  const loop=new PerformanceLoop({transport,
    noteOn:(id,n)=>events.push(['on',id,n]),noteOff:(id,n)=>events.push(['off',id,n]),drum:n=>events.push(['hit',n])});
  transport.setBpm(120);transport.start();
  return {loop,transport,events,at(ms){time=ms;loop.refresh();}};
}

test('free recording has an exact bar length, resizes with tempo, and preserves fractional pitches, clipping held gates at wrap',()=>{
  const {loop,transport,events,at}=setup();
  loop.noteOn('pre',55.125);assert.ok(loop.record(3));assert.equal(loop.state,'recording');
  at(100);loop.drum(38);at(600);loop.noteOff('pre');at(1000);loop.noteOn('late',62);at(2000);
  transport.setBpm(60);
  at(9999);assert.equal(loop.state,'recording');at(10000);assert.equal(loop.state,'playing');
  assert.deepEqual(events,[['on','loop:0',55.125]]);
  at(10200);assert.deepEqual(events.at(-1),['hit',38]);at(11200);assert.deepEqual(events.at(-1),['off','loop:0',55.125]);
  at(12000);assert.deepEqual(events.at(-1),['on','loop:1',62]);at(22000);
  assert.deepEqual(events.slice(-2),[['off','loop:1',62],['on','loop:0',55.125]]);
  transport.stop();assert.equal(loop.state,'idle');assert.equal(loop.sounding.size,0);assert.equal(loop.live.size,0);
});
test('a running backing arms at the next downbeat, skips missed attacks on wake, and keeps the previous take if arming is cancelled',()=>{
  const {loop,transport,events,at}=setup();transport.setGridEnabled(true);at(300);loop.record(1);assert.equal(loop.state,'armed');
  loop.noteOn('a',60);at(2100);assert.equal(loop.state,'recording');at(2200);loop.noteOff('a');loop.drum(36);
  at(10000);assert.deepEqual(events,[['on','loop:0',60]]);at(10650);assert.deepEqual(events.at(-1),['off','loop:0',60]);
  assert.equal(events.some(e=>e[0]==='hit'),false);
  loop.stop();const saved=loop.take;assert.ok(loop.record(7));loop.stop();assert.equal(loop.take,saved);
  assert.equal(loop.record(1.5),false);assert.equal(loop.record(Infinity),false);
  assert.ok(loop.play());at(12000);assert.deepEqual(events.at(-1),['on','loop:0',60]);loop.clear();assert.equal(loop.take,null);
});

test('a looped chord fired 3ms after the downbeat still gets its first drum and arp step exactly once',()=>{
  let time=0;const beats=[],pitches=[];
  const transport=new Sequencer({clock:()=>time,setTimer:()=>0,clearTimer(){},onGrid:n=>beats.push(n),onNoteOn:(_,n)=>pitches.push(n)});
  const loop=new PerformanceLoop({transport,
    noteOn:()=>transport.setChord(0,[55],{gridEnabled:true}),
    noteOff:()=>transport.setChord(0,[],{gridEnabled:false}),drum(){}});
  transport.configure(0,{enabled:true,part:'synth',pattern:'up',source:0,follow:true,rate:'1/8'});
  transport.setBpm(120);transport.start();loop.record(1);
  loop.noteOn('finger',55);time=70;loop.noteOff('finger');time=2003;loop.refresh();
  assert.deepEqual(beats,[0]);assert.deepEqual(pitches,[55]);
  loop.refresh();assert.deepEqual(beats,[0]);loop.stop();
});
