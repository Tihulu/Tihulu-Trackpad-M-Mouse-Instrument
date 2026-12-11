import test from 'node:test';
import assert from 'node:assert/strict';
import {MusicEngine, DRUM_NOTES, DEFAULT_CHANNELS, PATTERNS} from '../../docs/mobile-studio/music.js';

import {SONG_REPERTOIRE,songBank} from '../../docs/mobile-studio/pad-library.js';
import {normalizeDrumPattern} from '../../docs/mobile-studio/drum-pattern.mjs';

function fakeClock() {
  let time = 0, nextId = 0;
  const tasks = new Map();
  const clock = {
    clock: () => time,
    setTimer(fn, ms) { tasks.set(++nextId, {at: time + ms, fn}); return nextId; },
    clearTimer(id) { tasks.delete(id); },
  };
  function advance(ms) {
    const end = time + ms;
    while (tasks.size) {
      const [id, task] = [...tasks].sort((a, b) => a[1].at - b[1].at)[0];
      if (task.at > end) break;
      tasks.delete(id); time = task.at; task.fn();
    }
    time = end;
  }
  return {clock, advance};
}

function setup(t, options = {}) {
  const wire = [], local = [], steps = [], ports = [], input = [];
  const {clock, advance} = fakeClock();
  const audio = {start: async () => true};
  for (const method of ['setControl','setMaster','setMixLevel','stopPlayer','noteOn','noteOff','glideAir','glideNote','setNoteVibrato','playDrum','panic']) {
    audio[method] = (...args) => local.push([method, ...args]);
  }
  const engine = new MusicEngine({audio, clock, onStep: (...data) => steps.push(data),
    onPorts: list => ports.push(list), onInput: event => input.push(event), ...options});
  engine.setPeerOutput(bytes => wire.push([...bytes]));
  const route = (...parts) => parts.forEach(part => engine.setRoute(part, {mode: 'both', output: 'peer-midi'}));
  t.after(() => engine.panic());
  return {engine, wire, local, steps, ports, input, advance, route};
}

const notesFor = (wire, status) => wire.filter(bytes => bytes[0] === status).map(([,note]) => note);
const isMessage = (wire, expected) => wire.some(bytes => bytes.join() === expected.join());

test('two banks audition held chords independently without external MIDI retriggers; overrides and single notes survive mute', async t=>{
  const {engine,wire,local,route}=setup(t);
  await engine.start();route('chords');
  engine.setPartSound('chords','felt-piano');
  engine.setPartSound('chords','bouzouki',1);
  engine.chordOn('left',[60.12,63.8,67]);
  engine.chordOn('right',[67],95,1);
  engine.chordOn('custom',[72],95,0,false,'kalimba');
  const tones=()=>local.filter(([action])=>action==='noteOn').map(record=>record[5]);
  assert.deepEqual(tones(),['felt-piano','felt-piano','felt-piano','bouzouki','kalimba']);
  const before=wire.slice();
  local.length=0;
  assert.equal(engine.setPartSound('chords','constructor'),false);
  engine.setPartSound('chords','tape-choir');
  assert.deepEqual(tones(),['tape-choir','tape-choir','tape-choir']);
  assert.deepEqual(wire,before);
  local.length=0;engine.setDirectChords(false,0);engine.setDirectChords(true,0);
  assert.deepEqual(tones(),['tape-choir','tape-choir','tape-choir','kalimba']);
  engine.chordOff('left');engine.chordOff('custom');engine.chordOff('right');
  assert.equal(engine.voices.size,0);
});

test('mixer levels and sequencer kit are local to each bank and never alter external note velocities', async t=>{
  const {engine,wire,local,route}=setup(t);
  await engine.start();route('chords','drums');
  const start=wire.length;
  engine.setPartLevel('chords',0);
  engine.setPartLevel('bass',.3,1);
  engine.setPartLevel('arp',.5);
  engine.setPartLevel('rhythm',0,1);
  engine.setPartLevel('rhythm',NaN);
  engine.setPartLevel('air',0);
  engine.setDrumTone('davul',1);
  engine.setRhythmTone('deep808',1);
  assert.equal(wire.length,start);
  assert.deepEqual(local.filter(e=>e[0]==='setMixLevel').map(e=>e.slice(1)),[[0,0,0],[2,1,.3],[1,0,.5],[3,1,0]]);
  engine.chordOn('first',[60],96);
  engine.drum('kick',87,'backing',1);
  engine.drum('snare',98,'live',1);
  engine.drum('kick',91,'backing',0);
  engine.setRhythmTone(null,1);
  engine.drum('kick',90,'backing',1);
  assert.deepEqual(local.filter(e=>e[0]==='playDrum').map(e=>e.slice(5)),[
    ['deep808',1,true],['davul',1],['studio',0,true],['davul',1,true]]);
  assert.ok(isMessage(wire,[0x90,60,96]));
  assert.ok(isMessage(wire,[0x99,36,87]));
});

test('bank-specific lanes, percussion tones and recorded custom voices survive repeat without shared GM duplicates', async t=>{
  const {engine,wire,local,advance,route}=setup(t);
  await engine.start();route('drums');
  engine.setTempo(120);
  engine.setPartSound('arp','fm-tines',1);
  engine.setPartSound('bass','jazz-hollow',1);
  engine.setDrumTone('davul',1);
  engine.setSequence('arp',{enabled:true,pattern:'up',rate:'1/16'},1);
  engine.setSequence('bass',{enabled:true,pattern:'root',rate:'1/16'},1);
  engine.setDrumPattern(1,{enabled:true,trigger:'notes',sounds:{kick:'darbukadum',snare:'congalow'},rows:{kick:[true],snare:[true],hat:[],lowTom:[]}});
  engine.loop.record(1);
  engine.chordOn('second',[60.23,63,67],90,1,false,'twelve-string');
  engine.drum('davultak',97,'live',1);
  assert.deepEqual(local.filter(([action])=>action==='noteOn').map(record=>record[5]).sort(),
    ['fm-tines','jazz-hollow','twelve-string','twelve-string','twelve-string']);
  const hits=()=>local.filter(([action])=>action==='playDrum');
  assert.deepEqual(hits().map(hit=>[hit[1],hit[5],hit[6]]),[['darbukadum','davul',1],['congalow','davul',1],['davultak','davul',1]]);
  assert.equal(notesFor(wire,0x99).filter(n=>n===64).length,1);
  advance(120);engine.chordOff('second');local.length=0;advance(1900);
  assert.ok(local.some(hit=>hit[0]==='noteOn'&&hit[1]===60.23&&hit[5]==='twelve-string'));
  assert.ok(hits().some(hit=>hit[1]==='davultak'&&hit[5]==='davul'&&hit[6]===1));
});

test('the two accompaniment lanes follow the latest held chord on independent MIDI channels', async t => {
  const {engine, wire, steps, advance, route} = setup(t);
  await engine.start(); route('chords','bass','arp','drums');
  engine.setTempo(120);
  engine.setSequence('arp', {enabled:true, pattern:'up', rate:'1/16'});
  engine.setSequence('bass', {enabled:true, pattern:'root', rate:'1/16'});
  engine.chordOn('c', [60,64,67]);
  engine.drum('kick');
  assert.deepEqual(notesFor(wire,0x90), [60,64,67]);
  assert.deepEqual(notesFor(wire,0x91), [60]);
  assert.deepEqual(notesFor(wire,0x92), [36]);
  assert.deepEqual(notesFor(wire,0x99), [36]);
  advance(125);
  engine.chordOn('d', [62,65,69]);
  advance(125);
  assert.equal(notesFor(wire,0x91).at(-1), 69);
  assert.equal(notesFor(wire,0x92).at(-1), 38);
  engine.chordOff('d');
  advance(125);
  assert.equal(notesFor(wire,0x91).at(-1), 60);
  assert.equal(notesFor(wire,0x92).at(-1), 36);
  engine.setSequence('bass', {enabled:false});
  const bassCount = notesFor(wire,0x92).length;
  advance(375);
  assert.equal(notesFor(wire,0x92).length, bassCount);
  assert.ok(notesFor(wire,0x91).length > bassCount);
  engine.chordOff('c');
  const arpCount = notesFor(wire,0x91).length;
  advance(375);
  assert.equal(notesFor(wire,0x91).length, arpCount);
  assert.deepEqual(steps.at(-1), ['arp',-1,[]]);
});

