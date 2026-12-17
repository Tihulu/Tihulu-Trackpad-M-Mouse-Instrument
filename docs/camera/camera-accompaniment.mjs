import {cameraLanguage} from './camera-language.8927a64f01dcac09262c43e1e027385c0baafc23.mjs';
import {Sequencer,SEQUENCE_PATTERNS,transitionSettings} from './accompaniment-clock.8927a64f01dcac09262c43e1e027385c0baafc23.mjs';
import {mountMeter} from './meter-editor.8927a64f01dcac09262c43e1e027385c0baafc23.mjs';
import {normalizeMeter,isCommonTime,groupSteps,validSignature,validGroups} from './meter.8927a64f01dcac09262c43e1e027385c0baafc23.mjs';
import {syncLinkedScore} from './linked-score.8927a64f01dcac09262c43e1e027385c0baafc23.mjs';
import {drumsAtStep,normalizeParts,mountPartControls,withMeter,chooseDrumStyle} from './drum-pattern.8927a64f01dcac09262c43e1e027385c0baafc23.mjs';
import {drumBanks,drumVoices,resolveDrumHit,populateDrumBanks} from './drums.8927a64f01dcac09262c43e1e027385c0baafc23.mjs';
import {performanceTimers} from './performance-timers.8927a64f01dcac09262c43e1e027385c0baafc23.mjs';
import {ACCOMPANIMENT_PARTS,normalizePartRoutes,mountPartRouting} from '../shared/accompaniment-part-routes.mjs';
import {handTones} from './hand-voices.8927a64f01dcac09262c43e1e027385c0baafc23.mjs';

