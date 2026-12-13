// SPDX-License-Identifier: AGPL-3.0-or-later
import test from 'node:test';
import assert from 'node:assert/strict';
import {parseSetChord,parseSetNotes,readCustomSets} from '../../docs/camera/custom-sets.mjs';

test('Hand set note entry treats the number as an octave even for a valid chord symbol',()=>{
  for(const [name,pitch] of [['C4',60],['C5',72],['F#4',66],['B♭4',70],['G7',103],['C9',120]]){
    assert.deepEqual(parseSetNotes(name),{label:name,notes:[pitch]});
  }
  assert.deepEqual(parseSetChord('G7').notes,[55,59,62,65]);
  assert.deepEqual(parseSetChord('C5').notes,[48,55]);
  assert.deepEqual(parseSetChord('Dm = D3 A3 D4 F4').notes,[50,57,62,65]);
  assert.equal(parseSetNotes('Dm7'),null);
  assert.equal(parseSetNotes('Am/E'),null);
});

test('Hand set notes keep arbitrary voicings, octaves and cents across a save and reload',()=>{
  const steps=['High G = G7','C♯4+12.75c','Free = Bb2 E3-20¢ G#3+25','61.75 69 73.25']
    .map(value=>({...parseSetNotes(value),beats:2}));
  steps.push({...parseSetChord('G7'),beats:2});
  const {sets}=readCustomSets(JSON.stringify({version:1,sets:[{name:'Free',steps}]}));
  assert.deepEqual(sets[0].steps,steps);
  assert.equal(steps[0].label,'High G');
  assert.deepEqual(steps.map(step=>step.notes),[[103],[61.1275],[46,51.8,56.25],[61.75,69,73.25],[55,59,62,65]]);
});

test('Hand note entry validates the entire input and the MIDI pitch range',()=>{
  assert.deepEqual(parseSetNotes('C-1 G9').notes,[0,127]);
  for(const value of ['','C','F#','C4 BAD','C10','D3 =','C = E = G','G9+1','C-1-1','128','127.01','60,']){
    assert.equal(parseSetNotes(value),null,value);
  }
});
