// SPDX-License-Identifier: AGPL-3.0-or-later
import test from 'node:test';
import assert from 'node:assert/strict';
import {MacStudioEngine, pitchAtX, trackpadLayout, vibratoDepth, DEFAULT_DRUMS} from '../../docs/mac-studio/engine.js';

function setup(t, options = {}) {
  const messages = [], local = [], ports = [], input = [], timers = new Map();
  let count = 0;
  const audio = {start:async () => true};
  for (const method of ['setControl','setMaster','stopPlayer','noteOn','noteOff','glideNote','setNoteVibrato','playDrum','panic','releasePrefix']) {
    audio[method] = (...args) => local.push([method,...args]);
  }
  const engine = new MacStudioEngine({audio, clock:{
    setTimer(fn) { timers.set(++count, fn); return count; }, clearTimer(id) { timers.delete(id); },
  }, nativeSend:msg => messages.push(msg), onPorts:list => ports.push(list), onInput:e => input.push(e), ...options});
  t.after(() => engine.panic());
  const channelMessages = () => messages.filter(m => m.type === 'midi').map(m => m.bytes);
  const packet = bytes => engine.nativeMessage({type:'midiIn', bytes});
  return {engine, local, messages, channelMessages, packet, ports, timers, input};
}

const endpoints = {type:'ports', inputs:[{id:'piano',name:'USB piano'}], outputs:[{id:'daw',name:'Logic'}, {id:'synth',name:'Synth'}]};
const contains = (packets, expected) => packets.some(bytes => JSON.stringify(bytes)===JSON.stringify(expected));

test('native ports keep their IDs, deliver packets only to selected input, and clear held keys on unplug', async t => {
  const {engine, messages, packet, channelMessages, input, ports} = setup(t);
  engine.nativeMessage(endpoints);
  await engine.connectMIDI();
  assert.deepEqual(ports.at(-1).outputs.map(o => o.id), ['daw','synth']);
  assert.equal(packet([0x90,60,90]), false);
  await engine.start();
  assert.ok(engine.setOutput({mode:'midi',output:'daw',channel:3}));
  assert.equal(await engine.setInput('piano'), true);
  assert.deepEqual(messages.at(-1), {type:'midiInput', port:'piano'});
  assert.equal(engine.nativeMessage({type:'midiIn',port:'wrong',bytes:[0x90,60,90]}), false);
  assert.equal(packet([0x90,60]), false);
  assert.equal(packet([0x91,60,90]), true);
  assert.deepEqual(input.at(-1), {type:'note', channel:2, note:60, velocity:90});
  assert.deepEqual(channelMessages().at(-1), [0x92,60,90]);
  packet([0xe1,127,127]); packet([0xb1,17,82]);
  assert.ok(contains(channelMessages(),[0xe2,127,127]));
  assert.ok(contains(channelMessages(),[0xb2,17,82]));
  assert.deepEqual(input.at(-2), {type:'pitch',channel:2,value:1});
  assert.deepEqual(input.at(-1), {type:'cc',channel:2,controller:17,value:82});
  engine.nativeMessage({...endpoints,inputs:[]});
  assert.ok(contains(channelMessages(),[0x82,60,0]));
  assert.equal(engine.midi.selectedInput, '');
  assert.equal(packet([0x91,62,90]), false);
});

test('fractional note presses, independent slides and vibrato are correctly routed to local, MIDI or both', async t => {
  const {engine, local, messages, channelMessages} = setup(t);
  await engine.connectMIDI(); engine.nativeMessage(endpoints); await engine.start();
  for (const mode of ['internal','both','midi']) {
    assert.ok(engine.setOutput({mode,output:'daw',channel:1,tuned:true,members:'5-6'}));
    local.length=0; messages.length=0;
    engine.trackpadOn('A',60.25,96,.25); engine.trackpadOn('B',64.15,90);
    engine.trackpadMove('A',60.5,.5); engine.trackpadOff('A'); engine.trackpadOff('B');
    const packets = channelMessages();
    if (mode === 'internal') assert.deepEqual(packets, []);
    else {
      assert.ok(contains(packets,[0x94,60,96]));assert.ok(contains(packets,[0x95,64,90]));
      assert.ok(contains(packets,[0xe4,0,80]));assert.ok(contains(packets,[0xb4,1,64]));
      assert.ok(contains(packets,[0x84,60,0]));assert.ok(contains(packets,[0x85,64,0]));
    }
    if (mode === 'midi') assert.equal(local.length,0);
    else {
      assert.ok(local.some(([method,p]) => method === 'glideNote' && p === 60.5));
      assert.ok(local.some(([method,d]) => method === 'setNoteVibrato' && d === .5));
    }
  }
  const layout=trackpadLayout({scale:'major',root:7,octave:4,mode:'fretless'});
  assert.equal(pitchAtX(layout,.5),73); assert.equal(vibratoDepth(.8,.4),1);
});

