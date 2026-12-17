// SPDX-License-Identifier: AGPL-3.0-or-later
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {PIANO_PRESETS,PIANO_GROUPS} from '../../docs/scale-piano/sound-bank.js';
import {handTones,handToneGroups,isHandTone,createHandVoiceFactory} from '../../docs/camera/hand-voices.mjs';
import {strikeShape,strikeMode} from '../../docs/camera/tone-dynamics.mjs';
import {PAD_SOUNDS,padModel} from '../../docs/mobile-studio/pad-sounds.js';

import {drumBanks,drumKit,drumVoices,resolveDrumHit} from '../../docs/camera/drums.mjs';

const models=PIANO_PRESETS.filter(p=>p.kind!=='sample');
test('the offline Hand catalog matches every playable model and preserves its own basic waves',()=>{
  assert.equal(handTones.length,142);
  assert.deepEqual(handTones.slice(0,3).map(p=>p.id),['triangle','sine','sawtooth']);
  assert.deepEqual(handToneGroups.slice(1),PIANO_GROUPS);
  assert.deepEqual(handTones.slice(3),models);
  assert.ok(!isHandTone('kanun-sampled')&&!isHandTone('constructor'));
  for(const p of models){
    assert.ok(isHandTone(p.id));
    assert.deepEqual(padModel(p.id),p);
    if(p.name.de)assert.equal(PAD_SOUNDS.find(x=>x.id===p.id).name.de,p.name.de);
    assert.ok(Object.isFrozen(handTones.find(x=>x.id===p.id).partials));
  }
});

test('each model responds continuously to touch and keeps the reference strike',()=>{
  for(const sound of models){
    const hz=261.63;
    let last=0;
    for(let i=1;i<=127;i++){
      const {cutoff,bloom,noise}=strikeShape(sound,hz,i/127);
      assert.ok(cutoff>last&&cutoff>=hz&&bloom>=0&&noise>=0,sound.id);
      if(i===110)assert.equal(cutoff,Math.max(2*hz,sound.cutoff*(.55+.45*(110/127))));
      last=cutoff;
    }
  }
  const mode=models.find(p=>p.id==='bonang');
  function probe(v,r){
    const param={cancelScheduledValues(){},setValueAtTime(value){this.peak=value;},
      setTargetAtTime(value,t,tau){this.tail=value;this.tau=tau;}};
    strikeMode(param,.4,r,mode,v,0);
    return param;
  }
  const soft=probe(.2,4.15),hard=probe(.9,4.15),low=probe(.9,1.52);
  assert.ok(soft.peak<hard.peak && hard.tail<hard.peak && hard.tau<low.tau);
});

test('Hand plays fractional pitches using the correct wave, pairs and bell modes, then disconnects',()=>{
  let linked=0;
  const param=()=>({value:0,cancelScheduledValues(){},setValueAtTime(v){this.value=v;},setTargetAtTime(){}});
  const node=()=>({connect(){linked++;},disconnect(){linked--;},frequency:param(),detune:param(),Q:param(),gain:param(),
    start(){this.started=true;},stop(){this.stopped=true;},setPeriodicWave(w){this.wave=w;}});
  const context={sampleRate:48000,createGain:node,createOscillator:node,createBiquadFilter:node,
    createBufferSource:node,createBuffer:()=>({duration:1,getChannelData:()=>new Float32Array(32)}),
    createPeriodicWave:(real,imag)=>imag};
  const factory=createHandVoiceFactory(context,node());
  const pitch=60+12*9/53,hz=440*2**((pitch-69)/12);
  for(const p of handTones){
    const voice=factory(p.id,pitch,17);
    voice.strike(0,.01,42,hz);voice.begin(0,node());voice.strike(.16,.01,115,hz);
    const ratios=p.studio?[1,1,1,1]:p.kind==='inharmonic'?p.ratios:p.pair?[1,1]:[1];
    assert.deepEqual(voice.oscillators.map(o=>o.ratio),ratios,p.id);
    for(const {osc,ratio,offset} of voice.oscillators){
      assert.ok(osc.started&&osc.frequency.value===hz*ratio&&osc.detune.value===17+offset,p.id);
      if(p.studio)assert.ok(osc.wave.some(x=>x!==0),p.id);
      else if(p.kind==='harmonic')assert.deepEqual(osc.wave,Float32Array.from([0,...p.partials]),p.id);
    }
    if(p.studio){
      const parts=voice.oscillators;
      assert.deepEqual(parts.map(o=>o.offset),[0,0,-p.studio.spread,p.studio.spread]);
      assert.ok(parts[0].osc.wave[1]>0);
      assert.ok(parts.slice(1).every(o=>o.osc.wave[1]===0),'detuned layers cannot shift the root');
      assert.notDeepEqual(parts[0].osc.wave,parts[1].osc.wave);
    }
    voice.stop(.55);voice.detach();
    assert.ok(voice.oscillators.every(o=>o.osc.stopped),p.id);
    assert.equal(linked,0,p.id);
  }
});

test('every Hand kit maps each pad to a bounded local hit and a portable MIDI note',()=>{
  assert.equal(drumBanks.length,22);
  for(const bank of drumBanks){
    for(const {id} of drumKit){
      const hit=resolveDrumHit(bank.id,{id,note:drumVoices[id].note,velocity:85});
      const voice=drumVoices[hit.id];
      assert.ok(voice,hit.id);
      assert.equal(hit.note,voice.note);
      assert.equal(hit.velocity,85);
      for(const layer of voice.layers)assert.ok(layer.duration>0 && layer.duration<=2 && layer.level>0,voice.id);
    }
  }
});
