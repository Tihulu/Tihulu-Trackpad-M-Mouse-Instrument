// SPDX-License-Identifier: AGPL-3.0-or-later
import test from 'node:test';
import assert from 'node:assert/strict';
import {Sequencer} from '../../docs/gamepad-studio/sequencer.js';
import {normalizeAccompaniment,syncAccompaniment,lanePlayer} from '../../docs/gamepad-studio/gamepad-accompaniment.js';
import {normalizeDrumPattern,drumsAtStep} from '../../docs/gamepad-studio/drum-pattern.mjs';
import {songPage} from '../../docs/camera/song-sets.mjs';
import {songButtons,songSlots,applyRepertoire,saveSong,applyPersonal} from '../../docs/gamepad-studio/song-presets.js';
import {SONG_REPERTOIRE} from '../../docs/camera/song-repertoire.mjs';
import {createPlayer,sanitizePlayer} from '../../docs/gamepad-studio/core.js';
import {Performance} from '../../docs/gamepad-studio/performance.js';
import {MidiManager} from '../../docs/gamepad-studio/midi.js';
const nihavend=SONG_REPERTOIRE.find(song=>song.id==='kimseye-etmem-sikayet');
const chord=nihavend.chords[2].notes.map(({midi,cents})=>midi+cents/100);
// The sustained intervals before G minor each take a single pad.
const gmPad=5;
function nihavendChords(player){
  const p=applyRepertoire(player,nihavend), slots=songSlots(p);
  p.songPage=1;
  p.buttons=songButtons(p,slots,songPage(nihavend,slots.length,1),1);
  assert.deepEqual(p.buttons[gmPad].notes,chord);
  return p;
}
const dummyTime={clock:()=>0,setTimer:()=>0,clearTimer:()=>{}};

test('independent pad voices survive tuned chords, dry mute and live loop replay without changing MIDI or accompaniment',()=>{
  const players=[0,1,2,3].map(createPlayer);
  const p=players[1]=nihavendChords(players[1]);
  p.noteSound='ney';p.chordSound='oud';p.output='internal';
  p.buttons[gmPad].sound='kanun';
  const played=[],released=[],events=[];
  const perf=new Performance({getPlayers:()=>players,midi:{noteOn:()=>assert.fail('unexpected MIDI')},
    audio:{noteOn:(pitch,velocity,slot,key,sound)=>played.push([pitch,sound,key]),noteOff:(pitch,slot,key)=>released.push(key)}});
  perf.looper={noteOn:(_,event)=>events.push(event),noteOff(){}};
  perf.running=true;
  perf.button(1,gmPad,true);
  assert.deepEqual(played.map(([pitch,sound])=>[pitch,sound]),chord.map(pitch=>[pitch,'kanun']));
  p.accompaniment={source:1,dry:false};perf.setDryChord(1);
  assert.deepEqual(released,played.map(row=>row[2]));
  p.accompaniment.dry=true;perf.setDryChord(1);
  assert.deepEqual(played.slice(chord.length),played.slice(0,chord.length));
  perf.button(1,gmPad,false);
  perf.replayGesture('take',events[0]);
  assert.deepEqual(played.slice(-chord.length).map(row=>row[1]),chord.map(()=>'kanun'));
  perf.releaseLoopGesture('take',events[0]);
  perf.inputNote(1,64,100,'keyboard');perf.inputNote(1,64,0,'keyboard');
  assert.equal(played.at(-1)[1],'ney');
  perf.sequenceNoteOn(1,36,90,'low','bass');perf.sequenceNoteOff(1,36,'low');
  assert.equal(played.at(-1)[1],'studio-current');
  assert.deepEqual(released,played.map(row=>row[2]));
  const invalid=sanitizePlayer({...p,noteSound:'unknown',chordSound:'__proto__',buttons:{0:{type:'note',note:60,sound:'bogus'}}},1);
  assert.equal(invalid.noteSound,'grand-piano');assert.equal(invalid.chordSound,'');assert.equal(invalid.buttons[0].sound,undefined);
});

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
  ps[0]=nihavendChords(ps[0]);
  for (let id=0;id<2;id++)Object.assign(ps[id],{
    output:'both',midiOutput:'shared',channel:id+1,
    worldBank:{midi:'voices',members:id===0?[4,5,6]:[7,8,9]},
    accompaniment:normalizeAccompaniment({source:0,dry:false,arp:id===0?'pulse':'off',bass:id===1?'root':'off',drums:{enabled:true}},id),
  });
  const perf=new Performance({audio,midi,getPlayers:()=>ps});perf.running=true;
  const clock=new Sequencer({...dummyTime,slotCount:12,onNoteOn:(lane,n,v,o)=>perf.sequenceNoteOn(lanePlayer(lane),n,v,o,lane%2?'bass':'synth'),
    onNoteOff:(lane,n,o)=>perf.sequenceNoteOff(lanePlayer(lane),n,o),onGrid:step=>{for(const p of ps)for(const hit of drumsAtStep(p.accompaniment?.drums,step))perf.drumStep(p.id,hit);}});
  perf.setSequenceTransport(clock);syncAccompaniment(clock,ps);clock.start();
  perf.button(0,gmPad,true);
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
  perf.button(0,gmPad,false);assert.deepEqual(clock.state(7).chord,[]);
  assert.equal(owners.size,2);perf.control(0,'sustain',0,'pedal');assert.equal(owners.size,0);
  perf.stopPlayer(0,true);
  assert.equal(perf.mutedDrums.has(0),true);assert.equal(perf.mutedDrums.has(1),false);
  const before=msg.filter(([s])=>s===0x89).length;
  perf.stopPlayer(1,true);assert.ok(msg.filter(([s])=>s===0x89).length>=before+2);
  assert.equal(perf.active.size,0);perf.running=false;perf.panic();
});

