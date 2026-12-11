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

test('Xbox A chord in lower-zone MPE bends each member before attack and sends common controls once',()=>{
  const {ps,perf,out,freq,midi}=rig();
  for(const other of ps.slice(1))other.output='internal';
  ps[0].channel=4;
  ps[0].worldBank=normalizeBank({midi:'mpe',members:[1,5,6,7,10]});
  const notes=[60,64.25,67];
  ps[0].buttons[0]={type:'chord',notes,mode:'hold'};
  perf.button(0,0,true);
  assert.deepEqual(freq.map(n=>n.n),notes);
  for(const [index,note] of notes.entries()) {
    const member=5+index, b=0xb0+member-1, e=0xe0+member-1;
    assert.deepEqual(out.slice(8*index,8*(index+1)),[
      [b,101,0],[b,100,0],[b,6,2],[b,38,0],[b,101,127],[b,100,127],
      [e,0,index===1?72:64],[0x90+member-1,Math.round(note),100],
    ]);
  }
  out.length=0;
  perf.control(0,'pitch',.5,'stick');perf.setPedal(0,true);
  assert.deepEqual(out,[[0xe0,0,96],[0xb0,64,127]]);
  perf.button(0,0,false);
  assert.equal(midi.tuning.voices.size,3);
  assert.deepEqual(out.slice(2),[[0x84,60,0],[0x85,64,0],[0x86,67,0]]);
  perf.setPedal(0,false);
  assert.equal(midi.tuning.voices.size,0);
  assert.deepEqual(out.slice(-4),[[0xb0,64,0],[0xe4,0,64],[0xe5,0,64],[0xe6,0,64]]);
  out.length=0;perf.sequenceNoteOn(0,52.75,100,'step','bass');
  assert.deepEqual(out.slice(0,6),[[0xb4,101,0],[0xb4,100,0],[0xb4,6,2],[0xb4,38,0],[0xb4,101,127],[0xb4,100,127]]);
  assert.deepEqual(out.slice(-2),[[0xe4,0,56],[0x94,53,100]]);
  perf.sequenceNoteOff(0,52.75,'step');
  assert.deepEqual(out.slice(-2),[[0x84,53,0],[0xe4,0,64]]);
});

test('same Xbox pad reattacked under master pedal gets a new MPE member and retains its first tail',()=>{
  const {ps,perf,out,midi}=rig();
  for(const other of ps.slice(1))other.output='internal';
  ps[0].worldBank=normalizeBank({midi:'mpe',members:[5,6]});
  ps[0].buttons[0]={type:'note',note:64.25,mode:'hold'};
  perf.setPedal(0,true);perf.button(0,0,true);perf.button(0,0,false);
  out.length=0;perf.button(0,0,true);
  assert.deepEqual(out.filter(b=>(b[0]&240)===144),[[0x95,64,100]]);
  assert.ok(!out.some(b=>(b[0]&15)===4));
  assert.equal(midi.tuning.voices.size,2);
  perf.setPedal(0,false);
  assert.equal(midi.tuning.voices.size,1);
  assert.deepEqual(out.slice(-2),[[0xb0,64,0],[0xe4,0,64]]);
  perf.button(0,0,false);
  assert.deepEqual(out.slice(-2),[[0x85,64,0],[0xe5,0,64]]);
});

test('melody sends one highest chord tone, preserves harmony and applies helper controls on the same route',()=>{
  const {ps,perf,out,freq,midi}=rig();
  ps[0].channel=4;
  ps[0].worldBank=normalizeBank({midi:'melody'});
  ps[0].buttons[0]={type:'chord',notes:[67.25,60,64],mode:'hold'};
  ps[1]=rolePreset('helper',1,{...ps[1],channel:4,helperTarget:0});
  const activeNotes=()=>out.filter(m=>(m[0]&240)===144);
  perf.button(0,0,true);
  assert.deepEqual(activeNotes(),[[0x93,67,100]]);
  assert.deepEqual(out.slice(-2),[[0xe3,0,72],[0x93,67,100]]);
  assert.deepEqual(freq.map(n=>n.n),[67.25,60,64]);
  perf.setPedal(1,true);perf.button(0,0,false);
  assert.equal(midi.sustainActive('port',4),true);
  assert.equal(midi.melody.voices.size,1);
  assert.equal(out.some(b=>b[0]===0xb3 && b[1]===64),false);
  perf.setPedal(1,false);
  assert.deepEqual(out.slice(-2),[[0x83,67,0],[0xe3,0,64]]);
  ps[0].accompaniment={dry:false,source:0};
  out.length=0;perf.button(0,0,true);assert.deepEqual(activeNotes(),[]);
  ps[0].accompaniment.dry=true;perf.setDryChord(0);
  assert.deepEqual(activeNotes(),[[0x93,67,100]]);
  perf.button(0,0,false);
});