test('shared pitches release with their last finger; rerouting releases the old channel', async t => {
  const {engine, wire, route} = setup(t);
  await engine.start(); route('chords');
  engine.chordOn(1, [60,64,67]); engine.chordOn(2, [60,65,69]);
  engine.chordOff(1);
  assert.deepEqual(notesFor(wire,0x90), [60,64,67,65,69]);
  assert.deepEqual(notesFor(wire,0x80), [64,67]);
  engine.setRoute('chords', {channel:16});
  assert.deepEqual(notesFor(wire,0x80), [64,67,60,65,69]);
  engine.chordOff(2);
  engine.chordOn(3, [72]); engine.chordOff(3);
  assert.deepEqual(notesFor(wire,0x9f), [72]);
  assert.deepEqual(notesFor(wire,0x8f), [72]);
});

test('helper pitch, CCs and owned sustain affect the selected channel and keyboard bus', async t => {
  const {engine, wire, local, route} = setup(t);
  await engine.start(); route('helper'); engine.setRoute('helper', {channel:3});
  engine.control('helper','pitch',-1,'tilt');
  engine.control('helper','pitch',1,'touch'); engine.releaseControl('helper','touch');
  engine.releaseControl('helper','tilt');
  assert.deepEqual(wire.filter(bytes => bytes[0] === 0xe2),
    [[226,0,0],[226,127,127],[226,0,0],[226,0,64]]);
  for (const [target, cc] of [['filter',74],['vibrato',1],['expression',11]]) {
    engine.control('helper',target,.5,'tilt');
    assert.ok(isMessage(wire,[0xb2,cc,64]));
  }
  engine.control('helper','sustain',1,'pad'); engine.control('helper','sustain',0,'sensor');
  assert.equal(wire.at(-1)[2],127);
  engine.releaseControl('helper','pad');
  assert.deepEqual(wire.at(-1),[0xb2,64,0]);
  assert.deepEqual(local.at(-1),['setControl',0,'sustain',false]);
});

test('Air glides between pitches, reanchors across the bend range, and releases on lost tracking', async t => {
  const {engine, wire, local, route} = setup(t);
  await engine.start(); route('air');
  engine.air(60,.75); engine.air(60.75,.6);
  assert.deepEqual(notesFor(wire,0x93), [60]);
  assert.ok(isMessage(wire, [0xe3,0,88]));
  assert.ok(local.some(event => event[0] === 'glideAir' && event[1] === 60.75));
  engine.air(62.5,.9); engine.airOff();
  assert.deepEqual(notesFor(wire,0x83), [60,63]);
  assert.deepEqual(notesFor(wire,0x93), [60,63]);
  assert.ok(isMessage(wire,[0xe3,0,64])); assert.ok(isMessage(wire,[0xb3,11,127]));
  engine.air(64,.5);
  const next = [];
  engine.setPeerOutput(bytes => next.push([...bytes]));
  engine.air(64.25,.5);
  assert.deepEqual(notesFor(next,0x93), [64]);
});

test('USB notes follow the physical keyboard without looping raw notes and controls back to its output', async t => {
  const keyboard = {id:'kbd',name:'Keyboard',type:'input',state:'connected',open:async()=>{}};
  const access = {inputs:new Map([['kbd',keyboard]]),outputs:new Map()};
  const {engine, wire, local, input, ports, route, advance} = setup(t,{requestMIDIAccess: async () => access});
  const listed = await engine.connectMIDI();
  assert.equal(listed.inputs[0].id,'kbd'); assert.equal(listed.outputs[0].id,'peer-midi');
  await engine.setInput('kbd');
  keyboard.onmidimessage({data:[0x97,72,88]});
  assert.deepEqual(input.at(-1),{channel:8,note:72,velocity:88});
  assert.equal(local.some(e => e[0] === 'noteOn'),false);
  await engine.start(); route('chords','bass','helper');
  engine.setTempo(120); engine.setSequence('bass',{enabled:true,pattern:'root',rate:'1/16'});
  const send = data => keyboard.onmidimessage({data});
  send([0x92,62,103]); send([0x92,65,105]);
  send([0xb2,64,127]); send([0xe2,0,96]);
  advance(125);
  assert.deepEqual(input.at(-1),{channel:3,note:65,velocity:105});
  assert.equal(notesFor(wire,0x90).length,0);
  assert.equal(wire.some(bytes => bytes[0] === 0xb2 && bytes[1] === 64),false);
  assert.deepEqual(notesFor(wire,0x92),[38,38]);
  assert.ok(local.some(e => e[0] === 'setControl' && e[1] === 0 && e[2] === 'pitch' && e[3] === .5));
  keyboard.state = 'disconnected'; access.onstatechange({port:keyboard});
  assert.equal(keyboard.onmidimessage,null);
  assert.equal(ports.at(-1).inputs.length,0);
  assert.ok(local.some(e => e[0]==='noteOff' && e[1]===62));
  const count = notesFor(wire,0x92).length;
  advance(250); assert.equal(notesFor(wire,0x92).length,count);
});

test('Helper sends USB keys, pad controls and physical controls on one output channel without a second dry attack', async t => {
  const {engine, wire, local, route, advance} = setup(t);
  await engine.start();
  route('chords','helper','bass');
  engine.setRoute('helper', {mode:'midi',channel:8});
  engine.setSequence('bass', {enabled:true,pattern:'root',rate:'1/16'});
  engine.setHelperKeyboardThrough(true);
  engine._input([0x92,62,103]);
  engine._input([0x95,62,71]); // Multiple source channels share the same output pitch.
  engine.control('helper','pitch',.5);
  engine._input([0xe2,127,127]);
  engine._input([0xb2,11,96]);
  engine._input([0xb2,64,127]);
  engine.helperTestOn('finger',62);
  engine._input([0x92,62,0]);
  engine._input([0x85,62,0]);
  engine.helperTestOff('finger');
  engine._input([0xb2,64,0]);
  assert.deepEqual(wire.filter(([s])=>(s&15)===7), [
    [0x97,62,103], [0xe7,0,96], [0xe7,127,127], [0xb7,11,96],
    [0xb7,64,127], [0x87,62,0], [0xb7,64,0],
  ]);
  assert.equal(local.some(([type,n,,bus])=>type==='noteOn' && n===62 && bus===0),false);
  engine._input([0x92,65,87]); advance(210);
  assert.ok(notesFor(wire,0x92).includes(41));
  engine._input([0x82,65,0]);
  engine.setRoute('helper',{mode:'both'});
  engine._input([0x92,67,93]);
  assert.deepEqual(notesFor(wire,0x97).filter(n=>n===67),[67]);
  assert.equal(local.filter(([type,n,,bus])=>type==='noteOn' && n===67 && bus===0).length,1);
});

test('held USB keys and their pedal follow Helper channel and mode switches, and release on input loss', async t => {
  const keyboard = {id:'hammer',name:'Hammer',state:'connected'};
  const access = {inputs:new Map([[keyboard.id,keyboard]]),outputs:new Map()};
  const {engine,wire,local,route} = setup(t,{requestMIDIAccess:async()=>access});
  await engine.connectMIDI(); await engine.setInput(keyboard.id); await engine.start();
  route('helper'); engine.setRoute('helper',{channel:3,mode:'midi'});
  const send = data => keyboard.onmidimessage({data});
  send([0x91,65,87]); send([0xb1,64,127]);
  assert.deepEqual(wire,[]);
  engine.setHelperKeyboardThrough(true);
  engine.setHelperKeyboardThrough(true);
  assert.deepEqual(wire,[[0xb2,64,127],[0x92,65,87]]);
  assert.ok(local.some(([type,n])=>type==='noteOff' && n===65));
  wire.length=0;
  engine.setRoute('helper',{channel:8});
  assert.deepEqual(wire,[[0x82,65,0],[0xb2,64,0],[0xb7,64,127],[0x97,65,87]]);
  engine.setHelperKeyboardThrough(false);
  assert.deepEqual(wire.slice(-2),[[0x87,65,0],[0xb7,64,0]]);
  assert.ok(local.some(([type,n,v])=>type==='noteOn' && n===65 && v===87));
  engine.setHelperKeyboardThrough(true);
  keyboard.state='disconnected'; access.onstatechange({port:keyboard});
  assert.equal(engine.keys.size,0);
  assert.equal(engine.controls.size,0);
  assert.deepEqual(wire.slice(-2),[[0xb7,64,0],[0x87,65,0]]);
  assert.equal(engine.voices.size,0);
});

