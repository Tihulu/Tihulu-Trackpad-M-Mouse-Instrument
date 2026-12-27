// SPDX-License-Identifier: AGPL-3.0-or-later
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {banks} from '../../docs/shared/studio-map.mjs';
import {setStudioMode,studioSample,studioEnabled,warmInstrument} from '../../docs/shared/studio-bank.mjs';

const root=new URL('../../docs/shared/',import.meta.url);
test('all mapped FLAC ranges are local, ordered, lossless and content-addressed',()=>{
  let count=0;
  const packs=new Map();
  for(const [id,bank] of Object.entries(banks)){
    assert.ok(bank.zones.length>0,id);
    for(const z of bank.zones){
      let bytes=packs.get(z.file);
      if(!bytes){
        assert.match(z.file,/^[a-z0-9-]+\.bin$/);
        bytes=readFileSync(new URL('samples-pro/'+z.file,root));packs.set(z.file,bytes);
        assert.ok(z.file.includes(createHash('sha256').update(bytes).digest('hex').slice(0,14)));
      }
      assert.equal(bytes.toString('ascii',z.offset,z.offset+4),'fLaC');
      assert.ok(z.offset+z.size<=bytes.length && z.midi>0 && z.midi<128);
      if(z.loopEnd)assert.ok(z.loopEnd>z.loopStart);
      count++;
    }
  }
  assert.equal(count,695);
  assert.equal(Object.keys(banks).length,47);
  assert.equal(banks['grand-piano'].zones.length,87);
  assert.equal(banks.baglama.zones.length,30);
});
test('new sessions use recorded velocity layers without delaying an attack or replacing held voices',async()=>{
  assert.equal(studioEnabled(),true);
  const ctx={decodeAudioData:async data=>({numberOfChannels:2,length:5000,data})};
  globalThis.tihuluReadStudioAsset=async p=>new Uint8Array(readFileSync(new URL(p,root))).buffer;
  try{
    const id='grand-piano';
    for(const [v,layer] of [[49,0],[86,1],[110,2]]){
      if(!layer)assert.equal(studioSample(ctx,id,60.16,v),null);
      assert.equal(await warmInstrument(ctx,id,60.16,v),true);
      const note=studioSample(ctx,id,60.16,v);
      assert.equal(note.layer,layer);
      assert.equal(Math.round(note.midi),60);
      setStudioMode(false,false);
      assert.equal(studioSample(ctx,id,60.16,v),null);
      assert.equal(note.layer,layer);
      setStudioMode(true,false);
    }
    assert.equal(studioSample(ctx,'triangle',60,87),null);
  }finally{delete globalThis.tihuluReadStudioAsset;setStudioMode(true,false);}
});

test('both Turkish plucks cover the upper Trackpad at two pick strengths',async()=>{
  const ctx={decodeAudioData:async data=>({numberOfChannels:1,length:64000,data})};
  globalThis.tihuluReadStudioAsset=async p=>new Uint8Array(readFileSync(new URL(p,root))).buffer;
  try{
    for(const id of ['cumbus','turkish-oud']){
      for(const [velocity,layer] of [[65,0],[107,1]]){
        const zones=banks[id].zones.filter(z=>z.layer===layer);
        assert.equal(zones.length,14);
        for(const z of zones){
          assert.ok(await warmInstrument(ctx,id,z.midi,velocity));
          assert.equal(studioSample(ctx,id,z.midi,velocity).layer,layer);
        }
        for(let pitch=55.125;pitch<=81.125;pitch+=.25){
          const sample=studioSample(ctx,id,pitch,velocity);
          assert.ok(Math.abs(pitch-sample.midi)<=1.5,id+' excessive transposition at '+pitch);
        }
      }
      assert.notEqual(studioSample(ctx,id,69,65).buffer,studioSample(ctx,id,69,107).buffer);
    }
    assert.notEqual(banks['turkish-oud'].zones[0].file,banks.oud.zones[0].file);
  }finally{delete globalThis.tihuluReadStudioAsset;}
});
