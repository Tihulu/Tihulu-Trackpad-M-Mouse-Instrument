import test from 'node:test';
import assert from 'node:assert/strict';
import {panelControls} from '../../docs/mobile-studio/panel-controls.js';
import {normalizePanelPreset,normalizePanelPresetFile,parsePanelPresetFile,mergePanelPresets,panelPresetFile} from '../../docs/mobile-studio/panel-presets.js';
const preset=(extra={})=>({id:'preset-a',name:'Warm strings',group:'strings',cc:3,pitchMode:'spring',range:{low:48,high:84},
  values:{bowPressure:51,expression:114,...extra.values},...extra});
const file=records=>({format:'tihulu-midi-panel',version:1,presets:records});

test('named panel preset round-trips every nontransient control, custom CC and range',()=>{
  const values=Object.fromEntries(panelControls.map(control=>[control.action,control.action==='pitch'?-6800:control.initial]));
  values['cc:85']=103;
  const item=preset({pitchMode:'keep',values});
  assert.deepEqual(parsePanelPresetFile(JSON.stringify(file([item]))),file([item]));
});
test('spring bend is always omitted even if saved while a note gesture is active',()=>{
  assert.deepEqual(normalizePanelPreset(preset({values:{pitch:8191,brightness:73}})).values,{brightness:73});
});
test('keep mode remembers signed 14-bit bend without rounding or normalization loss',()=>{
  for(const pitch of [-8192,-1,0,1,8191])
    assert.equal(normalizePanelPreset(preset({pitchMode:'keep',values:{pitch}})).values.pitch,pitch);
});
test('presets do not accept sustain, channel mode, bank, parameter selector or arbitrary controls',()=>{
  for(const action of ['sustain','cc:64','cc:66','cc:120','cc:123','cc:0','cc:32','cc:6','cc:98','cc:99','cc:100','cc:101','program','output'])
    assert.equal(normalizePanelPreset(preset({values:{[action]:127}})),null,action);
});
test('finite integer MIDI bytes and bend bounds are enforced',()=>{
  for(const value of [-1,128,NaN,Infinity,'64',0.4])assert.equal(normalizePanelPreset(preset({values:{modulation:value}})),null);
  for(const value of [-8193,8192,'0',0.5])assert.equal(normalizePanelPreset(preset({pitchMode:'keep',values:{pitch:value}})),null);
});
test('range can be automatic or one note, and rejects inverted/fractional/out-of-range input',()=>{
  assert.equal(normalizePanelPreset(preset({range:null})).range,null);
  assert.deepEqual(normalizePanelPreset(preset({range:{low:60,high:60}})).range,{low:60,high:60});
  for(const range of [undefined,{},[0,127],{low:65,high:64},{low:-1,high:127},{low:0,high:128},{low:0.1,high:50}])
    assert.equal(normalizePanelPreset(preset({range})),null);
});
test('old named CC aliases canonicalize without conflicting owners',()=>{
  assert.deepEqual(normalizePanelPreset(preset({values:{'cc:14':72}})).values,{tapeFlute:72});
  assert.equal(normalizePanelPreset(preset({values:{'cc:14':72,tapeFlute:44}})),null);
  assert.deepEqual(normalizePanelPreset(preset({values:{'cc:14':72,tapeFlute:72}})).values,{tapeFlute:72});
});
test('safe bounded identity, names, control sets and version are required',()=>{
  for(const extra of [{id:''},{id:'../preset'},{name:''},{name:' '.repeat(2)},{name:'x'.repeat(65)},{name:'line\nfeed'},
    {group:'unknown'},{pitchMode:'unknown'},{cc:64},{values:[]},{values:null}])
    assert.equal(normalizePanelPreset(preset(extra)),null);
  assert.equal(normalizePanelPresetFile({...file([preset()]),version:2}),null);
  assert.equal(normalizePanelPresetFile({...file([preset()]),format:'other'}),null);
  assert.equal(parsePanelPresetFile('{'),null);
});
test('normalization strips routing and foreign properties from reusable export',()=>{
  const input=preset({route:{output:'private-device',channel:16},sustain:true});
  const normalized=normalizePanelPreset(input);
  assert.equal('route' in normalized,false);assert.equal('sustain' in normalized,false);
  input.values.bowPressure=1;
  assert.equal(normalized.values.bowPressure,51);
});
test('prototype-shaped keys are never treated as legal MIDI actions',()=>{
  for(const input of ['{"__proto__":127}','{"constructor":127}','{"toString":1}'])
    assert.equal(normalizePanelPreset(preset({values:JSON.parse(input)})),null);
});
test('bank limits and duplicate IDs prevent ambiguous overwrite',()=>{
  assert.equal(normalizePanelPresetFile(file([preset(),preset({name:'Other'})])),null);
  assert.equal(normalizePanelPresetFile(file(Array.from({length:51},(_,i)=>preset({id:'p'+i})))),null);
  assert.equal(parsePanelPresetFile(' '.repeat(262145)),null);
});
test('import merges as new copies without modifying saved presets or applying any values',()=>{
  const existing=[preset()],incoming=[preset(),preset({id:'another',name:'Warm strings'})];
  const merged=mergePanelPresets(existing,incoming);
  assert.equal(merged.length,3);assert.equal(new Set(merged.map(p=>p.id)).size,3);
  assert.deepEqual(merged.map(p=>p.name),['Warm strings','Warm strings (2)','Warm strings (3)']);
  assert.deepEqual(existing,[preset()]);assert.deepEqual(incoming,[preset(),preset({id:'another',name:'Warm strings'})]);
});
test('import suffixes preserve the 64-character name limit',()=>{
  const merged=mergePanelPresets([preset({name:'A'.repeat(64)})],[preset({name:'A'.repeat(64)})]);
  assert.equal(merged[1].name.length,64);assert.ok(merged[1].name.endsWith(' (2)'));
});
test('full-bank import is rejected atomically',()=>{
  const full=Array.from({length:50},(_,i)=>preset({id:'p'+i,name:'Preset '+i}));
  assert.equal(mergePanelPresets(full,[preset()]),null);assert.equal(full.length,50);
});
test('bad in-memory export cannot silently write an unreadable bank',()=>{
  assert.throws(()=>panelPresetFile([preset({values:{sustain:127}})]),TypeError);
});
