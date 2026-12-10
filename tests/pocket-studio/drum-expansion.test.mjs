// SPDX-License-Identifier: AGPL-3.0-or-later
import test from 'node:test';
import assert from 'node:assert/strict';
import {DRUMS,DRUM_KIT_PRESETS} from '../../docs/mobile-studio/drum-kits.js';
import {DRUM_NOTES} from '../../docs/mobile-studio/music.js';
import {DEFAULT_DRUMS,DRUM_KITS,drumBank,expandedDrums,readPresets,validDrum,writePreset} from '../../docs/mobile-studio/pad-library.js';

test('5×5 kits keep Pocket and shared 4×4 assignments and add nine different voices and MIDI notes',()=>{
  const legacyNotes={
    'gm-studio':[36,38,42,46,39,45,49,51,48,50,37,56,35,40,44,53],
    'toms-cymbals':[41,43,45,47,48,50,37,56,42,44,46,55,49,57,51,59],
    house:[36,39,42,46,35,40,44,51,37,41,47,50,56,49,53,55],
    'jazz-ride':[51,53,44,37,35,38,42,46,43,47,48,50,59,55,49,57],
    'funk-percussion':[36,38,37,56,42,44,46,39,60,61,63,64,35,40,49,51]
  };
  const layouts=new Set();
  for(const {id,bank,aliases} of DRUM_KITS){
    assert.equal(bank.length,25,id);
    const original=bank.slice(0,16);
    if(legacyNotes[id])assert.deepEqual(original.map(p=>p.note),legacyNotes[id],id);
    else {
      const source=DRUM_KIT_PRESETS.find(kit=>kit.id===id);
      assert.deepEqual(original,[...source.voices,...source.extras].map(voice=>({voice,note:DRUM_NOTES[voice],name:''})),id);
    }
    assert.deepEqual(expandedDrums(original),bank,id);
    const extra=bank.slice(16);
    layouts.add(extra.map(p=>p.voice).join(','));
    for(const prop of ['voice','note']){
      const seen=new Set(original.map(p=>p[prop]));
      for(const pad of extra){
        assert.ok(!seen.has(pad[prop]),id+' duplicates '+pad[prop]);
        seen.add(pad[prop]);
      }
    }
    for(const pad of extra){
      assert.deepEqual(validDrum(pad),pad,id);
      const drum=DRUMS.find(d=>d.id===pad.voice);
      for(const name of [drum.name,drum.tr,drum.de])assert.ok(aliases.includes(name),id+' missing '+name);
    }
  }
  assert.equal(layouts.size,DRUM_KITS.length);
  assert.deepEqual(expandedDrums().slice(0,16),DEFAULT_DRUMS);
});

test('expansion repairs invalid pads, keeps edits and provides independent reset values through pad 25',()=>{
  const kit=DRUM_KITS.find(row=>row.id==='turkish');
  const old=drumBank(kit.bank.slice(0,16));
  old[0].name='Renamed';
  const next=expandedDrums(old);
  assert.equal(next[0].name,'Renamed');
  assert.deepEqual(next.slice(16),kit.bank.slice(16));
  assert.ok(next.slice(16).some(p=>p.voice==='davuldum'));
  assert.ok(next.slice(16).some(p=>p.voice==='kudumhigh'));
  next[0].name='Changed';
  next[16].voice=['kick'];
  next[17].voice='constructor';
  next[18].note=128;
  next[19].note=40.5;
  next[20]=null;
  next[24]={voice:'triangle',note:127,name:'   Last bell   ',unused:'discard'};
  next[25]={voice:'cowbell',note:0};
  const restored=expandedDrums(next);
  assert.equal(restored.length,25);
  assert.deepEqual(restored.slice(16,24),kit.bank.slice(16,24));
  assert.deepEqual(restored[24],{voice:'triangle',note:127,name:'Last bell'});
  assert.equal(old[0].name,'Renamed');
  assert.deepEqual(expandedDrums(kit.bank),kit.bank);
  for(let i=0;i<25;i++)assert.notEqual(restored[i],kit.bank[i]);
  const defaults=expandedDrums();
  defaults[24].name='Changed';
  assert.equal(expandedDrums()[24].name,'');
  assert.deepEqual(expandedDrums(null),expandedDrums([]));
});

test('named 16-pad presets keep their original shape until explicitly saved with 25 pads',()=>{
  const entries=new Map();
  const storage={get length(){return entries.size;},key:i=>[...entries.keys()][i],getItem:k=>entries.get(k),setItem:(k,v)=>entries.set(k,v)};
  const kit=DRUM_KITS.find(k=>k.id==='samba');
  const old=kit.bank.slice(0,16);
  writePreset(storage,'drums','Samba',old,'saved',kit.kit);
  const read=()=>readPresets(storage,'drums')[0];
  assert.deepEqual(read().bank,old);
  const full=expandedDrums(read().bank);
  assert.deepEqual(full,kit.bank);
  full[8].name='Nine';
  full[24]={voice:'gong',note:0,name:'Final'};
  writePreset(storage,'drums','Samba',full,'saved',kit.kit);
  assert.equal(storage.length,1);
  assert.equal(read().kit,kit.kit);
  assert.deepEqual(read().bank,full);
  assert.deepEqual(drumBank(full.slice(0,19)).slice(0,19),full.slice(0,19));
});
