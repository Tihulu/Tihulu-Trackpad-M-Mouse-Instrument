// SPDX-License-Identifier: AGPL-3.0-or-later
import test from 'node:test';
import assert from 'node:assert/strict';
import {panelControls} from '../../docs/mobile-studio/panel-controls.js';
import {Performance} from '../../docs/gamepad-studio/performance.js';
import {MidiManager} from '../../docs/gamepad-studio/midi.js';
import {createPlayer,sanitizePlayer,rolePreset} from '../../docs/gamepad-studio/core.js';
import {PianoEngine} from '../../docs/scale-piano/engine.js';
import {createGestureOutput} from '../../docs/camera/output.mjs';

const lastCC=(messages,cc,channel=1)=>messages.findLast(m=>m[0]===0xb0+channel-1&&m[1]===cc)?.[2];
const attacks=messages=>messages.filter(m=>(m[0]&0xf0)===0x90&&m[2]>0);
function midiPort(id='port'){
  const messages=[];
  return {messages,port:{id,name:id,state:'connected',send:m=>messages.push([...m])}};
}
function gamepad(){
  const {port,messages}=midiPort();
  const players=[0,1,2,3].map(createPlayer);
  for(const p of players)Object.assign(p,{role:'pads',output:'both',midiOutput:port.id,channel:p.id+2,worldBank:{midi:'nearest'}});
  const audioEvents=[];
  const audio={setControl:(...data)=>audioEvents.push(['control',...data]),noteOn:(...data)=>audioEvents.push(['on',...data]),
    noteOff:(...data)=>audioEvents.push(['off',...data]),releasePrefix:(...data)=>audioEvents.push(['release',...data]),
    releaseInputNotes:(...data)=>audioEvents.push(['input-release',...data]),playDrum(){},panic(){}};
  const midi=new MidiManager();midi.access={inputs:new Map(),outputs:new Map([[port.id,port]])};
  const engine=new Performance({audio,midi,getPlayers:()=>players});engine.running=true;
  return {engine,midi,players,messages,audioEvents};
}
function piano(){
  const {port,messages}=midiPort();
  const engine=new PianoEngine({createContext:()=>{throw Error('MIDI must not request audio');}});
  engine.configure({mode:'midi',output:port});return {engine,port,messages};
}

test('Controller routes every named panel CC to the selected player and local parameter',()=>{
  const {engine,messages,audioEvents}=gamepad();
  for(const spec of panelControls.filter(s=>s.cc!=null)){
    const value=spec.initial===127?37:117;
    engine.control(2,spec.action,value/127,'panel:'+spec.action,'midi-panel');
    assert.equal(lastCC(messages,spec.cc,4),value,spec.action);
    assert.ok(audioEvents.some(([kind,target,action,level])=>kind==='control'&&target===2&&action===spec.action&&level===value/127),spec.action);
  }
  assert.ok(messages.every(m=>(m[0]&15)===3));
  engine.panic();
});

test('Controller panel release restores another owner, half pedal and its original MIDI route',()=>{
  const {engine,midi,players,messages}=gamepad();
  engine.control(1,'brightness',.25,'gamepad:rx','gamepad');
  engine.control(1,'brightness',.75,'panel:brightness','midi-panel');
  engine.releasePanelControl(1,'panel:brightness');
  assert.equal(lastCC(messages,74,3),32);
  engine.control(1,'cc:64',.3,'half-damper','gamepad');
  engine.control(1,'sustain',true,'panel:sustain','midi-panel');
  engine.releasePanelControl(1,'panel:sustain');
  assert.equal(lastCC(messages,64,3),38);
  engine.control(1,'sustain',true,'physical','gamepad');
  engine.control(1,'sustain',true,'panel:sustain','midi-panel');
  players[1].channel=7;
  engine.releasePanelControl(1,'panel:sustain');
  assert.equal(midi.sustainActive('port',3),true);
  assert.equal(messages.some(m=>m[0]===0xb6),false,'release does not address the new route');
  engine.releasePanelControl(1,'physical');
  assert.equal(lastCC(messages,64,3),38);
  engine.panic();
});

