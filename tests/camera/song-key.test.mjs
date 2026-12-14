import test from 'node:test';
import assert from 'node:assert/strict';
import {SONG_REPERTOIRE} from '../../docs/camera/song-repertoire.mjs';
import {adaptSongKey,normalizeSongKey,adaptSongPitch} from '../../docs/camera/song-key.mjs';
import {createSongDraft,normalizeSongDraft,compileSong,songChordDefinition,setSongChord} from '../../docs/camera/song-library.mjs';
import {initialFingerBank,findRepertoireSong} from '../../docs/camera/camera-presets.mjs';

const source=SONG_REPERTOIRE.find(song=>song.id==='kimseye-etmem-sikayet');

test('full score transposes melody, chords, cadences and doubling without shifting rhythm',()=>{
  const draft={...createSongDraft(),melodicDoubling:true};
  const original=compileSong(draft);
  const key={tonicMidi:57,scaleId:source.scaleId};
  const next=compileSong({...draft,songKey:key});
  assert.equal(next.lengthTicks,original.lengthTicks);
  assert.equal(next.tempo,original.tempo);
  assert.deepEqual(next.sections,original.sections);
  for(let i=0;i<original.melody.length;i++){
    assert.ok(Math.abs(next.melody[i].pitch-original.melody[i].pitch-2)<1e-10);
    assert.equal(next.melody[i].tick,original.melody[i].tick);
    assert.equal(next.melody[i].duration,original.melody[i].duration);
  }
  for(let i=0;i<original.accompaniment.length;i++){
    const before=original.accompaniment[i],after=next.accompaniment[i];
    assert.equal(after.tick,before.tick);assert.equal(after.duration,before.duration);
    assert.equal(after.pitches.length,before.pitches.length);
    after.pitches.forEach((pitch,j)=>assert.ok(Math.abs(pitch-before.pitches[j]-2)<1e-10));
  }
});

test('full score applies target scale to every melody event and keeps target-key chord edits on JSON recall',()=>{
  const key={tonicMidi:57,scaleId:'classical.Major'};
  const draft={...createSongDraft(),songKey:key};
  const original=compileSong(createSongDraft()),adapted=compileSong(draft);
  adapted.melody.forEach((event,i)=>assert.equal(event.pitch,adaptSongPitch(original.melody[i].pitch,source,key)));
  const chord={name:'My A chord',notes:[{midi:57,cents:0},{midi:61,cents:-12},{midi:64,cents:0}],inversion:0};
  const edited=setSongChord(draft,'main',1,chord);
  const restored=normalizeSongDraft(JSON.parse(JSON.stringify(edited)));
  assert.deepEqual(restored.songKey,key);
  assert.deepEqual(songChordDefinition(restored,'main',1).notes,chord.notes);
  assert.deepEqual(compileSong(restored).banks.main[0].notes,chord.notes);
  assert.equal(draft.keyChords,undefined);
});

test('OG restores exact score notes and Hand finger pages restore selected song key',()=>{
  const original=compileSong(createSongDraft());
  const og=compileSong({...createSongDraft(),songKey:normalizeSongKey(source)});
  assert.deepEqual(og.melody,original.melody);
  assert.deepEqual(og.accompaniment,original.accompaniment);
  assert.deepEqual(og.banks,original.banks);
  const piece=SONG_REPERTOIRE.find(song=>song.id==='sezen-aksu-gulumse');
  const key={tonicMidi:57,scaleId:'classical.Major'};
  const adapted=adaptSongKey(piece,key);
  const first=initialFingerBank(adapted);
  const recalled=findRepertoireSong(piece.id,JSON.parse(JSON.stringify(key)));
  assert.deepEqual(initialFingerBank(recalled),first);
  assert.ok(first.some(chord=>chord.notes.some(note=>note.midi===61)));
});

test('a finite target can reduce a score chord without retaining an invalid inversion',()=>{
  const draft={...createSongDraft(),songKey:{tonicMidi:57,scaleId:'ar.jins-sikah'}};
  draft.banks.traditional.main[0]={name:'Gm',inversion:2,notes:[55,58,62].map(midi=>({midi,adjustment:0}))};
  const definition=songChordDefinition(draft,'main',1);
  assert.ok(definition.inversion<definition.notes.length);
  assert.ok(compileSong(draft).accompaniment.length>0);
});

test('low saved roots never double full-score melody below MIDI zero',()=>{
  const score=compileSong({...createSongDraft(),melodicDoubling:true,songKey:{tonicMidi:0,scaleId:'classical.Major'}});
  assert.ok(score.accompaniment.every(event=>event.pitches.every(pitch=>pitch>=0&&pitch<=127)));
});
