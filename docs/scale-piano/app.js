// SPDX-License-Identifier: AGPL-3.0-or-later
import {studioEnabled,installStudioSwitch,hasRecording,warmRange} from '../shared/studio-bank.mjs';
import {createMidiPanel,mountMidiPanel} from '../mobile-studio/midi-panel.js';
import {normalizeNoteRange,noteInRange} from '../mobile-studio/note-range.js';
import {ProgramProfiles,profilesFromHost,selectInstrumentProfile} from '../mobile-studio/instrument-profiles.js';
import {mountPitchCheck} from '../shared/pitch-check.js';
import {releaseOnStudioBlur} from '../shared/performance-embed.js';
import {WORLD_SCALES, getScale, scaleLabel, groupLabel} from '../shared/world-scales.js';
import {keyboardMap, resolveKey, editKey, isKey, familyOf, cleanEdits, physicalKeyRange, scaleTriads} from './tuning.js';
import {PianoEngine, CHORD_PRESETS, PIANO_PRESETS, PIANO_GROUPS, parseMIDI} from './engine.js';
import {SONG_REPERTOIRE, songTempoLabel} from '../camera/song-repertoire.mjs';
import {songRhythm} from '../camera/song-rhythm.mjs';
import {mountSongSets} from '../camera/song-sets.mjs';
import {adaptSongKey,normalizeSongKey,isOriginalSongKey} from '../camera/song-key.mjs';
import {mountSongKey,songKeyCaption} from '../camera/song-key-control.mjs';
import {mountCustomSets} from '../camera/custom-sets.mjs';
import {matchesSongSearch} from '../shared/song-search.mjs';
import {mountSongImport, readImportedSongs} from '../shared/song-import.mjs';

import {DRUM_KIT_PRESETS, DRUM_KIT_TONES, DRUMS} from '../mobile-studio/drum-kits.js';
import {SoundEngine} from '../mobile-studio/audio.js';

const $ = id => document.getElementById(id);
const strings = {
  chordInstrument:['Chord pad sound','Akor pad sesi'],followKeys:['Follow keyboard','Klavyeyle aynı'],
  chordTextures:['Chord textures','Akor tınıları'],drumLibrary:['Drum pads','Davul padleri'],
  drumLayout:['Kit layout','Davul seti'],drumTone:['Drum sound','Davul tınısı'],
  drumLocal:['Choose a layout, then try a different tone with the same pads.','Bir set seç, ardından aynı padlerle farklı bir davul tınısı dene.'],
  drumMidi:['Percussion uses MIDI channel 10. Your receiving instrument sets the sound.','Perküsyon MIDI kanal 10 kullanır. MIDI sesini alıcı enstrüman belirler.'],
  panic:['All notes off','Tüm sesleri kes'],intro:['Play and tune individual keys, or lock the keyboard to a scale.','Tuşları ayrı ayrı akort et veya klavyeyi seçtiğin diziye kilitle.'],
  findSound:['Find a sound','Ses ara'],searchAllSounds:['Search all sounds','Tüm seslerde ara'],
  noMatchingSounds:['No matching sounds.','Eşleşen ses bulunamadı.'],closeFinder:['Close','Kapat'],
  favorites:['Favorites','Favoriler'],emptyFavorites:['No favorites yet. Use the star beside a sound.','Henüz favori yok. Sesin yanındaki yıldıza dokun.'],
  previewSound:['Preview','Dinle'],stopPreview:['Stop preview','Dinlemeyi durdur'],
  previewUnavailable:['Preview unavailable.','Önizleme kullanılamıyor.'],
  addFavorite:['Add to favorites','Favorilere ekle'],removeFavorite:['Remove from favorites','Favorilerden çıkar'],
  sound:['Built-in sound','Dahili ses'],soundBank:['Sound bank','Ses bankası'],allSounds:['All sounds','Tüm sesler'],
  modeled:['Instrument model','Enstrüman modeli'],recorded:['Recorded instrument','Kayıtlı enstrüman'],
  decaying:['Naturally fades while a key is held.','Tuş basılı kalsa da doğal olarak söner.'],
  continuous:['Sustains while a key is held.','Tuş basılıyken ses devam eder.'],
  receiverSound:['Choose the MIDI destination’s sound in that instrument.','MIDI hedefinin sesini o enstrümanda seç.'],
  midiSound:['Your MIDI instrument supplies the sound. Choose built-in sound or both to play this bank.','Sesi MIDI enstrümanın üretir. Bu bankayı çalmak için dahili ses veya iki çıkışı birlikte seç.'],
  keyboard:['Keyboard','Klavye'], inScale:['Scale note','Dizi sesi'],muted:['Locked key','Kilitli tuş'],
  edit:['Edit a key','Tuş düzenle'],done:['Finish editing','Çalıma dön'],tuneKey:['Key tuning','Tuş akordu'],
  glide:['Glide','Kayma'],glideAuto:['Auto · microtonal','Otomatik · mikrotonal'],glideOff:['Off','Kapalı'],
  editorHelp:['Select a piano key, including a locked one, to edit its tuning.','Akordunu düzenlemek için piyanodan bir tuş seç. Kilitli tuşları da seçebilirsin.'],
  whichKey:['Physical key','Fiziksel tuş'],scope:['Apply to','Uygulama alanı'],only:['Only this key','Yalnız bu tuş'],
  every:['Same degree in all octaves','Her oktavdaki aynı derece'],offset:['Offset from anchor (¢)','Referans notaya göre sent (¢)'],
  enableKey:['Allow this key to sound','Bu tuş çalınabilsin'],apply:['Apply tuning','Akordu uygula'],restore:['Restore key','Tuşu geri yükle'],
  scales:['Scale library','Dizi kütüphanesi'],lock:['Scale lock','Dizi kilidi'],world:['World','Dünya'],jazz:['Jazz','Caz'],classical:['Classical','Klasik'],
  scale:['Scale / makam','Dizi / makam'],tradition:['Tradition','Gelenek'],tonic:['Tonic','Karar sesi'],performance:['Performance','Çalım'],
  sustain:['Sustain','Sustain'],bend:['Pitch bend','Perde bükme'],expression:['Expression','İfade'],vibrato:['Vibrato','Vibrato'],
  routing:['Sound & MIDI','Ses ve MIDI'],connect:['Connect MIDI','MIDI bağla'],refresh:['Refresh MIDI','MIDI’yi yenile'],route:['Play through','Çıkış'],
  internal:['Built-in sound','Dahili ses'],both:['Built-in sound + MIDI','Dahili ses + MIDI'],midi:['MIDI only','Yalnız MIDI'],input:['Keyboard input','Klavye girişi'],output:['MIDI destination','MIDI hedefi'],
  local:['Tuning edits are saved on this device.','Tuş akortları bu cihazda saklanır.'],credits:['Kanun recording credits','Kanun kayıt kaynağı'],
  noIn:['On-screen keyboard','Ekran klavyesi'],noOut:['Select a MIDI destination','MIDI hedefi seç'],
  port:['Connect MIDI to choose a physical keyboard or DAW destination.','Fiziksel klavyeyi veya DAW hedefini seçmek için MIDI bağla.'],
  midiTuning:['MIDI tuning','MIDI akordu'],poly:['Per-note chords (MPE)','Nota başına akor (MPE)'],melody:['Single-channel melody (CH 1)','Tek kanallı melodi (Kanal 1)'],
  routeInfo:['For chords, route all note channels to one DAW instrument. Enable MPE with master channel 1 and a per-note bend range of ±12 semitones. In Logic Pro, use MIDI Mono Mode with common channel 1 and set Mono Mode Bend Range to 12.','Akorlar için tüm nota kanallarını DAW’da aynı enstrümana yönlendir. MPE’yi ana kanal 1 ve nota başına ±12 yarım ses bend aralığıyla aç. Logic Pro’da MIDI Mono Mode’u ortak kanal 1 ile aç ve Mono Mode Bend Range değerini 12 yap.'],
  melodyInfo:['Each key keeps its tuning on channel 1. The last held key plays. Select your MIDI destination as the track input in your DAW and set the instrument’s ordinary pitch bend range to ±2 semitones.','Her tuş kendi akorduyla kanal 1’de çalar. Basılı tuşlardan en son bastığın duyulur. DAW izinin girişinde MIDI hedefini seç ve enstrümanın normal pitch bend aralığını ±2 yarım ses yap.'],
  unsupported:['Web MIDI is unavailable in this browser. The built-in instruments work without MIDI.','Bu tarayıcı Web MIDI sunmuyor. Dahili enstrümanlar MIDI olmadan çalışır.'],
  denied:['MIDI access was not granted. Allow MIDI in the browser’s site permissions and reconnect.','MIDI izni alınamadı. Tarayıcının site izinlerinden MIDI’ye izin verip yeniden bağlan.'],
  inputFail:['The MIDI input could not open. Reconnect the keyboard and refresh MIDI.','MIDI girişi açılamadı. Klavyeyi bağlayıp MIDI’yi yenile.'],
  dense:['Consecutive physical keys advance one scale degree.','Ardışık fiziksel tuşlar birer dizi derecesi ilerler.'],
  finite:['This non-repeating reference starts at the tonic and ends at its last documented degree.','Bu referans, karar sesinden belgelenmiş son dereceye kadar uzanır ve oktavlarda tekrarlanmaz.'],
  lockOn:['Unassigned keys are muted unless you unlock them.','Atanmamış tuşları tek tek açana kadar sesleri kapalıdır.'],
  lockOff:['Unassigned keys play their ordinary pitches.','Atanmamış tuşlar normal perdelerinden çalar.'],
  anchor:['Anchor','Referans'],catalogue:['Catalogue','Katalog'],outside:['Outside the scale','Dizi dışında'],saved:['Tuning applied.','Akort uygulandı.'],
  reset:['Key settings restored.','Tuş ayarları geri yüklendi.'],limits:['Enter a tuning within ±1200 cents and MIDI notes 0–127.','±1200 sent ve MIDI 0–127 aralığında bir akort gir.'],
  prev:['Previous octave','Önceki oktav'],next:['Next octave','Sonraki oktav'],notSaved:['Local storage unavailable. Edits apply to this session.','Yerel kayıt açılamadı. Düzenlemeler bu oturum için geçerli.'],
  songLibrary:['Song presets','Şarkı presetleri'],searchSongs:['Search songs','Şarkı ara'],close:['Close','Kapat'],
  collection:['Collection','Koleksiyon'],allSongs:['All songs','Tüm eserler'],importedSongs:['Imported songs','İçe aktarılan eserler'],
  popular:['Rock / synth / electronic','Rock / synth / elektronik'],experimental:['Experimental','Deneysel'],
  allScales:['All scales','Tüm diziler'],songChoice:['Song or chord bank','Şarkı veya akor bankası'],
  chooseSong:['Choose a song','Bir eser seç'],loadSong:['Load song','Eseri yükle'],clearSong:['Back to free play','Serbest çalıma dön'],
  captureKeys:['While recording, hold the keys together. Releasing the first key adds the chord with its tuning.','Kayıt açıkken tuşlara birlikte bas. İlk tuşu bıraktığında akor kendi akorduyla eklenir.'],
  songPadHelp:['Hold a chord pad to play its individual note tunings.','Her notanın kendi akorduyla çalması için akor padini basılı tut.'],
  songPalette:['Preset pads','Hazır padler'],songOrder:['Song order','Şarkı sırası'],
  beat:['beat','vuruş'],beats:['beats','vuruş'],
  songPads:['Song chord pads','Eserin akor padleri'],results:['results','sonuç'],noSongs:['No matching songs.','Eşleşen eser bulunamadı.'],
  tempoSource:['Tempo source','Tempo kaynağı'],
};
const storeKey='tihulu-scale-piano-v1';
let saved;
try {saved=JSON.parse(localStorage.getItem(storeKey)) || {};} catch {saved={};}
const state={noteRange:normalizeNoteRange(saved.noteRange) ?? null,lang:saved.lang==='tr'?'tr':'en',scale:getScale(saved.scale)?.id || 'tr.rast',
  tonic:isKey(saved.tonic)?saved.tonic:55,octave:Number.isInteger(saved.octave)?Math.max(-1,Math.min(9,saved.octave)):3,
  lock:saved.lock!==false, mode:['internal','both','midi'].includes(saved.mode)?saved.mode:'internal',
  midiTuning:saved.midiTuning==='melody'?'melody':'poly',
  keyGlide:['0','20','36','60','100','160'].includes(saved.keyGlide)?saved.keyGlide:'auto',
  chordInstrument:CHORD_PRESETS.some(p=>p.id===saved.chordInstrument)?saved.chordInstrument:'',
  drumLayout:DRUM_KIT_PRESETS.some(p=>p.id===saved.drumLayout)?saved.drumLayout:'classic',
  drumTone:DRUM_KIT_TONES.some(p=>p.id===saved.drumTone)?saved.drumTone:'studio',
  preset:PIANO_PRESETS.some(p=>p.id===saved.preset)?saved.preset:'grand-piano',
  favoriteSounds:PIANO_PRESETS.filter(p=>Array.isArray(saved.favoriteSounds) && saved.favoriteSounds.includes(p.id)).map(p=>p.id),
  soundBank:PIANO_GROUPS.some(g=>g.id===saved.soundBank)?saved.soundBank:'all',
  inputId:typeof saved.inputId==='string'?saved.inputId:'',outputId:typeof saved.outputId==='string'?saved.outputId:'',
  songId:typeof saved.songId==='string'?saved.songId:'',
  factorySongTuningVersion:1,
  profiles:Object.create(null)};