test('saved arrangements preserve the step grid and rebind a self chord source across players',()=>{
  const slot=2, player=createPlayer(slot), settings=normalizeAccompaniment({dry:false,bass:'dub',arp:'down',drums:{enabled:true}},slot);
  player.transition={smooth:true,toleranceMs:61,retriggerCommon:true};
  settings.drums.rows.lowTom[15]=true;settings.drums=normalizeDrumPattern(settings.drums);player.accompaniment=settings;
  const memory=new Map(), store={get length(){return memory.size;},key:i=>[...memory.keys()][i],setItem:(k,v)=>memory.set(k,v),getItem:k=>memory.get(k)};
  const saved=saveSong(store,'Nihâvend trio',player);
  const other=applyPersonal(createPlayer(1),saved);
  assert.deepEqual(other.accompaniment,{...settings,source:1});
  assert.deepEqual(other.transition,player.transition);
  assert.deepEqual(sanitizePlayer(JSON.parse(JSON.stringify(player)),2).accompaniment,settings);
});

test('a smooth source holds note-triggered drums and two followers through a gap, but releases immediately on stop',()=>{
  const players=[0,1,2,3].map(createPlayer),src=players[1],grid=[],notes=[];
  const c=[60,64,67],dm=[62,65,69];
  src.transition.smooth=true;
  src.buttons[0]={type:'chord',notes:c,mode:'hold'};
  src.buttons[1]={type:'chord',notes:dm,mode:'hold'};
  players[0].accompaniment=normalizeAccompaniment({source:1,arp:'up',bass:'root',drums:{enabled:true,trigger:'notes',latch:false}},0);
  let now=0;
  const perf=new Performance({getPlayers:()=>players,midi:new MidiManager(),audio:{noteOn(){},noteOff(){},releasePrefix(){},panic(){}}});
  const clock=new Sequencer({...dummyTime,slotCount:12,clock:()=>now,onNoteOn:(lane,pitch)=>notes.push([lane,pitch]),
    onGrid:step=>grid.push([step,perf.drumGateOpen(0),perf.sourceChords[1][0]])});
  perf.running=true;perf.setSequenceTransport(clock);syncAccompaniment(clock,players);clock.setBpm(120);clock.start();
  perf.button(1,0,true);
  now=95;perf.button(1,0,false);
  assert.ok(perf.drumGateOpen(0));assert.deepEqual(clock.state(4).chord,c);
  now=108;perf.button(1,1,true);
  assert.deepEqual(perf.sourceChords[1],c);
  now=125;clock.refreshClock();
  assert.deepEqual(clock.state(4).chord,dm);assert.deepEqual(clock.state(5).chord,dm);
  now=250;clock.refreshClock();
  assert.deepEqual(grid,[[0,true,60],[1,true,62],[2,true,62]]);
  assert.deepEqual(notes,[[4,60],[5,36],[4,65],[5,38]]);
  now=260;perf.button(1,1,false);assert.ok(clock.hasTransition(1));
  perf.stopPlayer(1,true);
  assert.equal(clock.hasTransition(1),false);assert.equal(clock.gridEnabled,false);
  assert.deepEqual(clock.state(4).chord,[]);assert.deepEqual(clock.state(5).chord,[]);
  perf.setChordPadLatch(1,true);
  const tap=i=>{perf.button(1,i,true);perf.button(1,i,false);};
  tap(0);now=360;tap(1);assert.ok(clock.hasTransition(1));
  tap(1);assert.equal(clock.hasTransition(1),false);assert.equal(clock.gridEnabled,false);
  tap(0);now=460;tap(1);assert.ok(clock.hasTransition(1));
  perf.panic();now=600;clock.refreshClock();assert.deepEqual(clock.state(4).chord,[]);
  assert.equal(clock.hasTransition(1),false);assert.equal(clock.gridEnabled,false);
});

