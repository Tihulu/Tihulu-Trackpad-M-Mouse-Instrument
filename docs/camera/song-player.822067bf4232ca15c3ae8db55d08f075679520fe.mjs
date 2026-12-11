import {performanceTimers} from './performance-timers.822067bf4232ca15c3ae8db55d08f075679520fe.mjs';
import {createDrumSynth} from "./drums.822067bf4232ca15c3ae8db55d08f075679520fe.mjs";
import {maximumOutputNotes} from "./output.822067bf4232ca15c3ae8db55d08f075679520fe.mjs";

const finite=(value,min,max,label)=>{
  if (!Number.isFinite(value) || value<min || value>max) throw Error("Invalid song "+label+".");
  return value;
};
const freezeEvent=event=>Object.freeze({...event,pitches:Object.freeze(event.pitches)});

function normalizePattern(pattern,barTicks) {
  if (!Array.isArray(pattern) || !pattern.length || pattern.length>32) throw Error("Choose a metronome pattern.");
  const seen=new Set();
  return Object.freeze(pattern.map(beat=>{
    const tick=finite(beat.tick,0,barTicks-Number.EPSILON,"beat");
    if (tick>=barTicks || seen.has(tick)) throw Error("Metronome beats must have distinct positions inside the bar.");
    seen.add(tick);
    const label=String(beat.label ?? beat.tone ?? "Tek");
    const tone=String(beat.tone ?? label).toLowerCase();
    if (!["düm","dum","te","ka","tek"].includes(tone)) throw Error("Choose Düm, Te, Ka or Tek.");
    return Object.freeze({...beat,tick,label,tone,accent:finite(beat.accent ?? .7,0,1,"beat accent")});
  }).sort((a,b)=>a.tick-b.tick));
}

export function normalizeSong(song) {
  if (!song || typeof song!=="object" || typeof song.id!=="string" || !song.id.trim()) throw Error("Choose a song.");
  const ticksPerQuarter=finite(song.ticksPerQuarter,1,9600,"resolution");
  if (!Number.isInteger(ticksPerQuarter)) throw Error("Song resolution must be an integer.");
  const lengthTicks=finite(song.lengthTicks,1,100000000,"length");
  const tempo=finite(song.tempo,20,240,"tempo");
  const numerator=finite(song.meter?.numerator,1,32,"meter"), denominator=song.meter?.denominator;
  if (!Number.isInteger(numerator) || ![1,2,4,8,16,32].includes(denominator)) throw Error("Choose a valid song meter.");
  const barTicks=ticksPerQuarter*numerator*4/denominator;
  const pattern=normalizePattern(song.meter.pattern,barTicks);
  function events(list,lane) {
    if (!Array.isArray(list) || list.length>20000) throw Error("Choose a bounded song "+lane+".");
    const ids=new Set();
    return Object.freeze(list.map((event,index)=>{
      const id=event.id ?? lane+"-"+index;
      if (typeof id!=="string" || !id || ids.has(id)) throw Error("Song events need distinct identifiers.");
      ids.add(id);
      const tick=finite(event.tick,0,lengthTicks,"event position"),duration=finite(event.duration,Number.MIN_VALUE,lengthTicks,"event duration");
      if (tick+duration>lengthTicks+1e-7) throw Error("Song event extends beyond its end.");
      const pitches=event.pitches ?? (event.pitch==null ? [] : [event.pitch]);
      if (!Array.isArray(pitches) || pitches.length>maximumOutputNotes) throw Error("Too many notes in one song event.");
      const unique=[...new Set(pitches.map(pitch=>finite(pitch,0,127,"pitch")))];
      const velocity=finite(event.velocity ?? 90,0,127,"velocity");
      if (!Number.isInteger(velocity)) throw Error("Song velocity must be an integer.");
      const rearticulatePitches=event.rearticulatePitches==null ? undefined :
        [...new Set(event.rearticulatePitches.map(pitch=>finite(pitch,0,127,"rearticulation pitch")))];
      if (rearticulatePitches?.some(pitch=>!unique.includes(pitch))) throw Error("Rearticulation must belong to its song event.");
      return freezeEvent({...event,id,tick,duration,pitches:unique,velocity,
        ...(rearticulatePitches ? {rearticulatePitches:Object.freeze(rearticulatePitches)} : {})});
    }).sort((a,b)=>a.tick-b.tick));
  }
  const sections=(song.sections ?? []).map((section,index)=>Object.freeze({...section,id:section.id ?? "section-"+index,
    startTick:finite(section.startTick,0,lengthTicks,"section start"),endTick:finite(section.endTick,0,lengthTicks,"section end")}))
    .sort((a,b)=>a.startTick-b.startTick);
  for (let i=0;i<sections.length;i++) if (sections[i].endTick<=sections[i].startTick ||
    (i && sections[i-1].endTick>sections[i].startTick)) throw Error("Song sections must be ordered and non-overlapping.");
  return Object.freeze({...song,ticksPerQuarter,lengthTicks,tempo,
    meter:Object.freeze({...song.meter,numerator,denominator,barTicks,pattern}),sections:Object.freeze(sections),
    melody:events(song.melody,"melody"),accompaniment:events(song.accompaniment ?? [],"accompaniment")});
}

