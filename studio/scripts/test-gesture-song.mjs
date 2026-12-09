import test from "node:test";
import assert from "node:assert/strict";
import {createSongTransport,normalizeSong} from "../Resources/gesture-player/song-player.mjs";
import {createGestureOutput} from "../Resources/gesture-player/output.mjs";
import {compileRepertoireBank,compileSong,createSongDraft,songStyles} from "../Resources/gesture-player/song-library.mjs";
import {SONG_REPERTOIRE} from "../Resources/gesture-player/song-repertoire.mjs";

function song() {
  return {id:"curcuna-fixture",title:"Transport fixture",ticksPerQuarter:96,tempo:120,lengthTicks:2400,
    meter:{numerator:10,denominator:8,pattern:[{tick:0,label:"Düm",accent:1},{tick:240,label:"Düm",accent:.85},{tick:336,label:"Tek",accent:.65}]},
    sections:[{id:"main",label:"Main",bankId:"main",startTick:0,endTick:1440},
      {id:"meyan",label:"Meyan",bankId:"meyan",startTick:1440,endTick:2400}],
    melody:Array.from({length:10},(_,i)=>({id:"melody-"+i,tick:i*240,duration:240,pitch:72.25+Math.floor(i/2),velocity:88})),
    accompaniment:Array.from({length:5},(_,i)=>({id:"chord-"+i,tick:i*480,duration:480,
      pitches:[48+i,55+i,60.5+i],velocity:64,bankId:i<3?"main":"meyan",finger:i+1,label:"Chord "+(i+1),rearticulate:false}))};
}
function harness(customOutput) {
  let time=0,id=0;
  const timers=new Map(),updates=[],sources=new Map(),errors=[],states=[],beats=[],drums=[];
  const scheduler={setInterval(callback){timers.set(++id,callback);return id;},clearInterval(token){timers.delete(token);}};
  const output=customOutput ?? {audioState:null,panicEpoch:0,updateSources(changes){
    updates.push({time,changes});
    for (const [source,change] of Object.entries(changes)) {
      if(change?.pitches.length)sources.set(source,change);else sources.delete(source);
    }
    return 0;
  }};
  const documentObject=Object.assign(new EventTarget(),{hidden:false}),windowObject=new EventTarget();
  const metronomeFactory=()=>{
    const drum={state:"running",hits:[],closed:0,async resume(){return true;},
      hit(id,velocity){this.hits.push({time,id,velocity});},silence(){},async close(){this.closed++;this.state="closed";}};
    drums.push(drum);return drum;
  };
  const create=(input=song(),extra={})=>createSongTransport({song:input,output,clock:()=>time,scheduler,documentObject,windowObject,
    onError:error=>errors.push(error),onState:state=>states.push(state),onBeat:beat=>beats.push(beat),metronomeFactory,...extra});
  return {create,output,timers,updates,sources,errors,states,beats,drums,documentObject,windowObject,
    at(value){time=value;for(const callback of [...timers.values()])callback();},
    advance(seconds,step=.005){const end=time+seconds;while(time<end){time=Math.min(end,time+step);for(const callback of [...timers.values()])callback();}}};
}
function receiver(){return {id:"song-midi",state:"connected",messages:[],send(message){this.messages.push([...message]);}};}

test("Zombie plays its metronome and four-bar chord progression at 83 BPM",async()=>{
  const item=SONG_REPERTOIRE.find(entry=>entry.id==="cranberries-zombie");
  const bank=item.chords.map(chord=>({name:chord.label,notes:chord.notes}));
  const h=harness(),transport=h.create(compileRepertoireBank(item,bank));
  transport.configure({metronome:true});transport.start();await Promise.resolve();
  const quarter=60/83;
  h.advance(4*quarter-.002,.001);
  assert.equal(transport.snapshot.currentAccompaniment.finger,1);
  const hits=h.drums[0].hits;
  assert.equal(hits.length,4);
  hits.forEach((hit,i)=>assert.ok(Math.abs(hit.time-i*quarter)<.002,"off-tempo metronome hit "+i));
  h.advance(.004,.001);
  assert.equal(transport.snapshot.currentAccompaniment.finger,2);
  assert.equal(transport.snapshot.tempo,83);
  transport.dispose();
});

