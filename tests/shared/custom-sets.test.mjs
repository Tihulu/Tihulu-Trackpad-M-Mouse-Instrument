// SPDX-License-Identifier: AGPL-3.0-or-later
import test from 'node:test';
import assert from 'node:assert/strict';
import {customTransport,parseSetChord,setChord,readCustomSets} from '../../docs/camera/custom-sets.mjs';

test('custom chords preserve ordered bass, alternate octaves, pitch offsets and per-pad sounds',()=>{
  const pad={label:'my pad',notes:[57,50.125,62,65],index:3,sound:'felt-piano'};
  const copy=setChord(pad);
  assert.deepEqual(copy,pad);
  pad.notes[0]=48;assert.equal(copy.notes[0],57);
  assert.deepEqual(parseSetChord('Dm = D3 A3 D4 F4'),{label:'Dm',notes:[50,57,62,65]});
  assert.deepEqual(parseSetChord('E2 E3 A3 C4').notes,[40,52,57,60]);
  assert.deepEqual(parseSetChord('50,57,62,65.125').notes,[50,57,62,65.125]);
  assert.deepEqual(parseSetChord('G#2 B3+12.5c Eb4-23¢').notes,[44,59.125,62.77]);
  assert.deepEqual(parseSetChord('G7').notes,[55,59,62,65]);
  assert.deepEqual(parseSetChord('am/e').notes,[52,57,60,64]);
  assert.equal(parseSetChord('G♭maj7').notes.length,4);
  for(const value of ['','Doe','D3 Q3','Am =','A = B = C','127.5 55','50,51,','-3','256'])assert.equal(parseSetChord(value),null,value);
  for(const notes of [[],null,[null],[Infinity],[-1],[128],['60']])assert.equal(setChord({notes}),null);
});
test('valid set queues repeat intentional entries and ignore invalid references',()=>{
  const a={version:1,sets:[{name:'A',steps:[{notes:[61.43],beats:1.5}]},{name:'B',steps:[]}],
    active:1,queue:[1,0,0,-1,12,'1',null],loop:true,chain:true,bpm:113,open:true};
  const data=readCustomSets(JSON.stringify(a));
  assert.deepEqual(data.queue,[1,0,0]);
  assert.equal(data.sets[0].steps[0].notes[0],61.43);
  assert.equal(data.active,1);assert.ok(data.chain&&data.loop&&data.open);
  for(const beats of [0,-3,null,'9',1/64,33]){
    a.sets[0].steps[0].beats=beats;
    assert.throws(()=>readCustomSets(JSON.stringify(a)));
  }
  assert.equal(readCustomSets(null).sets[0].steps.length,0);
});
function setup(){
  const log=[],tasks=new Set();
  let time=0,loop=false,bpm=120;
  const timer={setTimeout(f,delay){const x={f,due:time+delay};tasks.add(x);return x;},clearTimeout(x){tasks.delete(x);}};
  const t=customTransport({timer,now:()=>time,bpm:()=>bpm,loop:()=>loop,
    position:()=>{},onPlay:step=>log.push([step.label,time]),onRelease:more=>log.push(more?'change':'off'),finish:()=>{}});
  const advance=(late=0)=>{assert.equal(tasks.size,1);const [x]=tasks;tasks.delete(x);time=x.due+late;x.f();};
  const sets=[{steps:[{label:'F',beats:2},{label:'Am/E',beats:.5}]},{steps:[]},{steps:[{label:'Dm',beats:4}]}];
  return {log,t,sets,tasks,advance,loop:v=>{loop=v;},tempo:v=>{bpm=v;}};
}
test('custom transport keeps fractional deadlines, skips empty sets, loops and never retriggers after stop',()=>{
  const {log,t,sets,tasks,advance,loop}=setup();
  t.play(sets,[1]);assert.equal(t.playing,false);
  t.play(sets,[0,1,2]);t.play(sets,[0]);advance(17);advance();
  assert.deepEqual(log,[['F',0],'change',['Am/E',1017],'change',['Dm',1250]]);
  loop(true);advance();assert.deepEqual(log.at(-1),['F',3250]);
  const late=[...tasks][0];t.stop();late.f();
  assert.equal(log.at(-1),'off');assert.equal(tasks.size,0);assert.equal(t.playing,false);
});
test('one-shot chord audition ignores Loop and a new tempo applies at the next step',()=>{
  const {log,t,sets,tasks,advance,loop,tempo}=setup();
  loop(true);t.play(sets,[0],1);advance();
  assert.deepEqual(log,[['Am/E',0],'off']);assert.equal(tasks.size,0);
  loop(false);t.play(sets,[0,2]);tempo(60);advance();advance();advance();
  assert.deepEqual(log.slice(2),[['F',250],'change',['Am/E',1250],'change',['Dm',1750],'off']);
});
test('a stopped asynchronous start cannot silence the next performance',async()=>{
  const a=Promise.withResolvers();let count=0;
  const t=customTransport({bpm:()=>100,loop:()=>false,position(){},onPlay(){if(!count++)return a.promise;},onRelease(){},finish(){}});
  const sets=[{steps:[{beats:2}]}];
  t.play(sets,[0]);t.stop();t.play(sets,[0]);a.reject(Error());await Promise.resolve();
  assert.ok(t.playing);t.stop();
});