test('early MIDI replacement lands before the due attack without a second input batch',()=>{
  let now=0;
  const players=[0,1,2,3].map(createPlayer),notes=[];
  players[1].transition.smooth=true;
  const perf=new Performance({getPlayers:()=>players,midi:new MidiManager(),audio:{noteOn(){},noteOff(){},releasePrefix(){}}});
  const clock=new Sequencer({...dummyTime,clock:()=>now,setTimer:fn=>fn,onNoteOn:(_,n)=>notes.push(n)});
  perf.running=true;perf.setSequenceTransport(clock);
  clock.configure(0,{enabled:true,source:1,part:'bass',pattern:'root',rate:'1/16'});
  clock.setBpm(120);clock.start();
  const key=(n,v)=>perf.inputNote(1,n,v,'input:usb:'+n);
  key(60,90);now=4;clock.pendingInputChords.get(1).timer();
  now=95;key(60,0);now=104;key(62,90);key(65,90);key(69,90);
  now=129;clock.refreshClock(); // first USB attack set the clock origin at 4 ms
  assert.deepEqual(notes,[36,38]);assert.deepEqual(clock.state(0).chord,[62,65,69]);
  assert.equal(clock.pendingInputChords.size,0);
  now=225;key(67,90);assert.ok(clock.hasTransition(1));
  perf.clearInputNotes('input:usb:');assert.deepEqual(clock.state(0).chord,[]);assert.equal(clock.hasTransition(1),false);
  now=250;key(60,90);now=254;clock.pendingInputChords.get(1).timer();
  now=270;key(60,0);assert.ok(clock.hasTransition(1));
  perf.clearInputNotes('input:other:');assert.ok(clock.hasTransition(1));
  perf.clearInputNotes('input:usb:');assert.equal(clock.hasTransition(1),false);
  assert.deepEqual(clock.state(0).chord,[]);
});