if(state.soundBank!=='all' && !PIANO_PRESETS.some(p=>p.id===state.preset && p.group===state.soundBank))state.soundBank='all';
for(const [key,v] of Object.entries(saved.profiles ?? {})) {
  const [id,num]=key.split('@');if(getScale(id) && isKey(Number(num)))state.profiles[key]=cleanEdits(v);
}
// Older factory Ayrılıq sessions selected the 12-TET comparison. Keep the
// restored keyboard and current factory pads on the same score tuning. Manual
// tuning profiles remain saved under their original scale/tonic keys.
const migrateAyriliq = !(Number(saved.factorySongTuningVersion)>=1) &&
  state.songId==='ayriliq' && state.scale==='az.bayati-shiraz';
if(migrateAyriliq)state.scale='az.ayriliq-symbtr53';
let midiPanel=null;const panelPrograms=new ProgramProfiles();
let displayLanguage=state.lang;
const say=(en,tr)=>displayLanguage==='tr'?tr:en;
const t=id=>say(...strings[id]);
function save(){try{localStorage.setItem(storeKey,JSON.stringify(state));}catch{$('status').textContent=t('notSaved');}}
const names=['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'];
const name=key=>names[key%12]+(Math.floor(key/12)-1);
const signed=n=>(n<-.000001?'−':n>.000001?'+':'')+Math.abs(n).toLocaleString(displayLanguage,{maximumFractionDigits:3})+' ¢';
const codes=['KeyA','KeyW','KeyS','KeyE','KeyD','KeyF','KeyT','KeyG','KeyY','KeyH','KeyU','KeyJ','KeyK','KeyO','KeyL','KeyP','Semicolon'];
let map=keyboardMap(getScale(state.scale),state.tonic), editing=false,selected=state.tonic;
let access=null,currentInput=null,openingInput=0,requesting=null;
const keyOwners=new Map(), localPresses=new Map();
const songPresses=new Map();
const percussion=new SoundEngine({playerCount:1});
const hits=new Map();
let drumGeneration=0;
const drumsById=new Map(DRUMS.map(d=>[d.id,d]));
const songs=()=>[...SONG_REPERTOIRE,...readImportedSongs()];
const restoredSong=songs().find(song=>song.id===state.songId);
// The legacy factory migration predates selectable song keys. A leftover key
// from that old comparison must not undo the migrated score tuning; current
// sessions carry the version marker and retain deliberate scale selections.
let activeSong=restoredSong?adaptSongKey(restoredSong,migrateAyriliq?undefined:saved.songKey):null, songAudition=0;
if(activeSong){
  state.songKey=normalizeSongKey(restoredSong,activeSong.songKey);
  state.scale=activeSong.scaleId;state.tonic=activeSong.tonicMidi;
  map=keyboardMap(getScale(state.scale),state.tonic);selected=state.tonic;
}else state.songId='';
let songSets=null;
const autoSongOwner='song:auto';
const customOwner='piano-set:';
let customSets=null, capturePending=false;
const short=window.matchMedia('(max-width:480px)');
const statusTR = {
  'Audio could not start.':'Ses başlatılamadı.',
  'MIDI output unavailable.':'MIDI çıkışına ulaşılamadı.',
  'All MIDI voice channels are in use.':'Ayrılan MIDI ses kanallarının tümü kullanımda.',
  'Kanun samples could not load. Select modeled Kanun or retry.':'Kanun kayıtları yüklenemedi. Tekrar dene veya modellenmiş Kanun sesini seç.'
};
const engine=new PianoEngine({onStatus:msg=>{$('status').textContent=say(msg,statusTR[msg]||msg);},onChange:()=>paintPerformance()});
const pitchCheck=mountPitchCheck($('midi-pitch-check'),{
  route:()=>engine.mode!=='internal' && engine.output ? {port:engine.output,channel:engine.melodyOutput?1:2,range:engine.receiverRange} : null,
  language:()=>displayLanguage,
  before:()=>{
    if(engine.activeCount || engine.controls.sustain>=64)return false;
    // Use the same receiver sensitivity setup as a played USB or screen key.
    return engine.sendBendRange(engine.melodyOutput?1:2);
  },
});
const profile=()=>state.profiles[state.scale+'@'+state.tonic] ?? {};
const noteData=k=>resolveKey(map,k,state.lock,profile());
const family=()=>familyOf(map.scale);
const base=()=>12*(state.octave+1);
function options(el,pairs,value) {
  el.replaceChildren(...pairs.map(([val,label])=>new Option(label,String(val))));
  el.value=String(value);
}
function stopDrums(){
  drumGeneration++;
  for(const finish of [...hits.values()])finish();
  percussion.panic();
}
function paintDrums() {
  options($('drumLayout'),DRUM_KIT_PRESETS.map(p=>[p.id,p.name[displayLanguage]]),state.drumLayout);
  options($('drumTone'),DRUM_KIT_TONES.map(p=>[p.id,p.name[displayLanguage]]),state.drumTone);
  const layout=DRUM_KIT_PRESETS.find(p=>p.id===state.drumLayout);
  $('drumPads').setAttribute('aria-label',t('drumLibrary'));
  $('drumPads').replaceChildren(...[...layout.voices,...layout.extras].map(id=>{
    const drum=drumsById.get(id), button=document.createElement('button');
    button.type='button';button.dataset.hit=id;
    button.style.setProperty('--hit',drum.color);
    button.textContent=say(drum.name,drum.tr);
    return button;
  }));
}
function hitDrum(id) {
  const drum=drumsById.get(id);if(!drum)return;
  pitchCheck.stop();
  if(state.mode!=='internal' && engine.output){
    const port=engine.output,n=drum.note;
    hits.get(n)?.();
    if(engine.flushDebt() && engine.send([0x99,n,104],port)){
      const finish=()=>{
        clearTimeout(timer);hits.delete(n);
        if(!engine.send([0x89,n,0],port))engine.remember(10,port);
      };
      const timer=setTimeout(finish,85);
      hits.set(n,finish);
    }
  }
  if(state.mode==='midi')return;
  const generation=drumGeneration,tone=state.drumTone;
  const play=()=>percussion.playDrum(id,104,0,null,tone);
  if(percussion.ready)play();
  else void percussion.start().then(ok=>{
    if(generation!==drumGeneration)return;
    if(ok)play();else $('status').textContent=say('Audio could not start.',statusTR['Audio could not start.']);
  });
}
$('drumLayout').onchange=e=>{
  const kit=DRUM_KIT_PRESETS.find(p=>p.id===e.target.value);
  if(!kit)return;
  stopDrums();state.drumLayout=kit.id;state.drumTone=kit.kit;paintDrums();save();
};
$('drumTone').onchange=e=>{state.drumTone=e.target.value;save();};
$('drumLibrary').ontoggle=()=>{if(!$('drumLibrary').open)stopDrums();};
$('drumPads').onpointerdown=e=>{
  const button=e.target.closest('[data-hit]');
  if(!button||e.button!==0)return;
  e.preventDefault();hitDrum(button.dataset.hit);
};
// A touch can emit a zero-detail click after its pointerdown attack. Only
// keyboard and assistive clicks need to start a note without a pointer.
const clickWithoutPointer=e=>e.detail===0 && !e.pointerType && !e.sourceCapabilities?.firesTouchEvents;
$('drumPads').onclick=e=>{if(clickWithoutPointer(e))hitDrum(e.target.closest('[data-hit]')?.dataset.hit);};
function abortNotes(){
  songSets?.stop();
  capturePending=false;customSets?.stop();
  stopDrums();
  midiPanel?.reset();pitchCheck.stop();localPresses.clear();keyOwners.clear();songPresses.clear();engine.panic();
}
function applyRoute(){
  abortNotes();
  const port=access?.outputs.get(state.outputId);
  engine.configure({mode:state.mode,midiTuning:state.midiTuning,preset:state.preset,output:port?.state==='connected'?port:null});
  paintRoute();
}
function paintRoute(){
  midiPanel?.refresh();
  paintSound();
  $('tuningField').hidden=state.mode==='internal';$('midiTuning').value=state.midiTuning;
  $('mode').value=state.mode;$('connect').textContent=t(access?'refresh':'connect');
  let text=access?'':t('port');
  if(state.mode!=='internal') {
    if(!engine.output)text+=' '+t('noOut')+'.';
    text+=' '+t(state.midiTuning==='melody'?'melodyInfo':'routeInfo');
  }
  $('routeHint').textContent=text.trim();pitchCheck.refresh();
}
let refreshStudio;
function recordedPatch(sound){
  return sound.kind==='sample' || (studioEnabled() && sound.id!=='kanun' && hasRecording(sound.id));
}
function paintSound(){
  refreshStudio?.();
  const sound=PIANO_PRESETS.find(p=>p.id===state.preset);
  const local=state.mode!=='midi';
  $('chordInstrument').disabled=!local;
  $('drumTone').disabled=!local;
  $('drumInfo').textContent=t(state.mode==='internal'?'drumLocal':'drumMidi');
  $('preset').disabled=!local;$('soundBank').disabled=!local;$('openSoundFinder').disabled=!local;
  if(!local && soundFinder.open)soundFinder.close();
  if(!local){$('soundInfo').textContent=t('midiSound');return;}
  const kind=t(recordedPatch(sound)?'recorded':'modeled');
  const behavior=t(sound.kind==='sample' || sound.naturalDecay>0 ? 'decaying':'continuous');
  $('soundInfo').textContent=kind+' · '+behavior+(state.mode==='both'?' '+t('receiverSound'):'');
}
function buildSoundChoices(){
  options($('soundBank'),[['all',t('allSounds')+' · '+PIANO_PRESETS.length],...PIANO_GROUPS.map(g=>
    [g.id,g.name[displayLanguage]+' · '+PIANO_PRESETS.filter(p=>p.group===g.id).length])],state.soundBank);
  const groups=PIANO_GROUPS.filter(g=>state.soundBank==='all' || g.id===state.soundBank).map(g=>{
    const opt=document.createElement('optgroup');opt.label=g.name[displayLanguage];
    for(const sound of PIANO_PRESETS.filter(p=>p.group===g.id))opt.append(new Option(sound.name[displayLanguage],sound.id));
    return opt;
  });
  const chordGroups=[{id:'chord-colors',name:{[displayLanguage]:t('chordTextures')}},...PIANO_GROUPS].map(g=>{
    const opt=document.createElement('optgroup');opt.label=g.name[displayLanguage];
    for(const sound of CHORD_PRESETS.filter(p=>p.group===g.id))opt.append(new Option(sound.name[displayLanguage],sound.id));
    return opt;
  });
  $('chordInstrument').replaceChildren(new Option(t('followKeys'),''),...chordGroups);
  $('chordInstrument').value=state.chordInstrument;
  $('preset').replaceChildren(...groups);$('preset').value=state.preset;paintSound();
}
function chooseSound(id){
  if(!PIANO_PRESETS.some(p=>p.id===id) || id===state.preset)return;
  abortNotes();state.preset=id;engine.configure({preset:id});
  if(state.mode!=='midi')void engine.startAudio();
  paintSound();midiPanel?.refresh();save();
}
// Search both language labels and common keyboard spellings in every bank.
// Only the name button commits a change. Auditions do not retune the keyboard.
const soundFinder=$('soundFinder'), soundResults=$('soundResults');
const foldSound=text=>text.normalize('NFKD').toLowerCase().replace(/\p{M}/gu,'')
  .replaceAll('ı','i').replace(/[^a-z0-9]+/g,' ').trim();
