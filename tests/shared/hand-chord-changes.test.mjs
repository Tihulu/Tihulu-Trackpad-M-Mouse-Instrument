// SPDX-License-Identifier: AGPL-3.0-or-later
import test from 'node:test';
import assert from 'node:assert/strict';
import {createGestureMapper} from '../../docs/camera/music.mjs';
import {createGestureOutput} from '../../docs/camera/output.mjs';

function hand({fold=false,pinch=false,shift=0}={}) {
  const pts=Array.from({length:21},()=>({x:.5,y:.5,z:0}));
  pts[0].y=.7;
  for (const i of [5,9,13,17]) {
    const x=.5+(i-11)*.01;
    for (let j=0;j<4;j++)pts[i+j]={x,y:.5-.06*j,z:0};
    if (fold && i===17)pts[i+3].y=.5;
  }
  pts[4]=pinch?{...pts[8]}:{x:.36,y:.5,z:0};
  for (const p of pts)p.y+=shift;
  return {landmarks:[pts]};
}

test('finger chords under latched sustain re-strike only unshared camera voices on MIDI',async()=>{
  const mapper=createGestureMapper({layout:'fingerChords',fingerDebounceMS:40,fingerStableFrames:1,
    chordSlots:['1/3','2/3','3/3','3/3','1/3']});
  const log=[],pedal=[];
  const port={state:'connected',id:'monitor',send:([status,pitch,value])=>{
    if (status===128 || status===144) log.push([status,pitch]);
    if (status===176 && pitch===64) pedal.push(value);
  }};
  const output=await createGestureOutput({mode:'midi',controllers:['sustain'],port});
  const play=(timestamp,fold)=>{
    const frame=mapper.update(hand({fold}),{timestamp});
    output.updateControls(frame.pitches.map(n=>n.pitch),{sustain:1},{rearticulatePitches:frame.rearticulatePitches});
    return frame;
  };
  try {
    play(0,false);play(50,false);
    assert.deepEqual(log,[[144,60],[144,64],[144,67]]);
    output.updateSource('other',[64]);
    log.length=0;
    mapper.setLegato(false);
    play(100,false);play(150,true);
    assert.deepEqual(log,[]);
    assert.deepEqual(play(200,true).rearticulatePitches,[64,67]);
    assert.deepEqual(log,[[128,60],[128,67],[144,67],[144,71]]);
    log.length=0;
    play(250,true);
    assert.deepEqual(log,[]);
    mapper.setLegato(true);
    play(300,false);play(350,false);
    assert.deepEqual(log,[[128,71],[144,60]]);
    assert.deepEqual(pedal,[127]);
  } finally {await output.close();}
  assert.deepEqual(pedal,[127,0]);
});

test('held pinch crossing a chord lane re-strikes once, preserving the gap filter',()=>{
  const mapper=createGestureMapper({layout:'chord',noteGapMS:150});
  const held=hand({pinch:true}), next=hand({pinch:true,shift:.2});
  mapper.update(hand(),{timestamp:0});
  mapper.update(held,{timestamp:40});
  assert.equal(mapper.update(next,{timestamp:80}).rearticulatePitches,undefined);
  mapper.setLegato(false);
  assert.equal(mapper.update(next,{timestamp:120}).rearticulatePitches,undefined);
  assert.deepEqual(mapper.update(held,{timestamp:160}).rearticulatePitches,[65,69]);
  assert.equal(mapper.update({landmarks:[]},{timestamp:200}).rearticulatePitches,undefined);
  assert.equal(mapper.update(held,{timestamp:240}).rearticulatePitches,undefined);
});
