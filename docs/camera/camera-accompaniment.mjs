import {cameraLanguage} from './camera-language.6ea000e80fb2732caf1ba7351fd5a3a9a4d8ce5a.mjs';
import {Sequencer,SEQUENCE_PATTERNS} from './accompaniment-clock.6ea000e80fb2732caf1ba7351fd5a3a9a4d8ce5a.mjs';
import {drumsAtStep,normalizeParts,mountPartControls} from './drum-pattern.6ea000e80fb2732caf1ba7351fd5a3a9a4d8ce5a.mjs';
import {performanceTimers} from './performance-timers.6ea000e80fb2732caf1ba7351fd5a3a9a4d8ce5a.mjs';

const preference='tihulu.handStudio.accompaniment.v1';
const names=['accompaniment:arp','accompaniment:bass'];
const tempo = n => Number.isFinite(n) ? Math.max(30,Math.min(300,Math.round(n))) : 110;
export function mountCameraAccompaniment({element,acquireOutput,releaseIdle,onError}) {
  let saved;
  try {saved=JSON.parse(localStorage.getItem(preference));} catch {}
  let settings=normalizeParts(saved,SEQUENCE_PATTERNS), bpm=tempo(saved?.bpm);
  let grooveMetronome=saved?.grooveMetronome===true;
  let output=null, starting=false, generation=0, editor=null;
  const held=new Map(), voices=[new Map(),new Map()];
  const get = id => element.querySelector('#'+id);
  const fields=get('accompanimentFields'), start=get('accompanimentStart'), stop=get('accompanimentStop'), speed=get('accompanimentBpm');
  const partsEnabled=()=>settings.arp!=='off'||settings.bass!=='off'||settings.drums.enabled;
  const say=(en,tr)=>cameraLanguage==='tr'?tr:en;
  const syncVoices=lane=>{
    if (!output) return;
    if (voices[lane].size) output.updateSource(names[lane],[...voices[lane].values()]);
    else output.releaseSource(names[lane]);
  };
  // Any failed delivery uses the studio's existing stop/retry path for this port.
  function deliver(action){
    try {action();} catch(error) {void onError(error.message);}
  }
  const clock=new Sequencer({
    setTimer:performanceTimers.setTimeout,clearTimer:performanceTimers.clearTimeout,
    onNoteOn(lane,pitch,velocity,owner){
      if (!output) return;
      const sounding=[...held.values()].flat();
      if (lane===0 && settings.dry && sounding.includes(pitch)) pitch=pitch<=115?pitch+12:pitch-12;
      voices[lane].set(owner,{pitch,velocity});deliver(()=>syncVoices(lane));
    },
    onNoteOff(lane,pitch,owner){voices[lane].delete(owner);deliver(()=>syncVoices(lane));},
    onGrid(step){
      deliver(()=>{
        for(const hit of drumsAtStep(settings.drums,step))output?.drumHit(hit);
        if(grooveMetronome && step%4===0)
          output?.drumHit({id:'rim',note:76,velocity:step===0?84:65});
      });
      editor?.step(step);
    },
  });
  // Chord tones determine the pitched parts; any played note can trigger the drums.
  const playingSources=new Set();
  let locked=false, manuallyStopped=false;
  function drumGate(){
    const d=settings.drums;
    return d.enabled && (d.trigger==='continuous' || playingSources.size>0 || (d.latch && locked));
  }
  function publishChord(){
    clock.setChord(0,[...held.values()].at(-1)||[],{gridEnabled:drumGate()});
    if(!drumGate())editor?.step(-1);
  }
  function harmony(source,notes,allNotes=notes,liveOutput=null) {
    const wasPlaying=playingSources.has(source);
    if(allNotes.length)playingSources.add(source);else playingSources.delete(source);
    if(allNotes.length && settings.drums.enabled && settings.drums.trigger==='notes' && settings.drums.latch)locked=true;
    const previous=held.get(source)||[];
    const changed=previous.length!==notes.length || previous.some((n,i)=>n!==notes[i]);
    if(changed) {held.delete(source);if(notes.length)held.set(source,[...notes]);}
    if(!output && !starting && liveOutput && allNotes.length && settings.drums.enabled && settings.drums.trigger==='notes' && !manuallyStopped){
      output=liveOutput;configure();clock.start();status();
    } else if(changed || wasPlaying!==playingSources.has(source)) {
      publishChord();if(output)status();
    }
    return output && !settings.dry ? [] : notes;
  }
  function configure(){
    clock.setBpm(bpm);
    for(const [lane,part,key] of [[0,'synth','arp'],[1,'bass','bass']])
      clock.configure(lane,{part,pattern:settings[key],enabled:settings[key]!=='off',source:0,follow:true});
    publishChord();
  }
  function snapshot(){return {...normalizeParts(settings,SEQUENCE_PATTERNS),bpm,grooveMetronome};}
  function save(){try{localStorage.setItem(preference,JSON.stringify(snapshot()));}catch{}}
  function status(){
    start.disabled=Boolean(output || starting || !partsEnabled());
    stop.disabled=!output && !starting;
    get('accompanimentState').textContent=starting?say('Opening output…','Çıkış açılıyor…'):
      output && settings.drums.enabled && settings.drums.trigger==='notes' && !drumGate()?say('Waiting for a note or chord.','Nota veya akor bekleniyor.'):
      output && locked && !playingSources.size?say('Drums latched. Uncheck Latch or press Stop.','Davul kilitli. Kilidi kaldır veya Durdur’a bas.'):
      output?say('Accompaniment playing.','Eşlik çalıyor.'):
      settings.drums.enabled && settings.drums.trigger==='notes' && !manuallyStopped?say('Play a note or chord to start the drums.','Davulu başlatmak için nota veya akor çal.'):
      say('Choose a part and start.','Bir eşlik seçip başlat.');
  }
  function render(){
    get('accompanimentTitle').textContent=say('Accompaniment','Eşlik');
    get('grooveMetronome').checked=grooveMetronome;
    get('grooveMetronomeLabel').textContent=say('Drum sequencer metronome','Davul sekansörü metronomu');
    get('accompanimentTempo').textContent=say('Tempo (BPM)','Tempo (BPM)');
    start.textContent=say('Start accompaniment','Eşliği başlat');stop.textContent=say('Stop accompaniment','Eşliği durdur');
    editor=mountPartControls(fields,{value:settings,patterns:SEQUENCE_PATTERNS,lang:cameraLanguage,onChange:value=>{
      if(value.drums.enabled!==settings.drums.enabled || value.drums.trigger!==settings.drums.trigger)manuallyStopped=false;
      settings=value;
      if(!settings.drums.enabled || !settings.drums.latch || settings.drums.trigger!=='notes')locked=false;
      else if(playingSources.size)locked=true;
      save();configure();status();
    }});speed.value=String(bpm);status();
  }
  function release() {
    generation++;starting=false;locked=false;
    clock.stop();
    const current=output;output=null;
    for(const voice of voices) voice.clear();
    editor?.step(-1);status();
    current?.releaseDrums();
  }
  start.addEventListener('click',async()=>{
    if(start.disabled)return;
    const request=++generation;starting=true;status();
    try {
      const acquired=await acquireOutput();
      if(request!==generation)return;
      if(acquired.audioState && acquired.audioState!=='running')await acquired.resumeAudio();
      if(request!==generation)return;
      output=acquired;manuallyStopped=false;configure();clock.start();
    }catch(error){if(request===generation)void onError(error.message);}
    finally {if(request===generation){starting=false;status();}}
  });
  stop.addEventListener('click',()=>{try{manuallyStopped=true;release();void releaseIdle();}catch(error){void onError(error.message);}});
  get('grooveMetronome').addEventListener('change',event=>{grooveMetronome=event.target.checked;save();});
  speed.addEventListener('change',()=>{bpm=tempo(speed.valueAsNumber);speed.value=String(bpm);save();clock.setBpm(bpm);});
  window.addEventListener('tihulu-camera-language',render);render();
  return {
    get active(){return Boolean(output || starting);},harmony,stop(){held.clear();playingSources.clear();release();},
    snapshot,
    restore(raw){
      if(!raw)return;
      locked=false;manuallyStopped=false;settings=normalizeParts(raw,SEQUENCE_PATTERNS);bpm=tempo(raw.bpm);
      grooveMetronome=raw.grooveMetronome===true;save();configure();render();
    },
  };
}
