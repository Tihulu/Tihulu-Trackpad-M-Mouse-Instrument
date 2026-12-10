import test from 'node:test';
import assert from 'node:assert/strict';
import {WORLD_SCALES,getScale} from '../../docs/shared/world-scales.js';
import {songPage} from '../../docs/camera/song-sets.mjs';
import {defaultPad} from '../../docs/mobile-studio/pad-bank.js';
import {PAD_COUNT,DEFAULT_DRUMS,DRUM_KITS,SONG_REPERTOIRE,chordBank,drumBank,readPresets,writePreset,scaleFamily,songBank} from '../../docs/mobile-studio/pad-library.js';

test('factory banks use the source concert octave and preserve cents for every voice',()=>{
  assert.equal(PAD_COUNT,16);
  assert.equal(WORLD_SCALES.length,133);
  assert.deepEqual(new Set(WORLD_SCALES.map(scaleFamily)),new Set(['classical','world','jazz','experimental']));
  assert.ok(SONG_REPERTOIRE.length>=101);
  for(const song of SONG_REPERTOIRE){
    const bank=songBank(song);
    assert.equal(bank.tonic,song.tonicMidi);
    assert.equal(Object.keys(bank.pads).length,16,song.id);
    assert.deepEqual(Object.values(bank.pads).map(p=>p.notes),songPage(song,16).map(c=>c.notes.map(n=>n.midi+n.cents/100)));
    assert.deepEqual(chordBank(JSON.parse(JSON.stringify(bank))),bank);
  }
  const finite=getScale('ar.jins-sikah');
  assert.deepEqual(defaultPad(finite,60,15,'single'),[]);
  assert.equal(drumBank([]).length,16);assert.equal(new Set(DEFAULT_DRUMS.map(p=>p.note)).size,16);
});

test('saving a named bank preserves pad sixteen and does not overwrite other banks or routes',()=>{
  const map=new Map([['other','routing state']]),storage={get length(){return map.size;},key:i=>[...map.keys()][i],getItem:k=>map.get(k),setItem:(k,v)=>map.set(k,v)};
  const bank=chordBank({scale:'tr.nihavend',tonic:55,voicing:'single',pads:{0:{name:'Rast',notes:[55]},15:{name:'Inflection',notes:[59.8,63.877]}}});
  writePreset(storage,'chords','Rast karar',bank,'id1');
  const drums=drumBank();drums[15]={voice:'clap',note:127,name:'Encore'};writePreset(storage,'drums','Live kit',drums,'id2');
  let [saved]=readPresets(storage,'chords');assert.deepEqual(saved.bank,bank);
  assert.deepEqual(readPresets(storage,'drums')[0].bank[15],drums[15]);
  bank.pads[15].name='Updated';
  writePreset(storage,'chords','Reprise',bank,'id1');
  [saved]=readPresets(storage,'chords');assert.equal(saved.name,'Reprise');assert.equal(saved.bank.pads[15].name,'Updated');
  assert.equal(map.size,3);assert.equal(map.get('other'),'routing state');
  assert.throws(()=>writePreset(storage,'chords','',bank,'id3'));
});

test('each genre kit loads 25 independent pads and its edited copy round-trips without changing the factory kit',()=>{
  const map=new Map(),storage={get length(){return map.size;},key:i=>[...map.keys()][i],getItem:key=>map.get(key),setItem:(k,v)=>map.set(k,v)};
  for(const kit of DRUM_KITS){
    const editable=drumBank(kit.bank);
    assert.equal(kit.bank.length,25);assert.deepEqual(editable,kit.bank);
    assert.ok(kit.titleTR && kit.description.tr);
    editable[15].note=113;editable[15].name='Final';
    editable[24].note=115;editable[24].name='Encore';
    writePreset(storage,'drums','Edit '+kit.id,editable,kit.id);
    assert.deepEqual(readPresets(storage,'drums').find(row=>row.id===kit.id).bank,editable);
    assert.notEqual(kit.bank[15].note,113);
    assert.notEqual(kit.bank[24].note,115);
  }
  assert.equal(new Set(DRUM_KITS.map(k=>JSON.stringify(k.bank))).size,DRUM_KITS.length);
});
