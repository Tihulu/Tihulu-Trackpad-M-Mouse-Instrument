// SPDX-License-Identifier: AGPL-3.0-or-later
import test from 'node:test';
import assert from 'node:assert/strict';
import {PianoEngine} from '../../docs/scale-piano/engine.js';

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
  assert.ok(Math.abs((lo+128*hi-8192)*12/8191-.77)<.001);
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
