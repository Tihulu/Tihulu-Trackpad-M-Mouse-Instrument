// SPDX-License-Identifier: AGPL-3.0-or-later
import test from 'node:test';
import assert from 'node:assert/strict';
import {createPlayer,sanitizePlayer} from '../../docs/gamepad-studio/core.js';
import {applyRepertoire,applyPersonal,saveSong,personalSongs} from '../../docs/gamepad-studio/song-presets.js';
import {SONG_REPERTOIRE} from '../../docs/camera/song-repertoire.mjs';
import {PAD_SOUNDS} from '../../docs/mobile-studio/pad-sounds.js';

function memoryStorage() {
  const data = new Map();
  return {
    get length() { return data.size; },
    key: i => [...data.keys()][i],
    getItem: k => data.get(k) ?? null,
    setItem: (k,v) => data.set(k,String(v))
  };
}

test('all 110 pad voices survive Gamepad note, chord and individual button recall',()=>{
  const player=applyRepertoire(createPlayer(3),SONG_REPERTOIRE[1]);
  assert.equal(PAD_SOUNDS.length,110);
  for(const {id} of PAD_SOUNDS){
    const storage=memoryStorage();
    player.noteSound=id;
    player.chordSound=id;
    player.buttons[0].sound=id;
    saveSong(storage,'Recall',player);
    const restored=applyPersonal(createPlayer(2),personalSongs(storage)[0]);
    assert.deepEqual([restored.noteSound,restored.chordSound,restored.buttons[0].sound],[id,id,id]);
  }
});

test('all song banks make five playable chords or notes and preserve individual pitches and the destination lane', () => {
  const source = {...createPlayer(0), role:'pads', padPreset:'bass-seq', sequence:{source:0}, output:'midi', midiOutput:'instrument', channel:3, transpose:12};
  source.worldBank = {midi:'voices',members:[5,6,7]};
  const before = structuredClone(source);
  for (const item of SONG_REPERTOIRE) {
    const next = applyRepertoire(source,item);
    assert.equal(next.worldBank.scale,item.scaleId, item.title);
    assert.equal(next.worldBank.tonic,item.tonicMidi);
    assert.equal(next.transpose,0);
    assert.equal(next.role,'pads');
    assert.equal(next.padPreset,'custom');
    assert.equal(next.sequence,undefined);
    assert.equal(next.channel,3);
    assert.equal(next.midiOutput,'instrument');
    assert.deepEqual(next.worldBank.members,[5,6,7]);
    assert.deepEqual(next.axes,source.axes);
    assert.deepEqual(next.buttons[6],source.buttons[6]);
    assert.equal(item.chords.length,5);
    item.chords.forEach(({notes,label},i) => {
      const button = next.buttons[i];
      assert.equal(button.mode,'hold');
      assert.equal(button.label,label);
      assert.deepEqual(button.type === 'note' ? [button.note] : button.notes,
        notes.map(({midi,cents}) => midi + cents / 100));
    });
  }
  assert.deepEqual(source,before);
});

test('named presets survive JSON reload, preserve all button/axis settings and move to a different player without copying routing', () => {
  const first = applyRepertoire(createPlayer(3),SONG_REPERTOIRE[1]);
  first.noteSound = 'kalimba';
  first.chordSound = 'jazz-hollow';
  first.buttons[0].sound = 'kanun';
  first.axes.lx.sensitivity = 1.8;
  first.padPreset = 'bass-seq';
  first.sequence = {pattern:'groove',source:3,rate:'1/16',gate:0.4,playChord:false};
  const storage = memoryStorage();
  const second = {...createPlayer(2),name:'Jam synth',midiOutput:'usb',channel:3,output:'both',volume:.3,helperTarget:1};
  const saved = saveSong(storage,'My makam',first);
  const loaded = applyPersonal(second,personalSongs(storage)[0]);
  assert.equal(loaded.noteSound,'kalimba');
  assert.equal(loaded.chordSound,'jazz-hollow');
  assert.equal(loaded.buttons[0].sound,'kanun');
  assert.equal(loaded.id,2); assert.equal(loaded.name,'Jam synth'); assert.equal(loaded.midiOutput,'usb');
  assert.equal(loaded.channel,3); assert.equal(loaded.output,'both'); assert.equal(loaded.volume,.3);
  assert.equal(loaded.sequence.source,2); assert.equal(loaded.sequence.rate,'1/16');
  assert.equal(loaded.axes.lx.sensitivity,1.8); assert.equal(loaded.helperTarget,1);
  assert.deepEqual(loaded.buttons,first.buttons);
  assert.deepEqual(sanitizePlayer(JSON.parse(JSON.stringify(loaded)),2),loaded);
  assert.throws(()=>saveSong(storage,'my makam',second),/duplicate/);
  assert.throws(()=>saveSong(storage,' ',second),/name/);
  const updated = saveSong(storage,'Evening set',loaded,saved.id);
  assert.equal(updated.id,saved.id); assert.equal(personalSongs(storage).length,1);
  assert.equal(personalSongs(storage)[0].name,'Evening set');
  assert.throws(()=>saveSong(undefined,'Name',first),/storage/);
  assert.throws(()=>saveSong(storage,'Missing',first,'invalid'),/gone/);
});
