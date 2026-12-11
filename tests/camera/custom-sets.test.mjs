// SPDX-License-Identifier: AGPL-3.0-or-later
import assert from 'node:assert/strict';
import test from 'node:test';
import {setPlayback} from '../../docs/camera/camera-presets.mjs';
import {createGestureOutput} from '../../docs/camera/output.mjs';

test('the hand and a free set share notes without interrupting the backing clock',async()=>{
  const messages=[],harmony=[];
  const port={state:'connected',id:'test',send:([status,pitch])=>{
    if(status===128 || status===144) messages.push([status,pitch]);
  }};
  const output=await createGestureOutput({mode:'midi',port});
  const problems=[];
  let strike=false;
  const {onPlay,onRelease}=setPlayback({
    source:'custom:sets',pitches:step=>step.notes,rearticulate:()=>strike,
    acquireOutput:async()=>output,stopAll:problem=>problems.push(problem),
    onAuditionNotes:(source,notes)=>{harmony.push(notes);return notes;}
  });
  try {
    output.update([64]);
    const c={notes:[60,64,67]},em={notes:[64,67,71]};
    await onPlay(c);
    messages.length=0;
    onRelease(true);await onPlay(em);
    assert.deepEqual(messages,[[128,60],[144,71]]);
    strike=true;messages.length=0;
    onRelease(true);await onPlay(c);
    assert.deepEqual(messages.filter(([,n])=>n===67),[[128,67],[144,67]]);
    onRelease(false);
    assert.ok(!messages.some(([,n])=>n===64),'the hand still owns E');
    assert.deepEqual(harmony,[c.notes,em.notes,c.notes,[]]);
    output.update([]);
    assert.deepEqual(messages.at(-1),[128,64]);
    assert.deepEqual(problems,[]);
  }finally {await output.close();}
});

test('a cancelled output acquisition or audio resume cannot start a stale set',async()=>{
  for (const pending of ['acquire','resume']) {
    const gate=Promise.withResolvers();
    let played=0,closed=0;
    const output={
      audioState:'suspended',resumeAudio:()=>pending==='resume'?gate.promise:true,
      updateSource:()=>played++
    };
    const voice=setPlayback({
      source:'custom:sets',pitches:step=>step.notes,stopAll:assert.fail,
      acquireOutput:()=>pending==='acquire'?gate.promise:output,
      onAuditionNotes:(source,notes)=>notes,releaseSetOutput:()=>closed++
    });
    const sounding=voice.onPlay({notes:[60,63.875,67]});
    await Promise.resolve();
    voice.onRelease(false);
    gate.resolve(pending==='acquire'?output:true);
    await sounding;
    assert.equal(played,0);
    assert.equal(closed,1);
  }
});

import {Sequencer} from '../../docs/camera/accompaniment-clock.mjs';
import {createSongTransport} from '../../docs/camera/song-player.mjs';
import {customTransport} from '../../docs/camera/custom-sets.mjs';

function timing() {
  let time=0,task=null;
  const clock=new Sequencer({clock:()=>time,
    setTimer(run,ms){return task={run,due:time+ms};},
    clearTimer(id){if(task===id)task=null;}});
  const scoreClock=prepare=>{
    const timer=clock.scoreClock(prepare);
    return {...timer,get positionTicks(){return clock.inputTick??clock.positionTicks;}};
  };
  clock.setBpm(120);clock.start();
  function run(end){
    while(task && task.due<=end){
      const current=task;task=null;
      assert.ok(current.due>time);
      time=current.due;current.run();
    }
    time=end;
  }
  return {clock,scoreClock,run,now:()=>time};
}

test('a scheduled custom set acquires one output before the first attack and can be stopped during unlock',async()=>{
  for(const cancelled of [true,false]){
    const {clock,run,scoreClock,now}=timing();
    const gate=Promise.withResolvers();
    let acquisitions=0;
    const notes=[];
    const output={updateSource(source,values){notes.push([now(),...values]);},releaseSource(){notes.push([now()]);}};
    const control=customTransport({
      ...setPlayback({source:'hand',pitches:step=>step.notes,scoreClock,
        acquireOutput(){acquisitions++;return gate.promise;},
        onAuditionNotes:(_,pitches)=>pitches,stopAll:assert.fail}),
      position(){},finish(){},loop:()=>false,
    });
    control.play([{steps:[{notes:[60.1],beats:1},{notes:[64],beats:2}]}],[0]);
    run(900);
    if(cancelled)control.stop();
    gate.resolve(output);
    await new Promise(resolve=>setImmediate(resolve));
    run(2600);
    assert.deepEqual(notes,cancelled?[]:[[900,60.1],[1400,64],[2400]]);
    assert.equal(acquisitions,1);
    assert.equal(control.playing,false);
    clock.stop();
  }
});

test('Hand practice transport retains off-grid notes, quarter BPM, loops and release on the accompaniment clock',()=>{
  const {clock,run,scoreClock,now}=timing();
  const attacks=[],harmony=[];
  const score=createSongTransport({
    song:{id:'test',ticksPerQuarter:96,lengthTicks:192,tempo:120,
      meter:{numerator:4,denominator:4,pattern:[{tick:0,tone:'dum'}]},
      melody:[{tick:12,duration:6,pitch:61.25},{tick:96,duration:96,pitch:64}],
      accompaniment:[{tick:0,duration:96,pitches:[60,67]},{tick:96,duration:96,pitches:[62,69]}]},
    output:{updateSources(parts){
      const notes=Object.values(parts).flatMap(lane=>lane?.pitches.map(note=>note.pitch)??[]);
      attacks.push([now(),...notes]);
    }},
    scoreClock,onHarmony(notes){harmony.push(notes);return notes;},
    scheduler:{setInterval(){assert.fail('A second timer was started');}},
    onError:assert.fail,
  });
  score.configure({loop:{startTick:0,endTick:192}});
  score.start();run(250);
  assert.deepEqual(attacks,[[0,60,67],[63,61.25,60,67],[94,60,67]]);
  clock.setBpm(60);score.configure({tempo:60});run(751);
  assert.deepEqual(attacks.at(-1),[750,64,62,69]);
  run(1751);
  assert.deepEqual(attacks.at(-1),[1750,60,67]);
  score.pause();
  assert.deepEqual(harmony.at(-1),[]);
  assert.deepEqual(attacks.at(-1),[1751]);
  const parked=attacks.length;
  run(2300);assert.equal(attacks.length,parked);
  score.seek(96);score.start();
  assert.deepEqual(attacks.at(-1),[2300,64,62,69]);
  score.stop();clock.stop();
  assert.equal(score.snapshot.playing,false);
  assert.deepEqual(attacks.at(-1),[2300]);
});
