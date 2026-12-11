// SPDX-License-Identifier: AGPL-3.0-or-later
import test from 'node:test';
import assert from 'node:assert/strict';
import {SoundEngine} from '../Resources/mobile-studio/audio.js';

import {MusicEngine} from '../Resources/mobile-studio/music.js';
import {PeerSound, validSoundEvent} from '../Resources/mobile-studio/peer-sound.js';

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

function setup(t) {
  const wire = [], local = [];
  const {clock, advance} = fakeClock();
  const audio = {start: async () => true};
  for (const method of ['setControl','setMaster','setMixLevel','stopPlayer','noteOn','noteOff','glideNote','setNoteVibrato','panic']) {
    audio[method] = (...args) => local.push([method, ...args]);
  }
  const engine = new MusicEngine({audio, clock});
  engine.setPeerOutput(bytes => wire.push([...bytes]));
  t.after(() => engine.panic());
  return {engine, wire, local, advance};
}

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

test('paired Pocket bank follows the same duration and keeps Y independent of pitch',async t=>{
  const {engine,local}=setup(t);
  await engine.start();
  const receiver=new PeerSound(engine);
  const received=[];
  receiver.audio={
    glideNote:(...args)=>received.push(['pitch',...args]),
    setNoteVibrato:(...args)=>received.push(['Y',...args]),
  };
  engine.trackpadOn('left',67);
  engine.mirror=packet=>{ if(packet[0]==='move') assert.ok(receiver.receive(packet)); };
  engine.trackpadMove('left',69.04,.5,'fretted',36);
  engine.trackpadMove('left',69.04,.7,'fretted',36);
  const key=engine.trackpadVoices.get('left').key;
  assert.deepEqual(received,[['pitch',69.04,5,key,36],['Y',.5,5,key],['Y',.7,5,key]]);
  assert.deepEqual(local.filter(([kind])=>kind==='glideNote'),[['glideNote',69.04,5,key,36]]);
  assert.ok(receiver.receive(['move',key,68,.6])); // older four-field packets
  assert.equal(received.at(-2)[1],68);
  for (const ms of [-1,161,NaN,Infinity,'36']) assert.equal(validSoundEvent(['move',key,68,.6,ms]),false);
  engine.trackpadOff('left');
});

const hz = note => 440 * 2 ** ((note - 69) / 12);
const near = (actual, expected) => assert.ok(Math.abs(actual-expected) < 1e-8, actual+' ≠ '+expected);

function parameter() {
  // Leave value stale to catch retargeting from the wrong audio quantum.
  const events = [];
  return {value:440, events,
    cancelScheduledValues: t => events.push(['cancel',t]),
    setValueAtTime: (v,t) => events.push(['set',v,t]),
    exponentialRampToValueAtTime: (v,t) => events.push(['exp',v,t]),
    setTargetAtTime: (v,t,s) => events.push(['smooth',v,t,s]),
  };
}
function setupAudio() {
  const audio = new SoundEngine();
  audio.context = {state:'running', currentTime:2, sampleRate:48000};
  const add = (key, note) => {
    const pitched = [1,2.77].map(multiple=>({multiple,osc:{frequency:parameter(),detune:parameter()}}));
    const voice = {hz:hz(note),pitched};
    audio._players[5].keys.set(key,voice);
    return voice;
  };
  return {audio,left:add('left',67),right:add('right',73.25)};
}

test('timed glide follows fractional pitches and reverses at the exact held pitch for this contact only',()=>{
  const {audio,left,right} = setupAudio();
  const a = 67 + 9 * 12 / 53, b = 67 + 13 * 12 / 53;
  audio.glideNote(a,5,'left',100);
  audio.context.currentTime = 2.025;
  audio.glideNote(b,5,'left',100);
  audio.context.currentTime = 2.075;
  audio.glideNote(67,5,'left',50);
  const at25 = 67 + (a-67)/4;
  for (const {osc,multiple} of left.pitched) {
    const events = osc.frequency.events;
    assert.deepEqual(events.map(e=>e[0]),Array(3).fill(['cancel','set','exp']).flat());
    const pitches = [67,a,at25,b,(at25+b)/2,67];
    events.filter(e=>e[0]!=='cancel').forEach((e,i)=>near(e[1],hz(pitches[i])*multiple));
    near(events[2][2],2.1);
    near(events[8][2],2.125);
    assert.deepEqual(osc.detune.events,[]);
  }
  assert.ok(right.pitched.every(t=>!t.osc.frequency.events.length));
  audio.context.currentTime = 2.2;
  audio.glideNote(a,5,'left',100);
  near(left.pitched[0].osc.frequency.events.at(-2)[1],hz(67));
});

test('default and zero duration preserve continuous smoothing and cancel any pending timed target',()=>{
  const {audio,left} = setupAudio();
  const events = left.pitched[0].osc.frequency.events;
  audio.glideNote(68,5,'left');
  assert.deepEqual(events,[['smooth',hz(68),2,.018]]);
  audio.context.currentTime = 2.018;
  audio.glideNote(70.1,5,'left',80);
  const current = hz(68)+(hz(67)-hz(68))*Math.exp(-1);
  near(events[2][1],current);
  audio.context.currentTime = 2.058;
  audio.glideNote(69,5,'left',0);
  assert.deepEqual(events.at(-3),['cancel',2.058]);
  near(events.at(-2)[1],Math.sqrt(current*hz(70.1)));
  assert.deepEqual(events.at(-1),['smooth',440,2.058,.018]);
  audio._players[5].keys.delete('left');
  const count = events.length;
  audio.glideNote(71,5,'left',60);
  assert.equal(events.length,count);
});
const notesFor = (wire,status)=>wire.filter(bytes=>bytes[0]===status).map(([,note])=>note);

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

test('pedal holds the actual pitch at lift, cancelling the unfinished target',()=>{
  const {audio,left,right}=setupAudio();
  audio._players[5].controls.sustain=1;
  audio.glideNote(67+9*12/53,5,'left',36);
  audio.context.currentTime=2.013;
  audio.noteOff(67,5,'left');
  const expected=hz(67+9*12/53*13/36);
  near(left.hz,expected);
  for(const {osc,multiple} of left.pitched){
    const events=osc.frequency.events;
    assert.equal(events.at(-2)[0],'cancel');
    assert.equal(events.at(-1)[0],'set');
    near(events.at(-1)[1],expected*multiple);
  }
  assert.ok(right.pitched.every(t=>!t.osc.frequency.events.length));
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
