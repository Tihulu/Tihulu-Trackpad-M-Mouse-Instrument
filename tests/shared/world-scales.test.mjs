import test from 'node:test';
import assert from 'node:assert/strict';
import {WORLD_SCALES, getScale, degreePitch, groupLabel, scaleLabel} from '../../docs/shared/world-scales.js';
import {studioScales} from '../../docs/camera/scale-catalog.mjs';

test('the two pad studios share every camera preset, pitch and finite span', () => {
  assert.deepEqual(WORLD_SCALES.map(p=>p.id),Object.keys(studioScales));
  for (const p of WORLD_SCALES) {
    assert.equal(p.steps,studioScales[p.id].steps);
    for (const [i,step] of p.steps.entries()) assert.equal(degreePitch(p,i,48),48+step);
    assert.equal(degreePitch(p,p.steps.length,48),p.octavePeriodic?60:null);
    assert.ok(groupLabel(p.group,'tr') && scaleLabel(p,'tr'));
  }
});
test('relative degrees, cents, high notes, finite scales and legacy session IDs', () => {
  assert.equal(getScale('major').id,'classical.Major');
  assert.equal(getScale('minor').id,'classical.Natural Minor');
  assert.equal(getScale('toString'),null);
  assert.equal(degreePitch(getScale('major'),-1,60),59);
  assert.equal(degreePitch(getScale('major'),1,126),null);
  assert.equal(degreePitch(getScale('tr.saba'),-1,60),null);
  const rast=getScale('tr.rast');
  const chord=[0,2,4].map(i=>degreePitch(rast,i,55));
  assert.equal(chord[0],55);
  assert.notEqual(chord[1]%1,0);
  assert.notEqual(chord[1]%1,chord[2]%1);
});
