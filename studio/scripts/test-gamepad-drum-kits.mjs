// SPDX-License-Identifier: AGPL-3.0-or-later
import assert from 'node:assert/strict';
import test from 'node:test';
import {cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';

// Mirror the production editor directory names. Its /camera/scale-catalog.mjs
// comes from the gesture-player source when the web assets are packaged.
const resources = fileURLToPath(new URL('../Resources/',import.meta.url));
const root = mkdtempSync(join(tmpdir(),'tihulu-gamepad-kits-'));
process.on('exit',()=>rmSync(root,{recursive:true,force:true}));
writeFileSync(join(root,'package.json'),JSON.stringify({type:'module'}));
// Core settings share note-range validation with the MIDI panel resources.
for(const folder of ['gamepad-studio','shared','mobile-studio'])
  cpSync(join(resources,folder),join(root,folder),{recursive:true});
mkdirSync(join(root,'camera'));
cpSync(join(resources,'gesture-player/scale-catalog.mjs'),join(root,'camera/scale-catalog.mjs'));
const load = name => import(pathToFileURL(join(root,'gamepad-studio',name)));
const {DRUMS, DRUM_KIT_PRESETS, DRUM_KIT_TONES, applyDrumKit, createPlayer, currentDrumKit,
  deleteDrumKit, rolePreset, sanitizeConfig, sanitizePlayer, saveDrumKit} = await load('core.js');
const {DRUM_SLOTS} = await load('drum-kits.js');
const {chooseDrumStyle,normalizeDrumPattern} = await load('drum-pattern.mjs');

const fresh = () => createPlayer(0);
const reload = (p) => sanitizeConfig(JSON.parse(JSON.stringify({players:[p]}))).players[0];

test('factory layouts match every existing drum groove and hold valid, named internal and MIDI voices', () => {
  const tones = new Set(DRUM_KIT_TONES.map(t => t.id));
  const voices = new Map(DRUMS.map(d => [d.id,d]));
  assert.equal(voices.size,DRUMS.length);
  assert.equal(tones.size,DRUM_KIT_TONES.length);
  assert.ok(voices.size>=52 && tones.size>=24 && DRUM_KIT_PRESETS.length>=22);
  assert.equal(new Set(DRUM_KIT_PRESETS.map(k => k.voices.join())).size,DRUM_KIT_PRESETS.length);
  assert.deepEqual(new Set(DRUM_KIT_PRESETS.flatMap(p=>p.voices)),new Set(voices.keys()));
  for (const preset of DRUM_KIT_PRESETS) {
    if (preset.id!=='classic') assert.equal(chooseDrumStyle(normalizeDrumPattern(null),preset.id).style,preset.id);
    assert.ok(preset.name.en && preset.name.tr && preset.name.de && tones.has(preset.kit));
    assert.equal(preset.voices.length,DRUM_SLOTS.length);
    assert.equal(preset.voices.length+preset.extras.length,16);
    assert.ok(preset.extras.every(id=>voices.has(id)));
    const player = applyDrumKit(fresh(),preset.id);
    assert.equal(currentDrumKit(reload(player)),preset.id);
    DRUM_SLOTS.forEach((slot,i) => {
      const expected = voices.get(preset.voices[i]);
      assert.ok(expected.name && expected.tr && expected.de);
      assert.ok(Number.isInteger(expected.note) && expected.note>=0 && expected.note<=127);
      assert.deepEqual(player.buttons[slot],{type:'drum',drum:expected.id,note:expected.note,mode:'oneshot'});
    });
  }
});

test('classic button placement and legacy customized sessions reopen losslessly', () => {
  const classic = fresh();
  assert.equal(currentDrumKit(classic),'classic');
  assert.deepEqual(DRUM_SLOTS.map(slot=>classic.buttons[slot].note),
    [36,38,42,46,39,49,45,51,47,50,56,37,45,50]);
  const legacy = {...classic,kit:'electronic',buttons:{...classic.buttons,0:{type:'drum',drum:'kick',note:22,label:'My kick'}}};
  const restored = reload(legacy);
  assert.equal(currentDrumKit(restored),'custom');
  assert.equal(restored.buttons[0].note,22); assert.equal(restored.buttons[0].label,'My kick');
  assert.equal(restored.kit,'electronic');
  assert.equal(currentDrumKit({...classic,kit:'lofi'}),'custom');
  assert.equal(applyDrumKit(legacy,'missing'),legacy);
  const melodic = createPlayer(1);
  assert.equal(applyDrumKit(melodic,'house'),melodic);
});

test('changing a layout retains destination, input profile, mix, pedal, axes and current sequencer', () => {
  const source = fresh();
  Object.assign(source,{name:'Deniz',output:'midi',midiOutput:'Logic rack',channel:7,inputChannel:4,
    velocity:123,volume:.46,deadzone:.33,helperTarget:2,midiThru:true,transpose:4,
    inputProfile:{physicalMap:'untouched'},accompaniment:{drums:{style:'custom'}},followDrumStyle:false});
  source.axes.rx = {action:'cc:32',mode:'keep',invert:true,sensitivity:1.75};
  source.buttons[8] = {type:'control',action:'sustain',mode:'toggle',label:'Pedal'};
  source.buttons[9] = {type:'note',note:12,mode:'hold'};
  const before = structuredClone(source);
  const next = applyDrumKit(source,'turkish');
  for (const key of Object.keys(source).filter(k=>!['buttons','kit'].includes(k))) assert.deepEqual(next[key],source[key]);
  assert.deepEqual(next.buttons[8],source.buttons[8]); assert.deepEqual(next.buttons[9],source.buttons[9]);
  assert.deepEqual(source,before); assert.equal(next.buttons[0].drum,'darbukadum');
  assert.equal(next.buttons[1].drum,'darbukatek'); assert.equal(next.buttons[2].drum,'darbukaka');
  assert.equal(reload(next).followDrumStyle,false);
});

test('named custom kits survive switches, roles and JSON without sharing any live mapping', () => {
  const player = applyDrumKit(fresh(),'bossa');
  player.buttons[0] = {type:'drum',drum:'congalow',note:88,mode:'oneshot',label:'Kit rack'};
  player.buttons[4] = {type:'chord',notes:[60,64.25,69],mode:'toggle',label:'Harmony'};
  player.buttons[15] = {type:'off'};
  assert.equal(currentDrumKit(player),'custom');
  let saved = saveDrumKit(player,'  Live kit  ');
  assert.equal(saved.drumKits[0].name,'Live kit');
  const id = currentDrumKit(saved);
  assert.equal(id,'user-1');
  saved.buttons[0].note=34; assert.equal(saved.drumKits[0].buttons[0].note,88);
  assert.equal(currentDrumKit(saved),'custom');
  let other = applyDrumKit(saved,'house');
  other = rolePreset('helper',0,other);
  assert.equal(other.drumKits[0].id,id);
  other=rolePreset('drums',0,reload(other));
  other.channel=3; other.velocity=71;
  const recalled=applyDrumKit(other,id);
  assert.equal(currentDrumKit(recalled),id); assert.equal(recalled.kit,'latin');
  assert.equal(recalled.buttons[0].note,88); assert.equal(recalled.buttons[0].label,'Kit rack');
  assert.deepEqual(recalled.buttons[4],player.buttons[4]); assert.deepEqual(recalled.buttons[15],{type:'off'});
  assert.equal(recalled.channel,3); assert.equal(recalled.velocity,71);
  recalled.buttons[4].notes[0]=23; assert.equal(recalled.drumKits[0].buttons[4].notes[0],60);
  const one=saveDrumKit(recalled,'LIVE KIT'); assert.equal(one.drumKits.length,1);
  assert.equal(one.drumKits[0].id,id); assert.equal(one.drumKits[0].buttons[4].notes[0],23);
  const removed=deleteDrumKit(one,id); assert.equal(currentDrumKit(removed),'custom');
  assert.deepEqual(removed.buttons,one.buttons); assert.equal(removed.drumKits.length,0);
  assert.ok(!createPlayer(2).drumKits);
});

test('imports validate saved mappings, deduplicate names and reject malformed IDs', () => {
  const p = saveDrumKit(fresh(),'Stage'); const s = p.drumKits[0];
  const malformed = reload({...p,drumKitPreset:'bad',drumKits:[
    null, {id:'user-2',name:'broken',kit:'studio',buttons:{}}, {...s,id:'__proto__'},
    {...s,id:'user-2',kit:'unknown'}, s,{...s,id:'user-3',name:'STAGE'}, {...s,name:'Second'},
  ]});
  assert.deepEqual(malformed.drumKits.map(x=>x.id),['user-1']); assert.ok(!malformed.drumKitPreset);
  assert.equal(saveDrumKit(p,'   '),p); assert.equal(deleteDrumKit(p,'classic'),p);
  const unsafe=structuredClone(s); unsafe.buttons[0]={type:'drum',drum:'invalid',note:999};
  assert.deepEqual(sanitizePlayer({...p,drumKits:[unsafe]}).drumKits[0].buttons[0],
    {type:'drum',drum:'kick',note:127,mode:'oneshot'});
  let full=fresh();
  for(let n=0;n<24;n++) full=saveDrumKit(full,'Kit '+n);
  assert.equal(full.drumKits.length,24); assert.equal(saveDrumKit(full,'One too many'),full);
  assert.equal(saveDrumKit(full,'KIT 9').drumKits.length,24);
  const replaced=saveDrumKit(deleteDrumKit(full,'user-12'),'New kit');
  assert.equal(replaced.drumKitPreset,'user-12');
  const long=saveDrumKit(fresh(),'x'.repeat(80)); assert.equal(long.drumKits[0].name.length,48);
});
