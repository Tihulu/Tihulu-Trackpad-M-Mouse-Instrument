// SPDX-License-Identifier: AGPL-3.0-or-later
import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeNoteRange,noteInRange} from '../../docs/mobile-studio/note-range.js';
import {MusicEngine} from '../../docs/mobile-studio/music.js';
import {trackpadLayout,pitchAtX,trackpadDefaultRange} from '../../docs/mobile-studio/trackpad.js';
import {getScale} from '../../docs/shared/world-scales.js';

function setup(t,options={}) {
  const wire=[],local=[],changes=[];
  const audio={start:async()=>true};
  for(const name of ['setControl','setMaster','stopPlayer','noteOn','noteOff','glideAir','glideNote','setNoteVibrato','playDrum','panic','releasePrefix']) {
    audio[name]=(...args)=>local.push([name,...args]);
  }
  const engine=new MusicEngine({audio,onNoteRangeChange:(...args)=>changes.push(args),...options});
  engine.setPeerOutput(bytes=>wire.push([...bytes]));
  t.after(()=>engine.panic());
  return {engine,wire,local,changes};
}
const messages=(wire,kind)=>wire.filter(([status])=>(status&240)===kind);

test('note range validation rejects reversal, malformed and non-MIDI endpoints without rounding',()=>{
  assert.equal(normalizeNoteRange(null),null);
  assert.equal(normalizeNoteRange(undefined),null);
  for(const value of [false,[],{low:72,high:48},{low:-1,high:72},{low:0,high:128},{low:60.5,high:72},{low:'60',high:72},{low:60}, {low:Infinity,high:127}]) {
    assert.equal(normalizeNoteRange(value),undefined);
  }
  assert.deepEqual(normalizeNoteRange({low:0,high:127}),{low:0,high:127});
  assert.deepEqual(normalizeNoteRange({low:60,high:60}),{low:60,high:60});
  assert.equal(noteInRange(60.125,{low:60,high:61}),true);
  assert.equal(noteInRange(59.999,{low:60,high:61}),false);
  assert.equal(noteInRange(61.001,{low:60,high:61}),false);
});

test('Trackpad bounds span octaves while retaining exact fractional scale pitches',()=>{
  const scale=getScale('tr.rast');
  const range={low:50,high:80};
  const layout=trackpadLayout({scale,root:7,octave:3,noteRange:range});
  assert.equal(layout.tonic,50);assert.equal(layout.top,80);
  assert.ok(layout.pitches.length>scale.steps.length*2);
  for(const base of [55,67])for(const step of scale.steps)assert.ok(layout.pitches.includes(base+step));
  assert.ok(layout.pitches.every((pitch,i)=>pitch>=50&&pitch<=80&&(i===0||pitch>layout.pitches[i-1])));
  assert.equal(pitchAtX(layout,-1),layout.pitches[0]);
  assert.equal(pitchAtX(layout,2),layout.pitches.at(-1));
  const free=trackpadLayout({scale,root:7,octave:3,mode:'fretless',noteRange:range});
  assert.equal(pitchAtX(free,0),50);assert.equal(pitchAtX(free,1),80);
  assert.equal(pitchAtX(free,.125),53.75);
  assert.deepEqual(trackpadDefaultRange({root:7,octave:3}),{low:55,high:67});
});

test('finite scales do not invent repeated pitches and empty ranges produce no playable fret',()=>{
  const layout=trackpadLayout({scale:'ar.jins-sikah',root:0,octave:4,noteRange:{low:48,high:84}});
  assert.deepEqual(layout.pitches,[60,61.5,63.5]);
  const empty=trackpadLayout({scale:'ar.jins-sikah',root:0,octave:4,noteRange:{low:70,high:80}});
  assert.deepEqual(empty.pitches,[]);assert.equal(pitchAtX(empty,.5),null);
  const single=trackpadLayout({scale:'major',root:0,octave:4,noteRange:{low:60,high:60}});
  assert.deepEqual(single.pitches,[60]);assert.equal(pitchAtX(single,1),60);
});

