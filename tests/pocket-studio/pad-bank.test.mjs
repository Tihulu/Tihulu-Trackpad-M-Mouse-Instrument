import assert from 'node:assert/strict';
import {test} from 'node:test';
import {getScale} from '../../docs/shared/world-scales.js';
import {defaultPad,resolvePad,validPad,bankKey} from '../../docs/mobile-studio/pad-bank.js';
test('scale voicings retain real degrees and finite fragments end without an invented octave',()=>{
  assert.deepEqual(defaultPad(getScale('major'),60,0),[60,64,67]);
  const rast=getScale('tr.rast');assert.deepEqual(defaultPad(rast,67,0),[67,67+rast.steps[2],67+rast.steps[4]]);
  const jins=getScale('ar.jins-sikah');assert.deepEqual(defaultPad(jins,60,2),[63.5]);assert.deepEqual(defaultPad(jins,60,3),[]);
  const override={4:{name:'Drone',notes:[40.25,55.1]}};
  assert.deepEqual(resolvePad(jins,0,4,'stack',override,'en').notes,override[4].notes);
  assert.deepEqual(defaultPad(rast,67,1,'drone'),[67+rast.steps[1],67]);
  assert.notEqual(bankKey(jins,0),bankKey(jins,1));assert.equal(validPad({notes:[128]}),null);
});
