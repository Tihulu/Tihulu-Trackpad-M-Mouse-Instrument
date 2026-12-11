// SPDX-License-Identifier: AGPL-3.0-or-later
import test from 'node:test';
import assert from 'node:assert/strict';
import {ComputerSequencer,validSequenceCommand} from '../../docs/mobile-studio/computer-sequencer.js';
import {ScoreSender} from '../../docs/mobile-studio/score-sender.js';
import {MusicEngine} from '../../docs/mobile-studio/music.js';
import {customTransport} from '../../docs/camera/custom-sets.mjs';
import {normalizeMeter} from '../../docs/camera/meter.mjs';
import {normalizeDrumPattern} from '../../docs/mobile-studio/drum-pattern.mjs';
import {SONG_REPERTOIRE} from '../../docs/mobile-studio/pad-library.js';
import {readOrder} from '../../docs/camera/song-sets.mjs';

function setup() {
  let time=0,id=0;
  const timers=new Map(),wire=[],changes=[];
  const sequencer=new ComputerSequencer({
    deliver:([status,note,velocity],group)=>wire.push({time,status,note,velocity,group}),
    onChange:active=>changes.push(active),
    clock:{
      clock:()=>time,
      setTimer(fn,ms){ timers.set(++id,{at:time+ms,fn}); return id; },
      clearTimer(key){ timers.delete(key); },
    },
  });
  function run(end,stall=false) {
    if (stall) time=end;
    while (timers.size) {
      const [key,task]=[...timers].sort((a,b)=>a[1].at-b[1].at)[0];
      if (task.at>end) break;
      assert.ok(id<10000,'runaway score');
      timers.delete(key);
      time=Math.max(time,task.at);
      task.fn();
    }
    time=end;
  }
  function checkReleased() {
    const active=new Set();
    for (const {status,note,velocity,group} of wire) {
      const key=[status&15,note,group].join(':');
      if ((status&240)===0x90 && velocity) {
        assert.ok(!active.has(key),'double attack '+key);
        active.add(key);
      } else {
        assert.equal(status&240,0x80);
        assert.ok(active.delete(key),'extra release '+key);
      }
    }
    assert.equal(active.size,0);
    assert.equal(timers.size,0);
    assert.equal(sequencer.active,false);
  }
  return {sequencer,wire,run,checkReleased,changes,clock:sequencer.clock};
}

function start(overrides={}) {
  return {type:'start',group:0,id:1,bpm:120,meter:normalizeMeter('4/4'),loop:false,
    routes:{chords:1,arp:2,bass:3,drums:10},directChords:true,
    transition:{smooth:true,toleranceMs:120,retriggerCommon:false},
    sequences:{arp:{enabled:true,pattern:'synthwave',rate:'1/8'},bass:{enabled:true,pattern:'groove',rate:'1/8'}},
    drumPattern:normalizeDrumPattern({enabled:true,style:'house',trigger:'continuous'}),
    steps:[{notes:[60,64,67],beats:2},{notes:[62,65,69],beats:2}],...overrides};
}
const stop=(group=0,id=1)=>({type:'stop',group,id});

test('one Veridis Quo start delivers all 60 chords, arpeggio, groove and house kit at 107 BPM with no phone packets',()=>{
  const {sequencer,wire,run,changes,checkReleased}=setup();
  const song=SONG_REPERTOIRE.find(song=>song.id==='daft-punk-veridis-quo');
  const {palette,rows}=readOrder(song,16);
  const steps=rows.map(([i,beats])=>({beats,notes:palette[i].notes.map(n=>n.midi+n.cents/100)}));
  const beat=60000/song.bpm;
  assert.equal(steps.length,60);
  assert.equal(sequencer.receive(start({steps,bpm:song.bpm})),true);
  run(Math.ceil(192*beat)+100);
  const attacks=status=>wire.filter(event=>event.status===status);
  assert.deepEqual(attacks(0x90).map(event=>event.note),steps.flatMap(step=>step.notes));
  const arp=attacks(0x91),bass=attacks(0x92),kick=attacks(0x99).filter(event=>event.note===36);
  assert.equal(arp.length,384);
  assert.equal(bass.length,288);
  assert.equal(kick.length,192);
  arp.forEach(({time},i)=>assert.ok(Math.abs(time-i*beat/2)<1.001));
  kick.forEach(({time},i)=>assert.equal(time,arp[i*2].time));
  assert.deepEqual(changes,[true,false]);
  checkReleased();
});

