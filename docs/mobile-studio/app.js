import {installStudioSwitch,warmRange} from '../shared/studio-bank.mjs';
import {mountPerformanceLoop} from './performance-loop.mjs';
import {releaseOnStudioBlur} from '../shared/performance-embed.js';
import {performanceTimers} from './performance-timers.mjs';
// SPDX-License-Identifier: AGPL-3.0-or-later
import {WORLD_SCALES,getScale,scaleLabel,groupLabel} from '../shared/world-scales.js';
import {bankKey,pitchName,resolvePad,voicings,validPad,soundOptions,soundName} from './pad-bank.js';
import {mountSongSets} from '../camera/song-sets.mjs';
import {songRhythm} from '../camera/song-rhythm.mjs';
import {mountCustomSets} from '../camera/custom-sets.mjs';
import {readImportedSongs} from '../shared/song-import.mjs';
import {MAX_PAD_COUNT,padKeys as shortcuts,gridSize,gridCount,chordBank,expandedDrums,drumProfile,placeDrum,switchDrumLayout,scaleFamily,SONG_REPERTOIRE,pocketScope,asSongPad,songBank,resizeSong} from './pad-library.js';
import {DRUM_KIT_TONES} from './drum-kits.js';
import {makeDrumEditor,makePadLibrary} from './pad-presets.js';
import {makePadEditor} from './pad-editor.js';
import {mountMeter} from '../camera/meter-editor.mjs';
import {groupSteps,normalizeMeter,validGroups,validSignature,meterKey} from '../camera/meter.mjs';
import {normalizeDrumPattern,mountDrumPattern,withMeter,chooseDrumStyle} from './drum-pattern.mjs';
import {restoreSongSettings,trackpadProfile,useSongNotes,songTitle,songEditKey} from './trackpad-songs.js';
import {adaptSongKey} from '../camera/song-key.mjs';
import {songKeyCaption} from '../camera/song-key-control.mjs';
import {mountScaleStudio} from './scale-studio.js';
import {restoreTunings,tunedScale} from './scale-tuning.js';
import {MusicEngine, PocketAudio, BUS, MIX_PARTS, PATTERNS, DEFAULT_CHANNELS, partSound, drumTone,transitionSettings} from './music.js';
import {normalizeNoteRange} from './note-range.js';
import {SensorInput} from './sensors.js';
import {AIR_TARGETS,airNoteRange,airMapping,airMirrors,assignAirAxis,mapAirFrame,mirroredAirFrame,normalizeAirMirrors,normalizeAirProfiles,setAirMirror} from './air-mapping.js';
import {mountMidiPanel} from './midi-panel.js';
import {ProgramProfiles,profilesFromHost} from './instrument-profiles.js';
import {makeMixer} from './mixer.js';
import {translator} from './language.js';
import {icon} from './icons.js';
import {createTabletop,seatAxes,surfacePoint,tablePreferences} from './tabletop.js';
import {mountTrackpadFullscreen} from './trackpad-fullscreen.js';
import {createTrackpad, trackpadDefaultRange, normalizeExtraNotes, cleanExtraCents} from './trackpad.js';

const $ = selector => document.querySelector(selector);
const all = selector => [...document.querySelectorAll(selector)];
const clamp = (n, lo=0, hi=1) => Math.max(lo,Math.min(hi,n));
const choices = (v, values, fallback) => values.includes(v) ? v : fallback;
const storageKey = 'tihulu-pocket-instrument-v1';
let saved;
try { saved = JSON.parse(localStorage.getItem(storageKey)) || {}; } catch { saved = {}; }
const targets = ['off','pitch','expression','filter','vibrato','sustain'];
const axes = ['x','y','z'];
const sequenceParts = ['arp','bass'];
const trackpadOctaves = [0,1,2,3,4,5,6,7];
function restoreTrackpadExtras(savedExtras) {
  const extras={};
  for(const [key,value] of Object.entries(savedExtras || {})) {
    const [scaleId,root]=key.split('@'),scale=getScale(scaleId);
    const notes=normalizeExtraNotes(value);
    if(scale && /^(?:[0-9]|1[01])$/.test(root) && notes.length)extras[bankKey(scale,root)]=notes;
  }
  return extras;
}
function storeEdits(map,key,edits) {
  if(Object.keys(edits).length)map[key]=edits;
  else delete map[key];
}
const restoredExtras=restoreTrackpadExtras(saved.trackpad?.extrasByScale);
const restoredCents={};
for(const [key,notes] of Object.entries(restoredExtras))
  storeEdits(restoredCents,key,cleanExtraCents(notes,saved.trackpad?.extraCentsByScale?.[key]));
function padProfile(raw={}) {
  const profile={
    root:choices(raw.root,[...Array(12).keys()],0),scale:getScale(raw.scale)?.id||getScale('major').id,
    voicing:choices(raw.voicing,voicings,'stack'), customBanks:{}, tunings:restoreTunings(raw.tunings), latch:raw.latch===true,
    sound:partSound('chords',raw.sound ?? raw.activeBank?.sound), drumTone:drumTone(raw.drumTone),
    rhythmTone:DRUM_KIT_TONES.some(kit=>kit.id===raw.rhythmTone)?raw.rhythmTone:null,
    levels:Object.fromEntries(MIX_PARTS.map(part=>[part,Number.isFinite(raw.levels?.[part])?clamp(raw.levels[part]):1])),
    gridSizes:{chords:gridSize(raw.gridSizes?.chords),drums:gridSize(raw.gridSizes?.drums)},
    ...drumProfile(raw),activeBank:chordBank(raw.activeBank),directChords:raw.directChords!==false,
    loadedBanks:{chords:raw.loadedBanks?.chords??null,drums:raw.loadedBanks?.drums??null},
    sequences:{},drumPattern:normalizeDrumPattern(raw.drumPattern),transition:transitionSettings(raw.transition),
  };
  for(const [key,bank] of Object.entries(raw.customBanks||{})) {
    if(!bank || typeof bank!=='object' || !key.includes('@'))continue;
    const clean={};for(let i=0;i<MAX_PAD_COUNT;i++){const pad=validPad(bank[i]);if(pad)clean[i]=pad;}
    if(Object.keys(clean).length)profile.customBanks[key]=clean;
  }
  for(const part of sequenceParts) {
    const old=raw.sequences?.[part];
    profile.sequences[part]={enabled:old?.enabled===true, sound:partSound(part,old?.sound), rate:choices(old?.rate,['1/4','1/8','1/16'],'1/8'),
      pattern:choices(old?.pattern,PATTERNS[part],part==='arp'?'up':'groove')};
  }
  return profile;
}
const savedNoteRanges = Object.fromEntries(Object.keys(DEFAULT_CHANNELS).filter(part=>part!=='drums').map(part=>
  [part,normalizeNoteRange(saved.noteRanges?.[part]) ?? null]));