const preference='tihulu.handStudio.accompaniment.v1';
const names=['accompaniment:arp','accompaniment:bass'];
const tempo = n => Number.isFinite(n) ? Math.max(30,Math.min(300,Math.round(n))) : 110;
const validatedKit = id => drumBanks.some(bank=>bank.id===id) ? id : 'studio';
// One kit may map two different step lanes to the same drum. Strike that
// instrument once, leaving the optional metronome on its original channel.
export function kitHitsAtStep(pattern,step,kit) {
  const hits=new Map();
  for(const hit of drumsAtStep(pattern,step)) {
    const mapped=resolveDrumHit(kit,hit);
    if(!hits.has(mapped.note)||hits.get(mapped.note).velocity<mapped.velocity)hits.set(mapped.note,mapped);
  }
  return hits.values();
}
export function mountCameraAccompaniment({element,acquireOutput,releaseIdle,onError,legato,onLegato,createPartOutput,getPartPorts,onConnectPartMidi}) {
  let saved;
  try {saved=JSON.parse(localStorage.getItem(preference));} catch {}
  let settings=normalizeParts(saved,SEQUENCE_PATTERNS), bpm=tempo(saved?.bpm);
  let routes=normalizePartRoutes(saved?.routes,{arp:'studio-prism',bass:'studio-current',drums:'studio'});
  let partOutputs={},routeEditor=null;
  let meter=normalizeMeter(saved?.meter??settings.drums.meter);
  settings.drums=withMeter(settings.drums,meter);
  let timing=transitionSettings(saved);
  if (legato && typeof saved?.retriggerCommon!=='boolean') timing={...timing,retriggerCommon:!legato.checked};
  let grooveMetronome=saved?.grooveMetronome===true;
  let kit=validatedKit(saved?.kit);
  let output=null, starting=false, generation=0, editor=null, meterEditor=null;
  let scoreOutput=false;
  const scores=new Set();
  const held=new Map();
  const get = id => element.querySelector('#'+id);
  const fields=get('accompanimentFields'), start=get('accompanimentStart'), stop=get('accompanimentStop'), speed=get('accompanimentBpm');
  const kitMenu=get('accompanimentKit');
  const smooth=get('accompanimentSmooth'),tolerance=get('accompanimentTolerance'),retrigger=get('accompanimentRetrigger');
  const partsEnabled=()=>settings.arp!=='off'||settings.bass!=='off'||settings.drums.enabled;
  const target=key=>partOutputs[key]??output;
  function retireParts(){
    const old=Object.values(partOutputs);partOutputs={};
    for(const entry of old){try{entry.silence?.();}catch{}void Promise.resolve(entry.close?.()).catch(e=>void onError(e.message));}
  }
  async function prepareParts(){
    if(!createPartOutput)return;
    const pending={};
    try {
      for(const key of ACCOMPANIMENT_PARTS){
        const route=routes[key];
        if(route.mode==='follow')continue;
        if((route.mode==='midi'||route.mode==='both')&&!route.port)
          throw Error('Choose a MIDI output for '+key+'.');
        pending[key]=await createPartOutput(key,route);
        if(pending[key]?.audioState&&pending[key].audioState!=='running')
          await pending[key].resumeAudio?.();
      }
      partOutputs=pending;
    } catch(error){
      for(const entry of Object.values(pending)){try{entry.silence?.();}catch{}void Promise.resolve(entry.close?.()).catch(()=>{});}
      throw error;
    }
  }
  const say=(en,tr)=>cameraLanguage==='tr'?tr:en;
  // Any failed delivery uses the studio's existing stop/retry path for this port.
  function deliver(action){
    try {action();} catch(error) {void onError(error.message);}
  }
  const clock=new Sequencer({
    setTimer:performanceTimers.setTimeout,clearTimer:performanceTimers.clearTimeout,
    onVoicesChanged(lane,voices){
      if (!output) return;
      deliver(()=>{
        const sink=target(lane===0?'arp':'bass');
        if (!voices.length) {sink.releaseSource(names[lane]);return;}
        const doubled=lane===0 && settings.dry ? new Set([...held.values()].flat()) : null;
        const pitches=voices.map(({note,velocity})=>({
          pitch:doubled?.has(note) ? note+(note<=115?12:-12) : note,velocity,
        }));
        sink.updateSource(names[lane],pitches);
      });
    },
    onGrid(step){
      deliver(()=>{
        const selectedKit=routes.drums.mode==='follow'?kit:validatedKit(routes.drums.voice);
        for(const hit of kitHitsAtStep(settings.drums,step,selectedKit))target('drums')?.drumHit(hit);
        if(grooveMetronome && step%(16/meter.denominator)===0)
          target('drums')?.drumHit({id:'rim',note:76,velocity:step===0||(!isCommonTime(meter)&&groupSteps(meter).includes(step))?84:65});
      });
      editor?.step(step);
    },
  });
  clock.setMeter(meter);clock.setBpm(bpm);
  // Chord tones determine the pitched parts; any played note can trigger the drums.
  const playingSources=new Set();
  let locked=false, manuallyStopped=false, chordGate=false, noteGate=false;
  function drumGate(){
    const d=settings.drums;
    return Boolean(output) && d.enabled && (d.trigger==='continuous' || playingSources.size>0 || chordGate || noteGate || (d.latch && locked));
  }
  function publishChord(immediate=false){
    const chord=[...held.values()].at(-1)||[];
    const options={immediate:immediate || !output};
    // Keep the original position through a small gap between recognized
    // grips. Only the backing voices wait. The hand itself remains live.
    clock.transition(0,chord,timing,notes=>{
      chordGate=notes.length>0;
      clock.setChord(0,notes,{gridEnabled:drumGate()});
      if(!drumGate())editor?.step(-1);
      if(output)status();
    },options);
    // A second hand or USB note can open the drum gate without supplying
    // harmony. No pitched lane follows slot 1 and this marker never sounds.
    const rhythmOnly=!chord.length && playingSources.size>0;
    clock.transition(1,rhythmOnly?[60]:[],timing,notes=>{
      noteGate=notes.length>0;
      clock.setGridEnabled(drumGate());
      if(!drumGate())editor?.step(-1);
      if(output)status();
    },options);
    clock.setGridEnabled(drumGate());
  }
  function harmony(source,notes,allNotes=notes,liveOutput=null,immediate=false) {
    const wasPlaying=playingSources.has(source);
    if(allNotes.length)playingSources.add(source);else playingSources.delete(source);
    if(allNotes.length && settings.drums.enabled && settings.drums.trigger==='notes' && settings.drums.latch)locked=true;
    const previous=held.get(source)||[];
    const changed=previous.length!==notes.length || previous.some((n,i)=>n!==notes[i]);
    if(changed) {held.delete(source);if(notes.length)held.set(source,[...notes]);}
    const scheduled=clock.inputTick!=null;
    if(!output && !starting && liveOutput && allNotes.length && !manuallyStopped &&
        ((scheduled && partsEnabled()) || (settings.drums.enabled && settings.drums.trigger==='notes'))){
      scoreOutput=scheduled;
      output=liveOutput;const request=++generation;starting=true;status();
      void prepareParts().then(()=>{
        if(request!==generation){retireParts();return;}
        configure();clock.start();
      }).catch(error=>{if(request===generation){release();void onError(error.message);}})
        .finally(()=>{if(request===generation){starting=false;status();}});

    } else if(immediate || changed || wasPlaying!==playingSources.has(source)) {
      publishChord(immediate || scheduled);if(output)status();
    }
    return output && !settings.dry ? [] : notes;
  }
  function configure(){
    clock.setMeter(meter);clock.setBpm(bpm);
    for(const [lane,part,key] of [[0,'synth','arp'],[1,'bass','bass']])
      clock.configure(lane,{part,pattern:settings[key],enabled:Boolean(output) && settings[key]!=='off',source:0,follow:true});
    publishChord(true);
  }
  function snapshot(){return {...normalizeParts(settings,SEQUENCE_PATTERNS),bpm,meter,grooveMetronome,kit,routes,...timing};}
  function linkedSettings(){
    const state=snapshot();
    if(manuallyStopped){
      state.arp=state.bass='off';state.drums.enabled=false;state.dry=true;
    }
    return state;
  }
  function save(){
    try{localStorage.setItem(preference,JSON.stringify(snapshot()));}catch{}
    syncLinkedScore();
  }
  function setTempo(value){
    bpm=tempo(value);speed.value=String(bpm);clock.setBpm(bpm);save();
  }
  function setRhythm({meter:next,style,bpm:speed}){
    if(validSignature(next?.numerator,next?.denominator) && validGroups(next.groups,next.numerator)){
      meter=normalizeMeter(next);
      settings.drums=withMeter(settings.drums,meter);
      meterEditor?.set(meter,cameraLanguage);
      clock.setMeter(meter);
    }
    if(style)settings.drums=chooseDrumStyle(settings.drums,style);
    editor?.set(settings.drums,cameraLanguage);
    if(Number.isFinite(speed))setTempo(speed);
    else save();
  }
  window.addEventListener('tihulu-session-meter',({detail})=>{
    if(detail?.meter)setRhythm({meter:detail.meter});
  });
  // A score borrows this sequencer even when every follower is switched
  // off. Calling Play does not require starting the live camera first.
  function scoreClock(prepare){
    const ready=ok=>{
      if(!ok || !scores.has(timer))return false;
      clock.start();
      return true;
    };
    const timer=clock.scoreClock(()=>{
      const ok=prepare();
      return ok?.then ? ok.then(ready) : ready(ok);
    });
    return {
      get positionTicks(){return clock.inputTick ?? clock.positionTicks;},
      play(next,stop){
        scores.add(timer);
        timer.play(next,stop);
      },
      cancel(){
        timer.cancel();
        if(!scores.delete(timer))return;
        // A page change can replace the score in this same turn.
        queueMicrotask(()=>{
          if(scores.size || !clock.running)return;
          if(!output || (scoreOutput && !playingSources.size && !locked))deliver(()=>release());
        });
      },
    };
  }
  function status(){
    start.disabled=Boolean(output || starting || !partsEnabled());
    stop.disabled=!output && !starting;
    get('accompanimentState').textContent=starting?say('Opening output…','Çıkış açılıyor…'):
      output && settings.drums.enabled && settings.drums.trigger==='notes' && !drumGate()?say('Waiting for a note or chord.','Nota veya akor bekleniyor.'):
      output && locked && !playingSources.size && !chordGate && !noteGate?say('Drums latched. Uncheck Latch or press Stop.','Davul kilitli. Kilidi kaldır veya Durdur’a bas.'):
      output?say('Accompaniment playing.','Eşlik çalıyor.'):
      settings.drums.enabled && settings.drums.trigger==='notes' && !manuallyStopped?say('Play a note or chord to start the drums.','Davulu başlatmak için nota veya akor çal.'):
      say('Choose a part and start.','Bir eşlik seçip başlat.');
  }
  function syncTiming(){
    smooth.checked=timing.smooth;
    tolerance.disabled=!timing.smooth;
    tolerance.value=String(timing.toleranceMs);
    retrigger.checked=timing.retriggerCommon;
    if(legato)legato.checked=!timing.retriggerCommon;
    onLegato?.(!timing.retriggerCommon);
  }
  function updateTiming(change){
    const next=transitionSettings({...timing,...change});
    if(next.smooth!==timing.smooth || next.toleranceMs!==timing.toleranceMs) {
      clock.flushTransition(0);
      clock.flushTransition(1);
    }
    timing=next;
    syncTiming();save();
  }
  smooth.onchange=()=>updateTiming({smooth:smooth.checked});
  tolerance.onchange=()=>updateTiming({toleranceMs:tolerance.valueAsNumber});
  retrigger.onchange=()=>updateTiming({retriggerCommon:retrigger.checked});
  legato?.addEventListener('change',()=>updateTiming({retriggerCommon:!legato.checked}));
  function render(){
    get('accompanimentTitle').textContent=say('Accompaniment','Eşlik');
    get('accompanimentSmoothLabel').textContent=say('Smooth changes','Yumuşak geçiş');
    get('accompanimentToleranceLabel').textContent=say('Tolerance (ms)','Tolerans (ms)');
    get('accompanimentRetriggerLabel').textContent=say('Re-strike common notes','Ortak notaları yeniden çal');
    get('accompanimentTimingHelp').textContent=say(
      'Computer Sequencer runs songs, sets, arp, bass and drums on one local clock. Use Smooth changes for short gaps. Re-striking notes turns off legato.',
      'Computer Sequencer şarkı, set, arpej, bas ve davulu bu cihazda aynı tempoda çalar. Yumuşak geçiş kısa araları düzeltir. Ortak notaları yeniden çalarsan legato kapanır.');
    syncTiming();
    get('accompanimentKitLabel').textContent=say('Drum kit','Davul seti');
    populateDrumBanks(kitMenu,cameraLanguage,kit);
    get('grooveMetronome').checked=grooveMetronome;
    get('grooveMetronomeLabel').textContent=say('Drum sequencer metronome','Davul sekansörü metronomu');
    get('accompanimentTempo').textContent=say('Tempo (BPM)','Tempo (BPM)');
    start.textContent=say('Start accompaniment','Eşliği başlat');stop.textContent=say('Stop accompaniment','Eşliği durdur');
    const meterHost=get('accompanimentMeter');
    if(meterHost)meterEditor=mountMeter(meterHost,{value:meter,lang:cameraLanguage,onChange(value){
      meter=value;settings.drums=withMeter(settings.drums,meter);
      editor?.set(settings.drums,cameraLanguage);clock.setMeter(meter);save();
    }});
    editor=mountPartControls(fields,{value:settings,patterns:SEQUENCE_PATTERNS,lang:cameraLanguage,
      soundLabel:(id,original)=>{
        const mapped=resolveDrumHit(kit,{id});
        return mapped.id===id ? original : drumVoices[mapped.id]?.name[cameraLanguage==='tr'?1:0] ?? original;
      },onChange:value=>{
      if(value.drums.enabled!==settings.drums.enabled || value.drums.trigger!==settings.drums.trigger)manuallyStopped=false;
      settings=value;
      if(!settings.drums.enabled || !settings.drums.latch || settings.drums.trigger!=='notes')locked=false;
      else if(playingSources.size)locked=true;
      save();configure();status();
    }});
    let routeHolder=get('accompanimentPartRoutes');
    if(!routeHolder){routeHolder=document.createElement('div');routeHolder.id='accompanimentPartRoutes';fields.after(routeHolder);}
    routeEditor=mountPartRouting({element:routeHolder,routes,ports:getPartPorts?.()??[],
      voices:handTones.map(t=>[t.id,t.name[cameraLanguage]??t.name.en]),
      drumVoices:drumBanks.map(d=>[d.id,d.name[cameraLanguage==='tr'?1:0]]),
      lang:cameraLanguage,defaults:{arp:'studio-prism',bass:'studio-current',drums:'studio'},
      onConnect:onConnectPartMidi,onChange(next){
        if(output||starting){release();void releaseIdle?.();}
        routes=next;save();status();
      }});
    speed.value=String(bpm);status();
  }
  function release(keepScore=false) {
    generation++;starting=false;locked=false;chordGate=false;noteGate=false;
    if(keepScore){
      clock.setGridEnabled(false);
      for(const lane of [0,1])clock.configure(lane,{enabled:false});
    }else{
      clock.stop();clock.setGridEnabled(false);
    }
    const current=output;output=null;scoreOutput=false;
    editor?.step(-1);status();
    current?.releaseDrums();retireParts();
  }
  start.addEventListener('click',async()=>{
    if(start.disabled)return;
    const request=++generation;starting=true;status();
    try {
      const acquired=await acquireOutput();
      if(request!==generation)return;
      if(acquired.audioState && acquired.audioState!=='running')await acquired.resumeAudio();
      if(request!==generation)return;
      output=acquired;manuallyStopped=false;scoreOutput=false;
      await prepareParts();
      if(request!==generation){retireParts();return;}
      configure();clock.start();syncLinkedScore();
    }catch(error){if(request===generation)void onError(error.message);}
    finally {if(request===generation){starting=false;status();}}
  });
  stop.addEventListener('click',()=>{try{
    manuallyStopped=true;
    release(scores.size>0);
    syncLinkedScore();
    if(!scores.size)void releaseIdle();
  }catch(error){void onError(error.message);}});
  get('grooveMetronome').addEventListener('change',event=>{grooveMetronome=event.target.checked;save();});
  kitMenu.addEventListener('change',()=>{
    kit=validatedKit(kitMenu.value);
    editor.set(settings.drums,cameraLanguage);
    save();
  });
  speed.addEventListener('change',()=>setTempo(speed.valueAsNumber));
  window.addEventListener('tihulu-camera-language',render);render();
  return {
    get active(){return Boolean(output || starting);},harmony,stop(){held.clear();playingSources.clear();release();},
    snapshot,linkedSettings,setTempo,setRhythm,scoreClock,
    refreshMidiPorts(){routeEditor?.refresh(getPartPorts?.()??[],cameraLanguage);},
    restore(raw){
      if(!raw)return;
      locked=false;manuallyStopped=false;settings=normalizeParts(raw,SEQUENCE_PATTERNS);bpm=tempo(raw.bpm);
      meter=normalizeMeter(raw.meter??settings.drums.meter);settings.drums=withMeter(settings.drums,meter);
      timing=transitionSettings({...timing,...raw});
      kit=validatedKit(raw.kit);
      grooveMetronome=raw.grooveMetronome===true;
      if(output||starting)release();
      routes=normalizePartRoutes(raw.routes,{arp:'studio-prism',bass:'studio-current',drums:'studio'});
      save();configure();render();
    },
  };
}
