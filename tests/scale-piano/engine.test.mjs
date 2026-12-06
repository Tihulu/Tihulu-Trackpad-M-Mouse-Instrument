// SPDX-License-Identifier: AGPL-3.0-or-later
import test from 'node:test';
import assert from 'node:assert/strict';
import {PianoEngine,PIANO_CHANNELS,PIANO_PRESETS,parseMIDI} from '../../docs/scale-piano/engine.js';

const bends=rows=>rows.filter(([s])=>s>>4===14);
const attacks=rows=>rows.filter(([s])=>s>>4===9);
const word=row=>row[1]+128*row[2];
function setup(channels=PIANO_CHANNELS){
  const messages=[],status=[];
  const output={id:'logic',state:'connected',send:bytes=>messages.push([...bytes])};
  const engine=new PianoEngine({onStatus:t=>status.push(t),createContext:()=>{throw Error('Unexpected synth');}});
  engine.configure({mode:'midi',output,channels});
  return {engine,output,messages,status};
}
test('parses native velocity, signed wheel endpoints, pedal and ignores unsupported/malformed traffic',()=>{
  assert.deepEqual(parseMIDI([0x92,60,0]),{type:'noteoff',channel:3,note:60,velocity:0});
  assert.deepEqual(parseMIDI([0xe1,127,127]),{type:'control',channel:2,control:'pitch',value:1});
  for(const [lo,hi,value] of [[0,0,-1],[0,64,0]])assert.equal(parseMIDI([0xe0,lo,hi]).value,value);
  for(const data of [[],[0xf0,0,0],[0x90,60],[0x90,128,0],[0x90,0,-1],[0xb0,2,24],[0xf8]])assert.equal(parseMIDI(data),null);
});
test('independent tuned chord, RPN range, wheel and CC expression on the MPE lower zone',()=>{
  const {engine,messages}=setup();
  const notes=[55,58-5.660377/100,62+1.886792/100];
  for(const [i,note] of notes.entries())engine.noteOn(String(i),note,88);
  const on=attacks(messages);assert.deepEqual(on,[[0x91,55,88],[0x92,58,88],[0x93,62,88]]);
  for(const [i,note] of notes.entries()){
    const ch=i+1, initial=messages.slice(0,messages.indexOf(on[i]));
    const range=initial.filter(([s,cc])=>s===0xb0+ch && [101,100,6,38].includes(cc));
    assert.deepEqual(range.map(x=>x.slice(1)),[[101,0],[100,0],[6,12],[38,0],[101,127],[100,127]]);
    assert.ok(Math.abs((word(bends(initial).filter(([s])=>s===0xe0+ch).at(-1))-8192)/8192*12-(note-Math.round(note)))<.001);
  }
  messages.length=0;engine.handleMIDI([0xe6,127,127]);
  assert.equal(bends(messages).length,3);
  for(const [i,note] of notes.entries())assert.ok(Math.abs((word(bends(messages)[i])-8192)*12/8191-2-(note-Math.round(note)))<.001);
  engine.handleMIDI([0xb5,11,39]);engine.control('modulation',91);
  assert.deepEqual(messages.slice(-2),[[0xb0,11,39],[0xb0,1,91]]);
  engine.configure({bendRange:12});assert.equal(engine.receiverRange,13);
  assert.equal(messages.filter(([s,cc,v])=>(s>>4)===11&&cc===6&&v===13).length,3);
  engine.panic();assert.equal(engine.activeCount,0);
  for(const ch of [1,2,3])assert.deepEqual(bends(messages).filter(([s])=>s===0xe0+ch).at(-1).slice(1),[0,64]);
});
test('sustain reserves member pitch after real note off, never detunes another voice when full',()=>{
  const {engine,messages,status}=setup([2,3]);
  engine.handleMIDI([0x90,60,75],{mapNote:n=>n+.27});engine.control('sustain',127);
  engine.handleMIDI([0x80,60,30],{mapNote:()=>null});
  assert.ok(messages.some(x=>x[0]===0x81&&x[1]===60));
  engine.noteOn('touch',62.24);engine.noteOn('touch2',66.05);
  assert.equal(attacks(messages).length,2);assert.equal(status.length,1);
  assert.ok(!messages.some(x=>x[0]===0x99||x[0]===0x90));
  const before=messages.length;engine.control('pitch',-.5);
  assert.deepEqual(bends(messages.slice(before)).map(x=>x[0]),[0xe1,0xe2]);
  engine.control('sustain',0);engine.noteOn('after',68.2);
  assert.deepEqual(attacks(messages).at(-1),[0x91,68,96]);
});
test('raw key ownership survives mapping changes, input disconnect clears only its own controls and voices',()=>{
  const {engine,messages}=setup();let target=60.5;
  const usb={source:'usb-A',mapNote:()=>target};
  engine.handleMIDI([0x91,64,123],usb);engine.handleMIDI([0xb1,64,127],usb);
  engine.noteOn('touch:3',61.5);
  target=null;engine.handleMIDI([0x91,64,0],usb);
  engine.control('sustain',127); // the on-screen pedal now owns the control
  engine.handleMIDI([0xe1,32,40],usb);engine.releaseSource('usb-A:');
  assert.equal(engine.controls.pitch,0);assert.equal(engine.controls.sustain,127);
  assert.ok(engine.held.has('touch:3'));assert.equal(engine.activeCount,1);
  assert.ok(messages.some(([s,n])=>s===0x81&&n===61));
  engine.control('sustain',0);engine.noteOff('touch:3');assert.equal(engine.activeCount,0);
});
test('identical pitches from different input owners and separate channels never release each other',()=>{
  const {engine,messages}=setup();
  const options={source:'keyboard',mapNote:()=>61.28};
  engine.handleMIDI([0x90,60,75],options);engine.handleMIDI([0x91,60,61],options);engine.noteOn('screen:4',61.28);
  assert.equal(new Set(attacks(messages).map(([s])=>s)).size,3);
  engine.handleMIDI([0x90,60,0],options);engine.handleMIDI([0xb1,123,0],options);
  assert.equal(engine.activeCount,1);assert.ok(engine.held.has('screen:4'));
  engine.noteOff('screen:4');assert.equal(engine.activeCount,0);
});
test('reroute cleans the former destination; missed releases on disconnected port are flushed before reuse',()=>{
  const {engine,output,messages}=setup();
  engine.noteOn('x',61.5);output.state='disconnected';engine.noteOff('x');
  const other=[];engine.configure({output:{id:'other',send:m=>other.push(m)}});
  engine.noteOn('y',66.22);output.state='connected';messages.length=0;engine.configure({output});
  assert.ok(other.some(([s,n])=>s===0x81&&n===66));
  engine.noteOn('z',67.123);
  const firstAttack=messages.findIndex(x=>x[0]===0x91);
  assert.ok(firstAttack>0);
  assert.ok(messages.slice(0,firstAttack).some(([s,cc])=>s===0xb1&&cc===120));
});
test('preset palette has unique bilingual keys, modeled Turkish instruments and recorded kanun',()=>{
  assert.equal(new Set(PIANO_PRESETS.map(x=>x.id)).size,PIANO_PRESETS.length);
  for(const id of ['baglama','oud','kanun','kanun-sampled','ney','tanbur','kemence','mey','grand-piano','warm-pad'])
    assert.ok(PIANO_PRESETS.some(p=>p.id===id && p.name.en && p.name.tr));
});