test('independently owned hold and lock and the physical sustain pedal preserve microtonal members', async t => {
  const {engine, packet, channelMessages, messages} = setup(t);
  await engine.connectMIDI(); engine.nativeMessage(endpoints); await engine.start();
  engine.setOutput({mode:'both',output:'daw',tuned:true,members:'5-7'});
  await engine.setInput('piano');
  engine.trackpadOn('id',60.4); engine.setHelper('sustain',1,'hold'); engine.setHelper('sustain',1,'lock');
  packet([0xb0,64,127]);engine.trackpadOff('id');
  engine.releaseHelper('hold');engine.releaseHelper('lock');
  assert.ok(!contains(channelMessages(),[0x84,60,0]));
  packet([0xb0,64,0]);assert.ok(contains(channelMessages(),[0x84,60,0]));
  messages.length=0;
  engine.trackpadOn('id',64); packet([0xe0,0,96]); engine.trackpadOff('id');
  assert.ok(contains(channelMessages(),[0xe4,0,96]));
});

test('arbitrary CC helpers restore the previous owner and drums have explicit channel and note gates', async t => {
  const {engine, channelMessages, messages, local, timers} = setup(t);
  await engine.connectMIDI();engine.nativeMessage(endpoints);await engine.start();
  engine.setOutput({mode:'both',output:'daw',channel:8,drumChannel:12});
  messages.length=0;local.length=0;
  assert.equal(engine.setHelper('cc',.5,'a',21),true);
  engine.setHelper('cc',1,'b',21);engine.releaseHelper('b');engine.releaseHelper('a');
  assert.deepEqual(channelMessages(),[[0xb7,21,64],[0xb7,21,127],[0xb7,21,64],[0xb7,21,0]]);
  engine.drum(DEFAULT_DRUMS[0],84);
  assert.deepEqual(channelMessages().at(-1),[0x9b,36,84]);
  assert.ok(local.some(ev => ev[0] === 'playDrum' && ev[1] === 'kick'));
  for (const callback of [...timers.values()]) callback();
  assert.ok(contains(channelMessages(),[0x8b,36,0]));
});

test('an invalid pool leaves a playing route intact; a valid change silences the old port and routes new contacts', async t => {
  const {engine, messages} = setup(t);
  await engine.connectMIDI();engine.nativeMessage(endpoints);await engine.start();
  engine.setOutput({mode:'midi',output:'daw',channel:1,tuned:true,members:'5-6'});
  engine.trackpadOn('held',61.25); const count=messages.length;
  assert.equal(engine.setOutput({members:'1'}),false);assert.equal(messages.length,count);
  assert.equal(engine.trackpadVoices.size,1);
  assert.ok(engine.setOutput({output:'synth',channel:5}));
  assert.equal(engine.trackpadVoices.size,0);
  assert.ok(messages.some(m => m.port === 'daw' && m.bytes?.[0] === 0x84));
  engine.trackpadOn('new',67.1);
  assert.ok(messages.at(-1).port === 'synth');
  engine.panic(); assert.equal(engine.tuned.voices.size,0);
});

test('the browser MIDI path plays a selected keyboard and prevents an IAC input from echoing to its matching output', async t => {
  const sent=[], output={id:'out',name:'IAC Bus 1',state:'connected',send:bytes => sent.push([...bytes])};
  const input={id:'in',name:'IAC Bus 1',state:'connected'};
  const access={inputs:new Map([['in',input]]),outputs:new Map([['out',output]])};
  const {engine,local}=setup(t,{nativeSend:undefined,requestMIDIAccess:async () => access});
  await engine.connectMIDI();await engine.start();engine.setOutput({mode:'both',output:'out'});
  await engine.setInput('in');sent.length=0;
  input.onmidimessage({data:[0x90,72,99]});input.onmidimessage({data:[0xb0,11,82]});input.onmidimessage({data:[0xe0,0,92]});
  input.onmidimessage({data:[0x80,72,0]});
  assert.ok(local.some(e=>e[0]==='noteOn' && e[1]===72)); assert.deepEqual(sent,[]);
  input.name='USB Keys';
  input.onmidimessage({data:[0x90,60,80]});input.onmidimessage({data:[0x80,60,0]});
  assert.deepEqual(sent,[[0x90,60,80],[0x80,60,0]]);
});

