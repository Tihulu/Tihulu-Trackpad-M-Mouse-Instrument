// SPDX-License-Identifier: AGPL-3.0-or-later
import test from 'node:test';
import assert from 'node:assert/strict';
import {Sequencer} from '../../docs/gamepad-studio/sequencer.js';
import {Performance} from '../../docs/gamepad-studio/performance.js';
import {createPlayer} from '../../docs/gamepad-studio/core.js';
import {applyRepertoire,songSlots,songButtons} from '../../docs/gamepad-studio/song-presets.js';
import {normalizeAccompaniment,syncAccompaniment,lanePlayer} from '../../docs/gamepad-studio/gamepad-accompaniment.js';
import {drumsAtStep} from '../../docs/gamepad-studio/drum-pattern.mjs';
import {SONG_REPERTOIRE} from '../../docs/camera/song-repertoire.mjs';
import {readOrder,pageChords} from '../../docs/camera/song-order.mjs';
import {customTransport} from '../../docs/camera/custom-sets.mjs';

const song=SONG_REPERTOIRE.find(item=>item.id==='daft-punk-veridis-quo');
function rig(smooth=false){
  let now=0,serial=0;
  const timers=new Map(),notes=new Map(),hits=[],kicks=[];
  const players=[0,1,2,3].map(createPlayer);
  players[3]=applyRepertoire(players[3],song);
  for(const [i,p] of players.entries()){
    p.output='midi';p.channel=i+1;p.midiOutput='virtual';
    p.accompaniment=normalizeAccompaniment({source:3,arp:i===1?'synthwave':'off',bass:i===2?'groove':'off',
      drums:{trigger:'notes',enabled:i===3,style:'house'}},i);
  }
  players[3].transition={smooth,toleranceMs:120,retriggerCommon:true};
  const perf=new Performance({getPlayers:()=>players,audio:{},midi:{
    noteOn:(_,channel,n,velocity,key)=>{
      assert.ok(!notes.has(key),'overlapping '+key);
      notes.set(key,n);hits.push({now,channel,n});
    },
    noteOff:(_,channel,n,key)=>{assert.equal(notes.get(key),n);notes.delete(key);}
  }});
  const seq=new Sequencer({
    clock:()=>now,slotCount:12,
    setTimer(fn,ms){timers.set(++serial,{at:now+ms,fn});return serial;},
    clearTimer(id){timers.delete(id);},
    onNoteOn:(lane,n,v,owner)=>perf.sequenceNoteOn(lanePlayer(lane),n,v,owner,lane%2?'bass':'synth'),
    onNoteOff:(lane,n,owner)=>perf.sequenceNoteOff(lanePlayer(lane),n,owner),
    onGrid:step=>{
      assert.ok(perf.drumGateOpen(3));
      if(drumsAtStep(players[3].accompaniment.drums,step).some(hit=>hit.id==='kick'))kicks.push(now);
    },
  });
  function run(until){
    while(timers.size){
      const [id,event]=[...timers].sort((a,b)=>a[1].at-b[1].at)[0];
      if(event.at>until)break;
      assert.ok(serial<8000,'runaway clock');
      timers.delete(id);now=event.at;event.fn();
    }
    now=until;
  }
  perf.running=true;
  perf.setSequenceTransport(seq);
  seq.setBpm(song.bpm);syncAccompaniment(seq,players);seq.start();
  return {players,seq,perf,run,hits,kicks,timers,notes};
}

for(const smooth of [false,true])test('Gamepad Veridis Quo advances five pages on one clock for three players, smooth '+smooth,()=>{
  const {players,seq,perf,run,hits,kicks,timers,notes}=rig(smooth);
  const src=players[3],slots=songSlots(src),order=readOrder(song,slots.length);
  const beat=60000/song.bpm;
  const score=seq.scoreClock();
  let index=0,last=null;
  function stop(){score.cancel();perf.songButton(3,last,false,true);}
  score.play(()=>{
    if(index===order.rows.length)return null;
    const n=index++,button=slots[n%slots.length];
    return {beats:order.rows[n][1],play(){
      if(last!==null)perf.songButton(3,last,false,false);
      if(n && n%slots.length===0){
        perf.releaseBindings(3,slots,{keepHeld:true,continuing:true});
        src.buttons=songButtons(src,slots,pageChords(order,slots.length,n/slots.length),n/slots.length);
      }
      perf.songButton(3,button,true);
      last=button;
    }};
  },stop);
  run(200);
  // The fourth player can hold a live note across automatic page turns.
  players[0].role='pads';
  players[0].buttons[0]={type:'note',mode:'hold',note:77};
  perf.button(0,0,true);
  run(192*beat+50);
  assert.equal(index,60);
  const byChannel=id=>hits.filter(hit=>hit.channel===id);
  assert.equal(byChannel(2).length,384);
  assert.equal(byChannel(3).length,288);
  assert.equal(kicks.length,192);
  const arp=byChannel(2);
  assert.deepEqual(arp.slice(0,17).map(hit=>hit.n),[50,62,57,62,50,65,62,62,43,59,55,55,43,62,59,55,45]);
  arp.forEach(({now},i)=>assert.ok(Math.abs(now-i*beat/2)<1.01));
  kicks.forEach((at,i)=>assert.equal(at,arp[2*i].now));
  let beats=0;
  const chords=byChannel(4);
  for(const [id,count] of order.rows){
    const chord=order.palette[id].notes;
    const played=chords.splice(0,chord.length);
    assert.deepEqual(played.map(e=>e.n),chord.map(n=>n.midi));
    assert.ok(played.every(e=>e.now===kicks[beats]));
    beats+=count;
  }
  assert.equal(chords.length,0);
  assert.deepEqual([...notes.values()],[77]);
  perf.button(0,0,false);
  assert.equal(notes.size,0);
  assert.equal(seq.scores.size+timers.size,0);
});

test('a Gamepad custom score follows tempo edits and skips elapsed chords on a stalled tab',()=>{
  const {seq,perf,hits,run,timers,notes}=rig(true);
  seq.setBpm(120);
  const transport=customTransport({
    scoreClock:seq.scoreClock(),loop:()=>true,position(){},finish(){},
    onPlay:step=>perf.customSetChord(3,step),onRelease:continuing=>perf.customSetChord(3,null,continuing)
  });
  transport.play([{steps:[{notes:[61,64],beats:2},{notes:[67,71],beats:2}]}],[0]);
  run(500);
  seq.setBpm(60);
  run(1510);
  assert.deepEqual(hits.filter(hit=>hit.channel===4).map(hit=>[hit.now,hit.n]),[[0,61],[0,64],[1500,67],[1500,71]]);
  // A suspension postpones a single existing wake; do not replay past bars.
  for(const timer of timers.values())timer.at=8000;
  run(8000);
  assert.deepEqual(hits.filter(hit=>hit.channel===4 && hit.now===8000).map(hit=>hit.n),[61,64]);
  transport.stop();
  assert.equal(seq.scores.size+timers.size+notes.size,0);
});
