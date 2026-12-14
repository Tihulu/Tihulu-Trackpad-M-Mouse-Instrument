// SPDX-License-Identifier: AGPL-3.0-or-later
import assert from 'node:assert/strict';
import test from 'node:test';
import {SONG_REPERTOIRE} from '../../docs/camera/song-repertoire.mjs';
import {studioScales} from '../../docs/camera/scale-catalog.mjs';
import {normalizeChordSlot} from '../../docs/camera/music.mjs';
import {adaptSongKey,adaptSongPitch,adaptSongChord,normalizeSongKey,songKeySource,
  songKeyId,songKeyLabel,isOriginalSongKey} from '../../docs/camera/song-key.mjs';

const gMinor=SONG_REPERTOIRE.find(song=>song.id==='sezen-aksu-gulumse');
const aMajor={tonicMidi:57,scaleId:'classical.Major'};
const pitch=note=>note.midi+(note.cents||0)/100;
const near=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-8,`${actual} != ${expected}`);

test('a G minor song adapts degrees, chord quality and slash bass to A major',()=>{
  const song=adaptSongKey(gMinor,aMajor);
  assert.deepEqual(song.chords[0].notes.map(pitch),[45,57,61,64]);
  assert.equal(song.chords[0].label,'A');
  assert.equal(song.chords[3].label,'D');
  const slash=adaptSongChord({label:'Gm/B♭',notes:[58,62,67].map(midi=>({midi,cents:0}))},gMinor,aMajor);
  assert.deepEqual(slash.notes.map(pitch),[61,64,69]);
  assert.equal(slash.label,'A/C♯');
  assert.equal(isOriginalSongKey(song),false);
  assert.doesNotMatch(songKeyLabel(song),/\(OG\)/);
  assert.match(songKeyLabel(song,undefined,'tr'),/A · Majör/);
});

test('original means the exact source root AND scale, and a return does not accumulate edits',()=>{
  const snapshot=structuredClone(gMinor),first=adaptSongKey(gMinor,aMajor);
  assert.equal(songKeySource(first),gMinor);
  assert.deepEqual(normalizeSongKey(first),aMajor);
  assert.equal(songKeyId(aMajor),'57@classical.Major');
  const sameRoot=adaptSongKey(first,{tonicMidi:55,scaleId:'classical.Major'});
  assert.equal(isOriginalSongKey(sameRoot),false);
  const back=adaptSongKey(sameRoot,{tonicMidi:55,scaleId:gMinor.scaleId});
  assert.equal(isOriginalSongKey(back),true);
  assert.match(songKeyLabel(back),/\(OG\)$/);
  assert.deepEqual(back.chords,gMinor.chords);
  first.chords[0].notes[0].midi=1;
  assert.deepEqual(adaptSongKey(first,aMajor).chords[0].notes.map(pitch),[45,57,61,64]);
  assert.deepEqual(gMinor,snapshot);
  assert.doesNotThrow(()=>JSON.stringify(first),'canonical source does not produce circular JSON');
});

test('source identity works across independently loaded module URLs',async()=>{
  const other=await import('../../docs/camera/song-key.mjs?independent-module');
  const changed=adaptSongKey(gMinor,aMajor);
  assert.equal(other.songKeySource(changed),gMinor);
  const restored=other.adaptSongKey(changed,normalizeSongKey(gMinor));
  assert.deepEqual(restored.chords,gMinor.chords);
  assert.equal(other.isOriginalSongKey(changed),false);
});

test('changing only the root preserves every stored cents value and voice spacing',()=>{
  for(const id of ['kimseye-etmem-sikayet','ayriliq','repertoire-tr.furkans-ney']){
    const song=SONG_REPERTOIRE.find(row=>row.id===id);
    assert.ok(song,id);
    const moved=adaptSongKey(song,{tonicMidi:song.tonicMidi+2,scaleId:song.scaleId});
    moved.chords.forEach((chord,i)=>chord.notes.forEach((note,j)=>{
      assert.equal(note.midi,song.chords[i].notes[j].midi+2);
      assert.equal(note.cents,song.chords[i].notes[j].cents);
    }));
    assert.deepEqual(adaptSongKey(moved,normalizeSongKey(song)).chords,song.chords);
  }
  const largeOffset=adaptSongChord({label:'C',notes:[{midi:60,cents:135.123456789}]},
    {tonicMidi:60,scaleId:'classical.Major'},{tonicMidi:62,scaleId:'classical.Major'});
  assert.deepEqual(largeOffset.notes,[{midi:62,cents:135.123456789}]);
});

test('pentatonic and extended score collections retain musical roles instead of compressing indices',()=>{
  const pentatonic={tonicMidi:60,scaleId:'classical.Major Pentatonic'};
  assert.deepEqual([60,62,64,67,69,72].map(p=>adaptSongPitch(p,pentatonic,{tonicMidi:60,scaleId:'classical.Major'})),
    [60,62,64,67,69,72]);
  // Equal cardinality does not imply matching roles: pentatonic degree 3 in
  // major is the third, while degree 3 in minor is the fourth.
  assert.deepEqual([60,64,67].map(p=>adaptSongPitch(p,pentatonic,{tonicMidi:60,scaleId:'classical.Minor Pentatonic'})),
    [60,63,67]);
  const score=SONG_REPERTOIRE.find(song=>song.id==='kimseye-etmem-sikayet');
  const steps=studioScales[score.scaleId].steps;
  assert.deepEqual([0,2,3,5,6,8].map(i=>adaptSongPitch(score.tonicMidi+steps[i],score,aMajor)),
    [57,61,62,64,66,68]);
  near(adaptSongPitch(score.tonicMidi+12+steps[5],score,aMajor),76);
  near(adaptSongPitch(score.tonicMidi-12+steps[5],score,aMajor),52);
});

