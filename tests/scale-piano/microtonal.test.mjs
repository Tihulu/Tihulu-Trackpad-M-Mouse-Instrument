// SPDX-License-Identifier: AGPL-3.0-or-later
import test from 'node:test';
import assert from 'node:assert/strict';
import {WORLD_SCALES} from '../../docs/shared/world-scales.js';
import {keyboardMap,resolveKey} from '../../docs/scale-piano/tuning.js';
import {PianoEngine,PIANO_CHANNELS} from '../../docs/scale-piano/engine.js';

// Decode the actual 14-bit wire value. The two halves of the wheel differ by one step.
function pitchError([,lo,hi],range,note,target){
  assert.ok([lo,hi].every(v=>Number.isInteger(v) && v>=0 && v<=127));
  const bend=lo+128*hi-8192;
  return Math.abs(note+range*bend/(bend<0?8192:8191)-target)*100;
}

for(const [midiTuning,range,wheel] of [['poly',12,2],['melody',2,1.5]]){
  test(midiTuning+' sends every catalogue degree in tune at rest and at both wheel limits',t=>{
    const wire=[],initialized=new Set(),engine=new PianoEngine();
    engine.configure({mode:'midi',midiTuning,output:{id:'wire',send:bytes=>wire.push(bytes)}});
    // Nearest representable bend, allowing half of one 14-bit step and floating point noise.
    const tolerance=range*100/(2*8191)+1e-9;
    let notes=0,worst=0;
    for(const scale of WORLD_SCALES)for(const tonic of [48,55]){
      const map=keyboardMap(scale,tonic);
      const input={mapNote:key=>resolveKey(map,key,true).pitch};
      for(const [degree,step] of scale.steps.entries()){
        let key=tonic+(map.chromatic?map.slots[degree]:degree),target=tonic+step;
        // The top degrees of 96/128-EDO fit on the physical keyboard one octave lower.
        if(key>127 && map.period){key-=map.period;target-=12;}
        const label=scale.id+' tonic '+tonic+' degree '+degree;
        engine.handleMIDI([0xe0,0,64],input);
        wire.length=0;
        engine.handleMIDI([0x90,key,91],input);
        const attacks=wire.filter(([s])=>s>>4===9);
        assert.equal(attacks.length,1,label);
        const [status,note]=attacks[0],channel=status&15;
        assert.ok(midiTuning==='poly'?PIANO_CHANNELS.includes(channel+1):channel===0,label);
        const before=wire.slice(0,wire.indexOf(attacks[0]));
        const bend=before.findLast(([s])=>s===0xe0+channel);
        assert.ok(bend,label+' missing pre-attack bend');
        const rpn=before.filter(([s,cc])=>s===0xb0+channel && [101,100,6,38].includes(cc));
        if(!initialized.has(channel) || rpn.length){
          assert.deepEqual(rpn.map(m=>m.slice(1)),[[101,0],[100,0],[6,range],[38,0],[101,127],[100,127]],label);
          assert.ok(before.indexOf(rpn.at(-1))<before.indexOf(bend),label);
          initialized.add(channel);
        }
        let error=pitchError(bend,range,note,target);
        wire.length=0;
        for(const [lo,hi,offset] of [[0,0,-wheel],[127,127,wheel]]){
          engine.handleMIDI([0xe0,lo,hi],input);
          const moved=wire.findLast(([s])=>s===0xe0+channel);
          assert.ok(moved,label+' missing wheel update');
          error=Math.max(error,pitchError(moved,range,note,target+offset));
          assert.ok(!wire.some(([s])=>s>>4===8 || s>>4===9),label+' wheel retrigger');
          wire.length=0;
        }
        assert.ok(error<=tolerance,label+' error '+error+' cents');
        worst=Math.max(worst,error);
        engine.handleMIDI([0x80,key,0],input);
        assert.deepEqual(wire.filter(([s])=>s>>4===8 || s>>4===9),[[0x80+channel,note,0]],label);
        assert.equal(engine.activeCount,0,label);
        notes++;
      }
    }
    t.diagnostic(WORLD_SCALES.length+' scales, '+notes+' notes, maximum error '+worst.toFixed(6)+' cents');
  });
}