test('Melody stick bends keep a held Nihavend pad in tune between the built-in sound and the DAW',()=>{
  const {ps,perf,out,freq}=rig();
  const bank=normalizeBank({scale:'tr.nihavend-song53',tonic:67,voicing:'note',midi:'melody'});
  const [from]=tonesForDegree(bank,1), [to]=tonesForDegree(bank,2);
  ps[0].worldBank=bank;
  ps[0].buttons[0]={type:'note',note:from,mode:'hold'};
  ps[0].axes.lx={action:'pitch',mode:'spring',invert:false,sensitivity:1};
  let local=0;
  perf.audio.setControl=(target,action,value)=>{if(target===0 && action==='pitch')local=value;};
  perf.button(0,0,true);
  const note=out.find(m=>m[0]===0x90)[1];
  const travel=(to-from)/1.5;
  for(const raw of [0,travel/2,travel,1,0,-.5,-1,0]){
    perf.axis(0,'lx',raw);
    const [,lo,hi]=out.filter(m=>m[0]===0xe0).at(-1);
    const external=note+(lo+128*hi-8192)/4096;
    const internal=freq[0].n+local*2;
    assert.ok(Math.abs(external-(from+raw*1.5))<.0005);
    assert.ok(Math.abs(internal-external)<.0005,`stick ${raw} produced ${internal} internally and ${external} via MIDI`);
  }
  assert.equal(freq.length,1);
  assert.equal(out.filter(m=>m[0]===0x90).length,1);
  perf.button(0,0,false);
  assert.deepEqual(out.slice(-2),[[0x80,note,0],[0xe0,0,64]]);
});

test('a Voices chord bends as a unit even at both ends of the stick',()=>{
  const {ps,perf,out}=rig(),notes=[64,67.4,69.6];
  ps[0].worldBank=normalizeBank({midi:'voices',members:[5,6]});
  ps[0].buttons[0]={type:'chord',notes,mode:'hold'};
  ps[0].axes.lx={action:'pitch',mode:'spring',invert:false,sensitivity:1};
  let local=0;
  perf.audio.setControl=(target,action,value)=>{if(target===0 && action==='pitch')local=value;};
  perf.button(0,0,true);
  for(const raw of [1,-1,0]){
    perf.axis(0,'lx',raw);
    for(const [index,ch] of [0,4,5].entries()){
      const note=out.find(m=>m[0]===0x90+ch)[1];
      const [,lo,hi]=out.findLast(m=>m[0]===0xe0+ch);
      const external=note+(lo+128*hi-8192)/4096;
      assert.ok(Math.abs(external-(notes[index]+local*2))<.0005,`channel ${ch+1} sounded ${external} at stick ${raw}`);
    }
    assert.equal(local*2,raw*1.5);
  }
  perf.button(0,0,false);
});

test('Voices reserves bend travel for loop notes outside the current pad bank, including sustained notes',()=>{
  for (const heldFirst of [false,true]) for (const sign of [-1,1]) {
    const {ps,perf,out,freq}=rig();
    ps[0].worldBank=normalizeBank({midi:'voices',members:[5,6]});
    ps[0].axes.lx={action:'pitch',mode:'spring',invert:false,sensitivity:1};
    const pitch=67+(sign>0?11:42)*12/53;
    const gesture={slot:0,notes:[pitch],velocity:96};
    let local=0;
    perf.audio.setControl=(target,action,value)=>{if(target===0 && action==='pitch')local=value;};
    if (heldFirst) perf.axis(0,'lx',sign);
    perf.replayGesture('take',gesture);
    const note=out.find(m=>m[0]===0x94)[1];
    function check(raw){
      const [,lo,hi]=out.findLast(m=>m[0]===0xe4);
      const external=note+(lo+128*hi-8192)/4096;
      assert.ok(Math.abs(external-(pitch+raw*1.5))<.0005,'stick '+raw+' sounded '+external+' for '+pitch);
      assert.ok(Math.abs(external-(freq[0].n+local*2))<.0005);
    }
    if (heldFirst) check(sign);
    for(const raw of [sign,0,-sign,0]) {perf.axis(0,'lx',raw);check(raw);}
    perf.setPedal(0,true);
    perf.releaseLoopGesture('take',gesture);
    perf.axis(0,'lx',sign);
    check(sign);
    assert.equal(out.filter(m=>m[0]===0x94).length,1);
    perf.setPedal(0,false);
    perf.axis(0,'lx',0);
    perf.axis(0,'lx',sign);
    assert.equal(local,sign);
  }
});

test('a loop cannot promote an older bend over a centered controller or alter another channel',()=>{
  const {ps,perf,out}=rig();
  ps[0].worldBank=normalizeBank({midi:'voices',members:[5]});
  ps[1].worldBank=normalizeBank({midi:'voices',members:[6]});
  perf.control(0,'pitch',-1,'first');
  perf.control(0,'pitch',0,'last');
  perf.control(1,'pitch',1,'other');
  const gesture={slot:0,notes:[63.25],velocity:96};
  out.length=0;
  perf.replayGesture('take',gesture);
  assert.deepEqual(out,[[0xe4,0,72],[0x94,63,96]]);
  perf.releasePanelControl(0,'last');
  assert.deepEqual(out.slice(-2),[[0xe0,0,16],[0xe4,0,24]]);
  perf.releaseLoopGesture('take',gesture);
  assert.ok(!out.some(m=>(m[0]&15)===1));
});