for(const spacing of [0,1]) test(`smooth USB release keeps the complete harmony across a sixteenth with ${spacing} ms between keys`,()=>{
  const players=[0,1,2,3].map(createPlayer),notes=[],timers=new Set();
  let now=0;
  const advance=target=>{
    while(timers.size){
      const next=[...timers].sort((a,b)=>a.at-b.at)[0];
      if(next.at>target)break;
      timers.delete(next);now=next.at;next.fn();
    }
    now=target;
  };
  players[1].transition.smooth=true;
  const perf=new Performance({getPlayers:()=>players,midi:new MidiManager(),audio:{noteOn(){},noteOff(){}}});
  const clock=new Sequencer({clock:()=>now,onNoteOn:(_,n)=>notes.push([now,n]),
    setTimer:(fn,ms)=>{const timer={fn,at:now+ms};timers.add(timer);return timer;},
    clearTimer:timer=>timers.delete(timer)});
  perf.running=true;perf.setSequenceTransport(clock);
  clock.configure(0,{enabled:true,source:1,part:'bass',pattern:'root',rate:'1/16'});
  clock.setBpm(200);clock.start();
  const play=(pitches,velocity)=>pitches.forEach(n=>perf.inputNote(1,n,velocity,'input:usb:'+n));
  play([60,64,67],90); // first MIDI batch starts at 4 ms, next sixteenth at 79 ms
  [60,64,67].forEach((n,i)=>{advance(35+i*spacing);play([n],0);});
  advance(80);
  assert.deepEqual(notes,[[4,36],[79,36]]);
  assert.deepEqual(clock.state(0).chord,[60,64,67]);
  assert.deepEqual(perf.sourceChords[1],[60,64,67]);
  play([62,65,69],90);advance(154);
  assert.deepEqual(notes,[[4,36],[79,36],[154,38]]);
  assert.deepEqual(clock.state(0).chord,[62,65,69]);
  play([62,65,69],0);advance(204);
  assert.deepEqual(clock.state(0).chord,[]);
  assert.equal(timers.size,0);
});

test('a fully filtered toggle pad leaves the current chord latched and stoppable',()=>{
  for(const smooth of [false,true]){
    const players=[0,1,2,3].map(createPlayer),p=players[1],voices=new Set();
    Object.assign(p,{role:'pads',padPreset:'custom',output:'internal',noteRange:{low:60,high:70}});
    p.transition.smooth=smooth;
    p.buttons[0]={type:'chord',notes:[60,64,67],mode:'toggle'};
    p.buttons[1]={type:'chord',notes:[72,76,79],mode:'toggle'};
    const perf=new Performance({getPlayers:()=>players,midi:new MidiManager(),audio:{
      noteOn:n=>voices.add(n),noteOff:n=>voices.delete(n)
    }});
    const clock=new Sequencer(dummyTime);
    perf.running=true;perf.setSequenceTransport(clock);
    clock.configure(0,{enabled:true,source:1,part:'bass',pattern:'root'});clock.start();
    const tap=i=>{perf.button(1,i,true);perf.button(1,i,false);};
    tap(0);tap(1);
    assert.equal(perf.isPadLatched(1,0),true);
    assert.deepEqual([...voices],[60,64,67]);
    assert.deepEqual(clock.state(0).chord,[60,64,67]);
    tap(0);
    assert.equal(voices.size,0);assert.deepEqual(clock.state(0).chord,[]);
  }
});