test('a selected IAC bus cannot feed Helper back into itself; a same-name hardware synth can play', async t => {
  const sent = [];
  const input = {id:'i',name:'IAC Driver Bus 1',state:'connected'};
  const output = {id:'o',name:input.name,state:'connected',send:bytes=>sent.push([...bytes])};
  const access = {inputs:new Map([[input.id,input]]),outputs:new Map([[output.id,output]])};
  const {engine} = setup(t,{requestMIDIAccess:async()=>access});
  await engine.connectMIDI(); await engine.setInput(input.id); await engine.start();
  engine.setRoute('helper',{mode:'midi',output:output.id,channel:5});
  engine.setHelperKeyboardThrough(true);
  const play = () => {
    input.onmidimessage({data:[0x90,61,99]});
    input.onmidimessage({data:[0xb0,11,76]});
    input.onmidimessage({data:[0x80,61,0]});
  };
  play(); assert.deepEqual(sent,[]);
  input.name = output.name = 'Hardware Synth';
  play(); assert.deepEqual(sent,[[0x94,61,99],[0xb4,11,76],[0x84,61,0]]);
});

test('repeat drums articulate, panic silences and normal playing resumes', async t => {
  const {engine, wire, local, route} = setup(t);
  await engine.start(); route('drums','air','chords','helper');
  engine.drum('snare'); engine.drum(DRUM_NOTES.snare);
  assert.deepEqual(wire.map(a=>a[0]),[0x99,0x89,0x99]);
  engine.chordOn('a',[60]); engine.control('helper','sustain',1,'a'); engine.air(67,1);
  engine.panic();
  assert.ok(isMessage(wire,[0xb0,64,0])); assert.ok(isMessage(wire,[0x89,38,0]));
  assert.ok(isMessage(wire,[0x83,67,0])); assert.ok(isMessage(wire,[0x80,60,0]));
  assert.deepEqual(local.at(-1),['panic']);
  engine.chordOn('a',[65]); assert.deepEqual(wire.at(-1),[0x90,65,100]);
});

test('a peer works before native permissions and remains usable when native access is declined', async t => {
  const {engine, wire, ports, route} = setup(t, {requestMIDIAccess:async () => { throw new DOMException('blocked','NotAllowedError'); }});
  assert.equal(ports.at(-1).outputs[0].id,'peer-midi');
  await assert.rejects(engine.connectMIDI(),{code:'denied'});
  assert.equal(await engine.start(),true); route('helper');
  engine.control('helper','pitch',.2);
  assert.equal(wire.at(-1)[0],0xe0);
  engine.setPeerOutput(null);
  assert.deepEqual(engine.ports().outputs,[]);
  assert.ok(isMessage(wire,[0xe0,0,64]));
});

test('panic cancels a pending asynchronous audio unlock and exports have distinct musical lanes', async t => {
  const {engine} = setup(t);
  let resolve;
  engine.audio.start = () => new Promise(done => { resolve = done; });
  const start = engine.start();
  engine.panic(); resolve(true);
  assert.equal(await start,false); assert.equal(engine.running,false);
  assert.deepEqual(DEFAULT_CHANNELS,{chords:1,arp:2,bass:3,drums:10,air:4,helper:1,trackpad:1});
  assert.equal(PATTERNS.bass.length,6); assert.equal(PATTERNS.arp.length,6);
});

test('the helper test note has its own output, local bus and owner, and never starts accompaniment', async t => {
  const {engine, wire, local, steps, advance, route} = setup(t);
  await engine.start(); route('helper','arp','bass');
  engine.setRoute('helper', {channel:8});
  engine.setSequence('arp',{enabled:true}); engine.setSequence('bass',{enabled:true});
  engine.helperTestOn('pad',64); advance(1000); engine.helperTestOff('pad');
  assert.deepEqual(wire,[[0x97,64,100],[0x87,64,0]]);
  assert.ok(local.some(e=>e[0]==='noteOn' && e[1]===64 && e[3]===0));
  assert.deepEqual(steps,[]);
});

test('dedicated member bends preserve each custom pitch and the helper pedal owns sustained notes',async t=>{
  const notices=[];
  const {engine,wire,local,route}=setup(t,{onNotice:k=>notices.push(k)});await engine.start();route('chords','helper','drums');
  assert.equal(engine.setRoute('chords',{tuned:true,members:'5-7'}),true);
  engine.chordOn('a',[60.25,63.8,67.1]);
  const noteOns=wire.filter(b=>(b[0]&240)===144);
  assert.deepEqual(noteOns,[[148,60,100],[149,64,100],[150,67,100]]);
  function bends(ch){return wire.filter(b=>b[0]===224+ch-1).map(b=>(b[2]<<7)+b[1]);}
  assert.deepEqual(bends(5),[9216]);assert.deepEqual(bends(6),[7373]);assert.deepEqual(bends(7),[8602]);
  assert.deepEqual(local.filter(e=>e[0]==='noteOn').map(e=>e[1]),[60.25,63.8,67.1]);
  engine.control('helper','pitch',.1,'tilt');
  assert.equal(bends(5).at(-1),10035);assert.equal(bends(6).at(-1),8192);
  engine.control('helper','sustain',1,'foot');engine.chordOff('a');
  assert.equal(wire.filter(b=>(b[0]&240)===128).length,0);
  engine.chordOn('b',[64.3]);assert.ok(notices.includes('memberFull'));engine.chordOff('b');
  engine.releaseControl('helper','foot');assert.deepEqual(wire.filter(b=>(b[0]&240)===128),[[132,60,0],[133,64,0],[134,67,0]]);
  assert.equal(bends(5).at(-1),8192);
  assert.equal(engine.setRoute('drums',{channel:6}),false);assert.equal(engine.routeError,'memberConflict');
  assert.equal(engine.setRoute('chords',{members:'10'}),false);assert.equal(engine.setRoute('chords',{members:'garbage'}),false);
});
test('fractional pitches survive bass and arp; ordinary MIDI explicitly rounds',async t=>{
  const notices=[];const {engine,wire,local,route,advance}=setup(t,{onNotice:k=>notices.push(k)});
  await engine.start();route('chords','arp','bass');engine.setTempo(120);
  for(const part of ['arp','bass']){
    engine.setRoute(part,{tuned:true,members:part==='arp'?'11-13':'14-16'});
    engine.setSequence(part,{enabled:true,rate:'1/16',pattern:part==='arp'?'up':'root'});
  }
  engine.chordOn('pad',[60.25,63.8,67.1]);advance(400);
  assert.ok(notices.includes('roundedWire'));assert.ok(local.some(e=>e[0]==='noteOn'&&e[1]===36.25));
  assert.ok(local.some(e=>e[0]==='noteOn'&&e[1]===63.8&&e[3]===1));
  assert.ok(wire.some(b=>b[0]===237&&b[2]===72));engine.panic();assert.equal(engine.tuned.voices.size,0);
});

test('Air plays and applies XYZ expression on the built-in bus with no MIDI endpoints or DAW', async t => {
  let requests = 0;
  const {engine, local, wire} = setup(t, {requestMIDIAccess: async () => { requests++; throw new Error('unavailable'); }});
  engine.setPeerOutput(null);
  assert.deepEqual(engine.ports(), {inputs:[],outputs:[]});
  assert.equal(await engine.start(), true);
  engine.air(67.25, .42, {filter:.35, vibrato:.6, sustain:1});
  assert.deepEqual(local.filter(e => e[0] === 'setControl'), [
    ['setControl',4,'brightness',.35], ['setControl',4,'modulation',.6], ['setControl',4,'sustain',true],
  ]);
  assert.deepEqual(local.at(-1), ['glideAir',67.25,.42,4,'air:local']);
  engine.air(67.5, .65, {filter:.5});
  assert.ok(local.some(e => e.join() === ['setControl',4,'sustain',false].join()));
  assert.ok(local.some(e => e.join() === ['setControl',4,'modulation',0].join()));
  engine.airOff();
  assert.ok(local.some(e => e.join() === ['setControl',4,'brightness',.82].join()));
  assert.equal(engine.controls.size, 0);
  assert.equal(requests, 0);
  assert.deepEqual(wire, []);
});

