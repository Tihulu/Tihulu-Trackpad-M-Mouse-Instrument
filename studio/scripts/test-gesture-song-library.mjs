import test from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {kimseyeScore} from "../Resources/gesture-player/kimseye-score.mjs";
import {kimseyeSections,kimseyeBanks} from "../Resources/gesture-player/kimseye-arrangement.mjs";
import {
  createSongDraft,normalizeSongDraft,compileSong,compileRepertoireBank,tuningOffsets,songTunings,songStyles,
  songChordDefinition,songChordPitches,setSongChord
} from "../Resources/gesture-player/song-library.mjs";
import {getGestureLegend,defaultFingerSlots} from "../Resources/gesture-player/music.mjs";

const approx=(actual,expected,message="")=>assert.ok(Math.abs(actual-expected)<1e-9,`${message}: ${actual} vs ${expected}`);
const digest=value=>createHash("sha256").update(JSON.stringify(value)).digest("hex");
const reference=[
  // MIDI pitch class, semitones above G, score comma coordinate, AEU ratio.
  [7,0,0,1],[9,2,9,9/8],[10,3,13,32/27],[0,5,22,4/3],[1,6,26,1024/729],
  [2,7,31,3/2],[3,8,35,128/81],[4,9,39,32768/19683],[5,10,44,16/9],[6,11,48,4096/2187]
];
function expectedOffset(tuning,pitchClass) {
  if (tuning === "equal12") return 0;
  const entry=reference.find(row=>row[0]===pitchClass);
  if (!entry) return 0;
  const [,nominal,comma,ratio]=entry;
  const cents=tuning === "aeu" ? 1200*Math.log2(ratio) :
    (tuning === "proposal53" && pitchClass === 6 ? 49 : comma)*1200/53;
  return cents-100*nominal;
}
test("practice phrases follow finger order and fractional beats, resolving every voice against edited assignments",()=>{
  const bank=Array.from({length:5},(_,i)=>({name:"Pad "+(i+1),notes:[{midi:55+i,cents:-12.375+i}]}));
  const item={id:"test-phrase",scaleId:"tr.rast",meter:"2/4",title:"Practice",practicePhrase:[[3,.5],[1,1.5],[3,2]]};
  assert.equal(compileRepertoireBank(item,bank).tempo,90);
  assert.equal(compileRepertoireBank({...item,bpm:230},bank).tempo,230);
  const phrase=compileRepertoireBank({...item,bpm:83},bank,72);
  assert.equal(phrase.tempo,72);
  assert.deepEqual(phrase.accompaniment.map(e=>[e.finger,e.tick,e.duration]),[[3,0,48],[1,48,144],[3,192,192]]);
  approx(phrase.accompaniment[0].pitches[0],57-.10375);
  assert.equal(phrase.lengthTicks,384);assert.equal(phrase.melody.length,0);
  assert.deepEqual(compileRepertoireBank({...item,practicePhrase:undefined},bank).accompaniment.map(e=>e.finger),[1,2,3,4,5]);
  assert.throws(()=>compileRepertoireBank({...item,practicePhrase:[[6,1]]},bank));
});
const rests=[{tick:21072,duration:48},{tick:24432,duration:48}];

test("the 425-note numeric score agrees with the pinned raw TXT, including both comma columns and all source measures",()=>{
  assert.equal(kimseyeScore.sourceCommit,"246bbe362ef17cf9d200b5296e06473f29768be3");
  assert.equal(kimseyeScore.sourceSHA256,"fa4f809bcfcb7af91b24198bd52b1f698af0932b046d208e89c39ed3451672d2");
  assert.equal(kimseyeScore.notes.length,425);
  // Independently calculated from the pinned TXT: Sira, accumulated Pay/Payda
  // ticks (96/quarter), duration, Koma53−296, KomaAE−296 and Kod===8. Both
  // comma columns agree for every source note. No lyric text is retained.
  const projection=kimseyeScore.notes.map(note=>[
    Number(note.id.slice(7)),note.tick,note.duration,note.commas,note.commas,note.ornament
  ]);
  assert.equal(digest(projection),"0e4f337d20974d80a28560d302a254c694bbf804c986f71b9016adb2805cae94");
  assert.equal(kimseyeScore.lengthTicks,71*480);
  assert.equal(kimseyeScore.notes.at(-1).tick+kimseyeScore.notes.at(-1).duration,71*480);
  for (let bar=0;bar<71;bar++) {
    const start=bar*480,end=start+480;
    const duration=[...kimseyeScore.notes,...rests].reduce((sum,note)=>sum+
      Math.max(0,Math.min(end,note.tick+note.duration)-Math.max(start,note.tick)),0);
    assert.equal(duration,480,"source bar "+(bar+1));
  }
});