test('chord latch can tie or re-strike common notes on local and MIDI outputs without stealing another owner',()=>{
  const players=[0,1,2,3].map(createPlayer),p=players[1],events=[],wire=[],voices=new Set();
  Object.assign(p,{role:'pads',padPreset:'custom',output:'both',midiOutput:'qa',channel:2});
  p.buttons[0]={type:'chord',notes:[60,64,67],mode:'toggle'};
  p.buttons[1]={type:'chord',notes:[57,60,64],mode:'toggle'};
  assert.equal(p.transition.retriggerCommon,false);
  assert.equal(sanitizePlayer({...p,transition:undefined},1).transition.retriggerCommon,true,'legacy saved latch keeps its old attack');
  const midi=new MidiManager();
  midi.access={outputs:new Map([['qa',{id:'qa',state:'connected',send:([s,n])=>wire.push([s,n])}]]),inputs:new Map()};
  const perf=new Performance({getPlayers:()=>players,midi,audio:{
    noteOn:(n,_,slot,key)=>{voices.add(key);events.push(n);},noteOff:(n,slot,key)=>{assert.ok(voices.delete(key));events.push(-n);}
  }});
  perf.running=true;
  let pointer=0;
  const tap=i=>{
    const source='pointer:'+(++pointer);
    events.length=wire.length=0;
    perf.button(1,i,true,1,source);perf.button(1,i,false,1,source);
  };
  tap(0);tap(1);
  assert.deepEqual(events,[-67,57]);assert.deepEqual(wire,[[0x81,67],[0x91,57]]);
  p.transition.retriggerCommon=true;
  tap(0);
  assert.deepEqual(events,[-57,-60,-64,60,64,67]);
  assert.deepEqual(wire,[[0x81,57],[0x81,60],[0x81,64],[0x91,60],[0x91,64],[0x91,67]]);
  midi.noteOn('qa',2,60,100,'p2:other');
  tap(1);assert.ok(wire.every(([,n])=>n!==60));
  tap(1);assert.equal(voices.size,0);assert.ok(wire.every(([,n])=>n!==60));
  midi.noteOff('qa',2,60,'p2:other');assert.deepEqual(wire.at(-1),[0x81,60]);
});

test('note-triggered grid follows the chosen player, USB input and replay, while latch reset is scoped',()=>{
  const ps=[0,1,2,3].map(createPlayer), hits=[];
  for(const p of ps) p.accompaniment=normalizeAccompaniment({source:p.id,drums:{enabled:false}},p.id);
  ps[0].accompaniment=normalizeAccompaniment({source:1,drums:{enabled:true,trigger:'notes',latch:true}},0);
  ps[2].accompaniment=normalizeAccompaniment({source:2,drums:{enabled:true,trigger:'notes'}},2);
  const audio={noteOn(){},noteOff(){},releasePrefix(){},setControl(){},panic(){}};
  const perf=new Performance({audio,midi:new MidiManager(),getPlayers:()=>ps});perf.running=true;
  const clock=new Sequencer({...dummyTime,slotCount:12,onGrid:step=>hits.push([step,...ps.filter(p=>perf.drumGateOpen(p.id)).map(p=>p.id)])});
  perf.setSequenceTransport(clock);syncAccompaniment(clock,ps);clock.start();
  assert.deepEqual(hits,[]);
  perf.inputNote(2,67,85,'usb-1');assert.deepEqual(hits,[[0,2]]);
  perf.inputNote(2,70,85,'usb-2');perf.inputNote(2,67,0,'usb-1');
  assert.equal(perf.drumGateOpen(2),true);perf.inputNote(2,70,0,'usb-2');
  assert.equal(clock.gridEnabled,false);
  const chord={slot:1,isChord:true,notes:nihavend.chords[2].notes.map(v=>v.midi+v.cents/100),velocity:95};
  perf.replayGesture('take-a',chord);assert.deepEqual(hits.at(-1),[0,0]);perf.releaseLoopGesture('take-a',chord);
  assert.equal(perf.drumGateOpen(0),true);assert.equal(perf.drumGateOpen(2),false);
  perf.releaseLoopVoices();
  assert.equal(clock.gridEnabled,false,'Stop loop clears a latch acquired by replay');
  perf.inputNote(1,67,85,'manual');perf.inputNote(1,67,0,'manual');
  perf.replayGesture('take-b',chord);perf.releaseLoopGesture('take-b',chord);
  perf.releaseLoopVoices();
  assert.equal(clock.gridEnabled,true,'a separately latched live part continues');
  const keep=ps[0].accompaniment;ps[0].accompaniment=normalizeAccompaniment({...keep,drums:{...keep.drums,latch:false}},0);
  perf.setDrumGate(0,keep);syncAccompaniment(clock,ps,perf.anyDrumGateOpen());
  assert.equal(clock.gridEnabled,false);
  ps[0].accompaniment=keep;
  perf.inputNote(1,67,85,'usb-1');perf.inputNote(1,67,0,'usb-1');
  perf.inputNote(2,63,85,'other');perf.resetDrumSource(1);assert.equal(perf.drumGateOpen(0),false);assert.equal(perf.drumGateOpen(2),true);
  perf.stopPlayer(1,true);assert.equal(perf.drumGateOpen(2),true);perf.panic();assert.equal(clock.gridEnabled,false);
});