test('microtonal target degrees use their target cents and labels describe actual sounding notes',()=>{
  const source={tonicMidi:60,scaleId:'classical.Major'};
  const target={tonicMidi:57,scaleId:'tr.rast'};
  const converted=adaptSongChord({label:'C',notes:[60,64,67].map(midi=>({midi,cents:0}))},source,target);
  near(pitch(converted.notes[1]),57+studioScales['tr.rast'].steps[2]);
  near(pitch(converted.notes[2]),57+studioScales['tr.rast'].steps[4]);
  assert.match(converted.label,/¢/);
  assert.notEqual(converted.label,'A','a tuned chord is not labelled as a 12-TET major triad');
  near(adaptSongPitch(66,gMinor,aMajor),68,'raised minor leading tone stays below the target tonic');
});

test('finite scales stay within their documented set and do not invent repeated octaves',()=>{
  const selected={tonicMidi:60,scaleId:'asia.koto-m0420'},steps=studioScales[selected.scaleId].steps;
  for(const original of [31,43,55,58,62,67,79,103]){
    const converted=adaptSongPitch(original,gMinor,selected);
    assert.ok(steps.some(step=>Math.abs(converted-(60+step))<1e-8));
  }
  assert.equal(adaptSongPitch(31,gMinor,selected),60);
  near(adaptSongPitch(103,gMinor,selected),78.83);
});

test('nested banks and compiled melody or accompaniment pitches follow the selected key',()=>{
  const source={id:'full-score',root:'G',tonicMidi:55,scaleId:'classical.Natural Minor',
    chords:[{label:'Gm',notes:[{midi:55,cents:0},{midi:58,cents:0},{midi:62,cents:0}]}],
    banks:{traditional:{main:[{name:'Gm',inversion:1,notes:[{midi:55,cents:0},{midi:58,cents:0},{midi:62,cents:0}]}]}},
    melody:[{tick:12,duration:24,pitch:58},{tick:36,duration:24,midi:62,cents:0}],
    accompaniment:[{tick:0,pitches:[43,58,62],velocity:80}]};
  const snapshot=structuredClone(source),changed=adaptSongKey(source,aMajor);
  assert.deepEqual(changed.banks.traditional.main[0].notes.map(pitch),[57,61,64]);
  assert.equal(changed.banks.traditional.main[0].name,'A');
  assert.equal(changed.banks.traditional.main[0].inversion,1);
  assert.equal(changed.melody[0].pitch,61);
  assert.equal(changed.melody[1].midi,64);
  assert.deepEqual(changed.accompaniment[0].pitches,[45,61,64]);
  assert.deepEqual(source,snapshot);
  assert.deepEqual(adaptSongKey(changed,normalizeSongKey(source)).banks,source.banks);
});

test('collapsing target degrees keep one voice and a valid inversion with a bounded honest label',()=>{
  const source={tonicMidi:60,scaleId:'classical.Major'};
  const chord={name:'Extended',inversion:3,notes:[60,62,64,65].map(midi=>({midi,cents:0}))};
  const converted=adaptSongChord(chord,source,{tonicMidi:60,scaleId:'ar.jins-sikah'});
  assert.ok(converted.notes.length<chord.notes.length);
  assert.ok(converted.inversion<converted.notes.length);
  assert.doesNotThrow(()=>normalizeChordSlot(converted));
  const dense={label:'All notes',notes:Array.from({length:12},(_,i)=>({midi:60+i,cents:0}))};
  const tuned=adaptSongChord(dense,{tonicMidi:60,scaleId:'edo.12'},{tonicMidi:60,scaleId:'eu.pythagorean'});
  assert.ok(tuned.label.length<=80);
  assert.doesNotThrow(()=>normalizeChordSlot({name:tuned.label,notes:tuned.notes}));
});

test('invalid saved keys fall back to original and all catalogue scales produce valid playable chord assignments',()=>{
  for(const key of [null,{},'A',{tonicMidi:500,scaleId:'missing'},{tonicMidi:57.5,scaleId:'classical.Major'},
    {tonicMidi:57,scaleId:'__proto__'}])assert.deepEqual(normalizeSongKey(gMinor,key),normalizeSongKey(gMinor));
  assert.deepEqual(normalizeSongKey(gMinor,{tonicMidi:57,scaleId:'major'}),aMajor);
  for(const song of SONG_REPERTOIRE){
    const original=adaptSongKey(song);
    assert.deepEqual(original.chords,song.chords);
    for(const id of Object.keys(studioScales)){
      const converted=adaptSongKey(song,{tonicMidi:song.tonicMidi+2,scaleId:id});
      assert.equal(converted.scaleId,id);
      for(const chord of converted.chords){
        assert.doesNotThrow(()=>normalizeChordSlot({name:chord.label,notes:chord.notes,inversion:0}),`${song.id}: ${id}: ${chord.label}`);
        for(const note of chord.notes){
          const value=pitch(note);
          assert.ok(Number.isFinite(value)&&value>=0&&value<=127,`${song.id}: ${id}: ${value}`);
        }
      }
    }
  }
});
