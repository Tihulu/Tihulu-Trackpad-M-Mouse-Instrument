// SPDX-License-Identifier: AGPL-3.0-or-later
import test from 'node:test';
import assert from 'node:assert/strict';
import {WORLD_SCALES,getScale,degreePitch} from '../../docs/shared/world-scales.js';
import {keyboardMap,resolveKey,editKey,cleanEdits,familyOf} from '../../docs/scale-piano/tuning.js';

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