test("song normalization preserves authored precision and rejects malformed timing/beat data",()=>{
  const normalized=normalizeSong(song());
  assert.equal(normalized.meter.barTicks,480);assert.equal(normalized.melody[0].pitch,72.25);
  assert.equal(normalized.accompaniment[4].finger,5);assert.ok(Object.isFrozen(normalized.melody[0].pitches));
  for (const mutate of [s=>s.melody[0].duration=0,s=>s.melody[0].pitch=NaN,s=>s.melody[0].duration=2500,
    s=>s.melody[1].id=s.melody[0].id,s=>s.meter.pattern[1].tick=0,s=>s.meter.pattern[0].label="unknown",
    s=>s.sections[1].startTick=100,s=>s.melody[0].velocity=1.5]) {
    const bad=song();mutate(bad);assert.throws(()=>normalizeSong(bad));
  }
});

test("all five authored chord transitions expose their finger, next chord and section at exact ticks",()=>{
  const h=harness(),transport=h.create();transport.start();
  assert.equal(h.timers.size,1);
  for(let i=0;i<5;i++) {
    h.at(i*2.5+.001);
    assert.equal(transport.snapshot.currentAccompaniment.finger,i+1);
    assert.equal(transport.snapshot.currentAccompaniment.label,"Chord "+(i+1));
    assert.equal(transport.snapshot.nextAccompaniment?.finger,i===4?undefined:i+2);
    assert.equal(transport.snapshot.section.bankId,i<3?"main":"meyan");
  }
  h.at(12.5);assert.equal(transport.snapshot.ended,true);assert.equal(h.timers.size,0);assert.equal(h.sources.size,0);
  assert.deepEqual(h.errors,[]);transport.dispose();
});

test("tempo changes, pause/resume, seek and phrase loop preserve musical position",()=>{
  const h=harness(),transport=h.create();transport.start();h.at(1);
  assert.equal(transport.snapshot.tick,192);
  transport.configure({tempo:60});h.at(2);assert.equal(transport.snapshot.tick,288);
  transport.pause();h.at(10);assert.equal(transport.snapshot.tick,288);assert.equal(h.sources.size,0);
  transport.start();h.at(11);assert.equal(transport.snapshot.tick,384);
  transport.seek(960);assert.equal(transport.snapshot.tick,960);assert.equal(transport.snapshot.currentAccompaniment.finger,3);
  transport.configure({loop:{startTick:480,endTick:960}});
  assert.equal(transport.snapshot.tick,480);
  h.at(16.1);assert.ok(Math.abs(transport.snapshot.tick-489.6)<1e-7);
  assert.equal(transport.snapshot.currentAccompaniment.finger,2);assert.equal(h.timers.size,1);
  transport.stop();assert.equal(transport.snapshot.tick,480);assert.equal(h.timers.size,0);
  transport.dispose();assert.throws(()=>transport.start(),/closed/);
});

test("recorded melody repeats articulate every event while authored drone and manual ownership survive",async()=>{
  const midi=receiver(),out=await createGestureOutput({mode:"midi",port:midi,helper:null});
  const input={...song(),lengthTicks:288,sections:[],melody:[
    {id:"m1",tick:0,duration:96,pitch:72,velocity:80},{id:"m2",tick:96,duration:96,pitch:72,velocity:90},
    {id:"m3",tick:192,duration:96,pitch:72,velocity:100}],accompaniment:[
    {id:"a1",tick:0,duration:96,pitches:[55,67],rearticulate:false},
    {id:"a2",tick:96,duration:96,pitches:[55,69],rearticulate:false,rearticulatePitches:[69]},
    {id:"a3",tick:192,duration:96,pitches:[55,69],rearticulate:false,rearticulatePitches:[69]}]};
  out.update([69]);const h=harness(out),transport=h.create(input);transport.start();
  midi.messages=[];h.at(.5);h.at(1);
  const attacks=midi.messages.filter(message=>(message[0]>>4)===9);
  assert.deepEqual(attacks,[[0x90,72,90],[0x90,72,100]]);
  assert.equal(midi.messages.filter(message=>(message[0]>>4)===8 && message[1]===55).length,0);
  transport.pause();
  assert.ok(!midi.messages.some(message=>(message[0]>>4)===8 && message[1]===69));
  out.releaseSource("camera");assert.deepEqual(midi.messages.at(-1),[0x80,69,0]);
  transport.dispose();await out.close();
});

test("automatic/manual lane booleans change atomically without cutting a camera note",async()=>{
  const midi=receiver(),out=await createGestureOutput({mode:"midi",port:midi,helper:null,microtonal:true});
  out.update([60.5]);const h=harness(out),transport=h.create();transport.configure({playAccompaniment:false});transport.start();
  assert.equal(midi.messages.filter(message=>(message[0]>>4)===9).length,2);
  midi.messages=[];transport.configure({playMelody:false,playAccompaniment:true});
  assert.ok(midi.messages.some(message=>(message[0]>>4)===8 && message[1]===72));
  assert.ok(!midi.messages.some(message=>(message[0]>>4)===8 && message[1]===61));
  transport.pause();assert.ok(!midi.messages.some(message=>(message[0]>>4)===8 && message[1]===61));
  transport.dispose();await out.close();
});