test('Air bends an unbent MIDI anchor at contact and restores a second player’s pedal and filter', async t => {
  const {engine, wire, route} = setup(t);
  await engine.start(); route('helper','air');
  engine.setRoute('helper', {channel:4});
  engine.control('helper', 'sustain', 1, 'pedal');
  engine.control('helper', 'filter', .25, 'knob');
  engine.air(62, .5, {pitch:1, filter:.75, sustain:1});
  assert.deepEqual(notesFor(wire,0x93), [60]);
  assert.ok(isMessage(wire, [0xe3,127,127]));
  assert.ok(isMessage(wire, [0xb3,74,95]));
  engine.air(58, .6, {pitch:-1, filter:.8, sustain:1});
  assert.ok(isMessage(wire, [0xe3,0,0]));
  assert.deepEqual(notesFor(wire,0x93), [60]);
  engine.airOff();
  assert.deepEqual(notesFor(wire,0x83), [60]);
  assert.deepEqual(wire.filter(([s,c]) => s===0xb3 && c===74).at(-1), [0xb3,74,32]);
  assert.deepEqual(wire.filter(([s,c]) => s===0xb3 && c===64), [[0xb3,64,127]]);
  engine.releaseControl('helper','pedal');
  assert.ok(isMessage(wire, [0xb3,64,0]));
});

test('a replacement MIDI destination receives active Air effects, then release clears that destination', async t => {
  const {engine, route} = setup(t);
  await engine.start(); route('air');
  engine.air(60, .6, {vibrato:.75});
  const replacement = [];
  engine.setPeerOutput(bytes => replacement.push([...bytes]));
  engine.air(60, .6, {vibrato:.75});
  assert.ok(isMessage(replacement, [0xb3,1,95]));
  assert.deepEqual(notesFor(replacement,0x93), [60]);
  engine.setRoute('air', {mode:'internal'});
  assert.deepEqual(notesFor(replacement,0x83), [60]);
  assert.ok(isMessage(replacement, [0xb3,1,0]));
  assert.equal(engine.controls.size, 0);
});

test('muting direct pad audio keeps USB owners and accompaniment independent through release and route changes', async t=>{
  const {engine,wire,local,advance,route}=setup(t);
  await engine.start();route('chords','arp','bass');
  engine.setSequence('arp',{enabled:true,pattern:'up',rate:'1/16'});
  engine.setSequence('bass',{enabled:true,pattern:'root',rate:'1/16'});
  engine._input([0x91,60,103]); // independent keyboard on the same local synth
  engine.chordOn('left',[60,64,67],89);
  engine.chordOn('right',[62,65,69],73);
  engine.setDirectChords(false);
  assert.equal(local.some(e=>e[0]==='noteOff' && String(e.at(-1)).includes('usb:')),false);
  wire.length=0;advance(1250);
  assert.deepEqual([...new Set(notesFor(wire,0x92))],[38]);
  assert.ok([62,65,69].every(note=>notesFor(wire,0x91).includes(note)));
  assert.equal(notesFor(wire,0x90).length,0);
  engine.chordOff('right');engine.setRoute('chords',{channel:8});
  wire.length=0;advance(1250);
  assert.deepEqual([...new Set(notesFor(wire,0x92))],[36]);
  assert.ok([60,64,67].every(note=>notesFor(wire,0x91).includes(note)));
  engine.setDirectChords(true);
  assert.deepEqual(notesFor(wire,0x97),[60,64,67]);
  assert.ok(wire.some(b=>b[0]===0x97&&b[2]===89),'held pad retains its velocity on the new route');
  engine.chordOff('left');engine._input([0x81,60,0]);wire.length=0;advance(1200);
  assert.equal(wire.filter(b=>(b[0]&240)===144&&b[2]).length,0);
  assert.equal(engine.voices.size,0);
});

test('a drum assignment separates built-in timbre from an arbitrary GM or sampler MIDI note',async t=>{
  const {engine,wire,local,route}=setup(t);await engine.start();route('drums');
  engine.drum({voice:'rim',note:113});engine.drum({voice:'clap',note:113},75);
  assert.deepEqual(local.filter(e=>e[0]==='playDrum').map(e=>e[1]),['rim','clap']);
  assert.deepEqual(wire.filter(b=>b[1]===113).map(b=>b[0]),[0x99,0x89,0x99]);
  engine.panic();assert.ok(isMessage(wire,[0x89,113,0]));
});


test('two chord pads drive their own arp, bass and drum tracks on one transport',async t=>{
  const {engine,local,steps,wire,advance,route}=setup(t);
  await engine.start();route('chords','arp','bass','drums');
  engine.setTempo(120);
  engine.setSequence('arp',{enabled:true,pattern:'up',rate:'1/16'},0);
  engine.setSequence('bass',{enabled:true,pattern:'root',rate:'1/16'},1);
  const pattern=id=>{
    const grid=normalizeDrumPattern({enabled:true});
    for(const [row,beats] of Object.entries(grid.rows))beats.fill(row===id);
    return grid;
  };
  engine.setDrumPattern(0,pattern('kick'));engine.setDrumPattern(1,pattern('lowTom'));
  const song=SONG_REPERTOIRE.find(s=>s.scaleId==='tr.nihavend-song53');
  const tuned=songBank(song,0,5).pads[17].notes;
  engine.setDirectChords(false,1);
  engine.chordOn('first',tuned,100,0);engine.chordOn('second',[64.25,67],100,1);
  advance(126);
  assert.deepEqual(engine.seq.state(1).chord,tuned);
  assert.deepEqual(engine.seq.state(3).chord,[64.25,67]);
  assert.ok(local.some(([method,pitch,bus,player])=>method==='noteOn'&&pitch===40.25&&player===2));
  assert.ok(steps.some(([part,step,notes])=>part==='arp'&&step===1&&notes[0]===[...tuned].sort((a,b)=>a-b)[1]));
  assert.deepEqual(wire.filter(m=>m[0]===0x99).slice(-2).map(m=>m[1]),[36,45]);
  engine.chordOff('first');
  const after=wire.length;advance(250);
  assert.ok(wire.slice(after).some(m=>m[0]===0x99 && m[1]===45));
  assert.ok(!wire.slice(after).some(m=>m[0]===0x91 || (m[0]===0x99 && m[1]===36)));
  assert.deepEqual(engine.seq.state(3).chord,[64.25,67]);
  engine.chordOff('second');const count=wire.length;advance(500);
  assert.deepEqual(wire.slice(count),[[0x89,45,0]],'only the previous tom gate may finish after the last pad is released');
  assert.deepEqual(engine.chordActive,[false,false]);
});

test('two pad banks preserve separate per-voice bends, sustain and note owners',async t=>{
  const {engine,wire,route}=setup(t);
  await engine.start();route('chords','helper');
  engine.setRoute('chords',{tuned:true,members:'5-9,11-13'});
  const bank=songBank(SONG_REPERTOIRE.find(s=>s.scaleId==='tr.nihavend-song53'),0,5);
  const notes=bank.pads[17].notes;
  assert.ok(notes.length>=3);
  engine.chordOn('one',notes,100,0);engine.chordOn('two',[notes[0],61.125],100,1);
  engine.control('helper','sustain',1,'pedal');
  for(const [id,voice] of engine.tuned.voices) {
    const note=JSON.parse(id)[2];
    assert.equal(voice.bend*200,(note-Math.round(note))*100);
    const packet=wire.filter(m=>m[0]===0xe0+voice.channel-1).at(-1);
    const bend=packet?((packet[2]<<7|packet[1])-8192)/8192:0;
    assert.ok(Math.abs(200*bend-voice.bend*200)<.03);
  }
  engine.chordOff('one');engine.setDirectChords(false,0);
  assert.equal(engine.tuned.voices.size,2);
  assert.ok([...engine.tuned.voices.keys()].every(id=>JSON.parse(id)[1]==='touch2:two'));
  engine.chordOff('two');assert.equal(engine.tuned.voices.size,2);
  engine.releaseControl('helper','pedal');assert.equal(engine.tuned.voices.size,0);
  assert.ok(wire.some(m=>(m[0]&240)===128 && m[1]===61));
});

