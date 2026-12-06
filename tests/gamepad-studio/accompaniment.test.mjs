// SPDX-License-Identifier: AGPL-3.0-or-later
import test from 'node:test';
import assert from 'node:assert/strict';
import {Sequencer} from '../../docs/gamepad-studio/sequencer.js';
import {normalizeAccompaniment,syncAccompaniment,lanePlayer} from '../../docs/gamepad-studio/gamepad-accompaniment.js';
import {normalizeDrumPattern,drumsAtStep} from '../../docs/gamepad-studio/drum-pattern.mjs';
import {applyRepertoire,saveSong,applyPersonal} from '../../docs/gamepad-studio/song-presets.js';
import {SONG_REPERTOIRE} from '../../docs/camera/song-repertoire.mjs';
import {createPlayer,sanitizePlayer} from '../../docs/gamepad-studio/core.js';
import {Performance} from '../../docs/gamepad-studio/performance.js';
import {MidiManager} from '../../docs/gamepad-studio/midi.js';
const nihavend=SONG_REPERTOIRE.find(song=>song.id==='kimseye-etmem-sikayet');
const chord=nihavend.chords[2].notes.map(({midi,cents})=>midi+cents/100);
const dummyTime={clock:()=>0,setTimer:()=>0,clearTimer:()=>{}};

test('editable sixteen-step groove keeps silent tracks, skips late beats and never doubles a step on restart',()=>{
  const blank=normalizeDrumPattern({enabled:true,rows:{kick:[]}});
  assert.deepEqual(drumsAtStep(blank,0).map(t=>t.id),['hat']);
  assert.deepEqual(drumsAtStep(blank,4).map(t=>t.id),['snare','hat']);
  let now=0;const steps=[];
  const clock=new Sequencer({...dummyTime,clock:()=>now,onGrid:step=>steps.push(step)});
  clock.setBpm(120);clock.setGridEnabled(true);clock.start();
  now=126;clock.refreshClock();clock.refreshClock();assert.deepEqual(steps,[0,1]);
  now=5970;clock.refreshClock();assert.deepEqual(steps,[0,1]);
  now=6000;clock.refreshClock();assert.deepEqual(steps,[0,1,0]);
  clock.setGridEnabled(false);clock.stop();clock.setGridEnabled(true);clock.start();
  assert.deepEqual(steps,[0,1,0,0]);clock.stop();
});

test('two players independently follow each tuned Nihâvend chord voice; CC64, dry mute, disconnect and drums retain ownership',()=>{
  const hits=[],tones=[],ps=[0,1,2,3].map(createPlayer);
  const msg=[];const port={id:'shared',state:'connected',send(bytes){msg.push([...bytes]);}};
  const midi=new MidiManager();midi.access={outputs:new Map([['shared',port]]),inputs:new Map()};
  const audio={noteOn:(note,v,slot,owner)=>tones.push({note,slot,owner}),noteOff(){},playDrum:(id,v,slot)=>hits.push([id,slot]),releasePrefix(){},setControl(){},panic(){}};
  ps[0]=applyRepertoire(ps[0],nihavend);
  for (let id=0;id<2;id++)Object.assign(ps[id],{
    output:'both',midiOutput:'shared',channel:id+1,
    worldBank:{midi:'voices',members:id===0?[4,5,6]:[7,8,9]},
    accompaniment:normalizeAccompaniment({source:0,dry:false,arp:id===0?'pulse':'off',bass:id===1?'root':'off',drums:{enabled:true}},id),
  });
  const perf=new Performance({audio,midi,getPlayers:()=>ps});perf.running=true;
  const clock=new Sequencer({...dummyTime,slotCount:12,onNoteOn:(lane,n,v,o)=>perf.sequenceNoteOn(lanePlayer(lane),n,v,o,lane%2?'bass':'synth'),
    onNoteOff:(lane,n,o)=>perf.sequenceNoteOff(lanePlayer(lane),n,o),onGrid:step=>{for(const p of ps)for(const hit of drumsAtStep(p.accompaniment?.drums,step))perf.drumStep(p.id,hit);}});
  perf.setSequenceTransport(clock);syncAccompaniment(clock,ps);clock.start();
  perf.button(0,2,true);
  assert.deepEqual(tones.filter(t=>t.slot===0).map(t=>t.note),chord);
  assert.equal(tones.find(t=>t.slot===1).note,43);
  assert.deepEqual(chord.map(n=>Number(((n-Math.round(n))*100).toFixed(2))),[0,-5.66,1.89]);
  assert.deepEqual(hits,[['kick',0],['closedhat',0],['kick',1],['closedhat',1]]);
  const owners=midi.tuning.voices;
  assert.equal(owners.size,2);
  for(const pitch of chord.filter(n=>!Number.isInteger(n))) {
    const voice=[...owners.values()].find(v=>v.note===Math.round(pitch));
    assert.ok(voice);
    const bend=msg.findLast(([status])=>status===0xe0+voice.member-1);
    assert.ok(Math.abs(voice.note + (bend[1]+128*bend[2]-8192)/4096 - pitch)<.00013);
  }
  perf.control(0,'sustain',1,'pedal');
  perf.button(0,2,false);assert.deepEqual(clock.state(7).chord,[]);
  assert.equal(owners.size,2);perf.control(0,'sustain',0,'pedal');assert.equal(owners.size,0);
  perf.stopPlayer(0,true);
  assert.equal(perf.mutedDrums.has(0),true);assert.equal(perf.mutedDrums.has(1),false);
  const before=msg.filter(([s])=>s===0x89).length;
  perf.stopPlayer(1,true);assert.ok(msg.filter(([s])=>s===0x89).length>=before+2);
  assert.equal(perf.active.size,0);perf.running=false;perf.panic();
});

test('saved arrangements preserve the step grid and rebind a self chord source across players',()=>{
  const slot=2, player=createPlayer(slot), settings=normalizeAccompaniment({dry:false,bass:'dub',arp:'down',drums:{enabled:true}},slot);
  settings.drums.rows.lowTom[15]=true;player.accompaniment=settings;
  const memory=new Map(), store={get length(){return memory.size;},key:i=>[...memory.keys()][i],setItem:(k,v)=>memory.set(k,v),getItem:k=>memory.get(k)};
  const saved=saveSong(store,'Nihâvend trio',player);
  const other=applyPersonal(createPlayer(1),saved);
  assert.deepEqual(other.accompaniment,{...settings,source:1});
  assert.deepEqual(sanitizePlayer(JSON.parse(JSON.stringify(player)),2).accompaniment,settings);
});
