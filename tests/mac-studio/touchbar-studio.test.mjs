// SPDX-License-Identifier: AGPL-3.0-or-later
import assert from 'node:assert/strict';
import test from 'node:test';
import {normalizeTouchBarProfile as profile, layouts, profileNotes, pianoGeometry, keyAt, lockGesture,
  synthCCAllowed, synthValue, touchbarItems} from '../../docs/mac-studio/touchbar-studio.js';
import {MidiManager} from '../../docs/mobile-studio/midi.js';
import {WORLD_SCALES} from '../../docs/shared/world-scales.js';

test('legacy eight slots stay selected, numeric profile bounds, distinct ordered regions and MIDI controls survive normalization',()=>{
  assert.equal(profile().enabled,false);
  assert.deepEqual(profile().zones,layouts.hybrid);
  const p=profile({enabled:true,base:200,count:0,velocity:-5,channel:44,length:2.3,zones:['wah','bogus','wah','keys'],
    synths:[{cc:74,name:'reserved'},{cc:71,name:'Resonance'},{cc:71,name:'duplicate'}]});
  assert.deepEqual([p.base,p.count,p.velocity,p.channel,p.length],[115,2,1,16,2.25]);
  assert.deepEqual(p.zones,['wah','keys']);assert.equal(p.synths.length,1);
  assert.deepEqual(profile(p),p);
  assert.equal(p.lift.pitch,'spring');assert.equal(p.lift.expression,'keep');
  for(const n of [0,1,4,6,11,32,38,64,65,66,67,68,69,74,96,97,98,99,100,101,120,127])assert.equal(synthCCAllowed(n),false);
});

test('2–13 chromatic keys retain note identity at natural and accidental hit positions including black edges',()=>{
  for(let base=48;base<60;base++)for(let count=2;count<=13;count++){
    const notes=profileNotes(profile({base,count})),g=pianoGeometry(notes);
    assert.equal(g.length,count);
    for(const k of g){
      assert.ok(k.x>=0&&k.x+k.w<1.000001);
      assert.equal(keyAt(g,k.x+k.w*.5,k.black?.05:.95),k.note);
    }
  }
  const finite=WORLD_SCALES.find(s=>!s.octavePeriodic),p=profile({keyboard:'scale',scale:finite.id,count:13});
  assert.ok(profileNotes(p).length<=finite.steps.length);
  assert.deepEqual(touchbarItems(p).find(i=>i.kind==='keys').black,profileNotes(p).map(()=>false));
  assert.ok(profileNotes(profile({base:115,count:13})).every(n=>n<=127));
});

test('native payload includes all nine ordered regions plus eight synth controls, localized chord overrides and fretless width',()=>{
  const zones=['keys','chords','fretless','pitch','vibrato','expression','sustain','filter','wah'];
  const p=profile({zones,length:3.5,chords:[{label:'Hicaz',notes:[60,64,67]}],synths:[2,3,5,7,8,9,10,12].map(cc=>({name:'CC'+cc,cc}))});
  const a=touchbarItems(p,'tr');assert.equal(a.length,17);assert.equal(a[0].labels[0],'Do4');assert.equal(a[1].labels[0],'Hicaz');
  assert.equal(a[2].weight,3.5);assert.equal(a[2].kind,'ribbon');assert.equal(a.at(-1).kind,'synth');
});

test('slide-lock uses the measured physical width; ordinary taps, cancellations outside and short regions never latch',()=>{
  assert.equal(lockGesture(.1,.9,.5,120),true);assert.equal(lockGesture(.4,.52,.2,60),false);
  assert.equal(lockGesture(.88,.95,.5,200),false);assert.equal(lockGesture(.1,.9,1.1,160),false);
  assert.equal(lockGesture(.1,.9,.2,55),false);
});

test('synth inversion, fine-low/fine-high and stepped toggles yield the configured MIDI range',()=>{
  const base={low:10,high:110,curve:'linear',style:'knob',invert:false};
  assert.equal(synthValue(base,.5),60);assert.equal(synthValue({...base,curve:'fineLow'},.5),35);
  assert.equal(synthValue({...base,curve:'fineHigh'},.5),85);assert.equal(synthValue({...base,invert:true},1),10);
  assert.equal(synthValue({...base,style:'toggle'},.49),10);assert.equal(synthValue({...base,style:'toggle'},.5),110);
});

test('MIDI neutral follows the surviving owner, the final owner and reconnect cleanup',async()=>{
  const sent=[],port={id:'p',state:'connected',send:b=>sent.push([...b])},access={outputs:new Map([['p',port]]),inputs:new Map()};
  const midi=new MidiManager({requestMIDIAccess:async()=>access});await midi.connect();
  midi.control('p',2,'cc:71',1,'a',40/127);midi.control('p',2,'cc:71',.5,'b',79/127);
  midi.releaseOwner('b');assert.deepEqual(sent.at(-1),[177,71,127]);
  midi.releaseOwner('a');assert.deepEqual(sent.at(-1),[177,71,40]);
  midi.control('p',2,'cc:71',1,'a',54/127);midi.control('p',2,'cc:71',.5,'b',33/127);
  midi.releaseOwner('a');midi.panic('p');assert.ok(sent.some(b=>b.join()==='177,71,33'));
  midi.control('p',2,'cc:71',1,'a',21/127);port.state='disconnected';access.onstatechange({});
  port.state='connected';access.onstatechange({});assert.ok(sent.some(b=>b.join()==='177,71,21'));
  midi.control('p',2,'cc:71',1,'ordinary');midi.releaseOwner('ordinary');assert.deepEqual(sent.at(-1),[177,71,0]);
});