test("Kapalı Curcuna uses the authored 5+2+3 accents and skips missed beats after a stall",async()=>{
  const h=harness(),transport=h.create();transport.configure({metronome:true});transport.start();await Promise.resolve();
  h.at(1.25);h.at(1.75);h.at(2.5);
  assert.deepEqual(h.beats.map(beat=>[beat.tick,beat.label]),[[0,"Düm"],[240,"Düm"],[336,"Tek"],[480,"Düm"]]);
  assert.deepEqual(h.drums[0].hits.map(hit=>hit.id),["kick","kick","hat","kick"]);
  const before=h.drums[0].hits.length;h.at(10);assert.equal(h.drums[0].hits.length,before+1);
  transport.pause();assert.equal(h.drums[0].closed,1);assert.equal(h.timers.size,0);transport.dispose();
});

test("metronome pending activation cannot produce a late beat after Stop",async()=>{
  const h=harness();let resolveResume;
  const drum={state:"suspended",hits:[],closed:0,resume:()=>new Promise(resolve=>{resolveResume=resolve;}),
    hit(...args){this.hits.push(args);},silence(){},async close(){this.closed++;this.state="closed";}};
  const transport=h.create(song(),{metronomeFactory:()=>drum});transport.configure({metronome:true});transport.start();
  transport.stop();resolveResume(true);await Promise.resolve();await Promise.resolve();
  assert.equal(drum.closed,1);assert.deepEqual(drum.hits,[]);assert.equal(h.timers.size,0);transport.dispose();
});

test("pending song audio activation remains cancellable and a stale resume never starts playback",async()=>{
  const h=harness();let finish;
  h.output.audioState="suspended";h.output.resumeAudio=()=>new Promise(resolve=>{finish=resolve;});
  const transport=h.create();assert.equal(transport.start(),false);assert.equal(transport.snapshot.pending,true);
  assert.equal(h.timers.size,0);transport.stop();h.output.audioState="running";finish(true);
  await Promise.resolve();await Promise.resolve();assert.equal(transport.snapshot.playing,false);assert.equal(h.sources.size,0);
  assert.equal(transport.start(),true);assert.equal(h.timers.size,1);transport.dispose();
});

test("visibility preserves playback; freeze, pagehide and panic stop the timer and release only song lanes",()=>{
  const h=harness(),transport=h.create();h.sources.set("camera",{pitches:[60]});transport.start();h.at(.4);
  h.documentObject.hidden=true;h.documentObject.dispatchEvent(new Event("visibilitychange"));
  const before=h.updates.length;h.advance(1.4);assert.ok(h.updates.length>before);assert.equal(transport.snapshot.playing,true);
  h.documentObject.dispatchEvent(new Event("freeze"));
  assert.equal(transport.snapshot.playing,false);assert.equal(h.timers.size,0);assert.deepEqual([...h.sources.keys()],["camera"]);
  h.documentObject.hidden=false;transport.start();h.windowObject.dispatchEvent(new Event("pagehide"));
  assert.equal(transport.snapshot.playing,false);assert.equal(h.timers.size,0);
  transport.start();h.output.panicEpoch++;h.at(.5);
  assert.equal(transport.snapshot.reason,"panic");assert.equal(h.timers.size,0);transport.dispose();
});

test("invalid transport changes leave running ownership and tempo intact",()=>{
  const h=harness(),transport=h.create();transport.start();
  for(const patch of [{tempo:NaN},{loop:{startTick:900,endTick:800}},{playMelody:"yes"},{unknown:true}])
    assert.throws(()=>transport.configure(patch));
  assert.equal(transport.snapshot.tempo,120);assert.equal(transport.snapshot.playing,true);assert.equal(h.timers.size,1);
  assert.throws(()=>transport.seek(5000));transport.dispose();assert.equal(h.timers.size,0);
});