test("every compiled score pitch uses the source comma coordinate rather than a rounded MusicXML accidental",()=>{
  const compiled=compileSong(createSongDraft());
  assert.equal(compiled.melody.length,425);
  for (const [index,note] of kimseyeScore.notes.entries()) {
    const actual=compiled.melody[index];
    assert.equal(actual.id,note.id);
    approx(actual.pitch,67+note.commas*12/53,note.id);
    assert.equal(actual.spelling,note.spelling);
  }
  assert.equal(kimseyeScore.notes.find(note=>note.id==="symbtr-116").commas,26);
  assert.equal(kimseyeScore.notes.find(note=>note.id==="symbtr-297").commas,66);
  assert.ok(kimseyeScore.notes.some(note=>note.commas===39 && note.spelling==="E5b1"));
  assert.ok(kimseyeScore.notes.some(note=>note.commas===48 && note.spelling==="F5#4"));
  assert.ok(kimseyeScore.notes.some(note=>note.commas===-5 && note.spelling==="F4#4"));
});

test("three grace notes borrow from their following note without shifting a measure or either source rest",()=>{
  assert.deepEqual(kimseyeScore.notes.filter(note=>note.ornament).map(note=>[note.id,note.tick,note.commas]),
    [["symbtr-275",21936,53],["symbtr-297",23664,66],["symbtr-320",25296,53]]);
  for (const graceTicks of [1,12,24]) {
    const song=compileSong({...createSongDraft(),graceTicks});
    for (const [index,source] of kimseyeScore.notes.entries()) {
      const event=song.melody[index],previous=kimseyeScore.notes[index-1];
      if (source.ornament) {
        assert.equal(event.duration,graceTicks);assert.equal(event.tick,source.tick);
        const following=song.melody[index+1];
        assert.equal(following.tick,event.tick+graceTicks);
        assert.equal(following.tick+following.duration,source.tick+kimseyeScore.notes[index+1].duration);
      } else {
        assert.equal(event.tick,source.tick+(previous?.ornament ? graceTicks : 0));
        assert.equal(event.tick+event.duration,source.tick+source.duration);
      }
      assert.ok(event.duration>0);
      if (index) assert.ok(song.melody[index-1].tick+song.melody[index-1].duration<=event.tick);
    }
    for (let bar=0;bar<71;bar++) {
      const start=bar*480,end=start+480;
      const duration=[...song.melody,...rests].reduce((sum,note)=>sum+
        Math.max(0,Math.min(end,note.tick+note.duration)-Math.max(start,note.tick)),0);
      assert.equal(duration,480,`grace ${graceTicks}, bar ${bar+1}`);
    }
    for (const rest of rests) assert.ok(song.melody.every(note=>
      note.tick+note.duration<=rest.tick || note.tick>=rest.tick+rest.duration));
  }
});

test("section boundaries agree with source phrase onsets and cover all 71 expanded measures",()=>{
  // Phrase starts independently located from the raw source's word-onset
  // column. Only numeric source IDs and positions are retained here.
  const starts=[[1,2],[9,58],[17,114],[24,147],[31,180],[38,222],[45,266],[52,311],[59,351],[66,393]];
  assert.deepEqual(kimseyeSections.map(section=>section.firstBar),starts.map(([bar])=>bar));
  for (const [bar,id] of starts) assert.equal(kimseyeScore.notes.find(note=>note.id==="symbtr-"+id).tick,(bar-1)*480);
  const compiled=compileSong(createSongDraft());
  assert.equal(compiled.sections[0].startTick,0);
  assert.equal(compiled.sections.at(-1).endTick,34080);
  compiled.sections.forEach((section,index)=>{
    if(index) assert.equal(section.startTick,compiled.sections[index-1].endTick);
    assert.equal(section.bankId,section.firstBar>=45 && section.firstBar<=58 ? "meyan" : "main");
  });
});

