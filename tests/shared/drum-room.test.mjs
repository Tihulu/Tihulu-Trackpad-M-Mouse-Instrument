// SPDX-License-Identifier: AGPL-3.0-or-later
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {drumTake,prepareDrumRoom} from '../../docs/shared/drum-room.mjs';
import {setStudioMode} from '../../docs/shared/studio-bank.mjs';

test('Studio drums load only local FLACs, retain the classic path and vary velocity and repeated hits', async ()=>{
  const files=new Map();
  let requests=0, decoding=0, peak=0;
  const previous=globalThis.tihuluReadStudioAsset;
  globalThis.tihuluReadStudioAsset=async relative=>{
    assert.match(relative,/^drum-samples\/[a-z]+\.flac$/);
    requests++;
    const bytes=await readFile(new URL('../../docs/shared/'+relative,import.meta.url));
    assert.equal(bytes.toString('ascii',0,4),'fLaC');
    files.set(relative,(files.get(relative) || 0)+1);
    return bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength);
  };
  // Parse the actual FLAC STREAMINFO lengths. Stand-in channels keep this
  // test independent of a native decoder, while exercising every offset.
  const ctx={
    async decodeAudioData(data) {
      decoding++;peak=Math.max(decoding,peak);
      await new Promise(resolve=>setTimeout(resolve,4));
      decoding--;
      const field = new DataView(data).getBigUint64(18);
      assert.equal(Number(field>>44n),44100);
      return this.createBuffer(1,Number(field&0xfffffffffn),44100);
    },
    createBuffer(channels,length,sampleRate) {
      const samples=new Float32Array(length);
      return {duration:length/sampleRate,sampleRate,getChannelData:()=>samples};
    },
    createBufferSource(){return {playbackRate:{value:1}};}
  };
  try {
    setStudioMode(false,false);
    await prepareDrumRoom(ctx);
    assert.equal(files.size,0);
    setStudioMode(true,false);
    const loading=prepareDrumRoom(ctx);
    assert.equal(requests,12,'no requests left for callbacks after navigation');
    assert.equal(drumTake(ctx,'kick',1),null);
    await Promise.all([loading,prepareDrumRoom(ctx)]);
    assert.equal(peak,2,'limit work to two parallel decoders');
    assert.equal(files.size,12);
    assert.ok([...files.values()].every(count=>count===1));
    for (const id of ['kick','snare','closedhat','openhat','clap','tomhigh','tomlow',
      'crash','ride','cowbell','congaopen','darbukadum','darbukatek','bendirdum',
      'bendirtek','kudumhigh','kudumlow','cajonbass','fingerzils','gong','woodblock']) {
      const take=drumTake(ctx,id,.91);
      assert(take && take.gain>0 && take.seconds>.03,id);
    }
    const a=drumTake(ctx,36,.94),b=drumTake(ctx,'kick',.94),c=drumTake(ctx,'kick',.94);
    assert.notEqual(a.source.buffer,b.source.buffer);
    assert.equal(a.source.buffer,c.source.buffer);
    const ghost=drumTake(ctx,'kick',.24);
    assert.notEqual(ghost.source.buffer,a.source.buffer);
    assert.notEqual(ghost.source.buffer,b.source.buffer);
    assert(ghost.gain<a.gain);
    assert.equal(drumTake(ctx,'kick',.75,'deep808'),null);
    assert.equal(drumTake(ctx,'unknown',1),null);
    assert.equal(drumTake(ctx,'kick',0),null);
    setStudioMode(false,false);
    assert.equal(drumTake(ctx,'snare',1),null);
  } finally {
    setStudioMode(true,false);
    if(previous===undefined)delete globalThis.tihuluReadStudioAsset;
    else globalThis.tihuluReadStudioAsset=previous;
  }
});