function eventIndex(events) {
  let end=0;
  const ends=events.map(event=>(end=Math.max(end,event.tick+event.duration)));
  function after(tick) {
    let low=0,high=events.length;
    while (low<high) {const middle=(low+high)>>1;if(events[middle].tick<=tick)low=middle+1;else high=middle;}
    return low;
  }
  return {
    active(tick) {
      const active=[];
      for (let i=after(tick)-1;i>=0 && ends[i]>tick;i--)
        if (events[i].tick+events[i].duration>tick) active.push(events[i]);
      return active.reverse();
    },
    next(tick) {return events[after(tick)] ?? null;}
  };
}

/** Deterministic score transport. Source changes are atomic; no future MIDI
 * messages or browser-time note-offs survive pause, seek or a suspended tab. */
export function createSongTransport({song:input,output,onState,onError,onBeat,clock,scoreClock,onHarmony,scheduler=performanceTimers,
  sourcePrefix="song",metronomeFactory=()=>createDrumSynth(),documentObject=globalThis.document,
  windowObject=globalThis.window}={}) {
  const song=normalizeSong(input);
  if (!output || typeof output.updateSources!=="function") throw Error("Choose an output with owned song sources.");
  if (!/^[a-zA-Z0-9][a-zA-Z0-9:_.-]{0,40}$/.test(sourcePrefix)) throw Error("Choose a song source identifier.");
  const names={melody:sourcePrefix+":melody",accompaniment:sourcePrefix+":accompaniment"};
  const melodyIndex=eventIndex(song.melody),accompanimentIndex=eventIndex(song.accompaniment);
  const score=scoreClock?.(()=>true);
  let anchorPulse=null;
  const now=clock ?? (()=>output.audioClock ?? performance.now()/1000);
  let options={tempo:song.tempo,playMelody:true,playAccompaniment:true,metronome:false,loop:null,legato:true,pattern:song.meter.pattern};
  let playing=false,pending=false,disposed=false,ended=false,reason="ready",timer=null,request=0;
  let tick=0,anchorTick=0,anchorTime=now(),cycle=0,lastCycle=0,lastBeatTick=-Infinity,lastAudibleBeatTick=-Infinity,lastNotify=-Infinity;
  let active={melody:new Set(),accompaniment:new Set()},signature="",waitingNotes=0,metronome=null,epoch=output.panicEpoch ?? 0;

  function assertOpen(){if(disposed)throw Error("This song transport is closed.");}
  function rawPosition(at=now()) {
    if(!playing)return tick;
    if(score)return anchorPulse===null ? tick :
      anchorTick+Math.max(0,score.positionTicks-anchorPulse)*song.ticksPerQuarter/4;
    return anchorTick+Math.max(0,at-anchorTime)*options.tempo/60*song.ticksPerQuarter;
  }
  function position(at=now()) {
    const value=rawPosition(at);
    if (options.loop && value>=options.loop.endTick) {
      const length=options.loop.endTick-options.loop.startTick;
      return {tick:options.loop.startTick+(value-options.loop.startTick)%length,
        cycle:Math.floor((value-options.loop.startTick)/length)};
    }
    return {tick:Math.min(song.lengthTicks,value),cycle:0};
  }
  function snapshot() {
    const current=position();
    const melody=melodyIndex.active(current.tick),accompaniment=accompanimentIndex.active(current.tick);
    return Object.freeze({playing,pending,ended,reason,tick:current.tick,tempo:options.tempo,loop:options.loop,
      playMelody:options.playMelody,playAccompaniment:options.playAccompaniment,metronome:options.metronome,
      metronomeState:metronome?.state ?? null,waitingNotes,
      section:song.sections.find(section=>current.tick>=section.startTick && current.tick<section.endTick) ?? null,
      currentMelody:melody[0] ?? null,melodyEvents:melody,currentAccompaniment:accompaniment[0] ?? null,
      accompanimentEvents:accompaniment,nextAccompaniment:accompanimentIndex.next(current.tick),
      bar:Math.min(Math.ceil(song.lengthTicks/song.meter.barTicks),Math.floor(current.tick/song.meter.barTicks)+1)});
  }
  function notify(force=false) {
    const time=now();
    if (force || time-lastNotify>=.05) {lastNotify=time;onState?.(snapshot());}
  }
  function closeMetronome() {
    const owned=metronome;metronome=null;
    if (owned) {owned.silence();void Promise.resolve(owned.close()).catch(error=>onError?.(error));}
  }
  function prepareMetronome() {
    if (!options.metronome) return;
    metronome ??= metronomeFactory();
    const owned=metronome;
    void Promise.resolve(owned.resume()).then(()=>{if(metronome===owned){if(playing)beatAt(position().tick);notify(true);}},error=>{
      if(metronome===owned){reason="metronome-paused";onError?.(error);notify(true);}
    });
  }
  function releaseOwned() {
    active={melody:new Set(),accompaniment:new Set()};signature="";waitingNotes=0;
    onHarmony?.([]);
    output.updateSources({[names.melody]:null,[names.accompaniment]:null});
  }
  function stopTimer() {
    score?.cancel();anchorPulse=null;
    if(timer!==null)scheduler.clearInterval(timer);timer=null;
  }
  function pause(why="paused") {
    if (disposed) return;
    tick=position().tick;playing=false;pending=false;request++;reason=why;stopTimer();closeMetronome();
    releaseOwned();notify(true);
  }
  function fail(error) {
    playing=false;pending=false;request++;reason="error";stopTimer();closeMetronome();
    try {releaseOwned();}catch {}
    onError?.(error);notify(true);
  }
  function lane(events,kind) {
    const enabled=kind==="melody" ? options.playMelody : options.playAccompaniment;
    const selected=enabled ? events : [],rearticulatePitches=new Set();
    for (const event of selected) if (!active[kind].has(event.id)) {
      const requested=event.rearticulatePitches ??
        (kind==="melody" || event.rearticulate===true || (event.rearticulate!==false && !options.legato) ? event.pitches : []);
      for (const pitch of requested) rearticulatePitches.add(pitch);
    }
    return {pitches:selected.flatMap(event=>event.pitches.map(pitch=>({pitch,velocity:event.velocity}))),
      rearticulatePitches:[...rearticulatePitches]};
  }
  function beatAt(current) {
    if (!options.metronome) return;
    const bar=Math.floor(current/song.meter.barTicks),within=current-bar*song.meter.barTicks;
    let beat=null;
    for (const candidate of options.pattern) if (candidate.tick<=within) beat=candidate;else break;
    if (!beat && bar>0) beat={...options.pattern.at(-1),tick:options.pattern.at(-1).tick-song.meter.barTicks};
    if (!beat) return;
    const absolute=bar*song.meter.barTicks+beat.tick;
    // At most one fresh beat per wake. Never replay a queue after a stalled tab.
    const graceTicks=options.tempo/60*song.ticksPerQuarter*.12;
    if (current-absolute<=graceTicks) {
      if (absolute>lastAudibleBeatTick && metronome?.state==="running") {
        const drum=["düm","dum"].includes(beat.tone) ? "kick" : beat.tone==="ka" ? "highTom" : "hat";
        metronome.hit(drum,beat.accent*.65);
        lastAudibleBeatTick=absolute;
      }
      if (absolute>lastBeatTick) {lastBeatTick=absolute;onBeat?.({...beat,tick:absolute,bar:bar+1});}
    }
  }
  function pump(scheduled) {
    if (!playing || disposed) return;
    try {
      if ((output.panicEpoch ?? 0)!==epoch) {pause("panic");return;}
      if (output.audioState && output.audioState!=="running") {pause("audio-paused");return;}
      const at=now(),current=scheduled ?? position(at);
      tick=current.tick;cycle=current.cycle;
      if (!options.loop && tick>=song.lengthTicks) {
        tick=song.lengthTicks;playing=false;ended=true;reason="ended";stopTimer();closeMetronome();releaseOwned();notify(true);return;
      }
      if (cycle!==lastCycle) {
        active={melody:new Set(),accompaniment:new Set()};signature="";lastBeatTick=-Infinity;lastAudibleBeatTick=-Infinity;lastCycle=cycle;
      }
      const melody=melodyIndex.active(tick),accompaniment=accompanimentIndex.active(tick);
      const nextSignature=JSON.stringify([options.playMelody?melody.map(event=>event.id):[],options.playAccompaniment?accompaniment.map(event=>event.id):[]]);
      if (signature!==nextSignature) {
        let backing=options.playAccompaniment?lane(accompaniment,"accompaniment"):null;
        if(onHarmony && backing && !onHarmony(backing.pitches.map(({pitch})=>pitch)).length)backing=null;
        waitingNotes=output.updateSources({[names.melody]:options.playMelody?lane(melody,"melody"):null,
          [names.accompaniment]:backing}) ?? 0;
        active={melody:new Set(melody.map(event=>event.id)),accompaniment:new Set(accompaniment.map(event=>event.id))};
        signature=nextSignature;notify(true);
      }
      beatAt(tick);notify();
    } catch (error) {fail(error);}
  }
  // Schedule every exact note boundary, including grace notes, rests and
  // asymmetric phrases. The UI and the metronome share these musical wakes.
  // A late callback advances this cursor without emitting expired events.
  function scheduleScore() {
    anchorPulse=null;
    const boundaries=[...new Set([...song.melody,...song.accompaniment]
      .flatMap(event=>[event.tick,event.tick+event.duration]))].sort((a,b)=>a-b);
    const unit=song.ticksPerQuarter/4;
    let cursor=tick,turn=0,index=0;
    score.play(()=>{
      const end=options.loop?.endTick ?? song.lengthTicks;
      if(cursor>=end){
        if(!options.loop)return null;
        cursor=options.loop.startTick;turn++;index=0;
      }
      const pos=cursor,at=turn;
      while(index<boundaries.length && boundaries[index]<=pos)index++;
      cursor=Math.min(end,boundaries[index]??end,(Math.floor(pos/unit)+1)*unit);
      if(options.metronome){
        const bar=Math.floor(pos/song.meter.barTicks)*song.meter.barTicks;
        const beat=options.pattern.find(value=>bar+value.tick>pos);
        if(beat)cursor=Math.min(cursor,bar+beat.tick);
      }
      return {beats:(cursor-pos)/song.ticksPerQuarter,play(){
        anchorTick=pos;anchorPulse=score.positionTicks;
        pump({tick:pos,cycle:at});
      }};
    },()=>{
      if(playing){
        if(!options.loop && cursor>=song.lengthTicks)pump({tick:song.lengthTicks,cycle:turn});
        else pause("stopped");
      }
    });
  }
  function begin() {
    if (tick>=song.lengthTicks)tick=options.loop?.startTick ?? 0;
    if (options.loop && (tick<options.loop.startTick || tick>=options.loop.endTick))tick=options.loop.startTick;
    anchorTick=tick;anchorTime=now();cycle=0;lastCycle=0;lastBeatTick=tick-1e-7;lastAudibleBeatTick=tick-1e-7;
    playing=true;pending=false;ended=false;reason="playing";epoch=output.panicEpoch ?? 0;lastNotify=-Infinity;
    active={melody:new Set(),accompaniment:new Set()};signature="";
    prepareMetronome();
    if(score)scheduleScore();
    else {
      pump();
      if (playing && timer===null) {timer=scheduler.setInterval(pump,10);timer?.unref?.();}
    }
    notify(true);return playing;
  }
  function start() {
    assertOpen();if(playing)return true;
    const owned=++request;
    if (output.audioState && output.audioState!=="running") {
      pending=true;ended=false;reason="audio-paused";notify(true);
      let resumed;
      try {resumed=output.resumeAudio();}catch(error){fail(error);return false;}
      void Promise.resolve(resumed).then(ready=>{
        if (!disposed && pending && request===owned && ready) begin();
      },error=>{if(!disposed && request===owned)fail(error);});
      return false;
    }
    return begin();
  }
  function seek(value) {
    assertOpen();finite(value,0,song.lengthTicks,"seek position");
    const wasPlaying=playing;tick=options.loop ? Math.min(options.loop.endTick,Math.max(options.loop.startTick,value)) : value;
    anchorTick=tick;anchorTime=now();lastCycle=0;lastBeatTick=tick-1e-7;lastAudibleBeatTick=tick-1e-7;ended=false;
    if(score)stopTimer();
    releaseOwned();
    if (wasPlaying) {if(score)scheduleScore();else pump();}else notify(true);
    return snapshot();
  }
  function configure(patch) {
    assertOpen();
    if (!patch || typeof patch!=="object" || Array.isArray(patch) || Object.keys(patch).some(key=>!Object.hasOwn(options,key)))
      throw Error("Choose valid song transport settings.");
    const next={...options,...patch};finite(next.tempo,20,240,"tempo");
    for (const key of ["playMelody","playAccompaniment","metronome","legato"])
      if(typeof next[key]!=="boolean")throw Error("Choose a valid song "+key+" setting.");
    if (next.loop!=null) {
      const startTick=finite(next.loop.startTick,0,song.lengthTicks,"loop start"),endTick=finite(next.loop.endTick,0,song.lengthTicks,"loop end");
      if(endTick<=startTick)throw Error("The phrase loop must have positive length.");
      next.loop=Object.freeze({startTick,endTick});
    }
    next.pattern=normalizePattern(next.pattern,song.meter.barTicks);
    tick=position().tick;const previousTick=tick,patternChanged=JSON.stringify(options.pattern)!==JSON.stringify(next.pattern);
    anchorTime=now();options=next;
    if(options.loop && (tick<options.loop.startTick || tick>=options.loop.endTick))tick=options.loop.startTick;
    anchorTick=tick;lastCycle=0;signature="";
    if(score && anchorPulse!==null)anchorPulse=score.positionTicks;
    if(tick!==previousTick || patternChanged){lastBeatTick=tick-1e-7;lastAudibleBeatTick=tick-1e-7;}
    if(!options.metronome)closeMetronome();else if(playing)prepareMetronome();
    if(playing){
      if(score && (tick!==previousTick || patternChanged || Object.hasOwn(patch,"loop"))){
        stopTimer();scheduleScore();
      }else if(!score)pump();
    }
    notify(true);return snapshot();
  }
  function stop() {
    assertOpen();pause("stopped");tick=options.loop?.startTick ?? 0;anchorTick=tick;ended=false;notify(true);return snapshot();
  }
  function pagehide(){if(playing || pending)try{pause("hidden");}catch(error){fail(error);}}
  documentObject?.addEventListener?.("freeze",pagehide);
  windowObject?.addEventListener?.("pagehide",pagehide);
  return {
    start,pause,stop,seek,configure,
    get snapshot(){return snapshot();},
    dispose() {
      if(disposed)return;
      try {pause("closed");}finally {
        disposed=true;request++;stopTimer();closeMetronome();
        documentObject?.removeEventListener?.("freeze",pagehide);
        windowObject?.removeEventListener?.("pagehide",pagehide);
      }
    }
  };
}
