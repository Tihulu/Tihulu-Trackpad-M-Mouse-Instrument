import {cameraLanguage} from './camera-language.9fc3bfba23bf17990c38eaa9224ca035159b269d.mjs';
import {Sequencer,SEQUENCE_PATTERNS} from './accompaniment-clock.9fc3bfba23bf17990c38eaa9224ca035159b269d.mjs';
import {drumsAtStep,normalizeParts,mountPartControls} from './drum-pattern.9fc3bfba23bf17990c38eaa9224ca035159b269d.mjs';
import {performanceTimers} from './performance-timers.9fc3bfba23bf17990c38eaa9224ca035159b269d.mjs';

const preference='tihulu.handStudio.accompaniment.v1';
const names=['accompaniment:arp','accompaniment:bass'];
const tempo = n => Number.isFinite(n) ? Math.max(30,Math.min(300,Math.round(n))) : 110;
export function mountCameraAccompaniment({element,acquireOutput,releaseIdle,onError}) {
  let saved;
  try {saved=JSON.parse(localStorage.getItem(preference));} catch {}
  let settings=normalizeParts(saved,SEQUENCE_PATTERNS), bpm=tempo(saved?.bpm);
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
      deliver(()=>{for(const hit of drumsAtStep(settings.drums,step))output?.drumHit(hit);});
      editor?.step(step);
    },
  });
  function publishChord(){clock.setChord(0,[...held.values()].at(-1)||[]);}
  function harmony(source,notes) {
    const previous=held.get(source)||[];
    if (previous.length!==notes.length || previous.some((n,i)=>n!==notes[i])) {
      held.delete(source);
      if(notes.length)held.set(source,[...notes]);
      publishChord();
    }
    return output && !settings.dry ? [] : notes;
  }
  function configure(){
    clock.setBpm(bpm);
    for(const [lane,part,key] of [[0,'synth','arp'],[1,'bass','bass']])
      clock.configure(lane,{part,pattern:settings[key],enabled:settings[key]!=='off',source:0,follow:true});
    clock.setGridEnabled(settings.drums.enabled);
  }
  function save(){try{localStorage.setItem(preference,JSON.stringify({...settings,bpm}));}catch{}}
  function status(){
    start.disabled=Boolean(output || starting || !partsEnabled());
    stop.disabled=!output && !starting;
    get('accompanimentState').textContent=starting?say('Opening output…','Çıkış açılıyor…'):
      output?say('Playing · arpeggiator and bass follow the held notes.','Çalıyor · arpej ve bas basılı notaları izler.'):
      say('Choose a part and start. Drums loop on MIDI channel 10.','Bir eşlik seçip başlat. Davul MIDI kanal 10’da döner.');
  }
  function render(){
    get('accompanimentTitle').textContent=say('Accompaniment','Eşlik');
    get('accompanimentTempo').textContent=say('Tempo (BPM)','Tempo (BPM)');
    start.textContent=say('Start accompaniment','Eşliği başlat');stop.textContent=say('Stop accompaniment','Eşliği durdur');
    editor=mountPartControls(fields,{value:settings,patterns:SEQUENCE_PATTERNS,lang:cameraLanguage,onChange:value=>{
      settings=value;save();configure();status();
    }});speed.value=String(bpm);status();
  }
  function release() {
    generation++;starting=false;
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
      output=acquired;configure();publishChord();clock.start();
    }catch(error){if(request===generation)void onError(error.message);}
    finally {if(request===generation){starting=false;status();}}
  });
  stop.addEventListener('click',()=>{try{release();void releaseIdle();}catch(error){void onError(error.message);}});
  speed.addEventListener('change',()=>{bpm=tempo(speed.valueAsNumber);speed.value=String(bpm);save();clock.setBpm(bpm);});
  window.addEventListener('tihulu-camera-language',render);render();
  return {
    get active(){return Boolean(output || starting);},harmony,stop(){held.clear();release();},
    snapshot(){return {...normalizeParts(settings,SEQUENCE_PATTERNS),bpm};},
    restore(raw){
      if(!raw)return;
      settings=normalizeParts(raw,SEQUENCE_PATTERNS);bpm=tempo(raw.bpm);save();configure();render();
    },
  };
}
