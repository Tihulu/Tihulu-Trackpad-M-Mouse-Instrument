import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeInstrumentProfile,selectInstrumentProfile,profilesFromHost,manualInstrumentProfile,ProgramProfiles} from '../../docs/mobile-studio/instrument-profiles.js';

test('recognized host track names choose a family with explicit source and unknown names expose no guessed set',()=>{
  for(const [name,family] of [['Vintage Mellotron','mellotron'],['Studio Strings Legato','strings'],['Flüt Solo','winds'],['Muted Trumpet','brass'],['Vintage Electric Piano','keys'],['Nylon Guitar','plucked'],['Alchemy Ambient Pad','synth']]) {
    assert.deepEqual(selectInstrumentProfile(profilesFromHost({trackName:name}),1),{channel:0,family,name,source:'host-track'});
  }
  assert.deepEqual(profilesFromHost({trackName:'Instrument 3'}),{version:1,profiles:[]});
  assert.equal(selectInstrumentProfile(profilesFromHost({trackName:''}),1),null);
});

test('MIDI programs follow their channel and committed bank, and clear when the feedback input changes',()=>{
  const state=new ProgramProfiles(),receive=data=>state.receive({inputId:'logic-return',data});
  receive([0xc2,73]);receive([0xc4,40]);
  assert.equal(selectInstrumentProfile(state.snapshot(),3).family,'winds');
  assert.equal(selectInstrumentProfile(state.snapshot(),5).family,'strings');
  assert.equal(selectInstrumentProfile(state.snapshot(),1),null);
  receive([0xb2,0,9]);
  assert.equal(selectInstrumentProfile(state.snapshot(),3).family,'winds');
  receive([0xc2,73]);
  assert.equal(selectInstrumentProfile(state.snapshot(),3),null);
  assert.equal(selectInstrumentProfile(state.snapshot(),5).family,'strings');
  receive([0xc9,40]);assert.equal(selectInstrumentProfile(state.snapshot(),10),null);
  state.receive({inputId:'another-input',data:[0xc0,4]});
  assert.equal(selectInstrumentProfile(state.snapshot(),5),null);
  assert.equal(selectInstrumentProfile(state.snapshot(),1).family,'keys');
  state.clear();assert.deepEqual(state.snapshot(),{version:1,profiles:[]});
});

test('profile metadata accepts only bounded known set records and exact channel precedence',()=>{
  const manual=manualInstrumentProfile('mellotron');
  assert.deepEqual(normalizeInstrumentProfile(manual),manual);
  assert.equal(manualInstrumentProfile('unknown'),null);
  const record=manual.profiles[0];
  for(const item of [{...record,channel:17},{...record,family:'__proto__'},{...record,name:'x'.repeat(121)},{...record,name:'x\nscript'},{...record,source:'invented'},{...record,program:128}]) {
    assert.equal(normalizeInstrumentProfile({version:1,profiles:[item]}),null);
  }
  assert.equal(normalizeInstrumentProfile({version:1,profiles:[record,record]}),null);
  assert.equal(normalizeInstrumentProfile({version:2,profiles:[]}),null);
  assert.equal(normalizeInstrumentProfile({version:1,profiles:Array(18).fill(record)}),null);
  const mapped={version:1,profiles:[record,{...record,channel:2,family:'brass'}]};
  assert.equal(selectInstrumentProfile(mapped,2).family,'brass');
  assert.equal(selectInstrumentProfile(mapped,3).family,'mellotron');
});
