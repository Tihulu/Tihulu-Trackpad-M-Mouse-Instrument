// SPDX-License-Identifier: AGPL-3.0-or-later
import test from 'node:test';
import assert from 'node:assert/strict';
import {SONG_REPERTOIRE} from '../../docs/camera/song-repertoire.mjs';
import {songRhythm} from '../../docs/camera/song-rhythm.mjs';
import {arrangement} from '../../docs/camera/song-order.mjs';
import {barSteps,meterKey,validGroups} from '../../docs/camera/meter.mjs';
import {makeImportedSong} from '../../docs/camera/song-import-core.mjs';
import * as hand from '../../docs/camera/drum-pattern.mjs';
import * as pocket from '../../docs/mobile-studio/drum-pattern.mjs';
import * as gamepad from '../../docs/gamepad-studio/drum-pattern.mjs';

test('preset selections carry quarter-note tempo, signature, accent grouping and a playable groove',()=>{
  for(const [id,bpm,key,style] of [
    ['daft-punk-veridis-quo',107,'4/4:1+1+1+1','house'],
    ['radiohead-creep',92,'4/4:1+1+1+1','rock'],
    ['kavinsky-nightcall',91,'4/4:1+1+1+1','synthwave'],
    ['jazz-blue-bossa',90,'4/4:1+1+1+1','bossa'],
    ['jazz-take-five',90,'5/4:3+2','oddJazz'],
    ['metallica-nothing-else-matters',71,'6/8:3+3','compound'],
    ['ayriliq',132,'3/4:1+1+1','waltz'],
    ['kimseye-etmem-sikayet',102,'10/8:5+2+3','aksak'],
    ['ah-bir-atas-ver',54,'9/4:3+3+3','aksak'],
    ['ah-bir-atas-ver-score-10-4',54,'10/4:3+2+2+3','aksak'],
    ['cayeli-nden-oteye',120,'7/8:3+2+2','aksak'],
    ['mfo-ele-gune-karsi',148,'9/8:2+2+2+3','aksak'],
    ['drama-koprusu',84,'5/8:2+3','aksak'],
    ['samiotissa',90,'7/4:3+2+2','aksak'],
  ]){
    const actual=songRhythm({id});
    assert.deepEqual([actual.bpm,meterKey(actual.meter),actual.style],[bpm,key,style],id);
  }
  for(const [id,n] of [['suzidil',28],['suzinak',24],['kurdilihicazkar',32]]){
    const rhythm=songRhythm({id:'repertoire-tr.'+id});
    assert.equal(barSteps(rhythm.meter),4*n);
    assert.equal(rhythm.style,'aksak');
  }
});

test('all fixed factory charts keep their original length, and their grooves survive a reload in each studio',()=>{
  for(const song of SONG_REPERTOIRE){
    const {bpm,meter,style}=songRhythm(song);
    assert.equal(bpm,song.bpm,song.id);
    if(!meter){
      assert.ok(!song.meter || song.meter==='Changing meter',song.id);
      continue;
    }
    assert.ok(validGroups(meter.groups,meter.numerator),song.id);
    const beats=arrangement(song).steps.reduce((n,[,duration])=>n+duration,0);
    const bars=beats*4/barSteps(meter);
    assert.ok(Math.abs(bars-Math.round(bars))<1e-6,song.id);
    for(const api of [hand,pocket,gamepad]){
      const drums=api.chooseDrumStyle(api.withMeter({enabled:true},meter),style);
      const restored=api.normalizeDrumPattern(JSON.parse(JSON.stringify(drums)));
      assert.equal(restored.style,style,song.id);
      assert.equal(restored.rows.kick.length,barSteps(meter),song.id);
      assert.ok(api.drumsAtStep(restored,0).length,song.id);
      assert.deepEqual(api.drumsAtStep(restored,barSteps(meter)),[]);
    }
  }
});

test('free phrases and changing meters keep the player’s meter, imports honor declared rhythms and additive accents',()=>{
  assert.equal(songRhythm(null),null);
  assert.equal(songRhythm({id:'unlisted',bpm:130}),null);
  assert.equal(songRhythm({id:'alilo-imereti'}).meter,null);
  assert.equal(songRhythm({id:'repertoire-ir.shur'}).meter,null);
  const imported=makeImportedSong({sequence:['G','Am'],meter:'7/8',bpm:127,rhythm:'3 + 2 + 2'});
  const rhythm=songRhythm(imported);
  assert.equal(meterKey(rhythm.meter),'7/8:3+2+2');
  assert.equal(rhythm.style,'aksak');
  assert.equal(rhythm.bpm,127);
  assert.equal(songRhythm({...imported,meter:'3/4 + 4/4'}).meter,null);
  assert.equal(songRhythm({...imported,meter:'9/9'}).meter,null);
  assert.equal(songRhythm({...imported,bpm:1000}),null);
  assert.equal(songRhythm(makeImportedSong({sequence:['G'],meter:'4/4',rhythm:'Bossa nova'})).style,'bossa');
});