test('a MIDI chord replacement at a due tick never sounds a partially released chord',()=>{
  const players=[0,1,2,3].map(createPlayer), notes=[], monitors=[],timers=new Set();
  let now=0;
  const perf=new Performance({getPlayers:()=>players,midi:new MidiManager(),
    audio:{noteOn:n=>monitors.push(n),noteOff(){},releasePrefix(){},panic(){}}});
  const clock=new Sequencer({clock:()=>now,setTimer:(fn,ms)=>{
    const timer={at:now+ms,fn};timers.add(timer);return timer;
  },clearTimer:t=>timers.delete(t),onNoteOn:(slot,pitch)=>notes.push([slot,pitch])});
  const runDue=()=>{
    for (const t of [...timers].sort((a,b)=>a.at-b.at)) if (t.at<=now && timers.delete(t)) t.fn();
  };
  perf.running=true;perf.setSequenceTransport(clock);
  clock.configure(0,{enabled:true,source:3,part:'bass',pattern:'root',rate:'1/16'});
  clock.configure(1,{enabled:true,source:3,part:'synth',pattern:'up',rate:'1/16'});
  clock.configure(2,{enabled:true,source:2,part:'bass',pattern:'root',rate:'1/16'});
  clock.setBpm(200);clock.start();clock.setChord(2,[59]);
  const key=(n,v)=>perf.inputNote(3,n,v,'input:4:'+n);
  [60,64,67].forEach(n=>key(n,90));assert.deepEqual(monitors,[60,64,67]);
  now=4;runDue();assert.deepEqual(notes,[[2,47],[0,36],[1,60]]);
  notes.length=0;
  now=75;key(60,0);runDue(); // Other player's downbeat falls inside this MIDI burst.
  now=76;key(64,0);now=77;key(67,0);key(62,90);key(65,90);now=78;key(69,90);
  now=79;runDue();
  assert.deepEqual(notes,[[2,47],[0,38],[1,65]]);
  assert.deepEqual(clock.state(0).chord,[62,65,69]);
  now=150;key(62,0);perf.clearInputNotes('input:4:');runDue();
  now=158;runDue();assert.deepEqual(clock.state(0).chord,[]);
  assert.equal(notes.filter(([slot])=>slot<2).length,2,'disconnect cancelled pending input');
  key(72,95);perf.panic();now=170;runDue();
  assert.deepEqual(clock.state(0).chord,[],'panic cancelled the pending attack');
});

