// SPDX-License-Identifier: AGPL-3.0-or-later
import test from 'node:test';
import assert from 'node:assert/strict';
import {assignedDrums,chordAt,contactVelocity,fretOffsets,hitPad,instrumentSettings,isAdmitted,melodyLayout,orientPoint,padShape,stringPitch} from '../../docs/mac-studio/instrument-modes.js';
import {Performance} from '../../docs/mac-studio/performance.js';

const config=(settings={})=>({...instrumentSettings(settings),root:0,octave:4,scale:'major',vibrato:true,instrumentMappings:[],helperMappings:[],kit:'gm-studio'});
function rig(settings={}, engine={}) {
  const cfg=config(settings),events=[];
  const audio={running:true};
  for(const name of ['trackpadOn','trackpadMove','trackpadOff','drum','setHelper','releaseHelper','panic'])
    audio[name]=(...args)=>events.push([name,...args]);
  const p=new Performance({engine:Object.assign(audio,engine),settings:()=>({trackpad:cfg,mouse:cfg}),onVoice:frame=>events.push(['motor',frame])});
  return {p,events,cfg,at:(id,x,y,extra={})=>p.contact(id,'trackpad','instrument',{x,y,...extra})};
}

test('guitar semitone, 24/53-EDO and custom fret positions retain their exact tuned pitches',()=>{
  for(const division of [12,24,53]){
    const cfg=config({mode:'guitar',division,frets:12,tuning:'dropD'});
    const offsets=fretOffsets(cfg);assert.equal(offsets.length,division+1);
    const note=stringPitch(cfg,{},1.5/offsets.length,.95);assert.equal(note.pitch,38+12/division);
  }
  const cfg=config({mode:'guitar',openNotes:[72,60,48],fretCents:[0,85,205,320]});
  assert.equal(stringPitch(cfg,{},.51,.6).pitch,62.05);
  assert.equal(config({openNotes:[120,130,45],fretCents:[4,120]}).openNotes,null);
});

test('continuous strings lock their starting row, cross with hysteresis and reanchor at neutral',()=>{
  const cfg=config({mode:'strings',stringBend:true,stringGlide:true,bendRange:2});
  const state={};
  assert.equal(stringPitch(cfg,state,.5,.58).pitch,56);
  assert.ok(stringPitch(cfg,state,.5,.49).pitch>56);
  const shifted=stringPitch(cfg,state,.5,.44);
  assert.equal(shifted.row,2);assert.equal(shifted.pitch,61);
  assert.equal(stringPitch(cfg,{},0,.9).pitch,40);
  assert.deepEqual(orientPoint('mouse',{orientation:'vertical'},.3,.75),{x:.25,y:.3});
  assert.deepEqual(orientPoint('trackpad',{orientation:'vertical'},.3,.75),{x:.3,y:.75});
});

test('contact size, actual force and physical click have independent gates and velocity sources',()=>{
  const area=config({trigger:'size',threshold:.6,velocityMode:'size'});
  assert.ok(isAdmitted(area,{size:.7}));assert.ok(!isAdmitted(area,{pressure:1}));assert.equal(contactVelocity(area,{size:.7}),89);
  const pressure=config({trigger:'pressure',threshold:.6,velocityMode:'pressure',fixedVelocity:87});
  assert.ok(!isAdmitted(pressure,{size:1}));assert.equal(contactVelocity(pressure,{size:1}),87);
  const {at,p,events}=rig({trigger:'click',sizeSustain:true,sustainThreshold:.5});
  at('id',.4,.6,{size:.8});assert.ok(!events.some(e=>e[0]==='trackpadOn'));
  at('id',.4,.6,{size:.8,pressed:true});assert.equal(events.filter(e=>e[0]==='trackpadOn').length,1);
  at('id',.4,.6,{size:.8,pressed:false});assert.equal(events.filter(e=>e[0]==='trackpadOff').length,1);
  p.release('id');assert.ok(events.some(e=>e[0]==='releaseHelper' && e[1]==='id:sizePedal'));
});

test('eight chord pads retain a touched chord and all independent microtonal voices release',()=>{
  const slots=[{name:'My voicing',notes:[60.25,63.86,67.02]}];
  const {at,events,p,cfg}=rig({mode:'chords',chordSlots:slots,surfaceRoute:'both'});
  assert.deepEqual(chordAt(cfg,0),slots[0]);assert.equal(padShape(cfg).count,8);
  at('left',.02,.1);at('left',.85,.9);
  assert.deepEqual(events.filter(e=>e[0]==='trackpadOn').map(e=>e[2]),slots[0].notes);
  const motor=events.find(e=>e[0]==='motor')[1];assert.deepEqual(motor.notes,slots[0].notes);
  p.release('left');assert.equal(events.filter(e=>e[0]==='trackpadOff').length,3);
  assert.deepEqual(events.filter(e=>e[0]==='motor').at(-1)[1].notes,[]);
  const bound=config({mode:'piano',span:96});bound.root=11;bound.octave=8;
  assert.deepEqual(melodyLayout(bound).pitches,[119,121,123,124,126]);
});

test('strip drums retrigger across strips; grid holds do not re-strike when dragging',()=>{
  for(const shape of ['strip8','strip12','strip16','grid8','grid12','grid16']){
    const {cfg,at,events}=rig({mode:'drums',padLayout:shape,drumSlots:[{name:'Sampler',voice:'snare',note:108}]});
    assert.equal(assignedDrums(cfg)[0].note,108);
    assert.equal(hitPad(cfg,1,1),padShape(cfg).count-1);
    at('tap',0,0);at('tap',.99,.99);
    assert.equal(events.filter(e=>e[0]==='drum').length,shape.startsWith('strip')?2:1);
  }
});

test('selecting the motor alone produces only owned hardware-voice messages',()=>{
  const {at,events,p}=rig({surfaceRoute:'motor',mode:'fretless',motorGain:.4});
  at('player',0,.3);at('player',.5,.3);p.release('player');
  assert.deepEqual(events.map(e=>e[0]),['motor','motor','motor']);
  assert.deepEqual(events.map(e=>e[1].notes),[[60],[66],[]]);assert.equal(events[0][1].gain,.4);
});

test('each surface admits its own contacts and admits a waiting finger when a gate opens', async()=>{
  const {cfg,at,p,events}=rig({maxContacts:1,trigger:'size',threshold:.5});
  at('a',.2,.2,{size:.8});at('b',.5,.4,{size:.7});
  p.contact('m','mouse','instrument',{x:.3,y:.2,size:.8});
  assert.deepEqual(events.filter(e=>e[0]==='trackpadOn').map(e=>e[1]),['a','m']);
  at('a',.2,.2,{size:.3});await Promise.resolve();
  assert.deepEqual(events.filter(e=>e[0]==='trackpadOn').map(e=>e[1]),['a','m','b']);
  assert.deepEqual(events.filter(e=>e[0]==='trackpadOff').map(e=>e[1]),['a']);
  at('a',.3,.4,{size:.7});p.release('b');await Promise.resolve();
  assert.equal(events.filter(e=>e[0]==='trackpadOn').at(-1)[1],'a');
  at('c',.4,.6,{size:.9});p.panic();await Promise.resolve();
  assert.equal(events.filter(e=>e[0]==='trackpadOn').length,4);
  assert.equal(cfg.maxContacts,1);
});

test('a short haptic drum tap leaves its finite physical envelope to finish',()=>{
  const {at,p,events}=rig({surfaceRoute:'motor',mode:'drums'});
  at('tap',.1,.1);p.release('tap');
  assert.equal(events.length,1);
  assert.equal(events[0][1].kind,'drum');
});
