// SPDX-License-Identifier: AGPL-3.0-or-later
import test from 'node:test';
import assert from 'node:assert/strict';
import {SONG_REPERTOIRE} from '../../docs/camera/song-repertoire.mjs';
import {readOrder,songPage,arrangement} from '../../docs/camera/song-order.mjs';
import {studioScales} from '../../docs/camera/scale-catalog.mjs';
import {makeImportedSong,parseSongText,safeSourceURL} from '../../docs/camera/song-import-core.mjs';

test('all factory arrangements have valid sources and ordered playable steps across three capacity limits',()=>{
  for(const song of SONG_REPERTOIRE){
    assert.ok(safeSourceURL(song.source.url),song.id);
    const {palette,steps}=arrangement(song);
    assert.ok(steps.length>0 && steps.length<=2048);
    for(const [i,beats] of steps){
      assert.ok(Number.isFinite(beats) && beats>0);
      assert.ok(palette[i].notes.every(n=>Number.isFinite(n.cents)&&n.midi+n.cents/100>=0&&n.midi+n.cents/100<=127));
    }
    const expected=steps.map(([i])=>palette[i]);
    for(const size of [5,12,16]){
      const all=Array.from({length:Math.ceil(expected.length/size)},(_,page)=>songPage(song,size,page)).flat();
      assert.deepEqual(all.slice(0,expected.length),expected);
      all.forEach((chord,i)=>assert.deepEqual(chord,expected[i%expected.length]));
    }
  }
});
test('Veridis Quo cycles continuously across set boundaries, with no unrelated scale degrees',()=>{
  const song=SONG_REPERTOIRE.find(s=>s.id==='daft-punk-veridis-quo');
  for(const size of [5,12,16])for(let page=0;page<3;page++){
    const pads=songPage(song,size,page);
    assert.deepEqual(pads.map(c=>c.label),Array.from({length:size},(_,i)=>['Dm','G','Am','F'][(page*size+i)%4]));
  }
  assert.deepEqual(arrangement(song).palette[4].notes,[{midi:52,cents:0}]);
});
test('a five-slot imported palette retains its full source order, repeated changes, capo and tuning',()=>{
  const sequence='C G Am G F Dm Em A B7 C G Em Am Dm B7 D Em F';
  const parsed=parseSongText(sequence), scaleId='tr.rast';
  const make=bank=>makeImportedSong(parsed,{bank,scaleId,scale:studioScales[scaleId],tonicMidi:55,capo:2,transpose:-1,tune:true,meter:'7/8'});
  const first=make(0),second=make(1);
  const a=songPage(first,16),b=songPage(second,16);
  assert.deepEqual(a,b);
  assert.deepEqual(a.map(x=>x.label),sequence.split(' ').slice(0,16));
  assert.deepEqual(a[6],second.chords[0]);
  assert.deepEqual(songPage(first,16,1).slice(0,2).map(x=>x.label),['Em','F']);
  assert.ok(a.some(c=>c.notes.some(n=>Math.abs(n.cents)>0)));
  assert.ok(readOrder(first,5).rows.every(r=>r[1]===3.5));
});
test('damaged saved steps, unsafe links and invalid queue entries never reach playback',()=>{
  const song=SONG_REPERTOIRE[0];
  const fallback=readOrder(song,5);
  try{
    globalThis.localStorage={getItem:()=>JSON.stringify({steps:[[1000,0]],order:[-1]})};
    assert.deepEqual(readOrder(song,5,'test').rows,fallback.rows);
    globalThis.localStorage={getItem:()=>JSON.stringify({steps:[[0,1]],order:[99]})};
    assert.deepEqual(readOrder(song,5,'test').order,[0]);
    assert.equal(safeSourceURL('javascript:alert(1)'),'');
  }finally{delete globalThis.localStorage;}
});