const soundGroups=new Map(PIANO_GROUPS.map(group=>[group.id,group]));
const soundEntries=PIANO_GROUPS.flatMap(group=>PIANO_PRESETS.filter(sound=>sound.group===group.id));
let favoriteFilter=false;
let previewButton=null, previewTicket=0;
function previewState(button,playing){
  const sound=PIANO_PRESETS.find(s=>s.id===button.dataset.preview);
  const label=t(playing?'stopPreview':'previewSound')+' · '+sound.name[displayLanguage];
  button.setAttribute('aria-label',label);button.title=label;
  button.textContent=playing?'■':'▶\uFE0E';
  button.setAttribute('aria-pressed',String(playing));
}
function stopFinderPreview(){
  previewTicket++;previewButton=null;engine.stopPreview();
}
function markFavorite(button,sound){
  const active=state.favoriteSounds.includes(sound.id);
  const label=t(active?'removeFavorite':'addFavorite')+' · '+sound.name[displayLanguage];
  button.setAttribute('aria-pressed',String(active));button.title=label;
  button.setAttribute('aria-label',label);button.textContent=active?'★':'☆';
}
function renderSounds(){
  stopFinderPreview();
  const query=$('soundSearch').value.trim();
  const words=foldSound(query).split(' ').filter(Boolean);
  const visible=new Map(Array.from($('preset').options,o=>[o.value,o.textContent]));
  const texts=name=>Object.values(name).join(' ');
  const matches=soundEntries.filter(sound=>{
    if(favoriteFilter&&!state.favoriteSounds.includes(sound.id))return false;
    const group=soundGroups.get(sound.group);
    const index=foldSound([texts(sound.name),sound.id,texts(group.name),visible.get(sound.id),
      ...[sound.name.en,group.name.en].map(name=>window.tihuluScaleSoundLabel?.(name)),
      recordedPatch(sound)?'recorded kayıt':'model modeled'].join(' '));
    return (!query || words.length>0) && words.every(word=>index.includes(word));
  });
  $('favoriteFilter').setAttribute('aria-pressed',String(favoriteFilter));
  $('soundCount').textContent=matches.length?String(matches.length)+' / '+PIANO_PRESETS.length:
    t(favoriteFilter&&!state.favoriteSounds.length?'emptyFavorites':'noMatchingSounds');
  const nodes=document.createDocumentFragment();
  for(const sound of matches){
    const row=document.createElement('div');row.className='sound-item';
    const preview=document.createElement('button');preview.type='button';
    preview.dataset.preview=sound.id;previewState(preview,false);
    const choice=document.createElement('button');choice.type='button';choice.className='sound-choice';
    choice.dataset.sound=sound.id;choice.setAttribute('aria-pressed',String(sound.id===state.preset));
    const label=document.createElement('strong');label.textContent=sound.name[displayLanguage];
    const detail=document.createElement('small');detail.textContent=soundGroups.get(sound.group).name[displayLanguage];
    choice.append(label,detail);
    const star=document.createElement('button');star.type='button';star.dataset.favorite=sound.id;markFavorite(star,sound);
    row.append(preview,choice,star);nodes.append(row);
  }
  soundResults.replaceChildren(nodes);soundResults.scrollTop=0;
}
$('openSoundFinder').onclick=()=>{
  if(state.mode==='midi')return;
  $('soundSearch').value='';favoriteFilter=false;renderSounds();soundFinder.showModal();$('soundSearch').focus();
};
$('closeSoundFinder').onclick=()=>soundFinder.close();
soundFinder.onclose=stopFinderPreview;
$('soundSearch').oninput=renderSounds;
$('soundSearch').onkeydown=event=>{
  if(event.key==='Enter'&&!event.isComposing){
    event.preventDefault();soundResults.querySelector('[data-sound]')?.click();
  }else if(event.key==='ArrowDown'){
    event.preventDefault();soundResults.querySelector('[data-sound]')?.focus();
  }
};
$('favoriteFilter').onclick=()=>{favoriteFilter=!favoriteFilter;renderSounds();};
soundResults.onclick=async event=>{
  const button=event.target.closest('button');
  if(!button || state.mode==='midi' || !soundFinder.open)return;
  const {sound:id,preview,favorite}=button.dataset;
  if(preview){
    const alreadyPlaying=previewButton===button;
    stopFinderPreview();
    if(alreadyPlaying)return;
    const request=++previewTicket;previewButton=button;previewState(button,true);
    // Keep the selected tonic's pitch class in a useful listening register.
    const patch=PIANO_PRESETS.find(p=>p.id===preview);
    const bass=patch.group==='bass'||['studio-current','studio-tide'].includes(patch.id);
    const tonic=(bass?36:60)+state.tonic%12;
    const ok=await engine.previewSound(preview,tonic,()=>{
      previewState(button,false);
      if(previewButton===button)previewButton=null;
    });
    if(!ok && soundFinder.open && button.isConnected && request===previewTicket){
      $('soundCount').textContent=t('previewUnavailable');
    }
    return;
  }
  if(favorite){
    const list=state.favoriteSounds,at=list.indexOf(favorite);
    if(at<0)list.push(favorite);else list.splice(at,1);
    save();markFavorite(button,PIANO_PRESETS.find(p=>p.id===favorite));
    if(favoriteFilter){renderSounds();$('favoriteFilter').focus();}
    return;
  }
  const sound=PIANO_PRESETS.find(p=>p.id===id);
  if(!sound)return;
  stopFinderPreview();
  if(state.soundBank!=='all')state.soundBank=sound.group;
  chooseSound(sound.id);buildSoundChoices();save();soundFinder.close();
};
window.addEventListener('blur',stopFinderPreview);
document.addEventListener('visibilitychange',()=>{if(document.hidden)stopFinderPreview();});
function paintScale(){
  const list=WORLD_SCALES.filter(s=>familyOf(s)===family()), group=map.scale.group;
  for(const b of document.querySelectorAll('[data-family]'))b.setAttribute('aria-pressed',String(b.dataset.family===family()));
  $('groupField').hidden=family()!=='world';
  options($('group'),[...new Set(list.map(s=>s.group))].map(g=>[g,groupLabel(g,displayLanguage)]),group);
  options($('scale'),list.filter(s=>s.group===group).map(s=>[s.id,scaleLabel(s,displayLanguage)]),state.scale);
  options($('tonic'),Array.from({length:128},(_,i)=>[i,name(i)]),state.tonic);
  $('familyName').textContent=t(family())+' / '+(family()==='world'?groupLabel(group,displayLanguage):name(state.tonic));
  $('scaleTitle').textContent=scaleLabel(map.scale,displayLanguage)+' · '+name(state.tonic);$('lock').checked=state.lock;
  const hint=map.period===null?t('finite'):!map.chromatic?t('dense'):'';
  $('mapHint').textContent=(hint+' '+t(state.lock?'lockOn':'lockOff')).trim();
}
let firstKey;
const visiblePitches=new Map();
const pitchIndex=pitch=>Math.round(pitch*1e6);
const padKey=voice=>visiblePitches.get(pitchIndex(voice.pitch)) ?? voice.note;
function buildKeys(){
  const bounds=physicalKeyRange(map,state.lock,profile(),state.noteRange);
  const start=bounds?.low ?? base(),end=bounds?.high ?? Math.min(127,start+(short.matches?12:24));
  firstKey=start;
  const keys=Array.from({length:end-start+1},(_,i)=>i+start);
  const black=n=>[1,3,6,8,10].includes(n%12);
  // Include both outer half-widths even if the only key is black.
  const whiteCount=keys.filter(n=>!black(n)).length;
  let white=black(start) ? .32 : 0;
  const unit=100/(whiteCount+white+(black(end) ? .32 : 0));
  $('keys').style.minWidth=state.noteRange ? Math.max(360,whiteCount*30)+'px' : '';
  $('keys').replaceChildren(...keys.map(k=>{
    const b=document.createElement('button'), dark=black(k);
    b.type='button';b.className='key '+(dark?'black':'white');b.dataset.note=String(k);
    b.style.left=((dark?white-.32:white)*unit)+'%';b.style.width=((dark?.64:1)*unit)+'%';
    if(!dark)white++;
    const dot=document.createElement('i'),shortcut=document.createElement('small'),label=document.createElement('span');
    dot.setAttribute('aria-hidden','true');shortcut.textContent=codes[k-start]?.replace('Key','').replace('Semicolon',';') ?? '';
    label.textContent=name(k);b.append(dot,shortcut,label);
    b.addEventListener('click',e=>{if(e.detail===0 && editing)selectKey(k);});
    return b;
  }));
  $('octRange').textContent=name(start)+' – '+name(end);
  $('octDown').disabled=Boolean(state.noteRange)||state.octave<=-1;$('octUp').disabled=Boolean(state.noteRange)||state.octave>=9;
  if(!activeSong)customSets?.refresh();
  decorateKeys();paintPerformance();
}
function decorateKeys(){
  visiblePitches.clear();
  for(const b of $('keys').children){
    const k=Number(b.dataset.note),v={...noteData(k)};v.enabled &&= noteInRange(v.pitch,state.noteRange);
    // Dense and finite scales can put the sounding MIDI note several keys
    // away from its physical key. Pads use the same mapping as the player.
    if(v.enabled && (!visiblePitches.has(pitchIndex(v.pitch)) || k===Math.round(v.pitch)))
      visiblePitches.set(pitchIndex(v.pitch),k);
    b.classList.toggle('muted',!v.enabled);b.classList.toggle('outside',!v.member);
    b.classList.toggle('selected',editing&&k===selected);
    b.setAttribute('aria-disabled',String(!editing&&!v.enabled));
    b.setAttribute('aria-label',name(k)+' · '+(v.enabled?signed(v.cents):t('muted')));
  }
}
function paintPerformance(){
  // A failed MIDI re-attack can retire the finger between pointer events.
  for(const owner of keyOwners.keys())if(!engine.held.has(owner))keyOwners.delete(owner);
  const notes=new Set(keyOwners.values());
  for(const [owner,voice] of engine.held)if(owner.startsWith(customOwner))notes.add(padKey(voice));
  for(const press of songPresses.values())for(const owner of press.voices){
    const voice=engine.held.get(owner);if(voice)notes.add(padKey(voice));
  }
  for(const b of $('keys').children){
    const down=notes.has(Number(b.dataset.note));b.classList.toggle('active',down);b.setAttribute('aria-pressed',String(down));
  }
  // Song pads carry their own tuning and may differ from a manually edited
  // keyboard profile. Report the held voice, not a second keyboard lookup.
  const voice=[...engine.held.values()].at(-1);
  const physical=voice ? (keyOwners.get(voice.owner) ?? padKey(voice)) : null;
  const anchor=voice ? Math.round(voice.pitch) : null;
  $('noteDisplay').textContent=voice ? (physical!==anchor ? name(physical)+' → ' : '')+
    name(anchor)+'  '+signed((voice.pitch-anchor)*100) : '—';
  for(const n of ['pitch','expression','modulation']) {
    const v=engine.controls[n];$(n).value=v;$(n+'Val').textContent=n==='pitch'?engine.wheelSemitones.toFixed(2):v;
  }
  $('sustain').checked=engine.controls.sustain>=64;
  for(const button of $('songPads').children) {
    const active=[...songPresses.values()].some(press=>press.index===Number(button.dataset.songChord)&&press.voices.some(owner=>engine.held.has(owner)));
    button.classList.toggle('active',active);button.setAttribute('aria-pressed',String(active));
  }
}
function selectKey(k){selected=k;$('editKey').value=k;paintEditor();}
function paintEditor(preserveDraft=false){
  $('keyEditor').hidden=!editing;$('editMode').setAttribute('aria-pressed',String(editing));$('editMode').textContent=t(editing?'done':'edit');
  if(editing){
    const v=noteData(selected);$('editKey').value=selected;$('selection').textContent=name(selected);
    $('scope').options[1].disabled=!map.period;if(!map.period)$('scope').value='one';
    $('allowed').checked=v.enabled;if(!preserveDraft)$('cents').value=Number(v.cents.toFixed(6));
    $('editInfo').textContent=t('anchor')+' '+name(v.anchor)+' · '+(v.member?t('catalogue')+' '+signed(v.originalCents):t('outside'));
  }
  decorateKeys();
}
function edit(changes){
  const key=state.scale+'@'+state.tonic;
  editKey(map,selected,state.profiles[key] ??= {keys:{},degrees:{}},$('scope').value,changes);save();paintEditor();
  if(state.noteRange)buildKeys();
  else if(!activeSong)customSets?.refresh();
}
function newMap(id,tonic=state.tonic){
  abortNotes();activeSong=null;state.songId='';state.scale=id;state.tonic=tonic;map=keyboardMap(getScale(id),tonic);selected=tonic;
  delete state.songKey;
  if(!map.scale.octavePeriodic)state.octave=Math.floor(tonic/12)-1;
  save();paintScale();buildKeys();paintEditor();paintSong();
}