test('editing another pad cannot change Voices bend range until the stick returns to center',()=>{
  const {ps,perf,out}=rig();
  ps[0].buttons[1]={type:'note',note:62.4,mode:'hold'};
  ps[0].axes.lx={action:'pitch',mode:'spring',invert:false,sensitivity:1};
  perf.button(0,0,true);
  perf.axis(0,'lx',-.5);
  ps[0].buttons[1].note=62;
  perf.axis(0,'lx',-1);
  perf.axis(0,'lx',0);
  perf.axis(0,'lx',-1);
  assert.deepEqual(out.filter(m=>m[0]===0xe0),[[0xe0,0,40],[0xe0,0,16],[0xe0,0,64],[0xe0,0,0]]);
  perf.button(0,0,false);
});

test('internal-only, MPE and standard pitch controls retain full wheel travel',()=>{
  for(const [output,midi] of [['internal','melody'],['both','mpe'],['both','nearest'],['both','voices']]){
    const {ps,perf,out}=rig(),local=[];
    ps[0].worldBank=normalizeBank({midi,members:[5]});
    ps[0].output=output;
    perf.audio.setControl=(...args)=>local.push(args);
    perf.control(0,'pitch',1);
    assert.deepEqual(local,[[0,'pitch',1]]);
    assert.deepEqual(out,output==='internal'?[]:[[0xe0,127,127]]);
  }
});

test('MPE checks channel conflicts and imported mode settings before sending any master controls',()=>{
  const {ps,perf,out}=rig();
  ps[1].worldBank=normalizeBank({midi:'mpe',members:[1,5,10,14],voiceMembers:[5,6],mpeChannels:[1,5,10,14]});
  const saved=sanitizePlayer(JSON.parse(JSON.stringify(ps[1])),1).worldBank;
  assert.deepEqual(saved.members,[5,14]);assert.deepEqual(saved.voiceMembers,[5,6]);assert.deepEqual(saved.mpeChannels,[5,14]);
  assert.deepEqual(midiMembers(ps[1],ps),[]);
  perf.button(1,0,true);perf.control(1,'pitch',.3);
  assert.deepEqual(out,[]);
  perf.button(1,0,false);
  ps[0].midiOutput='separate';
  assert.deepEqual(midiMembers(ps[1],ps),[5]); // Player 3 reserves member 14.
  perf.button(1,0,true);assert.deepEqual(out.at(-1),[0x94,60,100]);
});

test('Xbox loop replay retains fractional member pitch and drum pads stay on percussion channel',()=>{
  const {ps,perf,out}=rig();
  for(const other of ps.slice(1))other.output='internal';
  ps[0].worldBank=normalizeBank({midi:'mpe',members:[5]});
  const gesture={slot:0,notes:[62.5],velocity:97};
  perf.replayGesture('take',gesture);
  assert.deepEqual(out.slice(-2),[[0xe4,0,48],[0x94,63,97]]);
  perf.releaseLoopGesture('take',gesture);
  assert.deepEqual(out.slice(-2),[[0x84,63,0],[0xe4,0,64]]);
  ps[0].output='midi';
  ps[0].buttons[0]={type:'drum',drum:'kick',note:36,mode:'oneshot'};
  perf.button(0,0,true);
  assert.deepEqual(out.at(-1),[0x99,36,100]);
  perf.stopPlayer(0);
});

test('MPE reconnect releases physical master sustain and reconfigures the next phrase',()=>{
  const {midi,out,ports}=rig();
  midi._refresh();
  const play=()=>midi.noteOn('port',1,60.25,90,'p0:note',[2],'mpe');
  assert.equal(play(),true);
  midi.send('port',[0xb0,64,127]);midi.noteOff('port',1,60.25,'p0:note');
  ports.get('port').state='disconnected';midi._refresh();
  assert.equal(midi.tuning.voices.size,0);
  ports.get('port').state='connected';out.length=0;midi._refresh();
  assert.ok(out.some(b=>b[0]===0xb0 && b[1]===64 && b[2]===0));
  assert.ok(out.some(b=>b[0]===0xe1 && b[1]===0 && b[2]===64));
  out.length=0;assert.equal(play(),true);
  assert.deepEqual(out[2],[0xb1,6,2]);
  assert.deepEqual(out.slice(-2),[[0xe1,0,72],[0x91,60,90]]);
});

test('saved MPE bank on a drum-only role leaves its own route free of master-channel controls',()=>{
  const {ps,perf,out}=rig();
  ps[0]=rolePreset('drums',0,{...ps[0],channel:10,output:'midi',worldBank:normalizeBank({midi:'mpe'})});
  ps[1].worldBank=normalizeBank({midi:'mpe',members:[5]});
  perf.control(0,'expression',.5);
  assert.deepEqual(out,[[0xb9,11,64]]);
  assert.deepEqual(midiMembers(ps[1],ps),[5]);
  perf.button(1,0,true);
  assert.deepEqual(out.at(-1),[0x94,60,100]);
});
