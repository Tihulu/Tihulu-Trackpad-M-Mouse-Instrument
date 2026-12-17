// SPDX-License-Identifier: AGPL-3.0-or-later
import test from 'node:test';
import assert from 'node:assert/strict';
import {DRUMS,DRUM_KIT_PRESETS,DRUM_KIT_TONES} from '../../docs/mobile-studio/drum-kits.js';
import {DRUM_NOTES} from '../../docs/mobile-studio/music.js';
import {DEFAULT_DRUMS,DRUM_KITS,drumBank,expandedDrums,drumProfile,originalDrum,placeDrum,switchDrumLayout,readPresets,validDrum,writePreset} from '../../docs/mobile-studio/pad-library.js';

test('finger layouts retain every 4×4 MIDI note and the nine additional percussion voices',()=>{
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
    if(legacyNotes[id])assert.deepEqual(original.map(p=>p.note).sort(),legacyNotes[id].sort(),id);
    else {
      const source=DRUM_KIT_PRESETS.find(kit=>kit.id===id);
      const old=[...source.voices,...source.extras].map(voice=>({voice,note:DRUM_NOTES[voice],name:''}));
      const sort=(a,b)=>a.voice.localeCompare(b.voice);
      assert.deepEqual(original.slice().sort(sort),old.slice().sort(sort),id);
      assert.deepEqual(drumProfile({drums:old}),{drums:bank,drumLayout:id},id);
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

test('all factory drum grids start at bottom left, grow upward, and keep the lower 4×4 on expansion',()=>{
  for(const {id,bank} of DRUM_KITS){
    assert.equal(bank.length,25,id);
    const core=[];
    for(const side of [3,4,5]){
      const cells=new Set();
      for(let i=0;i<side*side;i++){
        const button={style:{}};
        const col=placeDrum(button,i,side,id), fromBottom=side-Number(button.style.gridRow);
        assert.equal(Number(button.style.gridColumn),1+col);
        assert.ok(fromBottom>=0&&fromBottom<side&&col>=0&&col<side,id);
        if(i<3)assert.deepEqual([fromBottom,col],[0,i],id);
        if(side===4)core.push([fromBottom,col]);
        if(side===5 && i<16)assert.deepEqual([fromBottom,col],core[i],id);
        cells.add([fromBottom,col].join(','));
      }
      assert.equal(cells.size,side*side,id);
    }
  }
  const old={style:{}};
  assert.equal(placeDrum(old,7,4,null),3);
  assert.deepEqual(old.style,{});
  assert.deepEqual(DEFAULT_DRUMS.map(d=>d.voice),[
    'kick','snare','closedhat','openhat','clap','rim','crash','ride',
    'tomlow','tommid','tomhigh','cowbell','subkick','gatesnare','pedalhat','ridebell'
  ]);
  assert.equal(new Set(DEFAULT_DRUMS.map(p=>p.voice)).size,16);
});

test('tone follows the selected style, keeping edited pads and the matching kit reset',()=>{
  const profile={...drumProfile(),loadedBanks:{drums:null}};
  profile.drums[4]={voice:'clap',note:39,name:'',custom:true};
  profile.drums[24]={voice:'triangle',note:104,name:'Custom'};
  for(const {id} of DRUM_KIT_TONES){
    switchDrumLayout(profile,id);
    const expected=drumProfile({drumTone:id});
    assert.equal(profile.drumLayout,expected.drumLayout);
    assert.deepEqual(profile.drums.slice(0,4),expected.drums.slice(0,4));
    assert.equal(profile.drums[4].voice,'clap');
    assert.equal(profile.drums[24].name,'Custom');
    assert.equal(profile.drums[24].note,104);
    assert.deepEqual(originalDrum(profile.drumLayout,24),expected.drums[24]);
    assert.deepEqual(drumProfile(JSON.parse(JSON.stringify(profile))).drums,profile.drums);
  }
  for(const [tone,hits] of [
    ['kasik','dairedum dairetek spoons masa'],['glitch','punchkick bitsnare closedhat openhat'],
    ['deep808','subkick snare closedhat openhat'],['club909','punchkick clap closedhat openhat'],
    ['house','kick clap closedhat openhat'],['brushes','kick brushtap brushsweep ride'],
    ['anatolian','darbukadum darbukatek darbukaka tambourine'],['frame','bendirdum bendirtek kudumlow kudumhigh']
  ]){
    switchDrumLayout(profile,tone);
    assert.equal(profile.drums.slice(0,4).map(p=>p.voice).join(' '),hits);
  }
  profile.drums[4]=originalDrum(profile.drumLayout,4);
  assert.equal(profile.drums[4].voice,'darbukadum');
  assert.equal(switchDrumLayout(profile,'studio'),true);
  assert.equal(profile.drums[4].voice,'clap');
});

test('old factory profiles upgrade, while named and edited legacy banks retain all assignments and orientation',()=>{
  const keys='kick snare closedhat openhat clap tomlow crash ride tommid tomhigh rim cowbell kick snare closedhat ride'.split(' ');
  const notes=[36,38,42,46,39,45,49,51,48,50,37,56,35,40,44,53];
  const old=keys.map((voice,i)=>({voice,note:notes[i],name:''}));
  assert.deepEqual(drumProfile({drums:old}),drumProfile());
  assert.deepEqual(drumProfile({drums:old,drumTone:'davul'}),drumProfile({drumTone:'davul'}));
  for(const raw of [
    {drums:old,loadedBanks:{drums:{id:'custom'}}},
    {drums:old.map((d,i)=>i===2?{...d,note:51}:d)},
    {drums:old.map((d,i)=>i===12?{...d,name:'Alt'}:d)}
  ]){
    const legacy=drumProfile(raw);
    assert.equal(legacy.drumLayout,null);
    assert.deepEqual(legacy.drums.slice(0,16),raw.drums);
    assert.equal(switchDrumLayout(legacy,'hiphop'),false);
    assert.deepEqual(drumProfile(legacy),legacy);
  }
  const entries=new Map(),storage={get length(){return entries.size;},key:i=>[...entries.keys()][i],getItem:k=>entries.get(k),setItem:(k,v)=>entries.set(k,v)};
  const profile=drumProfile({drumTone:'anatolian'});
  writePreset(storage,'drums','My drums',profile.drums,'abc','anatolian',profile.drumLayout);
  const saved=readPresets(storage,'drums')[0];
  assert.equal(saved.drumLayout,'turkish');
  assert.equal(switchDrumLayout({...profile,loadedBanks:{drums:saved}},'studio'),false);
});
