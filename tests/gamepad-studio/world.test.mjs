// SPDX-License-Identifier: AGPL-3.0-or-later
import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeBank,tonesForDegree,applyBank,midiMembers} from '../../docs/gamepad-studio/world-bank.js';
import {getScale} from '../../docs/shared/world-scales.js';
import {createPlayer,rolePreset,sanitizePlayer} from '../../docs/gamepad-studio/core.js';
import {Performance} from '../../docs/gamepad-studio/performance.js';
import {MidiManager} from '../../docs/gamepad-studio/midi.js';
import {Sequencer} from '../../docs/gamepad-studio/sequencer.js';

const notesNear=(actual,expected)=>{assert.equal(actual.length,expected.length);actual.forEach((n,i)=>assert.ok(Math.abs(n-expected[i])<1e-8));};
const bank=normalizeBank({scale:'tr.rast',tonic:67,voicing:'thirds'},0);
const pitches=tonesForDegree(bank,0);
const players=()=>[0,1,2,3].map(id=>({...rolePreset('pads',id,createPlayer(id)),channel:id+1,midiOutput:'port',output:'both'}));
function rig(){
  const out=[],freq=[],ports=new Map([['port',{id:'port',name:'Test',state:'connected',send:d=>out.push([...d])}]]);
  const midi=new MidiManager();midi.access={outputs:ports,inputs:new Map()};
  const ps=players(),audio={noteOn(n,v,i,owner){freq.push({n,i,owner});},noteOff(){},panic(){},setControl(){},releasePrefix(){}};
  const perf=new Performance({audio,midi,getPlayers:()=>ps});perf.running=true;
  return {perf,midi,ps,out,freq,ports};
}
test('shared Rast pitch degrees derive every note, protect pedals and preserve imported sensors and output',()=>{
  notesNear(pitches,[67,67+17*12/53,67+31*12/53]);
  const p=players()[0];p.buttons[6]={type:'control',action:'sustain',mode:'hold'};p.axes.lx.sensitivity=1.6;
  const next=applyBank(p,bank);assert.strictEqual(next.buttons[6],p.buttons[6]);assert.deepEqual(next.axes,p.axes);assert.equal(next.midiOutput,'port');
  assert.deepEqual(sanitizePlayer(JSON.parse(JSON.stringify(next)),0).buttons,next.buttons);
  assert.deepEqual(normalizeBank({scale:'missing'},0).midi,'nearest');
});
test('fresh players preserve fractional pads; saved nearest and pre-tuning sessions keep their own routing',()=>{
  const {perf,ps,out}=rig();
  ps[0].buttons[0]={type:'chord',notes:[60,64.25],mode:'hold'};
  const play=()=>{
    out.length=0;perf.button(0,0,true);const attack=[...out];perf.button(0,0,false);return attack;
  };
  assert.ok(play().some(b=>b[0]===0xe4 && b[1]===0 && b[2]===72));
  const {worldBank,...legacy}=ps[0];
  ps[0]=sanitizePlayer(legacy,0);
  assert.deepEqual(play().map(b=>b[0]),[0x90,0x90]);
  ps[0]=sanitizePlayer({...legacy,worldBank:{...worldBank,midi:'nearest'}},0);
  assert.deepEqual(play().map(b=>b[0]),[0x90,0x90]);
});
test('finite pitch sets end at their documented limit; open fifth and fourths remain in the scale',()=>{
  const finite=normalizeBank({scale:'ar.jins-saba',tonic:60,voicing:'note'});
  assert.equal(getScale(finite.scale).octavePeriodic,false);
  assert.deepEqual(tonesForDegree(finite,getScale(finite.scale).steps.length),[]);
  assert.deepEqual(tonesForDegree(finite,getScale(finite.scale).steps.length-1,'thirds'),[]);
  notesNear(tonesForDegree(bank,0,'fifth'),[67,pitches[2]]);
  const fourths=tonesForDegree(bank,0,'fourths');assert.equal(fourths.length,3);assert.ok(fourths[1]>67+4 && fourths[1]<67+6);
});
test('same port explicitly protects other active player channels and member pools',()=>{
  const ps=players();ps[0].worldBank=normalizeBank({midi:'voices',members:[2,5,6,7,8,10,16]});
  ps[1].worldBank=normalizeBank({midi:'voices',members:[6,7]},1);ps[2].midiOutput='other';ps[2].worldBank=normalizeBank({midi:'voices',members:[16]},2);
  assert.deepEqual(midiMembers(ps[0],ps),[5,8]); // P4 reserves CH16 for its own new tuned bank.
  assert.deepEqual(midiMembers(ps[3],ps),[15]);
  ps[3].worldBank.midi='nearest';
  assert.deepEqual(midiMembers(ps[0],ps),[5,8,16]);
  assert.equal(midiMembers(ps[3],ps),null);
  ps[3]=rolePreset('drums',3,{...ps[3],worldBank:{midi:'voices',members:[16]}});
  assert.deepEqual(midiMembers(ps[0],ps),[5,8,16]); // A drum-only player's unused bank cannot consume a pitched member.
  ps[3].buttons[0]={type:'note',note:50.2,mode:'hold'};
  assert.deepEqual(midiMembers(ps[0],ps),[5,8]);
});
test('internal and external three-tone chord, scoped bends, release and nearest opt-in semantics',()=>{
  const {perf,ps,out,freq,midi}=rig();
  ps[0]=applyBank(ps[0],normalizeBank({...bank,midi:'voices',members:[5,6]}));
  perf.button(0,0,true);notesNear(freq.map(x=>x.n),pitches);
  assert.deepEqual(out.filter(x=>(x[0]&240)===144).map(x=>x[0]&15),[0,4,5]);
  assert.equal(out.some(x=>x[0]===224),false);
  perf.control(0,'pitch',.25,'helper');assert.ok(out.some(x=>x[0]===228 && (x[1]+128*x[2])>8200));
  perf.button(0,0,false);assert.equal(out.filter(x=>(x[0]&240)===128).length,3);
  assert.equal(midi.tuning.voices.size,0);
  ps[0].worldBank.midi='nearest';out.length=0;perf.button(0,0,true);
  assert.deepEqual(out.filter(x=>(x[0]&240)===144).map(x=>[x[0],x[1]]),pitches.map(n=>[144,Math.round(n)]));
});
test('CC64 defers member reuse until release; exhausted pool never borrows a jam channel',()=>{
  const {midi,out}=rig();
  midi.noteOn('port',1,60.25,90,'a',[5]);midi.control('port',1,'sustain',1,'pedal');
  midi.noteOff('port',1,60.25,'a');assert.equal(midi.tuning.voices.size,1);
  assert.equal(midi.noteOn('port',1,64.8,90,'b',[5]),false);
  midi.releaseOwner('pedal');assert.equal(midi.tuning.voices.size,0);
  assert.equal(midi.noteOn('port',1,64.8,90,'b',[5]),true);
  midi.releasePrefix('b');assert.equal(midi.tuning.voices.size,0);
  assert.ok(out.some(([s,n,v])=>s===180 && n===64 && v===0));
});
test('port loss queues note-off and recenters previously borrowed channel after reconnect',()=>{
  const {midi,out,ports}=rig();midi._refresh();midi.noteOn('port',1,52.5,95,'p0:test',[5]);
  ports.get('port').state='disconnected';midi._refresh();assert.equal(midi.tuning.voices.size,0);
  ports.get('port').state='connected';out.length=0;midi._refresh();
  assert.ok(out.some(m=>m[0]===132 && m[1]===53));
  assert.ok(out.some(m=>m[0]===228 && m[1]===0 && m[2]===64));
});
test('arpeggio and bass follow fractional source chord including independent routes and ownership',()=>{
  const {ps,perf,freq}=rig();ps[0]=applyBank(ps[0],bank);
  ps[1].padPreset='synth-seq';ps[2].padPreset='bass-seq';for(const p of ps)p.output='internal';
  const seq=new Sequencer({clock:()=>0,setTimer:()=>0,clearTimer:()=>{},onNoteOn:(...args)=>perf.sequenceNoteOn(...args),onNoteOff:(...args)=>perf.sequenceNoteOff(...args)});
  perf.setSequenceTransport(seq);
  seq.configure(1,{enabled:true,part:'synth',source:0,follow:true,pattern:'down'});
  seq.configure(2,{enabled:true,part:'bass',source:0,follow:true,pattern:'root'});
  seq.start();perf.button(0,1,true);const played=tonesForDegree(bank,1);
  notesNear(seq.state(1).chord,played);assert.ok(freq.some(x=>x.i===1 && Math.abs(x.n-played[2])<1e-8));assert.ok(freq.some(x=>x.i===2 && Math.abs(x.n-(36+played[0]%12))<1e-8));
  perf.button(0,1,false);assert.deepEqual(seq.state(2).chord,[]);seq.stop();
});

test('a hidden sampling gap releases held keys while an explicit latch survives until its owner disconnects',()=>{
  const {perf,ps,out}=rig();
  ps[0].buttons[0]={type:'note',note:67,mode:'toggle'};
  ps[0].buttons[1]={type:'note',note:72,mode:'hold'};
  ps[1].buttons[0]={type:'note',note:62,mode:'hold'};
  perf.button(0,0,true);perf.button(0,0,false);perf.button(0,1,true);perf.button(1,0,true);
  const released=()=>out.filter(msg=>(msg[0]&240)===128).map(msg=>msg[1]);
  perf.releaseGamepad(0,{keepLatchedNotes:true});
  assert.deepEqual(released(),[72]);
  perf.releaseGamepad(0);
  assert.deepEqual(released(),[72,67]);
  perf.button(1,0,false);
  assert.deepEqual(released(),[72,67,62]);
});
