// SPDX-License-Identifier: AGPL-3.0-or-later
import test from 'node:test';
import assert from 'node:assert/strict';
import {createPlayer,rolePreset,sanitizePlayer} from '../../docs/gamepad-studio/core.js';
import {applyRepertoire,applyPersonal,songSlots,saveSong,SONG_BUTTONS} from '../../docs/gamepad-studio/song-presets.js';
import {SONG_REPERTOIRE} from '../../docs/camera/song-repertoire.mjs';
import {Performance} from '../../docs/gamepad-studio/performance.js';
import {MidiManager} from '../../docs/gamepad-studio/midi.js';

function hybrid(slot=0){
  return sanitizePlayer({...rolePreset('custom',slot,createPlayer(slot)),
    output:'both',midiOutput:'lead-port'},slot);
}

test('Hybrid role creates eight drum strikes, four directional chords, free helper axes, and melodic main channel',()=>{
  const p=hybrid(0);
  assert.equal(p.role,'pads');
  assert.equal(p.customMode,true);
  assert.equal(p.padPreset,'custom');
  assert.equal(p.channel,1,'changing P1 from drum to hybrid cannot put chords on GM channel 10');
  assert.deepEqual(Array.from({length:8},(_,i)=>p.buttons[i].type),Array(8).fill('drum'));
  assert.ok([6,7].every(i=>p.buttons[i].mode==='oneshot'));
  assert.deepEqual([12,13,14,15].map(i=>p.buttons[i].type),Array(4).fill('chord'));
  assert.deepEqual(songSlots(p),[12,13,14,15]);
  assert.deepEqual([p.axes.lx.action,p.axes.ly.action,p.axes.rx.action,p.axes.ry.action],
    ['pitch','modulation','brightness','expression']);
  assert.equal(p.axes.lx.mode,'spring');
  assert.equal(p.axes.lt.action,'off');
  assert.equal(p.axes.rt.action,'off');
});

test('Hybrid survives save/load and accepts drum, note, chord, helper and alternate CC assignments',()=>{
  const p=hybrid(2);
  p.buttons[0]={type:'note',note:60,mode:'toggle'};
  p.buttons[1]={type:'chord',notes:[60,64,67],mode:'hold'};
  p.buttons[3]={type:'control',action:'sustain',mode:'toggle'};
  p.buttons[6]={type:'drum',drum:'kick',note:36,mode:'oneshot'};
  p.axes.ry={action:'cc:71',invert:true,mode:'keep',sensitivity:1.5};
  const restored=sanitizePlayer(JSON.parse(JSON.stringify(p)),2);
  assert.equal(restored.customMode,true);
  assert.deepEqual(restored.buttons,p.buttons);
  assert.equal(restored.axes.ry.action,'cc:71');
  assert.equal(restored.axes.ry.sensitivity,1.5);
  assert.equal(rolePreset('pads',2,restored).customMode,undefined);
  assert.equal(rolePreset('custom',2,restored).customMode,true);
});

test('Factory song changes only Custom four D-pad pitches; drums, mapping, voice and routing remain',()=>{
  const song=SONG_REPERTOIRE.find(x=>x.id==='baris-manco-donence') ?? SONG_REPERTOIRE.find(x=>x.kind==='song'&&x.chords?.length>=4);
  assert.ok(song,'shared repertoire has at least one playable song');
  const p=hybrid(1);
  p.buttons[0]={type:'drum',drum:'snare',note:40,mode:'oneshot'};
  p.axes.rx={...p.axes.rx,action:'cc:74',mode:'spring'};
  p.channel=6;p.transpose=7;p.kit='electronic';
  p.noteSound='ney';p.chordSound='kanun';
  p.accompaniment={source:1,arp:'up',bass:'root'};
  const before=JSON.parse(JSON.stringify(p));
  const next=applyRepertoire(p,song);
  assert.equal(next.customMode,true);
  assert.equal(next.songId,song.id);
  assert.deepEqual(songSlots(next),[12,13,14,15]);
  for(const key of SONG_BUTTONS.filter(i=>i<8))
    assert.deepEqual(next.buttons[key],before.buttons[key],'non-D-pad binding '+key+' must remain');
  assert.deepEqual(next.axes,before.axes);
  assert.equal(next.midiOutput,before.midiOutput);
  assert.equal(next.channel,before.channel);
  assert.equal(next.transpose,before.transpose);
  assert.equal(next.kit,before.kit);
  assert.equal(next.noteSound,before.noteSound);
  assert.equal(next.chordSound,before.chordSound);
  // Sanitization may expand a legacy shorthand to its canonical rhythm grid.
  assert.deepEqual(next.accompaniment,sanitizePlayer(before,before.id).accompaniment);
  assert.notDeepEqual([12,13,14,15].map(i=>next.buttons[i]),[12,13,14,15].map(i=>before.buttons[i]));
});

test('Loading any personal bank in Hybrid changes D-pad only, even when source was all-drums',()=>{
  const p=hybrid(1),source=createPlayer(0);
  source.role='pads';source.buttons[12]={type:'chord',notes:[62,65,69],mode:'hold'};
  source.buttons[13]={type:'chord',notes:[64,67,71],mode:'hold'};
  source.buttons[14]={type:'chord',notes:[59,63,66],mode:'hold'};
  source.buttons[15]={type:'chord',notes:[60,63,67],mode:'hold'};
  const record={settings:{role:'pads',buttons:source.buttons,axes:source.axes,padPreset:'custom'}};
  const rest=applyPersonal(p,record);
  assert.equal(rest.customMode,true);
  assert.deepEqual(rest.buttons[0],p.buttons[0]);
  assert.deepEqual(rest.axes,p.axes);
  assert.deepEqual(rest.buttons[12].notes,[62,65,69]);
  assert.deepEqual(rest.buttons[15].notes,[60,63,67]);
  // The user's own Custom preset is portable but does not force the next
  // player to switch to Custom unless deliberately loaded outside Custom.
  const stored=sanitizePlayer({...p,buttons:{...p.buttons,12:source.buttons[12]}},p.id);
  assert.equal(stored.buttons[12].notes[0],62);
});

test('Custom drums use GM MIDI channel 10 while four chords use melodic channel and release',()=>{
  const p=hybrid(0);
  p.output='midi';p.worldBank={midi:'nearest'};
  const messages=[],port={id:'lead-port',state:'connected',send(bytes){messages.push([...bytes]);}};
  const midi=new MidiManager();midi.access={outputs:new Map([['lead-port',port]]),inputs:new Map()};
  const audio={noteOn(){},noteOff(){},playDrum(){},releasePrefix(){},setControl(){},panic(){}};
  const perf=new Performance({getPlayers:()=>[p],audio,midi});
  perf.running=true;
  perf.button(0,0,true); // A = physical drum
  perf.button(0,0,false);
  perf.button(0,12,true); // D-pad up = chord
  perf.button(0,12,false);
  perf.panic();
  assert.ok(messages.some(([status,note])=>status===0x99&&note===p.buttons[0].note),
    'drum must attack on GM channel 10');
  assert.ok(messages.some(([status])=>status===0x90),
    'chord must attack on melodic channel 1');
  assert.ok(messages.some(([status])=>status===0x89),
    'drum must release on original channel 10');
});