test('Controller range keeps fractional pitches, serializes and leaves another player/input owner intact',()=>{
  const {engine,players,audioEvents}=gamepad();
  players[0].buttons[0]={type:'chord',notes:[59.75,60.25,64.5,72.25],mode:'hold'};
  engine.inputNote(0,6,90,'input:shared:1:6');
  engine.inputNote(1,60,90,'input:shared:1:60');
  engine.control(0,'bowPressure',.7,'panel:bowPressure','midi-panel');
  engine.control(0,'brightness',.3,'physical','gamepad');
  engine.control(0,'brightness',.6,'panel:brightness','midi-panel');
  engine.control(0,'brightness',.4,'physical','gamepad');
  assert.equal(engine.setNoteRange(0,{low:60,high:72}),true);
  assert.ok(engine.inputNotes.has('input:shared:1:60'),'similar key prefix is not a target match');
  assert.equal(engine.inputNotes.has('input:shared:1:6'),false);
  assert.ok([...engine.controlRoutes.values()].some(r=>r.action==='bowPressure'&&r.value===.7));
  assert.deepEqual(audioEvents.filter(e=>e[0]==='control'&&e[2]==='brightness').at(-1),['control',0,'brightness',.4]);
  engine.button(0,0,true);
  assert.deepEqual(audioEvents.filter(e=>e[0]==='on'&&e[3]===0).slice(-2).map(e=>e[1]),[60.25,64.5]);
  const saved=sanitizePlayer(players[0],0);
  assert.deepEqual(saved.noteRange,{low:60,high:72});
  assert.deepEqual(rolePreset('helper',0,saved).noteRange,saved.noteRange);
  assert.equal(engine.setNoteRange(0,{low:72,high:60}),false);
  assert.deepEqual(players[0].noteRange,{low:60,high:72});
  assert.equal(engine.setNoteRange(0,null),true);engine.panic();
});

test('Scale Piano sends all named panel CCs, restores earlier owners and ORs pedals',()=>{
  const {engine,messages}=piano();
  for(const spec of panelControls.filter(s=>s.cc!=null)){
    const value=spec.initial===127?37:117;
    assert.equal(engine.control(spec.action,value,'panel:'+spec.action),true);
    assert.equal(lastCC(messages,spec.cc),value,spec.action);
  }
  engine.control('brightness',31,'physical');engine.control('cc:74',88,'panel:cutoff');
  engine.releaseControl('panel:cutoff');assert.equal(lastCC(messages,74),31);
  engine.control('sustain',127,'physical');engine.control('sustain',127,'panel:pedal');
  engine.releaseControl('panel:pedal');assert.equal(engine.controls.sustain,127);
  engine.releaseSource('physical');assert.equal(engine.controls.sustain,0);
  engine.panic();
});

test('Scale Piano note range cuts excluded sustained notes and never quantizes allowed pitches',()=>{
  const {engine,messages}=piano();
  engine.noteOn('low',60.25);engine.noteOn('high',75.75);engine.control('sustain',127,'physical');engine.noteOff('high');
  engine.control('tapeWow',77,'panel:wow');
  assert.equal(engine.setNoteRange({low:60,high:72}),true);
  assert.equal(engine.activeCount,1);assert.equal(engine.held.get('low').pitch,60.25);
  assert.equal(engine.controls.tapeWow,77);assert.equal(engine.controls.sustain,127);
  assert.ok(messages.some(([s,c,v])=>s===0xb2&&c===120&&v===0));
  assert.equal(engine.noteOn('outside',72.25),false);
  assert.equal(engine.noteOn('low',75),false);assert.equal(engine.held.has('low'),false,'rejected retrigger releases old key ownership');
  engine.control('sustain',0,'physical');assert.equal(engine.activeCount,0);
  assert.equal(engine.setNoteRange({low:-1,high:72}),false);assert.deepEqual(engine.noteRange,{low:60,high:72});
  engine.setNoteRange(null);assert.equal(engine.noteOn('reset',75.75),true);engine.panic();
});

test('Scale Piano retries disconnected panel control cleanup on the original port without requiring a note',()=>{
  const {engine,port,messages}=piano();
  engine.control('tapeWow',91,'panel:wow');engine.control('sustain',127,'panel:pedal');
  port.state='disconnected';const other=midiPort('other');engine.configure({output:other.port});
  assert.equal(engine.activeCount,0);messages.length=0;port.state='connected';engine.configure({output:port});
  assert.equal(lastCC(messages,17),0);assert.equal(lastCC(messages,64),0);
  assert.equal(attacks(messages).length,0);assert.equal(engine.controlDebts.size,0);
});

test('Hand panel family controls use the real MIDI channel and preserve gesture/pedal ownership',async()=>{
  const {port,messages}=midiPort();
  const output=await createGestureOutput({mode:'midi',port,channel:5,controllers:['filter','sustain']});
  output.updateControls([60],{filter:.2,sustain:1});
  for(const spec of panelControls.filter(s=>s.cc!=null)){
    const value=spec.initial===127?37:117;
    assert.equal(output.panelControl(spec.action,value/127,'panel:'+spec.action),true);
    assert.equal(lastCC(messages,spec.cc,5),value,spec.action);
  }
  output.releasePanelControl('panel:brightness');assert.equal(lastCC(messages,74,5),25);
  output.panelControl('sustain',1,'panel:pedal');output.releasePanelControl('panel:pedal');
  assert.equal(lastCC(messages,64,5),127);
  output.updateControls([],{filter:.2,sustain:0});assert.equal(lastCC(messages,64,5),0);
  await output.close();
  assert.equal(lastCC(messages,74,5),64);
  assert.equal(lastCC(messages,17,5),0);
});

