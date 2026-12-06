import test from 'node:test';
import assert from 'node:assert/strict';
import {MusicEngine, DRUM_NOTES, DEFAULT_CHANNELS, PATTERNS} from '../../docs/mobile-studio/music.js';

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
  for (const method of ['setControl','setMaster','stopPlayer','noteOn','noteOff','glideAir','playDrum','panic']) {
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
  assert.deepEqual(DEFAULT_CHANNELS,{chords:1,arp:2,bass:3,drums:10,air:4,helper:1});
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
