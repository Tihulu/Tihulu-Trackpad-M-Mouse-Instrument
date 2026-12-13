// SPDX-License-Identifier: AGPL-3.0-or-later
import test from 'node:test';
import assert from 'node:assert/strict';
import {WORLD_SCALES, degreePitch, getScale, groupLabel, scaleLabel} from '../../docs/shared/world-scales.js';
import {studioScales} from '../../docs/camera/scale-catalog.mjs';
import {scales as handScales} from '../../docs/camera/music.mjs';
import {repertoireForScale} from '../../docs/camera/song-repertoire.mjs';
import {tonesForDegree} from '../../docs/gamepad-studio/world-bank.js';
import {defaultPad} from '../../docs/mobile-studio/pad-bank.js';
import {keyboardMap, resolveKey} from '../../docs/scale-piano/tuning.js';

const id='tr.furkans-ney', scale=getScale(id), tonic=69;
const steps=[0,9,13,17,22,26,31,44];
const keys=[69,71,72,73,74,75,76,79];
const near=(a,b)=>assert.ok(Number.isFinite(a) && Math.abs(a-b)<1e-9, a+' vs '+b);

test("Furkan's Ney shares one name, tradition and tuning with the versioned Hand Studio catalog",()=>{
  assert.equal(WORLD_SCALES.filter(s=>s.id===id).length,1);
  for(const lang of ['en','tr']) assert.equal(scaleLabel(scale,lang),"Furkan's Ney");
  assert.equal(scale.group,'Turkish / Anatolian');
  assert.equal(groupLabel(scale.group,'tr'),'Türk / Anadolu makamları');
  assert.equal(scale.equalDivisions,53);
  assert.equal(scale.octavePeriodic,true);
  assert.equal(scale.steps.length,steps.length);
  assert.deepEqual(handScales[id],studioScales[id]);
  const [study]=repertoireForScale(id);
  assert.equal(study.kind,'study');
  assert.equal(study.tonicMidi,tonic);
  const pitches=study.chords.flatMap(c=>c.notes.map(n=>n.midi+n.cents/100));
  for(const step of steps) assert.ok(pitches.some(p=>Math.abs(p-tonic-step*12/53)<1e-9));
});

test("Furkan's Ney keeps every fractional pitch across Pocket, Gamepad and locked piano keys",()=>{
  const map=keyboardMap(scale,tonic);
  assert.equal(map.chromatic,true);
  const bank={scale:id,tonic,voicing:'note'};
  for(const [i,step] of [...steps,53].entries()){
    const pitch=tonic+step*12/53, key=keys[i]??81;
    near(degreePitch(scale,i,tonic),pitch);
    near(degreePitch(scale,i-8,tonic),pitch-12);
    near(tonesForDegree(bank,i)[0],pitch);
    near(defaultPad(scale,tonic,i,'single')[0],pitch);
    const note=resolveKey(map,key,true);
    assert.ok(note.enabled && note.member);
    near(note.pitch,pitch);
    near(note.cents,(pitch-key)*100);
  }
  for(const key of [70,77,78,80]) assert.equal(resolveKey(map,key,true).enabled,false);
});