test('fixed source channels and independent DAW pedals reserve their channel across other tuned contacts', async t=>{
  const {engine,channelMessages,messages,local}=setup(t);
  engine.nativeMessage(endpoints);await engine.connectMIDI();await engine.start();
  engine.setOutput({mode:'both',output:'daw',channel:1,tuned:true,members:'5-7'});
  const profiles={trackpad:{surfaceChannel:0},mouse:{surfaceChannel:5,separateSustain:true}};
  messages.length=0;local.length=0;
  engine.surfaceNoteOn('p',60.25,92,0,'trackpad',profiles);
  engine.surfaceNoteOn('m',66.4,85,0,'mouse',profiles);
  engine.setSurfacePedal('mouse','foot',true,profiles);engine.trackpadOff('m');
  assert.ok(contains(channelMessages(),[0x95,60,92]));
  assert.ok(contains(channelMessages(),[0x94,66,85]));
  assert.ok(contains(channelMessages(),[0x84,66,0]));
  assert.deepEqual(channelMessages().filter(b=>b[1]===64 && (b[0]&0xf0)===0xb0),[[0xb4,64,127]]);
  engine.setSurfacePedal('mouse','foot',false,profiles);
  assert.deepEqual(channelMessages().at(-1),[0xb4,64,0]);
  assert.ok(local.some(e=>e[0]==='noteOn' && e[1]===66.4));
  engine.trackpadMove('p',60.5);engine.trackpadOff('p');
  assert.ok(contains(channelMessages(),[0x85,60,0]));
});

test('claiming an already sounding member channel preserves its original note until lift', async t=>{
  const notices=[];const {engine,messages,local}=setup(t,{onNotice:value=>notices.push(value)});
  engine.nativeMessage(endpoints);await engine.connectMIDI();await engine.start();
  engine.setOutput({mode:'both',output:'daw',channel:1,tuned:true,members:'5-6'});
  const profiles={trackpad:{surfaceChannel:0},mouse:{surfaceChannel:0}};
  engine.surfaceNoteOn('pad',64.25,96,0,'trackpad',profiles);
  profiles.mouse.surfaceChannel=5;profiles.mouse.separateSustain=true;
  messages.length=0;local.length=0;
  engine.surfaceNoteOn('mouse',71,88,0,'mouse',profiles);engine.setSurfacePedal('mouse','pedal',true,profiles);
  assert.deepEqual(messages,[]);assert.ok(notices.includes('memberConflict'));
  assert.ok(local.some(e=>e[0]==='noteOn' && e[1]===71));
  engine.trackpadOff('mouse');engine.trackpadOff('pad');
  assert.ok(messages.some(m=>m.bytes?.[0]===0x84 && m.bytes[1]===64));
});

test('shared pedals cover both fixed DAW channels before a note; independent owners release separately', async t=>{
  const profiles={trackpad:{surfaceChannel:2},mouse:{surfaceChannel:7}};
  const {engine,messages,channelMessages}=setup(t,{getProfiles:()=>profiles});
  engine.nativeMessage(endpoints);await engine.connectMIDI();await engine.start();
  engine.setOutput({mode:'midi',output:'daw',channel:1,tuned:false});
  messages.length=0;
  engine.setSurfacePedal('trackpad','hold',true,profiles);
  for(const status of [0xb0,0xb1,0xb6])assert.ok(contains(channelMessages(),[status,64,127]));
  profiles.mouse.separateSustain=true;engine.setSurfacePedal('mouse','mouse-pressure',true,profiles);
  engine.releaseHelper('hold');
  for(const status of [0xb0,0xb1])assert.ok(contains(channelMessages(),[status,64,0]));
  assert.ok(!contains(channelMessages(),[0xb6,64,0]));
  engine.releaseHelper('mouse-pressure');
  assert.deepEqual(channelMessages().at(-1),[0xb6,64,0]);
});