// The existing Air range is the same musical setting as its MIDI-panel range.
// Keep saved Air setups while allowing an explicit null to restore the default.
savedNoteRanges.air = normalizeNoteRange(Object.hasOwn(saved.noteRanges || {},'air') ? saved.noteRanges.air : saved.airRange) ?? null;
const settings = {
  meter:normalizeMeter(saved.meter??saved.drumPattern?.meter),
  ...padProfile(saved), secondPads:padProfile(saved.secondPads||{}), tabletop:tablePreferences(saved.tabletop),
  trackpad:{
    sound:partSound('trackpad',saved.trackpad?.sound),
    mode:choices(saved.trackpad?.mode,['fretted','fretless','drums'],'fretted'),
    glide:choices(saved.trackpad?.glide,['auto','0','20','36','60','100','160'],'auto'),
    vibrato:saved.trackpad?.vibrato!==false,
    root:choices(saved.trackpad?.root ?? saved.root,[...Array(12).keys()],0),
    scale:(getScale(saved.trackpad?.scale) ?? getScale(saved.scale) ?? getScale('major')).id,
    octave:choices(saved.trackpad?.octave,trackpadOctaves,4),
    ...restoreSongSettings(saved.trackpad),
    extrasByScale:restoredExtras,extraCentsByScale:restoredCents,
    tunings:restoreTunings(saved.trackpad?.tunings),
  },
  lang:saved.lang==='tr'?'tr':'en',tempo:clamp(Number(saved.tempo)||110,40,240), source:'touch',
  mixWithMusic:saved.mixWithMusic===true,
  sensitivity:clamp(Number(saved.sensitivity)||1,.25,2),airMode:choices(saved.airMode,['thereminMode','beam'],'thereminMode'),
  facing:choices(saved.facing,['user','environment'],'user'),
  axes:Object.fromEntries(axes.map((axis,i)=>[axis,choices(saved.axes?.[axis],targets,['pitch','expression','filter'][i])])),
  helperMirrors:Object.fromEntries(axes.map(axis=>[axis,saved.helperMirrors?.[axis]===true])),
  helperKeyboardMode:choices(saved.helperKeyboardMode,['notes','controls'],'notes'),
  noteRanges:savedNoteRanges, airRange:savedNoteRanges.air,
  airProfiles:normalizeAirProfiles(saved.airProfiles),airMirrors:normalizeAirMirrors(saved.airMirrors),
};
const startOnTrackpad=location.hash==='#trackpad';
// A Trackpad link opens a solo session even when the player's usual layout is Tabletop.
let resumeTabletop=startOnTrackpad && settings.tabletop.enabled;
if(resumeTabletop)settings.tabletop.enabled=false;
const profile=group=>group===1?settings.secondPads:settings;
const groupOf=part=>part.endsWith('2')?1:0;
const basePart=part=>part.replace(/2$/,'');
let drumPatternView;
const editGroup=()=>settings.tabletop.enabled?settings.tabletop.editGroup:0;
const editProfile=()=>profile(editGroup());
const padSide=part=>profile(groupOf(part)).gridSizes[basePart(part)];
const visibleCount=part=>gridCount(padSide(part));
const songControls=[null,null];
const freeSets=[null,null],showFree=[false,false];
const autoOwners=['order:0','order:1'];
const factoryById=new Map(SONG_REPERTOIRE.map(item=>[item.id,item]));
function resolveSong(bank) {
  if(!bank?.songId)return;
  const song=factoryById.get(bank.songId) || readImportedSongs().find(s=>s.id===bank.songId);
  return song?adaptSongKey(song,bank.songKey):undefined;
}
// Migrate only unedited five-slot factory banks that can be identified
// unambiguously. Never replace a user's hand-built or named personal setup.
for(const group of [0,1]){
  const pads=profile(group), active=pads.activeBank, info=pads.loadedBanks.chords;
  if(!active || active.songId || !info || info.id || Object.keys(active.pads).length!==5)continue;
  const song=SONG_REPERTOIRE.find(item=>[item.title,item.titleTR].includes(info.name) &&
    item.tonicMidi===active.tonic && getScale(item.scaleId)?.id===active.scale &&
    item.chords.every((chord,i)=>JSON.stringify(asSongPad(chord))===JSON.stringify(active.pads[i])));
  if(song)pads.activeBank={...songBank(song,group,pads.gridSizes.chords),sound:pads.sound};
}
const seatPart=(part,group=editGroup())=>part+(group===1?'2':'');
function save() {
  mixer?.scores.sync();
  const preferences=resumeTabletop ? {...settings,tabletop:{...settings.tabletop,enabled:true}} : settings;
  try { localStorage.setItem(storageKey,JSON.stringify(preferences)); } catch {}
}
let displayLanguage=settings.lang;
const t = key => translator(displayLanguage)(key);
const programProfiles=new ProgramProfiles();
function instrumentProfilesChanged() {mixer?.refreshProfiles();midiPanel?.refresh();}
function receiverInstrumentProfiles(output) {
  const host=window.TihuluFX;
  return host && output===host.outputId?profilesFromHost(host.getHostContext?.()):programProfiles.snapshot();
}
const engine = new MusicEngine({
  noteRanges:settings.noteRanges,
  onNoteRangeChange(part, range) {
    settings.noteRanges[part]=range;
    if(part==='trackpad')renderTrackpad();
    if(part==='air') {
      settings.airRange=range;
      if(mode==='air')renderMapping();
      if(lastFrame && mode==='air')handleFrame(lastFrame);
    }
    save();midiPanel?.refresh();
  },
  clock:{setTimer:performanceTimers.setTimeout,clearTimer:performanceTimers.clearTimeout},
  onNotice:key=>{if(signalKey!==key)signal(key);},
  onStep(part,step,notes) {
    if (groupOf(part)!==editGroup()) return;
    if (basePart(part)==='rhythm') {drumPatternView?.step(step);return;}
    const indicators = all('#'+basePart(part)+'-steps b');
    for (const [index,el] of indicators.entries()) el.classList.toggle('current',notes.length>0 && index===step);
  },
  onPorts:ports=>{
    if(programProfiles.input!==engine.midi.selectedInput)programProfiles.clear(engine.midi.selectedInput);
    mixer?.portsChanged(ports);
    midiPanel?.refresh();
    if(mode==='helper' && engine.midi.selectedInput && !engine.running) void unlock();
  },
  onInput:event=>mixer?.inputEvent(event),
  onMidiContext:event=>{if(programProfiles.receive(event))instrumentProfilesChanged();},
});
let mixer,table,midiPanel;
let soloMode="chords";
let mode = startOnTrackpad?'trackpad':'chords', signalKey = 'ready', sensorState = 'stopped', sensorMessage = '';
let epoch = 0, pendingStart = null, surfacePointer = null, lastFrame = null;
const held = new Map();
const latched=[null,null], drumRevision=[0,0];
const noteNames = {en:['C','D♭','D','E♭','E','F','F♯','G','A♭','A','B♭','B'],tr:['Do','Re♭','Re','Mi♭','Mi','Fa','Fa♯','Sol','La♭','La','Si♭','Si']};
function currentBank(pads=editProfile()){return bankKey(getScale(pads.scale),pads.root);}
function currentTuning(pads) {
  return pads.activeBank ? pads.activeBank.tuning : pads.tunings[currentBank(pads)];
}
function chord(index,group=editGroup()) {
  const pads=profile(group), overrides=pads.activeBank?.pads ?? pads.customBanks[currentBank(pads)];
  const root=pads.activeBank ? pads.activeBank.tonic-60 : pads.root;
  const pad=resolvePad(tunedScale(getScale(pads.scale),currentTuning(pads)),root,index,pads.voicing,overrides,displayLanguage);
  return {...pad,customName:overrides?.[index]?.name};
}
function fillScales(family=scaleFamily(getScale(editProfile().scale)),group=getScale(editProfile().scale).group) {
  const selected=getScale(editProfile().scale);
  selectOptions($('#scale-family'),['classical','world','jazz','experimental'],family);
  const candidates=WORLD_SCALES.filter(row=>scaleFamily(row)===family);
  $('#scale-tradition-row').hidden=family!=='world';
  selectOptions($('#scale-tradition'),['',...new Set(candidates.map(row=>row.group))],group,v=>v?groupLabel(v,displayLanguage):t('chooseTradition'));
  const scales=family==='world'?candidates.filter(row=>row.group===group):candidates;
  $('#scale').disabled=!scales.length;
  selectOptions($('#scale'),scales.map(row=>row.id),selected.id,v=>scaleLabel(getScale(v),displayLanguage));

}
function selectOptions(el,values,selected,label=t) {
  el.replaceChildren(...values.map(v=>new Option(label(v),v)));
  el.value=String(selected);
}
function fillTones(select,selected) {
  select.replaceChildren(...DRUM_KIT_TONES.map(({id,name})=>new Option(name[displayLanguage]||name.en,id)));
  select.value=selected;
  select.title=t(['drum-tone','trackpad-tone'].includes(select.id)?'kitLayoutInfo':'localSoundInfo');
}
function setKitTone(value) {
  const pads=editProfile();
  const changed=switchDrumLayout(pads,value);
  pads.drumTone=drumTone(value);
  engine.setDrumTone(pads.drumTone,editGroup());
  for(const id of ['drum-tone','trackpad-tone'])$('#'+id).value=pads.drumTone;
  syncRhythmTone();
  if(changed){
    clearPadHolds(seatPart('drums'));
    renderInstrument();
  }
  save();
}
$('#drum-tone').onchange=e=>setKitTone(e.target.value);
installStudioSwitch($('#part-mix-title'),{id:()=>editProfile().sound || 'grand-piano'});
installStudioSwitch($('#trackpad-sound'),{muted:()=>$('#trackpad-sound').closest('label').hidden});
const refreshPocketBank=installStudioSwitch($('#chord-sound'),{host:$('#chord-sound-row'),muted:()=>$('#chord-sound-row').hidden,id:()=>editProfile().sound || 'grand-piano'});
document.addEventListener('change',e=>{
  if(e.target.matches('select'))warmRange(null,e.target.value);
});
// Legacy banks follow the live drum kit until a separate sequencer kit is chosen.
function syncRhythmTone() {
  const pads=editProfile();
  for(const el of all('[data-mix-sound="rhythm"]'))el.value=pads.rhythmTone??pads.drumTone;
  for(const el of all('.rhythm-link input'))el.checked=pads.rhythmTone===null;
}
function chooseRhythmTone(id) {
  const pads=editProfile();
  pads.rhythmTone=id===null?null:drumTone(id);
  engine.setRhythmTone(pads.rhythmTone,editGroup());
  syncRhythmTone();
  save();
}
function bindRhythmLink(checkbox) {
  const pads=editProfile();
  checkbox.checked=pads.rhythmTone===null;
  checkbox.onchange=()=>chooseRhythmTone(checkbox.checked?null:pads.drumTone);
}
// The same controls appear beside each instrument and together in Mixer.
function bindPartSound(select,part) {
  const pads=editProfile(),group=editGroup();
  select.dataset.mixSound=part;
  select.title=t('localSoundInfo');
  if(part==='rhythm') {
    fillTones(select,pads.rhythmTone??pads.drumTone);
    select.onchange=()=>chooseRhythmTone(select.value);
    return;
  }
  const state=part==='chords'?pads:pads.sequences[part];
  soundOptions(select,state.sound,displayLanguage);
  select.onchange=()=>{
    state.sound=partSound(part,select.value);
    engine.setPartSound(part,state.sound,group);
    for(const el of all('[data-mix-sound="'+part+'"]'))el.value=state.sound;
    save();
  };
}
function paintPartLevel(input,value) {
  const percent=String(Math.round(value*100));
  input.value=percent;
  input.setAttribute('aria-valuetext',percent+'%');
  input.nextElementSibling.textContent=percent+'%';
}
function bindPartLevel(row,part,prefix='') {
  const group=editGroup(),levels=profile(group).levels;
  const caption=document.createElement('span'),input=document.createElement('input'),output=document.createElement('output');
  caption.textContent=t('partLevel');
  input.type='range';input.min='0';input.max='100';input.id=prefix+part+'-volume';
  input.dataset.mixLevel=part;
  input.setAttribute('aria-label',t(part)+' · '+t('partLevel'));
  output.setAttribute('for',input.id);
  row.htmlFor=input.id;row.title=t('localSoundInfo');
  row.replaceChildren(caption,input,output);
  paintPartLevel(input,levels[part]);
  input.oninput=()=>{
    levels[part]=Number(input.value)/100;
    engine.setPartLevel(part,levels[part],group);
    for(const el of all('[data-mix-level="'+part+'"]'))paintPartLevel(el,levels[part]);
  };
  input.onchange=save;
}
function renderPartMix() {
  const host=$('#mix-rows');
  host.replaceChildren();
  $('#part-mix-title').textContent=t('mixSounds')+(settings.tabletop.enabled?' · '+t(editGroup()?'padSet2':'padSet1'):'');
  for(const part of MIX_PARTS) {
    const row=document.createElement('div');
    row.className='mix-row '+part;
    row.innerHTML='<label class="mix-sound"><span></span><select></select></label><label class="part-level"></label>';
    row.querySelector('span').textContent=t(part);
    const select=row.querySelector('select');
    select.id='mix-'+part+'-sound';
    bindPartSound(select,part);
    bindPartLevel(row.querySelector('.part-level'),part,'mix-');
    if(part==='rhythm') {
      const link=$('#rhythm-follow').parentElement.cloneNode(true);
      const check=link.querySelector('input');check.id='mix-rhythm-follow';
      bindRhythmLink(check);row.append(link);
    }
    host.append(row);
  }
}
const musicMix=$('#mix-with-music');
PocketAudio.mixWithMusic=musicMix.checked=settings.mixWithMusic;
$('#mixer-open').addEventListener('click',()=>{
  renderPartMix();
  const hint=$('#mix-with-music-info');
  musicMix.disabled=!PocketAudio.session;
  hint.dataset.t=musicMix.disabled?'mixWithMusicUnavailable':'mixWithMusicInfo';
  hint.textContent=t(hint.dataset.t);
});
musicMix.onchange=()=>{
  PocketAudio.mixWithMusic=settings.mixWithMusic=musicMix.checked;
  save();
  // A MIDI-only start can also create a running AudioContext. Only change
  // the system session here when Pocket is using the local sound bank.
  if(engine.audio.ready && (localOutput() || engine.audio.activeVoiceCount))engine.audio.preparePlayback();
  if(engine.remoteAudio?.ready && engine.remoteAudio.activeVoiceCount)engine.remoteAudio.preparePlayback();
};
function signal(key) { signalKey=key; $('#signal-value').textContent=t(key); }
let observedAudioContext;
function audioUI() {
  const button=$('#audio-start'), context=engine.audio.context;
  if(context!==observedAudioContext) {
    observedAudioContext?.removeEventListener('statechange',audioUI);
    context?.addEventListener('statechange',audioUI);
    observedAudioContext=context;
  }
  button.classList.toggle('playing',engine.audio.ready);
  button.querySelector('span').textContent=t(engine.audio.ready?'playing':'start');
}
function performanceReady() {
  return engine.running && (!engine.audio.context || engine.audio.ready);
}
function localOutput() {
  const part=mode==='trackpad'?trackpadPart():mode;
  return !settings.tabletop.enabled && part!=='helper' && engine.routes[part].mode!=='midi';
}
function unlock() {
  // Set the playback category in the initiating gesture, before Safari
  // opens or resumes Web Audio. Tabletop has independent output routes.
  if (localOutput()) engine.audio.preparePlayback();
  if (performanceReady()) return Promise.resolve(true);
  if (!pendingStart) {
    const current=epoch;
    const task=engine.start().catch(()=>false).then(ok=>{
      if(current===epoch) {audioUI(); signal(ok?'audioReady':'audioFail');}
      return ok && current===epoch;
    }).finally(()=>{if(pendingStart===task) pendingStart=null;});
    pendingStart=task;
  }
  return pendingStart;
}
// On iOS a resume requested on pointerdown can wait for touchend. Retry
// that same context in the trusted gesture without replaying a lifted key.
function resumePendingAudio() {
  const context=engine.audio.context;
  if(pendingStart && (context?.state==='suspended' || context?.state==='interrupted')) {
    context.resume().catch(()=>{});
  }
}
document.addEventListener('touchend',resumePendingAudio,{capture:true,passive:true});
$('#audio-start').addEventListener('click',resumePendingAudio);
function perform(callback) {
  if(performanceReady()) {callback();return;}
  const current=epoch;
  unlock().then(ok=>{if(ok && current===epoch) callback();});
}
// Auditions are local and independent of held notes, MIDI, and the loop recorder.
const previewKey='pocket:preview:';
let previewToken=0,previewTimer;
function stopPreview(){
  previewToken++;
  clearTimeout(previewTimer);
  engine.audio.releasePrefix(previewKey,.018);
}
function preview(pitch,sound){
  stopPreview();
  if(!Number.isFinite(pitch) || pitch<0 || pitch>127)return;
  const token=previewToken;
  engine.audio.preparePlayback();
  perform(()=>{
    if(token!==previewToken || !engine.audio.ready)return;
    engine.audio.noteOn(pitch,88,BUS.trackpad,previewKey,sound);
    previewTimer=setTimeout(stopPreview,520);
  });
}
const currentTrackpad=()=>trackpadProfile(settings.trackpad);
function selectTrackpadSong(song,changes){
  // Choosing a solo scale while backing is playing must never retime it.
  // Subsequent edits to the same layout also keep a manual tempo.
  if(song && song.id!==settings.trackpad.songId && !held.has(autoOwners[0]) &&
     !held.has(autoOwners[1]) && !engine.seq.scores.size && !engine.seq.pendingScores.size &&
     engine.loop.state==='idle' && engine.seq.origin===null && !latched.some(i=>i!=null)){
    applySongRhythm(song.trackpadBacking??song,0);
  }
  useSongNotes(settings.trackpad,song,changes);
  save();renderTrackpad();midiPanel?.refresh();
}
const scaleStudio=mountScaleStudio({
  language:()=>displayLanguage,preview,stopPreview,
  profile:part=>part==='trackpad'?currentTrackpad():editProfile(),
  roundedMidi:part=>engine.routes[part].mode!=='internal' && !engine.routes[part].tuned,
  apply(part,scale,root,tuning,extraCents,score){
    const key=bankKey(scale,root);
    if(part==='trackpad'){
      if(score)return selectTrackpadSong(score.song,{extraNotes:score.extraNotes,tuning,extraCents});
      const prefs=settings.trackpad;
      useSongNotes(prefs,null);prefs.scale=scale.id;prefs.root=root;
      storeEdits(prefs.tunings,key,tuning);
      storeEdits(prefs.extraCentsByScale,key,extraCents);
      save();renderTrackpad();midiPanel?.refresh();
      return;
    }
    const pads=editProfile();
    if(pads.activeBank && !pads.activeBank.songId && key===currentBank(pads)){
      clearPadHolds(seatPart('chords'));
      pads.activeBank.tuning=tuning;
      save();renderInstrument();
    }else{
      storeEdits(pads.tunings,key,tuning);
      setScale(scale.id,root);
    }
  },
});
$('#pad-editor').addEventListener('close',stopPreview);
// A finger can slide or lift while the browser is opening its audio context.
const trackpadContacts = new Map();
const trackpad = createTrackpad($('#trackpad-surface'),{
  onStart(owner,pitch,velocity,depth) {
    const contact={pitch,depth};
    trackpadContacts.set(owner,contact);
    perform(()=>{
      if(trackpadContacts.get(owner)===contact)engine.trackpadOn(owner,contact.pitch,velocity,contact.depth);
    });
  },
  onMove(owner,pitch,depth) {
    const contact=trackpadContacts.get(owner);
    if(!contact)return;
    contact.pitch=pitch;
    contact.depth=depth;
    engine.trackpadMove(owner,pitch,depth,settings.trackpad.mode,trackpadGlideMs);
  },
  onDrum(index,velocity) {
    const pad=settings.drums[index], revision=drumRevision[0];
    perform(()=>{
      if(mode==='trackpad' && settings.trackpad.mode==='drums' && revision===drumRevision[0] && pad===settings.drums[index])engine.drum(pad,velocity);
    });
  },
  onEnd(owner) {
    trackpadContacts.delete(owner);
    engine.trackpadOff(owner);
  },
  onReadout(notes) {
    if(mode==='trackpad'){
      $('#note-readout').textContent=notes || '—';
      $('.signal').classList.toggle('hot',Boolean(notes && notes!=='—') || latched.some(i=>i!==null));
    }
  },
});
mountTrackpadFullscreen({language:()=>displayLanguage,release:trackpad.release});
for(const [key,title] of [['low','lowestNote'],['high','highestNote']]) {
  const field=document.createElement('label'),caption=document.createElement('span'),select=document.createElement('select');
  field.className='trackpad-range-field';caption.dataset.t=title;select.id='trackpad-note-'+key;
  field.append(caption,select);
  $('#trackpad-controls').insertBefore(field,$('.trackpad-vibrato-field'));
}
const trackpadRangeReset=document.createElement('button');
trackpadRangeReset.type='button';trackpadRangeReset.id='trackpad-range-reset';trackpadRangeReset.dataset.t='followRoot';
trackpadRangeReset.onclick=()=>engine.setNoteRange('trackpad',null);
$('#trackpad-controls').append(trackpadRangeReset);
function defaultPanelNoteRange(part) {
  if(part==='trackpad')return trackpadDefaultRange(currentTrackpad());
  if(part==='air')return airNoteRange(null,settings.root);
  return {low:0,high:127};
}
const songStrip=$('#trackpad-song-strip'),matchButton=$('#trackpad-match'),freeButton=$('#trackpad-free');
const padSong=()=>resolveSong(profile(0).activeBank);
matchButton.onclick=()=>selectTrackpadSong(padSong());
freeButton.onclick=()=>selectTrackpadSong(null);
$('#trackpad-restore-song').onclick=()=>{
  const score=currentTrackpad().score;
  if(score)selectTrackpadSong(score.song,{});
};
function renderTrackpadSong({score,mode}){
  const backing=padSong(),canMatch=backing && (!score || songEditKey(backing)!==songEditKey(score.song));
  const tr=displayLanguage==='tr';
  songStrip.hidden=mode==='drums'||(!score&&!canMatch);
  $('#trackpad-song-active').hidden=!score;
  $('#trackpad-song-title').textContent=score?songTitle(score.song,displayLanguage)+' · '+songKeyCaption(score.song,displayLanguage):'';
  freeButton.textContent=tr?'Serbest çal':'Free play';
  $('#trackpad-restore-song').hidden=!score?.edited;
  $('#trackpad-restore-song').textContent=tr?'Sıfırla':'Reset';
  matchButton.hidden=!canMatch;
  matchButton.textContent=canMatch?(tr?'Pad notalarını aç · ':'Use pad notes · ')+songTitle(backing,displayLanguage):'';
}
window.addEventListener('tihulu-song-import-changed',({detail})=>{
  const prefs=settings.trackpad;
  if(detail?.deleted){
    for(const id of detail.ids??[detail.id]){
      for(const key of Object.keys(prefs.songEdits))if(key===id || key.startsWith(id+'@'))delete prefs.songEdits[key];
      if(prefs.songId===id)useSongNotes(prefs,null);
    }
    save();
  }
  if(mode==='trackpad'){renderTrackpad();midiPanel?.refresh();}
});
const extraNotesBox=$('#trackpad-extras'),extraClear=$('#trackpad-extras-clear');
const extraButtons=Array.from({length:12},(_,note)=>{
  const button=document.createElement('button');
  button.type='button';
  button.dataset.extraNote=String(note);
  button.onclick=()=>changeExtraNotes(note);
  $('#trackpad-extra-options').append(button);
  return button;
});
extraClear.onclick=()=>changeExtraNotes(null);
function changeExtraNotes(note) {
  const prefs=currentTrackpad(),key=currentBank(prefs),{score}=prefs;
  const selected=new Set(score?.extraNotes??prefs.extrasByScale[key]);
  if(note===null)selected.clear();
  else if(selected.has(note))selected.delete(note);
  else if(trackpad.availableNotes?.has(note))selected.add(note);
  if(score)return selectTrackpadSong(score.song,{...score,extraNotes:[...selected]});
  if(selected.size)prefs.extrasByScale[key]=normalizeExtraNotes([...selected]);
  else delete prefs.extrasByScale[key];
  storeEdits(prefs.extraCentsByScale,key,cleanExtraCents([...selected],prefs.extraCentsByScale[key]));
  save();
  // Retire just the Trackpad contacts. Leave the song and its clock running.
  applyTrackpadLayout();
}
let trackpadGlideMs=0;
const glidePicker=$('#trackpad-glide');
function showTrackpadGlide(){
  const {mode,glide}=settings.trackpad;
  const auto=trackpad.microtonal?36:0;
  trackpadGlideMs=mode==='fretted'?(glide==='auto'?auto:Number(glide)):0;
  $('#trackpad-glide-row').hidden=mode!=='fretted';
  glidePicker.value=glide;
  glidePicker.options[0].textContent=t('glideAuto')+' · '+(auto?auto+' ms':t('off'));
  glidePicker.dataset.ms=String(trackpadGlideMs);
}
glidePicker.onchange=()=>{
  settings.trackpad.glide=glidePicker.value;
  showTrackpadGlide();mixer?.renderTrackpadOutput();save();
};
function applyTrackpadLayout(languageOnly=false) {
  const prefs=currentTrackpad(),{score}=prefs;
  const extraNotes=score?.extraNotes??prefs.extrasByScale[currentBank(prefs)]??[];
  const extraCents=score?{...score.originalCents,...score.extraCents}:prefs.extraCentsByScale[currentBank(prefs)];
  renderTrackpadSong(prefs);
  scaleStudio.refresh('trackpad',prefs.mode!=='drums');
  if(languageOnly)trackpad.setLanguage(displayLanguage,settings.drums);
  else trackpad.configure({...prefs,extraNotes,extraCents,noteRange:engine.getNoteRange('trackpad'),gridSize:settings.gridSizes.drums,
    drums:settings.drums,drumLayout:settings.drumLayout,scale:tunedScale(getScale(prefs.scale),score?.tuning??currentTuning(prefs)),lang:displayLanguage});
  showTrackpadGlide();
  mixer?.renderTrackpadOutput();
  extraNotesBox.hidden=prefs.mode==='drums';
  if(extraNotesBox.hidden)return;
  const available=trackpad.availableNotes;
  const name=note=>pitchName(note,displayLanguage)+(extraCents?.[note] ? (extraCents[note]>0?'↑':'↓') : '');
  const outside=extraNotes.filter(note=>!available.has(note));
  const names=extraNotes.filter(note=>available.has(note)).map(name);
  if(outside.length)names.push(t('trackpadExtraOutside')+' ('+outside.map(name).join(', ')+')');
  $('#trackpad-extra-names').textContent=names.join(' · ');
  extraButtons.forEach((button,note)=>{
    const selected=extraNotes.includes(note);
    button.hidden=!available.has(note) && !selected;
    button.textContent=name(note);
    button.setAttribute('aria-pressed',String(selected));
  });
  extraClear.disabled=!extraNotes.length;
  extraClear.hidden=!available.size && !extraNotes.length;
  $('#trackpad-extra-help').textContent=t(!available.size?'trackpadExtraFull':
    prefs.mode==='fretless'?'trackpadExtraGuides':'trackpadExtraHelp');
}
function renderTrackpad(languageOnly=false) {
  const prefs=currentTrackpad();
  const drums=prefs.mode==='drums';
  $('#grid-size-trackpad').hidden=!drums;
  $('#trackpad-mode').value=prefs.mode;
  $('#trackpad-vibrato').checked=prefs.vibrato;
  for(const id of ['root','octave','scale','vibrato'])$('#trackpad-'+id).closest('label').hidden=drums;
  $('#trackpad-kits').hidden=$('#trackpad-edit-drums').hidden=!drums;
  $('#trackpad-sound').closest('label').hidden=drums;
  $('#trackpad-tone').closest('label').hidden=!drums;
  if(drums)fillTones($('#trackpad-tone'),settings.drumTone);
  else {
    const sound=prefs.score?.sound??prefs.sound;
    engine.setPartSound('trackpad',sound);
    soundOptions($('#trackpad-sound'),sound,displayLanguage);
    $('#trackpad-sound').title=t('localSoundInfo');
  }
  selectOptions($('#trackpad-root'),[...Array(12).keys()],prefs.root,n=>noteNames[displayLanguage][n]);
  selectOptions($('#trackpad-octave'),trackpadOctaves,prefs.octave,String);
  const explicitRange=engine.getNoteRange('trackpad'),range=explicitRange ?? trackpadDefaultRange(prefs);
  for(const [key,title] of [['low','lowestNote'],['high','highestNote']]) {
    const select=$('#trackpad-note-'+key),field=select.closest('label');
    field.hidden=drums;field.querySelector('span').textContent=t(title);
    selectOptions(select,Array.from({length:128},(_,n)=>n),range[key],n=>pitchName(n,displayLanguage,true)+' · '+n);
  }
  trackpadRangeReset.hidden=drums;trackpadRangeReset.disabled=!explicitRange;trackpadRangeReset.textContent=t('followRoot');
  $('#trackpad-octave').disabled=Boolean(explicitRange && getScale(prefs.scale)?.octavePeriodic);
  const groups=new Map();
  for(const scale of WORLD_SCALES) {
    if(!groups.has(scale.group)){
      const group=document.createElement('optgroup');
      group.label=groupLabel(scale.group,displayLanguage);
      groups.set(scale.group,group);
    }
    groups.get(scale.group).append(new Option(scaleLabel(scale,displayLanguage),scale.id));
  }
  $('#trackpad-scale').replaceChildren(...groups.values());
  $('#trackpad-scale').value=prefs.scale;
  updateTrackpadGuide();
  if(mode==='trackpad')$('#deck-label').textContent=t(drums?'perc':'poly');
  applyTrackpadLayout(languageOnly);
}
function updateTrackpadGuide() {
  const {mode:trackpadMode,vibrato}=settings.trackpad, drums=trackpadMode==='drums';
  const guide=t(drums?'drumGuide':trackpadMode==='fretted'?'trackpadFrettedGuide':'trackpadFretlessGuide');
  if(mode==='trackpad')$('#play-guide').textContent=guide+(!drums && vibrato?' '+t('trackpadVibratoGuide'):'');
  $('#trackpad-keyboard-guide').textContent=drums
    ?t('drumPadKeys').replace('{keys}',shortcuts.slice(0,visibleCount('drums')).join(' ').toUpperCase())
    :t(vibrato?'trackpadVibratoKeys':'trackpadKeyboard');
}
// Browsers may only synthesize a checkbox click for the first finger. Let a
// second finger switch vibrato while the first finger continues playing.
const vibratoCheckbox=$('#trackpad-vibrato');
const vibratoLabel=vibratoCheckbox.closest('label');
let togglePointer=null, suppressTouchClick=false;
vibratoLabel.addEventListener('pointerdown',event=>{
  suppressTouchClick=false;
  if(event.pointerType!=='touch' || event.isPrimary || togglePointer!==null)return;
  event.preventDefault();
  togglePointer=event.pointerId;
  vibratoLabel.setPointerCapture(togglePointer);
});
vibratoLabel.addEventListener('pointerup',event=>{
  if(event.pointerId!==togglePointer)return;
  togglePointer=null;
  suppressTouchClick=true;
  if(vibratoLabel.contains(document.elementFromPoint(event.clientX,event.clientY)))vibratoCheckbox.click();
});
for(const type of ['pointercancel','lostpointercapture'])vibratoLabel.addEventListener(type,event=>{
  if(event.pointerId===togglePointer)togglePointer=null;
});
vibratoLabel.addEventListener('click',event=>{
  if(suppressTouchClick && event.isTrusted && event.detail>0){
    event.preventDefault();
    suppressTouchClick=false;
  }
},true);
$('#trackpad-controls').addEventListener('change',event=>{
  if(event.target.id==='trackpad-tone') {setKitTone(event.target.value);return;}
  if(event.target.id==='trackpad-sound') {
    const sound=partSound('trackpad',event.target.value);
    if(currentTrackpad().score?.sound)settings.trackpad.songSound=sound;
    else settings.trackpad.sound=sound;
    engine.setPartSound('trackpad',sound);save();
    return;
  }
  if(event.target.id==='trackpad-note-low' || event.target.id==='trackpad-note-high') {
    const range=engine.getNoteRange('trackpad') ?? trackpadDefaultRange(currentTrackpad()),n=Number(event.target.value);
    engine.setNoteRange('trackpad',event.target.id.endsWith('-low') ? {low:n,high:Math.max(n,range.high)} : {low:Math.min(n,range.low),high:n});
    return;
  }
  if(event.target.id==='trackpad-vibrato'){
    settings.trackpad.vibrato=event.target.checked;
    trackpad.setVibrato(settings.trackpad.vibrato);
    save();
    updateTrackpadGuide();
    return;
  }
  trackpad.release();
  if(event.target.id==='trackpad-root' || event.target.id==='trackpad-scale'){
    useSongNotes(settings.trackpad,null);
    settings.trackpad.root=Number($('#trackpad-root').value);
    settings.trackpad.scale=$('#trackpad-scale').value;
  }
  settings.trackpad.mode=$('#trackpad-mode').value;
  settings.trackpad.octave=Number($('#trackpad-octave').value);
  save();
  renderTrackpad();
  updateOutput();
  midiPanel?.refresh();
});
const backingStop=$('#backing-stop');
function paintBacking() {
  const automatic=held.get(autoOwners[0]), index=automatic?.i ?? latched[0];
  const recorded=index==null && engine.loop.state==='playing';
  const visible=mode!=='chords' && !settings.tabletop.enabled && (index!=null || recorded);
  backingStop.hidden=!visible;
  if(!visible)return;
  const name=recorded?(engine.loop.bar || 1)+'/'+engine.loop.bars:automatic?.custom?.label??chord(index,0).name;
  backingStop.querySelector('strong').textContent=name;
  backingStop.querySelector('span').textContent=t(recorded?'stopPerformance':automatic?'stopSong':'releaseLatch');
  backingStop.title=[automatic?settings.loadedBanks.chords?.name:t(recorded?'performanceLoop':'latch'),name].filter(Boolean).join(' · ');
}
engine.loop.subscribe(paintBacking);
backingStop.onclick=()=>{
  if(held.get(autoOwners[0])?.custom)freeSets[0]?.stop();
  else if(held.has(autoOwners[0]))songControls[0]?.control.stop();
  else if(latched[0]!=null)unlatch(0);
  else if(engine.loop.state==='playing')engine.loop.stop();
};
function lightPads() {
  paintBacking();
  for(const el of all('.pad')) {
    const idx=Number(el.dataset.index);
    const part=el.dataset.part;
    const on=(basePart(part)==='chords' && latched[groupOf(part)]===idx) || [...held.values()].some(h=>h.mode===part && h.i===idx);
    el.classList.toggle('active',on);el.setAttribute('aria-pressed',String(on));
  }
  if(mode==='chords'||mode==='drums') {
    const last=[...held.values()].filter(h=>h.mode===mode).at(-1);
    const index=last?.i??(mode==='chords'?latched[0]:null);
    $('#note-readout').textContent=last?.custom?.label??(index==null?'—':mode==='chords'?chord(index).name:settings.drums[index].name||t(settings.drums[index].voice));
  }
  $('.signal').classList.toggle('hot',held.size>0||trackpadContacts.size>0||latched.some(i=>i!==null)||lastFrame?.active===true);
}
function lift(owner,changingStep=false) {
  if(!held.has(owner)) return;
  if(held.get(owner).mode==='test')engine.helperTestOff(owner);
  else engine.chordOff(owner,changingStep,autoOwners.includes(owner));
  held.delete(owner);
  if(!changingStep)lightPads();
}
function unlatch(group=0) {engine.chordOff(seatPart('latch',group),false,true);latched[group]=null;lightPads();}
function playPad(owner,i,part=mode) {
  const kind=basePart(part), group=groupOf(part), pads=profile(group);
  if(held.has(owner)||!['drums','chords'].includes(kind)||i<0||i>=visibleCount(part))return;
  const item={mode:part,i};
  if(kind==='chords'&&!chord(i,group).notes.length)return;
  if(kind==='chords'&&freeSets[group]?.recording&&(!pads.latch||latched[group]!==i)){
    freeSets[group].capture(padSnapshot(i,group));
  }
  if(kind==='chords'&&songControls[group]&&!showFree[group]){
    const control=songControls[group].control;
    if(i<control.length)pads.activeBank.songAnchor=control.page*visibleCount(part)+i;
    control.hit(i);
  }
  held.set(owner,item);
  if(kind==='drums') {
    const drum=pads.drums[i], revision=drumRevision[group];
    perform(()=>{if(revision===drumRevision[group] && drum===pads.drums[i])engine.drum(drum,110,'live',group);});
  } else if(pads.latch) {
    if(latched[group]===i) unlatch(group);
    else {
      latched[group]=i;
      perform(()=>{if(latched[group]===i)playChord(seatPart('latch',group),i,group);});
    }
  } else perform(()=>{if(held.get(owner)===item)playChord(owner,i,group);});
  lightPads();
}
function playChord(owner,index,group) {
  const pad=chord(index,group);
  engine.chordOn(owner,pad.notes,100,group,false,pad.sound);
}
// A long press on iOS can invoke the text loupe even with touch-action:none.
// Only these surfaces use pointer events for play. Leave native controls,
// page scrolling, text editing and assistive button clicks alone.
function protectPlaySurface(el) {
  const prevent = event => { if(event.cancelable)event.preventDefault(); };
  el.addEventListener('touchstart',prevent,{passive:false});
  el.addEventListener('selectstart',prevent);
  el.addEventListener('contextmenu',prevent);
  el.addEventListener('pointerdown',event=>{
    if(event.button!==0)return;
    const selection=document.getSelection();
    if(selection && !selection.isCollapsed && el.closest('.instrument,#table-stage')?.contains(selection.anchorNode)) {
      selection.removeAllRanges();
    }
  },true);
}
all('#trackpad-surface, #surface, #table-helper-surface').forEach(protectPlaySurface);

