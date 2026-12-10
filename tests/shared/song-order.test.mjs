// SPDX-License-Identifier: AGPL-3.0-or-later
import test from 'node:test';
import assert from 'node:assert/strict';
import {SONG_REPERTOIRE} from '../../docs/camera/song-repertoire.mjs';
import {readOrder,songPage,arrangement,legacyArrangement} from '../../docs/camera/song-order.mjs';
import {studioScales} from '../../docs/camera/scale-catalog.mjs';
import {makeImportedSong,parseSongText,safeSourceURL} from '../../docs/camera/song-import-core.mjs';

test('all factory arrangements have valid sources and ordered playable steps across three capacity limits',()=>{
  for(const song of SONG_REPERTOIRE){
    assert.ok(safeSourceURL(song.source.url),song.id);
    const {palette,steps}=arrangement(song);
    assert.ok(steps.length>0 && steps.length<=2048);
    for(const [i,beats] of steps){
      assert.ok(Number.isFinite(beats) && beats>0);
      assert.ok(palette[i].notes.every(n=>Number.isFinite(n.cents)&&n.midi+n.cents/100>=0&&n.midi+n.cents/100<=127));
    }
    const expected=steps.map(([i])=>palette[i]);
    for(const size of [5,12,16]){
      const all=Array.from({length:Math.ceil(expected.length/size)},(_,page)=>songPage(song,size,page)).flat();
      assert.deepEqual(all.slice(0,expected.length),expected);
      const skip=Number(expected.length>1 && expected[0].notes.length>1 && expected.at(-1)===expected[0]);
      for(let i=expected.length;i<all.length;i++)
        assert.deepEqual(all[i],expected[skip+(i-expected.length)%(expected.length-skip)],song.id);
    }
  }
});
test('Veridis Quo cycles continuously across set boundaries, with no unrelated scale degrees',()=>{
  const song=SONG_REPERTOIRE.find(s=>s.id==='daft-punk-veridis-quo');
  for(const size of [5,12,16])for(let page=0;page<3;page++){
    const pads=songPage(song,size,page);
    assert.deepEqual(pads.map(c=>c.label),Array.from({length:size},(_,i)=>['Dm','G','Am','F','Am/E'][(page*size+i)%5]));
  }
  const {palette,steps}=arrangement(song);
  assert.deepEqual(palette.slice(0,5).map(c=>c.notes.map(n=>n.midi)),[
    [50,57,62,65],[43,55,59,62],[45,52,57,60],[41,53,57,60],[40,52,57,60]
  ]);
  assert.deepEqual([3,4,0].map(i=>palette[i].notes[0].midi),[41,40,50]);
  assert.deepEqual(steps.slice(0,5),[[0,4],[1,4],[2,4],[3,2],[4,2]]);
  assert.equal(steps.length,60);
  assert.equal(steps.reduce((n,s)=>n+s[1],0),192);
});
test('a five-slot imported palette retains its full source order, repeated changes, capo and tuning',()=>{
  const sequence='C G Am G F Dm Em A B7 C G Em Am Dm B7 D Em F';
  const parsed=parseSongText(sequence), scaleId='tr.rast';
  const make=bank=>makeImportedSong(parsed,{bank,scaleId,scale:studioScales[scaleId],tonicMidi:55,capo:2,transpose:-1,tune:true,meter:'7/8'});
  const first=make(0),second=make(1);
  const a=songPage(first,16),b=songPage(second,16);
  assert.deepEqual(a,b);
  assert.deepEqual(a.map(x=>x.label),sequence.split(' ').slice(0,16));
  assert.deepEqual(a[6],second.chords[0]);
  assert.deepEqual(songPage(first,16,1).slice(0,2).map(x=>x.label),['Em','F']);
  assert.ok(a.some(c=>c.notes.some(n=>Math.abs(n.cents)>0)));
  assert.ok(readOrder(first,5).rows.every(r=>r[1]===3.5));
});
test('damaged saved steps, unsafe links and invalid queue entries never reach playback',()=>{
  const song=SONG_REPERTOIRE[0];
  const fallback=readOrder(song,5);
  try{
    globalThis.localStorage={getItem:()=>JSON.stringify({steps:[[1000,0]],order:[-1]})};
    assert.deepEqual(readOrder(song,5,'test').rows,fallback.rows);
    globalThis.localStorage={getItem:()=>JSON.stringify({steps:[[0,1]],order:[99]})};
    assert.deepEqual(readOrder(song,5,'test').order,[0]);
    assert.equal(safeSourceURL('javascript:alert(1)'),'');
  }finally{delete globalThis.localStorage;}
});