test('a three-bar take repeats both Pocket seats and just the played drums; Stop keeps a live pedal and live chord',async t=>{
  const {engine,advance,wire,local,route}=setup(t);
  await engine.start();engine.setTempo(120);route('chords','arp','bass','drums','helper');
  const notes=[55,58-0.0566,62+0.0189];
  engine.setSequence('arp',{enabled:true,pattern:'up'},0);
  engine.setSequence('bass',{enabled:true,pattern:'root'},1);
  engine.setDrumPattern(0,{enabled:true,trigger:'notes'});
  assert.equal(engine.loop.record(3),true);
  engine.chordOn('a',notes,95,0);
  engine.chordOn('b',[62],84,1);
  engine.control('helper','sustain',1,'pedal');
  advance(40);engine.drum({voice:'rim',note:37},104);
  advance(60);engine.chordOff('a');
  advance(80);engine.chordOff('b');engine.releaseControl('helper','pedal');
  assert.equal(engine.loop.take.notes.length,3);assert.equal(engine.loop.take.drums.length,1);
  advance(5820);assert.equal(engine.loop.state,'playing');
  const recordedLocal=local.filter(([method,,,,key])=>method==='noteOn' && key?.includes('touch:loop:'));
  assert.deepEqual(recordedLocal.map(([,n])=>n),notes);
  const count=note=>wire.filter(([status,n])=>status===153 && n===note).length;
  advance(44);assert.equal(count(37),2);assert.equal(count(36),2);
  engine.chordOn('other',[76],97,1);engine.control('helper','sustain',1,'live pedal');
  engine.loop.stop();assert.ok(engine.gestures.has('other'));assert.equal(engine.gestures.size,1);
  assert.equal(engine.controls.size,1);assert.equal(engine.loop.state,'idle');
  engine.releaseControl('helper','live pedal');engine.chordOff('other');
  assert.equal(engine.seq.state(3).chord.length,0);
  assert.equal(engine.loop.take.notes.length,3);
});

test('per-seat note trigger, continuous groove and drum latch survive other seats releasing; panic silences both styles',async t=>{
  const {engine,advance,local}=setup(t);await engine.start();engine.setTempo(120);
  const rhythm=(sound,trigger,latch)=>({enabled:true,trigger,latch,
    rows:{kick:Array(16).fill(true),snare:Array(16).fill(false),hat:Array(16).fill(false),lowTom:Array(16).fill(false)},
    sounds:{kick:sound}});
  const hits=voice=>local.filter(e=>e[0]==='playDrum'&&e[1]===voice).length;
  engine.setDrumPattern(0,rhythm('kick','notes',true));engine.setDrumPattern(1,rhythm('snare','continuous',false));
  advance(300);assert.equal(hits('kick'),0);assert.ok(hits('snare')>=2);
  engine.chordOn('one',[55],94,0);advance(250);engine.chordOff('one');
  const a=hits('kick'),b=hits('snare');advance(500);
  assert.ok(hits('kick')>a);assert.ok(hits('snare')>b);
  engine.setDrumPattern(0,rhythm('kick','notes',false));const c=hits('kick');advance(400);assert.equal(hits('kick'),c);
  engine.panic();const quiet=local.length;advance(600);assert.equal(local.length,quiet);
  engine.setDrumPattern(1,rhythm('snare','continuous',false));advance(250);assert.ok(local.length>quiet);
});

test('stopping a Pocket loop withdraws only its own drum latch',async t=>{
  const {engine,advance,local}=setup(t);
  await engine.start();
  engine.setTempo(120);
  engine.setDrumPattern(0,{enabled:true,trigger:'notes',latch:true});
  const hits=()=>local.filter(e=>e[0]==='playDrum').length;
  engine.loop.record(1);
  engine.chordOn('pad',[60]);advance(100);engine.chordOff('pad');
  engine.setDrumPattern(0,{enabled:true,trigger:'notes',latch:false});
  engine.setDrumPattern(0,{enabled:true,trigger:'notes',latch:true});
  advance(2100);
  engine.loop.stop();
  const stopped=hits();advance(500);assert.equal(hits(),stopped);
  engine.chordOn('live',[67]);engine.chordOff('live');
  engine.loop.play();advance(3000);engine.loop.stop();
  const live=hits();advance(500);assert.ok(hits()>live,'the live latch still owns the groove');
});

test('smooth USB release keeps the complete last harmony through a short gap, not the last key up', async t=>{
  const {engine,wire,advance,route}=setup(t);
  await engine.start();route('bass','arp');
  engine.setTempo(200);
  engine.setTransition({smooth:true,toleranceMs:50,retriggerCommon:true});
  engine.setSequence('bass',{enabled:true,pattern:'root',rate:'1/16'});
  engine.setSequence('arp',{enabled:true,pattern:'up',rate:'1/16'});
  const press=note=>engine._input([0x90,note,100]);
  const lift=note=>engine._input([0x80,note,0]);
  [60,64,67].forEach(press);
  advance(35);lift(60);advance(1);lift(64);advance(1);lift(67);
  advance(43);[62,65,69].forEach(press);
  advance(72);
  assert.deepEqual(notesFor(wire,0x92),[36,36,38]);
  assert.deepEqual(notesFor(wire,0x91),[60,64,69]);
  [62,65,69].forEach(lift);advance(200);
  assert.equal(notesFor(wire,0x92).length,3);
});

test('a USB chord change on a sixteenth sounds the new bass and arp once and preserves live key timing', async t => {
  const {engine,wire,local,advance,route} = setup(t);
  await engine.start();
  route('arp','bass');
  engine.setTempo(120);
  engine.setSequence('arp',{enabled:true,pattern:'up',rate:'1/16'});
  engine.setSequence('bass',{enabled:true,pattern:'root',rate:'1/16'});
  const press = note => engine._input([0x90,note,100]);
  const lift = note => engine._input([0x80,note,0]);
  // The OS delivers note-offs and note-ons separately, just before the due grid callback.
  engine.seq.setTimer(()=>{
    wire.length=0; local.length=0;
    [60,64,67].forEach(lift);
    [62,65,69].forEach(press);
    assert.deepEqual(local.filter(([kind,,bus])=>kind==='noteOff' && bus===0).map(e=>e[1]),[60,64,67]);
    assert.deepEqual(local.filter(([kind,,,bus])=>kind==='noteOn' && bus===0).map(e=>e[1]),[62,65,69]);
  },125);
  [60,64,67].forEach(press);
  advance(126);
  assert.deepEqual(notesFor(wire,0x92),[38]);
  assert.deepEqual(notesFor(wire,0x91),[65]);
  [62,65,69].forEach(lift);
  assert.ok(isMessage(wire,[0x82,38,0]));
  assert.ok(isMessage(wire,[0x81,65,0]));
  engine.panic(); wire.length=0; advance(400);
  assert.deepEqual(wire,[]);
});

test('Trackpad retunes one local voice at a time and ordinary MIDI shares equal notes until final release', async t => {
  const notices = [];
  const {engine, wire, local, route} = setup(t, {onNotice: key => notices.push(key)});
  await engine.start();
  route('trackpad');
  engine.trackpadOn(0, 60.2, 91);
  engine.trackpadOn(1, 60, 107);
  const [first, second] = local.filter(([method]) => method === 'noteOn');
  assert.equal(first[3], 5);
  assert.notEqual(first[4], second[4]);
  engine.trackpadMove(0, 60.45);
  engine.trackpadMove(0, 61.3);
  assert.deepEqual(local.filter(([method]) => method === 'glideNote'), [
    ['glideNote', 60.45, 5, first[4]], ['glideNote', 61.3, 5, first[4]],
  ]);
  engine.trackpadOff(1);
  engine.trackpadOff(0);
  assert.deepEqual(wire, [[0x90,60,91],[0x90,61,91],[0x80,60,0],[0x80,61,0]]);
  assert.deepEqual(notices, ['roundedWire']);
  assert.equal(engine.trackpadVoices.size, 0);
});

