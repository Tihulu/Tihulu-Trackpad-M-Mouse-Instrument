// SPDX-License-Identifier: AGPL-3.0-or-later
import test from 'node:test';
import assert from 'node:assert/strict';
import {MusicEngine} from '../../docs/mobile-studio/music.js';
import {songBank,SONG_REPERTOIRE} from '../../docs/mobile-studio/pad-library.js';
import {customTransport} from '../../docs/camera/custom-sets.mjs';

async function setup(t) {
  let now=0, serial=0;
  const timers=new Map(), wire=[];
  const engine=new MusicEngine({audio:{start:async()=>true,noteOff(){},setControl(){},stopPlayer(){},panic(){}},clock:{
    clock:()=>now,
    setTimer(fn,ms){timers.set(++serial,{at:now+ms,fn});return serial;},
    clearTimer(id){timers.delete(id);}
  }});
  t.after(()=>engine.panic());
  engine.setPeerOutput(([status,note,velocity],time)=>wire.push({status,note,velocity,time,at:now}));
  await engine.start();
  for(const part of ['chords','arp','bass','drums'])engine.setRoute(part,{mode:'midi',output:'peer-midi'});
  function run(end,stall=false) {
    if(stall)now=end;
    while(timers.size) {
      const [id,task]=[...timers].sort((a,b)=>a[1].at-b[1].at)[0];
      if(task.at>end)break;
      timers.delete(id);now=Math.max(task.at,now);task.fn();
      assert.ok(serial<10000,'runaway transport');
    }
    now=end;
  }
  function score(notes,beats,{seat=0,prepare=()=>true,loop=false}={}) {
    const owner='order:'+seat;
    const control=customTransport({
      scoreClock:engine.seq.scoreClock(prepare),loop:()=>loop,
      position(){},finish(){},
      onPlay:step=>engine.chordOn(owner,step.notes,100,seat),
      onRelease:continuing=>engine.chordOff(owner,continuing,true),
    });
    control.play([{steps:notes.map((notes,i)=>({notes,beats:beats[i]}))}],[0]);
    return control;
  }
  engine.setTempo(120);
  return {run,score,engine,wire,timers};
}
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,a+' should equal '+b);

test('Veridis Quo at 107 BPM uses one timestamp for the new chord, first arp/bass and drum, even after late wakes',async t=>{
  const {run,score,engine,wire}=await setup(t);
  const song=SONG_REPERTOIRE.find(s=>s.id==='daft-punk-veridis-quo');
  const {pads}=songBank(song);
  engine.setTempo(song.bpm);
  engine.setTransition({smooth:true,toleranceMs:120});
  engine.setSequence('arp',{enabled:true,pattern:'up',rate:'1/8'});
  engine.setSequence('bass',{enabled:true,pattern:'root',rate:'1/8'});
  engine.setDrumPattern(0,{enabled:true,trigger:'notes',style:'house'});
  const chords=Array.from({length:5},(_,i)=>pads[i].notes);
  const beat=60000/107;
  const control=score(chords,[4,4,4,2,2],{loop:true});
  for(const [i,b] of [0,4,8,12,14,16].entries()){
    const target=b*beat;
    if(b){run(target-40);run(target+28,true);}
    const events=wire.filter(event=>event.at===(b?target+28:0));
    const notes=status=>events.filter(e=>e.status===status).map(e=>e.note);
    assert.deepEqual(notes(0x90),chords[i%5]);
    assert.deepEqual(notes(0x91),[chords[i%5][0]]);
    assert.deepEqual(notes(0x92),[[38,43,45,41,40][i%5]]);
    assert.ok(notes(0x99).includes(36));
    assert.equal(new Set(events.map(e=>e.time)).size,1);
    close(events[0].time,target);
    run(target+100);
    assert.ok(wire.some(e=>e.status===0x89 && Math.abs(e.time-target-85)<1e-6));
  }
  for(const status of [0x91,0x92]){
    const attacks=wire.filter(e=>e.status===status);
    assert.equal(attacks.length,33);
    attacks.forEach((e,i)=>close(e.time,i*beat/2));
    wire.filter(e=>e.status===status-16).forEach((e,i)=>close(e.time,(i+.72)*beat/2));
  }
  control.stop();
  assert.equal(engine.seq.origin,null);
  assert.equal(engine.voices.size,0);
});

test('the score starts after unlock and follows fractional tempo changes on both independent pad sets',async t=>{
  const {run,score,engine,wire,timers}=await setup(t);
  let unlock;
  const gate=new Promise(done=>{unlock=done;});
  const left=score([[60],[62]],[2,2],{prepare:()=>gate});
  run(350);
  assert.deepEqual(wire,[]);
  unlock(true);await gate;
  const right=score([[72],[74]],[2,2],{seat:1});
  assert.equal(timers.size,1);
  run(725);
  engine.setTempo(60);
  run(1974);
  assert.deepEqual(wire.map(e=>e.note),[60,72]);
  run(1994,true);
  assert.deepEqual(wire.filter(e=>e.status===0x90).map(e=>[e.note,e.time]),[[60,350],[72,350],[62,1975],[74,1975]]);
  left.stop();assert.equal(wire.at(-1).note,62);
  assert.equal(right.playing,true);
  run(3975);
  assert.equal(wire.at(-1).note,74);
  assert.equal(right.playing,false);assert.equal(timers.size,0);
});

test('a stalled tab skips expired steps, retains phase and never queues an attack at the end',async t=>{
  const {run,score,engine,wire,timers}=await setup(t);
  engine.setSequence('bass',{enabled:true,pattern:'root',rate:'1/8'});
  score([[60],[61],[62],[63],[64]],[1,1,1,1,1]);
  run(1526,true);
  assert.deepEqual(wire.filter(e=>e.status===0x90).map(e=>e.note),[60,63]);
  assert.deepEqual(wire.filter(e=>e.status===0x92).map(e=>e.note),[36,39]);
  assert.equal(wire.at(-1).time,1500);
  run(2500);
  assert.equal(wire.filter(e=>e.status===0x92).at(-1).time,2250);
  assert.equal(engine.seq.origin,null);assert.equal(timers.size,0);
});

test('stop and panic cancel a pending unlock and manual playing never inherits a scheduled time',async t=>{
  const {run,score,engine,wire,timers}=await setup(t);
  let unlock;
  const gate=new Promise(done=>{unlock=done;});
  const a=score([[60]],[1],{prepare:()=>gate});
  a.stop();
  const b=score([[72]],[1],{prepare:()=>gate,seat:1});
  engine.panic();
  unlock(true);await gate;run(500);
  assert.equal(b.playing,false);assert.equal(wire.some(e=>e.status===0x90),false);
  assert.equal(timers.size,0);
  score([[62]],[1]);
  assert.equal(wire.at(-1).time,500);
  engine.chordOn('finger',[70]);
  assert.equal(wire.at(-1).note,70);assert.equal(wire.at(-1).time,undefined);
});