test('Hand limits affect camera and physical keyboard, while physical sustain survives panel release',async()=>{
  const {port,messages}=midiPort();
  const input=new EventTarget();Object.assign(input,{id:'usb',name:'USB keys',type:'input',state:'connected',open:async()=>{}});
  const send=(...data)=>{const event=new Event('midimessage');event.data=data;input.dispatchEvent(event);};
  const output=await createGestureOutput({mode:'midi',port,channel:1,controllers:['modulation'],keyboardInput:input});
  send(0x90,48,90);send(0x90,67,91);send(0xb0,64,127);
  output.panelControl('sustain',1,'panel:pedal');output.releasePanelControl('panel:pedal');
  assert.equal(lastCC(messages,64),127);
  assert.equal(output.setNoteRange({low:60,high:72}),true);
  assert.ok(messages.some(m=>m[0]===0x80&&m[1]===48));
  assert.ok(messages.some(m=>m[0]===0x80&&m[1]===67));
  messages.length=0;send(0x90,48,90);send(0x90,72,89);output.update([59,60,73]);
  assert.deepEqual(attacks(messages).map(m=>m[1]),[72,60]);
  send(0x80,72,0);send(0xb0,64,0);assert.equal(lastCC(messages,64),0);
  output.panelControl('tapeWow',.5,'panel:wow');send(0xb0,17,100);
  output.releasePanelControl('panel:wow');assert.equal(lastCC(messages,17),100);
  send(0xb0,121,0);assert.equal(lastCC(messages,17),0);
  assert.equal(output.setNoteRange({low:72,high:60}),false);
  await output.close();
});

test('Hand limits preserve independent fractional pitch bends on camera voice channels',async()=>{
  const {port,messages}=midiPort();
  const output=await createGestureOutput({mode:'midi',port,channel:5,microtonal:true,noteRange:{low:60,high:72}});
  output.update([59.75,60.25,71.5,72.25]);
  const notes=attacks(messages);assert.deepEqual(notes.map(m=>m[1]),[60,72]);
  for(const [index,note] of notes.entries()){
    const bend=messages.findLast(m=>m[0]===0xe0+(note[0]&15));
    assert.equal(bend[1]+128*bend[2],index===0?9216:6144);
  }
  output.setNoteRange({low:60,high:70});
  assert.ok(messages.some(m=>(m[0]&0xf0)===0x80&&m[1]===72));
  await output.close();
});

test('Hand panel temporarily adopts a physical half pedal and restores its exact value without duplicate cleanup',async()=>{
  const {port,messages}=midiPort();
  const input=new EventTarget();Object.assign(input,{id:'usb',name:'USB keys',type:'input',state:'connected'});
  const output=await createGestureOutput({mode:'midi',port,controllers:['modulation'],keyboardInput:input});
  input.dispatchEvent(Object.assign(new Event('midimessage'),{data:[0xb0,64,88]}));
  assert.deepEqual(messages,[[0xb0,64,88]]);
  output.panelControl('sustain',1,'panel:pedal');assert.equal(lastCC(messages,64),127);
  output.releasePanelControl('panel:pedal');assert.equal(lastCC(messages,64),88);
  messages.length=0;output.silence();assert.deepEqual(messages,[],'hand loss keeps the physical pedal');
  await output.close();assert.deepEqual(messages,[[0xb0,64,0]],'one owner performs final cleanup');
});

test('Hand legacy compound helpers retain their safe MIDI order while individual panel controls override one member',async()=>{
  const {port,messages}=midiPort();
  const output=await createGestureOutput({mode:'midi',port,controllers:['vibrato','portamento']});
  output.updateControls([],{vibrato:.5,portamento:.4});
  output.panelControl('vibratoRate',1,'panel:rate');
  assert.equal(lastCC(messages,76),127);assert.equal(lastCC(messages,77),64);
  output.panelControl('glideTime',.7,'panel:time');
  assert.deepEqual(messages.slice(-2),[[0xb0,5,89],[0xb0,65,127]]);
  output.releasePanelControl('panel:rate');output.releasePanelControl('panel:time');
  assert.equal(lastCC(messages,76),96);assert.equal(lastCC(messages,77),64);
  output.updateControls([],{vibrato:.5,portamento:0});
  assert.deepEqual(messages.slice(-2),[[0xb0,65,0],[0xb0,5,0]]);
  await output.close();
  const solo=midiPort('solo'),one=await createGestureOutput({mode:'midi',port:solo.port,controllers:['vibrato']});
  one.panelControl('vibratoRate',1,'panel:rate');
  assert.deepEqual(solo.messages,[[0xb0,76,127]],'unowned companion stays untouched');
  await one.close();assert.deepEqual(solo.messages.at(-1),[0xb0,76,64]);
});