test('Trackpad tuning reserves separate channels and sends a bend before each new anchor', async t => {
  const {engine, wire} = setup(t);
  await engine.start();
  assert.ok(engine.setRoute('trackpad', {mode:'midi', output:'peer-midi', tuned:true, members:'5-6'}));
  engine.trackpadOn('first', 60, 100);
  engine.trackpadOn('second', 64, 94);
  wire.length = 0;
  engine.trackpadMove('second', 64.5);
  engine.trackpadMove('first', 61);
  engine.trackpadMove('first', 63.25);
  assert.deepEqual(wire, [
    [0xe5,0,80], [0xe4,0,96], [0x84,60,0], [0xe4,0,72], [0x94,63,100],
  ]);
  wire.length = 0;
  engine.trackpadOff('first');
  assert.deepEqual(wire, [[0x84,63,0],[0xe4,0,64]]);
  engine.trackpadOff('second');
  assert.deepEqual(wire.slice(2), [[0x85,64,0],[0xe5,0,64]]);
});

test('fretted MIDI changes key before the next attack, retaining cents, CC1 and the other finger', async t => {
  const {engine,wire}=setup(t);
  await engine.start();
  engine.setRoute('trackpad',{mode:'midi',output:'peer-midi',tuned:true,members:'5-6'});
  engine.trackpadOn('slide',72,96,.5);
  engine.trackpadOn('hold',67.25,91);
  wire.length=0;
  const move=(pitch,depth=.5)=>engine.trackpadMove('slide',pitch,depth,'fretted');
  move(72.88679245283019);
  move(74.01886792452831);
  move(72.88679245283019);
  assert.deepEqual(wire,[
    [0x84,72,0],[0xe4,48,60],[0x94,73,96],
    [0x84,73,0],[0xe4,77,64],[0x94,74,96],
    [0x84,74,0],[0xe4,48,60],[0x94,73,96],
  ]);
  // Two nearby degrees can share a MIDI key. Only update tuning and Y.
  wire.length=0;
  move(73.25);
  move(73.25,.75);
  assert.deepEqual(wire,[[0xe4,0,72],[0xb4,1,95]]);
  engine.control('trackpad','sustain',1,'pedal');
  wire.length=0;
  engine.trackpadOff('slide');
  assert.deepEqual(wire,[]);
  engine.releaseControl('trackpad','pedal');
  assert.deepEqual(wire.filter(([s])=>(s&15)===4),[[0x84,73,0],[0xe4,0,64],[0xb4,1,0]]);
  assert.equal(engine.tuned.voices.size,1);
  engine.trackpadOff('hold');
  assert.deepEqual(wire.slice(-2),[[0x85,67,0],[0xe5,0,64]]);
});

test('one tuned finger glides between actual 53-division pitches across key boundaries without backtracking', async t => {
  const {engine, wire, advance}=setup(t);
  await engine.start();
  engine.setRoute('trackpad',{mode:'midi',output:'peer-midi',tuned:true,members:'5-6'});
  const pitches=[0,9,13,22,26,31,26,31,35,31].map(step=>67+step*12/53);
  engine.trackpadOn('solo',pitches[0],96);
  engine.trackpadOn('other',60.46,104);
  let key=67, bend=0;
  for(let i=1;i<pitches.length;i++){
    const from=pitches[i-1],to=pitches[i];
    const heard=[];
    wire.length=0;
    engine.trackpadMove('solo',to,.2,'fretted',36);
    advance(36);
    for(const [s,a,b] of wire){
      assert.equal(s&15,4);
      if(s===0xb4)continue;
      if(s===0x84){assert.equal(a,key);key=null;continue;}
      if(s===0x94){assert.equal(key,null);key=a;}
      if(s===0xe4)bend=a+b*128-8192;
      if(key!==null)heard.push(key+2*bend/(bend<0?8192:8191));
    }
    assert.ok(heard.length>=8);
    assert.ok(Math.abs(heard[0]-from)<.0002);
    assert.ok(Math.abs(heard.at(-1)-to)<.0002);
    for(let j=1;j<heard.length;j++)
      assert.ok((heard[j]-heard[j-1])*Math.sign(to-from)>=0,'unexpected detour '+heard);
    advance(80);
  }
  engine.trackpadOff('solo');
  assert.equal(engine.tuned.voices.size,1);
  engine.trackpadOff('other');
  assert.equal(engine.tuned.voices.size,0);
});

test('changing direction, moving Y and lifting during a timed glide cannot revive obsolete targets', async t => {
  const {engine,wire,advance}=setup(t);
  await engine.start();
  engine.setRoute('trackpad',{mode:'midi',output:'peer-midi',tuned:true,members:'5'});
  const move=(pitch,depth=0)=>engine.trackpadMove('solo',pitch,depth,'fretted',100);
  const pitch=()=>{
    const [,lsb,msb]=wire.findLast(([s])=>s===0xe4);
    return 69+(msb*128+lsb-8192)/4096;
  };
  engine.trackpadOn('solo',69.04);
  move(69.94);
  advance(25);
  assert.ok(Math.abs(pitch()-69.265)<.0002);
  move(69.94,.4);
  advance(25);
  assert.ok(Math.abs(pitch()-69.49)<.0002);
  move(68.77,.4);
  advance(50);
  assert.ok(Math.abs(pitch()-69.13)<.0002);
  engine.trackpadOff('solo');
  engine.trackpadOn('solo',66.15);
  wire.length=0;
  advance(200);
  assert.deepEqual(wire,[]);
  move(72.4);
  advance(10);
  engine.panic();
  wire.length=0;
  advance(200);
  assert.deepEqual(wire,[]);
});

test('Trackpad route changes and replacement receivers cannot revive stale touches', async t => {
  const fresh = [];
  const {engine, wire, local} = setup(t);
  await engine.start();
  engine.setRoute('trackpad', {mode:'both', output:'peer-midi', tuned:true, members:'5'});
  engine.trackpadOn('first', 60.2);
  engine.setPeerOutput(bytes => fresh.push([...bytes]));
  assert.ok(isMessage(wire, [0x84,60,0]));
  assert.equal(engine.tuned.voices.size, 0);
  engine.trackpadMove('first', 66.1);
  assert.deepEqual(fresh, []);
  assert.ok(local.some(([method, pitch]) => method === 'glideNote' && pitch === 66.1));
  engine.trackpadOff('first');
  engine.trackpadOn('second', 74);
  assert.ok(isMessage(fresh, [0x94,74,100]));
  engine.setRoute('trackpad', {mode:'internal'});
  assert.ok(isMessage(fresh, [0x84,74,0]));
  assert.equal(engine.trackpadVoices.size, 0);
  const count = local.length;
  engine.trackpadMove('second', 65);
  assert.equal(local.length, count);
  engine.trackpadOn('third', 50);
  engine.panic();
  assert.equal(engine.trackpadVoices.size, 0);
});

test('Trackpad suggests unused tuning channels and preserves sustained notes when a pointer ID is reused', async t => {
  const {engine, wire, route} = setup(t);
  await engine.start();
  engine.setRoute('chords', {mode:'midi', output:'peer-midi', tuned:true, members:'5-9'});
  route('helper', 'trackpad');
  assert.ok(engine.setRoute('trackpad', {tuned:true}));
  const [ch1,ch2] = engine.routes.trackpad.members.split(',').map(Number);
  assert.deepEqual([ch1,ch2], [11,12]);
  engine.control('helper','sustain',1,'pedal');
  engine.trackpadOn('same-id', 60);
  engine.trackpadOff('same-id');
  engine.trackpadOn('same-id', 63);
  assert.ok(isMessage(wire, [0x9a,60,100]));
  assert.ok(isMessage(wire, [0x9b,63,100]));
  assert.ok(!isMessage(wire, [0x8a,60,0]));
  engine.releaseControl('helper', 'pedal');
  assert.ok(isMessage(wire, [0x8a,60,0]));
  engine.trackpadOff('same-id');
  assert.ok(isMessage(wire, [0x8b,63,0]));
  assert.equal(engine.setRoute('trackpad', {members:'9'}), false);
  assert.equal(engine.routeError, 'memberConflict');
});

