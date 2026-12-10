// SPDX-License-Identifier: AGPL-3.0-or-later
import test from 'node:test';
import assert from 'node:assert/strict';
import {songBank,SONG_REPERTOIRE,gridSize,gridCount,chordBank,padKeys,resizeSong} from '../../docs/mobile-studio/pad-library.js';
import {songPage,readOrder} from '../../docs/camera/song-sets.mjs';
test('switching from an untouched layout restores edits and the queue for the target size',t=>{
  const storage=new Map();
  const previous=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
    getItem:key=>storage.get(key)??null, setItem:(key,value)=>storage.set(key,value)
  }});
  t.after(()=>{
    if(previous) Object.defineProperty(globalThis,'localStorage',previous);
    else delete globalThis.localStorage;
  });
  const song=SONG_REPERTOIRE.find(s=>s.id==='daft-punk-veridis-quo');
  const plan=readOrder(song,16,'pocket-0');
  const steps=plan.rows.slice();
  steps[0]=[1,0.5];
  storage.set(plan.key,JSON.stringify({steps,order:[2,0,2],loop:true,follow:true}));
  const bank=songBank(song,0,3);
  resizeSong(bank,song,0,4);
  const restored=readOrder(song,16,'pocket-0');
  assert.deepEqual(restored.rows,steps);
  assert.deepEqual(restored.order,[2,0,2]);
  resizeSong(bank,song,0,5);
  const larger=readOrder(song,25,'pocket-0');
  assert.deepEqual(larger.rows,steps);
  assert.deepEqual(larger.order,[0,1,2]);
  assert.ok(larger.loop && larger.follow);
  resizeSong(bank,song,0,4);
  assert.deepEqual(readOrder(song,16,'pocket-0').order,[2,0,2]);
});
test('default grid and 25 shortcuts are independent of the saved layout',()=>{
  for(const value of [null,false,undefined,-3,0,1,2,4.5,6,25,99,NaN,'5',[]])assert.equal(gridSize(value),4);
  assert.equal(new Set(padKeys).size,25);
  assert.equal(padKeys.slice(0,16).join(''),'asdfghjkzxcvbnm,');
  const bank=chordBank({scale:'major',tonic:60,pads:{24:{notes:[60.25]},25:{notes:[75]}}});
  assert.deepEqual(bank.pads[24].notes,[60.25]);assert.equal(bank.pads[25],undefined);
});
test('every factory song fills 3×3, 4×4 and 5×5 with its actual pitches and preserves the last possible page',()=>{
  for(const side of [3,4,5]){
    const n=gridCount(side);
    for(const song of SONG_REPERTOIRE){
      const bank=songBank(song,0,side);
      assert.equal(Object.keys(bank.pads).length,n,song.id);
      assert.deepEqual(Object.values(bank.pads).map(p=>p.notes),songPage(song,n).map(c=>c.notes.map(v=>v.midi+v.cents/100)));
      assert.equal(bank.songSize,side);
      const last=Math.floor(2047/n);
      assert.equal(chordBank({...bank,songPage:last}).songPage,last);
      assert.equal(chordBank({...bank,songPage:last+1}).songPage,0);
    }
  }
});
