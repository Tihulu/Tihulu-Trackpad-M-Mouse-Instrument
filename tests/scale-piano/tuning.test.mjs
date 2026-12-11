// SPDX-License-Identifier: AGPL-3.0-or-later
import test from 'node:test';
import assert from 'node:assert/strict';
import {WORLD_SCALES,getScale,degreePitch} from '../../docs/shared/world-scales.js';
import {keyboardMap,resolveKey,editKey,cleanEdits,familyOf,physicalKeyRange,scaleTriads} from '../../docs/scale-piano/tuning.js';

test('each catalogue degree has its exact playable key, including 53-EDO and finite measured tunings',()=>{
  for (const scale of WORLD_SCALES) {
    const map = keyboardMap(scale,48);
    for(let i=0;i<scale.steps.length;i++) {
      const key=48+(map.chromatic?map.slots[i]:i);
      if(key>127) continue;
      assert.equal(resolveKey(map,key,true).pitch,degreePitch(scale,i,48),scale.id+' '+key);
    }
    if(!scale.octavePeriodic) {
      assert.equal(resolveKey(map,47,true).pitch,null);
      assert.equal(resolveKey(map,48+scale.steps.length,true).pitch,null);
      assert.throws(()=>editKey(map,48,{},'repeat',{cents:4}));
    }
  }
  assert.deepEqual(new Set(WORLD_SCALES.map(familyOf)),new Set(['world','jazz','classical']));
});
test('per-note and repeated tuning preserve unrounded makam degrees and explicit key exceptions',()=>{
  const map=keyboardMap(getScale('tr.rast'),55), edits={};
  const natural=resolveKey(map,59,true);assert.ok(natural.originalCents < -14);
  editKey(map,59,edits,'one',{enabled:true});assert.equal(resolveKey(map,59,true,edits).pitch,natural.pitch);
  assert.equal(resolveKey(map,56,true,edits).pitch,null);assert.equal(resolveKey(map,56,false,edits).pitch,56);
  editKey(map,56,edits,'repeat',{enabled:true,cents:-17.25});
  editKey(map,68,edits,'one',{cents:33.5});
  assert.equal(resolveKey(map,56,true,edits).pitch,55.8275);assert.equal(resolveKey(map,68,true,edits).pitch,68.335);
  editKey(map,56,edits,'repeat',{cents:0});assert.equal(resolveKey(map,68,true,edits).pitch,68);
  const edo=keyboardMap(getScale('edo.53'),48), dense={};
  editKey(edo,51,dense,'repeat',{cents:6.125});
  assert.equal(resolveKey(edo,104,true,dense).cents,6.125);assert.notEqual(resolveKey(edo,63,true,dense).cents,6.125);
  assert.deepEqual(cleanEdits(JSON.parse(JSON.stringify(edits))),edits);
});

test('53-EDO bounds select physical keys and triads by sounding pitch on either side of the tonic',()=>{
  const map=keyboardMap(getScale('edo.53'),48);
  assert.equal(physicalKeyRange(map,true,{},null),null);
  for(const [range,low,high] of [[{low:44,high:46},31,39],[{low:60,high:66},101,127]]){
    assert.deepEqual(physicalKeyRange(map,true,{},range),{low,high});
    const expected=Array.from({length:high-low-3},(_,i)=>
      [0,2,4].map(n=>degreePitch(map.scale,low-48+i+n,48)));
    assert.deepEqual(scaleTriads(map,{},48,range),expected);
  }
  const edits={},range={low:44,high:46};
  editKey(map,35,edits,'one',{enabled:false});
  const chords=scaleTriads(map,edits,48,range);
  assert.deepEqual(chords.map(c=>c[0]),[32,34].map(k=>resolveKey(map,k,true).pitch));
});

test('physical bounds follow finite scales, lock changes, isolated retunings and empty ranges',()=>{
  const map=keyboardMap({steps:[0,1.5,3.5,6.5,7,10.5,12],octavePeriodic:false},48);
  const range={low:50,high:60},edits={};
  assert.deepEqual(physicalKeyRange(map,true,edits,range),{low:50,high:54});
  assert.deepEqual(scaleTriads(map,edits,60,range),[[51.5,55,60]]);
  assert.deepEqual(physicalKeyRange(map,false,edits,range),{low:50,high:60});
  editKey(map,45,edits,'one',{enabled:true,cents:525});
  assert.deepEqual(physicalKeyRange(map,true,edits,range),{low:45,high:54});
  editKey(map,45,edits,'one',{cents:499.99});
  assert.deepEqual(physicalKeyRange(map,true,edits,range),{low:50,high:54});
  assert.deepEqual(physicalKeyRange(map,true,edits,{low:55,high:55}),{low:52,high:52});
  assert.deepEqual(physicalKeyRange(map,true,edits,{low:58,high:59}),{low:53,high:53});
  assert.deepEqual(physicalKeyRange(map,true,edits,{low:72,high:74}),{low:72,high:74});
  assert.deepEqual(scaleTriads(map,edits,48,{low:72,high:74}),[]);

  const major=keyboardMap(getScale('classical.Major'),60),shifted={};
  editKey(major,48,shifted,'one',{cents:1200});
  assert.deepEqual(scaleTriads(major,shifted,48,{low:60,high:67}),[[60,64,67]]);
  assert.equal(scaleTriads(major,shifted,48,{low:60,high:96}).length,7);
});

test('free piano sets stack tuned scale thirds, honoring muted keys, edited cents and finite ranges',()=>{
  const major=keyboardMap(getScale('classical.Major'),48);
  assert.deepEqual(scaleTriads(major,{},48).slice(0,2),[[48,52,55],[50,53,57]]);
  assert.deepEqual(scaleTriads(major,{},60,{low:60,high:67}),[[60,64,67]]);
  const edits={};
  editKey(major,52,edits,'one',{cents:-13.125});
  assert.deepEqual(scaleTriads(major,edits,48)[0],[48,51.86875,55]);
  editKey(major,52,edits,'one',{enabled:false});
  assert.deepEqual(scaleTriads(major,edits,48)[0],[50,53,57]);
  const rast=keyboardMap(getScale('tr.rast'),55);
  assert.deepEqual(scaleTriads(rast,{},48)[0],[0,2,4].map(i=>degreePitch(rast.scale,i,55)));
  const finite=keyboardMap({steps:[0,2,3,5,6.8,10],octavePeriodic:false},50);
  assert.deepEqual(scaleTriads(finite,{},48),[[50,53,56.8],[52,55,60]]);
  const dense=keyboardMap(getScale('edo.53'),48);
  assert.deepEqual(scaleTriads(dense,{},48)[0],[0,2,4].map(i=>degreePitch(dense.scale,i,48)));
  assert.deepEqual(scaleTriads(major,{},120),[[120,124,127]]);
});
