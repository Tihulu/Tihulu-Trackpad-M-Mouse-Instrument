// SPDX-License-Identifier: AGPL-3.0-or-later
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {adaptSongKey} from '../../docs/camera/song-key.mjs';
import {SONG_REPERTOIRE,chordBank,songBank,readPresets,writePreset} from '../../docs/mobile-studio/pad-library.js';
import {restoreSongSettings,trackpadProfile,useSongNotes,songEditKey} from '../../docs/mobile-studio/trackpad-songs.js';
import {songNotes} from '../../docs/mobile-studio/song-notes.js';
import {trackpadLayout} from '../../docs/mobile-studio/trackpad.js';
import {WORLD_SCALES} from '../../docs/shared/world-scales.js';

const original=SONG_REPERTOIRE.find(song=>song.id==='sezen-aksu-gulumse');
const key={tonicMidi:57,scaleId:'classical.Major'};

test('Pocket G minor preset opens in its original key and A major pads survive a personal save',()=>{
  const og=songBank(original);
  assert.equal(og.tonic,55);
  assert.equal(og.scale,'classical.Natural Minor');
  assert.deepEqual(og.pads[0].notes,[43,55,58,62]);

  const major=adaptSongKey(original,key),bank=songBank(major);
  assert.equal(bank.tonic,57);
  assert.equal(bank.scale,'classical.Major');
  assert.deepEqual(bank.songKey,key);
  assert.deepEqual(bank.pads[0].notes,[45,57,61,64]);
  assert.deepEqual(chordBank(JSON.parse(JSON.stringify(bank))),bank);

  const map=new Map(),storage={get length(){return map.size;},key:i=>[...map.keys()][i],
    getItem:k=>map.get(k),setItem:(k,v)=>map.set(k,v)};
  writePreset(storage,'chords','Gülümse · A major',bank,'song-major');
  const saved=readPresets(storage,'chords')[0].bank;
  assert.deepEqual(saved.songKey,key);
  const restored=adaptSongKey(original,saved.songKey);
  assert.deepEqual(songBank(restored).pads[0].notes,[45,57,61,64]);
  assert.deepEqual(original.chords[0].notes.map(n=>n.midi),[43,55,58,62]);
});

test('Trackpad restores its song key and keeps independent tuning edits for original and adapted keys',()=>{
  const prefs={root:0,scale:'classical.Major',...restoreSongSettings({})};
  useSongNotes(prefs,original,{tuning:{2:-12}});
  const major=adaptSongKey(original,key);
  useSongNotes(prefs,major,{tuning:{2:13}});
  const restored={root:0,scale:'classical.Major',...restoreSongSettings(JSON.parse(JSON.stringify(prefs)))};
  const current=trackpadProfile(restored);
  assert.equal(current.root,9);
  assert.equal(current.scale,'classical.Major');
  assert.deepEqual(current.score.tuning,{2:13});
  assert.equal(current.score.song.tonicMidi,57);
  assert.notEqual(songEditKey(current.score.song),original.id);

  useSongNotes(restored,original);
  assert.equal(trackpadProfile(restored).root,7);
  assert.equal(trackpadProfile(restored).scale,'classical.Natural Minor');
  assert.deepEqual(trackpadProfile(restored).score.tuning,{2:-12});
  useSongNotes(restored,major);
  assert.deepEqual(trackpadProfile(restored).score.tuning,{2:13});
  useSongNotes(restored,null);
  assert.equal(trackpadProfile(restored).root,0);
  assert.equal(trackpadProfile(restored).scale,'classical.Major');
  assert.equal(restored.songKey,undefined);
});

test('Pocket also transposes jazz chords that are generated after the five preset pads',()=>{
  const bossa=SONG_REPERTOIRE.find(song=>song.id==='jazz-blue-bossa');
  const adapted=adaptSongKey(bossa,{tonicMidi:50,scaleId:bossa.scaleId});
  const bank=songBank(adapted);
  const response=Object.values(bank.pads).find(pad=>pad.name==='Fm7');
  assert.ok(response,'the E-flat minor response is available as F minor');
  assert.deepEqual(response.notes,[53,56,60,63]);
  assert.ok(!Object.values(bank.pads).some(pad=>pad.name==='Ebm7'));
});

test('invalid saved song keys cannot attach edits from a different arrangement',()=>{
  const restored=restoreSongSettings({songId:original.id,songKey:{scaleId:'missing',tonicMidi:500},songEdits:{
    [original.id+'@57@classical.Major']:{songKey:{scaleId:'missing',tonicMidi:500},tuning:{2:20}}
  }});
  assert.equal(trackpadProfile(restored).root,7);
  assert.equal(trackpadProfile(restored).scale,'classical.Natural Minor');
  assert.deepEqual(restored.songEdits,{});
});

test('ordinary, makam and finite presets remain playable through every supported target scale',()=>{
  for(const id of ['sezen-aksu-gulumse','kimseye-etmem-sikayet','repertoire-americas.bolivia-m0045']){
    const source=SONG_REPERTOIRE.find(song=>song.id===id);
    for(const scale of WORLD_SCALES){
      const adapted=adaptSongKey(source,{tonicMidi:57,scaleId:scale.id});
      const bank=songBank(adapted),score=songNotes(adapted);
      assert.equal(bank.scale,scale.id,id+' → '+scale.id);
      assert.equal(Object.keys(bank.pads).length,16,id+' → '+scale.id);
      for(const pad of Object.values(bank.pads)){
        assert.ok(pad.notes.length>0);
        assert.ok(pad.notes.every(pitch=>Number.isFinite(pitch) && pitch>=0 && pitch<=127));
      }
      const layout=trackpadLayout({...score,score});
      assert.ok(layout.pitches.length>0,id+' → '+scale.id);
      assert.ok(layout.pitches.every(pitch=>Number.isFinite(pitch) && pitch>=0 && pitch<=127));
    }
  }
});