test('factory timing follows notes as well as chords at every playable page size',()=>{
  const events=id=>{const p=arrangement(SONG_REPERTOIRE.find(s=>s.id===id));return p.steps.map(([i,d])=>[p.palette[i].notes,d]);};
  const auld=events('auld-lang-syne');
  assert.deepEqual(auld[0],[[{midi:60,cents:0}],1]);
  assert.equal(auld.reduce((sum,[,beats])=>sum+beats,0),64);
  const pickup=events('kimseye-etmem-sikayet').slice(0,4);
  assert.deepEqual(pickup.map(([v,d])=>[v.length,v[0].midi,d]),[[1,55,1.5],[1,62,1],[1,61,.5],[1,62,.5]]);
  assert.ok(Math.abs(pickup[2][0][0].cents+11.3207547)<.0001);
  assert.equal(SONG_REPERTOIRE.find(s=>s.id==='ah-bir-atas-ver').bpm,54);
  assert.ok(events('daft-punk-get-lucky').some(([n,d])=>n.length===1&&n[0].midi===41&&d===.25));
  assert.deepEqual(events('jazz-take-five').slice(0,4).map(e=>e[1]),[3,2,3,2]);
  for(const s of SONG_REPERTOIRE) {
    const p=arrangement(s);
    if(p.reference)assert.ok(safeSourceURL(p.reference),s.id);
    const rows=p.steps.map(([i])=>p.palette[i]);
    for(const [index,d] of p.steps){
      assert.ok(d>=.0625&&d<=32,s.id);
      const notes=p.palette[index].notes;
      assert.ok(notes.length>0&&notes.length<=8,s.id);
      for(const v of notes)assert.ok(Number.isInteger(v.midi)&&Number.isFinite(v.cents)&&Math.abs(v.cents)<=100,s.id);
    }
    for(const n of [5,9,11,12,16,25]){
      const pages=Array.from({length:Math.ceil(rows.length/n)},(_,i)=>songPage(s,n,i)).flat();
      assert.deepEqual(pages.slice(0,rows.length),rows,s.id);
    }
  }
});

test('saved queues and custom steps survive the passing-note update',()=>{
  const song=SONG_REPERTOIRE.find(s=>s.id==='daft-punk-veridis-quo');
  const previous=Array.from({length:48},(_,i)=>[i%4,4]);
  const saved={steps:previous,order:[0,1,2],follow:true,loop:true};
  const original=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
  try{
    Object.defineProperty(globalThis,'localStorage',{value:{getItem:()=>JSON.stringify(saved)},configurable:true});
    const migrated=readOrder(song,16,'test');
    assert.equal(migrated.rows.length,60);
    assert.ok(migrated.follow && migrated.loop);
    assert.deepEqual(migrated.order,[0,1,2,3]);
    saved.order=[1,0,1];
    assert.deepEqual(readOrder(song,16,'test').order,saved.order);
    saved.steps[1]=[3,.125];
    assert.deepEqual(readOrder(song,16,'test').rows,saved.steps);
    saved.steps[1]=[1,4];saved.revision=2;
    assert.deepEqual(readOrder(song,16,'test').rows,saved.steps);
  }finally{
    if(original)Object.defineProperty(globalThis,'localStorage',original);
    else delete globalThis.localStorage;
  }
});

test('Creep holds two bars per pad with smooth four-part transitions',()=>{
  const song=SONG_REPERTOIRE.find(s=>s.id==='radiohead-creep');
  const {palette,steps}=arrangement(song);
  const changes=steps.map(([i,d])=>[palette[i].label,palette[i].notes.map(n=>n.midi),d]);
  const cycle=[['G',[43,55,59,62],8],['B/F#',[42,59,63,66],8],['C/G',[43,60,64,67],8],['Cm/G',[43,60,63,67],8]];
  assert.deepEqual(changes,[...cycle,...cycle]);
  assert.deepEqual(song.practicePhrase,[[1,8],[2,8],[3,8],[4,8]]);
  assert.deepEqual(song.chords.slice(0,4),palette.slice(0,4));
});