test("all three arrangements preserve each of five independently tuned voices in both banks and change banks at the source sections",()=>{
  assert.deepEqual(Object.keys(songStyles),["traditional","quartal","western"]);
  for (const style of Object.keys(songStyles)) for (const tuning of Object.keys(songTunings)) {
    const draft={...createSongDraft(),style,tuning}, song=compileSong(draft);
    for (const bank of ["main","meyan"]) for(let finger=1;finger<=5;finger++) {
      const definition=songChordDefinition(draft,bank,finger), factory=kimseyeBanks[style][bank][finger-1];
      assert.equal(definition.notes.length,factory.notes.length);
      definition.notes.forEach((voice,index)=>{
        assert.equal(voice.midi,factory.notes[index]);
        approx(voice.cents,expectedOffset(tuning,voice.midi%12),`${style}/${bank}/${finger} voice ${index}`);
      });
      const mapper=getGestureLegend({root:100,chordSlots:[definition,...defaultFingerSlots.slice(1)]}).fingers[0].pitches;
      const actual=songChordPitches(definition);
      assert.deepEqual([...mapper].sort((a,b)=>a-b),actual);
    }
    assert.equal(song.accompaniment[0].tick,0);
    assert.equal(song.accompaniment.at(-1).tick+song.accompaniment.at(-1).duration,34080);
    for (const [index,event] of song.accompaniment.entries()) {
      if(index) assert.equal(event.tick,song.accompaniment[index-1].tick+song.accompaniment[index-1].duration);
      assert.equal(event.bankId,event.tick>=44*480 && event.tick<58*480 ? "meyan" : "main");
      assert.deepEqual(event.pitches,songChordPitches(song.banks[event.bankId][event.finger-1]));
    }
    assert.equal(song.accompaniment.find(event=>event.tick===44*480).bankId,"meyan");
    assert.equal(song.accompaniment.find(event=>event.tick===58*480).bankId,"main");
    for(const [bar,eighth,before,after] of [[23,7,5,1],[43,5,5,1],[71,5,5,1]]) {
      const events=song.accompaniment.filter(event=>Math.floor(event.tick/480)+1===bar);
      assert.deepEqual(events.map(event=>[event.tick%480,event.duration,event.finger]),
        [[0,eighth*48,before],[eighth*48,480-eighth*48,after]]);
    }
  }
});

test("AEU ratios are a distinct reference, while the initial 49-division proposal changes only the F-sharp class",()=>{
  const drafts=Object.fromEntries(Object.keys(songTunings).map(tuning=>[tuning,compileSong({...createSongDraft(),tuning})]));
  let distinct=0;
  for(const [index,note] of kimseyeScore.notes.entries()) {
    const pitchClass=note.midi%12;
    for(const tuning of Object.keys(songTunings))
      approx(drafts[tuning].melody[index].pitch,note.midi+expectedOffset(tuning,pitchClass)/100,`${tuning} ${note.id}`);
    approx(drafts.proposal53.melody[index].pitch-drafts.score53.melody[index].pitch,pitchClass===6?12/53:0,note.id);
    if(Math.abs(drafts.aeu.melody[index].pitch-drafts.score53.melody[index].pitch)>1e-7) distinct++;
  }
  assert.ok(distinct>300,"the ratio reference was replaced by the 53-division grid");
  for(const tuning of Object.keys(songTunings)) for(let pitchClass=0;pitchClass<12;pitchClass++)
    approx(tuningOffsets(tuning)[pitchClass],expectedOffset(tuning,pitchClass));
});

test("editing one chord voice and inversion is immutable and leaves the other voices, bank and melody intact",()=>{
  const draft={...createSongDraft(),style:"western"}, original=structuredClone(draft);
  const changed=setSongChord(draft,"main",1,{name:"My three voices",inversion:1,
    notes:[{midi:55,cents:5},{midi:58,cents:-12.5},{midi:62,cents:2}]});
  assert.deepEqual(draft,original);
  assert.deepEqual(changed.banks.western.meyan,draft.banks.western.meyan);
  assert.deepEqual(changed.banks.western.main.slice(1),draft.banks.western.main.slice(1));
  const actual=songChordDefinition(changed,"main",1);
  assert.equal(actual.name,"My three voices");assert.equal(actual.inversion,1);
  actual.notes.forEach((note,index)=>approx(note.cents,[5,-12.5,2][index]));
  songChordPitches(actual).forEach((pitch,index)=>approx(pitch,[57.875,62.02,67.05][index]));
  assert.deepEqual(compileSong(changed).melody,compileSong(draft).melody);
  const normalized=normalizeSongDraft(changed);
  normalized.banks.western.main[0].notes[0].adjustment=100;
  assert.notDeepEqual(normalized.banks.western.main,changed.banks.western.main);
});

test("song imports reject nonfinite, duplicated, out-of-range and invalid inversion values before playback",()=>{
  const edits=[draft=>draft.tempo=NaN,draft=>draft.tempo=241,draft=>draft.graceTicks=0,draft=>draft.graceTicks=25,
    draft=>draft.centAdjustments[3]=Infinity,draft=>draft.centAdjustments[3]=300,
    draft=>draft.banks.traditional.main[0].notes[0].midi=60.5,
    draft=>draft.banks.traditional.main[0].notes[0].midi=128,
    draft=>draft.banks.traditional.main[0].notes[0].adjustment=NaN,
    draft=>draft.banks.traditional.main[0].notes[0].adjustment=401,
    draft=>draft.banks.traditional.main[0].notes=[{midi:43,adjustment:0},{midi:44,adjustment:-100}],
    draft=>draft.banks.traditional.main[0].inversion=1, // octave voices then collide
    draft=>draft.banks.traditional.main[0].inversion=2,
    draft=>draft.banks.quartal.meyan.pop()];
  for(const edit of edits) {
    const draft=createSongDraft();edit(draft);
    assert.throws(()=>normalizeSongDraft(draft),RangeError);
    assert.throws(()=>compileSong(draft),RangeError);
  }
});