// Touch contacts on different windows must remain independent even if DOM
// focus moves or the browser releases implicit pointer capture early.
const contactEnds=new Map();
function endContact(e) {
  const end=contactEnds.get(e.pointerId);
  if(end){contactEnds.delete(e.pointerId);end();}
}
for(const event of ['pointerup','pointercancel'])document.addEventListener(event,endContact,true);
function bindHold(el,down,up) {
  protectPlaySurface(el);
  el.addEventListener('pointerdown',e=>{
    if(e.button!==0)return;
    e.preventDefault();endContact(e);
    const owner='p'+e.pointerId;
    contactEnds.set(e.pointerId,()=>up(owner));
    try{el.setPointerCapture(e.pointerId);}catch{}
    down(owner);
  });
  el.addEventListener('lostpointercapture',e=>{if(e.pointerType==='mouse' && e.buttons===0)endContact(e);});
  el.addEventListener('keydown',e=>{
    if(e.key!==' '&&e.key!=='Enter')return;
    e.preventDefault();if(!e.repeat) down('focus');
  });
  el.addEventListener('keyup',e=>{if(e.key===' '||e.key==='Enter'){e.preventDefault();up('focus');}});
  el.addEventListener('blur',()=>up('focus'));
  el.addEventListener('click',e=>{
    if(e.detail!==0 || e.defaultPrevented)return;
    down('assist');setTimeout(()=>up('assist'),190);
  });
}
function labelPad(el,part,i,c,d) {
  const isChord=basePart(part)==='chords';
  const control=isChord?songControls[groupOf(part)]?.control:null;
  el.querySelector('.pad-degree span').textContent=isChord?(control?(i<control.length?String(i+1):'↻ '+(i-control.length+1)):c.degree):'MIDI '+d.note;
  el.querySelector('strong').textContent=isChord?c.name:d.name||t(d.voice);
  el.title=(isChord?'':(i+1)+' · ')+el.querySelector('strong').textContent+' · '+shortcuts[i].toUpperCase();
  const beats=control?.padSteps[i]?.[1];
  const detail=beats ? Number(beats.toFixed(2))+' '+t(beats===1?'oneBeat':'beatCount') : t(c.quality);
  el.querySelector('small').textContent=isChord?(c.sound?soundName(c.sound,displayLanguage):detail):shortcuts[i].toUpperCase();
}
function makePads(grid=$('#pads'),part=mode) {
  grid.replaceChildren();
  grid.dataset.gridSize=padSide(part);
  for(let i=0;i<visibleCount(part);i++) {
    const el=document.createElement('button'), isChord=basePart(part)==='chords', c=chord(i,groupOf(part)), d=profile(groupOf(part)).drums[i];
    el.type='button';el.className='pad';el.disabled=isChord&&!c.notes.length;el.dataset.index=i;el.dataset.part=part;el.dataset[isChord?'chord':'drum']=isChord?i:d.voice;
    if(!isChord)placeDrum(el,i,padSide(part),profile(groupOf(part)).drumLayout);
    el.innerHTML='<span class="pad-degree"><span></span><i></i></span><strong></strong><small></small>';
    if(!isChord)el.querySelector('small').dataset.slot=String(i+1);
    labelPad(el,part,i,c,d);
    el.setAttribute('aria-keyshortcuts',shortcuts[i].toUpperCase());
    const padOwner=owner=>grid.id+':'+part+':'+i+':'+owner;
    bindHold(el,owner=>{if(el.parentNode===grid)playPad(padOwner(owner),i,part);},owner=>lift(padOwner(owner)));
    grid.append(el);
  }
  lightPads();
}
// The view size does not change the bank capacity. Only stop the grid whose
// pads are being replaced, including a pending audio start or latched chord.
function chooseGrid(part,side) {
  const group=editGroup(),pads=profile(group);
  if(side===pads.gridSizes[part])return;
  if(part==='chords'){songControls[group]?.control.stop();freeSets[group]?.stop();}
  if(mode==='trackpad')trackpad.release();
  clearPadHolds(seatPart(part,group));
  pads.gridSizes[part]=side;
  renderInstrument();
  save();
}
const sizePickers=['chords','drums','trackpad'].map(id=>{
  const host=$('#grid-size-'+id), part=id==='trackpad'?'drums':id;
  const label=document.createElement('span'), group=document.createElement('div');
  label.id=host.id+'-label';label.dataset.t=part==='chords'?'chordGrid':'drumGrid';
  group.setAttribute('role','group');group.setAttribute('aria-labelledby',label.id);
  host.append(label,group);
  for(const size of [3,4,5]){
    const button=document.createElement('button');
    button.type='button';button.dataset.size=size;button.textContent=size+'×'+size;
    button.onclick=()=>chooseGrid(part,size);
    group.append(button);
  }
  return {host,id,part,buttons:group.children};
});
function renderSizePickers(ensemble) {
  for(const {host,id,part,buttons} of sizePickers){
    host.hidden=id==='trackpad' ? mode!=='trackpad'||settings.trackpad.mode!=='drums' :
      !ensemble && mode!==part;
    const side=editProfile().gridSizes[part];
    for(const button of buttons){
      const size=Number(button.dataset.size);
      button.setAttribute('aria-pressed',String(size===side));
      button.title=t(['gridLarge','gridMedium','gridSmall'][size-3]);
      button.setAttribute('aria-label',button.textContent+' · '+button.title);
    }
  }
}
const patternLabel=id=>t(({root:'rootPattern',octave:'octavePattern',arp:'arpPattern'})[id]||id);
function renderChanges() {
  const state=editProfile().transition;
  $('#smooth-changes').checked=state.smooth;
  $('#restrike-common').checked=state.retriggerCommon;
  $('#change-tolerance').disabled=!state.smooth;
  $('#change-tolerance').value=state.toleranceMs;
  const value=state.toleranceMs+' ms';
  $('#change-tolerance').setAttribute('aria-valuetext',value);
  $('#change-ms').textContent=value;
}
function setChange(key,value) {
  const state=editProfile().transition;
  state[key]=value;
  engine.setTransition(state,editGroup());
  renderChanges();save();
}
$('#smooth-changes').onchange=e=>setChange('smooth',e.target.checked);
$('#change-tolerance').oninput=e=>setChange('toleranceMs',e.target.valueAsNumber);
$('#restrike-common').onchange=e=>setChange('retriggerCommon',e.target.checked);
function renderLanes() {
  const group=editGroup(),pads=profile(group);
  renderChanges();
  bindPartSound($('#rhythm-tone'),'rhythm');
  bindRhythmLink($('#rhythm-follow'));
  bindPartLevel($('#rhythm-level-row'),'rhythm');
  const host=$('#lanes');host.replaceChildren();
  for(const part of sequenceParts) {
    const lane=document.createElement('section'),state=pads.sequences[part];lane.className='lane '+part;
    lane.innerHTML='<div class="lane-top"><span class="lane-icon">'+icon(part==='arp'?'steps':'bass')+'</span><h3></h3><button class="switch" type="button" role="switch"><i></i></button></div><div class="steps" aria-hidden="true"></div><div class="lane-settings"><label><span></span><select></select></label><label><span></span><select></select></label></div>';
    lane.querySelector('h3').textContent=t(part);
    const btn=lane.querySelector('.switch');btn.id=part+'-enabled';btn.setAttribute('aria-checked',String(state.enabled));btn.setAttribute('aria-label',t(part));
    btn.onclick=()=>{state.enabled=!state.enabled;engine.setSequence(part,state,group);btn.setAttribute('aria-checked',String(state.enabled));
      if(!state.enabled) lane.querySelectorAll('.current').forEach(el=>el.classList.remove('current'));else void unlock();save();};
    const steps=lane.querySelector('.steps');steps.id=part+'-steps';
    const accents=new Set(groupSteps(settings.meter));
    steps.style.gridTemplateColumns='repeat('+Math.min(24,engine.seq.barSteps)+',1fr)';
    for(let i=0;i<engine.seq.barSteps;i++){const b=document.createElement('b');if(accents.has(i))b.className='beat';steps.append(b);}
    for(const [index,key] of ['pattern','rate'].entries()) {
      const label=lane.querySelectorAll('label')[index];const sel=label.querySelector('select');
      sel.id=part+'-'+(key==='rate'?'rate':'style');label.querySelector('span').textContent=t(key==='rate'?'rate':'style');
      selectOptions(sel,key==='rate'?['1/4','1/8','1/16']:PATTERNS[part],state[key],key==='rate'?v=>v:patternLabel);
      sel.onchange=()=>{state[key]=sel.value;engine.setSequence(part,state,group);save();};
    }
    const field=document.createElement('label'),caption=document.createElement('span'),sound=document.createElement('select');
    field.className='sound-option';caption.textContent=t('internalVoice');sound.id=part+'-sound';
    bindPartSound(sound,part);
    field.append(caption,sound);
    const level=document.createElement('label');level.className='part-level';
    bindPartLevel(level,part);
    lane.querySelector('.lane-settings').append(field,level);
    host.append(lane);
  }
  if(drumPatternView)drumPatternView.set(pads.drumPattern,displayLanguage);
  else drumPatternView=mountDrumPattern($('#drum-pattern'),{pattern:pads.drumPattern,lang:displayLanguage,onChange(pattern){
    const group=editGroup();
    profile(group).drumPattern=pattern;engine.setDrumPattern(group,pattern);save();
    if(pattern.enabled)void unlock();
  }});
  drumPatternView.step(-1);
}
let currentAirMirrors={};
let currentAirMapping = {};
const axisMeters = new Map();
function airMode() { return settings.source === 'depth' ? 'beam' : settings.airMode; }
function clearCoordinates() {
  for (const meter of axisMeters.values()) meter.textContent = '—';
  $('#depth-distance').hidden = true;
  $('#xr-readout').textContent = '';
}
function releaseFrame() {
  engine.airOff();for(const axis of axes) engine.releaseControl('helper','axis-'+axis);
  lastFrame=null;clearCoordinates();$('#surface').classList.remove('active');$('#surface-dot').style.cssText='';
  if(mode==='air'||mode==='helper')$('#note-readout').textContent='—';lightPads();
}
function handleFrame(frame) {
  if(!['air','helper'].includes(mode)||frame.source!==settings.source)return;
  if(!frame.active){releaseFrame();return;}
  lastFrame=frame;
  const assigned=mirroredAirFrame(frame,mode==='air'?currentAirMirrors:settings.helperMirrors);
  for (const [axis,meter] of axisMeters) {
    const value = Number.isFinite(assigned[axis]) ? Math.round(clamp(assigned[axis])*100)+'%' : '—';
    if (meter.textContent !== value) meter.textContent = value;
  }
  let readout;
  if(mode==='air') {
    const mapped=mapAirFrame(assigned,currentAirMapping,settings.root,settings.sensitivity,settings.airRange);
    if(engine.running) engine.air(mapped.pitch,mapped.level,mapped.controls);
    const note=Math.round(mapped.pitch);
    readout=noteNames[displayLanguage][note%12]+(Math.floor(note/12)-1);
  } else {
    if(engine.running) for(const axis of axes) {
      if(!Number.isFinite(assigned[axis]))continue;
      const target=settings.axes[axis],v=clamp(.5+(assigned[axis]-.5)*settings.sensitivity);
      if(target!=='off')engine.control('helper',target,target==='pitch'?2*v-1:v,'axis-'+axis);
    }
    readout=Math.round(assigned.x*100)+' / '+Math.round(assigned.y*100);
  }
  $('#note-readout').textContent=readout;
  if(frame.source==='depth' && Number.isFinite(frame.meters)) {
    const distance=frame.meters.toFixed(2)+' m';
    $('#depth-distance').hidden=false;$('#depth-distance').textContent=distance;
    $('#xr-readout').textContent=[...axisMeters].map(([axis,meter])=>axis.toUpperCase()+' '+meter.textContent).join(' · ')+' · '+distance;
  }
  const point=frame.palm ?? frame;
  const dot=$('#surface-dot');
  dot.style.left=(100*clamp(point.x))+'%';
  dot.style.top=(100*(1-clamp(point.y)))+'%';
  $('#surface').classList.add('active');$('.signal').classList.add('hot');
}
const sensors = new SensorInput({
  video:$('#camera'),overlayRoot:$('#depth-overlay'),onFrame(frame) {
    if (settings.tabletop.enabled) {
      if (!settings.tabletop.seats.air.visible) return;
      if (frame.active && Number.isFinite(frame.x) && Number.isFinite(frame.y)) {
        const angle=settings.tabletop.seats.air.angle;
        frame={...frame,...seatAxes(frame.x,frame.y,angle)};
        if(frame.palm) frame.palm=seatAxes(frame.palm.x,frame.palm.y,angle);
      }
    }
    handleFrame(frame);
  },
  onStatus({source,state,code}) {
    if(source!==settings.source)return;
    sensorState=state;sensorMessage=(source==='depth' && code==='unsupported')?'depth-unavailable':({ready:'sensorReady',stopped:'sensorStopped'})[code]||code;
    if(state==='error'||state==='stopped')releaseFrame();
    updateSensorUI();
  },
});
function stopSensor(){sensors.stop();surfacePointer=null;releaseFrame();sensorState='stopped';sensorMessage='';}
const cameraPreview=$('#camera');
function fitCameraPreview() {
  const surface=$('#surface');
  const {videoWidth,videoHeight}=cameraPreview;
  const hasImage=!cameraPreview.hidden && cameraPreview.srcObject !== null && videoWidth>0 && videoHeight>0;
  surface.classList.toggle('camera-fit',hasImage);
  if(hasImage) surface.style.setProperty('--camera-ratio',String(videoWidth/videoHeight));
  else surface.style.removeProperty('--camera-ratio');
}
for(const event of ['loadedmetadata','resize','emptied']) cameraPreview.addEventListener(event,fitCameraPreview);
function updateSensorUI() {
  const source=settings.source,active=['starting','ready'].includes(sensorState);
  const caps = sensors.capabilities();
  const depthUnavailable = source === 'depth' && !caps.depth;
  $('#sensor-start').hidden=source==='touch'||depthUnavailable;
  $('#sensor-start').textContent=t(active?'stopSensor':'startSensor');
  $('#sensor-calibrate').hidden=source==='touch'||depthUnavailable;
  $('#sensor-calibrate').disabled=sensorState!=='ready';
  const offerCamera=source==='depth'||(mode==='air'&&airMode()==='beam'&&source==='touch');
  $('#camera-fallback').hidden=!caps.camera||!offerCamera;
  $('#xr-camera-fallback').hidden=source!=='depth'||!caps.camera;
  $('#surface').dataset.source=source;
  cameraPreview.hidden=source!=='camera'||!active;
  fitCameraPreview();
  const hint=depthUnavailable ? 'depth-unavailable' : ({touch:'touchNow',camera:'cameraInfo',motion:'motionInfo',depth:'depthInfo'})[source];
  $('#sensor-status').textContent=[...new Set([hint,sensorMessage].filter(Boolean))].map(t).join(' ');
  $('#surface-mode').textContent=t(source);$('#surface').setAttribute('aria-label',t('surface'));
  $('#surface').setAttribute('role',source==='touch'?'button':'img');
  $('#surface').tabIndex=source==='touch'?0:-1;
  if(mode==='air')$('#play-title').textContent=t(airMode()==='beam'?'beam':'theremin');
  if(mode==='helper')$('#play-guide').textContent=t(settings.helperKeyboardMode==='notes'?'helperGuide':'helperControlsGuide');
  if(mode==='air')$('#play-guide').textContent=t(({camera:'cameraPlay',depth:'depthPlay',motion:'tiltPlay',touch:'touchPlay'})[source]);
}
function mapField(host,labelText,el) {
  const box=document.createElement('div'),label=document.createElement('label'),span=document.createElement('span');
  box.className='map-row';span.textContent=labelText;label.append(span,el);box.append(label);host.append(box);
}
function renderAxes() {
  const host=$('#axis-fields');
  host.replaceChildren();axisMeters.clear();
  currentAirMapping=airMapping(settings.airProfiles,airMode(),settings.source);
  currentAirMirrors=airMirrors(settings.airMirrors,airMode(),settings.source);
  const mapping=mode==='air'?currentAirMapping:settings.axes;
  const available=Object.keys(mapping).filter(axis=>axis!=='z'||settings.source!=='touch');
  const labels=settings.source==='motion'?{x:'tiltX',y:'tiltY',z:'tiltZ'}:
    {x:'horizontal',y:'vertical',z:settings.source==='depth'?'distance':'handSize'};
  const selects = new Map();
  for (const axis of available) {
    const field=document.createElement('div'),label=document.createElement('label');
    const meter=document.createElement('span'),sel=document.createElement('select');
    sel.id=(mode==='air'?'air-axis-':'axis-')+axis;
    label.htmlFor=sel.id;label.textContent=axis.toUpperCase()+' · '+t(labels[axis]);
    meter.id='axis-value-'+axis;meter.className='axis-value';meter.textContent='—';
    selectOptions(sel,mode==='air'?AIR_TARGETS:targets,mapping[axis],key=>t(mode==='air'?({note:'airNote',expression:'airLevel'})[key]||key:key));
    sel.onchange=()=>{
      if(mode==='air'){
        releaseFrame();
        settings.airProfiles=assignAirAxis(settings.airProfiles,airMode(),settings.source,axis,sel.value);
        currentAirMapping=airMapping(settings.airProfiles,airMode(),settings.source);
        for (const [name,select] of selects) select.value=currentAirMapping[name];
      } else {
        engine.releaseControl('helper','axis-'+axis);
        settings.axes[axis]=sel.value;
      }
      save();
    };
    selects.set(axis,sel);axisMeters.set(axis,meter);
    field.append(label,meter,sel);
    {
      const mirrorLabel=document.createElement('label'),toggle=document.createElement('input');
      toggle.type='checkbox';toggle.id=(mode==='air'?'air-mirror-':'helper-mirror-')+axis;toggle.checked=(mode==='air'?currentAirMirrors:settings.helperMirrors)[axis];
      mirrorLabel.className='axis-mirror';
      mirrorLabel.append(toggle, t('mirrorAxis')+' '+axis.toUpperCase());
      toggle.onchange=()=>{
        if(mode==='air'){
          settings.airMirrors=setAirMirror(settings.airMirrors,airMode(),settings.source,axis,toggle.checked);
          currentAirMirrors=airMirrors(settings.airMirrors,airMode(),settings.source);
        }else {settings.helperMirrors[axis]=toggle.checked;table?.text();}
        save();
        if(lastFrame)handleFrame(lastFrame);
      };
      field.append(mirrorLabel);
    }
    host.append(field);
  }
}
function renderMapping() {
  const fields=$('#mapping-fields'),host=document.createDocumentFragment();
  const existingTest=mode==='helper' ? $('#helper-test') : null;
  fields.hidden=false;
  for(const field of [...fields.children])if(field!==existingTest)field.remove();
  $('#air-mode-row').hidden=mode!=='air';
  if(mode==='air')selectOptions($('#air-mode'),['thereminMode','beam'],airMode());
  renderAxes();
  if(mode==='air'){
    const range=airNoteRange(settings.airRange,settings.root);
    for(const [key,title] of [['low','lowestNote'],['high','highestNote']]){
      const select=document.createElement('select');select.id='air-note-'+key;
      selectOptions(select,Array.from({length:128},(_,n)=>n),range[key],n=>pitchName(n,displayLanguage,true)+' · '+n);
      select.onchange=()=>{
        const n=Number(select.value);
        engine.setNoteRange('air',key==='low'?{low:n,high:Math.max(n,range.high)}:{low:Math.min(n,range.low),high:n});
      };
      mapField(host,t(title),select);
    }
    const reset=document.createElement('button');reset.type='button';reset.id='air-range-reset';
    reset.textContent=t('followRoot');reset.disabled=!settings.airRange;
    reset.onclick=()=>engine.setNoteRange('air',null);
    host.append(reset);
  }
  if(settings.source==='camera'){
    const sel=document.createElement('select');sel.id='camera-facing';selectOptions(sel,['user','environment'],settings.facing,v=>t(v==='user'?'front':'rear'));
    sel.onchange=()=>{stopSensor();settings.facing=sel.value;save();updateSensorUI();};mapField(host,t('lens'),sel);
  }
  const slider=document.createElement('input');slider.type='range';slider.id='sensitivity';slider.min='.25';slider.max='2';slider.step='.05';slider.value=settings.sensitivity;
  slider.oninput=()=>{settings.sensitivity=Number(slider.value);save();};mapField(host,t('sensitivity'),slider);
  fields.prepend(host);
  if(existingTest)existingTest.textContent=t('testNote');
  else if(mode==='helper'){
    const btn=document.createElement('button');btn.id='helper-test';btn.textContent=t('testNote');btn.type='button';fields.append(btn);
    bindHold(btn,id=>{
      const owner='test-'+id;const item={mode:'test'};held.set(owner,item);btn.classList.add('active');
      perform(()=>{if(held.get(owner)===item)engine.helperTestOn(owner,60+settings.root);});
    },id=>{lift('test-'+id);btn.classList.toggle('active',[...held.values()].some(h=>h.mode==='test'));});
  }
}
const trackpadPart=()=>settings.trackpad.mode==='drums'?'drums':'trackpad';
function updateOutput() {
  midiPanel?.refresh();
  const route=engine.routes[mode==='trackpad'?trackpadPart():mode];
  if (route.mode==='internal') $('#deck-right').textContent=t('builtInSound');
  else $('#deck-right').textContent=(route.mode==='both'?t('builtInAndMidi'):'MIDI')+' · CH '+String(route.channel).padStart(2,'0');
  $('#air-speaker').hidden=mode!=='air'||route.mode!=='midi';
}
function renderInstrument(languageOnly=false) {
  const pads=editProfile();
  $('#table-bank-group').value=String(editGroup());
  const isKeys=mode==='chords'||mode==='drums';
  $('#instrument').dataset.mode=mode;
  for(const btn of all('[data-tab]'))btn.setAttribute('aria-pressed',String(btn.dataset.tab===mode));
  const ensemble=settings.tabletop.enabled;
  const chordSettings=mode==='chords'||ensemble;
  const activeSong=chordSettings?resolveSong(pads.activeBank):null;
  $('#pocket-song-key').hidden=!activeSong;
  $('#pocket-song-key').textContent=activeSong?songKeyCaption(activeSong,displayLanguage):'';
  renderSizePickers(ensemble);
  for(const group of [0,1]){
    const visible=chordSettings && group===editGroup();
    syncSongSet(group,visible);
    syncFreeSets(group,visible);
  }
  $('#pocket-switch-sets').hidden=!chordSettings||!songControls[editGroup()];
  $('#pocket-switch-sets').textContent=showFree[editGroup()]?
    (displayLanguage==='tr'?'Şarkı setlerine dön':'Back to song sets'):(displayLanguage==='tr'?'Setlerim':'My sets');
  $('#helper-keyboard-row').hidden=mode!=='helper'||ensemble;
  $('#helper-keyboard-mode').value=settings.helperKeyboardMode;
  const isTrackpad=mode==='trackpad';
  $('#trackpad-pane').hidden=!isTrackpad;
  $('#keys-pane').hidden=!isKeys&&!ensemble;$('#sensor-pane').hidden=isKeys||isTrackpad;
  scaleStudio.refresh('chords',chordSettings);
  $('#key-controls').hidden=!chordSettings;$('#bank-options').hidden=!isKeys&&!ensemble;
  $('#pads').hidden=ensemble;$('#open-pad-library').hidden=ensemble;
  $('#voicing-row').hidden=$('#pad-edit').hidden=$('#chord-direct').hidden=!chordSettings;
  $('#drum-edit').hidden=mode!=='drums'&&!ensemble;paintDirect();
  $('#chord-sound-row').hidden=$('#chord-level-row').hidden=!chordSettings;
  const bankSwitch=$('#chord-sound-row').nextElementSibling;
  if(bankSwitch?.classList.contains('studio-bank-switch'))bankSwitch.hidden=!chordSettings;
  $('#drum-tone-row').hidden=mode!=='drums'&&!ensemble;
  $('#open-pad-library').textContent=t(mode==='drums'?'trackpadKits':'padPresets');
  if(chordSettings) {
    bindPartSound($('#chord-sound'),'chords');
    refreshPocketBank?.();
    bindPartLevel($('#chord-level-row'),'chords');
  }
  if(mode==='drums'||ensemble)fillTones($('#drum-tone'),pads.drumTone);
  const title={chords:'chordBank',drums:'drumBank',air:'theremin',helper:'expressionPad',trackpad:'trackpad'};
  $('#return-scale').hidden=!chordSettings||!pads.activeBank;
  $('#play-title').textContent=pads.loadedBanks[mode]?.name||t(title[mode]);$('#deck-label').textContent=t(({chords:'poly',drums:'perc',air:'continuous',helper:'controller',trackpad:'poly'})[mode]);
  updateOutput();
  if(!languageOnly)$('#note-readout').textContent='—';
  $('#latch').setAttribute('aria-pressed',String(pads.latch));
  if(isKeys||ensemble) {
    selectOptions($('#root'),[...Array(12).keys()],pads.root,v=>noteNames[displayLanguage][v]);fillScales();selectOptions($('#voicing'),voicings,pads.voicing);
    if(isKeys){
      $('#play-guide').textContent=t(mode==='drums'?'drumGuide':pads.latch?'latchGuide':'chordGuide');if(!languageOnly)makePads();
    }
  }
  if(isTrackpad)renderTrackpad(languageOnly);
  else if(!isKeys) {selectOptions($('#source'),['touch','motion','camera','depth'],settings.source);renderMapping();updateSensorUI();}
  table?.refresh();
  if(languageOnly) {
    for(const el of all('.pad[data-part]')){
      const {part,index}=el.dataset,group=groupOf(part);
      labelPad(el,part,index,chord(Number(index),group),profile(group).drums[index]);
    }
    lightPads();
  }
  paintBacking();
}
// A surface owns live contacts only. Song timers, latched chords and recorded
// loops belong to the transport and must outlive the panel that started them.
function releaseHands() {
  scaleStudio.stop();
  midiPanel?.releaseGestures();
  trackpad.release();
  contactEnds.clear();
  drumRevision[0]++;drumRevision[1]++;
  table?.clearHelper();
  for(const owner of [...held.keys()])if(!autoOwners.includes(owner))lift(owner);
  surfacePointer=null;
  if(settings.source==='touch')releaseFrame();
}
function panic() {
  for(const sets of freeSets)sets?.stop();
  for(const slot of songControls)slot?.control.stop();
  midiPanel?.reset();mixer?.silenceReceiver();mixer?.stopPitchCheck();epoch++;pendingStart=null;stopSensor();releaseHands();unlatch();unlatch(1);engine.panic();
  all('.steps .current').forEach(el=>el.classList.remove('current'));updateSensorUI();signal('released');
}
const loopView=mountPerformanceLoop($('#performance-loop'),{loop:engine.loop,lang:()=>displayLanguage,start:unlock});
// Both pad sets play over the same transport, with independent saved beats.
function setSessionMeter(value){
  if(engine.loop.state!=='idle')return false;
  settings.meter=value;
  for(const group of [0,1]){
    const pads=profile(group);
    pads.drumPattern=withMeter(pads.drumPattern,value);
    engine.setDrumPattern(group,pads.drumPattern);
  }
  engine.seq.setMeter(value);
}
setSessionMeter(settings.meter);
const meterView=mountMeter($('#session-meter'),{value:settings.meter,lang:displayLanguage,onChange(value){
  if(setSessionMeter(value)===false)return false;
  renderLanes();save();
}});
engine.loop.subscribe(()=>meterView.lock(engine.loop.state!=='idle'));
function applySongRhythm(song,group){
  const rhythm=songRhythm(song);
  if(!Number.isFinite(rhythm?.bpm))return;
  setTempo(rhythm.bpm);
  if(engine.loop.state==='idle'){
    if(rhythm.meter && meterKey(settings.meter)!==meterKey(rhythm.meter)){
      setSessionMeter(rhythm.meter);
      meterView.set(settings.meter,displayLanguage);
    }
    const pads=profile(group);
    if(rhythm.style){
      pads.drumPattern=chooseDrumStyle(pads.drumPattern,rhythm.style);
      engine.setDrumPattern(group,pads.drumPattern);
    }
    renderLanes();
  }
  window.dispatchEvent(new CustomEvent('tihulu-song-tempo',{detail:engine.loop.state==='idle'?rhythm:{bpm:rhythm.bpm}}));
}
window.addEventListener('tihulu-session-meter',({detail})=>{
  const value=detail?.meter;
  if(!validSignature(value?.numerator,value?.denominator) || !validGroups(value.groups,value.numerator) ||
     meterKey(settings.meter)===meterKey(value) || setSessionMeter(normalizeMeter(value))===false)return;
  meterView.set(settings.meter,displayLanguage);
  renderLanes();save();
});
function renderText(languageOnly=false){
  meterView.set(settings.meter,displayLanguage);
  midiPanel?.refresh();
  loopView.render();
  document.documentElement.lang=displayLanguage;
  all('[data-t]').forEach(el=>el.textContent=t(el.dataset.t));
  if($('#mixer').open)renderPartMix();
  $('#lang').innerHTML='<span class="'+(displayLanguage==='tr'?'dim':'')+'">EN</span> / <span class="'+(displayLanguage==='en'?'dim':'')+'">TR</span>';
  $('#lang').setAttribute('aria-label',displayLanguage==='en'?'Türkçeye geç':'Switch to English');
  $('.tabs').setAttribute('aria-label',t('instruments'));$('#panic').title=t('panic');$('#panic').setAttribute('aria-label',t('panic'));
  $('#mixer-close').setAttribute('aria-label',t('close'));audioUI();signal(signalKey);renderInstrument(languageOnly);renderLanes();mixer?.render();table?.text();
}
for(const el of all('[data-icon]'))el.innerHTML=icon(el.dataset.icon);
for(const group of [0,1]){
  const pads=profile(group);
  engine.setTransition(pads.transition,group);
  engine.setPartSound('chords',pads.sound,group);engine.setDrumTone(pads.drumTone,group);
  engine.setRhythmTone(pads.rhythmTone,group);
  for(const part of MIX_PARTS)engine.setPartLevel(part,pads.levels[part],group);
  for(const part of sequenceParts) {
    engine.setPartSound(part,pads.sequences[part].sound,group);
    engine.setSequence(part,pads.sequences[part],group);
  }
  engine.setDirectChords(pads.directChords,group);
}
engine.setPartSound('trackpad',currentTrackpad().score?.sound??settings.trackpad.sound);
$('#table-bank-group').onchange=e=>{settings.tabletop.editGroup=Number(e.target.value)===1?1:0;save();renderInstrument();renderLanes();};
function setTempo(bpm) {
  settings.tempo=bpm;
  $('#tempo').value=bpm;
  engine.setTempo(bpm);
}
setTempo(settings.tempo);
$('#tempo').onchange=()=>{setTempo(clamp(Math.round(Number($('#tempo').value)||110),40,240));save();};
$('#lang').onclick=()=>{releaseHands();settings.lang=displayLanguage=displayLanguage==='en'?'tr':'en';save();renderText(true);};
window.addEventListener('tihulu-performance-language',({detail})=>{
  if((detail==='en'||detail==='tr') && detail!==displayLanguage){displayLanguage=detail;renderText(true);}
});
$('#audio-start').onclick=()=>{void unlock();};$('#panic').onclick=panic;
function syncHelperKeyboard() {
  const active=mode==='helper' && !settings.tabletop.enabled;
  engine.setHelperKeyboardThrough(active && settings.helperKeyboardMode==='notes');
  if(active) void unlock();
}
$('#helper-keyboard-mode').onchange=e=>{
  settings.helperKeyboardMode=e.target.value;syncHelperKeyboard();save();updateSensorUI();
};
$('#midi-input').addEventListener('change',e=>{
  if(mode==='helper' && e.target.value) void unlock();
});
for(const btn of all('[data-tab]'))btn.onclick=()=>{
  if(settings.tabletop.enabled || mode===btn.dataset.tab)return;
  stopSensor();releaseHands();mode=btn.dataset.tab;syncHelperKeyboard();renderInstrument();
};
makePadEditor({preview,settings:{get lang(){return displayLanguage;},get root(){return editProfile().root;},get sound(){return editProfile().sound;}},t,getPad:chord,getCount:()=>visibleCount(seatPart('chords')),
  onSave(i,pad){editSongPad(i,pad);},
  onReset(i){editSongPad(i,null);},
});
function padSnapshot(index,group){
  const pad=chord(index,group);
  return {index,label:pad.name,notes:pad.notes,sound:pad.sound};
}
function syncFreeSets(group,visible) {
  const host=$('#pocket-custom-'+group),song=songControls[group];
  if(!song)showFree[group]=false;
  if(song && showFree[group])$('#pocket-sets-'+group).hidden=true;
  host.hidden=!visible || !!song && !showFree[group];
  if(host.hidden){
    if(freeSets[group]?.recording)freeSets[group].stop();
    return;
  }
  if(freeSets[group]){freeSets[group].refresh();return;}
  const part=seatPart('chords',group),owner=autoOwners[group];
  freeSets[group]=mountCustomSets(host,{
    scope:pocketScope(group),language:()=>displayLanguage,bpm:()=>settings.tempo,
    scoreClock:mixer.scores.clock(group,owner,()=>performanceReady() || unlock()),
    pads:()=>Array.from({length:visibleCount(part)},(_,i)=>padSnapshot(i,group)),
    onPlay(step){
      if(latched[group]!=null)unlatch(group);
      const pad=step.index<visibleCount(part)?chord(step.index,group):null;
      const matches=pad&&pad.notes.length===step.notes.length&&pad.notes.every((v,i)=>v===step.notes[i]);
      const item={mode:part,i:matches?step.index:-1,custom:step};
      held.set(owner,item);
      engine.chordOn(owner,step.notes,100,group,false,step.sound);
      queueMicrotask(lightPads);
    },
    onRelease(continuing){if(held.get(owner)?.custom)lift(owner,continuing);}
  });
}
$('#pocket-switch-sets').onclick=()=>{
  const group=editGroup();
  if(showFree[group])freeSets[group]?.stop();
  else songControls[group]?.control.stop();
  showFree[group]=!showFree[group];
  renderInstrument();
  if(showFree[group])freeSets[group].open();
};
function syncSongSet(group,visible) {
  const host=$('#pocket-sets-'+group), pads=profile(group), bank=pads.activeBank;
  const slot=songControls[group],side=pads.gridSizes.chords,count=gridCount(side);
  if(slot && (slot.bank!==bank || slot.side!==side)) {
    slot.control.destroy();
    songControls[group]=null;
  }
  host.hidden=!visible || !bank?.songId;
  if(songControls[group]){
    if(visible) songControls[group].control.refresh();
    return;
  }
  if(host.hidden)return;
  const song=resolveSong(bank);
  if(!song){host.hidden=true;return;}
  resizeSong(bank,song,group,side);
  const part=seatPart('chords',group),owner=autoOwners[group];
  function songPad(chord,index){
    const base=asSongPad(chord),edit=bank.overrides[index];
    return edit?.base===JSON.stringify(base)?edit.pad:base;
  }
  function show(chords,page){
    clearPadHolds(part);
    bank.songPage=page;bank.legacyLayout=control.legacyLayout;
    if(Math.floor(bank.songAnchor/count)!==page)bank.songAnchor=page*count;
    bank.pads={};
    chords.forEach((chord,i)=>{
      bank.pads[i]=songPad(chord,page*count+i);
    });
    for(const el of all('.pad[data-part="'+part+'"]')) {
      const i=Number(el.dataset.index);
      labelPad(el,part,i,chord(i,group),pads.drums[i]);
    }
    table?.refresh();save();
  }
  const control=mountSongSets(host,{
    song,scope:pocketScope(group),size:count,page:bank.songPage,retainLayout:bank.legacyLayout,
    scoreClock:mixer.scores.clock(group,owner,()=>performanceReady() || unlock(),
      step=>songPad(step.chord,step.index)?.notes),
    bpm:()=>settings.tempo,language:()=>displayLanguage,
    labels:()=>Array.from({length:count},(_,i)=>bank.pads[i]?.name),
    onPage:show,
    onPlay(i){
      bank.songAnchor=bank.songPage*count+i;
      if(latched[group]!=null)unlatch(group);
      const item={mode:part,i};
      held.set(owner,item);
      playChord(owner,i,group);
      queueMicrotask(lightPads);
    },
    onRelease(){lift(owner,control.playing);}
  });
  songControls[group]={control,bank,side};
  // Only saved edits matching the same underlying chord may override a new
  // arrangement. This also maps a restored bank onto a shorter edited score.
  show(control.chords,control.page);
  control.refresh();
}
function editSongPad(i,pad) {
  const bank=editProfile().activeBank, control=songControls[editGroup()]?.control;
  control?.stop();
  clearPadHolds(seatPart('chords'));
  const slots=editablePads();
  if(control){
    const index=bank.songPage*gridCount(bank.songSize)+i, base=asSongPad(control.chords[i]);
    if(pad)bank.overrides[index]={base:JSON.stringify(base),pad};
    else delete bank.overrides[index];
    slots[i]=pad??base;
  }else if(pad)slots[i]=pad;
  else delete slots[i];
  save();renderInstrument();
}
function editablePads() {
  const pads=editProfile();
  if(pads.activeBank)return pads.activeBank.pads;
  return pads.customBanks[currentBank(pads)]??={};
}
function clearPadHolds(part) {
  const group=groupOf(part);
  if(basePart(part)==='drums')drumRevision[group]++;
  else if(basePart(part)==='chords')freeSets[group]?.stop();
  for(const [owner,item] of held)if(item.mode===part)lift(owner);
  if(basePart(part)==='chords')unlatch(group);
}
function paintDirect() {
  const enabled=editProfile().directChords;
  $('#chord-direct').setAttribute('aria-pressed',String(enabled));
  $('#chord-direct').textContent=t(enabled?'directOn':'directOff');
}
function setScale(id,root=editProfile().root) {
  const pads=editProfile();
  clearPadHolds(seatPart('chords'));pads.activeBank=null;pads.loadedBanks.chords=null;
  pads.scale=id;pads.root=root;save();renderInstrument();
}
function currentPadBank(part) {
  const pads=editProfile();
  if(part==='drums')return expandedDrums(pads.drums);
  return chordBank({...pads.activeBank,scale:pads.scale,tonic:pads.activeBank?.tonic??(60+pads.root),
    sound:pads.sound,voicing:pads.voicing,tuning:currentTuning(pads),pads:pads.activeBank?.pads??pads.customBanks[currentBank(pads)]});
}
const openPadLibrary=makePadLibrary({t,language:()=>displayLanguage,getGroup:editGroup,getGridSize:()=>editProfile().gridSizes.chords,getPart:()=>mode,getBank:currentPadBank,
  getDrumTone:()=>editProfile().drumTone,
  getDrumLayout:()=>editProfile().drumLayout,
  loaded:part=>editProfile().loadedBanks[part],
  setLoaded(part,info){editProfile().loadedBanks[part]=info;if(mode===part)$('#play-title').textContent=info.name;save();},
  loadBank(part,bank,info,songBpm,kit,drumLayout){
    const pads=editProfile();
    if(part==='chords')showFree[editGroup()]=false;
    clearPadHolds(seatPart(part));
    if(part==='drums') {
      pads.drums=expandedDrums(bank);
      pads.drumLayout=drumLayout;
      pads.drumTone=drumTone(kit);engine.setDrumTone(pads.drumTone,editGroup());
      syncRhythmTone();
    }
    else {
      pads.activeBank=chordBank(bank);pads.root=bank.tonic%12;pads.scale=bank.scale;pads.voicing=bank.voicing;
      // Imported songs and old presets without an instrument use the active bank sound.
      if(pads.activeBank.sound) {
        pads.sound=pads.activeBank.sound;
        engine.setPartSound('chords',pads.sound,editGroup());
      }
    }
    if(part==='chords' && Number.isFinite(songBpm))applySongRhythm(resolveSong(bank),editGroup());
    pads.loadedBanks[part]=info;save();renderInstrument();
  }
});
const openDrumEditor=makeDrumEditor({t,getDrumLayout:()=>editProfile().drumLayout,read:()=>editProfile().drums.slice(0,visibleCount(seatPart('drums'))),assign(i,pad){editProfile().drums[i]=pad;save();renderInstrument();}});
$('#trackpad-edit-drums').onclick=openDrumEditor;
$('#trackpad-kits').onclick=()=>openPadLibrary('drums','kits');
$('#chord-direct').onclick=()=>{
  const pads=editProfile();pads.directChords=!pads.directChords;
  engine.setDirectChords(pads.directChords,editGroup());paintDirect();save();
};
$('#voicing').onchange=()=>{
  clearPadHolds(seatPart('chords'));
  const pads=editProfile();pads.voicing=$('#voicing').value;
  if(pads.activeBank)pads.activeBank.voicing=pads.voicing;
  save();renderInstrument();
};
$('#return-scale').onclick=()=>setScale(editProfile().scale);
$('#scale-family').onchange=e=>{const family=e.target.value;if(family==='world')fillScales('world','');else setScale(WORLD_SCALES.find(row=>scaleFamily(row)===family).id);};
$('#scale-tradition').onchange=e=>{if(e.target.value)setScale(WORLD_SCALES.find(row=>row.group===e.target.value).id);else fillScales('world','');};
$('#root').onchange=()=>setScale(editProfile().scale,Number($('#root').value));
$('#scale').onchange=()=>setScale($('#scale').value);
$('#latch').onclick=()=>{
  const pads=editProfile();clearPadHolds(seatPart('chords'));pads.latch=!pads.latch;save();renderInstrument();
};
function selectSource(source) {
  stopSensor();if(!settings.tabletop.enabled)releaseHands();settings.source=source;renderInstrument();
}
$('#source').onchange=()=>selectSource($('#source').value);
$('#air-mode').onchange=()=>{
  const desired=$('#air-mode').value;
  releaseFrame();settings.airMode=desired;
  if(settings.source==='depth'&&desired!=='beam')selectSource('touch');
  else renderInstrument();
  save();
};
function startSensor() {
  const started=sensors.start(settings.source,{facingMode:settings.facing});
  void unlock().then(ok=>{if(ok && lastFrame)handleFrame(lastFrame);});
  void started.catch(()=>{sensorState='error';sensorMessage='interrupted';updateSensorUI();});
}
$('#sensor-start').onclick=()=>{
  if(sensorState==='starting'||sensorState==='ready'){stopSensor();updateSensorUI();return;}
  startSensor();
};
function useHandCamera() {
  if(mode==='air')settings.airMode='beam';
  selectSource('camera');save();startSensor();
}
$('#camera-fallback').onclick=useHandCamera;
$('#xr-camera-fallback').onclick=useHandCamera;
$('#air-speaker').onclick=()=>{
  mixer.setRouteMode('air',engine.routes.air.output?'both':'internal');
  void unlock();
};
$('#xr-stop').onclick=()=>{stopSensor();updateSensorUI();};
$('#sensor-calibrate').onclick=()=>{sensorMessage=sensors.calibrate()?'neutralSet':'needSample';updateSensorUI();};
const surface=$('#surface');
function touchFrame(e) {
  const angle=settings.tabletop.enabled?settings.tabletop.seats.air.angle:0;
  return {source:'touch',active:true,...surfacePoint(e,surface,angle)};
}
surface.onpointerdown=e=>{
  if(settings.source!=='touch'||surfacePointer!==null||e.button!==0)return;
  e.preventDefault();surfacePointer=e.pointerId;try{surface.setPointerCapture(e.pointerId);}catch{}
  const frame=touchFrame(e);handleFrame(frame);if(!performanceReady())perform(()=>{if(lastFrame?.source==='touch')handleFrame(lastFrame);});
};
surface.onpointermove=e=>{if(surfacePointer===e.pointerId)handleFrame(touchFrame(e));};
function endTouch(e){if(surfacePointer===e.pointerId){surfacePointer=null;releaseFrame();}}
for(const type of ['pointerup','pointercancel'])document.addEventListener(type,endTouch,true);
surface.addEventListener('lostpointercapture',e=>{if(e.pointerType==='mouse' && e.buttons===0)endTouch(e);});
surface.onkeydown=e=>{
  if(settings.source!=='touch'||![' ','Enter','ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))return;
  e.preventDefault();const f=lastFrame||{source:'touch',active:true,x:.5,y:.5};const next={...f,x:clamp(f.x+(e.key==='ArrowRight'?.05:e.key==='ArrowLeft'?-.05:0)),y:clamp(f.y+(e.key==='ArrowUp'?.05:e.key==='ArrowDown'?-.05:0))};
  handleFrame(next);if(!performanceReady())perform(()=>{if(lastFrame)handleFrame(lastFrame);});
};
surface.onkeyup=e=>{if(surfacePointer===null && [' ','Enter','ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))releaseFrame();};
surface.onblur=()=>{if(settings.source==='touch' && surfacePointer===null)releaseFrame();};
document.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&!document.querySelector('dialog[open]')){panic();return;}
  if(e.altKey||e.ctrlKey||e.metaKey||e.repeat||e.target.closest('dialog,input,select,textarea')||$('#mixer').open)return;
  const i=shortcuts.indexOf(e.key.toLowerCase());
  if(i!==-1 && ['chords','drums'].includes(mode) && i<visibleCount(mode)){e.preventDefault();playPad('key-'+i,i);}
});
document.addEventListener('keyup',e=>{const i=shortcuts.indexOf(e.key.toLowerCase());if(i!==-1)lift('key-'+i);});
document.addEventListener('visibilitychange',()=>{if(document.hidden)releaseHands();});
releaseOnStudioBlur(releaseHands);
document.addEventListener('freeze',()=>{panic();mixer.closeReceiver();});
window.addEventListener('pagehide',()=>{panic();mixer.closeReceiver();});
mixer=makeMixer({engine,t,getLanguage:()=>displayLanguage,trackpadPart,onSignal:signal,onChange:updateOutput,
  onProfileChange:()=>midiPanel?.refresh(),getReceiverProfile:receiverInstrumentProfiles});
table=createTabletop({settings,translate:t,save,engine,perform,bindHold,
  active:()=>settings.tabletop.enabled && settings.tabletop.seats.helper.visible,
  renderBank:makePads,
  openBank(part){settings.tabletop.editGroup=groupOf(part);save();renderInstrument();renderLanes();openPadLibrary(basePart(part));},
  bankSignature(part){
    const pads=profile(groupOf(part));
    return JSON.stringify(basePart(part)==='drums'?[pads.gridSizes.drums,pads.drumLayout,pads.drums]:
      [pads.gridSizes.chords,pads.root,pads.scale,pads.voicing,currentTuning(pads),pads.activeBank?.pads,pads.customBanks[currentBank(pads)]]);
  },
  enter() {
    resumeTabletop=false;
    soloMode=mode;stopSensor();releaseHands();mode='air';syncHelperKeyboard();renderInstrument();renderLanes();
  },
  exit() {
    // The second bank has no controls in solo mode. Retire only that bank.
    songControls[1]?.control.stop();freeSets[1]?.stop();unlatch(1);
    stopSensor();releaseHands();mode=soloMode;syncHelperKeyboard();renderInstrument();renderLanes();
  },
  releasePart(part,reason) {
    if(part==='air'){
      if(reason==='rotate'){surfacePointer=null;releaseFrame();}
      else stopSensor();
      updateSensorUI();return;
    }
    // Repainting or rotating a Tabletop seat retires contacts on the old
    // surface. It must not turn off the transport or a chord lock.
    if(basePart(part)==='drums')clearPadHolds(part);
    else for(const [owner,item] of held)if(item.mode===part && owner!==autoOwners[groupOf(part)])lift(owner);
  },
});
midiPanel=mountMidiPanel($('#pocket-midi-panel'),{engine,perform,language:()=>displayLanguage,
  currentPart:()=>mode==='trackpad'?trackpadPart():mode,getProfile:route=>mixer.profileFor(route),getDefaultNoteRange:defaultPanelNoteRange});
window.addEventListener('tihulu-host-context',instrumentProfilesChanged);
renderText();table.start();
document.body.dataset.pocketReady='true';
