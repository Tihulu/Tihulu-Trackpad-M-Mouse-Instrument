// SPDX-License-Identifier: AGPL-3.0-or-later
import test from 'node:test';
import assert from 'node:assert/strict';
import {createPlayer, sanitizePlayer, rolePreset} from '../../docs/gamepad-studio/core.js';
import {applyBank} from '../../docs/gamepad-studio/world-bank.js';
import {applyRepertoire, applyPersonal, playerSong, restoreSongButtons, songSlots, songButtons,
  rememberSongEdits, saveSong} from '../../docs/gamepad-studio/song-presets.js';
import {SONG_REPERTOIRE} from '../../docs/camera/song-repertoire.mjs';
import {adaptSongKey} from '../../docs/camera/song-key.mjs';
import {songKeyCaption} from '../../docs/camera/song-key-control.mjs';
import {songPage, readOrder} from '../../docs/camera/song-sets.mjs';
import {Performance} from '../../docs/gamepad-studio/performance.js';
import {Sequencer} from '../../docs/gamepad-studio/sequencer.js';
import {normalizeAccompaniment, syncAccompaniment, lanePlayer} from '../../docs/gamepad-studio/gamepad-accompaniment.js';
import {MidiManager} from '../../docs/gamepad-studio/midi.js';

const autumn=SONG_REPERTOIRE.find(song=>song.id==='jazz-autumn-leaves');
const aMajor={tonicMidi:57,scaleId:'classical.Major'};
const memoryStorage=()=>{
  const data=new Map();
  return {get length(){return data.size;},key:i=>[...data.keys()][i],
    getItem:key=>data.get(key)??null,setItem:(key,value)=>data.set(key,String(value))};
};
const pitches=button=>button.type==='note'?[button.note]:button.notes;

test('G minor can become A major on every gamepad song page and survive session recall',()=>{
  const canonical=structuredClone(autumn);
  const changed=adaptSongKey(autumn,aMajor);
  const loaded=applyRepertoire(createPlayer(1),changed);
  assert.deepEqual(loaded.songKey,aMajor);
  assert.equal(loaded.worldBank.scale,'classical.Major');
  assert.equal(loaded.worldBank.tonic,57);
  // The opening Cm7 becomes Dmaj7: both its third and seventh change.
  assert.deepEqual(loaded.buttons[0].notes,[50,57,61,66]);
  assert.deepEqual(loaded.buttons[6].notes,[45,56,61,64]); // Gm7 -> Amaj7
  assert.doesNotMatch(songKeyCaption(playerSong(loaded)),/\(OG\)/);
  const restored=restoreSongButtons(sanitizePlayer(JSON.parse(JSON.stringify(loaded)),1));
  assert.deepEqual(restored.buttons,loaded.buttons);
  const song=playerSong(restored),slots=songSlots(restored),plan=readOrder(song,slots.length);
  assert.deepEqual(song.songKey,aMajor);
  for(let page=0;page<Math.ceil(plan.rows.length/slots.length);page++){
    const chords=songPage(song,slots.length,page);
    const buttons=songButtons(restored,slots,chords,page);
    chords.forEach((chord,i)=>assert.deepEqual(pitches(buttons[slots[i]]),chord.notes.map(n=>n.midi+n.cents/100)));
  }
  assert.deepEqual(autumn,canonical,'the shared original stays unchanged');
});

test('personal presets keep key, page and edits when moved to a different player',()=>{
  const loaded=applyRepertoire(createPlayer(3),adaptSongKey(autumn,aMajor)), slots=songSlots(loaded);
  loaded.buttons[1]={type:'note',note:61.25,label:'My C♯',mode:'toggle',sound:'ney'};
  rememberSongEdits(loaded,[1]);
  loaded.songPage=1;
  loaded.buttons=songButtons(loaded,slots,songPage(playerSong(loaded),slots.length,1),1);
  const stored=saveSong(memoryStorage(),'Autumn in A major',loaded);
  const destination={...createPlayer(1),output:'midi',midiOutput:'own-port',channel:6};
  const restored=applyPersonal(destination,JSON.parse(JSON.stringify(stored)));
  assert.deepEqual(restored.songKey,aMajor);
  assert.equal(restored.songPage,1);
  assert.equal(restored.midiOutput,'own-port');
  assert.equal(restored.channel,6);
  assert.deepEqual(restored.buttons,loaded.buttons);
  const first=songButtons(restored,songSlots(restored),songPage(playerSong(restored),slots.length,0),0);
  assert.equal(first[1].note,61.25);
  assert.equal(first[1].label,'My C♯');
  const original=applyRepertoire(restored,autumn);
  assert.equal(original.songEdits,undefined);
  assert.deepEqual(original.songKey,{tonicMidi:55,scaleId:'classical.Natural Minor'});
  assert.match(songKeyCaption(playerSong(original)),/\(OG\)/);
  assert.deepEqual(original.buttons[0].notes,[48,55,58,63]);
});

