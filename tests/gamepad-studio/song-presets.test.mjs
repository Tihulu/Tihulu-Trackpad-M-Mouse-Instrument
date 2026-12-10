// SPDX-License-Identifier: AGPL-3.0-or-later
import test from 'node:test';
import assert from 'node:assert/strict';
import {createPlayer,sanitizePlayer,rolePreset} from '../../docs/gamepad-studio/core.js';
import {applyRepertoire,applyPersonal,saveSong,personalSongs,playerSong,songSlots,songButtons,SONG_BUTTONS,rememberSongEdits} from '../../docs/gamepad-studio/song-presets.js';
import {songPage} from '../../docs/camera/song-sets.mjs';
import {Performance} from '../../docs/gamepad-studio/performance.js';
import {applyBank} from '../../docs/gamepad-studio/world-bank.js';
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

test('all song banks fill the face, shoulders, triggers and D-pad in order with exact pitches and the destination lane', () => {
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
    assert.equal(next.songId,item.id);
    assert.equal(next.songPage,0);
    for(const i of [8,9,10,11])assert.deepEqual(next.buttons[i],source.buttons[i]);
    assert.deepEqual(songSlots(next),[0,1,2,3,4,5,6,7,12,13,14,15]);
    songPage(item,12).forEach(({notes,label},i) => {
      const button = next.buttons[SONG_BUTTONS[i]];
      assert.equal(button.mode,'hold');
      assert.equal(button.label,label);
      assert.deepEqual(button.type === 'note' ? [button.note] : button.notes,
        notes.map(({midi,cents}) => midi + cents / 100));
    });
  }
  assert.deepEqual(source,before);
});

test('Veridis Quo replaces unrelated pitches, keeps controls and round trips the selected page',()=>{
  const song=SONG_REPERTOIRE.find(s=>s.id==='daft-punk-veridis-quo');
  const source=createPlayer(3);
  source.buttons[7]={type:'control',action:'sustain',mode:'toggle'};
  source.buttons[14].sound='oud';
  const p=applyRepertoire(source,song), slots=songSlots(p);
  assert.deepEqual(slots,[0,1,2,3,4,5,6,12,13,14,15]);
  assert.deepEqual(slots.slice(0,8).map(i=>p.buttons[i].label),['Dm','G','Am','F','Dm','G','Am','F']);
  p.buttons[13].mode='toggle';
  p.buttons=songButtons(p,slots,songPage(song,slots.length,1),1);
  p.songPage=1;
  for (const i of [7,8,9,10,11])assert.deepEqual(p.buttons[i],source.buttons[i]);
  assert.equal(p.buttons[13].mode,'toggle');
  assert.equal(p.buttons[14].sound,'oud');
  const saved=saveSong(memoryStorage(),'Live',p);
  const restored=applyPersonal(createPlayer(1),JSON.parse(JSON.stringify(saved)));
  assert.equal(restored.songPage,1);
  assert.equal(playerSong(restored).id,song.id);
  assert.deepEqual(restored.buttons,p.buttons);
  assert.equal(rolePreset('pads',1,restored).songId,undefined);
  assert.equal(applyBank(restored,restored.worldBank).songId,undefined);
  assert.equal(sanitizePlayer({...restored,songId:'<script>'},1).songId,undefined);
  assert.equal(sanitizePlayer({...restored,songPage:-1},1).songPage,0);
});

test('pencil edits follow a single step through set switches and recall, without masking changes in Arrange',()=>{
  const song=SONG_REPERTOIRE.find(s=>s.id==='daft-punk-veridis-quo');
  const p=applyRepertoire(createPlayer(1),song), slots=songSlots(p);
  p.buttons[1]={type:'note',note:61.25,label:'Tuned C♯',sound:'ney',mode:'hold'};
  rememberSongEdits(p,[1]);
  p.buttons=songButtons(p,slots,songPage(song,slots.length,1),1);
  p.songPage=1;
  assert.equal(p.buttons[1].label,'G');
  const copy=applyPersonal(createPlayer(3),saveSong(memoryStorage(),'Edited step',p));
  const first=songPage(song,slots.length);
  const restored=songButtons(copy,slots,first,0);
  assert.equal(restored[1].note,61.25);
  assert.equal(restored[1].label,'Tuned C♯');
  assert.equal(restored[1].sound,'ney');
  first[1]=first[2];
  assert.equal(songButtons(copy,slots,first,0)[1].label,'Am');
  assert.equal(applyRepertoire(copy,song).songEdits,undefined);
});

test('timed song playback never steals the physical note or leaves a latch after a page change',()=>{
  const song=SONG_REPERTOIRE.find(s=>s.id==='jazz-autumn-leaves');
  const p=applyRepertoire(createPlayer(1),song), slots=songSlots(p);
  p.output='internal'; p.chordPadLatch=true;
  const sounding=new Map();
  const engine=new Performance({getPlayers:()=>[null,p],midi:{},audio:{
    noteOn:(note,velocity,slot,key)=>sounding.set(key,note),
    noteOff:(note,slot,key)=>{assert.equal(sounding.get(key),note);sounding.delete(key);}
  }});
  engine.running=true;
  engine.button(1,15,true);
  const held=new Map(sounding);
  assert.ok(held.size>0);
  engine.songButton(1,15,true);
  assert.equal(sounding.size,held.size*2);
  engine.songButton(1,15,false);
  assert.deepEqual(sounding,held);
  engine.releaseBindings(1,slots,{keepHeld:true});
  p.buttons=songButtons(p,slots,songPage(song,slots.length,1),1);
  assert.deepEqual(sounding,held);
  engine.button(1,15,false);
  assert.equal(sounding.size,0);
  p.buttons[13].mode='toggle';
  engine.songButton(1,13,true);
  assert.ok(sounding.size>0);
  engine.songButton(1,13,false);
  assert.equal(engine.latchedPads.size,0);
  assert.equal(sounding.size,0);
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
