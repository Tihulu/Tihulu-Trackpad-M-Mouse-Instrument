// SPDX-License-Identifier: AGPL-3.0-or-later
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createGestureMapper, getGestureLegend, laneChordOctaves, normalizeLaneAssignments
} from '../../docs/camera/music.mjs';

const one = {notes:[{midi:36,cents:25}]};
const many = {name:'Open fifth',notes:[{midi:49,cents:-12.5},{midi:56}]};

// Keep the palm centre exactly on the requested camera lane while pinching.
function hand(y,pinched,x=.5) {
  const points=Array.from({length:21},()=>({x,y:y-.02}));
  points[0].y=y+.08;
  points[4].x=pinched ? x : x-.08;
  return points;
}

test('absolute lane numbers survive scrolling, finite tunings and transposition',()=>{
  const laneAssignments={2:one,3:many};
  for (const scale of ['major','tr.furkans-ney','asia.koto-m0420']) {
    for (const firstDegree of [0,1,2]) {
      const options={scale,firstDegree,root:52+firstDegree,chord:'minor',chordOctaveOffset:1};
      const original=getGestureLegend(options);
      const {lanes,fingers}=getGestureLegend({...options,laneAssignments});
      assert.deepEqual(fingers,original.fingers);
      for (const [i,lane] of lanes.entries()) {
        const old=original.lanes[i];
        if (lane.degree===2) {
          assert.deepEqual(lane,{...old,pitch:36.25,pitches:[36.25],label:'C2 +25¢',chordLabel:'C2 +25¢'});
        } else if (lane.degree===3) {
          assert.deepEqual(lane,{...old,pitches:[48.875,56],chordLabel:many.name});
        } else assert.deepEqual(lane,old);
      }
    }
  }
});

test('the live chord hand uses the same notes as the guide, with a separate helper and gap hold',()=>{
  const options={layout:'chordHelper',swap:true,mirror:false,noteGapMS:100,
    firstDegree:2,degreeCount:3,laneAssignments:{3:structuredClone(many)}};
  const lane=getGestureLegend(options).lanes[1];
  const mapper=createGestureMapper(options);
  options.laneAssignments[3].notes[0].midi=80;
  const pose=pinch=>({landmarks:[hand(.4,false,.2),hand(lane.y,pinch,.8)]});
  assert.deepEqual(mapper.update(pose(false),{timestamp:0}).pitches,[]);
  const frame=mapper.update(pose(true),{timestamp:40});
  assert.deepEqual(frame.pitches,lane.pitches.map(pitch=>({slot:1,pitch})));
  assert.equal(frame.hands[1].chordLabel,lane.chordLabel);
  assert.equal(frame.hands[1].degree,1);
  assert.equal(frame.helpers[0].slot,0);
  assert.deepEqual(mapper.update({landmarks:[]},{timestamp:60}).pitches,frame.pitches);
  assert.deepEqual(mapper.expireMissing(140).pitches,[]);
});

test('two melodies keep their own pitches and track IDs when one moves to a fixed lane',()=>{
  const options={layout:'twoNotes',mirror:false,firstDegree:1,degreeCount:5,
    laneAssignments:{2:{name:'Low C',...one},3:many}};
  const {lanes}=getGestureLegend(options);
  const mapper=createGestureMapper(options);
  const pose=(i,pinch)=>({landmarks:[hand(lanes[i].y,pinch,.2),hand(lanes[2].y,pinch,.8)]});
  mapper.update(pose(0,false),{timestamp:0});
  const original=mapper.update(pose(0,true),{timestamp:40});
  const next=mapper.update(pose(1,true),{timestamp:80});
  assert.deepEqual(original.pitches,[{slot:0,pitch:62},{slot:1,pitch:65}]);
  assert.deepEqual(next.pitches,[{slot:0,pitch:36.25},{slot:1,pitch:65}]);
  assert.deepEqual(next.hands.map(h=>h.trackID),original.hands.map(h=>h.trackID));
  assert.deepEqual(next.hands.map(h=>h.pitchLabel),['Low C','F4']);
  assert.deepEqual(mapper.update(pose(1,false),{timestamp:120}).pitches,[]);
});

test('register choices only constrain unassigned lanes',()=>{
  const options={scale:'major',chord:'major',root:107,degreeCount:2,chordOctaveOffset:1,
    laneAssignments:{1:{notes:[{midi:127}]}}};
  const {lanes}=getGestureLegend(options);
  assert.deepEqual(lanes.map(lane=>lane.pitches),[[119,123,126],[127]]);
  assert.ok(laneChordOctaves(options,lanes).some(choice=>choice.offset===1));
  options.laneAssignments[0]=one;
  assert.deepEqual(laneChordOctaves(options,getGestureLegend(options).lanes),[{offset:1,label:'C2 +25¢'}]);
});

test('lane assignments accept only bounded absolute slots and leave ordinary mappings unchanged',()=>{
  assert.deepEqual(getGestureLegend({laneAssignments:{}}),getGestureLegend());
  assert.deepEqual(normalizeLaneAssignments({128:one})[128].notes,one.notes);
  for (const invalid of [null,[],{'-1':one},{'01':one},{129:one},{0:'1/3'},
    {2:{degree:0,intervals:[0,4,7]}},{0:{notes:[{midi:0,cents:-1}]}}]) {
    assert.throws(()=>createGestureMapper({laneAssignments:invalid}),RangeError);
  }
});