const songTitle=song=>displayLanguage==='tr' && song.titleTR?song.titleTR:song.title;
function songDetails(song) {
  return [songKeyCaption(song,displayLanguage),song.meter,
    Number.isFinite(song.bpm)?songTempoLabel(song,displayLanguage):''].filter(Boolean).join(' · ');
}
function songSource(element,song,tempo=false) {
  const source=tempo?song?.tempoSource:song?.source;
  element.hidden=!source?.url;
  if(source?.url){element.href=new URL(source.url,new URL('../camera/',import.meta.url)).href;element.textContent=(tempo?t('tempoSource')+' · ':'')+source.label;}
  else{element.removeAttribute('href');element.textContent='';}
}
function paintSong() {
  $('songPerformance').hidden=!activeSong;
  $('pianoCustom').hidden=Boolean(activeSong);
  const tools=activeSong?$('songPerformance').querySelector('.song-tools'):$('pianoCustomTools');
  const sound=$('chordInstrument').closest('label');
  if(sound.parentElement!==tools)tools.prepend(sound);
  if(!activeSong){
    songSets?.destroy();songSets=null;
    $('songPads').replaceChildren();
    if(customSets)customSets.refresh();
    else customSets=mountCustomSets($('pianoCustomSets'),{
      scope:'scale-piano',language:()=>displayLanguage,
      pads:()=>scaleTriads(map,profile(),base(),state.noteRange).map(keyChord),
      onPlay(chord){
        pitchCheck.stop();
        chord.notes.forEach((pitch,i)=>engine.noteOn(customOwner+i,pitch,96,state.chordInstrument||state.preset));
      },
      onRelease(){
        // The pedal may still be holding unrelated keyboard and USB notes.
        if(engine.controls.sustain>=64)engine.releaseSource(customOwner);
        else for(const id of engine.held.keys())if(id.startsWith(customOwner))engine.noteOff(id);
      }
    });
    return;
  }
  // Keep the free-play arrangement in memory even when device storage is full.
  capturePending=false;
  if(customSets?.playing || customSets?.recording)customSets.stop();
  $('songPalette').setAttribute('aria-pressed',String(!songSets));
  $('songOrder').setAttribute('aria-pressed',String(Boolean(songSets)));
  $('pianoSets').hidden=!songSets;
  songSets?.refresh();
  $('loadedSongTitle').textContent=songTitle(activeSong);
  $('loadedSongDetails').textContent=songDetails(activeSong);
  songSource($('loadedSongSource'),activeSong);
  songSource($('loadedSongTempoSource'),activeSong,true);
  $('songPads').setAttribute('aria-label',t('songPads'));
  paintSongPads(songSets?.chords ?? activeSong.chords);
}
function paintSongPads(chords) {
  $('songPads').replaceChildren();
  for(const [index,chord] of chords.entries()) {
    const button=document.createElement('button');
    button.type='button';button.dataset.songChord=String(index);button.setAttribute('aria-pressed','false');
    const label=document.createElement('strong'),notes=document.createElement('small');
    label.textContent=chord.label;
    notes.textContent=chord.notes.map(note=>name(note.midi)+(note.cents?' '+signed(note.cents):'')).join(' · ');
    button.append(label);
    const beats=songSets?.steps[index]?.[1];
    if(beats) {
      const duration=document.createElement('span');duration.className='song-duration';
      duration.textContent=Number(beats.toFixed(2))+' '+t(beats===1?'beat':'beats');
      button.append(duration);
    }
    button.append(notes);$('songPads').append(button);
  }
  paintPerformance();
}
function releaseSongPads(){
  for(const owner of songPresses.keys())liftSong(owner);
  engine.releaseSource('song:');
}
function switchSongView(ordered){
  if(!activeSong || ordered===Boolean(songSets))return;
  songSets?.destroy();songSets=null;
  releaseSongPads();
  if(ordered){
    songSets=mountSongSets($('pianoSets'),{
      song:activeSong,scope:'scale-piano',size:5,language:()=>displayLanguage,
      onPage(chords){releaseSongPads();paintSongPads(chords);},
      onPlay(index){pressSong(autoSongOwner,index);},
      onRelease(){
        liftSong(autoSongOwner);
        if(engine.controls.sustain>=64)engine.releaseSource(autoSongOwner+':');
      }
    });
  }
  paintSong();
}
$('songPalette').onclick=()=>switchSongView(false);
$('songOrder').onclick=()=>switchSongView(true);
function pressSong(owner,index) {
  const chord=(songSets?.chords ?? activeSong?.chords)?.[index];
  if(!chord || songPresses.has(owner))return;
  if(owner!==autoSongOwner)songSets?.hit(index);
  pitchCheck.stop();
  const press={index,voices:[]};songPresses.set(owner,press);
  for(const [voice,note] of chord.notes.entries()) {
    const id=owner+':'+voice;
    if(engine.noteOn(id,note.midi+note.cents/100,96,state.chordInstrument||state.preset))press.voices.push(id);
  }
  paintPerformance();
}
function liftSong(owner) {
  const press=songPresses.get(owner);if(!press)return;
  songPresses.delete(owner);
  for(const id of press.voices)engine.noteOff(id);
  paintPerformance();
}
function loadSong(song) {
  editing=false;
  newMap(song.scaleId,song.tonicMidi);
  activeSong=song;state.songId=song.id;state.songKey=normalizeSongKey(song,song.songKey);
  state.octave=Math.max(-1,Math.min(9,Math.floor(song.tonicMidi/12)-1));
  save();buildKeys();paintSong();$('songLibrary').close();
  if(Number.isFinite(song.bpm))window.dispatchEvent(new CustomEvent('tihulu-song-tempo',{detail:songRhythm(song)??{bpm:song.bpm}}));
}
const songKeyChoice=mountSongKey($('songKeyChoice'),{language:()=>displayLanguage,onChange:describeSongSelection});
function previewSong(reset=true) {
  const song=songs().find(item=>item.id===$('songChoice').value);
  if(reset || song?.id!==songKeyChoice.song?.id)songKeyChoice.setSong(song);
  else songKeyChoice.refresh();
  describeSongSelection();
}
function describeSongSelection() {
  const song=songKeyChoice.song;
  $('loadSong').disabled=!song;
  $('songPreview').textContent=song?[songDetails(song),isOriginalSongKey(song) &&
    (song.description?.[displayLanguage] || song.description?.en)].filter(Boolean).join(' · '):'';
  $('songVoices').replaceChildren(...(song?.chords || []).map(chord=>{
    const item=document.createElement('li');item.textContent=chord.label;return item;
  }));
  songSource($('songSource'),song);
  songSource($('songTempoSource'),song,true);
}
function listSongs(preferred=$('songChoice').value,resetKey=false) {
  const collection=$('songCollection').value;
  let list=songs().filter(song=>collection==='all' || (collection==='imported'?song.origin==='imported':
    collection==='world'?['world','turkish'].includes(song.category):song.category===collection));
  const ids=[...new Set(list.map(song=>song.scaleId))];
  options($('songScale'),[['',t('allScales')],...ids.map(id=>[id,scaleLabel(getScale(id),displayLanguage)])],$('songScale').value);
  list=list.filter(song=>(!$('songScale').value || song.scaleId===$('songScale').value) && matchesSongSearch(song,$('songSearch').value));
  options($('songChoice'),[['',t('chooseSong')],...list.map(song=>[song.id,songTitle(song)])],list.some(song=>song.id===preferred)?preferred:'');
  $('songResults').textContent=list.length?list.length+' '+t('results'):t('noSongs');
  previewSong(resetKey);
}
function songLibraryLanguage() {
  songImporter.refresh();
  const collection=$('songCollection').value || 'all';
  options($('songCollection'),[['all',t('allSongs')],['imported',t('importedSongs')],
    ...['world','jazz','popular','experimental'].map(id=>[id,t(id)])],collection);
  listSongs();paintSong();
}
$('openSongs').onclick=()=>{listSongs(activeSong?.id,true);$('songLibrary').showModal();$('songSearch').focus();};
$('closeSongs').onclick=()=>$('songLibrary').close();
$('songSearch').oninput=()=>listSongs();
$('songCollection').onchange=()=>{$('songScale').value='';listSongs();};
$('songScale').onchange=()=>listSongs();$('songChoice').onchange=()=>previewSong();
$('loadSong').onclick=()=>{const song=songKeyChoice.song;if(song)loadSong(song);};
$('clearSong').onclick=()=>{
  releaseSongPads();activeSong=null;state.songId='';delete state.songKey;save();paintSong();
};
const songImporter=mountSongImport($('songImport'),{language:()=>displayLanguage,onImported(song){
  $('songCollection').value='imported';$('songScale').value='';$('songSearch').value='';listSongs(song.id,true);
}});
window.addEventListener('tihulu-song-import-changed',()=>{if($('songLibrary').open)listSongs(undefined,true);});
$('songPads').addEventListener('pointerdown',event=>{
  const button=event.target.closest('[data-song-chord]');if(!button || event.button!==0)return;
  event.preventDefault();$('songPads').setPointerCapture(event.pointerId);
  pressSong('song:ptr:'+event.pointerId,Number(button.dataset.songChord));
});
for(const type of ['pointerup','pointercancel','lostpointercapture'])$('songPads').addEventListener(type,event=>liftSong('song:ptr:'+event.pointerId));
$('songPads').addEventListener('click',event=>{
  const button=event.target.closest('[data-song-chord]');if(!button || !clickWithoutPointer(event))return;
  const owner='song:audition:'+ ++songAudition;pressSong(owner,Number(button.dataset.songChord));
  setTimeout(()=>liftSong(owner),300);
});
function keyChord(notes){
  return {label:notes.map(n=>{
    const key=Math.round(n),offset=Math.round((n-key)*100);
    return name(key)+(offset?(offset>0?'+':'')+offset+'¢':'');
  }).join(' · '),notes};
}
// A single attack group ends on its first release, so touch, computer and
// USB keyboards all contribute one step even when their note-offs are staggered.
function captureKeys(owner){
  if(!capturePending || !keyOwners.has(owner))return;
  capturePending=false;
  if(!customSets?.recording)return;
  const pitches=new Set();
  for(const id of keyOwners.keys()){
    const voice=engine.held.get(id);
    if(voice)pitches.add(voice.pitch);
  }
  if(pitches.size)customSets.capture(keyChord([...pitches].sort((a,b)=>a-b)));
}
function pressedKey(owner,k){
  keyOwners.set(owner,k);
  capturePending=Boolean(customSets?.recording);
}
function press(owner,k,vel=96){
  if(!isKey(k))return;
  if(editing){selectKey(k);return;}
  const v=noteData(k);
  if(!v.enabled)return;
  pitchCheck.stop();
  if(engine.noteOn(owner,v.pitch,vel)){pressedKey(owner,k);paintPerformance();}
}
function lift(owner){
  captureKeys(owner);
  engine.noteOff(owner);keyOwners.delete(owner);paintPerformance();
}
function releaseManual(){
  capturePending=false;
  stopDrums();
  for(const owner of localPresses.keys())lift(owner);
  localPresses.clear();
  for(const owner of songPresses.keys())if(owner!==autoSongOwner)liftSong(owner);
}
$('keyGlide').value=state.keyGlide;
$('keyGlide').onchange=e=>{state.keyGlide=e.target.value;save();};
function glideKey(owner,k){
  const held=engine.held.get(owner);
  if(!held || k===null || customSets?.recording || state.keyGlide==='0')return false;
  const next=noteData(k),tuned=n=>Math.abs(n-Math.round(n))>1e-6;
  const ms=state.keyGlide==='auto'
    ? (tuned(held.pitch) || (next.enabled && tuned(next.pitch)) || map.scale.steps.some(tuned) ? 36 : 0)
    : Number(state.keyGlide);
  if(!ms)return false;
  // Keep the previous pitch while crossing a locked key, never sound that key.
  if(!next.enabled)return true;
  if(!engine.glide(owner,next.pitch,ms))return false;
  localPresses.set(owner,k);pressedKey(owner,k);paintPerformance();return true;
}
$('keys').addEventListener('pointerdown',e=>{
  const b=e.target.closest('.key');if(!b||e.button!==0)return;
  e.preventDefault();const owner='ptr:'+e.pointerId,k=Number(b.dataset.note);
  $('keys').setPointerCapture(e.pointerId);localPresses.set(owner,k);press(owner,k);
});
$('keys').addEventListener('pointermove',e=>{
  const owner='ptr:'+e.pointerId;if(!localPresses.has(owner)||editing)return;
  const b=document.elementFromPoint(e.clientX,e.clientY)?.closest('#keys .key');
  const k=b?Number(b.dataset.note):null;if(k===localPresses.get(owner))return;
  if(glideKey(owner,k))return;
  lift(owner);localPresses.set(owner,k);if(k!==null)press(owner,k);
});
for(const type of ['pointerup','pointercancel','lostpointercapture'])$('keys').addEventListener(type,e=>{
  const owner='ptr:'+e.pointerId;if(localPresses.delete(owner))lift(owner);
});
function keyDown(e) {
  if(e.key==='Escape'){abortNotes();return;}
  if(soundFinder.open)return;
  if(e.altKey||e.metaKey||e.ctrlKey||e.repeat||e.target.closest('input,select,textarea'))return;
  const chord=e.target.closest('[data-song-chord]');
  if(chord && ['Enter','Space'].includes(e.code)) {
    e.preventDefault();pressSong('song:kbd:'+e.code,Number(chord.dataset.songChord));return;
  }
  const b=e.target.closest('#keys .key'),i=codes.indexOf(e.code);
  const k=b && ['Enter','Space'].includes(e.code)?Number(b.dataset.note):i<0?null:firstKey+i;
  if(k===null||!isKey(k))return;
  e.preventDefault();const owner='kbd:'+e.code;localPresses.set(owner,k);press(owner,k);
}
document.addEventListener('keydown',keyDown);
document.addEventListener('keyup',e=>{
  const owner='kbd:'+e.code;if(localPresses.delete(owner)){e.preventDefault();lift(owner);}
  const chordOwner='song:kbd:'+e.code;if(songPresses.has(chordOwner)){e.preventDefault();liftSong(chordOwner);}
});
releaseOnStudioBlur(releaseManual);
document.addEventListener('visibilitychange',()=>{if(document.hidden)releaseManual();});
document.addEventListener('freeze',abortNotes);window.addEventListener('pagehide',abortNotes);
$('panic').onclick=abortNotes;
$('families').onclick=e=>{const f=e.target.closest('[data-family]')?.dataset.family;if(f&&f!==family())newMap(WORLD_SCALES.find(s=>familyOf(s)===f).id);};
$('group').onchange=e=>newMap(WORLD_SCALES.find(s=>s.group===e.target.value).id);
$('scale').onchange=e=>newMap(e.target.value);$('tonic').onchange=e=>newMap(state.scale,Number(e.target.value));
$('lock').onchange=e=>{abortNotes();state.lock=e.target.checked;save();paintScale();if(state.noteRange)buildKeys();paintEditor();};
for(const [id,step] of [['octDown',-1],['octUp',1]])$(id).onclick=()=>{releaseManual();state.octave=Math.max(-1,Math.min(9,state.octave+step));save();buildKeys();};
short.addEventListener('change',()=>{releaseManual();buildKeys();});
$('editMode').onclick=()=>{releaseManual();editing=!editing;paintEditor();};
$('editKey').onchange=e=>selectKey(Number(e.target.value));
$('scope').onchange=()=>paintEditor();
$('allowed').onchange=e=>edit({enabled:e.target.checked});
function commitCents(){
  const n=$('cents').valueAsNumber,anchor=noteData(selected).anchor;
  if(!Number.isFinite(n)||Math.abs(n)>1200||anchor+n/100<0||anchor+n/100>127){$('editInfo').textContent=t('limits');return;}
  edit({cents:n});$('editInfo').textContent+=' · '+t('saved');
}
$('applyCents').onclick=commitCents;$('cents').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();commitCents();}};
$('restore').onclick=()=>{edit({enabled:null,cents:null});$('editInfo').textContent+=' · '+t('reset');};
for(const id of ['pitch','modulation','expression'])$(id).oninput=e=>{
  pitchCheck.stop();engine.control(id,Number(e.target.value),'screen:'+id);
};
function centerPitch(){engine.releaseControl('screen:pitch');}
for(const event of ['pointerup','pointercancel','keyup','blur'])$('pitch').addEventListener(event,centerPitch);
$('sustain').onchange=e=>{pitchCheck.stop();engine.control('sustain',e.target.checked?127:0);};
$('preset').onchange=e=>chooseSound(e.target.value);
refreshStudio=installStudioSwitch($('preset'),{id:()=>state.preset==='kanun'?'kanun-model':state.preset,
  muted:()=>state.mode==='midi',onMode:paintSound});