test('one chord per player latches across keyboard and controller, with independent held notes and sustain',()=>{
  const players=[0,1,2,3].map(createPlayer);
  for (const p of players) {
    p.buttons[0]={type:'chord',notes:[55,57.9433962264151,62.0188679245283],mode:'toggle'};
    p.buttons[1]={type:'chord',notes:[62,65,69],mode:'toggle'};
    p.buttons[2]={type:'chord',notes:[72,76],mode:'hold'};
    p.buttons[3]={type:'control',action:'sustain',mode:'toggle'};
  }
  const audio={noteOn(){},noteOff(){},setControl(){},releasePrefix(){},panic(){}};
  const perf=new Performance({audio,midi:new MidiManager(),getPlayers:()=>players});
  perf.running=true;
  const tap=(slot,i,via)=>{perf.button(slot,i,true,1,via);perf.button(slot,i,false,1,via);};
  tap(1,0,'gamepad');tap(0,0,'keyboard');perf.button(0,2,true,1,'gamepad');tap(0,3,'gamepad');
  tap(0,1,'gamepad');
  assert.equal(perf.isPadLatched(0,0),false);assert.equal(perf.isPadLatched(0,1),true);
  assert.equal(perf.isPadLatched(1,0),true);assert.ok(perf.active.has('p0:gamepad:2'));assert.equal(perf.controlButtons.size,1);
  tap(0,1,'keyboard');
  assert.equal(perf.isPadLatched(0,1),false);
  tap(0,0,'keyboard');perf.releaseBindings(0,[0,1]);
  assert.equal(perf.isPadLatched(0,0),false);assert.equal(perf.isPadLatched(1,0),true);
  assert.ok(perf.active.has('p0:gamepad:2'));assert.equal(perf.controlButtons.size,1);
  perf.releaseBindings(0,[2,3]);assert.equal(perf.controlButtons.size,0);assert.equal(perf.active.has('p0:gamepad:2'),false);
  perf.panic();
});

test('a source pad feeds two sequencers after release, independently of its dry voice and other players',()=>{
  const players=[0,1,2,3].map(createPlayer),audible=new Set();
  const studio=new Performance({getPlayers:()=>players,midi:new MidiManager(),audio:{
    noteOn:(_n,_v,_slot,key)=>audible.add(key),noteOff:(_n,_slot,key)=>audible.delete(key),
    releasePrefix(){},setControl(){},panic(){},
  }});
  studio.running=true;
  const clock=new Sequencer(dummyTime);studio.setSequenceTransport(clock);
  clock.configure(0,{enabled:true,source:2,part:'bass',pattern:'root'});
  clock.configure(1,{enabled:true,source:2,part:'synth',pattern:'up'});
  clock.configure(3,{enabled:true,source:3,part:'bass',pattern:'root'});
  const notes=[55,57.9433962264151,62.0188679245283];
  players[2].buttons[0]={type:'chord',mode:'hold',notes};
  players[2].buttons[1]={type:'chord',mode:'hold',notes:[62,65,69]};
  players[3].buttons[0]={type:'chord',mode:'hold',notes:[71,74,78]};
  clock.start();studio.setChordPadLatch(2,true);studio.setChordPadLatch(3,true);
  const tap=(slot,i,source)=>{studio.button(slot,i,true,1,source);studio.button(slot,i,false,1,source);};
  tap(2,0,'gamepad');tap(3,0,'keyboard');
  assert.deepEqual(clock.state(0).chord,notes);assert.deepEqual(clock.state(1).chord,notes);
  assert.equal(audible.size,0,'dry voices obey the pad gate');
  studio.releaseGamepad(2,{keepLatchedNotes:true});assert.deepEqual(clock.state(0).chord,notes);
  tap(2,1,'keyboard');assert.deepEqual(clock.state(1).chord,[62,65,69]);
  tap(2,1,'accessible');assert.deepEqual(clock.state(1).chord,[]);
  tap(2,0,'gamepad');studio.releaseBindings(2,[0,1]);assert.deepEqual(clock.state(0).chord,[]);
  tap(2,0,'gamepad');studio.releaseGamepad(2);assert.deepEqual(clock.state(0).chord,[]);
  assert.deepEqual(clock.state(3).chord,[71,74,78],'disconnect scoped to original input player');
  studio.setChordPadLatch(3,false);assert.deepEqual(clock.state(3).chord,[]);
  studio.setChordPadLatch(3,true);tap(3,0,'keyboard');studio.panic();
  assert.equal(studio.latchedPads.size,0);assert.deepEqual(clock.state(3).chord,[]);
});