test('Trackpad Y controls each local voice independently across built-in, MIDI and simultaneous routes', async t => {
  const {engine, local, wire} = setup(t);
  await engine.start();
  for (const mode of ['internal','midi','both']) {
    engine.setRoute('trackpad', {mode, output:'peer-midi'});
    local.length = 0;
    wire.length = 0;
    engine.trackpadOn('left', 60, 86);
    engine.trackpadOn('right', 64, 95, .75);
    engine.trackpadMove('left', 60, .5);
    engine.trackpadMove('left', 60, 0);
    engine.trackpadOff('right');
    engine.trackpadOff('left');
    const voices = local.filter(([kind]) => kind === 'noteOn');
    const effects = local.filter(([kind]) => kind === 'setNoteVibrato');
    if (mode !== 'midi') {
      assert.equal(voices.length, 2);
      assert.deepEqual(effects, [
        ['setNoteVibrato', .75, 5, voices[1][4]],
        ['setNoteVibrato', .5, 5, voices[0][4]],
        ['setNoteVibrato', 0, 5, voices[0][4]],
      ]);
      assert.equal(local.filter(([kind]) => kind === 'glideNote').length, 0);
    } else assert.deepEqual(local, []);
    if (mode !== 'internal') {
      assert.deepEqual(wire, [
        [0x90,60,86],[0xb0,1,95],[0x90,64,95],[0xb0,1,64],
        [0xb0,1,95],[0x80,64,0],[0xb0,1,0],[0x80,60,0],
      ]);
    } else assert.deepEqual(wire, []);
  }
});

test('tuned Trackpad Y sends isolated CC1 without touching another finger or its pitch bend through sustain', async t => {
  const {engine, wire, route} = setup(t);
  await engine.start();
  engine.setRoute('trackpad', {mode:'midi', output:'peer-midi', tuned:true, members:'5-6'});
  route('helper');
  engine.trackpadOn('first', 60.25, 90, .75);
  engine.trackpadOn('second', 64.5, 99);
  assert.deepEqual(wire.slice(0, 3), [[0xe4,0,72],[0xb4,1,95],[0x94,60,90]]);
  wire.length = 0;
  engine.trackpadMove('second', 64.5, .3);
  engine.trackpadMove('first', 60.25, .9);
  engine.trackpadMove('first', 60.25, .9);
  assert.deepEqual(wire, [[0xb5,1,38],[0xb4,1,114]]);
  engine.control('helper','sustain',1,'pedal');
  wire.length = 0;
  engine.trackpadOff('first');
  engine.trackpadMove('second', 66.2, .3);
  assert.ok(!wire.some(([status]) => (status & 15) === 4 || status === 0xb5));
  engine.releaseControl('helper', 'pedal');
  assert.ok(isMessage(wire,[0x84,60,0]));
  assert.ok(isMessage(wire,[0xb4,1,0]));
  engine.panic();
  assert.ok(isMessage(wire,[0xb5,1,0]));
  assert.equal(engine.tuned.voices.size, 0);
});

test('trackpad drum hits follow the current drum route and gate their assigned MIDI note', async t => {
  const {engine, local, wire, advance} = setup(t);
  await engine.start();
  for (const mode of ['internal','midi','both']) {
    engine.setRoute('drums', {mode, output:'peer-midi', channel:10});
    local.length = 0;
    wire.length = 0;
    engine.drum({voice:'snare', note:115}, 72);
    advance(90);
    assert.deepEqual(local.filter(e=>e[0]==='playDrum'), mode==='midi' ? [] : [['playDrum','snare',72,3,'drum:115']]);
    assert.deepEqual(wire, mode==='internal' ? [] : [[0x99,115,72],[0x89,115,0]]);
  }
});

test('panel controls reach their part, tuned notes and later chord members without losing per-note bends', async t => {
  const {engine,wire,local,route} = setup(t);
  await engine.start(); route('chords');
  engine.setRoute('chords',{tuned:true,members:'5-7'});
  engine.control('chords','resonance',.5,'panel-resonance');
  engine.control('chords','cc:102',.75,'panel-cc:102');
  engine.chordOn('pad',[60.25,63.75]);
  for(const channel of [0,4,5]) {
    assert.ok(isMessage(wire,[0xb0+channel,71,64]));
    assert.ok(isMessage(wire,[0xb0+channel,102,95]));
  }
  engine.control('chords','pitch',.5,'panel-pitch');
  assert.ok(isMessage(wire,[0xe4,127,103]) || isMessage(wire,[0xe4,0,104]));
  assert.ok(isMessage(wire,[0xe5,0,88]));
  engine.releaseControl('chords','panel-pitch');
  assert.ok(isMessage(wire,[0xe4,0,72]));
  assert.ok(isMessage(wire,[0xe5,0,56]));
  engine.control('chords','sustain',1,'panel-sustain');
  engine.chordOff('pad'); assert.equal(engine.tuned.voices.size,2);
  engine.releaseControl('chords','panel-sustain'); assert.equal(engine.tuned.voices.size,0);
  assert.ok(isMessage(wire,[0xb0,64,0]));
  assert.ok(local.some(([method,bus,action])=>method==='setControl' && bus===0 && action==='resonance'));
});

test('air expression multiplies and pitch combines with continuous note glides while using its panel', async t=>{
  const {engine,wire,route}=setup(t);
  await engine.start();route('air');
  engine.air(60,.5);
  engine.control('air','pitch',.25,'panel-pitch');
  engine.control('air','expression',.5,'panel-expression');
  engine.air(60.5,.75);
  assert.ok(isMessage(wire,[0xe3,0,96]));
  assert.ok(isMessage(wire,[0xb3,11,48]));
  engine.releaseControl('air','panel-pitch');
  assert.deepEqual(wire.at(-1),[0xe3,0,80]);
});

test('resetting a family macro preserves a legacy CC claim, other macros and held member notes', async t => {
  const {engine,wire,route}=setup(t);
  await engine.start(); route('chords');
  engine.setRoute('chords',{tuned:true,members:'5-7'});
  engine.control('chords','cc:103',32/127,'axis');
  engine.control('chords','bowPressure',96/127,'panel-bowPressure');
  engine.control('chords','bowPosition',72/127,'panel-bowPosition');
  engine.control('chords','sustain',1,'pedal');
  engine.chordOn('pad',[60.25,63.75]);
  engine.chordOff('pad');
  wire.length=0;
  engine.releaseControl('chords','panel-bowPressure');
  assert.deepEqual(wire,[[0xb0,103,32],[0xb4,103,32],[0xb5,103,32]]);
  assert.equal(engine.tuned.voices.size,2);
  engine.releaseControl('chords','axis');
  assert.deepEqual(wire.slice(3),[[0xb0,103,0],[0xb4,103,0],[0xb5,103,0]]);
  wire.length=0;
  engine.chordOn('extra',[67.25]);
  assert.ok(isMessage(wire,[0xb6,104,72]));
  assert.equal(wire.some(bytes=>bytes[1]===103),false);
});