$('chordInstrument').addEventListener('change',e=>warmRange(null,e.target.value));
$('chordInstrument').onchange=e=>{
  songSets?.stop();customSets?.stop();releaseSongPads();
  state.chordInstrument=e.target.value;save();
  if(state.chordInstrument==='kanun-sampled' && state.mode!=='midi')
    void engine.startAudio().then(ok=>{if(ok)void engine.preloadSamples();});
};
$('soundBank').onchange=e=>{
  const group=e.target.value;
  if(group!=='all' && !PIANO_GROUPS.some(g=>g.id===group))return;
  state.soundBank=group;
  if(group!=='all' && !PIANO_PRESETS.some(p=>p.id===state.preset && p.group===group)){
    const first=PIANO_PRESETS.find(p=>p.group===group);
    if(first)chooseSound(first.id);
  }
  buildSoundChoices();paintDrums();save();
};
$('mode').onchange=e=>{state.mode=e.target.value;applyRoute();if(state.mode!=='midi')void engine.startAudio();save();};

$('midiTuning').onchange=e=>{state.midiTuning=e.target.value;applyRoute();save();};

function onMIDI(e){
  if(panelPrograms.receive({data:Array.from(e.data),inputId:currentInput?.id ?? ''}))midiPanel?.refresh();
  const m=parseMIDI(e.data);if(!m||!currentInput)return;
  const source='input:'+currentInput.id,prefix=source+':'+m.channel+':',owner=prefix+m.note;
  if(m.type==='noteon' && editing){selectKey(m.note);return;}
  if(m.type==='noteon' || m.type==='control' || m.type==='reset')pitchCheck.stop();
  if(m.type==='noteoff')captureKeys(owner);
  engine.handleMIDI(e.data,{source,mapNote:k=>noteData(k).pitch});
  if(m.type==='noteon' && engine.held.has(owner))pressedKey(owner,m.note);
  else if(m.type==='noteoff')keyOwners.delete(owner);
  else if(m.type==='panic')for(const key of keyOwners.keys())if(key.startsWith(prefix))keyOwners.delete(key);
  paintPerformance();
}
function detachInput(){
  panelPrograms.clear();midiPanel?.refresh();
  if(!currentInput)return;
  currentInput.onmidimessage=null;
  const prefix='input:'+currentInput.id+':';engine.releaseSource(prefix);
  for(const key of keyOwners.keys())if(key.startsWith(prefix))keyOwners.delete(key);
  currentInput=null;paintPerformance();
}
async function refreshPorts(){
  const generation=++openingInput,inputs=[...(access?.inputs.values() ?? [])].filter(p=>p.state==='connected');
  const outputs=[...(access?.outputs.values() ?? [])].filter(p=>p.state==='connected');
  const inPort=inputs.find(p=>p.id===state.inputId),outPort=outputs.find(p=>p.id===state.outputId);
  options($('input'),[['',t('noIn')],...inputs.map(p=>[p.id,p.name||p.id])],inPort?.id||'');
  options($('output'),[['',t('noOut')],...outputs.map(p=>[p.id,p.name||p.id])],outPort?.id||'');
  if((outPort||null)!==engine.output)applyRoute();
  if((inPort||null)!==currentInput){
    detachInput();
    if(inPort){
      try {
        await inPort.open?.();
        if(generation!==openingInput)return;
        currentInput=inPort;currentInput.onmidimessage=onMIDI;
      }catch{$('status').textContent=t('inputFail');}
    }
  }
  paintRoute();
}
$('input').onchange=()=>{state.inputId=$('input').value;save();void refreshPorts();};
$('output').onchange=()=>{state.outputId=$('output').value;save();void refreshPorts();};
$('connect').onclick=async()=>{
  if(requesting)return;
  if(state.mode!=='midi')void engine.startAudio();
  if(!navigator.requestMIDIAccess){$('status').textContent=t('unsupported');return;}
  try{
    requesting=navigator.requestMIDIAccess({sysex:false});access=await requesting;
    access.onstatechange=()=>void refreshPorts();$('status').textContent='';await refreshPorts();
  }catch{$('status').textContent=t('denied');}finally{requesting=null;}
};
function language(){
  document.documentElement.lang=displayLanguage;$('lang').textContent=say('Türkçe','English');$('lang').lang=say('tr','en');
  for(const el of document.querySelectorAll('[data-i]'))el.textContent=t(el.dataset.i);
  $('octDown').setAttribute('aria-label',t('prev'));$('octUp').setAttribute('aria-label',t('next'));
  $('soundLibrary').setAttribute('aria-label',t('sound'));
  buildSoundChoices();paintDrums();if(soundFinder.open)renderSounds();
  options($('editKey'),Array.from({length:128},(_,i)=>[i,name(i)]),selected);
  paintScale();
  paintEditor(true);paintPerformance();
  if($('input').options.length)$('input').options[0].text=t('noIn');
  if($('output').options.length)$('output').options[0].text=t('noOut');
  paintRoute();
  songLibraryLanguage();
}
$('lang').onclick=()=>{state.lang=displayLanguage=displayLanguage==='en'?'tr':'en';releaseManual();save();language();};
window.addEventListener('tihulu-performance-language',({detail})=>{
  if((detail==='en'||detail==='tr') && detail!==displayLanguage){displayLanguage=detail;language();}
});
engine.configure({preset:state.preset,mode:state.mode,midiTuning:state.midiTuning});engine.setNoteRange(state.noteRange);buildKeys();language();void refreshPorts();
if(migrateAyriliq)save();
const panelRoot=createMidiPanel();$('pianoCustom').after(panelRoot);
let panelRoute;
const localControls=new Set(['pitch','sustain','expression','volume','modulation','vibratoRate','vibratoDepth','pan','brightness','resonance','attack','decay','release']);
midiPanel=mountMidiPanel(panelRoot,{
  storageKey:'tihulu-scale-panel',language:()=>document.documentElement.lang==='de'?'de':displayLanguage,currentPart:()=> 'keyboard',
  targetLabels:{keyboard:['Keyboard','Klavye','Klaviatur']},
  engine:{get routes(){const next={mode:engine.mode,output:engine.output?.id ?? '',channel:1,tuning:engine.midiTuning,preset:engine.preset};if(JSON.stringify(next)!==JSON.stringify(panelRoute))panelRoute=next;return {keyboard:panelRoute};},
    ports:()=>({outputs:access?[...access.outputs.values()].filter(p=>p.state!=='disconnected'):[]}),
    control:(_,action,value,owner)=>engine.control(action,action==='pitch'?value:Math.round(value*127),owner),
    releaseControl:(_,owner)=>engine.releaseControl(owner)},
  perform:async callback=>{pitchCheck.stop();if(await engine.startAudio())callback();},
  getNoteRange:()=>state.noteRange,
  setNoteRange:(_,range)=>{
    if(!engine.setNoteRange(range))return false;
    state.noteRange=range;
    for(const owner of localPresses.keys())if(!engine.held.has(owner))localPresses.delete(owner);
    buildKeys();save();return true;
  },
  canControl:(_,spec)=>engine.mode!=='internal' && Boolean(engine.output) || engine.mode!=='midi' && localControls.has(spec.action) && !(engine.preset==='kanun-sampled' && ['brightness','resonance','attack','decay','release'].includes(spec.action)),
  getProfile:route=>selectInstrumentProfile(window.TihuluFX?.getHostContext?.()?profilesFromHost(window.TihuluFX.getHostContext()):panelPrograms.snapshot(),route.channel),
});
window.addEventListener('tihulu-host-context',()=>midiPanel.refresh());
new MutationObserver(()=>midiPanel.refresh()).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