test('pitched note-ons respect inclusive sounding bounds; note-offs keep original ownership',async t=>{
  const {engine,wire,local}=setup(t);
  await engine.start();engine.setRoute('chords',{mode:'both',output:'peer-midi'});
  engine.setNoteRange('chords',{low:60,high:61});
  engine.chordOn('pad',[59.99,60,60.125,61,61.001]);
  assert.deepEqual(local.filter(([kind])=>kind==='noteOn').map(([,pitch])=>pitch),[60,60.125,61]);
  assert.deepEqual(messages(wire,144).map(([,pitch])=>pitch),[60,61]);
  engine.setNoteRange('chords',{low:72,high:84});
  assert.deepEqual(messages(wire,128).map(([,pitch])=>pitch),[60,61]);
  engine.chordOff('pad');
  assert.equal(messages(wire,128).length,2,'A late release after editing bounds cannot duplicate note-offs.');
  assert.equal(engine.voices.size,0);
});

test('range changes release only the selected part and leave drums and other sustain owners intact',async t=>{
  const {engine,wire,local}=setup(t);
  await engine.start();
  for(const part of ['chords','helper','drums'])engine.setRoute(part,{mode:'both',output:'peer-midi'});
  engine.control('helper','sustain',1,'physical-pedal');
  engine.helperTestOn('key',60);engine.chordOn('pad',[60]);
  wire.length=0;local.length=0;
  engine.setNoteRange('chords',{low:72,high:84});
  assert.equal(messages(wire,128).length,0,'The helper still owns the shared MIDI pitch.');
  assert.ok(local.some(([kind,prefix])=>kind==='releasePrefix'&&prefix==='["chords",'));
  assert.ok(!local.some(([kind])=>kind==='stopPlayer'));
  assert.ok(!wire.some(([,cc])=>cc===64||cc===120||cc===123));
  assert.equal(engine.setNoteRange('drums',{low:60,high:72}),false);
  engine.drum('kick');assert.ok(messages(wire,144).some(([,pitch])=>pitch===36));
  engine.helperTestOff('key');assert.ok(messages(wire,128).some(([,pitch])=>pitch===60));
  assert.ok([...engine.controls.values()].some(claim=>claim.owner==='physical-pedal'));
});

test('continuous Trackpad and Air notes stop when they leave bounds and range edits clean held voices',async t=>{
  const {engine,wire,local}=setup(t);
  await engine.start();
  for(const part of ['trackpad','air'])engine.setRoute(part,{mode:'both',output:'peer-midi'});
  engine.setNoteRange('trackpad',{low:60,high:72});
  assert.equal(engine.trackpadOn('one',59.9),false);
  assert.equal(engine.trackpadOn('one',60.125),true);
  engine.trackpadMove('one',72.1);
  assert.equal(engine.trackpadVoices.size,0);
  assert.ok(messages(wire,128).some(([,pitch])=>pitch===60));
  engine.trackpadOn('two',67);
  engine.setNoteRange('trackpad',{low:64,high:69});
  assert.equal(engine.trackpadVoices.size,0);
  assert.ok(local.some(([kind,prefix])=>kind==='releasePrefix'&&prefix==='["trackpad",'));
  engine.setNoteRange('air',{low:48,high:72});
  engine.air(60.25,.5);assert.notEqual(engine.airAnchor,null);
  engine.air(72.5,.5);assert.equal(engine.airAnchor,null);
});

test('saved ranges are sanitized and getters cannot mutate a live range',t=>{
  const {engine,changes}=setup(t,{noteRanges:{chords:{low:48,high:84},air:{low:90,high:10},drums:{low:60,high:72}}});
  assert.deepEqual(engine.getNoteRange('chords'),{low:48,high:84});
  assert.equal(engine.getNoteRange('air'),null);assert.equal(engine.getNoteRange('drums'),null);
  const copy=engine.getNoteRange('chords');copy.low=0;
  assert.equal(engine.getNoteRange('chords').low,48);
  assert.equal(engine.setNoteRange('chords',{low:90,high:10}),false);
  assert.equal(changes.length,0);
  assert.equal(engine.setNoteRange('chords',null),true);
  assert.deepEqual(changes,[['chords',null]]);
  assert.equal(engine.setNoteRange('chords',null),true);assert.equal(changes.length,1);
});