test("the complete authored Kimseye score visits all melody events, sections and accompaniment changes",async()=>{
  const score=compileSong(createSongDraft()),h=harness(),transport=h.create(score);
  transport.configure({metronome:true});transport.start();await Promise.resolve();
  h.advance(score.lengthTicks/score.ticksPerQuarter*60/score.tempo+.01);
  const melodies=new Set(h.states.flatMap(state=>state.melodyEvents.map(event=>event.id)));
  const chords=new Set(h.states.flatMap(state=>state.accompanimentEvents.map(event=>event.id)));
  const sections=new Set(h.states.map(state=>state.section?.id).filter(Boolean));
  assert.equal(score.melody.length,425);assert.equal(melodies.size,425);
  assert.equal(chords.size,score.accompaniment.length);assert.equal(sections.size,10);
  assert.equal(h.beats.length,71*3);assert.equal(transport.snapshot.tick,34080);
  assert.equal(transport.snapshot.ended,true);assert.equal(h.sources.size,0);assert.equal(h.timers.size,0);
  assert.deepEqual(h.errors,[]);transport.dispose();
});

test("the full score in every style survives repeated camera loss with exact owned MIDI voices and bounded timing",async()=>{
  for (const style of Object.keys(songStyles)) {
    const draft=createSongDraft();draft.style=style;
    const score=compileSong(draft),bends=new Map(),live=new Map(),melodies=new Set();
    let attacks=0,maxActive=0,camera=[],phase=-1,maxDelay=0,losses=0;
    const quantized=pitch=>Math.round(pitch)+Math.round((pitch-Math.round(pitch))*4096)/4096;
    const sounding=()=>new Map([...live].map(([channel,key])=>[key+((bends.get(channel)??8192)-8192)/4096,channel]));
    const midi={id:"complete-song-"+style,state:"connected",send(message){
      const type=message[0]>>4,channel=message[0]&15;
      if (type===14) bends.set(channel,message[1]+message[2]*128);
      if (type===9 && message[2]>0) {
        assert.ok(channel!==0 && channel!==9,"Microtonal song voices must use reserved melodic members");
        assert.ok(!live.has(channel),"A channel was retuned/reused before its prior voice released");
        live.set(channel,message[1]);attacks++;maxActive=Math.max(maxActive,live.size);
      } else if (type===8 || (type===9 && message[2]===0)) {
        assert.equal(live.get(channel),message[1],"A source released a different member's note");
        live.delete(channel);
      }
    }};
    const out=await createGestureOutput({mode:"midi",port:midi,helper:null,microtonal:true});
    const h=harness(out),transport=h.create(score),seconds=score.lengthTicks/score.ticksPerQuarter*60/score.tempo;
    try {
      transport.start();
      for (let frame=0;frame<=Math.ceil(seconds/.01);frame++) {
        const time=frame*.01;h.at(time);
        const state=transport.snapshot,events=[...state.melodyEvents,...state.accompanimentEvents];
        const songPitches=events.flatMap(event=>event.pitches ?? [event.pitch]);
        const nextPhase=Math.floor(time/4);
        if (phase!==nextPhase) {
          phase=nextPhase;
          if (phase%2===0) {
            // Hold one independent note and one exact shared song note, so the
            // loss/reacquisition path exercises both independent and shared ownership.
            camera=[43.25,...songPitches.slice(0,1)];out.update(camera);
          } else {
            const before=sounding();camera=[];
            if (phase%4===1) out.update([]);else out.releaseSource("camera");
            const after=sounding();
            for (const pitch of songPitches) assert.equal(after.get(quantized(pitch)),before.get(quantized(pitch)),
              "A temporary camera loss must not cut or reassign a song-owned member");
            losses++;
          }
        }
        const expected=[...new Set([...songPitches,...camera].map(quantized))].sort((a,b)=>a-b);
        assert.deepEqual([...sounding().keys()].sort((a,b)=>a-b),expected,style+" pitch union at "+time);
        assert.equal(state.waitingNotes,0);assert.deepEqual(h.errors,[]);
        for (const event of state.melodyEvents) if (!melodies.has(event.id)) {
          melodies.add(event.id);
          const delay=time-event.tick/score.ticksPerQuarter*60/score.tempo;
          assert.ok(delay>=-1e-8 && delay<=.01000001,"An authored melody attack missed the polling deadline");
          maxDelay=Math.max(maxDelay,delay);
        }
      }
      assert.equal(melodies.size,425);assert.ok(losses>=25);assert.ok(attacks>=425);
      assert.ok(maxActive<=7);assert.ok(maxDelay<=.01000001);
      assert.equal(transport.snapshot.ended,true);assert.equal(transport.snapshot.tick,34080);assert.equal(h.timers.size,0);
      // The final camera acquisition stays owned after end/dispose. Global Stop
      // then releases those last members and restores every used tuning wheel.
      assert.ok(camera.length>0);const retained=sounding();transport.dispose();assert.deepEqual(sounding(),retained);
      await out.close();assert.equal(live.size,0);assert.ok([...bends.values()].every(value=>value===8192));
    } finally {transport.dispose();await out.close();}
  }
});
