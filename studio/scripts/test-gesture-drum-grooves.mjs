import test from 'node:test';
import assert from 'node:assert/strict';
import {chooseDrumStyle,normalizeDrumPattern,drumsAtStep} from '../Resources/gesture-player/drum-pattern.mjs';
import {Sequencer} from '../Resources/gesture-player/accompaniment-clock.mjs';

test('eight playable drum arrangements have distinct rhythm, General MIDI sounds, and independent lane mutes',()=>{
  const seed=normalizeDrumPattern({enabled:true}), signatures=new Set();
  assert.equal(seed.trigger,'notes');assert.equal(seed.latch,false);
  for(const id of ['rock','house','hiphop','funk','reggae','bossa','jazzfunk','hand']){
    const pattern=chooseDrumStyle(seed,id);
    signatures.add(JSON.stringify(Array.from({length:16},(_,i)=>drumsAtStep(pattern,i))));
    assert.equal(pattern.style,id);
    assert.deepEqual(normalizeDrumPattern(JSON.parse(JSON.stringify(pattern))),pattern);
  }
  assert.equal(signatures.size,8);
  const house=chooseDrumStyle(seed,'house');
  assert.deepEqual(drumsAtStep(house,4).map(({note})=>note),[36,39]);
  assert.deepEqual(drumsAtStep(house,2).map(({note})=>note),[46]);
  house.muted.hat=true;assert.deepEqual(drumsAtStep(house,2),[]);
  house.sounds.snare='kick';assert.deepEqual(drumsAtStep(house,4).map(({note})=>note),[36]);
});

test('legacy edited steps, silence and personal sounds survive visiting a factory groove',()=>{
  const legacy=normalizeDrumPattern({enabled:true,rows:{hat:Array(16).fill(false),lowTom:[true]}});
  assert.equal(legacy.style,'custom');assert.deepEqual(drumsAtStep(legacy,0).map(({note})=>note),[36,45]);
  const chosen=chooseDrumStyle({...legacy,trigger:'continuous',latch:true},'funk');
  const restored=chooseDrumStyle(normalizeDrumPattern(JSON.parse(JSON.stringify(chosen))),'custom');
  assert.deepEqual(restored.rows,legacy.rows);assert.equal(restored.trigger,'continuous');assert.equal(restored.latch,true);
});

test('note trigger and pitched parts join the same downbeat after silence and release without a click',()=>{
  let now=0;const events=[];
  const clock=new Sequencer({clock:()=>now,setTimer:()=>1,clearTimer(){},onBeat:()=>events.push('click'),
    onGrid:step=>events.push('drum'+step),onNoteOn:()=>events.push('arp'),onNoteOff:()=>events.push('off')});
  clock.configure(0,{part:'synth',pattern:'up',source:0,follow:true,enabled:true});clock.start();
  now=510.8;assert.deepEqual(events,[]);clock.setChord(0,[67,70-5.66/100,74+1.89/100],{gridEnabled:true});
  assert.deepEqual(events,['drum0','arp']);clock.setChord(0,[],{gridEnabled:false});now+=2700;clock.refreshClock();
  assert.deepEqual(events,['drum0','arp','off']);clock.setChord(0,[62],{gridEnabled:true});assert.equal(events.at(-2),'drum0');
  clock.stop();
});


test('one output update delivers a whole chord pulse, its legato change and its gate release',()=>{
  const snapshots=[];
  const clock=new Sequencer({clock:()=>0,setTimer:()=>1,clearTimer(){},
    onVoicesChanged:(lane,voices)=>snapshots.push(voices.map(voice=>voice.note))});
  clock.configure(0,{part:'synth',pattern:'pulse',source:0,enabled:true,follow:true});
  clock.start();
  const original=Array.from({length:12},(_,i)=>55+i);
  clock.setChord(0,original);
  clock.setChord(0,original.slice(4));
  clock.stop();
  assert.deepEqual(snapshots,[original,original.slice(4),[]]);
});

import {kitHitsAtStep} from '../Resources/gesture-player/camera-accompaniment.mjs';
test('changing the live kit preserves the pattern and combines duplicate mapped hits',()=>{
  const house=chooseDrumStyle(normalizeDrumPattern({enabled:true}),'house');
  const notes=kit=>Array.from(kitHitsAtStep(house,4,kit),hit=>hit.note);
  assert.deepEqual(notes('darbuka'),[64,63]);
  assert.deepEqual(notes('studio'),[36,39]);
  house.sounds.kick='snare';
  assert.deepEqual(notes('studio'),[38,39]);
  assert.deepEqual(notes('darbuka'),[63]);
});
