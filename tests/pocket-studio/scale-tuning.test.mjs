// SPDX-License-Identifier: AGPL-3.0-or-later
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {trackpadLayout,cleanExtraCents} from '../../docs/mobile-studio/trackpad.js';
import {defaultPad} from '../../docs/mobile-studio/pad-bank.js';
import {chordBank} from '../../docs/mobile-studio/pad-library.js';
import {WORLD_SCALES, degreePitch, getScale} from '../../docs/shared/world-scales.js';
import {
  COMMA_CENTS, degreeCents, cleanTuning, restoreTunings, tunedScale, tuningError,
} from '../../docs/mobile-studio/scale-tuning.js';

test('two-decimal editor values preserve every unedited catalog pitch exactly', () => {
  for (const scale of WORLD_SCALES) {
    const fields = Object.fromEntries(scale.steps.map((step, index) => {
      const cents = degreeCents(scale, index);
      assert.equal(cents, (step - Math.round(step)) * 100);
      return [index, Number(cents.toFixed(2))];
    }));
    assert.equal(tuningError(scale, fields), '', scale.id);
    assert.deepEqual(cleanTuning(scale, fields), {}, scale.id);
    assert.equal(tunedScale(scale, fields), scale, scale.id);
  }
});

test('absolute offsets use the original semitone, retaining untouched Rast degrees', () => {
  const rast = getScale('tr.rast'), before = [...rast.steps];
  const changed = degreeCents(rast, 2) - COMMA_CENTS;
  const edits = Object.freeze({1:3.77, 2:changed, 4:1.89, 5:65.25});
  assert.equal(COMMA_CENTS, 1200/53);
  assert.deepEqual(cleanTuning(rast, edits), {2:changed, 5:65.25});
  const copy = tunedScale(rast, edits);
  assert.equal(copy.id, rast.id);
  assert.equal(copy.steps[2], 4 + changed/100);
  assert.equal(copy.steps[5], 9.6525);
  for (const index of [0,1,3,4,6]) assert.equal(copy.steps[index], before[index]);
  assert.deepEqual(rast.steps, before);
  assert.deepEqual(tunedScale(rast, cleanTuning(rast, edits)), copy);
});

test('edited tonics transpose across octaves and may not collide with adjacent periods', () => {
  const major = getScale('major');
  const lower = tunedScale(major, {0:-25});
  assert.equal(degreePitch(lower, 0, 67), 66.75);
  assert.equal(degreePitch(lower, 7, 67), 78.75);
  assert.equal(degreePitch(lower, -7, 67), 54.75);
  assert.equal(tuningError(major, {0:100,6:100}), '');
  assert.equal(tuningError(major, {0:-100,6:-100}), '');
  for (const edits of [{0:-100}, {6:100}, {0:-50,6:50}, {1:100,2:-100}, {2:75,3:-30}]) {
    assert.equal(tuningError(major, edits), 'order');
    assert.deepEqual(cleanTuning(major, edits), {});
    assert.equal(tunedScale(major, edits), major);
  }
});

test('finite models keep their own extent and quarter-tone reference', () => {
  const sikah = getScale('ar.jins-sikah');
  assert.equal(degreeCents(sikah, 1), -50);
  const fragment = tunedScale(sikah, {0:-20,1:-30});
  assert.deepEqual(fragment.steps, [-.2,1.7,3.5]);
  assert.equal(degreePitch(fragment, 3, 60), null);
  const koto = getScale('asia.koto-m0420');
  assert.equal(tuningError(koto, {0:-10}), '');
  assert.equal(tunedScale(koto, {0:-10}).steps.at(-1), 18.83);
});

test('malformed degree indices and nonnumeric or out-of-range cents invalidate a draft', () => {
  const major = getScale('major');
  for (const edits of [null, [], 'bad', {'01':5}, {'-1':4}, {7:0}, {'1.5':2},
    {1:NaN}, {1:Infinity}, {1:null}, {1:false}, {1:'10'}, {1:-100.01}, {1:100.01}]) {
    assert.equal(tuningError(major, edits), 'range');
    assert.deepEqual(cleanTuning(major, edits), {});
    assert.equal(tunedScale(major, edits), major);
  }
  assert.equal(tunedScale(major), major);
});

test('restoring tunings isolates each scale and tonic, discarding only invalid banks', () => {
  const raw = JSON.parse(JSON.stringify({
    'major@0':{1:20}, 'tr.rast@7':{1:3.77,2:-12}, 'tr.rast@11':{2:-13},
    'tr.rast@4':{1:-20,2:102}, 'tr.rast@7@0':{2:0}, 'tr.rast@-1':{2:0},
    'tr.rast@12':{2:0}, 'tr.rast@02':{2:0}, 'none@0':{0:20}, 'major@3':{0:0},
    'classical.Major@1':{0:-100}, 'tr.rast@3':[], 'tr.rast@1':null,
  }));
  const saved = restoreTunings(raw);
  assert.deepEqual(saved, {
    'classical.Major@0':{1:20}, 'tr.rast@7':{2:-12}, 'tr.rast@11':{2:-13},
  });
  saved['tr.rast@7'][2] = 0;
  assert.equal(raw['tr.rast@7'][2], -12);
  assert.deepEqual(restoreTunings(undefined), {});
});

test('trackpad follows edited roots, with exact boundaries and no double notes',()=>{
  const scale=tunedScale(getScale('major'),{0:-20,1:-50});
  assert.deepEqual(trackpadLayout({scale}).pitches,[59.8,61.5,64,65,67,69,71,71.8]);
  const layout=trackpadLayout({scale,noteRange:{low:60,high:84},extraNotes:[2,3],extraCents:{2:-50,3:15}});
  assert.deepEqual([...layout.extraPitches],[63.15,75.15]);
  assert.equal(layout.pitches.filter(n=>n===61.5).length,1);
  assert.equal(layout.pitches.at(-1),83.8);
  assert.deepEqual(cleanExtraCents([1,3,4],{1:51,2:14,3:0,4:-5}),{4:-5});
  assert.deepEqual(defaultPad(scale,60,0,'drone'),[59.8]);
  assert.deepEqual(defaultPad(scale,60,1,'drone'),[61.5,59.8]);
});

test('saved pad banks keep a tuning snapshot, explicit pad notes and songs stay independent',()=>{
  const snapshot={scale:'tr.ussak',tonic:67,pads:{0:{name:'Custom',notes:[37.4,53]}},tuning:{1:-29.5}};
  const bank=chordBank(snapshot);
  snapshot.tuning[1]=4;
  assert.deepEqual(chordBank(bank).tuning,{1:-29.5});
  assert.deepEqual(bank.pads,snapshot.pads);
  assert.equal(chordBank({...bank,songId:'song'}).tuning,undefined);
  assert.equal(chordBank({...bank,tuning:{1:100}}).tuning,undefined);
});