test("final cent editors reach both ±200 endpoints even when the baseline already has a tuning offset",()=>{
  for(const [pitchClass,target] of [[6,200],[9,-200]]) {
    const draft=createSongDraft();
    draft.centAdjustments[pitchClass]=target-tuningOffsets(draft.tuning)[pitchClass];
    assert.ok(Math.abs(draft.centAdjustments[pitchClass])>200);
    const normalized=normalizeSongDraft(draft),song=compileSong(normalized);
    for(const [index,note] of kimseyeScore.notes.entries())
      if(note.midi%12===pitchClass) approx(song.melody[index].pitch,note.midi+target/100,note.id);
  }
  for(const cents of [-200,200]) {
    const draft={...createSongDraft(),style:"western"};
    const changed=setSongChord(draft,"main",3,{name:"Endpoint voice",
      notes:[{midi:50,cents:0},{midi:54,cents},{midi:57,cents:0}]});
    approx(songChordDefinition(changed,"main",3).notes[1].cents,cents);
  }
  const extreme=createSongDraft();
  extreme.centAdjustments[6]=200-tuningOffsets(extreme.tuning)[6];
  const opposite=setSongChord(extreme,"main",3,{name:"Opposite voice adjustment",
    notes:[{midi:50,cents:0},{midi:54,cents:-200},{midi:57,cents:0}]});
  approx(opposite.banks.traditional.main[2].notes[1].adjustment,-400);
  approx(songChordDefinition(opposite,"main",3).notes[1].cents,-200);
  for(const cents of [-200.01,200.01]) assert.throws(()=>setSongChord(extreme,"main",3,
    {notes:[{midi:54,cents}]}),RangeError);
});

test("optional melodic doubling follows each tuned note and grace, preserves rests and never rewrites the melody",()=>{
  const draft=createSongDraft(),plain=compileSong(draft),doubled=compileSong({...draft,melodicDoubling:true});
  assert.deepEqual(doubled.melody,plain.melody);
  for(const [index,event] of doubled.accompaniment.entries()) {
    if(index) assert.equal(event.tick,doubled.accompaniment[index-1].tick+doubled.accompaniment[index-1].duration);
    assert.equal(new Set(event.pitches).size,event.pitches.length);
    const melody=doubled.melody.find(note=>event.tick>=note.tick && event.tick<note.tick+note.duration);
    const base=plain.accompaniment.find(chord=>event.tick>=chord.tick && event.tick<chord.tick+chord.duration);
    assert.deepEqual(event.pitches,[...new Set([...base.pitches,...(melody?[melody.pitch-12]:[])])]);
    if(melody?.tick===event.tick) assert.deepEqual(event.rearticulatePitches,[melody.pitch-12]);
    assert.ok(event.duration>0);
  }
  assert.equal(doubled.accompaniment.at(-1).tick+doubled.accompaniment.at(-1).duration,34080);
});

test("one Song assignment keeps its register through save/load, camera fingers and accompaniment without shifting the melody", () => {
  const draft=createSongDraft(),original=compileSong(draft);
  const bank="main", finger=2;
  const chord=songChordDefinition(draft,bank,finger);
  const down={...chord,octaveOffset:-1};
  const edited=setSongChord(draft,bank,finger,down);
  const saved=normalizeSongDraft(JSON.parse(JSON.stringify(edited)));
  const played=compileSong(saved);
  const expected=songChordPitches(chord).map(n=>n-12);
  assert.equal(saved.banks[draft.style][bank][finger-1].octaveOffset,-1);
  assert.deepEqual(songChordPitches(songChordDefinition(saved,bank,finger)),expected);
  const live=getGestureLegend({chordSlots:played.banks[bank]}).fingers;
  assert.deepEqual(live[finger-1].pitches,expected);
  assert.deepEqual(played.melody,original.melody);
  let changed=0;
  played.accompaniment.forEach((event,index)=>{
    if(event.bankId===bank && event.finger===finger){
      assert.deepEqual(event.pitches,expected);
      assert.equal(event.tick,original.accompaniment[index].tick);
      changed++;
    }else assert.deepEqual(event,original.accompaniment[index]);
  });
  assert.ok(changed>0);
  assert.deepEqual(compileSong(normalizeSongDraft(JSON.parse(JSON.stringify(draft)))),original);
});