test('repeated harmonies combine across pages without changing duration, microtonal colour or melodic attacks',()=>{
  const durations=plan=>plan.steps.reduce((sum,[,n])=>sum+n,0);
  const singles=plan=>plan.steps.flatMap(([i,n])=>plan.palette[i].notes.length===1?[[plan.palette[i].notes,n]]:[]);
  for(const song of SONG_REPERTOIRE) {
    const plan=arrangement(song), before=legacyArrangement(song);
    assert.ok(Math.abs(durations(plan)-durations(before))<1e-7,song.id);
    if(song.id!=='daft-punk-veridis-quo')assert.deepEqual(singles(plan),singles(before),song.id);
    const chords=plan.steps.map(([i])=>plan.palette[i]);
    chords.forEach(({notes},i)=>{
      if(i && notes.length>1)assert.notDeepEqual(notes,chords[i-1].notes,song.id);
      assert.equal(new Set(notes.map(n=>n.midi+n.cents/100)).size,notes.length,song.id);
    });
    for(const count of [5,9,11,12,16,25]) {
      const page=songPage(song,count,Math.ceil(chords.length/count)-1);
      for(let i=1;i<page.length;i++)if(page[i].notes.length>1)assert.notDeepEqual(page[i-1].notes,page[i].notes,song.id);
    }
  }
  const a=arrangement(SONG_REPERTOIRE.find(s=>s.id==='lost-spirit-31'));
  assert.ok(a.steps.some(([v],i)=>i && a.palette[v].label===a.palette[a.steps[i-1][0]].label &&
    a.palette[v].notes[1]?.cents!==a.palette[a.steps[i-1][0]].notes[1]?.cents));
  const imported=makeImportedSong(parseSongText('C C G G F F Am Am'),{title:'Reattacks',bpm:110});
  assert.deepEqual(arrangement(imported).steps.map(([,d])=>d),Array(8).fill(4));
});

test('revision 2 untouched charts upgrade with loop and follow, custom queues and voicings retain their original positions',t=>{
  const orig=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
  let saved;
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:()=>JSON.stringify(saved)}});
  t.after(()=>{if(orig)Object.defineProperty(globalThis,'localStorage',orig);else delete globalThis.localStorage;});
  const creep=SONG_REPERTOIRE.find(s=>s.id==='radiohead-creep');
  const old=legacyArrangement(creep);
  const read=options=>readOrder(creep,5,'hand',options);
  saved={revision:2,steps:old.steps,order:[0,1,2,3],loop:true,follow:true};
  const next=read();
  assert.deepEqual(next.rows,arrangement(creep).steps);
  assert.deepEqual(next.order,[0,1]);
  assert.ok(next.loop && next.follow && !next.legacyLayout);
  assert.deepEqual(read({retainLayout:true}).rows,old.steps);
  saved.order=[3,1,3];
  assert.deepEqual(read().order,[3,1,3]);
  assert.deepEqual(read().palette,old.palette);
  saved.order=[0,1,2,3];saved.steps=old.steps.map(s=>[...s]);saved.steps[1]=[6,1.5];
  assert.deepEqual(read().rows,saved.steps);
  assert.deepEqual(read().palette[6].notes.map(n=>n.midi),[43,48,52,55]);
  saved={...saved,revision:3,legacyLayout:true};
  assert.deepEqual(read().rows,saved.steps);
  saved={revision:3,steps:[[0,4],[0,4],[1,8]],order:[0]};
  assert.deepEqual(read().rows,saved.steps);
  const veridis=SONG_REPERTOIRE.find(s=>s.id==='daft-punk-veridis-quo');
  saved={revision:2,steps:legacyArrangement(veridis).steps,order:[0,1,2,3],loop:true};
  assert.equal(readOrder(veridis,16,'pocket-0').palette[4].label,'Am/E');
  assert.equal(readOrder(veridis,16,'pocket-0',{retainLayout:true}).palette[4].label,'E');
});