test('Veridis Quo plays four even arpeggio voices and a separate D–G–A–F–E bass across the turnaround',async t=>{
  const {engine,wire,advance,route}=setup(t);
  const song=SONG_REPERTOIRE.find(s=>s.id==='daft-punk-veridis-quo');
  const {pads}=songBank(song);
  await engine.start();route('chords','arp','bass');
  engine.setTempo(120);
  engine.setTransition({smooth:true,retriggerCommon:true,toleranceMs:50});
  engine.setSequence('arp',{enabled:true,pattern:'up',rate:'1/8'});
  engine.setSequence('bass',{enabled:true,pattern:'root',rate:'1/8'});
  const expected=[[50,57,62,65],[43,55,59,62],[45,52,57,60],[41,53,57,60],[40,52,57,60],[50,57,62,65]];
  const bass=[38,43,45,41,40,38];
  for(const [i,beats] of [4,4,4,2,2,4].entries()){
    wire.length=0;
    if(i)engine.chordOff('order:0',true);
    engine.chordOn('order:0',pads[i].notes);
    await Promise.resolve();
    // Change 1 ms ahead of the next pulse, including at the loop boundary.
    advance(beats*500-(i===0?1:0));
    assert.deepEqual(notesFor(wire,0x90),expected[i]);
    assert.deepEqual(notesFor(wire,0x91),Array(beats/2).fill(expected[i]).flat());
    assert.deepEqual(notesFor(wire,0x92),Array(beats*2).fill(bass[i]));
  }
  engine.chordOff('order:0',false,true);advance(300);
  assert.equal(engine.voices.size,0);
});

test('song changes preserve the timing of the arp, bass and note-triggered drums through short passing notes',async t=>{
  const {engine,wire,steps,advance,route}=setup(t);
  await engine.start();route('chords','arp','bass','drums');
  engine.setTempo(120);
  engine.setSequence('arp',{enabled:true,pattern:'up',rate:'1/16'});
  engine.setSequence('bass',{enabled:true,pattern:'root',rate:'1/16'});
  engine.setDrumPattern(0,{enabled:true,trigger:'notes',latch:false});
  const partSteps=id=>steps.filter(([part,step])=>part===id && step>=0).map(([,step])=>step);
  const change=async notes=>{
    engine.chordOff('order:0',true);
    if(notes)engine.chordOn('order:0',notes);
    await Promise.resolve();
  };
  engine.chordOn('order:0',[41,53,57,60]);
  advance(245);
  await change([40]);
  assert.ok(isMessage(wire,[0x80,41,0]),'old chord stopped immediately');
  advance(125);
  await change([38,50,53,57]);
  advance(10);
  for(const id of ['arp','bass','rhythm'])assert.deepEqual(partSteps(id),[0,1,2,3],id);
  assert.deepEqual(notesFor(wire,0x92),[41,41,40,38]);
  await change(null);
  assert.equal(engine.seq.origin,null);
  assert.equal(engine.voices.size,0);
  advance(600);
  assert.deepEqual(partSteps('rhythm'),[0,1,2,3]);
});

test('Helper keyboard plays a solo above the backing chord and its notes keep their own channel',async t=>{
  const {engine,wire,advance,route}=setup(t);
  await engine.start();route('chords','helper','bass','arp');
  engine.setTempo(120);
  engine.setRoute('helper',{channel:7});
  engine.setSequence('bass',{enabled:true,pattern:'root',rate:'1/16'});
  engine.setSequence('arp',{enabled:true,pattern:'up',rate:'1/16'});
  engine.chordOn('latch',[60,64,67]);
  engine.setHelperKeyboardThrough(true);
  engine._input([0x90,74,100]);
  advance(126);
  assert.deepEqual(notesFor(wire,0x96),[74]);
  assert.deepEqual(notesFor(wire,0x92),[36,36]);
  assert.deepEqual(notesFor(wire,0x91),[60,64]);
  engine._input([0x80,74,0]);
  assert.deepEqual(notesFor(wire,0x86),[74]);
  engine.chordOff('latch');
  assert.equal(engine.voices.size,0);
});

test('new frets faster than the MIDI timer still travel from the interpolated pitch', async t => {
  const {engine,wire,advance}=setup(t);
  await engine.start();
  engine.setRoute('trackpad',{mode:'both',output:'peer-midi',tuned:true,members:'5'});
  engine.trackpadOn('solo',67,96);
  const move=n=>engine.trackpadMove('solo',67+n*12/53,0,'fretted',36);
  const heard=()=>{
    const [,a,b]=wire.findLast(([s])=>s===0xe4);
    return 67+2*(a+128*b-8192)/8191;
  };
  move(9);
  advance(4);move(13);
  const first=67+(9*12/53)*4/36;
  assert.ok(Math.abs(heard()-first)<.0002);
  advance(4);move(0);
  const second=first+(67+13*12/53-first)*4/36;
  assert.ok(Math.abs(heard()-second)<.0002);
  advance(36);
  assert.equal(heard(),67);
  assert.deepEqual(notesFor(wire,0x94),[67]);
  engine.trackpadOff('solo');
  wire.length=0;advance(100);assert.deepEqual(wire,[]);
});

test('combined panel and trackpad bends use the sounding pitch across MIDI limits', async t => {
  const {engine,wire,advance}=setup(t);
  await engine.start();
  engine.setRoute('trackpad',{mode:'both',output:'peer-midi',tuned:true,members:'5'});
  const pitch=()=>{
    const key=notesFor(wire,0x94).at(-1);
    const [,lsb,msb]=wire.findLast(([s])=>s===0xe4);
    const bend=lsb+128*msb-8192;
    return key+2*bend/(bend<0?8192:8191);
  };
  const to=67+9*12/53;
  engine.control('trackpad','pitch',.5,'wheel');
  engine.trackpadOn('solo',67,95);
  engine.trackpadMove('solo',to,0,'fretted',36);
  for(let ms=5;ms<=35;ms+=5){
    advance(5);
    assert.ok(Math.abs(pitch()-(68+(to-67)*ms/36))<.0002,'clipped bend at '+ms+' ms, got '+pitch());
  }
  advance(1);
  assert.ok(Math.abs(pitch()-(to+1))<.0002);
  engine.control('trackpad','pitch',1,'wheel');
  assert.ok(Math.abs(pitch()-(to+2))<.0002);
  engine.releaseControl('trackpad','wheel');
  assert.ok(Math.abs(pitch()-to)<.0002);
  engine.trackpadOff('solo');
  assert.deepEqual(notesFor(wire,0x94),notesFor(wire,0x84));
  engine.control('trackpad','pitch',1,'wheel');
  engine.trackpadOn('fresh',to,90);
  assert.ok(Math.abs(pitch()-(to+2))<.0002);
  engine.trackpadOff('fresh');
});

test('a pedal-held trackpad voice stops sliding at lift between two MIDI ticks', async t => {
  const {engine,wire,advance}=setup(t);
  await engine.start();
  engine.setRoute('trackpad',{mode:'both',output:'peer-midi',tuned:true,members:'5'});
  engine.control('trackpad','sustain',1,'pedal');
  engine.trackpadOn('held',67,95);
  engine.trackpadMove('held',67+9*12/53,0,'fretted',36);
  advance(13);
  engine.trackpadOff('held');
  const [,a,b]=wire.findLast(([s])=>s===0xe4);
  assert.ok(Math.abs(2*(a+128*b-8192)/8191-9*12/53*13/36)<.0002);
  wire.length=0;
  advance(100);
  assert.deepEqual(wire,[]);
  engine.releaseControl('trackpad','pedal');
  assert.deepEqual(wire.filter(([s])=>(s&15)===4),[[0x84,67,0],[0xe4,0,64]]);
  assert.equal(engine.tuned.voices.size,0);
});

test('lifting just past the member limit never strikes a new key under sustain', async t=>{
  const {engine,wire,local,advance}=setup(t);
  await engine.start();
  engine.setRoute('trackpad',{mode:'both',output:'peer-midi',tuned:true,members:'5-6'});
  engine.control('trackpad','sustain',1,'pedal');
  engine.trackpadOn('a',60.25,96);
  engine.trackpadOn('b',65.33,94);
  engine.trackpadMove('a',72.25,.3,'fretted',36);
  advance(9);
  const before=wire.findLast(([s])=>s===0xe4);
  wire.length=0;
  engine.trackpadOff('a');advance(100);
  assert.deepEqual(wire,[]);
  const [,lo,hi]=before;
  const held=60+2*(lo+128*hi-8192)/8191;
  const freeze=local.findLast(([action])=>action==='noteOff');
  assert.ok(Math.abs(freeze[4]-held)<.0002);
  engine.releaseControl('trackpad','pedal');
  assert.deepEqual(wire.filter(([s])=>s>>4===8),[[0x84,60,0]]);
  engine.trackpadOff('b');
  assert.equal(engine.tuned.voices.size,0);
});