test('startAt begins on the requested step, then wraps to the first step. Live tempo and loop edits preserve the phase',()=>{
  const {sequencer,wire,run,checkReleased}=setup();
  const command=start({startAt:1,loop:true});
  sequencer.receive(command);
  run(375);
  const {startAt,steps,...settings}=command;
  assert.equal(sequencer.receive({...settings,type:'settings',bpm:60}),true);
  run(1625);
  assert.deepEqual(wire.filter(e=>e.status===0x90).map(e=>[e.time,e.note]),
    [[0,62],[0,65],[0,69],[1625,60],[1625,64],[1625,67]]);
  assert.deepEqual(wire.filter(e=>e.status===0x91).map(e=>e.time),[0,250,625,1125,1625]);
  assert.equal(sequencer.receive({...settings,type:'settings',bpm:60,loop:false}),true);
  run(5625);
  checkReleased();
});

test('the two banks release independently and ignore old stop/settings for a replaced score',()=>{
  const {sequencer,wire,run,checkReleased}=setup();
  sequencer.receive(start({loop:true}));
  run(50);
  sequencer.receive(start({group:1,loop:true}));
  assert.equal(sequencer.receive(start({id:2,loop:true})),true);
  assert.equal(sequencer.receive(stop(0,1)),false);
  assert.equal(sequencer.receive(start({type:'settings',id:1,directChords:false})),false);
  assert.equal(sequencer.receive(start({id:1})),false);
  assert.equal(sequencer.receive(stop(1)),true);
  const count=wire.length;
  run(6000);
  assert.ok(wire.length>count);
  assert.ok(wire.slice(count).every(e=>e.group===0));
  sequencer.stopAll();
  sequencer.stopAll();
  checkReleased();
});

test('9/8 score honors part routes, range, custom gates and a muted drum row',()=>{
  const {sequencer,wire,run,checkReleased}=setup();
  const meter=normalizeMeter('9/8');
  const command=start({meter,
    routes:{chords:6,arp:7,bass:0,drums:10},
    noteRanges:{chords:{low:60,high:65}},
    steps:[{notes:[59.9,64.7,67],beats:4.5},{notes:[62,69],beats:4.5}],
    drumPattern:normalizeDrumPattern({meter,style:'house',enabled:true,muted:{kick:true}}),
  });
  command.sequences.arp.gate=.5;
  assert.ok(sequencer.receive(command));
  run(4500);
  assert.deepEqual(wire.filter(e=>e.status===0x95).map(e=>e.note),[65,62]);
  assert.equal(wire.some(e=>e.status===0x92),false);
  assert.equal(wire.find(e=>e.status===0x86).time,125);
  assert.equal(wire.filter(e=>e.status===0x96)[9].time,2250);
  assert.ok(wire.some(e=>e.status===0x99));
  assert.equal(wire.some(e=>e.status===0x99 && e.note===36),false);
  checkReleased();
});

test('a delayed computer timer skips missed steps without a burst and changing routes releases the old notes',()=>{
  const {sequencer,run,wire,checkReleased}=setup();
  const command=start({loop:true,routes:{chords:1,arp:0,bass:0,drums:0}});
  sequencer.receive(command);
  run(3010,true);
  assert.deepEqual(wire.filter(e=>e.status===0x90).map(e=>e.note),[60,64,67,62,65,69]);
  assert.equal(sequencer.receive({...command,type:'settings',routes:{...command.routes,chords:4}}),true);
  assert.deepEqual(wire.filter(e=>e.status===0x93).map(e=>e.note),[62,65,69]);
  sequencer.receive(stop());
  checkReleased();
});

test('invalid musical input fails preflight and cannot leave the current score sounding',()=>{
  const {sequencer,checkReleased}=setup();
  sequencer.receive(start({loop:true}));
  for (const malformed of [null,{},start({id:0}),start({group:2}),start({type:'bytes'}),start({bpm:Infinity}),
    start({bpm:0}),start({meter:{numerator:9,denominator:8,groups:[40]}}),start({routes:{chords:20}}),
    start({startAt:2}),start({transition:null}),start({sequences:{}}),start({noteRanges:{arp:{low:80,high:40}}}),
    start({drumPattern:{enabled:true,rows:{kick:[false]}}}),start({steps:Array(2049).fill({notes:[60],beats:1})}),
    start({steps:[{notes:[60],beats:0}]}),start({steps:[{notes:[NaN],beats:1}]}),
    start({steps:[{notes:Array(17).fill(60),beats:2}]})]) assert.equal(validSequenceCommand(malformed),false);
  assert.equal(sequencer.receive(start({type:'settings',bpm:NaN})),false);
  checkReleased();
});