test('loading a new factory song resets to its original key and leaving songs removes the key',()=>{
  const player=applyRepertoire(createPlayer(1),adaptSongKey(autumn,aMajor));
  const next=SONG_REPERTOIRE.find(song=>song.id==='daft-punk-veridis-quo');
  const loaded=applyRepertoire(player,next);
  assert.deepEqual(loaded.songKey,{tonicMidi:next.tonicMidi,scaleId:next.scaleId});
  assert.match(songKeyCaption(playerSong(loaded)),/\(OG\)/);
  assert.equal(rolePreset('pads',1,loaded).songKey,undefined);
  assert.equal(applyBank(loaded,loaded.worldBank).songKey,undefined);
  const old=saveSong(memoryStorage(),'Original without key',applyRepertoire(createPlayer(1),autumn));
  delete old.settings.songKey;
  const restored=applyPersonal(player,old);
  assert.equal(restored.songKey,undefined,'an old save cannot inherit the destination’s selected key');
  assert.equal(playerSong(restored).tonicMidi,55);
});

test('invalid saved song keys cannot change the active scale or leak into free play',()=>{
  const player=applyRepertoire(createPlayer(1),autumn);
  for(const songKey of [null,{},'A', {tonicMidi:NaN,scaleId:'classical.Major'},
    {tonicMidi:-1,scaleId:'classical.Major'},{tonicMidi:128,scaleId:'classical.Major'},
    {tonicMidi:57.5,scaleId:'classical.Major'},{tonicMidi:57,scaleId:'missing'}]){
    const clean=sanitizePlayer({...player,songKey},1);
    assert.equal(clean.songKey,undefined);
    assert.equal(playerSong(clean).tonicMidi,autumn.tonicMidi);
  }
  assert.equal(sanitizePlayer({...player,role:'drums',songKey:aMajor},1).songKey,undefined);
});

test('adapted pads send their new pitches to audio, MIDI, arpeggio and bass',()=>{
  const players=[0,1,2,3].map(createPlayer);
  players[1]=applyRepertoire(players[1],adaptSongKey(autumn,aMajor));
  Object.assign(players[1],{output:'both',midiOutput:'out',channel:2});
  Object.assign(players[0],{output:'internal',accompaniment:normalizeAccompaniment({source:1,arp:'up',bass:'root'},0)});
  const packets=[],tones=[],released=[];
  const port={id:'out',state:'connected',send:bytes=>packets.push([...bytes])};
  const midi=new MidiManager();midi.access={outputs:new Map([['out',port]]),inputs:new Map()};
  const performance=new Performance({getPlayers:()=>players,midi,audio:{
    noteOn:(pitch,velocity,slot,key)=>tones.push({pitch,slot,key}),noteOff:(pitch,slot,key)=>released.push(key)
  }});
  const clock=new Sequencer({clock:()=>0,setTimer:()=>0,clearTimer(){},slotCount:12,
    onNoteOn:(lane,n,v,key)=>performance.sequenceNoteOn(lanePlayer(lane),n,v,key,lane%2?'bass':'synth'),
    onNoteOff:(lane,n,key)=>performance.sequenceNoteOff(lanePlayer(lane),n,key)});
  performance.running=true;performance.setSequenceTransport(clock);syncAccompaniment(clock,players);clock.start();
  performance.button(1,0,true);
  assert.deepEqual(tones.filter(t=>t.slot===1).map(t=>t.pitch),[50,57,61,66]);
  assert.deepEqual(packets.filter(([s,,v])=>(s&240)===144&&v>0).map(([,n])=>n),[50,57,61,66]);
  assert.deepEqual(tones.filter(t=>t.slot===0).map(t=>t.pitch),[50,38]);
  assert.deepEqual(clock.state(4).chord,[50,57,61,66]);
  assert.deepEqual(clock.state(5).chord,[50,57,61,66]);
  performance.button(1,0,false);clock.stop();
  assert.equal(performance.active.size,0);
  assert.deepEqual(new Set(released),new Set(tones.map(t=>t.key)));
});
