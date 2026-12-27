import assert from 'node:assert/strict';
import {test} from 'node:test';
import {getScale} from '../../docs/shared/world-scales.js';
import {defaultPad,resolvePad,validPad,bankKey,soundName} from '../../docs/mobile-studio/pad-bank.js';
import {PAD_SOUNDS,PAD_SOUND_GROUPS,CHORD_PATCHES,padModel,isPadSound} from '../../docs/mobile-studio/pad-sounds.js';
import {PIANO_PRESETS} from '../../docs/scale-piano/sound-bank.js';

test('Pocket and Gamepad keep all original chord sounds distinct from the expanded piano models',()=>{
  const models=PIANO_PRESETS.filter(p=>p.kind!=='sample');
  assert.equal(models.length,140);
  assert.equal(CHORD_PATCHES.length,11);
  assert.equal(PAD_SOUNDS.length,155);
  assert.equal(new Set(PAD_SOUNDS.map(p=>p.id)).size,PAD_SOUNDS.length);
  assert.equal(PAD_SOUND_GROUPS.length,17);
  assert.equal(PAD_SOUNDS.filter(p=>p.group==='turkish').length,24);
  assert.deepEqual(['en','tr','de'].map(lang=>soundName('turkish-oud',lang)),['Turkish Oud','Türk Udu','Türkische Oud']);
  assert.notDeepEqual(padModel('turkish-oud').partials,padModel('oud').partials);
  for(const group of PAD_SOUND_GROUPS)assert.ok(PAD_SOUNDS.some(p=>p.group===group.id),group.id);
  for(const language of ['en','tr','de']){
    const names=PAD_SOUNDS.map(p=>soundName(p.id,language));
    assert.ok(names.every(Boolean));
    assert.equal(new Set(names).size,names.length,language+' duplicate sound label');
    assert.equal(new Set(PAD_SOUND_GROUPS.map(g=>g.name[language])).size,17);
  }
  for(const patch of [...CHORD_PATCHES,...models]){
    assert.equal(padModel(patch.id),patch,patch.id+' resolved to another recipe');
    assert.equal(validPad({sound:patch.id,notes:[60.25]}).sound,patch.id);
    assert.equal(soundName(patch.id,'tr'),patch.name.tr);
  }
  for(const [oldID,newID] of [['kalimba','kalimba-bright'],['felt-piano','felt-grand'],
    ['bouzouki','bouzouki-warm'],['jazz-hollow','jazz-guitar']]){
    assert.equal(padModel(oldID).group,'chord-colors');
    assert.notDeepEqual(padModel(oldID).partials,padModel(newID).partials);
  }
  assert.equal(isPadSound('kanun-sampled'),false);
  assert.equal(padModel('kanun-sampled'),undefined);
});
test('scale voicings retain real degrees and finite fragments end without an invented octave',()=>{
  assert.deepEqual(defaultPad(getScale('major'),60,0),[60,64,67]);
  const rast=getScale('tr.rast');assert.deepEqual(defaultPad(rast,67,0),[67,67+rast.steps[2],67+rast.steps[4]]);
  const jins=getScale('ar.jins-sikah');assert.deepEqual(defaultPad(jins,60,2),[63.5]);assert.deepEqual(defaultPad(jins,60,3),[]);
  const override={4:{name:'Drone',notes:[40.25,55.1]}};
  assert.deepEqual(resolvePad(jins,0,4,'stack',override,'en').notes,override[4].notes);
  assert.deepEqual(defaultPad(rast,67,1,'drone'),[67+rast.steps[1],67]);
  assert.notEqual(bankKey(jins,0),bankKey(jins,1));assert.equal(validPad({notes:[128]}),null);
});