function pair({canSequence=true,fail='',tuned=false,group=0,prepare=()=>true}={}) {
  const computer=setup(),messages=[],phoneWire=[],local=[];
  const engine=new MusicEngine({clock:computer.clock,audio:{
    stopPlayer(){},setControl(){},noteOff(){},panic(){},noteOn(note){local.push(note);},
  }});
  engine.setPeerOutput(([status,note,velocity],time)=>phoneWire.push({status,note,velocity,time}));
  for (const part of ['chords','arp','bass','drums']) {
    const route=part==='chords'?{mode:'both',tuned,members:'5-8'}:{mode:'midi'};
    assert.ok(engine.setRoute(part,{...route,output:'peer-midi'}));
  }
  engine.setTempo(120);
  engine.setSequence('arp',{enabled:true,pattern:'up'},group);
  engine.setSequence('bass',{enabled:true,pattern:'root'},group);
  engine.setDrumPattern(group,{style:'house',enabled:true,trigger:'notes'});
  engine.running=true;
  engine.seq.start();
  const sender=new ScoreSender(engine,{
    canSequence,
    sendSequence(command) {
      messages.push(command.type);
      if (fail===command.type) return false;
      computer.sequencer.receive(JSON.parse(JSON.stringify(command)));
      return true;
    },
  });
  const control=customTransport({
    scoreClock:sender.clock(group,'auto',prepare),loop:()=>true,
    position(){},finish(){},
    onPlay:step=>engine.chordOn('auto',step.notes,100,group),
    onRelease:continuing=>engine.chordOff('auto',continuing,true),
  });
  control.play([{steps:[{notes:[60.2,64,67],beats:2},{notes:[62,65,69],beats:2}]}],[0]);
  function finish() {
    control.stop();
    engine.panic();
    computer.checkReleased();
    assert.equal(sender.sessions.size,0);
    assert.equal(sender.fallback.size,0);
    assert.deepEqual(engine.computerOwners,[null,null]);
  }
  return {...computer,engine,sender,messages,phoneWire,local,finish};
}

test('paired custom sets keep local sound, send live strikes and transmit settings only on change',()=>{
  const {engine,sender,messages,phoneWire,local,wire,run,finish}=pair({group:1});
  run(375);
  engine.setTempo(60);
  engine.setSequence('bass',{enabled:false},1);
  sender.sync();
  sender.sync();
  run(1625);
  assert.deepEqual(messages,['start','settings']);
  assert.deepEqual(local,[60.2,64,67,62,65,69]);
  assert.deepEqual(wire.filter(e=>e.status===0x90).map(e=>e.note),[60,64,67,62,65,69]);
  assert.ok(wire.every(e=>e.group===1));
  assert.deepEqual(wire.filter(e=>e.status===0x92).map(e=>e.time),[0,250]);
  assert.deepEqual(phoneWire,[]);
  engine.drum('snare',100,'live',1);
  run(1800);
  assert.deepEqual(phoneWire.map(e=>e.status),[0x99,0x89]);
  finish();
  assert.deepEqual(messages,['start','settings','stop']);
});

test('legacy peer, refused transfer and tuned member channels keep automatic MIDI on the phone',()=>{
  for (const options of [{canSequence:false},{fail:'start'},{tuned:true}]) {
    const {messages,phoneWire,wire,run,finish}=pair(options);
    run(1100);
    assert.deepEqual(messages,options.fail?['start']:[]);
    assert.deepEqual(wire,[]);
    assert.deepEqual(phoneWire.filter(e=>e.status===0x91).map(e=>e.time),[0,250,500,750,1000]);
    if (options.tuned) assert.ok(phoneWire.some(e=>e.status===0xe4 && e.velocity!==64));
    finish();
  }
});

test('a rejected settings update cancels the computer and gives the next score attack back to the phone',()=>{
  const {messages,phoneWire,wire,run,finish,sender,engine,sequencer}=pair({fail:'settings'});
  run(125);
  engine.setSequence('arp',{pattern:'down'});
  sender.sync();
  assert.deepEqual(messages,['start','settings','stop']);
  assert.equal(sequencer.active,false);
  const count=wire.length;
  run(1100);
  assert.equal(wire.length,count);
  assert.deepEqual(phoneWire.filter(e=>e.status===0x90).map(e=>e.note),[62,65,69]);
  finish();
});

test('cancelling a pending audio unlock never transfers a score',async()=>{
  let unlock;
  const waiting=new Promise(resolve=>{unlock=resolve;});
  const {messages,wire,finish}=pair({prepare:()=>waiting});
  finish();
  unlock(true);
  await waiting;
  assert.deepEqual(messages,[]);
  assert.deepEqual(wire,[]);
});
