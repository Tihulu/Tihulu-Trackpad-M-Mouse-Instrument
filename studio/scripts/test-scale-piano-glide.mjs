// SPDX-License-Identifier: AGPL-3.0-or-later
import test from 'node:test';
import assert from 'node:assert/strict';
import {PianoEngine} from '../Resources/scale-piano/engine.js';

const degrees=[0,9,13,22,26,31,26,31,35,31].map(n=>67+n*12/53);
function setup(midiTuning) {
  let time=0;
  const jobs=new Map(),messages=[];
  const clock={now:()=>time,set(fn,ms){jobs.set(fn,time+ms);return fn;},clear:fn=>jobs.delete(fn)};
  function tick(ms){
    const end=time+ms;
    while(jobs.size){
      const [f,t]=[...jobs].sort((a,b)=>a[1]-b[1])[0];
      if(t>end)break;
      jobs.delete(f);time=t;f();
    }
    time=end;
  }
  const engine=new PianoEngine({clock});
  engine.configure({mode:'midi',midiTuning,output:{id:'virtual',send:m=>messages.push([...m])}});
  return {engine,messages,tick,jobs};
}
for(const mode of ['poly','melody'])test('Nihavend 53: tuned slides stay monotone across the MIDI bend limit in '+mode,()=>{
  const {engine,messages,tick,jobs}=setup(mode);
  engine.noteOn('finger',degrees[0]);
  const member=engine.held.get('finger').member;
  const range=engine.receiverRange;
  let anchor=degrees[0],pitch=anchor;
  for(const target of degrees.slice(1)){
    const direction=Math.sign(target-pitch);
    messages.length=0;
    assert.equal(engine.glide('finger',target,36),true);
    tick(37);
    let bend=0,steps=0;
    for(const [status,lo,hi] of messages){
      assert.equal((status&15)+1,member);
      if(status>>4===8){assert.equal(lo,anchor);anchor=null;continue;}
      if(status>>4===14){
        const delta=lo+(hi<<7)-8192;
        bend=delta*range/(delta<0?8192:8191);
        if(anchor===null)continue;
      }else if(status>>4===9){assert.equal(anchor,null);anchor=lo;}
      else assert.fail('unexpected event');
      const next=anchor+bend;
      assert.ok(direction*(next-pitch)>=-0.0001);
      pitch=next;steps++;
    }
    assert.ok(steps>=7);
    assert.ok(Math.abs(target-pitch)*100<.08);
    assert.equal(jobs.size,0);
    if(mode==='poly')assert.equal(anchor,67);
  }
  engine.noteOff('finger');
  assert.ok(messages.some(([s,key])=>s>>4===8 && key===anchor));
});
test('retargeting, second finger, wheel, pedal release and panic do not leave stale glides',()=>{
  const {engine,messages,tick,jobs}=setup('poly');
  engine.noteOn('a',69.3);
  engine.noteOn('b',72.2);
  engine.control('pitch',.5);
  messages.length=0;
  engine.glide('a',71.3,100);tick(25);
  assert.equal(engine.held.get('a').position,69.8);
  engine.glide('a',68.77,60);tick(5);
  assert.ok(engine.held.get('a').position<69.8);
  assert.ok(messages.every(([s])=>s===0xe1));
  assert.equal(engine.held.get('b').pitch,72.2);
  engine.control('sustain',127);engine.noteOff('a');
  assert.equal(jobs.size,0);
  const [,lo,hi]=messages.filter(([s])=>s===0xe1).at(-1);
  // After reversing, retain 5 ms of the 60 ms glide plus the 1-semitone wheel.
  const atLift=69.8+(68.77-69.8)*5/60;
  assert.ok(Math.abs((lo+128*hi-8192)*12/8191-(atLift-69+1))<.001);
  engine.control('sustain',0);
  engine.glide('b',70.123,100);tick(9);engine.panic();
  const count=messages.length;tick(300);
  assert.equal(messages.length,count);assert.equal(jobs.size,0);
});
test('a temporarily inaudible Melody finger resumes with one correctly tuned attack',()=>{
  const {engine,messages,tick}=setup('melody');
  engine.noteOn('a',60.1);engine.noteOn('b',62);
  messages.length=0;engine.glide('a',67.27,36);tick(60);
  assert.equal(messages.length,0);
  engine.noteOff('b');
  assert.deepEqual(messages.map(m=>m[0]),[0x80,0xe0,0x90]);
  assert.equal(messages.at(-1)[1],67);
  engine.glide('a',70,100);tick(5);engine.releaseSource('a');
  const count=messages.length;tick(120);assert.equal(messages.length,count);
});
test('retargets faster than the 5 ms timer still advance from the current interpolated pitch',()=>{
  const {engine,messages,tick,jobs}=setup('poly');
  engine.noteOn('a',60.1);
  messages.length=0;
  let from=60.1;
  for(let i=1;i<=10;i++){
    const target=60.1+i;
    engine.glide('a',target,36);
    const [s,lo,hi]=messages.at(-1);
    assert.equal(s,0xe1);
    assert.ok(Math.abs(60+(lo+hi*128-8192)*12/8191-from)<.0008);
    from+=(target-from)*4/36;tick(4);
  }
  assert.equal(jobs.size,1);tick(42);
  assert.equal(engine.held.get('a').position,70.1);
  assert.ok(messages.every(([s])=>s===0xe1));assert.equal(jobs.size,0);
});
for(const mode of ['poly','melody'])test('key-up mid-slide with sustain never attacks an out-of-range destination in '+mode,()=>{
  const {engine,messages,tick,jobs}=setup(mode);
  engine.control('sustain',127);engine.noteOn('a',60.1);
  engine.glide('a',72.25,100);tick(5);
  const position=engine.held.get('a').position;
  messages.length=0;engine.noteOff('a');tick(110);
  assert.equal(jobs.size,0);assert.equal([...engine.voices][0].pitch,position);
  engine.control('sustain',0);
  assert.deepEqual(messages.filter(([s])=>[8,9].includes(s>>4)),[[mode==='poly'?0x81:0x80,60,0]]);
  assert.equal(engine.activeCount,0);
});
test('an MPE pedal tail keeps its last bend and a different anchor gets a fresh channel',()=>{
  const {engine,messages,tick}=setup('poly');
  engine.control('sustain',127);
  engine.noteOn('slide',60.1);engine.glide('slide',67.25,36);tick(40);
  engine.noteOff('slide');messages.length=0;
  engine.noteOn('repeat',67.25);
  assert.deepEqual(messages.at(-1),[0x92,67,96]);
  engine.control('pitch',1);engine.configure({bendRange:12});
  assert.ok(!messages.some(([s])=>(s&15)===1),'no bends or RPN to a released member');
  engine.noteOff('repeat');engine.control('sustain',0);
  assert.equal(engine.activeCount,0);
});
test('MPE member selection uses the actual bend at release, even after a wheel change',()=>{
  const {engine,messages}=setup('poly');
  engine.control('sustain',127);
  engine.noteOn('old',60.25);engine.noteOff('old');
  engine.control('pitch',.5);engine.noteOn('again',60.25);
  assert.deepEqual(messages.at(-1),[0x92,60,96]);
});
test('a transient glide re-attack failure recovers once and a closed port leaves no phantom key',()=>{
  const {engine,messages,tick,jobs}=setup('poly');
  engine.noteOn('a',60.1);
  const send=engine.output.send;
  let failures=0;
  engine.output.send=m=>m[0]===0x91 && !failures++ ? false : send(m);
  engine.glide('a',73.1,36);tick(40);
  assert.deepEqual(messages.filter(([s])=>s>>4===9).map(m=>m[1]),[60,73]);
  engine.output.send=m=>m[0]===0x91 ? false : send(m);
  engine.glide('a',54.25,36);tick(40);
  assert.equal(engine.held.size,0);assert.equal(engine.activeCount,0);assert.equal(jobs.size,0);
  assert.equal(engine.noteOff('a'),false);
  assert.deepEqual(messages.filter(([s])=>s>>4===8).map(m=>m[1]),[60,73]);
  engine.output.send=send;engine.noteOn('b',64.25);engine.noteOff('b');
  assert.deepEqual(messages.at(-1),[0x82,64,0]);
});
test('a failed Melody slide restores the previous physical key',()=>{
  const {engine,messages,tick,jobs}=setup('melody');
  engine.noteOn('a',57.25);engine.noteOn('b',60.1);
  const send=engine.output.send;
  engine.output.send=m=>m[0]===0x90 && m[1]!==57 ? false : send(m);
  messages.length=0;engine.glide('b',65.2,20);tick(30);
  assert.equal(engine.held.size,1);assert.equal(engine.melodyVoice.owner,'a');
  assert.deepEqual(messages.slice(-2),[[0xe0,0,72],[0x90,57,96]]);
  assert.equal(jobs.size,0);
  engine.noteOff('a');assert.equal(engine.activeCount,0);
});
test('the Melody wheel stays in tune after a pedal-held slide reaches its bend limit',()=>{
  const {engine,messages,tick}=setup('melody');
  engine.control('sustain',127);engine.noteOn('a',60.1);
  engine.glide('a',61.9,20);tick(30);engine.noteOff('a');
  messages.length=0;engine.control('pitch',1);
  const [off,bend,on]=messages;
  assert.deepEqual(off,[0x80,60,0]);assert.deepEqual(on,[0x90,62,96]);
  assert.ok(Math.abs(62+(bend[1]+128*bend[2]-8192)*2/8191-63.4)<.00013);
  engine.control('sustain',0);assert.equal(engine.activeCount,0);
  assert.deepEqual(messages.slice(-2),[[0x80,62,0],[0xe0,0,64]]);
});
test('a simultaneous MIDI pedal and wheel reset ends the Melody gate before changing pitch',()=>{
  const {engine,messages,tick}=setup('melody');
  engine.handleMIDI([0xe0,0,0]);engine.handleMIDI([0xb0,64,127]);
  engine.handleMIDI([0x90,60,85]);engine.glide('midi:1:60',63.4,20);tick(30);
  engine.handleMIDI([0x80,60,0]);messages.length=0;
  engine.handleMIDI([0xb0,121,0]);
  assert.deepEqual(messages,[[0x80,60,0],[0xe0,0,64]]);
  assert.equal(engine.activeCount,0);
});

for(const mode of ['poly','melody'])test('sustain holds the fractional pitch at lift between ticks in '+mode,()=>{
  const {engine,messages,tick,jobs}=setup(mode);
  engine.noteOn('a',67);
  engine.glide('a',67+9*12/53,36);tick(13);
  engine.control('sustain',127);
  messages.length=0;engine.noteOff('a');tick(50);
  const expected=67+9*12/53*13/36;
  assert.ok(Math.abs([...engine.voices][0].pitch-expected)<1e-9);
  const [,lo,hi]=messages.findLast(([s])=>s>>4===14);
  assert.ok(Math.abs(67+(lo+128*hi-8192)*engine.receiverRange/8191-expected)<.0008);
  assert.ok(!messages.some(([s])=>s>>4===9));
  assert.equal(jobs.size,0);
  engine.control('sustain',0);assert.equal(engine.activeCount,0);
});
