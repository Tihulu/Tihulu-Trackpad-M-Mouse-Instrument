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
