import {installStudioSwitch,warmRange} from '../shared/studio-bank.mjs';
import {createMidiPanel,mountMidiPanel} from '../mobile-studio/midi-panel.js';
import {profilesFromHost,selectInstrumentProfile,ProgramProfiles} from '../mobile-studio/instrument-profiles.js';
import {attachRumble,findRumblePad} from './rumble.mjs?v=rumble-max-2';
import {mountPitchCheck} from '../shared/pitch-check.js';
import {releaseOnStudioBlur} from '../shared/performance-embed.js';
import {PerformanceLoop, mountPerformanceLoop} from './performance-loop.mjs';
import {performanceTimers} from './performance-timers.mjs';
import {mountMeter} from '../camera/meter-editor.mjs';
import {barSteps,groupSteps,normalizeMeter,meterKey,validSignature,validGroups} from '../camera/meter.mjs';
import {syncAccompaniment,mountGamepadAccompaniment,lanePlayer,normalizeAccompaniment} from './gamepad-accompaniment.js?v=drum-kits-1';
import {drumsAtStep,withMeter,chooseDrumStyle} from './drum-pattern.mjs?v=drum-kits-1';
// SPDX-License-Identifier: AGPL-3.0-or-later
import {openSongPresets, SONG_BUTTONS, songButtons, songSlots, songScope, playerSong, rememberSongEdits, restoreSongButtons, retainSongLayout} from './song-presets.js?v=song-tempos-1';
import {mountSongSets} from '../camera/song-sets.mjs';
import {mountCustomSets} from '../camera/custom-sets.mjs';
import {linkScoreClock,syncLinkedScore} from '../camera/linked-score.mjs';
import {normalizeBank,applyBank,tonesForDegree,renderWorld,renderDegreePicker,selectedScale,scaleFields,formatPitch,midiMembers,midiMainChannel,mpeMembers,playsPitches,midiTuningOptions,midiControlTarget,midiTuningMode} from './world-bank.js?v=xbox-tuning-1';
import {getScale,scaleLabel} from '../shared/world-scales.js';
import { createGamepadPolling } from './gamepad-polling.js';
import { logicJamChannels } from './logic-jam.js?v=xbox-tuning-1';
import { Sequencer, SEQUENCE_PATTERNS, transitionSettings } from './sequencer.js?v=world-1';
import { sequencePart, sequenceSettings, enterSequencePreset } from './sequence-settings.js';
import { createLiveWindow } from './live-window.js';
import { isPitched, isPedal, padDuration, withPadDuration, editorDuration, padSoundFor } from './pad-behavior.js?v=seq-1';
import { PAD_SOUNDS, PAD_SOUND_GROUPS, isPadSound } from '../mobile-studio/pad-sounds.js';
import { SoundEngine } from './audio.js?v=drum-kits-1';
import { axisName, buttonLabel, buttonName, drumName } from './instrument-labels.js?v=drum-kits-1';
import { DRUMS, DRUM_KIT_PRESETS, DRUM_KIT_TONES, currentDrumKit, applyDrumKit, saveDrumKit, deleteDrumKit, BUTTONS, AXES, createPlayer, rolePreset, sanitizePlayer, GamepadInput } from './core.js?v=drum-kits-1';
import { MidiManager } from './midi.js?v=xbox-tuning-1';
import { Performance } from './performance.js?v=drum-kits-1';
import { openCalibration } from './calibration.js';
import { playerDisplay, withPlayerDisplay, restorePlayerDisplay, renamePlayer } from './player-display.js?v=seq-1';
import { createCalibrationBackup, readCalibrationBackup } from './calibration-backup.js';
import { DeviceProfiles } from './device-profiles.js';
import { controllerMap, bindMapHighlights } from './controller-map.js?v=map-3';

const $ = selector => document.querySelector(selector);
const $$ = selector => [...document.querySelectorAll(selector)];
const escapeHTML = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const clamp = (v, min, max) => Math.min(max, Math.max(min, Number(v) || 0));
const STORE = 'tihulu-gamepad-studio-v1';
const COLORS = ['#d5fa66', '#b7a3ff', '#ffb178', '#85c9f8'];
const KEYS = {0:'a',1:'s',2:'d',3:'f',4:'g',5:'h',6:'j',7:'k',12:'z',13:'x',14:'c',15:'v'};
const visiblePads = player => player.customMode ? SONG_BUTTONS : player.songId ? SONG_BUTTONS : SONG_BUTTONS.slice(0,8);
const CHORD_INTERVALS = {major:[0,4,7],minor:[0,3,7],dim:[0,3,6],fifth:[0,7],sus2:[0,2,7],sus4:[0,5,7],minor7:[0,3,7,10],major7:[0,4,7,11]};
const freshControls = () => ({pitch:0,modulation:0,expression:1,brightness:.82,reverb:.08,volume:1,sustain:false});
function chordQuality(notes){const intervals=notes.map(n=>n-notes[0]);return Object.keys(CHORD_INTERVALS).find(key=>JSON.stringify(CHORD_INTERVALS[key])===JSON.stringify(intervals))||'custom';}
function parseChordNotes(value){const parts=String(value).trim().split(/[\s,;]+/);if(!parts.length||parts.length>8||parts.some(n=>!/^(?:\d+(?:\.\d+)?|\.\d+)$/.test(n)||Number(n)>127))return null;return [...new Set(parts.map(Number))];}
const paths = {
  play:'<path d="m9 5 11 7-11 7z"/>', pause:'<path d="M8 5v14M16 5v14"/>',
  gamepad:'<path d="M8 6h8c3 0 4 2 5 6l1 5c.3 2-1 3-2.5 2l-4-3h-7l-4 3C3 20 1.7 19 2 17l1-5c1-4 2-6 5-6Z"/><path d="M7 9v5M4.5 11.5h5M16 10h.01M19 13h.01"/>',
  sliders:'<path d="M5 3v7m0 4v7M12 3v12m0 4v2M19 3v2m0 4v12M2 10h6M9 15h6M16 5h6"/>',
  routing:'<rect x="3" y="3" width="6" height="5" rx="1"/><rect x="15" y="16" width="6" height="5" rx="1"/><path d="M6 8v9h9M15 5h3v7M15 9l3 3 3-3"/>',
  help:'<circle cx="12" cy="12" r="9"/><path d="M9.7 8.5a2.5 2.5 0 0 1 4.7 1c0 2-2.4 2-2.4 3.5M12 17h.01"/>',
  volume:'<path d="M11 4 6 8H3v8h3l5 4zM15 8c2 2 2 6 0 8M18 5c4 4 4 10 0 14"/>',
  midi:'<circle cx="12" cy="12" r="9"/><path d="M8 18v-3h8v3M7 10h.01M9 7h.01M15 7h.01M17 10h.01M12 6h.01"/>',
  check:'<path d="m5 12 4 4L19 6"/>', close:'<path d="m6 6 12 12M6 18 18 6"/>',
  save:'<path d="M5 3h12l4 4v14H3V3zM7 3v6h9V3M7 21v-8h10v8"/>',
  move:'<circle cx="9" cy="5" r="1"/><circle cx="15" cy="5" r="1"/><circle cx="9" cy="12" r="1"/><circle cx="15" cy="12" r="1"/><circle cx="9" cy="19" r="1"/><circle cx="15" cy="19" r="1"/>',
  edit:'<path d="m15 4 5 5M4 20l5-1L21 7a2 2 0 0 0-5-5L4 14z"/>',
  headphones:'<path d="M4 13v-2a8 8 0 0 1 16 0v2"/><rect x="3" y="12" width="4" height="8" rx="2"/><rect x="17" y="12" width="4" height="8" rx="2"/>',
  metronome:'<path d="m9 3-5 18h16L15 3zM12 15l6-9M8 17h8"/>',
  keyboard:'<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M6 9h.01M10 9h.01M14 9h.01M18 9h.01M6 12h.01M10 12h.01M14 12h.01M18 12h.01M7 16h10"/>',
  bluetooth:'<path d="m7 7 10 10-5 4V3l5 4L7 17"/>',
  grid:'<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  refresh:'<path d="M20 6v5h-5M4 18v-5h5M6 6a8 8 0 0 1 14 5M4 13a8 8 0 0 0 14 5"/>',
  download:'<path d="M12 3v12m-5-5 5 5 5-5M4 15v6h16v-6"/>', upload:'<path d="M12 16V4m-5 5 5-5 5 5M4 16v5h16v-5"/>',
  link:'<path d="m10 13 4-4M7 15l-1 1a3 3 0 0 1-4-4l5-5a3 3 0 0 1 4 0M13 17a3 3 0 0 0 4 0l5-5a3 3 0 0 0-4-4l-1 1"/>',
  spark:'<path d="m12 3 2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5z"/>',
  shield:'<path d="m12 3 8 3v6c0 5-8 9-8 9s-8-4-8-9V6zM8 12l3 3 5-6"/>',
  hand:'<path d="M8 12V5a2 2 0 0 1 4 0v7-8a2 2 0 0 1 4 0v8-6a2 2 0 0 1 4 0v9c0 5-3 7-7 7-3 0-4-1-6-4l-4-6a2 2 0 0 1 3-2l2 2"/>',
  dot:'<circle cx="12" cy="12" r="3" fill="currentColor" stroke="none"/>',
};
const icon = (name, cls='') => `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name] || paths.grid}</svg>`;
let meter=normalizeMeter();
let lang = 'en', selected = 0, view = 'play', master = .72, bpm = 110, metronome = false, beat = -1;
let players = Array.from({length:4}, (_,i) => createPlayer(i));
const customSetSlots=new Set();
let connected = Array(4).fill(null), axisValues = Array.from({length:4},()=>({}));
let axisOutputs = Array.from({length:4},()=>({}));
let controls = Array.from({length:4},()=>({pitch:0,modulation:0,expression:1,brightness:.82,reverb:.08,volume:1,sustain:false}));
let midiPanel=null;
const panelPrograms=new ProgramProfiles();
let midiReady = false, inputId = '', inputTarget = 2, inputChannel = 0, storageGood = true;
let playbackGeneration = 0, startTask = null;
let toastTimer, learn = false, modalKind = '', editor = null, pointerKeys = new Map(), keyboardKeys = new Map(), eventLog = [], eventLogTimes = new Map();
const tr = (turkish, english) => lang === 'tr' ? turkish : english;
function refreshPlayerNames() {
  for (const player of players) {
    const display = playerDisplay(player, lang);
    player.name = display.title;
    player.nameMode = display.nameMode;
  }
}

function restorePlayer(raw, index) {
  const player = restoreSongButtons(sanitizePlayer(raw, index));
  return restorePlayerDisplay(player, lang, raw);
}

function switchLanguage() {
  cancelHands();
  clearTimeout(toastTimer);
  $('#toast').classList.remove('show');
  $('#toast').textContent='';
  lang = lang === 'en' ? 'tr' : 'en';
  standaloneLanguage = lang;
  save();
  render();
}
function initDefaults(){
  const roles=['drums','pads','helper','pads'];
  players=roles.map((role,i)=>({...rolePreset(role,i,createPlayer(i)), namePreset:'jam',output:'internal',helperTarget:i}));
  players[1]=padPreset(players[1],'dj'); players[3]=padPreset(players[3],'chords');
  refreshPlayerNames();
}
function padPreset(p,preset){
  if(sequencePart(preset))return enterSequencePreset(p,preset);
  const {sequence: _sequence,songId,songPage,songEdits,...layout}=p;
  const copy={...layout,buttons:{...p.buttons},padPreset:preset};
  const roots = preset==='bass' ? [36,38,39,41,43,46,48,50] : [60,62,64,65,67,69,71,72];
  for(let i=0;i<8;i++){
    if(isPedal(copy.buttons[i]))continue;
    if(preset==='chords') { const root=[60,62,64,65,67,69,71,72][i],minor=[1,2,5,6].includes(i);copy.buttons[i]={type:'chord',notes:[root,root+(minor?3:4),root+(i===6?6:7)],mode:'hold'}; }
    else copy.buttons[i]={type:'note',note:preset==='dj'?36+i:roots[i],mode:preset==='dj'?'oneshot':'hold'};
    if(p.buttons[i]?.sound)copy.buttons[i].sound=p.buttons[i].sound;
  }
  return copy;
}
initDefaults();
try {
  const saved=JSON.parse(localStorage.getItem(STORE)||'null');
  if(saved?.version===1&&Array.isArray(saved.players)&&saved.players.length===4){
    lang=saved.lang==='tr'?'tr':'en';players=saved.players.map(restorePlayer);
    meter=normalizeMeter(saved.meter??players[0]?.accompaniment?.drums?.meter);
    for (const player of players) if (player.songId && saved.customSetSources?.[player.id]===player.songId) customSetSlots.add(player.id);
    master=clamp(saved.master??.72,0,1);bpm=clamp(saved.bpm??110,40,240);selected=clamp(saved.selected??0,0,3);
    // Persist only repaired name fields on first load, keeping the rest of the saved session intact.
    let repaired=false;
    for(const p of players){
      const raw=saved.players[p.id];
      if(p.previousName && raw?.nameVersion!==2){
        Object.assign(raw,{name:p.name,nameMode:p.nameMode,nameVersion:p.nameVersion,previousName:p.previousName});
        repaired=true;
      }
    }
    if(repaired)localStorage.setItem(STORE,JSON.stringify(saved));
  }
} catch { storageGood=false; }
let standaloneLanguage = lang;
let pendingDeskLanguage = null;

function applyDeskLanguage() {
  // A rendered pad owns pointer capture until its release. Keep its DOM intact while held.
  if (!pendingDeskLanguage || pointerKeys.size || padMove) return;
  const next = pendingDeskLanguage;
  pendingDeskLanguage = null;
  if (next === lang) return;
  lang = next;
  refreshPlayerNames();
  render();
}

let profileStorage;
try { profileStorage = window.localStorage; } catch {}
const deviceProfiles = new DeviceProfiles(profileStorage);
let calibration = null, liveWindow = null, gamepadPolling = null, pollingStatus = '';
const audio=new SoundEngine();
const midi=new MidiManager({
  onChange(info){
    midiReady=info?.ready??true;
    if(inputId&&!midi.inputs.some(port=>port.id===inputId)){clearIncoming();inputId='';panelPrograms.clear();}
    // Missing ports remain explicitly selected; reconnecting must never silently select another instrument.
    if(midiReady){for(const p of players) if(!p.midiOutput&&midi.outputs.length===1)p.midiOutput=midi.outputs[0].id;}
    performanceEngine.refreshPedals();
    render();
    if(modalKind==='logic-jam')openLogicJam(Number($('#logic-channel').value),$('#logic-port').value);
  },
  onStatus(message,level){
    if(level==='tuning-full'){toast(tr('Ayrılmış boş MIDI ses kanalı kalmadı. Daha fazla kanal ayır veya daha az notayı birlikte çal.','No reserved MIDI voice channel is free. Reserve more channels or play fewer notes together.'));return;}
    if (!['error','warning','denied'].includes(level)) return;
    if (level==='denied') toast(tr('MIDI erişimine izin verilmedi. Tarayıcının MIDI iznini kontrol et.', message));
    else toast(tr(message.includes('input')?'Seçilen MIDI girişi açılamadı. Klavye bağlantısını kontrol et.':'MIDI açılamadı. İç seslerle çalmaya devam edebilirsin.', message));
  },
  onMessage:handleMidiInput
});
const rumble=attachRumble(slot=>findRumblePad(input.slots[slot],[sequenceClockWindow,window]));
const performanceEngine=new Performance({audio,midi,onRhythm:(...event)=>rumble.engine.hit(...event),getPlayers:()=>players,onEvent:recordEvent,onButton:buttonVisual,onControl:controlVisual,onPedal:pedalVisual,onPadLatch:paintPadLatch});
let sequenceClockWindow=null;
let accompanimentEditor=null,meterView=null;
let songPanel=null;
performanceEngine.onPadStrike=(slot,index,notes)=>{
  if (songPanel?.custom && songPanel.slot===slot && songPanel.controller.recording && !$('#modal').open) {
    songPanel.controller.capture(padSnapshot(slot,index,notes));
  }
};
const sequencer=new Sequencer({
  slotCount:12,
  setTimer:(callback,delay)=>{
    const host=sequenceClockWindow&&!sequenceClockWindow.closed?sequenceClockWindow:performanceTimers;
    return {host,id:host.setTimeout(callback,delay)};
  },
  clearTimer:timer=>{if(!timer.host.closed)timer.host.clearTimeout(timer.id);},
  onNoteOn:(slot,note,velocity,owner)=>performanceEngine.sequenceNoteOn(lanePlayer(slot),note,velocity,owner,slot<4?undefined:(slot%2?'bass':'synth')),
  onNoteOff:(slot,note,owner)=>performanceEngine.sequenceNoteOff(lanePlayer(slot),note,owner),
  onStep:slot=>{if(slot<4)updateSequenceStatus(slot);},
  onGrid:step=>{
    for(const player of players) if(performanceEngine.drumGateOpen(player.id)) for(const hit of drumsAtStep(player.accompaniment.drums,step)) performanceEngine.drumStep(player.id,hit);
    accompanimentEditor?.step(performanceEngine.drumGateOpen(selected)?step:-1);
  },
  onBeat:(index,accent)=>{
    if(!metronome||!performanceEngine.running)return;
    beat=index;
    audio.click(accent);
    $$('.beat-lights i').forEach((el,i)=>el.classList.toggle('beat',i===index));
  },
});
performanceEngine.setSequenceTransport(sequencer);
performanceEngine.onDrumGate=()=>{if(!performanceEngine.drumGateOpen(selected))accompanimentEditor?.step(-1);};
const loop=new PerformanceLoop({
  transport:sequencer,
  noteOn:(owner,gesture)=>performanceEngine.replayGesture(owner,gesture),
  noteOff:(owner,gesture)=>performanceEngine.releaseLoopGesture(owner,gesture),
  release:()=>performanceEngine.releaseLoopVoices(),
  drum:gesture=>performanceEngine.replayGesture('drum:'+gesture.slot+':'+gesture.drum+':'+gesture.notes[0],gesture),
});
performanceEngine.looper=loop;
performanceEngine.onSourceLatch=refreshSourceLatches;
const loopPanel=mountPerformanceLoop($('#session-loop'),{loop,lang:()=>lang,start:()=>startPlaying()});
loop.subscribe(()=>meterView?.lock(loop.state!=='idle'));
let pitchTestPlayer=null;
function pitchTestRoute() {
  const p=players[pitchTestPlayer];
  if(!p || (p.role==='drums' && !playsPitches(p)) || !p.midiOutput || p.output==='internal')return null;
  const port=midi.access?.outputs.get(p.midiOutput);
  if(!port || port.state==='disconnected')return null;
  const members=playsPitches(p)?midiMembers(p,players):null;
  const channel=members?members[0]:midiMainChannel(p);
  return channel?{port,channel,range:2}:null;
}
const pitchCheck=mountPitchCheck($('#midi-pitch-check'),{
  route:pitchTestRoute,language:()=>lang,before:()=>{
    const active=pitchTestRoute(), p=players[pitchTestPlayer];
    return active && !performanceEngine.active.size && !performanceEngine.sequenceNotes.size && !midi.tuning.voices.size && !midi.melody.voices.size &&
      !midi.sustainActive(p.midiOutput,midiMainChannel(p)) && !midi.sustainActive(p.midiOutput,active.channel);
  }
});
$('#midi-pitch-check button').className='button subtle';
for(const el of $$('#midi-pitch-check p'))el.className='field-help';
function renderPitchCheck() {
  const section=$('#routing-pitch-check'), select=$('#pitch-check-player');
  section.hidden=view!=='routing';
  if(section.hidden){pitchCheck.stop();return;}
  const melodic=players.filter(p=>p.role!=='drums'||playsPitches(p));
  const connected=melodic.filter(p=>p.output!=='internal' && midi.outputs.some(port=>port.id===p.midiOutput));
  const choices=connected.length?connected:melodic;
  if(!choices.some(p=>p.id===pitchTestPlayer))pitchTestPlayer=choices.find(p=>p.id===selected)?.id??choices[0]?.id??null;
  section.querySelector('label').textContent=tr('Test edilecek oyuncu','Test MIDI player');
  select.replaceChildren(...choices.map(p=>new Option('P'+(p.id+1)+' · '+p.name,String(p.id))));
  select.value=String(pitchTestPlayer);
  pitchCheck.refresh();
}
$('#pitch-check-player').onchange=e=>{pitchCheck.stop();pitchTestPlayer=Number(e.target.value);pitchCheck.refresh();};
const input=new GamepadInput({
  onConnect(slot, gamepad) {
    const device = deviceProfiles.connect(slot, gamepad);
    connected[slot] = device;
    input.setDeadzone(slot, players[slot].deadzone);
    input.setProfile(slot, device.profile);
    primeTriggerRests(slot);
    if (calibration?.slot === slot) {
      calibration.dialog.close();
      calibrate(slot);
    }
    render();
    if (modalKind === 'session') openSession();
    if (device.profile) toast(tr(`P${slot+1} bağlandı. Kayıtlı tuş düzeni yüklendi.`, `P${slot+1} connected. Saved controller layout restored.`));
    else if (device.draft) toast(tr(`P${slot+1} bağlandı. Yarım kalan kalibrasyona devam edebilirsin.`, `P${slot+1} connected. You can resume its calibration.`));
    else if (needsCalibration(device)) toast(tr(`P${slot+1} bağlandı. Fiziksel tuşları tanıtmak için kalibrasyonu aç.`, `P${slot+1} connected. Calibrate its physical controls before playing.`));
    else toast(tr(`P${slot+1} bağlandı. Çalmak için tuşa yeniden bas.`, `P${slot+1} connected. Press again to play.`));
  },
  onDisconnect(slot) {
    if (calibration?.slot === slot) calibration.dialog.disconnect();
    releaseController(slot,true);
    deviceProfiles.disconnect(slot);
    connected[slot] = null;
    if (modalKind === 'calibration-import' && editor?.slot === slot) closeModal();
    if (modalKind === 'session') openSession();
    render();
    toast(tr(`P${slot+1} ayrıldı. Notaları bırakıldı.`, `P${slot+1} disconnected. Its notes were released.`));
  },
  onRawFrame(slot, frame) {
    if (calibration?.slot === slot) calibration.dialog.feed(frame);
  },
  onReset(slot) { releaseController(slot); },
  // Cleanup uses the player’s owned controls. A synthetic zero is not a pedal gesture.
  onAxisReset() {},
  onButton(slot,index,pressed,value){
    if(learn&&pressed&&slot===selected){learn=false;openButtonEditor(index);return;}
    if (pressed) liveWindow?.activity(slot, buttonLabel(index,lang));
    performanceEngine.button(slot,index,pressed,value);
  },
  onAxis(slot,axis,value){
    axisValues[slot][axis]=value;
    const output=performanceEngine.axis(slot,axis,value);
    if(output!==undefined)axisOutputs[slot][axis]=output;
    updateAxisVisual(slot,axis,value);
  },
  onActivity(slot){pulsePlayer(slot);}
});
players.forEach((p,i)=>{audio.setPlayerVolume(i,p.volume);audio.setKit(i,p.kit);input.setDeadzone(i,p.deadzone);});audio.setMaster(master);

function needsCalibration(device) {
  return Boolean(device && device.mapping !== 'standard' && !device.profile);
}

function releaseController(slot, waitForChord=false) {
  if (songPanel?.slot === slot) songPanel.controller.stop();
  for (const entries of [pointerKeys, keyboardKeys]) {
    for (const [key, record] of entries) {
      if (record.slot === slot) { record.down = false; entries.delete(key); }
    }
  }
  performanceEngine.stopPlayer(slot,waitForChord);
  clearHeldButtons(slot);
  axisValues[slot] = {};
  axisOutputs[slot] = {};
  controls[slot] = freshControls();
}

function calibrationLabel(device) {
  return device?.draft ? tr('Kalibrasyona devam et', 'Resume calibration') : tr('Kolu kalibre et', 'Calibrate controller');
}

function calibrationButton(slot) {
  return `<button class="learn-button hardware-calibrate" data-calibrate="${slot}">${icon('sliders')}${calibrationLabel(connected[slot])}</button>`;
}

function calibrate(slot) {
  if (calibration) return;
  learn = false;
  const device = connected[slot];
  if (device) input.setCapture(slot, true);
  function apply(profile, info) {
    if (!device || connected[slot] !== device) return false;
    const persisted = deviceProfiles.save(slot, device, profile);
    input.setProfile(slot, device.profile);
    if (!persisted) toast(tr('Bu değişiklik yalnızca açık sekmede geçerli.', 'This change applies only to this tab.'));
    else if (profile && info?.automatic) toast(tr(`P${slot+1} kalibrasyonu otomatik kaydedildi.`, `Calibration saved automatically for P${slot+1}.`));
    else if (profile) toast(tr(`P${slot+1} için tuş düzeni kaydedildi.`, `Controller layout saved for P${slot+1}.`));
    else toast(tr('Kolun kalibrasyonu sıfırlandı.', 'Controller calibration reset.'));
    return persisted;
  }
  const session = {slot, dialog:null};
  calibration = session;
  session.dialog = openCalibration({
    slot, device, lang, frame:input.latestRaw(slot), profile:device?.profile, draft:device?.draft,
    onDraftChange(draft) {
      if (!device || connected[slot] !== device) return false;
      return deviceProfiles.saveDraft(slot, device, draft);
    },
    onSave:apply, onReset:() => apply(null),
    onClose() {
      if (calibration !== session) return;
      calibration = null;
      if (device && connected[slot] === device) input.setCapture(slot, false);
      render();
      document.querySelector(`[data-calibrate="${slot}"]`)?.focus({preventScroll:true});
    }
  });
}

function roleName(role){return ({drums:tr('Davul seti','Drum kit'),pads:tr('Nota / Akor pad','Note / Chord pads'),helper:'MIDI Helper',custom:tr('Custom · Hibrit','Custom · Hybrid')})[role]||role;}
function actionName(action){return ({off:tr('Kapalı','Off'),pitch:tr('Perde bükme','Pitch bend'),pitchReset:tr('Perdeyi sıfırla','Reset pitch'),modulation:tr('Vibrato / modülasyon','Vibrato / Mod'),expression:tr('İfade','Expression'),brightness:tr('Filtre','Filter'),volume:tr('Ses seviyesi','Volume'),reverb:tr('Yankı','Reverb'),pan:tr('Stereo konum','Pan'),chorus:tr('Koro','Chorus'),sustain:'Sustain',panic:tr('Notaları bırak','Release notes')})[action] || (action?.startsWith('cc:')?`CC ${action.slice(3)}`:action);}
function noteName(pitch){const note=Math.round(pitch),cents=Number(((pitch-note)*100).toFixed(2));return `${['C','C♯','D','D♯','E','F','F♯','G','G♯','A','A♯','B'][((note%12)+12)%12]}${Math.floor(note/12)-1}${cents?' '+(cents>0?'+':'')+cents+'¢':''}`;}
function mappingName(m){if(m?.label)return m.label;if(!m||m.type==='off')return tr('Atanmamış','Unassigned');if(m.type==='drum')return drumName(m.drum,lang);if(m.type==='note')return noteName(m.note);if(m.type==='chord'){const n=m.notes||[],quality=chordQuality(n);return `${noteName(n[0])} ${({major:'maj',minor:'min',dim:'dim',fifth:'5',sus2:'sus2',sus4:'sus4',minor7:'min7',major7:'maj7'})[quality]||tr('akor','chord')}`;}return actionName(m.action);}
function mappingDetail(m){if(!m||m.type==='off')return '—';if(m.type==='control')return m.mode==='toggle'?tr('Aç / kapat','Toggle'):tr('Basılı tut','Hold');return `${m.type==='chord'?m.notes.map(formatPitch).join(' · '):'MIDI '+formatPitch(m.note)}${m.type==='drum'?'':` · ${m.mode==='toggle'?tr('Kilit','Latch'):m.mode==='oneshot'?tr('Tek vuruş','One-shot'):tr('Tut','Hold')}`}`;}
function options(items,value){return items.map(([id,label])=>`<option value="${escapeHTML(id)}" ${String(id)===String(value)?'selected':''}>${escapeHTML(label)}</option>`).join('');}
function midiOptions(value){const items=[['',midiReady?tr('Çıkış seç','Choose output'):tr('Önce MIDI’yi bağla','Connect MIDI first')],...midi.outputs.map(p=>[p.id,p.name])];if(value&&!items.some(x=>x[0]===value))items.push([value,tr('Bağlantısı kesilmiş çıkış','Disconnected output')]);return options(items,value);}
function channelOptions(value){return options(Array.from({length:16},(_,i)=>[i+1,`${i+1}`]),value);}
function roleOptions(player){return options(['drums','pads','helper','custom'].map(r=>[r,roleName(r)]),player.customMode?'custom':player.role);}
function outputSegments(p){return `<div class="segmented" aria-label="${tr('Ses çıkışı','Sound output')}">${[['internal',tr('İç ses','Built-in')],['midi','MIDI'],['both',tr('İkisi','Both')]].map(([v,n])=>`<button class="segment ${p.output===v?'active':''}" data-output="${v}" data-player="${p.id}" aria-pressed="${p.output===v}">${n}</button>`).join('')}</div>`;}
function tuningControl(p) {
  if(!playsPitches(p) || p.output==='internal')return '';
  const mode=normalizeBank(p.worldBank,p.id).midi;
  const help={
    melody:tr('Tek notada atanmış perdeyi, bir akor tuşunda yalnız en tiz sesi çalar. DAW enstrümanında Pitch Bend aralığını ±2 yarım sese ayarla. Kol ±150 cent kaydırır, kalan 50 cent nota akordu içindir.',
      'A note pad plays its assigned pitch. A chord pad plays its highest voice. Set the instrument’s pitch bend range to ±2 semitones. The stick bends ±150 cents, leaving 50 cents for tuning.'),
    mpe:tr('DAW izini tüm nota kanallarını değiştirmeden alacak şekilde ayarla. Enstrümanda MPE’yi (Logic Pro’da MIDI Mono Mode, common channel 1) aç. Nota başına bend aralığını ±2 yarım sese ayarla.',
      'Set the DAW track to receive all note channels without remapping them. Enable MPE (MIDI Mono Mode with common channel 1 in Logic Pro), with a per-note bend range of ±2 semitones.'),
    voices:tr('Tam perdeler ana kanaldan, komalı perdeler ayrılmış ses kanallarından gider. Hepsini aynı enstrümana yönlendir ve bend aralığını ±2 yarım sese ayarla. Komalı pad varsa kol tüm sesleri birlikte ±150 cent kaydırır.',
      'Whole semitones use the main channel. Tuned voices use the reserved channels. Route all of them to one instrument with a ±2-semitone bend range. If any pad uses microtones, the stick bends all voices together by up to ±150 cents.'),
    nearest:tr('Bu mod, padlerin komalı perdelerini MIDI çıkışında en yakın yarım sese yuvarlar.',
      'This mode rounds tuned pads to the nearest semitone at the MIDI output.')
  };
  return `<div class="field"><label for="pad-tuning-${p.id}">${tr('Padlerin MIDI akordu','Pad MIDI tuning')}</label>
    <select id="pad-tuning-${p.id}" data-midi-tuning="${p.id}">${options(midiTuningOptions(lang),mode)}</select>
    <p class="field-help">${help[mode]}</p></div>`;
}
function channelSelect(p,id) {
  const fixed=midiMainChannel(p)===1 && p.worldBank?.midi==='mpe' && playsPitches(p);
  return `<select id="${id}" data-field="channel" data-player="${p.id}" ${fixed?'disabled':''}>${channelOptions(midiMainChannel(p))}</select>`;
}
function routeMessage(p){
  if(p.output==='internal')return tr('Ses doğrudan bu tarayıcıdan çalıyor.','Sound plays directly from this browser.');
  const port=midi.outputs.find(o=>o.id===p.midiOutput);
  if(!port)return p.output==='both'?tr('İç ses hazır. MIDI için bir çıkış seç.','Built-in sound ready. Choose a MIDI output.'):tr('Çalmak için bir MIDI çıkışı seç.','Choose a MIDI output to play.');
  const summary=escapeHTML(port.name)+' · CH '+midiMainChannel(p)+(p.output==='both'?tr(' + iç ses',' + built-in sound'):'');
  if(!playsPitches(p))return summary;
  const members=midiMembers(p,players);
  if(!members)return summary;
  if(!members.length) return summary+' · '+tr('Kullanılabilir ses kanalı yok. Bu oyuncuya ayrı bir MIDI portu seç veya diğer oyuncuların kanal ayarlarını değiştir.',
    'No voice channels are available. Select a separate MIDI port for this player or change the other players’ channels.');
  return summary+' · '+tr('Nota kanalları','Voice channels')+' '+members.join(', ');
}
function conflict(p){return p.output!=='internal'&&p.midiOutput&&players.some(o=>o.id!==p.id&&o.output!=='internal'&&o.midiOutput===p.midiOutput&&midiMainChannel(o)===midiMainChannel(p));}
function initialMembers(p,mode) {
  const bank=normalizeBank(p.worldBank,p.id);
  if(mode==='mpe' && bank.midi!=='mpe') {
    const trial={...p,worldBank:{...bank,midi:mode,members:bank.mpeChannels??mpeMembers}};
    return midiMembers(trial,players)??trial.worldBank.members;
  }
  if(mode!=='mpe' && bank.midi==='mpe')return bank.voiceMembers??normalizeBank({},p.id).members;
  return bank.members;
}
function saveTuning(p,mode,members) {
  const previous=normalizeBank(p.worldBank,p.id);
  const bank=normalizeBank({...previous,midi:mode,members},p.id);
  if(previous.midi!=='mpe' && mode==='mpe')bank.voiceMembers=previous.members;
  if(previous.midi==='mpe' && mode!=='mpe')bank.mpeChannels=previous.members;
  const trial={...p,worldBank:bank};
  if(mode==='mpe' && playsPitches(trial) && p.output!=='internal' && p.midiOutput && !midiMembers(trial,players).length) {
    render();
    toast(tr('MPE için kanal 1 ve boş nota kanalları gerekir. Bu oyuncuya ayrı bir MIDI portu seç.',
      'MPE needs channel 1 and free voice channels. Choose a separate MIDI port for this player.'));
    return false;
  }
  releaseController(p.id);
  p.worldBank=bank;
  releaseUnroutedVoices();save();render();return true;
}
function save(){
  syncLinkedScore();
  refreshPlayerNames();
  const customSetSources=players.map(p=>customSetSlots.has(p.id) ? p.songId : null);
  try{
    localStorage.setItem(STORE,JSON.stringify({version:1,players,lang:standaloneLanguage,master,bpm,meter,selected,customSetSources}));
    storageGood=true;
  }catch{storageGood=false;}
  updateSaveStatus();
}
function updateSaveStatus(){const el=$('#save-status');if(el)el.innerHTML=icon(storageGood?'check':'help')+tr(storageGood?'Bu tarayıcıya kaydedildi':'Oturum geçici; dışa aktarabilirsin',storageGood?'Saved in this browser':'Temporary session; export to save');}
function toast(message){clearTimeout(toastTimer);$('#toast').textContent=message;$('#toast').classList.add('show');toastTimer=setTimeout(()=>$('#toast').classList.remove('show'),4200);}

// Never materialize an unused player's accompaniment just because a different
// player loaded a song with a new time signature.
function currentParts(player){
  if(player.accompaniment)return player.accompaniment;
  const value=normalizeAccompaniment(null,player.id);
  value.drums=withMeter(value.drums,meter);
  return value;
}
function syncSequences() {
  for(const p of players){
    if(!p.accompaniment || meterKey(p.accompaniment.drums.meter)===meterKey(meter))continue;
    p.accompaniment.drums=withMeter(p.accompaniment.drums,meter);
  }
  sequencer.setMeter(meter);
  sequencer.setBpm(bpm);
  syncAccompaniment(sequencer,players,performanceEngine.anyDrumGateOpen());
  for(const p of players) {
    const part=p.role==='pads'&&sequencePart(p.padPreset);
    if(!part){if(sequencer.state(p.id).enabled)sequencer.stopSlot(p.id);continue;}
    const {playChord: _dry,...config}=sequenceSettings(part,p.sequence,p.id),current=sequencer.state(p.id);
    if(!current.enabled||part!==current.part||Object.keys(config).some(key=>config[key]!==current[key])){
      sequencer.configure(p.id,{...config,part,enabled:true,follow:true});
    }
  }
}
function setSessionMeter(value){
  if(loop.state!=='idle')return false;
  meter=value;beat=-1;syncSequences();
  accompanimentEditor?.set(currentParts(players[selected]).drums,lang);
  const strip=$('.sequence-track');
  if(strip)strip.outerHTML=sequenceStrip();
  renderTransport();save();
}
window.addEventListener('tihulu-session-meter',event=>{
  const value=event.detail?.meter;
  if(!value || !validSignature(value.numerator,value.denominator) ||
    !validGroups(value.groups,value.numerator) || meterKey(value)===meterKey(meter))return;
  if(setSessionMeter(normalizeMeter(value))!==false)meterView?.set(meter,lang);
});
function render(){
  midiPanel?.refresh();
  rumble.render(document.documentElement.dataset.desktopLanguage || lang);
  syncSequences();
  document.documentElement.lang=lang;document.documentElement.style.setProperty('--accent',COLORS[selected]);
  document.querySelector('meta[name=description]').content=tr('Dört Xbox koluyla davul, nota ve akor çal. İç sesleri kullan veya MIDI ile DAW’a bağlan.', 'Play up to four Xbox controllers with built-in drums and synths, editable pads and MIDI routing to your DAW.');
  $('#page-title').textContent=tr('Oyun kolundan sahneye.','From gamepad to center stage.');
  $('#page-subtitle').textContent=tr('Dört kol. Ayrı enstrümanlar. Birlikte çal.','Four controllers. Individual instruments. One good session.');
  $('#live-window-button').innerHTML=icon('gamepad')+tr('Canlı pencere','Live window');
  $('#live-window-button').title=tr('DAW veya başka bir sekme açıkken kol girişini görünür bir pencereden al.', 'Use a visible controller window while playing in your DAW or another tab.');
  $('#session-button').innerHTML=icon('save')+tr('Oturum','Session');
  const languageButton = $('#language-button');
  languageButton.innerHTML = tr('Türkçe', 'English') + ' <span aria-hidden="true">⇄</span>';
  languageButton.lang = lang;
  languageButton.title = tr('Dil: Türkçe. İngilizceye geç.', 'Language: English. Switch to Turkish.');
  languageButton.setAttribute('aria-label', languageButton.title);
  $('#intro-caption').textContent = tr('SENİN KOLLARIN. SENİN SESİN.', 'YOUR CONTROLLERS. YOUR SOUND.');
  $('#footer-caption').textContent = tr('BİRLİKTE ÇALMAK İÇİN', 'MADE TO PLAY TOGETHER');
  $('.skip-link').textContent = tr('Stüdyoya geç', 'Skip to studio');
  $('#players').setAttribute('aria-label', tr('Oyuncular', 'Players'));
  $('.workspace-nav').setAttribute('aria-label', tr('Stüdyo', 'Studio'));
  $('#guide-button').title = tr('Bağlantı rehberi', 'Connection guide');
  $('#guide-button').innerHTML=icon('help');$('#guide-button').setAttribute('aria-label',tr('Bağlantı rehberi','Connection guide'));
  $('#instrument-link').textContent=tr('Tüm stüdyolar','All studios');
  $('#source-link').textContent = tr('Kaynak kod', 'Source');
  $('.footer-links').setAttribute('aria-label', tr('Bağlantılar', 'Links'));
  $('#shortcuts-button').textContent=tr('Klavye kısayolları','Keyboard shortcuts');
  $('#loop-heading').textContent=tr('Performans döngüsü','Performance loop');
  loopPanel.render();renderPitchCheck();
  updateSaveStatus();updateRunning();renderPlayers();
  const n=connected.filter(Boolean).length;
  const uncalibrated = connected.findIndex(needsCalibration);
  if (uncalibrated >= 0) {
    $('#connect-banner').innerHTML = icon('gamepad') + `<span>${tr(`<strong>P${uncalibrated+1} kalibrasyon bekliyor.</strong> Çalmadan önce koldaki fiziksel tuşları tanıt.`, `<strong>P${uncalibrated+1} needs calibration.</strong> Identify its physical controls before playing.`)}</span><button data-calibrate="${uncalibrated}">${calibrationLabel(connected[uncalibrated])}</button>`;
  } else {
    $('#connect-banner').innerHTML=icon(n?'check':'bluetooth')+`<span>${n?tr(`<strong>${n} kol hazır.</strong> Her kolun rolünü ve MIDI hedefini ayrı seçebilirsin.`,`<strong>${n} controller${n>1?'s':''} ready.</strong> Give each one its own role and MIDI destination.`):tr('<strong>Kolunu bağla, ritme katıl.</strong> USB veya Bluetooth ile bağla, sonra her kolda bir tuşa bas.','<strong>Connect a controller. Make some noise.</strong> Pair via USB or Bluetooth, then press a button on each controller.')}</span><button data-view="help">${tr('Kurulum','Setup')}</button>`;
  }
  $('#connection-count').textContent=`${n}/4 ${tr('kol bağlı','connected')}`;
  $('#midi-button').innerHTML=icon('midi')+(midiReady?`${midi.outputs.length} MIDI ${tr('çıkışı','outputs')}`:tr('MIDI’yi bağla','Connect MIDI'));
  $('#midi-button').classList.toggle('ready',midiReady);
  $('#view-tabs').innerHTML=[['play','gamepad',tr('Stüdyo','Studio')],['mapping','sliders',tr('Atamalar','Mappings')],['routing','routing',tr('Mikser','Mixer')]].map(([v,i,n])=>`<button class="view-tab ${view===v?'active':''}" data-view="${v}" aria-current="${view===v?'page':'false'}">${icon(i)}${n}</button>`).join('');
  $('#workspace').innerHTML=view==='mapping'?renderMappings():view==='routing'?renderRouting():view==='help'?renderHelp():renderStudio();
  syncSongPanel();
  accompanimentEditor=null;meterView=null;
  if(view==='play'){
    const player=players[selected];
    meterView=mountMeter($('#session-meter'),{value:meter,lang,shared:true,onChange:setSessionMeter});
    meterView.lock(loop.state!=='idle');
    accompanimentEditor=mountGamepadAccompaniment($('#player-accompaniment'),{...player,accompaniment:currentParts(player)},players,lang,value=>{
      const previous=player.accompaniment;
      if(JSON.stringify(previous?.routes??{})!==JSON.stringify(value.routes??{}))
        performanceEngine.releaseAccompaniment(player.id);
      const style=value.drums.style;
      const changeKit=style!==(previous?.drums?.style??'rock') && followsDrumStyle(player)
        && DRUM_KIT_PRESETS.some(kit=>kit.id===style) && currentDrumKit(player)!==style;
      player.accompaniment=value;
      if(changeKit) loadPlayerDrumKit(player,style);
      performanceEngine.setDrumGate(player.id,previous);
      performanceEngine.setDryChord(player.id);
      performanceEngine.mutedDrums.delete(player.id);
      syncSequences();refreshSourceLatches();save();
      if(changeKit){
        render();
        $('#player-accompaniment').closest('details').open=true;
        $('#player-accompaniment .groove-picker select')?.focus({preventScroll:true});
      }
    },midi.outputs,DRUM_KIT_TONES);
    refreshSourceLatches();
  }
  if(view==='play'){bindMapHighlights($('.controller-map'));updateSequenceStatus(selected);}
  for(const node of document.querySelectorAll('select[data-field="noteSound"]'))installStudioSwitch(node,{host:node.parentElement});
  const kitSelect=document.querySelector('select[data-field="kit"]');
  if(kitSelect && !document.querySelector('.studio-mode'))installStudioSwitch(kitSelect,{drums:true});
  renderTransport();updateMonitor();
  restoreHeldButtons();
  if(view==='play') {
    for (const button of BUTTONS) {
      if (performanceEngine.isPadLatched(selected,button.index)) paintPadLatch(selected,button.index,true);
    }
  }
  if(view==='play')for(const [axis,value] of Object.entries(axisValues[selected]))updateAxisVisual(selected,axis,value);
}
function inputWarning() {
  if (!performanceEngine.running) return '';
  if (pollingStatus === 'unavailable') return tr('Kol verisi bekleniyor. Canlı pencereye tıkla ve kolda bir tuşa bas.', 'Waiting for controller input. Click the live window and press a controller button.');
  if (pollingStatus === 'interrupted') return tr('Kol girişi kesildi. Kontrolleri bırakıp tekrar dene.', 'Controller input was interrupted. Release the controls and try again.');
  return '';
}

function updateRunning(){
  const running=performanceEngine.running,starting=Boolean(startTask&&!running);
  $('#start-button').innerHTML=icon(running||starting?'pause':'play')+(starting?tr('Başlatılıyor…','Starting…'):tr(running?'Durdur':'Sesi başlat',running?'Stop':'Start playing'));
  gamepadPolling?.setBackgroundEnabled(running);
  liveWindow?.update();
  $('#gamepad-warning').textContent=inputWarning();
  $('#gamepad-warning').hidden=!inputWarning();
  $('#live-dot').classList.toggle('active',running);$('#session-status').textContent=tr(running?'Oturum canlı':'Çalmaya hazır',running?'Session is live':'Ready when you are');
}
function renderPlayers(){
  $('#players').innerHTML = players.map((player, slot) => {
    const device = connected[slot];
    const display = playerDisplay(player, lang);
    const subtitle = display.nameMode === 'custom' ? display.subtitle : '';
    const mode = subtitle ? `<div class="player-mode">${escapeHTML(subtitle)}</div>` : '';
    const source=sequencePart(player.padPreset) ? player.sequence?.source : undefined;
    const follows=Number.isInteger(source)&&source!==slot;
    const status = follows ? tr(`P${source+1} akorlarını izliyor`,`Chords from P${source+1}`) : device?.draft ? tr('Kalibrasyon yarım kaldı','Calibration in progress')
      : needsCalibration(device) ? tr('Kalibrasyon gerekli','Calibration needed')
      : device?.profile ? tr('Kalibrasyon etkin','Calibration active')
      : device ? tr('Kol bağlı','Controller connected') : tr('Kol bekleniyor','Waiting for controller');
    const accessibleName = [`${tr('Oyuncu','Player')} ${slot+1}`, display.title, subtitle, `MIDI ${tr('kanal','channel')} ${player.channel}`, status].filter(Boolean).join(' · ');
    return `<button class="player-card ${selected===slot?'selected':''}" style="--player:${COLORS[slot]}" data-select-player="${slot}" aria-pressed="${selected===slot}" aria-label="${escapeHTML(accessibleName)}">
      <div class="player-top"><span class="player-label">${icon('gamepad')}${tr('OYUNCU','PLAYER')} 0${slot+1}</span><span class="player-channel">${tr('KAN','CH')} ${String(player.channel).padStart(2,'0')}</span></div>
      <div class="player-bottom"><div><div class="player-name">${escapeHTML(display.title)}</div>${mode}<div class="player-status ${device?'connected':''}">${status}</div></div><div class="player-activity" aria-hidden="true">${'<i></i>'.repeat(6)}</div></div></button>`;
  }).join('');
}
function renderStudio(){
  const p=players[selected];
  const labels=Object.fromEntries(BUTTONS.map(b=>[b.index,mappingName(p.buttons[b.index])]));
  const axisLabels=Object.fromEntries(AXES.map(a=>[a.id,actionName(p.axes[a.id]?.action||'off')]));
  return `<div class="studio-grid"><div class="left-column"><section class="panel controller-panel"><div class="panel-heading"><div><div class="eyebrow inline">${tr('OYUNCU','PLAYER')} 0${selected+1} / ${escapeHTML(roleName(p.role).toUpperCase())}</div><h2><button class="name-edit" data-rename="${selected}">${escapeHTML(p.name)}${icon('edit')}</button></h2></div><span class="chip ${connected[selected]?'connected':''}">${connected[selected]?'XBOX / '+tr('BAĞLI','CONNECTED'):tr('XBOX / ÖNİZLEME','XBOX / PREVIEW')}</span></div>${controllerMap({player:p,labels,axisLabels,lang})}${p.role==='helper'?renderAnalogAssignments(p):''}<div class="control-selection"><button class="button subtle small" id="song-presets">${icon('grid')}${tr('Şarkı presetleri','Song presets')}</button>${calibrationButton(selected)}<button class="learn-button ${learn?'active':''}" id="learn-button">${icon('hand')}${learn?tr('Kolda bir tuşa bas…','Press a controller button…'):tr('Ses ataması seç','Choose sound assignment')}</button></div></section>${p.role==='helper'?renderHelpers(p):renderPads(p)}<details class="panel world-bank"><summary>${tr('Eşlik','Accompaniment')}</summary>${p.role==='drums'?renderGrooveLink(p):''}<p class="field-help"><strong>Computer Sequencer</strong> · ${tr('Şarkı veya kendi setin için Çal’a bas. Akor, arpej, bas ve davul bu cihazda aynı saati izler.', 'Press Play on a song or your own set. Chords, arpeggio, bass and drums share one clock on this device.')}</p><div id="session-meter"></div><div id="player-accompaniment"></div>${sourceLatchControl('accompaniment')}<p class="field-help">${tr('Oturumu başlat. Arpej ve bas seçili oyuncunun akorlarını izler. Davul seçilen ölçüde 10. MIDI kanalında çalar.','Start the session. Arpeggiator and bass follow the selected player. Drums follow the meter on MIDI channel 10.')}</p></details></div><aside class="right-column">${renderInspector(p)}<div class="panel-note">${icon(p.role==='helper'?'keyboard':'headphones')}<div>${p.role==='helper'?tr('<b>MIDI klavyen çalsın, kolun şekillendirsin.</b> Sustain, vibrato ve filtreyi aynı anda kontrol et.','<b>Play the keyboard. Shape it with your controller.</b> Combine sustain, vibrato and filter controls.'):tr('<b>Kol olmadan da deneyebilirsin.</b> A–K tuşlarıyla veya ekrandaki pad’lerle çal.','<b>No controller? You can still play.</b> Use the A–K keys or tap the pads below.')}</div></div></aside></div>`;
}
const soundNames = new Map(PAD_SOUNDS.map(sound=>[sound.id,sound.name]));
function padSoundName(id) {
  const name=soundNames.get(id);
  return name?.[lang] || name?.en || '';
}
function soundOptions(selectedSound,inherit=''){
  const first=inherit?options([['',inherit]],selectedSound):'';
  return first+PAD_SOUND_GROUPS.map(group=>{
    const sounds=PAD_SOUNDS.filter(sound=>sound.group===group.id);
    if(!sounds.length)return '';
    return `<optgroup label="${escapeHTML(group.name[lang] || group.name.en)}">${options(sounds.map(sound=>[sound.id,padSoundName(sound.id)]),selectedSound)}</optgroup>`;
  }).join('');
}
function renderPadSounds(p) {
  const pitched=p.role==='pads' || Object.values(p.buttons).some(isPitched);
  if((!pitched && p.role!=='helper') || performanceEngine.target(p)!==p.id)return '';
  const noteId='note-sound-'+p.id,chordId='chord-sound-'+p.id;
  const help=p.output==='midi'
    ?tr('Bu sesleri duymak için İç ses veya İkisi’ni seç. MIDI enstrümanını DAW’da ayarla.','Choose Built-in or Both to hear these sounds. Set your MIDI instrument in the DAW.')
    :tr('Tek bir pad’e farklı ses atamak için kaleme dokun.','Use a pad’s pencil to give it a different sound.');
  return `<div class="field pad-sound-field"><label for="${noteId}">${tr('Dahili nota sesi','Built-in note sound')}</label>
    <select id="${noteId}" data-field="noteSound" data-player="${p.id}">${soundOptions(p.noteSound)}</select></div>
    ${pitched?`<div class="field pad-sound-field"><label for="${chordId}">${tr('Dahili akor sesi','Built-in chord sound')}</label>
      <select id="${chordId}" data-field="chordSound" data-player="${p.id}">${soundOptions(p.chordSound,tr('Nota sesiyle aynı','Same as notes'))}</select>
      <p class="field-help">${help}</p></div>`:''}`;
}
function renderInspector(p){
  return `<section class="panel inspector"><div class="panel-heading"><h2>${tr('Ses & yönlendirme','Sound & routing')}</h2>${icon('sliders')}</div><div class="inspector-body"><div class="field"><label for="role-select">${tr('Bu kolun rolü','This controller’s role')}</label><select id="role-select" data-field="role" data-player="${p.id}">${roleOptions(p)}</select></div><div class="field"><label>${tr('Ses nereden gelsin?','Where should sound play?')}</label>${outputSegments(p)}</div><div class="route-summary">${icon(p.output==='internal'?'headphones':'routing')}<span>${routeMessage(p)}</span></div>${conflict(p)?`<div class="warning-inline">${tr('Bu MIDI kanalı başka bir oyuncuyla ortak. Pitch ve sustain de ortak etkiler.','Another player shares this MIDI channel. Pitch and sustain affect both.')}</div>`:''}${p.output!=='internal'?`<div class="two-fields"><div class="field"><label for="midi-output">MIDI ${tr('çıkışı','output')}</label><select id="midi-output" data-field="midiOutput" data-player="${p.id}">${midiOptions(p.midiOutput)}</select></div><div class="field"><label for="midi-channel">${tr('Kanal','Channel')}</label>${channelSelect(p,'midi-channel')}</div></div>${tuningControl(p)}${!midiReady?`<button class="button subtle small wide" data-connect-midi>${icon('midi')}${tr('MIDI erişimini aç','Enable MIDI access')}</button>`:''}`:''}</div><div class="inspector-body" style="border-top:1px solid var(--line-soft)">${p.role==='drums'||p.customMode?`<div class="field"><label for="kit-select">${tr('Dahili davul sesi','Built-in drum sound')}</label><select id="kit-select" data-field="kit" data-player="${p.id}">${options(DRUM_KIT_TONES.map(tone=>[tone.id,tone.name[lang]]),p.kit)}</select></div>`:p.role==='helper'?`<div class="field"><label for="helper-target">${tr('İç ses hedefi','Built-in sound target')}</label><select id="helper-target" data-field="helperTarget" data-player="${p.id}">${options(players.map(x=>[x.id,`P${x.id+1} · ${x.id===p.id?tr('Kendi synth’i','Own synth'):x.name}`]),p.helperTarget)}</select><p class="field-help">${tr('MIDI hedefini yukarıdaki çıkış ve kanal belirler.','External MIDI uses the output and channel above.')}</p></div>`:''}${renderPadSounds(p)}<div class="field"><div class="field-head"><label for="player-volume">${tr('İç ses seviyesi','Built-in volume')}</label><output id="volume-value">${Math.round(p.volume*100)}%</output></div><input id="player-volume" type="range" min="0" max="100" value="${Math.round(p.volume*100)}" data-field="volume" data-player="${p.id}"></div><div class="field"><div class="field-head"><label for="velocity">${tr('Vuruş gücü','Hit velocity')}</label><output id="velocity-value">${p.velocity}</output></div><input id="velocity" type="range" min="1" max="127" value="${p.velocity}" data-field="velocity" data-player="${p.id}"><p class="field-help">${tr('Tuşlar sabit güçte; tetikler basılma miktarını kullanır.','Buttons use a fixed velocity; triggers use their pressure value.')}</p></div><button class="button ghost small wide" data-view="routing">${icon('routing')}${tr('Tüm oyuncuların mikseri','Open all players in mixer')}</button></div></section>`;
}
function durationOptions() {
  return [['hold',tr('Bırakana kadar çal','Hold until release')],['oneshot',tr('Tek vuruş (300 ms)','One-shot (300 ms)')],['toggle',tr('Tekrar basana kadar çal','Latch until next press')]];
}

function renderDuration(player) {
  const mode = padDuration(player);
  if (!mode) return '';
  return `<label class="duration-select" for="pad-duration">${sequencePart(player.padPreset)?tr('Akorda kalma süresi','Chord trigger'):tr('Nota ve akor süresi','Note and chord length')}
    <select class="pad-preset" id="pad-duration">${mode==='mixed'?`<option selected disabled value="mixed">${tr('Tuşa göre değişir','Varies by button')}</option>`:''}${options(durationOptions(),mode)}</select></label>`;
}

function renderPedal(player) {
  const state = performanceEngine.pedalState(player.id);
  const mapped = BUTTONS.filter(button=>isPedal(player.buttons[button.index])).map(button=>{
    const mode = player.buttons[button.index].mode;
    return `${buttonLabel(button.index,lang)} · ${mode==='toggle'?tr('kilit','latch'):tr('basılı tut','hold')}`;
  });
  return `<section class="pedal-controls" aria-label="Sustain"><div class="pedal-heading"><h3>Sustain</h3>
    <span class="pedal-state ${state.active?'active':''}" role="status" data-pedal-state>${state.active?tr('Açık','On'):tr('Kapalı','Off')}</span>
    </div><div class="pedal-actions"><button class="button subtle small ${state.held?'active':''}" data-pedal-hold data-slot="${player.id}" aria-pressed="${state.held}">${icon('hand')}${tr('Pedalı basılı tut','Hold pedal')}</button>
    <button class="button subtle small ${state.latched?'active':''}" id="sustain-button" aria-pressed="${state.latched}">${icon('link')}${tr('Sustain kilidi','Latch pedal')}</button>
    <button class="button ghost small" id="assign-sustain">${icon('gamepad')}${tr('Kola sustain ata','Assign sustain')}</button></div>
    ${mapped.length?`<p class="pedal-bindings">${mapped.map(escapeHTML).join(' &nbsp;·&nbsp; ')}</p>`:''}</section>`;
}

const sequenceStyles={
  root:['Kök vuruşları','Root pulse'],octave:['Oktav sıçraması','Octave bounce'],
  groove:['Senkoplu bas','Syncopated groove'],arp:['Bas arpeji','Bass arpeggio'],
  disco:['Disko bas','Disco bass'],dub:['Dub bas','Dub bass'],
  house:['House akor vuruşları','House offbeats'],synthwave:['Synthwave arpeji','Synthwave arpeggio'],
  up:['Yükselen arpej','Ascending arp'],down:['İnen arpej','Descending arp'],
  updown:['Çıkış ve iniş','Up & down'],pulse:['Akor vuruşları','Chord pulses'],
};
function sequenceSourceHint(p,source) {
  if(source===p.id&&p.padPreset==='synth-seq'&&p.sequence?.playChord)return tr('Akoru ve synth kalıbını birlikte çalmak için bir pad’e bas. Synth, mümkün olduğunda akorun bir oktav üstünde çalar.','Play a pad to hear the chord and the synth pattern together. The synth plays an octave above the chord when possible.');
  if(source===p.id)return tr('Bir akor pad’ini basılı tut veya sekansör kilidini aç. Kilitliyken başka pad akoru değiştirir, aynı pad tekrar basılınca dizi durur.','Hold a chord pad, or enable the sequencer latch. With latch on, tap another pad to change chords or the same pad to stop.');
  return tr(`P${source+1} üzerinde bir nota veya akor çal. Bu dizi P${p.id+1} çıkışından duyulur.`,`Play a note or chord on P${source+1}. This pattern plays through P${p.id+1}’s output.`);
}
function sourceLatchControl(kind) {
  return `<fieldset class="source-transitions" data-transitions="${kind}">
    <legend></legend>
    <label class="sequence-dry source-latch"><input type="checkbox" data-source-latch="${kind}"><span></span></label>
    <div class="transition-window">
      <label class="sequence-dry"><input type="checkbox" data-transition="smooth">${tr('Yumuşak geçiş','Smooth changes')}</label>
      <label class="transition-ms">${tr('Tolerans (ms)','Tolerance (ms)')}<input type="number" min="10" max="120" inputmode="numeric" data-transition="toleranceMs"></label>
    </div>
    <label class="sequence-dry"><input type="checkbox" data-transition="retriggerCommon">${tr('Ortak notaları yeniden çal','Re-strike common notes')}</label>
    <p class="field-help">${tr('Kısa boşluklarda eşlik sürer. Erken akorlar yakındaki 16’lık vuruşa oturur. Yeniden çalma açıkken kilitli akorların ortak sesleri tekrar başlar.','Keep the groove through small gaps and align early changes with the next nearby 16th note. Re-strike starts shared notes again when switching latched chords.')}</p>
  </fieldset>`;
}
function refreshSourceLatches() {
  const player=players[selected];
  for (const el of $$('[data-source-latch]')) {
    const source=(el.dataset.sourceLatch==='sequence' ? player.sequence?.source : player.accompaniment?.source) ?? selected;
    el.dataset.source=source;
    el.checked=players[source].chordPadLatch===true;
    el.nextElementSibling.textContent=tr(`Sekansör için akor padlerini kilitle · P${source+1}`,`Latch chord pads for sequencer · P${source+1}`);
    const field=el.closest('[data-transitions]'), settings=transitionSettings(players[source].transition);
    field.querySelector('legend').textContent=tr('Akor geçişleri','Chord changes')+' · P'+(source+1);
    for (const input of field.querySelectorAll('[data-transition]')) {
      input.dataset.source=source;
      if (input.type==='checkbox') input.checked=settings[input.dataset.transition];
      else {
        if (document.activeElement!==input) input.value=settings.toleranceMs;
        input.disabled=!settings.smooth;
      }
    }
  }
  const reserved=performanceEngine.latchedPads.get(selected)?.index;
  for(const pad of $$('[data-pad]')) {
    const active=Number(pad.dataset.pad)===reserved;
    pad.classList.toggle('source-latched',active);
    if(active)pad.setAttribute('aria-description',tr('Sekansör akoru kilitli','Sequencer chord latched'));
    else pad.removeAttribute('aria-description');
  }
}
function sequenceStrip(){
  const length=barSteps(meter),accents=new Set(groupSteps(meter));
  return `<div class="sequence-track" style="grid-template-columns:repeat(${Math.min(24,length)},minmax(0,1fr))" aria-hidden="true">${Array.from({length},(_,i)=>`<i class="${accents.has(i)?'accent':''}" data-sequence-step="${i}"></i>`).join('')}</div>`;
}
function renderSequencePanel(p) {
  const part=sequencePart(p.padPreset),cfg=sequenceSettings(part,p.sequence,p.id);
  const sources=players.map(player=>[player.id,player.id===p.id?tr(`P${p.id+1} · Bu oyuncu`,`P${p.id+1} · This player`):`P${player.id+1} · ${playerDisplay(player,lang).title}`]);
  return `<section class="sequence-panel" aria-label="${part==='bass'?tr('Bas sekansörü','Bass sequencer'):tr('Synth sekansörü','Synth sequencer')}">
    <div class="sequence-heading"><h3>${part==='bass'?tr('Bas kalıbı','Bass pattern'):tr('Synth kalıbı','Synth pattern')}</h3><output id="sequence-status" aria-live="polite"></output></div>
    ${sequenceStrip()}
    <div class="sequence-fields">
      <label for="sequence-style">${tr('Stil','Style')}<select id="sequence-style">${options(SEQUENCE_PATTERNS[part].map(id=>[id,tr(...sequenceStyles[id])]),cfg.pattern)}</select></label>
      <label for="sequence-source">${tr('Akor kaynağı','Chord source')}<select id="sequence-source">${options(sources,cfg.source)}</select></label>
      <label for="sequence-rate">${tr('Adım süresi','Step length')}<select id="sequence-rate">${options([['1/4',tr('1/4 · Dörtlük','1/4 · Quarter')],['1/8',tr('1/8 · Sekizlik','1/8 · Eighth')],['1/16',tr('1/16 · On altılık','1/16 · Sixteenth')]],cfg.rate)}</select></label>
      <label for="sequence-tempo">${tr('Ortak tempo','Session tempo')}<span class="sequence-tempo"><input type="number" id="sequence-tempo" min="40" max="240" value="${bpm}"><span>BPM</span></span></label>
    </div>
    <div class="sequence-gate"><label for="sequence-gate">${tr('Nota uzunluğu','Note gate')}</label><input id="sequence-gate" type="range" min="10" max="95" step="5" value="${Math.round(cfg.gate*100)}"><output id="sequence-gate-value" for="sequence-gate">${Math.round(cfg.gate*100)}%</output></div>
    <label id="sequence-dry-row" class="sequence-dry" ${cfg.source===p.id?'':'hidden'}><input type="checkbox" id="sequence-play-chord" ${cfg.playChord?'checked':''}>${tr('Pad akorunu da çal','Also play the pad chord')}</label>
    ${sourceLatchControl('sequence')}
    <p id="sequence-hint">${sequenceSourceHint(p,cfg.source)}</p>
    </section>`;
}
function updateSequenceStatus(slot) {
  if(slot!==selected||view!=='play')return;
  const status=$('#sequence-status');
  if(!status)return;
  const state=sequencer.state(slot);
  const chord=state.chord??[];
  const label=!performanceEngine.running?tr('Hazır','Ready'):!chord.length?tr('Akor bekleniyor','Waiting for chord'):
    chord.length===1?noteName(chord[0]):mappingName({type:'chord',notes:chord});
  if(status.textContent!==label)status.textContent=label;
  status.classList.toggle('playing',performanceEngine.running&&chord.length>0);
  for(const cell of $$('[data-sequence-step]'))cell.classList.toggle('current',performanceEngine.running&&chord.length>0&&Number(cell.dataset.sequenceStep)===state.step);
}
function changeSequenceSetting(field,value) {
  const p=players[selected],part=sequencePart(p.padPreset);
  if(!part)return;
  p.sequence=sequenceSettings(part,{...p.sequence,[field]:value},p.id);
  syncSequences();updateSequenceStatus(p.id);save();
  if(field==='source'||field==='playChord')$('#sequence-hint').textContent=sequenceSourceHint(p,p.sequence.source);
  if(field==='source') {$('#sequence-dry-row').hidden=p.sequence.source!==p.id;refreshSourceLatches();}
}
function followsDrumStyle(player) {
  if(player.role!=='drums')return false;
  if(typeof player.followDrumStyle==='boolean')return player.followDrumStyle;
  const active=currentDrumKit(player);
  return DRUM_KIT_PRESETS.some(kit=>kit.id===active);
}
function protectEditedKit(player) {
  if(player.role==='drums' && player.followDrumStyle===true && currentDrumKit(player)==='custom')
    delete player.followDrumStyle;
}
function renderGrooveLink(player) {
  return `<label class="groove-kit-link"><input id="follow-drum-style" type="checkbox" ${followsDrumStyle(player)?'checked':''}>
    ${tr('Davul tarzını seçince tuşlara o tarzın kitini ata','Load matching pad assignments when I choose a drum style')}</label>`;
}
function renderDrumKit(player) {
  const active=currentDrumKit(player), saved=player.drumKits||[];
  const presets=DRUM_KIT_PRESETS.map(kit=>[kit.id,kit.name[lang]]);
  const own=saved.map(kit=>[kit.id,kit.name]);
  return `<div class="drum-kit-controls"><label for="drum-kit-select">${tr('Tuş atama preseti','Drum pad preset')}
      <select id="drum-kit-select" aria-describedby="drum-kit-hint">
      ${active==='custom'?`<option value="custom" selected disabled>${tr('Özel atamalar','Custom assignments')}</option>`:''}
      <optgroup label="${tr('Tarzlar','Styles')}">${options(presets,active)}</optgroup>
      ${own.length?`<optgroup label="${tr('Bu oyuncunun kitleri','This player’s kits')}">${options(own,active)}</optgroup>`:''}</select></label>
    <button type="button" class="button subtle small" id="new-drum-kit">${icon('save')}${tr('Kiti kaydet…','Save kit…')}</button>
    ${saved.some(kit=>kit.id===active)?`<button type="button" class="button ghost small" id="remove-drum-kit">${tr('Kiti sil…','Delete kit…')}</button>`:''}
    <p id="drum-kit-hint" class="field-help">${tr('Tarz seçimi bu oyuncunun davul tuşlarını ve iç sesini değiştirir. Kendi düzenini önce bir adla kaydedebilirsin.','Choosing a style replaces this player’s drum assignments and built-in sound. Save your own layout by name to recall it later.')}</p>
  </div>`;
}
function loadPlayerDrumKit(player,id) {
  if(player.role!=='drums')return false;
  const next=applyDrumKit(player,id);
  if(next===player)return false;
  releaseController(player.id);
  if(next.drumKits?.some(kit=>kit.id===id) && next.followDrumStyle===true)delete next.followDrumStyle;
  players[player.id]=next;
  audio.setKit(player.id,next.kit);
  primeTriggerRests(player.id);
  return true;
}
function openSaveDrumKit() {
  const p=players[selected], current=(p.drumKits||[]).find(kit=>kit.id===currentDrumKit(p));
  modalKind='save-drum-kit';editor={slot:selected};
  showModal(tr('Davul kitini kaydet','Save drum kit'),`P${selected+1} · ${p.name}`,
    `<form id="drum-kit-form"><div class="field"><label for="drum-kit-name">${tr('Kit adı','Kit name')}</label>
      <input id="drum-kit-name" maxlength="48" required value="${escapeHTML(current?.name||'')}" autocomplete="off" aria-describedby="drum-kit-message">
      <p class="field-help" id="drum-kit-message" role="status">${tr('Bu oyuncunun davul tuşları, MIDI notaları ve dahili davul sesi kaydedilir.','Saves this player’s button assignments, MIDI notes and built-in drum sound.')}</p></div></form>`,
    `<button class="button ghost" data-close-modal>${tr('Vazgeç','Cancel')}</button><button type="submit" form="drum-kit-form" class="button primary">${tr('Kiti kaydet','Save kit')}</button>`);
  const field=$('#drum-kit-name');
  field.focus();field.select();
  $('#drum-kit-form').addEventListener('submit',event=>{event.preventDefault();storePlayerDrumKit();});
}
function storePlayerDrumKit() {
  if(modalKind!=='save-drum-kit'||!editor)return;
  const p=players[editor.slot], field=$('#drum-kit-name'), name=field.value.trim();
  if(!name){field.focus();return;}
  const existing=(p.drumKits||[]).find(kit=>kit.name.normalize('NFC').toLowerCase()===name.normalize('NFC').toLowerCase());
  if(existing && editor.confirmed!==existing.id){
    editor.confirmed=existing.id;
    $('#drum-kit-message').textContent=tr('Bu ad kullanılıyor. Kayıtlı kitin üzerine yazmak için tekrar kaydet.','This name is in use. Save again to replace that kit.');
    return;
  }
  const next=saveDrumKit(p,name);
  if(next===p){
    $('#drum-kit-message').textContent=tr('En fazla 24 kit kaydedebilirsin. Kullanmadığın bir kiti sil veya mevcut adı kullan.','You can save up to 24 kits. Delete an unused kit or reuse an existing name.');
    return;
  }
  if(next.followDrumStyle===true)delete next.followDrumStyle;
  players[p.id]=next;save();closeModal();render();$('#drum-kit-select')?.focus({preventScroll:true});
  if(storageGood)toast(tr('Kit kaydedildi','Kit saved')+' · '+name);
}
function confirmRemoveDrumKit() {
  const player=players[selected], id=currentDrumKit(player);
  const kit=player.drumKits?.find(saved=>saved.id===id);
  if(!kit)return;
  modalKind='remove-drum-kit';editor={slot:selected,id};
  showModal(tr('Kayıtlı kiti sil','Delete saved kit'),kit.name,
    `<p>${tr('Kayıt silinir. Ekrandaki tuşlarla çalmaya devam edebilirsin.','This removes the saved kit. You can keep playing the current assignments.')}</p>`,
    `<button class="button ghost" data-close-modal>${tr('Vazgeç','Cancel')}</button><button class="button primary" id="delete-drum-kit">${tr('Kiti sil','Delete kit')}</button>`);
}
function removePlayerDrumKit() {
  if(modalKind!=='remove-drum-kit'||!editor)return;
  players[editor.slot]=deleteDrumKit(players[editor.slot],editor.id);
  save();closeModal();render();$('#drum-kit-select')?.focus({preventScroll:true});
}
function padPitches(mapping) {
  if (mapping.type === 'chord') return mapping.notes.map(formatPitch).join('·');
  if (mapping.note != null) return 'MIDI ' + formatPitch(mapping.note);
  return mapping.type === 'control' ? 'CC' : '—';
}
function padName(mapping, index, position) {
  return [position >= 0 ? position + 1 : '', mappingName(mapping), padSoundName(mapping.sound),
    buttonLabel(index,lang), tr('klavye','key') + ' ' + KEYS[index].toUpperCase()].filter(Boolean).join(', ');
}

// Keep the actual pad elements in place during automatic changes. In particular,
// a held touch must still deliver pointerup to its original voice owner.
function updateSongLabels(player, slots) {
  slots.forEach((index, position) => {
    const mapping = player.buttons[index], label = mappingName(mapping);
    const pad = $(`[data-pad="${index}"]`);
    pad.querySelector('.pad-label').textContent = label;
    pad.querySelector('.pad-bottom span').textContent = padPitches(mapping);
    pad.setAttribute('aria-label', padName(mapping,index,position));
    const row = $(`.map-row[data-edit-button="${index}"]`);
    row.querySelector('.map-row-value span').textContent = label;
    const name = buttonName(index,lang), qualifier = row.querySelector('small')?.textContent;
    row.setAttribute('aria-label', [name,qualifier,label].filter(Boolean).join(' · '));
    const hit = $(`.ctrl-hit[data-edit-button="${index}"]`);
    hit.querySelector('title').textContent = name + ' · ' + label;
    hit.setAttribute('aria-label', name + ': ' + label + '. ' + tr('Atamayı düzenle','Edit assignment'));
  });
}
function padSnapshot(slot,index,notes) {
  const mapping=players[slot].buttons[index];
  if (!isPitched(mapping)) return null;
  return {index,label:mappingName(mapping),notes:[...(notes ?? mapping.notes ?? [mapping.note])],sound:mapping.sound};
}
function playerScoreClock(slot,slots) {
  const clock=sequencer.scoreClock(()=>performanceEngine.running || startPlaying());
  return linkScoreClock(clock,()=>{
    const player=players[slot], own=currentParts(player);
    // Pocket has one destination per part. Prefer this player's own lane,
    // then the first player assigned to follow this same chord source.
    const followers=[own,...players.filter(p=>p.id!==slot).map(p=>p.accompaniment)].filter(p=>p?.source===slot);
    const pattern=key=>followers.find(p=>p[key]!=='off')?.[key] ?? 'off';
    const drums=followers.find(p=>p.drums.enabled)?.drums ?? {...own.drums,enabled:false};
    const dry=(own.source!==slot || own.dry) && (!sequencePart(player.padPreset) ||
      (player.sequence?.playChord===true && (player.sequence.source ?? slot)===slot));
    return {bpm,meter,drums,arp:pattern('arp'),bass:pattern('bass'),dry,...transitionSettings(player.transition)};
  },slots ? step=>{
    // A one-button page makes the absolute step the edit index, even in a
    // queue of repeated or reordered pages. Custom sets already store notes.
    const id=slots[step.index%slots.length];
    const mapping=songButtons(players[slot],[id],[step.chord],step.index)[id];
    return mapping.notes ?? [mapping.note];
  } : undefined);
}
function customPanel(root,slot) {
  let auto=null;
  const controller=mountCustomSets(root,{
    scope:songScope(players[slot]),language:()=>lang,bpm:()=>bpm,
    scoreClock:playerScoreClock(slot),
    pads:()=>BUTTONS.map(({index})=>padSnapshot(slot,index)).filter(Boolean),
    padLabel:index=>buttonLabel(index,lang),
    onPlay(chord) {
      const request=auto={};
      const sound=isPadSound(chord.sound) ? chord.sound : undefined;
      if (!performanceEngine.customSetChord(slot,{notes:chord.notes,sound})) return;
      const pad=padSnapshot(slot,chord.index);
      if (pad && pad.notes.length===chord.notes.length && pad.notes.every((note,i)=>note===chord.notes[i])) {
        request.index=pad.index;
        buttonVisual(slot,pad.index,true,'song');
      }
    },
    onRelease(continuing) {
      if (auto?.index!=null) buttonVisual(slot,auto.index,false,'song');
      performanceEngine.customSetChord(slot,null,continuing);
      auto=null;
    }
  });
  return {slot,slots:[],custom:true,controller};
}
function syncSongPanel() {
  const container = $('#gamepad-song-sets'), slot = selected, player = players[slot];
  const song = container && playerSong(player,profileStorage);
  if (!player.songId) customSetSlots.delete(slot);
  const custom = Boolean(container && (!song || customSetSlots.has(slot)));
  const slots = song && songSlots(player);
  const root = document.createElement('div');
  container?.replaceChildren();
  if (song) {
    const title = document.createElement('h3');
    title.textContent = lang === 'tr' && song.titleTR ? song.titleTR : song.title;
    title.translate = false;
    const toggle=document.createElement('button');
    toggle.type='button';toggle.id='gamepad-set-source';toggle.className='button ghost small';
    toggle.textContent=custom ? tr('Şarkı setlerine dön','Back to song sets') : tr('Kendi setlerim','My sets');
    toggle.onclick=()=>{
      if (custom) customSetSlots.delete(slot);else customSetSlots.add(slot);
      save();syncSongPanel();
      if (songPanel?.custom) songPanel.controller.open();
      $('#gamepad-set-source')?.focus({preventScroll:true});
    };
    container.append(title,toggle);
  }
  if (custom) root.id='gamepad-custom-sets';
  container?.append(root);
  if (songPanel) {
    if (songPanel.slot === slot && ((custom && songPanel.custom) ||
        (!custom && song && songPanel.id === song.id && songPanel.controller.page === player.songPage
         && songPanel.slots.join() === slots.join()))) {
      songPanel.controller.attach(root);
      songPanel.controller.refresh();
      return;
    }
    songPanel.controller.destroy();
    songPanel = null;
  }
  if (custom) { songPanel=customPanel(root,slot);return; }
  if (!song || !slots.length) return;
  let auto = null;
  const controller = mountSongSets(root,{
    song, size:slots.length, scope:songScope(player), page:player.songPage,
    scoreClock:playerScoreClock(slot,slots),
    retainLayout:retainSongLayout(player,song),
    language:()=>lang, bpm:()=>bpm, labels:()=>slots.map(i=>mappingName(players[slot].buttons[i])),
    onPage(chords,page) {
      const current = players[slot];
      performanceEngine.releaseBindings(slot,slots,{keepHeld:true,continuing:controller.playing});
      current.buttons = songButtons(current,slots,chords,page);
      current.songPage = page;
      updateSongLabels(current,slots);
      save();
    },
    onPlay(position) {
      auto = {index:slots[position]};
      performanceEngine.songButton(slot,auto.index,true);
    },
    onRelease() {
      if (auto) performanceEngine.songButton(slot,auto.index,false,!controller.playing);
      auto = null;
    }
  });
  songPanel = {slot, id:song.id, slots, controller};
}
function renderPads(p){
  const slots = p.songId ? songSlots(p) : [];
  const pcolors=p.role==='drums'?['#d5fa66','#d5fa66','#b7a3ff','#b7a3ff','#ffb178','#ffb178','#85c9f8','#85c9f8']:Array(16).fill(COLORS[p.id]);
  return `<section class="panel pad-panel"><div class="panel-heading"><div><h2>${tr('Çal ve dene','Play it your way')}</h2><p>${tr('Çalmak için pade dokun. İki atamayı değiştirmek için noktalı tutamacı diğer pade sürükle veya kalemden Xbox tuşunu seç.','Tap a pad to play. Drag its grip to another pad to swap assignments, or choose an Xbox button with the pencil.')}</p></div>${p.customMode?`<span class="chip">${tr('CUSTOM · 8 DAVUL / 4 AKOR','CUSTOM · 8 DRUMS / 4 CHORDS')}</span>`:p.role==='pads'?`<select class="pad-preset" aria-label="${tr('Pad hazır ayarı','Pad preset')}" id="pad-preset">${options([['notes',tr('Nota padleri','Note pads')],['dj',tr('DJ / Tek vuruş','DJ / One-shot')],['chords',tr('Akorlar','Chords')],['bass',tr('Bas / Melodi','Bass / Melody')],['bass-seq',tr('Bas sekansörü','Bass sequencer')],['synth-seq',tr('Synth sekansörü','Synth sequencer')],['custom',tr('Özel','Custom')]],p.padPreset||'custom')}</select>`:`<span class="chip">${tr('8 CANLI PAD','8 LIVE PADS')}</span>`}</div>${sequencePart(p.padPreset)?renderSequencePanel(p):''}${p.role==='pads'?renderWorld(p,lang,noteName):renderDrumKit(p)}${renderDuration(p)}${p.role==='pads'?'<div id="gamepad-song-sets"></div>':''}<div class="pad-grid${p.songId?' song-pads':''}">${visiblePads(p).map(i=>{const m=p.buttons[i], position=slots.indexOf(i);return `<div class="pad-card" data-pad-card="${i}" data-slot="${p.id}"><button class="music-pad" style="--pad:${pcolors[i]}" data-pad="${i}" data-slot="${p.id}" ${isPitched(m)&&m.mode==='toggle'?'aria-pressed="false"':''} aria-label="${escapeHTML(padName(m,i,position))}"><span class="pad-top"><span class="pad-xbox">${position>=0?'<b class="song-position">'+(position+1)+'</b> ':''}${buttonLabel(i,lang)}</span><i class="pad-dot"></i></span><span class="pad-label" ${m?.label?'translate="no"':''}>${escapeHTML(mappingName(m))}</span>${m.sound?`<span class="pad-sound-override" title="${escapeHTML(padSoundName(m.sound))}">${escapeHTML(padSoundName(m.sound))}</span>`:''}<span class="pad-bottom"><span>${padPitches(m)}</span>${isPitched(m)?`<span class="pad-behavior">${m.mode==='oneshot'?'300 ms':m.mode==='toggle'?tr('Kilit','Latch'):tr('Tut','Hold')}</span>`: ''}<kbd>${KEYS[i].toUpperCase()}</kbd></span></button><button type="button" class="pad-move" data-move-pad="${i}" aria-label="${tr('Atamayı taşı','Move assignment')} · ${buttonLabel(i,lang)}" title="${tr('Sürükleyerek değiştir','Drag to swap')}">${icon('move')}</button><button type="button" class="pad-edit" data-edit-button="${i}" aria-label="${tr('Atamayı düzenle','Edit assignment')} · ${buttonLabel(i,lang)}" title="${tr('Atamayı düzenle','Edit assignment')} · ${buttonLabel(i,lang)}">${icon('edit')}</button></div>`;}).join('')}</div>${p.role==='pads'||Object.values(p.buttons).some(isPitched)?renderPedal(p):''}</section>`;
}
function previewBank(){
  const el=$('#world-preview');if(!el)return;
  const p=players[selected],bank=normalizeBank(p.worldBank,p.id);
  const previews=Array.from({length:8},(_,i)=>{const notes=tonesForDegree(bank,i);return notes.length?noteName(notes[0]):'—';});
  el.textContent=scaleLabel(getScale(bank.scale),lang)+' · '+previews.join(' / ');
}
document.addEventListener('toggle',e=>{if(e.target.id==='world-bank'&&e.target.open)previewBank();},true);
function sensitivityText(value) {
  return Number(value??1).toLocaleString(lang,{maximumFractionDigits:2})+'×';
}
function axisOutputText(action,value) {
  if(value===undefined||action==='off')return '—';
  if(action==='pitch')return String(Math.round(value*(value<0?8192:8191)));
  return String(Math.round(value*127));
}
function renderAnalogAssignments(p){
  return `<section class="analog-assignments"><h3>${tr('Analog atamalar','Analog assignments')}</h3>
    <div class="analog-routes">${['lt','rt','lx','ly','rx','ry'].map(id=>{
      const m=p.axes[id];
      const code=m.action.startsWith('cc:')?'CC '+m.action.slice(3):({modulation:'CC 1',expression:'CC 11',brightness:'CC 74',sustain:'CC 64',volume:'CC 7',reverb:'CC 91',pan:'CC 10',chorus:'CC 93'})[m.action];
      return `<button class="analog-route" data-edit-axis="${id}"><small>${id.toUpperCase()} · ${escapeHTML(axisName(id,lang))}</small><strong>${escapeHTML(actionName(m.action))}</strong><span class="analog-detail"><span>${code?code+' · ':''}<span data-axis-output="${id}">${axisOutputText(m.action,axisOutputs[p.id][id])}</span></span><span>${sensitivityText(m.sensitivity)}</span></span><span class="mini-track"><i data-axis-meter="${id}"></i></span></button>`;
    }).join('')}</div><p class="field-help">${tr('Her hareketin işlevini ve hassasiyetini seç. LS ve RS, çubuklara tıklayınca çalışan ayrı tuşlardır.','Select a movement to set its function and sensitivity. LS and RS are the separate stick-click buttons.')}</p></section>`;
}
function renderHelpers(p){
  const actions=['pitch','modulation','expression','brightness','reverb','volume'];
  return `<section class="panel"><div class="panel-heading"><div><h2>${tr('Sesi şekillendir','Shape the sound')}</h2><p>${tr('Klavye ile nota çal; kol ile kontrol et.','Play notes on a keyboard. Shape them with the controller.')}</p></div><span class="chip">${tr('6 KONTROL','6 CONTROLS')}</span></div><div class="helper-grid">${actions.map(a=>`<div class="helper-control"><div class="field-head"><label for="helper-${a}">${actionName(a)}</label><output data-control-value="${a}">${a==='pitch'?`${Math.round(controls[p.id][a]*100)}%`:`${Math.round(controls[p.id][a]*100)}%`}</output></div><input id="helper-${a}" data-helper-control="${a}" type="range" min="${a==='pitch'?-100:0}" max="100" value="${Math.round(controls[p.id][a]*100)}"><p>${a==='pitch'?tr('İç synth ±2 yarım ses','Built-in synth ±2 semitones'):({modulation:'CC 1',expression:'CC 11',brightness:'CC 74',reverb:'CC 91',volume:'CC 7'})[a]}</p></div>`).join('')}</div>${renderPedal(p)}<div class="helper-actions"><button class="button ghost small" id="reset-controls">${icon('refresh')}${tr('Kontrolleri sıfırla','Reset controls')}</button></div><p class="toolbar-note">${tr(`İç synth’i dinlemek için aşağıdaki tuşları basılı tut. Hedef: <b>P${p.helperTarget+1}</b>. MIDI klavyeni Mikser’den bağlayabilirsin.`,`Hold the keys below to hear the built-in synth. Target: <b>P${p.helperTarget+1}</b>. Connect a MIDI keyboard in Mixer.`)}</p><div class="keyboard-strip">${[60,62,64,65,67,69,71,72].map(n=>`<button class="piano-key" data-test-note="${n}" aria-label="${tr('İç synth','Built-in synth')} ${noteName(n)}">${noteName(n)}</button>`).join('')}</div></section>`;
}
function renderMappings(){
  const p=players[selected];return `<div class="mapping-grid"><section class="panel"><div class="panel-heading"><div><div class="eyebrow inline">${tr('OYUNCU','PLAYER')} 0${p.id+1}</div><h2>${tr('Her tuşa kendi sesin','Your sound, on every button')}</h2><p>${tr('Notaları, akorları veya helper işlevlerini değiştir.','Assign notes, chords or helper functions.')}</p></div><button class="button ghost small" id="reset-mapping">${icon('refresh')}${tr('Sıfırla','Reset')}</button></div><div class="mapping-list">${BUTTONS.map(b=>`<button class="mapping-row" data-edit-button="${b.index}"><span class="mapping-key">${buttonLabel(b.index,lang)}</span><span class="mapping-info"><strong>${escapeHTML(mappingName(p.buttons[b.index]))}</strong><small>${escapeHTML(mappingDetail(p.buttons[b.index]))}${p.buttons[b.index]?.sound?' · '+escapeHTML(padSoundName(p.buttons[b.index].sound)):''}</small></span>${icon('edit')}</button>`).join('')}</div></section><div><section class="panel"><div class="panel-heading"><div><h2>${tr('Çubuklar ve tetikler','Sticks & triggers')}</h2><p>${tr('Sürekli kontrol. Her eksen ayrı bir işlev.','Continuous control. A function for every axis.')}</p></div></div><div class="axis-list">${AXES.map(a=>`<button class="axis-row" data-edit-axis="${a.id}"><span class="axis-name">${axisName(a.id,lang)}</span><div><strong>${escapeHTML(actionName(p.axes[a.id]?.action||'off'))}</strong><small>${p.axes[a.id]?.mode==='keep'?tr('Bırakınca koru','Keep on release'):tr('Bırakınca geri dön','Return on release')}${p.axes[a.id]?.invert?' · '+tr('Ters','Inverted'):''}</small></div>${icon('edit')}</button>`).join('')}</div></section><section class="panel settings-panel"><div class="field"><div class="field-head"><label for="deadzone">${tr('Çubuk ölü bölgesi','Stick dead zone')}</label><output id="deadzone-value">${Math.round(p.deadzone*100)}%</output></div><input id="deadzone" type="range" min="0" max="40" value="${Math.round(p.deadzone*100)}" data-field="deadzone" data-player="${p.id}"><p class="field-help">${tr('Stick’e dokunmadan değer değişiyorsa artır.','Increase this if the stick moves while untouched.')}</p></div>${needsCalibration(connected[selected])?`<p class="warning-inline">${tr('Önce kolun fiziksel düzenini tanıt.', 'Calibrate this controller’s physical layout first.')}</p>`:''}${calibrationButton(selected)}<button class="learn-button ${learn?'active':''}" id="learn-button">${icon('hand')}${learn?tr('Bir tuşa bas…','Press a button…'):tr('Koldaki tuşla atama seç','Choose a mapping with your controller')}</button></section></div></div>`;
}
function renderRouting(){
  return `<div class="route-grid">${players.map(p=>`<section class="panel route-card" style="--player:${COLORS[p.id]};--accent:${COLORS[p.id]}"><div class="panel-heading"><div><div class="eyebrow inline" style="color:${COLORS[p.id]}">${tr('OYUNCU','PLAYER')} 0${p.id+1}</div><h2>${escapeHTML(p.name)}</h2></div>${icon(p.role==='helper'?'sliders':p.role==='pads'?'grid':'gamepad')}</div><div class="inspector-body"><div class="channel-big"><small>${tr('MIDI KANALI','MIDI CH')}</small><strong>${String(midiMainChannel(p)).padStart(2,'0')}</strong></div><div class="field"><label for="route-role-${p.id}">${tr('Rol','Role')}</label><select id="route-role-${p.id}" data-field="role" data-player="${p.id}">${roleOptions(p)}</select></div><div class="field"><label>${tr('Çıkış','Output')}</label>${outputSegments(p)}</div><div class="two-fields"><div class="field"><label for="route-port-${p.id}">MIDI ${tr('çıkışı','output')}</label><select id="route-port-${p.id}" data-field="midiOutput" data-player="${p.id}">${midiOptions(p.midiOutput)}</select></div><div class="field"><label for="route-channel-${p.id}">${tr('Kanal','Channel')}</label>${channelSelect(p,'route-channel-'+p.id)}</div></div>${tuningControl(p)}${renderPadSounds(p)}${p.role==='helper'?`<div class="field"><label for="route-target-${p.id}">${tr('İç ses hedefi','Built-in target')}</label><select id="route-target-${p.id}" data-field="helperTarget" data-player="${p.id}">${options(players.map(x=>[x.id,`P${x.id+1} · ${x.id===p.id?tr('Kendi synth’i','Own synth'):x.name}`]),p.helperTarget)}</select></div>`:`<div class="field"><div class="field-head"><label for="route-volume-${p.id}">${tr('İç ses','Built-in level')}</label><output>${Math.round(p.volume*100)}%</output></div><input id="route-volume-${p.id}" type="range" min="0" max="100" value="${Math.round(p.volume*100)}" data-field="volume" data-player="${p.id}"></div>`}<div class="route-summary">${icon('routing')}<span>${routeMessage(p)}</span></div>${conflict(p)?`<p class="field-help" style="color:#e6b38d">${tr('Ortak kanal: kontroller birlikte etkiler.','Shared channel: controls affect both players.')}</p>`:''}</div></section>`).join('')}</div><div class="panel routing-note">${icon('midi')}<span>${tr('Mikrotonal MIDI için her oyuncunun seçtiği kanalları DAW’da aynı enstrümana yönlendir. Melodi ve akor modları ±2 yarım ses bend aralığı kullanır.','Route each player’s selected channels to one DAW instrument. Melody and chord tuning use a pitch bend range of ±2 semitones.')}</span><button class="button subtle small" data-view="help">${tr('DAW kurulumu','DAW setup')}</button></div><section class="panel input-panel"><h3>${icon('keyboard')} ${tr('MIDI klavye ile iç synth’i çal','Play the built-in synth from a MIDI keyboard')}</h3><div class="field"><label for="input-select">${tr('MIDI girişi','MIDI input')}</label><select id="input-select">${options([['',tr('Dinleme kapalı','Input off')],...midi.inputs.map(i=>[i.id,i.name])],inputId)}</select></div><div class="field"><label for="input-target">${tr('İç synth hedefi','Built-in synth target')}</label><select id="input-target">${options(players.map(p=>[p.id,`P${p.id+1} · ${p.name}`]),inputTarget)}</select></div><div class="field"><label for="input-channel">${tr('Giriş kanalı','Input channel')}</label><select id="input-channel">${options([[0,tr('Tüm kanallar','All channels')],...Array.from({length:16},(_,i)=>[i+1,String(i+1)])],inputChannel)}</select></div><p class="input-description">${tr('Bu giriş yalnızca site içindeki synth’i çalar. DAW’daki synth için klavyeyi DAW’a bağla; helper kolunun MIDI çıkışını aynı enstrümana yönlendir.','This input plays the site’s synth only. For a synth in your DAW, connect the keyboard to the DAW and route the helper controller to that same instrument.')}</p></section><section class="panel monitor"><div class="monitor-heading"><h3>${tr('Canlı olaylar','Live events')}</h3><button class="monitor-toggle" id="clear-monitor">${tr('Temizle','Clear')}</button></div><div class="monitor-list" id="monitor-list" data-empty="${tr('Çaldığında nota ve kontrol mesajları burada görünür.','Play to see note and control messages here.')}"></div></section>`;
}
function renderHelp(){return `<article class="guide-content"><div class="eyebrow">${tr('BİRLİKTE ÇAL','LET’S MAKE SOME NOISE')}</div><h2 class="guide-title">${tr('Kolları bağla. Grubunu kur.','Plug in. Build your band.')}</h2><p class="guide-intro">${tr('İç seslerle hemen çalabilir veya DAW’daki enstrümanlarına MIDI gönderebilirsin. Her kol bağımsızdır; Helper istediğin enstrümanın kontrolünü üstlenir.','Play with the built-in sounds or send MIDI to your instruments in your DAW. Every controller is independent; a Helper shapes the instrument you choose.')}</p><div class="guide-steps">${[
  ['gamepad',tr('Kolları bilgisayara bağla','Connect your controllers'),tr('USB veya Bluetooth kullan. Sayfa açıkken her kolda bir tuşa bas; dört oyuncu kartında bağlantıları göreceksin. Kolları bağlandıkları sırayla P1–P4 olarak kullan.','Use USB or Bluetooth. With this page open, press a button on each controller. They appear as P1–P4 in connection order.')],
  ['headphones',tr('Hemen ses al','Make your first sound'),tr('Sesi başlat’a bas. Bir oyuncu seç; Davul seti, Nota / Akor pad veya MIDI Helper rolünü ata. Kolun tuşları, ekran pad’leri ve A–K klavye tuşları çalmaya hazır.','Press Start playing. Choose a player and assign Drum kit, Note / Chord pads, or MIDI Helper. Use your controller, the pads or the A–K keyboard keys.')],
  ['sliders',tr('Kendi düzenini oluştur','Make it your own'),tr('Kolun üzerindeki tuşa tıklayarak MIDI notasını, akorunu veya işlevini değiştir. Atamalar bölümünde stick ve tetikleri de ayarla. Yanlış tuş yanıyorsa Kolu kalibre et düğmesini aç. Ses ataması seç ile tanınan tuşun sesini düzenleyebilirsin.','Click a control to edit its MIDI note, chord or function. Map sticks and triggers in Mappings. If the wrong button lights up, open Calibrate controller. Choose sound assignment edits what a recognized button plays.')],
  ['routing',tr('Birlikte çal','Play together'),tr('Mikser’de her kola ayrı ses çıkışı ve MIDI kanalı seç. Helper için iç ses hedefini ayrıca belirle. Oturumunu kaydetmek veya aktarmak için Oturum menüsünü kullan.','Choose an output and MIDI channel per player in Mixer. Choose a built-in target separately for Helpers. Use Session to export, import or load a group setup.')]
].map(([i,title,desc])=>`<section class="guide-step">${icon(i,'step-icon')}<h3>${title}</h3><p>${desc}</p></section>`).join('')}</div><div class="guide-callout">${tr('<b>Örnek jam:</b> Oturum → DAW oturumu menüsünde klavyenin kanalını seç. Varsayılan düzende P1 modern davul · kanal 10, P2 DJ padleri · kanal 2, P3 synth helper · kanal 3, P4 akorlar · kanal 4.','<b>A ready-to-play jam:</b> Choose the keyboard channel in Session → DAW jam. The default setup routes P1 drums to channel 10, P2 DJ pads to 2, P3 synth helper to 3 and P4 chords to 4.')}</div><details class="guide-details" open><summary>${tr('Logic Pro & Mac: adım adım MIDI','Logic Pro & Mac: MIDI step by step')}</summary><div><ol><li>${tr('<b>Audio MIDI Setup → Window → Show MIDI Studio → IAC Driver</b> yolunu aç. <b>Device is online</b> seçeneğini etkinleştir ve bir IAC bus oluştur.','Open <b>Audio MIDI Setup → Window → Show MIDI Studio → IAC Driver</b>. Enable <b>Device is online</b> and create an IAC bus.')}</li><li>${tr('Sitede <b>MIDI’yi bağla</b> düğmesine bas ve tarayıcı iznini ver. Her oyuncunun çıkışını <b>MIDI</b> veya <b>İkisi</b> yap. IAC çıkışını ve MIDI kanalını seç.','Click <b>Connect MIDI</b> and allow access. Set each player’s output to <b>MIDI</b> or <b>Both</b>, then choose the IAC bus and MIDI channel.')}</li><li>${tr('Logic’te enstrüman track’lerini aç. Track Inspector içindeki <b>MIDI Input / MIDI In Port</b> ve <b>MIDI In Channel</b> değerlerini eşleştir. İlgili track’lerin <b>Record Enable</b> düğmelerini aç. Menüler Logic sürümüne göre değişebilir.','Create instrument tracks in Logic. Match <b>MIDI Input / MIDI In Port</b> and <b>MIDI In Channel</b> in the Track Inspector. Enable <b>Record Enable</b> on the tracks you want to play. Menu names vary by Logic version.')}</li><li>${tr('Synth helper için MIDI klavyenin notaları ile IAC’den gelen helper mesajlarının <b>aynı synth’e</b> ulaşmasını sağla. Örneğin synth track’inde <b>All MIDI Inputs</b> ve kanal <b>3</b> seç; klavyeyi de kanal 3’e ayarla. Sadece IAC girişini seçersen fiziksel klavyeyi duyamazsın.','For a synth helper, route the keyboard’s notes and the IAC helper messages to <b>the same synth</b>. For example, use <b>All MIDI Inputs</b> and channel <b>3</b> for that track, with the keyboard set to channel 3. Selecting only IAC would exclude the keyboard.')}</li></ol><p style="margin-top:16px"><a href="https://support.apple.com/guide/audio-midi-setup/ams1013/mac" target="_blank" rel="noreferrer">Apple · IAC Driver</a> &nbsp;·&nbsp; <a href="https://support.apple.com/guide/logicpro/lgcp8a4693ee/mac" target="_blank" rel="noreferrer">Apple · ${tr('Birden fazla MIDI enstrümanı','Multiple MIDI instruments')}</a></p></div></details><details class="guide-details"><summary>${tr('DJ pad, synth ve MIDI Learn','DJ pads, synths and MIDI Learn')}</summary><div><ul><li>${tr('DJ pad’leri MIDI nota gönderir. Logic’te Sampler, Drum Machine Designer veya başka bir enstrümanda notaları sample’lara eşleştir. Live Loops hücreleri otomatik atanmaz.','DJ pads send MIDI notes. Map them to samples in Sampler, Drum Machine Designer or another instrument. Live Loops cells are not assigned automatically.')}</li><li>${tr('Vibrato: CC1 · expression: CC11 · sustain: CC64 · filtre: CC74 · reverb: CC91. Plug-in bunları farklı yorumlayabilir; MIDI Learn ile eşleştir veya özel CC seç.','Vibrato: CC1 · expression: CC11 · sustain: CC64 · filter: CC74 · reverb: CC91. Plug-ins may interpret these differently; use MIDI Learn or assign a custom CC.')}</li><li>${tr('Dahili synth tek başına ±2 yarım ses kaydırır. MIDI ile birlikte çalarken kaydırma aralığı padlerin MIDI akorduna göre değişir. DAW’daki enstrümanın bend aralığını kendi içinde ayarla. Aynı kanalın tüm notaları pitch bend ve sustain’i paylaşır.','The built-in synth alone bends ±2 semitones. With simultaneous MIDI output, the bend range follows the pad tuning mode. Set the destination plug-in’s bend range in your DAW. Notes on the same MIDI channel share pitch bend and sustain.')}</li><li>${tr('Nota adlarındaki oktav, uygulamalar arasında farklı görünebilir. Eşleştirirken MIDI nota numarasını kullan.','Octave names may differ between applications. Use the MIDI note number to match assignments.')}</li></ul></div></details><details class="guide-details"><summary>${tr('Tarayıcı, bağlantı ve takılan notalar','Browsers, connections and stuck notes')}</summary><div><ul><li>${tr('Masaüstü Chrome, Edge veya Firefox MIDI’yi destekler. Safari’de iç sesleri kullanabilirsin; Web MIDI erişimi bulunmaz. Site, gerçek tarayıcı yeteneğini kontrol eder.','Desktop Chrome, Edge and Firefox support Web MIDI. Safari can play built-in sounds but does not expose Web MIDI. The site checks actual browser capabilities.')}</li><li>${tr('Dört fiziksel kolun eşzamanlı bağlantısı işletim sistemine ve Bluetooth/USB donanımına da bağlıdır. Kol görünmüyorsa sayfayı öne getir ve bir tuşa bas; gerekirse USB dene.','Four physical controller connections also depend on the operating system and Bluetooth/USB hardware. If a controller is missing, focus this page and press a button, or try USB.')}</li><li>${tr('Standart düzen bildirmeyen kollar için fiziksel tuşları kalibre et. Aynı model ve giriş düzenini bildiren birden fazla kolu, kayıtlı düzenlerini geri yüklemek için aynı sırada bağla.','Calibrate physical buttons on controllers with a nonstandard layout. If several devices report the same identity and layout, reconnect them in the same order to restore their saved profiles.')}</li><li>${tr('<b>Esc / Panik</b> tüm notaları ve sustain’i bırakır, pitch’i ortalar. DAW’a veya başka bir sekmeye geçerken Canlı pencere’yi aç. Pencereyi görünür tut ve her kolda bir tuşa bas.','<b>Esc / Panic</b> releases all notes and sustain, and centers pitch. Open Live window before switching to your DAW or another tab. Keep it visible and press a button on each controller.')}</li><li>${tr('Atamalar bu tarayıcıda saklanır. Farklı cihaza geçmeden önce Oturum’dan JSON dışa aktar. Sesler sitede sentezlenir; mikrofon veya kamera izni gerekmez.','Mappings are saved in this browser. Export a session JSON before moving to another device. Sounds are synthesized locally; no microphone or camera is needed.')}</li></ul><p style="margin-top:14px"><a href="https://developer.mozilla.org/en-US/docs/Web/API/Web_MIDI_API" target="_blank" rel="noreferrer">MDN · Web MIDI</a> &nbsp;·&nbsp; <a href="https://developer.mozilla.org/en-US/docs/Web/API/Gamepad_API/Using_the_Gamepad_API" target="_blank" rel="noreferrer">MDN · Gamepad API</a></p></div></details></article>`;}
function renderTransport(){
  $('#transport').innerHTML=`<div class="transport-section master-section">${icon('volume','transport-icon')}<label class="label" for="master">${tr('ANA SES','MASTER')}</label><input id="master" class="master-slider" type="range" min="0" max="100" value="${Math.round(master*100)}" aria-label="${tr('Ana iç ses seviyesi','Master built-in volume')}"><output id="master-value">${Math.round(master*100)}%</output><span class="audio-status" id="audio-status">${audio.ready?`${Math.round(audio.context.sampleRate/1000)} kHz`:'WEB AUDIO'}</span></div><div class="transport-section tempo-section"><button class="metronome ${metronome?'active':''}" id="metronome-button" aria-pressed="${metronome}">${icon('metronome')}<span>${tr('Metronom','Metronome')}</span><span class="beat-lights" aria-hidden="true">${Array.from({length:meter.numerator},(_,i)=>`<i class="${metronome&&beat===i?'beat':''}"></i>`).join('')}</span></button><span class="transport-divider"></span><input id="bpm" class="bpm-input" type="number" min="40" max="240" value="${bpm}" aria-label="Tempo BPM"><label class="label" for="bpm">BPM</label></div><div class="transport-section panic-section"><span class="audio-status">${tr('DÖRT KOL. TEK SAHNE.','FOUR CONTROLLERS. ONE STAGE.')}</span><button class="panic-button" id="panic-button">${tr('Panik','Panic')}<kbd>ESC</kbd></button></div>`;
}

function cancelHands(){
  playbackGeneration++;startTask=null;
  releaseHandInputs();
}
function releaseHandInputs(){
  for(const record of pointerKeys.values()){record.down=false;record.pad?.classList.remove('pressed');}
  for(const record of keyboardKeys.values())record.down=false;
  pointerKeys.clear();keyboardKeys.clear();performanceEngine.releaseHands();clearHeldButtons(undefined,true);restoreHeldButtons();updateRunning();
  applyDeskLanguage();
}
function primeTriggerRests(slot) {
  if(!performanceEngine.running)return;
  const applied=performanceEngine.primeTriggerRests(slot,id=>input.isTriggerResting(slot,id));
  Object.assign(axisOutputs[slot],applied);
  for(const id of Object.keys(applied))updateAxisVisual(slot,id,0);
}
function resetPlayerPerformance(slot){if(songPanel?.slot===slot)songPanel.controller.stop();cancelHands();performanceEngine.stopPlayer(slot);axisOutputs[slot]={};controls[slot]=freshControls();}
async function startPlaying(fromLiveWindow=false){
  if(performanceEngine.running)return true;
  if(document.hidden&&!fromLiveWindow)return false;
  if(startTask&&startTask.generation===playbackGeneration)return startTask.promise;
  const task={generation:playbackGeneration,promise:null};startTask=task;updateRunning();
  task.promise=(async()=>{
    const ready=await audio.start();
    if(task.generation!==playbackGeneration)return false;
    if(!ready && !players.some(p=>p.output!=='internal' && midi.outputs.some(port=>port.id===p.midiOutput))){toast(tr('Ses başlatılamadı. Tarayıcıdaki ses iznini kontrol edip yeniden dene.', 'Audio could not start: '+audio.lastError));return false;}
    performanceEngine.running=true;performanceEngine.mutedDrums.clear();syncSequences();sequencer.start();players.forEach(p=>{primeTriggerRests(p.id);audio.setPlayerVolume(p.id,p.volume);audio.setKit(p.id,p.kit);});audio.setMaster(master);
    updateRunning();renderTransport();updateSequenceStatus(selected);return true;
  })();
  try{return await task.promise;}finally{if(startTask===task){startTask=null;updateRunning();}}
}
function stopPlaying(message=false){songPanel?.controller.stop();midiPanel?.reset();rumble.engine.stop();pitchCheck.stop();cancelHands();clearHeldButtons();performanceEngine.running=false;clearIncoming();performanceEngine.panic();stopMetronome();axisOutputs=axisOutputs.map(()=>({}));controls=controls.map(freshControls);$$('.pressed,.latched').forEach(e=>e.classList.remove('pressed','latched'));for(const output of $$('[data-axis-output]'))output.textContent='—';updateRunning();renderTransport();updateSequenceStatus(selected);if(message)toast(tr('Oturum durdu. Notalar ve kontroller bırakıldı.','Session stopped. Notes and controls released.'));}
function panic(){songPanel?.controller.stop();midiPanel?.reset();rumble.engine.stop();pitchCheck.stop();cancelHands();clearHeldButtons();clearIncoming();performanceEngine.panic();axisOutputs=axisOutputs.map(()=>({}));controls=controls.map(freshControls);$$('.pressed,.latched').forEach(e=>e.classList.remove('pressed','latched'));render();toast(tr('Tüm notalar bırakıldı. Sustain kapalı, pitch merkezde.','All notes released. Sustain off, pitch centered.'));}
function stopMetronome(){metronome=false;beat=-1;sequencer.setMetronome(false);}
function startMetronome(){sequencer.setMetronome(true);}
async function connectMidi(){
  if(typeof navigator.requestMIDIAccess!=='function'){toast(tr('Bu tarayıcı Web MIDI sunmuyor. İç sesleri kullanabilir veya masaüstü Chrome, Edge ya da Firefox ile açabilirsin.','This browser does not expose Web MIDI. Use built-in sound, or open in desktop Chrome, Edge or Firefox.'));return;}
  const ok=await midi.connect();midiReady=ok||midiReady;render();
  if(ok)toast(midi.outputs.length?tr('MIDI hazır. Oyuncunun çıkışını MIDI veya İkisi yap.','MIDI ready. Set a player’s output to MIDI or Both.'):tr('MIDI erişimi açık; çıkış bulunamadı. Mac’te IAC Driver’ı etkinleştir.','MIDI access enabled; no outputs found. Enable IAC Driver on your Mac.'));
}
function releaseUnroutedVoices() {
  midi.tuning.releaseWhere(voice=>{
    const match=/^p(\d+):/.exec(voice.owner);
    if(!match)return false;
    const player=players[Number(match[1])];
    return !player || player.output==='internal' || player.midiOutput!==voice.port ||
      midiMainChannel(player)!==voice.route.channel || !midiMembers(player,players)?.includes(voice.member);
  });
}
function changePlayer(slot,key,value){
  const p=players[slot];if(!p)return;
  if((key==='noteSound'||key==='chordSound') && !(key==='chordSound' && value==='') && !isPadSound(value))return;
  const routing=['role','output','midiOutput','channel','helperTarget','kit'].includes(key);
  if(routing)resetPlayerPerformance(slot);
  if(key === 'role') {
    let next = rolePreset(value, slot, p);
    if(value==='drums'){
      const id=next.drumKitPreset || DRUM_KIT_PRESETS.find(kit=>kit.kit===next.kit)?.id
        || ({electronic:'house',lofi:'hiphop'})[next.kit] || 'classic';
      next=applyDrumKit(next,id);
      audio.setKit(slot,next.kit);
    }
    players[slot] = withPlayerDisplay(value === 'pads' ? padPreset(next, 'notes') : next, lang, p);
  }
  else if(['channel','helperTarget','velocity'].includes(key))p[key]=Number(value);
  else if(['volume','deadzone'].includes(key))p[key]=Number(value)/100;
  else p[key]=value;
  if(routing)releaseUnroutedVoices();
  if(key==='volume')audio.setPlayerVolume(slot,p.volume);
  if(key==='deadzone')input.setDeadzone(slot,p.deadzone);
  if(key==='kit'){audio.setKit(slot,p.kit);protectEditedKit(p);}
  if(routing)primeTriggerRests(slot);
  save();if(routing)render();
}
function setView(next){cancelHands();learn=false;view=next;render();}
function selectPlayer(slot){cancelHands();learn=false;selected=slot;save();render();}
function pulsePlayer(slot){const el=$(`[data-select-player="${slot}"]`);if(!el)return;el.classList.add('playing');clearTimeout(el._pulseTimer);el._pulseTimer=setTimeout(()=>el.classList.remove('playing'),150);}
// Keep the physical controller, computer keyboard and each pointer independent.
// A view can be redrawn while a musician continues holding a physical button.
const heldButtons = Array.from({ length: 4 }, () => new Map());

function paintHeldButton(slot, index) {
  if (slot !== selected) return;
  const held = heldButtons[slot].has(index);
  for (const element of $$(`[data-controller-button="${index}"],[data-pad="${index}"]`)) {
    element.classList.toggle('pressed', held);
  }
}

function restoreHeldButtons() {
  for (const index of heldButtons[selected].keys()) paintHeldButton(selected, index);
}

function clearHeldButtons(slot, keepGamepad = false) {
  heldButtons.forEach((buttons, player) => {
    if (slot !== undefined && slot !== player) return;
    for (const [index, sources] of buttons) {
      for (const source of sources) {
        if (!keepGamepad || (source !== 'gamepad' && source !== 'song')) sources.delete(source);
      }
      if (!sources.size) buttons.delete(index);
      paintHeldButton(player, index);
    }
  });
}

function buttonVisual(slot, index, down, source = 'gamepad') {
  const buttons = heldButtons[slot];
  if (down) {
    if (songPanel?.slot === slot && source !== 'song' && !buttons.get(index)?.has(source)) {
      if (players[slot].buttons[index]?.action === 'panic') songPanel.controller.stop();
      const position = songPanel.slots.indexOf(index);
      if (performanceEngine.running && position >= 0 && !$('#modal').open) songPanel.controller.hit(position);
    }
    if (!buttons.has(index)) buttons.set(index, new Set());
    buttons.get(index).add(source);
    pulsePlayer(slot);
  } else {
    const sources = buttons.get(index);
    sources?.delete(source);
    if (!sources?.size) buttons.delete(index);
  }
  paintHeldButton(slot, index);
}
function controlVisual(slot,action,value,source){controls[slot][action]=value;if(slot!==selected)return;const range=$(`[data-helper-control="${action}"]`);if(range&&source!=='slider')range.value=String(Math.round(value*100));const output=$(`[data-control-value="${action}"]`);if(output)output.textContent=`${Math.round(value*100)}%`;}
function paintPadLatch(slot,index,latched) {
  if(slot!==selected) return;
  const pad=$(`[data-pad="${index}"]`);
  if(pad) {
    pad.classList.toggle('latched',latched);
    if(pad.hasAttribute('aria-pressed'))pad.setAttribute('aria-pressed',String(latched));
  }
  for (const hit of $$(`[data-controller-button="${index}"]`)) hit.classList.toggle('latched',latched);
}
function pedalVisual(slot,state) {
  controls[slot].sustain=state.active;
  if (slot!==selected) return;
  const lamp=$('[data-pedal-state]');
  if (lamp) {
    lamp.textContent=state.active?tr('Açık','On'):tr('Kapalı','Off');
    lamp.classList.toggle('active',state.active);
  }
  for (const [selector, pressed] of [['[data-pedal-hold]',state.held],['#sustain-button',state.latched]]) {
    const button=$(selector);
    if(button) {button.setAttribute('aria-pressed',String(pressed));button.classList.toggle('active',pressed);}
  }
}
function updateAxisVisual(slot,axis,value){
  if(slot!==selected||view!=='play')return;
  for(const meter of $$(`[data-axis-meter="${axis}"]`))meter.style.width=`${Math.abs(value)*100}%`;
  if(axis==='lt'||axis==='rt') {
    const travel=$(`[data-trigger-travel="${axis}"]`);
    if(travel)travel.style.setProperty('--travel',String(value));
  }
  const readout=$(`[data-axis-output="${axis}"]`);
  if(readout)readout.textContent=axisOutputText(players[slot].axes[axis]?.action,axisOutputs[slot][axis]);
  if(['lx','ly','rx','ry'].includes(axis)){
    const left=axis.startsWith('l'),stick=$(`[data-stick="${left?'left':'right'}"]`);
    if(stick)stick.style.transform=`translate(${(axisValues[slot][left?'lx':'rx']||0)*8}px,${(axisValues[slot][left?'ly':'ry']||0)*8}px)`;
  }
}
function recordEvent(e){
  if(e.kind==='release')return;pulsePlayer(e.slot);
  if(e.kind==='control'){const key=`${e.slot}:${e.action}`,last=eventLogTimes.get(key)||0;if(Date.now()-last<180)return;eventLogTimes.set(key,Date.now());}
  eventLog.unshift({...e,time:new Date().toLocaleTimeString(lang==='tr'?'tr-TR':'en-GB',{hour12:false})});if(eventLog.length>50)eventLog.length=50;
  if(view==='routing')updateMonitor();
}
function updateMonitor(){const el=$('#monitor-list');if(!el)return;el.innerHTML=eventLog.slice(0,30).map(e=>`<div class="monitor-event"><span class="event-time">${e.time}</span><span class="event-player" style="--accent:${COLORS[e.slot]}">P${e.slot+1}</span><span>${e.kind==='note'?`${tr('NOTA','NOTE')} ${e.notes.map(formatPitch).join('+')} · ${tr('ŞİDDET','VEL')} ${e.velocity}`:`${escapeHTML(actionName(e.action))} ${e.action==='pitch'?Math.round(e.value*8191):Math.round(Number(e.value)*127)}`} · ${tr('KAN','CH')} ${e.channel} · ${e.midi?'MIDI':tr('İÇ SES','BUILT-IN')}</span></div>`).join('');}
function clearIncoming(){performanceEngine.clearInputNotes();performanceEngine.resetDrumSource(inputTarget);performanceEngine.releaseLocalOwner('midi-input:');}
function handleMidiInput(message){
  if(panelPrograms.receive(message)){midiPanel?.refresh();}
  if(!performanceEngine.running || rumble.engine.receive(message.data))return;const [status,a,b=0]=message.data;const kind=status&240,ch=(status&15)+1;
  if(inputChannel&&ch!==inputChannel)return;const key=`input:${ch}:${a}`;
  if(kind===144&&b>0){performanceEngine.inputNote(inputTarget,a,b,key);pulsePlayer(inputTarget);}
  else if(kind===128||(kind===144&&b===0))performanceEngine.inputNote(inputTarget,a,0,key);
  else if(kind===224)performanceEngine.localControl(`midi-input:${inputId}:${ch}:`,inputTarget,'pitch',((b<<7|a)-8192)/8192);
  else if(kind===176){const action=({1:'modulation',7:'volume',11:'expression',64:'sustain',74:'brightness',91:'reverb'})[a];if(action)performanceEngine.localControl(`midi-input:${inputId}:${ch}:`,inputTarget,action,a===64?b>=64:b/127);if(a===123||a===120){performanceEngine.clearInputNotes(`input:${ch}:`,{immediate:a===120});performanceEngine.resetDrumSource(inputTarget);}}
}

function showModal(title,subtitle,body,footer=''){
  songPanel?.controller.stop();
  cancelHands();
  $('#modal-content').innerHTML=`<div class="modal-header"><div><h2>${escapeHTML(title)}</h2>${subtitle?`<p>${escapeHTML(subtitle)}</p>`:''}</div><button class="icon-button" data-close-modal aria-label="${tr('Kapat','Close')}">${icon('close')}</button></div><div class="modal-body">${body}</div>${footer?`<div class="modal-footer">${footer}</div>`:''}`;
  if(!$('#modal').open)$('#modal').showModal();
}
function closeModal(){ $('#modal').close();modalKind='';editor=null; }
function openPlayerName(slot) {
  const p=players[slot], display=playerDisplay(p,lang);
  modalKind='rename';editor={slot};
  const previous=p.previousName?`<button type="button" class="button subtle small" id="use-previous-name">${tr('Önceki kayıtlı adı kullan','Use previous saved name')}</button>`:'';
  showModal(tr('Oyuncuna bir ad ver','Name your player'),'',`<div class="field"><label for="player-name-input">${tr('Oyuncu / enstrüman adı','Player / instrument name')}</label>
    <input id="player-name-input" type="text" maxlength="32" placeholder="${escapeHTML(display.modeTitle)}" value="${escapeHTML(display.nameMode==='custom'?p.name:'')}">
    <p class="field-help">${tr('Etkin modu başlık olarak kullanmak için adı boş bırak.','Leave the name blank to use the active mode as the title.')}</p>${previous}</div>`,
    `<button class="button primary" id="save-name">${tr('Kaydet','Save')}</button>`);
}
// The stored decimal MIDI pitch remains the authority. Editing one row leaves the
// full-precision values of the other voices intact, even when their cents display is shorter.
function renderChordVoices(){
  const input=$('#custom-notes'), rows=$('#chord-voices');
  if(!input || !rows)return;
  const pitches=parseChordNotes(input.value) || [];
  rows.innerHTML=pitches.map((pitch,i)=>{
    const midi=Math.round(pitch), cents=Number(((pitch-midi)*100).toFixed(6));
    const voice=tr('Ses','Voice')+' '+(i+1);
    return `<div class="chord-voice"><label>${voice}<select data-voice-note="${i}">${options(Array.from({length:128},(_,n)=>[n,noteName(n)]),midi)}</select></label><label>${tr('Sent','Cents')}<input type="number" data-voice-cents="${i}" aria-label="${voice} · ${tr('Sent','Cents')}" step="any" value="${cents}"></label><button type="button" data-remove-voice="${i}" class="button ghost small" aria-label="${tr('Sesi sil','Remove voice')} ${i+1}" ${pitches.length===1?'disabled':''}>×</button></div>`;
  }).join('');
  $('#voice-add').disabled=pitches.length===0 || pitches.length>=8;
}
function syncNoteCents() {
  const cents=$('#mapping-cents');
  if(!cents)return;
  const pitch=$('#mapping-note').valueAsNumber;
  if(!Number.isFinite(pitch))return;
  const base=Math.round(pitch);
  cents.dataset.base=String(base);
  cents.value=String(Number(((pitch-base)*100).toFixed(6)));
  $('#cents-reference').textContent=noteName(base);
}
function applyNoteCents(el) {
  const pitch=Number(el.dataset.base)+el.valueAsNumber/100;
  if(!Number.isFinite(pitch) || pitch<0 || pitch>127)return false;
  $('#mapping-note').value=pitch;
  $('#note-preview').textContent=noteName(pitch);updateOctaves();return true;
}
function updateOctaves(){
  const select=$('#mapping-octave');if(!select)return;
  const root=Number($('#mapping-note').value), octave=Math.floor(Math.round(root)/12)-1;
  const quality=$('#chord-quality')?.value;
  const pitches=quality==='custom' ? parseChordNotes($('#custom-notes').value)||[root] :
    (CHORD_INTERVALS[quality]||[0]).map(interval=>root+interval);
  const choices=[];
  for(let n=-1;n<=9;n++){
    const shift=12*(n-octave);
    if(pitches.every(p=>p+shift>=0 && p+shift<=127))choices.push([n,n]);
  }
  select.innerHTML=options(choices,octave);
}
function writeVoicePitches(pitches) {
  $('#custom-notes').value=pitches.join(', ');
  $('#mapping-note').value=pitches[0]; $('#note-preview').textContent=noteName(pitches[0]);updateOctaves();
}
function changeVoice(el) {
  const pitches=parseChordNotes($('#custom-notes').value);
  if(!pitches)return;
  const i=Number(el.dataset.voiceNote??el.dataset.voiceCents);
  const base=Math.round(pitches[i]);
  const next=el.hasAttribute('data-voice-note') ? Number(el.value)+(pitches[i]-base) : base+Number(el.value)/100;
  if(!el.value.trim() || !Number.isFinite(next) || next<0 || next>127 || pitches.some((n,j)=>j!==i&&n===next)){
    renderChordVoices();toast(tr('Geçerli ve farklı bir perde seç.','Choose a distinct pitch in the MIDI range.'));return;
  }
  pitches[i]=next;writeVoicePitches(pitches);renderChordVoices();
  document.querySelector('[data-'+(el.hasAttribute('data-voice-note')?'voice-note':'voice-cents')+'="'+i+'"]')?.focus();
}
function openButtonEditor(index){
  const p=players[selected];editor={slot:selected,index,bank:normalizeBank(p.worldBank,p.id),mapping:structuredClone(p.buttons[index]||{type:'off'}),kind:'button'};modalKind='button';
  const label=buttonLabel(index,lang);
  const targets=BUTTONS.map(b=>[b.index,buttonLabel(b.index,lang)+' · '+mappingName(p.buttons[b.index])]);
  showModal(`${label} · ${tr('Tuş ataması','Button assignment')}`,`${tr('OYUNCU','PLAYER')} 0${selected+1} · ${p.name}`,`<div class="field"><label for="binding-target">${tr('Xbox tuşu','Xbox button')}</label><select id="binding-target">${options(targets,index)}</select><p class="field-help">${tr('Başka bir tuş seçersen o tuşun mevcut ataması buraya taşınır.','Selecting another button moves its current assignment here.')}</p></div><div class="field"><label for="mapping-type">${tr('Bu tuş ne yapsın?','What should this button do?')}</label><select id="mapping-type">${options([['drum',tr('Davul sesi','Drum voice')],['note',tr('Tek nota / sample pad','Single note / sample pad')],['chord',tr('Akor','Chord')],['control',tr('Helper kontrolü','Helper control')],['off',tr('Atamasız','Unassigned')]],editor.mapping.type)}</select></div><div id="mapping-fields"></div>`,`<button class="button ghost" data-close-modal>${tr('Vazgeç','Cancel')}</button><button class="button primary" id="save-mapping">${icon('check')}${tr('Atamayı kaydet','Save assignment')}</button>`);
  renderMappingFields();
}
function renderMappingFields(){
  if(!editor)return;const type=$('#mapping-type').value,m=editor.mapping;
  let html='';
  if(type==='drum')html=`<div class="field"><label for="drum-choice">${tr('İç davul sesi','Built-in drum voice')}</label><select id="drum-choice">${options(DRUMS.map(d=>[d.id,drumName(d.id,lang)]),m.drum||'kick')}</select></div><div class="field"><label for="mapping-note">${tr('MIDI nota numarası','MIDI note number')}</label><input id="mapping-note" type="number" min="0" max="127" value="${m.type==='drum'?m.note:36}"><p class="field-help">${tr('DAW’daki davul sesinin notasını buraya gir. İç davul sesi yukarıdaki seçimden gelir.','Match the note of the drum in your DAW. The built-in voice follows the selection above.')}</p></div>`;
  if(type==='note'||type==='chord'){
    html=`<div class="modal-two"><div class="field"><label for="mapping-note">${type==='chord'?tr('Kök MIDI notası','Root MIDI note'):tr('MIDI nota numarası','MIDI note number')}</label><input id="mapping-note" type="number" min="0" max="127" step="any" value="${m.type==='chord'?m.notes[0]:m.note??60}">${type==='note'?`<label for="mapping-cents">${tr('Sent','Cents')} · <span id="cents-reference"></span></label><input id="mapping-cents" type="number" step="any">`:''}<label class="octave-row">${tr('Oktav','Octave')}<select id="mapping-octave"></select></label><p class="field-help" id="note-preview">${noteName(m.type==='chord'?m.notes[0]:m.note??60)}</p></div><div class="field"><label for="mapping-mode">${tr('Çalma şekli','Play behavior')}</label><select id="mapping-mode">${options(durationOptions(),editorDuration(m,type))}</select></div></div>`;
    if(type==='chord'){const notes=m.type==='chord'?m.notes:[60,64,67],quality=chordQuality(notes);html+=`<div class="field"><label for="chord-quality">${tr('Akor türü','Chord type')}</label><select id="chord-quality">${options([['major',tr('Majör','Major')],['minor',tr('Minör','Minor')],['dim',tr('Eksilmiş','Diminished')],['fifth',tr('Açık beşli','Open fifth')],['sus2','Sus2'],['sus4','Sus4'],['minor7',tr('Minör 7','Minor 7')],['major7',tr('Majör 7','Major 7')],['custom',tr('Özel notalar','Custom notes')]],quality)}</select>${sequencePart(players[editor.slot].padPreset)?'<p class="field-help">'+tr('Bu notalar bas veya synth kalıbının armonisini belirler.','These notes supply the harmony for a bass or synth pattern.')+'</p>':''}</div><div id="custom-notes-field" class="field ${quality==='custom'?'':'hidden'}"><div id="chord-voices"></div><button type="button" id="voice-add" class="button subtle small">${tr('Ses ekle','Add voice')}</button><details><summary>${tr('MIDI perdelerini yapıştır','Paste MIDI pitches')}</summary><label for="custom-notes">${tr('Virgülle ayrılmış 1–8 perde','1–8 comma-separated pitches')}</label><input id="custom-notes" type="text" value="${escapeHTML(notes.join(', '))}"></details></div>`;}
    const soundPlayer=players[performanceEngine.target(players[editor.slot])];
    const inherited=tr('Oyuncunun sesi','Player sound')+' · '+padSoundName(padSoundFor(soundPlayer,type==='chord'));
    html+=`<div class="field"><label for="mapping-sound">${tr('Bu pad’in dahili sesi','Built-in sound for this pad')}</label>
      <select id="mapping-sound">${soundOptions(m.sound || '',inherited)}</select></div>`;
    html+=renderDegreePicker(editor.bank,lang,noteName,type==='chord');
    html+=`<p id="oneshot-info" class="field-help" ${editorDuration(m,type)==='oneshot'?'':'hidden'}>${tr('One-shot, 300 ms sonra Note Off gönderir. Sample’ın tam süresini hedef enstrümanın one-shot ayarı belirler.','One-shot sends Note Off after 300 ms. The destination instrument’s one-shot setting determines the full sample length.')}</p>`;
  }
  if(type==='control')html=`<div class="field"><label for="control-action">${tr('İşlev','Function')}</label><select id="control-action">${controlOptions(m.action||'sustain',true)}</select></div><div id="custom-cc-field" class="field ${m.action?.startsWith('cc:')?'':'hidden'}"><label for="custom-cc">${tr('Özel CC numarası','Custom CC number')}</label><input id="custom-cc" type="number" min="0" max="119" value="${m.action?.startsWith('cc:')?m.action.slice(3):20}"><p class="field-help">${tr('Özel CC yalnızca MIDI’ye gönderilir.','Custom CC is sent to MIDI only.')}</p></div><div class="field"><label for="mapping-mode">${tr('Davranış','Behavior')}</label><select id="mapping-mode">${options([['hold',tr('Basılı tut','Hold')],['toggle',tr('Aç / kapat','Toggle')]],m.mode||'hold')}</select></div>`;
  if(type==='off')html=`<p class="empty-note">${tr('Bu tuş nota veya kontrol mesajı göndermeyecek.','This button will not send notes or control messages.')}</p>`;
  if(['drum','note','chord'].includes(type))html+=`<div class="field"><label for="pad-label">${tr('Pad adı (isteğe bağlı)','Pad name (optional)')}</label><input id="pad-label" maxlength="32" value="${escapeHTML(m.label??'')}" autocomplete="off"></div>`;
  $('#mapping-fields').innerHTML=html;
  if(type==='note')syncNoteCents();
  if(type==='chord')renderChordVoices();
  if(type==='chord'||type==='note') updateOctaves();
}
function openPedalAssignment() {
  const p=players[selected];
  const preferred=BUTTONS.find(button=>isPedal(p.buttons[button.index]) && p.buttons[button.index].mode==='hold') ||
    BUTTONS.find(button=>p.buttons[button.index]?.type==='off') || BUTTONS.find(button=>button.index===11);
  const choices=BUTTONS.map(button=>[button.index,`${buttonLabel(button.index,lang)} · ${mappingName(p.buttons[button.index])}`]);
  editor={slot:selected,kind:'pedal'};modalKind='pedal';
  showModal(tr('Kola sustain ata','Assign sustain'),`P${selected+1} · ${p.name}`,
    `<div class="field"><label for="pedal-button-select">${tr('Xbox tuşu ve mevcut ataması','Xbox button and current assignment')}</label><select id="pedal-button-select">${options(choices,preferred.index)}</select></div>
    <div class="field"><label for="pedal-mode-select">${tr('Pedal davranışı','Pedal behavior')}</label><select id="pedal-mode-select">${options([['hold',tr('Basılı tuttuğunda açık','Hold to sustain')],['toggle',tr('Bir basışta aç, tekrar basınca kapat','Press to latch, press again to release')]],'hold')}</select></div><p class="field-help">${tr('Kaydettiğinde seçtiğin tuş sustain görevini alır.', 'Saving makes the selected button a sustain pedal.')}</p>`,
    `<button class="button ghost" data-close-modal>${tr('Vazgeç','Cancel')}</button><button class="button primary" id="save-pedal-binding">${tr('Sustain ata','Assign pedal')}</button>`);
}

function savePedalAssignment() {
  if(editor?.kind!=='pedal')return;
  const {slot}=editor, index=Number($('#pedal-button-select').value), mode=$('#pedal-mode-select').value;
  if(!BUTTONS.some(button=>button.index===index)||!['hold','toggle'].includes(mode))return;
  const p=players[slot];
  resetPlayerPerformance(slot);
  p.buttons[index]={type:'control',action:'sustain',mode};
  protectEditedKit(p);
  if(index<8 && p.role==='pads' && !sequencePart(p.padPreset))p.padPreset='custom';
  save();closeModal();render();
  toast(tr('Sustain ataması kaydedildi.','Sustain assignment saved.'));
}
function controlOptions(action,buttons=false){
  const actions=buttons?['sustain','modulation','expression','brightness','volume','reverb','pitchReset','panic']:['off','pitch','modulation','expression','brightness','sustain','volume','reverb','pan','chorus'];
  return options([...actions.map(a=>[a,actionName(a)]),['custom',tr('Özel MIDI CC','Custom MIDI CC')]],action?.startsWith('cc:')?'custom':action);
}
function saveButtonMapping(){
  if(!editor)return;const {slot,index}=editor,p=players[slot],type=$('#mapping-type').value;
  const note=Number($('#mapping-note')?.value??60),mode=$('#mapping-mode')?.value||'hold';let mapping={type:'off'};
  if($('#mapping-note')&&(!$('#mapping-note').value.trim()||!Number.isFinite(note)||note<0||note>127)){toast(tr('0–127 arasında bir nota gir.','Enter a pitch from 0 to 127.'));return;}
  if(type==='drum')mapping={type,drum:$('#drum-choice').value,note:Math.round(note)};
  if(type==='note')mapping={type,note,mode};
  if(type==='chord'){const quality=$('#chord-quality').value,notes=quality==='custom'?parseChordNotes($('#custom-notes').value):CHORD_INTERVALS[quality]?.map(i=>note+i);if(!notes?.length||notes.some(n=>!Number.isFinite(n)||n<0||n>127)){toast(tr('0–127 arasında 1–8 MIDI nota numarası gir.','Enter 1–8 MIDI note numbers between 0 and 127.'));return;}mapping={type,notes,mode};}
  if(type==='control'){let action=$('#control-action').value;if(action==='custom')action=`cc:${clamp(Math.round($('#custom-cc').value),0,119)}`;mapping={type,action,mode};}
  if (editor.mapping.type===type) mapping={...editor.mapping,...mapping};
  if (isPitched(mapping)) {
    const sound=$('#mapping-sound').value;
    if(isPadSound(sound))mapping.sound=sound; else delete mapping.sound;
  }
  if ($('#pad-label')) {
    const label=$('#pad-label').value.trim().slice(0,32);
    if(label) mapping.label=label; else delete mapping.label;
  }
  const destination=Number($('#binding-target').value);
  assignButton(slot,index,destination,mapping);
  closeModal();render();toast(tr('Tuş ataması kaydedildi.','Button assignment saved.'));
}
function assignButton(slot,from,to,mapping) {
  const p=players[slot],indices=[from,to];
  for (const entries of [keyboardKeys,pointerKeys]) for (const record of entries.values()) {
    if (record.slot===slot && indices.includes(record.index)) record.down=false;
  }
  performanceEngine.releaseBindings(slot,indices);
  if (from!==to) p.buttons[from]=p.buttons[to];
  p.buttons[to]=mapping;
  if (p.songId) {
    if (songPanel?.slot === slot) songPanel.controller.stop();
    const chords = songPanel?.slot === slot && !songPanel.custom && songPanel.slots.join() === songSlots(p).join() ? songPanel.controller.chords : null;
    rememberSongEdits(p,indices,profileStorage,chords);
    if (chords && p.songEdits) songPanel.controller.persist();
  }
  protectEditedKit(p);
  if (indices.some(i=>i<8) && !sequencePart(p.padPreset)) p.padPreset='custom';
  save();
}
function openAxisEditor(axis){
  const p=players[selected],m=p.axes[axis]||{action:'off',invert:false,mode:'spring'};editor={kind:'axis',slot:selected,axis};modalKind='axis';
  showModal(`${axis.toUpperCase()} · ${axisName(axis,lang)}`,`${tr('OYUNCU','PLAYER')} 0${selected+1} · ${p.name}`,`<div class="field"><label for="axis-action">${tr('Kontrol edeceği işlev','Control function')}</label><select id="axis-action">${controlOptions(m.action)}</select></div><div id="custom-cc-field" class="field ${m.action.startsWith('cc:')?'':'hidden'}"><label for="custom-cc">${tr('CC numarası','CC number')}</label><input id="custom-cc" type="number" min="0" max="119" value="${m.action.startsWith('cc:')?m.action.slice(3):20}"><p class="field-help">${tr('Özel CC yalnızca MIDI’ye gönderilir.','Custom CC is sent to MIDI only.')}</p></div><div class="field"><div class="field-head"><label for="axis-sensitivity">${tr('Hassasiyet','Sensitivity')}</label><output id="axis-sensitivity-value" for="axis-sensitivity">${sensitivityText(m.sensitivity)}</output></div><input id="axis-sensitivity" type="range" min="0.25" max="2" step="0.05" value="${m.sensitivity??1}"><p class="field-help">${tr('1× doğrusal tepki verir. Düşük değer ince ayarı, yüksek değer küçük harekette daha büyük değişimi sağlar. Tam hareket her ayarda uç değere ulaşır.','1× is linear. Lower values give finer control near rest. Higher values respond sooner. Full travel still reaches the endpoint.')}</p></div><div class="field"><label for="axis-mode">${tr('Bırakınca ne olsun?','What happens on release?')}</label><select id="axis-mode">${options([['spring',tr('Nötr değere dön','Return to neutral')],['keep',tr('Son değeri koru','Keep the last value')]],m.mode)}</select></div><div class="check-row"><input id="axis-invert" type="checkbox" ${m.invert?'checked':''}><label for="axis-invert">${tr('Yönü ters çevir','Invert direction')}</label></div><p class="field-help">${axis==='lt'||axis==='rt'?tr('Tetiklerde pitch merkezden tek yöne bükülür. Diğer işlevlerde yönü ters çevirmek, basılı ve bırakılmış uçların değerlerini değiş tokuş eder.','Trigger pitch bends in one direction from center. For other functions, inverting a trigger swaps its released and pressed values.'):tr('Pitch için çubuğun iki yanı aşağı ve yukarı büker. Merkeze döndüğünde nötr değere dönebilir veya son değeri koruyabilirsin.','For pitch, the two sides of a stick bend down and up. Centering can restore the neutral value or keep the last value.')}</p>`,`<button class="button ghost" data-close-modal>${tr('Vazgeç','Cancel')}</button><button class="button primary" id="save-axis">${icon('check')}${tr('Atamayı kaydet','Save assignment')}</button>`);
}
function saveAxisMapping(){
  if(!editor)return;const {slot,axis}=editor;let action=$('#axis-action').value;if(action==='custom')action=`cc:${clamp(Math.round($('#custom-cc').value),0,119)}`;
  resetPlayerPerformance(slot);players[slot].axes[axis]={action,mode:$('#axis-mode').value,invert:$('#axis-invert').checked,sensitivity:clamp($('#axis-sensitivity').value,.25,2)};primeTriggerRests(slot);save();closeModal();render();toast(tr('Eksen ataması kaydedildi.','Axis assignment saved.'));
}
function backupSection() {
  const device = connected[selected];
  if (!device) return '';
  return `<section class="profile-backup"><h3>${tr('Kol kalibrasyonu', 'Controller calibration')} · P${selected+1}</h3><p class="field-help">${tr('Bu kolun tuş düzenini dosyada saklayabilir veya bir yedekten yükleyebilirsin.', 'Save this controller’s button layout to a file or restore a backup.')}</p><div class="session-buttons"><button class="button subtle" id="export-calibration" ${device.profile?'':'disabled'}>${icon('download')}${tr('Yedeği indir', 'Download backup')}</button><button class="button subtle" id="import-calibration">${icon('upload')}${tr('Yedek yükle', 'Restore backup')}</button></div></section>`;
}

function downloadCalibration() {
  const data = createCalibrationBackup(connected[selected]);
  if (!data) return;
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], {type:'application/json'}));
  const link = document.createElement('a');
  link.href = url; link.download = `tihulu-p${selected+1}-calibration.json`; link.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

async function previewCalibrationBackup(file, slot, device) {
  if (!file || !device || connected[slot] !== device) return;
  try {
    if (file.size > 65536) throw new Error('file');
    const data = readCalibrationBackup(JSON.parse(await file.text()), device);
    if (connected[slot] !== device || modalKind !== 'session') return;
    modalKind = 'calibration-import';
    editor = {slot, device, profile:data.profile};
    showModal(tr('Kalibrasyon yedeğini yükle', 'Restore a calibration backup'), `P${slot+1} · ${device.id}`,
      `<p>${tr('Yedekteki kol', 'Controller in backup')} · ${escapeHTML(data.name)}</p><p>${tr(`Bu kolda ${data.count} kontrolün kayıtlı düzeni uygulanacak. Bu işlem devam eden kalibrasyon taslağını da kaldırır.`, `Apply the saved layout for ${data.count} controls to this controller. This also clears any unfinished calibration for it.`)}</p>`,
      `<button class="button subtle" data-close-modal>${tr('Vazgeç','Cancel')}</button><button class="button primary" id="apply-calibration-backup">${tr('Bu kola uygula','Apply to this controller')}</button>`);
  } catch (error) {
    toast(error.message === 'layout' ? tr('Bu yedeğin tuş ve eksen düzeni bağlı kolla uyuşmuyor.', 'This backup uses a different controller layout.') : tr('Geçerli bir TIHULU kol kalibrasyonu JSON dosyası seç.', 'Choose a valid TIHULU controller calibration JSON file.'));
  }
}

function restoreCalibrationBackup() {
  if (modalKind !== 'calibration-import' || !editor || connected[editor.slot] !== editor.device) return;
  const {slot, device, profile} = editor;
  const persisted = deviceProfiles.save(slot, device, profile);
  input.setProfile(slot, device.profile);
  closeModal(); render();
  toast(persisted ? tr(`P${slot+1} kalibrasyonu yedekten yüklendi ve kaydedildi.`, `P${slot+1} calibration restored and saved.`) : tr('Kalibrasyon bu sekmeye yüklendi. Tarayıcı kalıcı kayda izin vermedi.', 'Restored for this tab. Browser storage was unavailable.'));
}

function openSession(){modalKind='session';showModal(tr('Senin grubun, senin oturumun','Your band, your session'),tr('Atamalar otomatik olarak bu tarayıcıya kaydedilir.','Mappings are automatically saved in this browser.'),`<button class="session-preset" id="logic-jam">${icon('midi')}<span><strong>${tr('DAW oturumu','DAW jam')}</strong><small>${tr('Bir MIDI çıkışı üzerinden ayrı DAW enstrümanları çal.','Play separate DAW instruments through one MIDI output.')}</small></span></button><button class="session-preset" data-preset="jam">${icon('gamepad')}<span><strong>${tr('Dört kişilik jam','Four-player jam')}</strong><small>${tr('Davul + DJ pad + synth helper + akor','Drums + DJ pads + synth helper + chords')}</small></span></button><button class="session-preset" data-preset="drums">${icon('grid')}<span><strong>${tr('Dört davulcu','Four drummers')}</strong><small>${tr('Dört ayrı kit, dört ayrı MIDI kanalı','Four independent kits and MIDI channels')}</small></span></button><button class="session-preset" data-preset="helpers">${icon('sliders')}<span><strong>${tr('Dört MIDI Helper','Four MIDI Helpers')}</strong><small>${tr('Dört ayrı enstrüman için sürekli kontrol','Continuous control for four separate instruments')}</small></span></button><p class="field-help">${tr('Dört kişilik jam, davulcu ve Helper hazır ayarları mevcut atamaları değiştirir. Oturumunu dışa aktararak saklayabilirsin.','The four-player, drummer and helper presets replace the current assignments. Export your session to save them.')}</p><div class="session-buttons"><button class="button subtle" id="export-session">${icon('download')}${tr('JSON dışa aktar','Export JSON')}</button><button class="button subtle" id="import-session">${icon('upload')}${tr('Oturum yükle','Import session')}</button></div>${backupSection()}`);}
function logicJamPlan(channel) {
  const channels=logicJamChannels(channel,players);
  const planned=players.map((p,i)=>({...p,output:'midi',midiOutput:'logic',channel:channels[i]}));
  const blocked=planned.filter(p=>p.worldBank?.midi==='mpe' && playsPitches(p) && !midiMembers(p,planned).length);
  return {channels,planned,blocked};
}
function logicJamTable(plan) {
  const {planned,blocked}=plan;
  const warning=blocked.length?`<p class="warning-inline" role="status">${blocked.map(p=>'P'+(p.id+1)).join(', ')} · ${tr('MPE için bu portta kanal 1 ve boş nota kanalları gerekiyor. USB klavyeye başka bir kanal seç veya Mikser’de her MPE enstrümanına ayrı bir MIDI portu ata.',
    'MPE requires channel 1 and available voice channels on this port. Choose another USB keyboard channel or assign a separate MIDI port to each MPE instrument in the mixer.')}</p>`:'';
  return warning+`<table class="logic-channel-table"><thead><tr><th>${tr('Oyuncu','Player')}</th><th>${tr('DAW enstrümanı','DAW instrument')}</th><th>${tr('Ana kanal','Main channel')}</th><th>${tr('Nota kanalları','Voice channels')}</th></tr></thead><tbody>${planned.map(p=>{
    const members=playsPitches(p)?midiMembers(p,planned):null;
    return `<tr><td>P${p.id+1}</td><td>${escapeHTML(p.name)}</td><td>CH ${midiMainChannel(p)}</td><td>${members?members.join(', ')||'—':'—'}</td></tr>`;
  }).join('')}</tbody></table>`;
}
function openLogicJam(channel=3,previousPort='') {
  modalKind='logic-jam';
  const port=midi.outputs.some(p=>p.id===previousPort)?previousPort:midi.outputs.length===1?midi.outputs[0].id:'';
  const items=Array.from({length:16},(_,i)=>[i+1,`CH ${i+1}`]),plan=logicJamPlan(channel);
  showModal(tr('DAW oturumu','DAW jam'),tr('Her oyuncu kendi enstrümanını kontrol eder.','Each player controls a separate instrument.'),`
    <div class="field"><label for="logic-port">${tr('DAW’a giden MIDI çıkışı','MIDI output to DAW')}</label><select id="logic-port">${midiOptions(port)}</select>${!midi.outputs.length?`<button class="button subtle small" id="logic-connect">${icon('midi')}${tr('MIDI çıkışlarını bul','Find MIDI outputs')}</button><p class="field-help">${tr('Mac’te Audio MIDI Setup → MIDI Studio → IAC Driver altında sürücüyü çevrimiçi yap ve bir bus etkinleştir.','On your Mac, open Audio MIDI Setup → MIDI Studio → IAC Driver, bring the driver online and enable a bus.')}</p>`:''}</div>
    <div class="field"><label for="logic-channel">${tr('USB klavyenin gönderdiği MIDI kanalı','USB keyboard transmit channel')}</label><select id="logic-channel">${options(items,channel)}</select></div><div id="logic-channel-table">${logicJamTable(plan)}</div>
    <p class="field-help">${tr('DAW’da her ses için bir enstrüman izi aç. Komalı padler çalarken o oyuncunun ana kanalı ve nota kanalları aynı enstrümana ulaşmalı. Bend aralığını ±2 yarım sese ayarla. Birden çok mikrotonal iz için her enstrümana ayrı IAC portu seçebilirsin.','In your DAW, create an instrument track for each sound. For tuned pads, route the player’s main and voice channels to the same instrument. Set its bend range to ±2 semitones. For multiple microtonal tracks, you can give each instrument a separate IAC port.')}</p>
    <p class="field-help">${tr('Bu işlem her oyuncunun MIDI portunu ve ana kanalını ayarlar.','This sets each player’s MIDI port and main channel.')}</p>`,
    `<button class="button ghost" data-close-modal>${tr('Vazgeç','Cancel')}</button><button class="button primary" id="apply-logic-jam" ${port && !plan.blocked.length?'':'disabled'}>${tr('DAW oturumunu uygula','Apply DAW jam')}</button>`);
}
function applyLogicJam() {
  const port=$('#logic-port').value,channel=$('#logic-channel').value;
  const {channels,blocked}=logicJamPlan(channel);
  if(blocked.length || !midi.outputs.some(p=>p.id===port)){openLogicJam(channel,port);return;}
  stopPlaying();
  for(const p of players) {
    p.output='midi';p.midiOutput=port;p.channel=channels[p.id];
    input.setDeadzone(p.id,p.deadzone);audio.setPlayerVolume(p.id,p.volume);audio.setKit(p.id,p.kit);
  }
  view='routing';learn=false;
  save();closeModal();render();
  toast(tr('DAW yönlendirmesi hazır. Başlatıp kolları çalabilirsin.','DAW routing is ready. Press Start playing to use the controllers.'));
}
function loadPreset(preset){
  stopPlaying();clearIncoming();
  const savedKits=players.map(p=>p.drumKits);
  if(preset==='jam')initDefaults();else players=Array.from({length:4},(_,i)=>({...rolePreset(preset==='drums'?'drums':'helper',i,createPlayer(i)),namePreset:preset,name:tr(preset==='drums'?`Davulcu ${i+1}`:`Helper ${i+1}`,preset==='drums'?`Drummer ${i+1}`:`Helper ${i+1}`),channel:[10,2,3,4][i],output:'internal',helperTarget:i,kit:['studio','electronic','lofi','studio'][i]}));
  if(preset==='drums')players=players.map((p,i)=>applyDrumKit(p,['classic','house','hiphop','jazzfunk'][i]));
  for(const p of players)if(savedKits[p.id]?.length)p.drumKits=savedKits[p.id];
  players.forEach(p=>{input.setDeadzone(p.id,p.deadzone);audio.setPlayerVolume(p.id,p.volume);audio.setKit(p.id,p.kit);if(midi.outputs.length===1)p.midiOutput=midi.outputs[0].id;});selected=0;save();closeModal();render();toast(tr('Yeni oturum hazır. Çalmak için Sesi başlat’a bas.','New session ready. Press Start playing.'));
}
function exportSession(){
  const blob=new Blob([JSON.stringify({format:'tihulu-gamepad-studio',version:1,players,master,bpm,meter},null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='tihulu-gamepad-session.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);toast(tr('Oturum JSON olarak dışa aktarıldı.','Session exported as JSON.'));
}
async function importSession(file){
  if(!file)return;
  try{
    if(file.size>250000)throw new Error('size');
    const data=JSON.parse(await file.text());if(data.format!=='tihulu-gamepad-studio'||data.version!==1||!Array.isArray(data.players)||data.players.length!==4)throw new Error('format');
    const next=data.players.map(restorePlayer);stopPlaying();clearIncoming();
    songPanel?.controller.destroy();songPanel=null;customSetSlots.clear();
    players=next;meter=normalizeMeter(data.meter??players[0]?.accompaniment?.drums?.meter);master=clamp(data.master??.72,0,1);bpm=clamp(data.bpm??110,40,240);players.forEach(p=>{audio.setPlayerVolume(p.id,p.volume);audio.setKit(p.id,p.kit);input.setDeadzone(p.id,p.deadzone);});audio.setMaster(master);save();closeModal();render();toast(tr('Oturum yüklendi. MIDI çıkışlarını kontrol edip çalmaya başla.','Session imported. Check MIDI outputs, then start playing.'));
  }catch{toast(tr('Oturum yüklenemedi. Geçerli bir TIHULU oturum JSON dosyası seç.','Could not load the session. Choose a valid TIHULU session JSON file.'));}
}
function openShortcuts(){modalKind='shortcuts';showModal(tr('Ellerin zaten hazır','Your hands already know the way'),tr('Seçili oyuncunun pad’lerini çalar.','These keys play the selected player’s pads.'),`<div class="shortcut-grid">${visiblePads(players[selected]).map(i=>`<div class="shortcut-row"><kbd>${KEYS[i].toUpperCase()}</kbd><span>${buttonLabel(i,lang)} · ${escapeHTML(mappingName(players[selected].buttons[i]))}</span></div>`).join('')}<div class="shortcut-row"><kbd>${tr('Boşluk','Space')}</kbd><span>${tr('Başlat / durdur','Start / stop')}</span></div><div class="shortcut-row"><kbd>Esc</kbd><span>${tr('Panik: tüm notaları bırak','Panic: release all notes')}</span></div><div class="shortcut-row"><kbd>1–4</kbd><span>${tr('Oyuncuyu seç','Select player')}</span></div></div><p class="field-help" style="margin-top:22px">${tr('Kısayollar, bir alan düzenlerken devre dışıdır.','Shortcuts are inactive while editing a form field.')}</p>`);}

document.addEventListener('click',async e=>{
  const target=e.target.closest('button,[data-edit-button],[data-edit-axis]');if(!target)return;
  if(target.id==='voice-add'||target.hasAttribute('data-remove-voice')){
    const notes=parseChordNotes($('#custom-notes').value);if(!notes)return;
    if(target.id==='voice-add' && notes.length<8){
      let next=Math.min(127,Math.round(notes.at(-1))+1);
      while(notes.includes(next))next=(next+1)%128;
      notes.push(next);
    } else if(target.hasAttribute('data-remove-voice') && notes.length>1) notes.splice(Number(target.dataset.removeVoice),1);
    writeVoicePitches(notes);renderChordVoices();return;
  }
  if (target.hasAttribute('data-move-pad')) {
    if(e.detail>0) return;
    openButtonEditor(Number(target.dataset.movePad));
    $('#binding-target').focus();
    return;
  }
  if (target.id === 'song-presets') {
    const slot = selected;
    modalKind = 'song-presets';
    openSongPresets({
      player: players[slot], lang, storage: profileStorage, showModal, escapeHTML, options, mappingName,
      apply(next, name, rhythm) {
        releaseController(slot);
        customSetSlots.delete(slot);
        if (songPanel?.slot===slot) { songPanel.controller.destroy(); songPanel=null; }
        players[slot] = withPlayerDisplay(next, lang, players[slot]);
        audio.setKit(slot, next.kit);
        primeTriggerRests(slot);
        if(rhythm&&!next.customMode){
          if(Number.isFinite(rhythm.bpm))bpm=rhythm.bpm;
          if(rhythm.meter && loop.state==='idle'){meter=normalizeMeter(rhythm.meter);beat=-1;}
          // The clock is shared. Only the destination player's kit gets
          // the preset groove, retaining custom rows, mute and gate choices.
          const parts=players[slot].accompaniment??=normalizeAccompaniment(null,slot);
          parts.drums=chooseDrumStyle(withMeter(parts.drums,meter),rhythm.style);
        }
        closeModal(); render();save();
        $('#gamepad-song-sets')?.scrollIntoView({block:'start'});
        if (!next.customMode&&Number.isFinite(rhythm?.bpm)) window.dispatchEvent(new CustomEvent('tihulu-song-tempo',{
          detail:{bpm,meter:rhythm.meter && loop.state==='idle'?meter:null,style:rhythm.style}
        }));
        toast(tr('Yüklendi', 'Loaded') + ' · ' + name + ' · P' + (slot + 1));
      }
    });
    return;
  }
  if(target.id==='apply-world-bank'){
    const p=players[selected],bank=normalizeBank(p.worldBank,p.id);
    releaseController(selected);players[selected]=applyBank(p,bank);save();render();
    const panel=$('#world-bank');if(panel)panel.open=true;previewBank();
    toast(tr('Seçili oyuncunun pad atamaları kaydedildi.','Saved this player’s pad assignments.'));return;
  }
  if(target.id==='save-world-midi'){
    const p=players[selected],mode=$('#world-midi').value;
    let members=initialMembers(p,mode);
    if(['voices','mpe'].includes(mode)){
      const parts=$('#world-members').value.trim().split(/[\s,;]+/).filter(Boolean);
      const minimum=mode==='mpe'?2:1;
      if(!parts.length || parts.some(ch=>!/^\d+$/.test(ch)||Number(ch)<minimum||Number(ch)>16||Number(ch)===10)){
        toast(tr(`Ses kanallarını ${minimum}–16 arasından seç. Kanal 10 davula ayrılmıştır.`,`Choose voice channels from ${minimum} to 16. Channel 10 is reserved for drums.`));return;
      }
      members=parts.map(Number);
    }
    if(!saveTuning(p,mode,members))return;
    $('#world-bank').open=true;$('.world-midi').open=true;
    toast(tr('Bu oyuncunun MIDI akordu kaydedildi.','Saved this player’s MIDI tuning.'));return;
  }
  if(target.id==='use-world-degree' && editor?.kind==='button'){
    const bank=editor.bank,chord=$('#mapping-type').value==='chord';
    const notes=tonesForDegree(bank,Number($('#edit-degree').value),chord?$('#edit-voicing').value:'note');
    if(!notes.length){toast(tr('Bu derecede yeterli perde yok. Başka bir derece veya seslendirme seç.','This degree has too few pitches. Choose another degree or voicing.'));return;}
    $('#mapping-note').value=notes[0];$('#note-preview').textContent=noteName(notes[0]);syncNoteCents();updateOctaves();
    if(chord){$('#chord-quality').value='custom';$('#chord-quality').dataset.previous='custom';$('#custom-notes-field').classList.remove('hidden');writeVoicePitches(notes);renderChordVoices();}
    return;
  }
  if(target.hasAttribute('data-calibrate')){
    const slot=Number(target.dataset.calibrate);
    if(slot!==selected) selectPlayer(slot);
    calibrate(slot);return;
  }
  if(target.hasAttribute('data-close-modal')){closeModal();return;}
  if(target.hasAttribute('data-select-player')){selectPlayer(Number(target.dataset.selectPlayer));return;}
  if(target.hasAttribute('data-view')){setView(target.dataset.view);return;}
  if(target.hasAttribute('data-edit-button')){openButtonEditor(Number(target.dataset.editButton));return;}
  if(target.hasAttribute('data-edit-axis')){openAxisEditor(target.dataset.editAxis);return;}
  if(target.hasAttribute('data-output')){changePlayer(Number(target.dataset.player),'output',target.dataset.output);return;}
  if(target.hasAttribute('data-connect-midi')){await connectMidi();return;}
  if(target.hasAttribute('data-preset')){loadPreset(target.dataset.preset);return;}
  if(target.hasAttribute('data-rename')){openPlayerName(Number(target.dataset.rename));return;}
  switch(target.id){
    case 'start-button':performanceEngine.running||startTask?stopPlaying(true):await startPlaying();break;
    case 'language-button':switchLanguage();break;
    case 'midi-button':await connectMidi();break;
    case 'guide-button':setView('help');break;
    case 'live-window-button':
      if (!await liveWindow.open()) toast(tr('Canlı pencere açılamadı. Bu site için açılır pencerelere izin verip tekrar dene.', 'Could not open the live window. Allow pop-ups for this site and try again.'));
      break;
    case 'session-button':openSession();break;
    case 'shortcuts-button':openShortcuts();break;
    case 'panic-button':panic();break;
    case 'metronome-button':if(metronome)stopMetronome();else if(await startPlaying()){metronome=true;startMetronome();}renderTransport();break;
    case 'learn-button':if(needsCalibration(connected[selected])){calibrate(selected);break;}learn=!learn;render();if(learn)toast(tr('Seçili oyuncunun kolunda düzenlemek istediğin tuşa bas.','Press the button you want to edit on the selected player’s controller.'));break;
    case 'new-drum-kit':openSaveDrumKit();break;
    case 'remove-drum-kit':confirmRemoveDrumKit();break;
    case 'delete-drum-kit':removePlayerDrumKit();break;
    case 'save-mapping':saveButtonMapping();break;
    case 'logic-jam':openLogicJam();break;
    case 'logic-connect':{
      const ch=Number($('#logic-channel').value);
      await connectMidi();
      if(modalKind==='logic-jam')openLogicJam(ch);
      break;
    }
    case 'apply-logic-jam':applyLogicJam();break;
    case 'save-axis':saveAxisMapping();break;
    case 'use-previous-name':{
      const field=$('#player-name-input');
      field.value=players[editor.slot].previousName;field.focus();break;
    }
    case 'save-name':{
      const slot=editor.slot;
      players[slot]=renamePlayer(players[slot],$('#player-name-input').value,lang);
      save();closeModal();render();break;
    }
    case 'export-calibration':downloadCalibration();break;
    case 'import-calibration':{
      const picker = document.createElement('input'), slot = selected, device = connected[slot];
      picker.type = 'file'; picker.accept = 'application/json,.json';
      picker.addEventListener('change', () => previewCalibrationBackup(picker.files[0], slot, device), {once:true});
      picker.click(); break;
    }
    case 'apply-calibration-backup':restoreCalibrationBackup();break;
    case 'export-session':exportSession();break;
    case 'import-session':$('#import-input').click();break;
    case 'assign-sustain':openPedalAssignment();break;
    case 'save-pedal-binding':savePedalAssignment();break;
    case 'sustain-button':{
      const slot=selected;
      if(await startPlaying())performanceEngine.togglePedalLatch(slot);
      break;
    }
    case 'reset-controls':resetPlayerPerformance(selected);render();break;
    case 'reset-mapping':resetPlayerPerformance(selected);players[selected]=withPlayerDisplay(rolePreset(players[selected].customMode?'custom':players[selected].role,selected,players[selected]),lang,players[selected]);save();render();toast(tr('Rolün varsayılan atamaları yüklendi.','Default mappings for this role loaded.'));break;
    case 'clear-monitor':eventLog=[];updateMonitor();break;
  }
});
document.addEventListener('change',async e=>{
  const el=e.target;
  if(el.matches('[data-voice-note],[data-voice-cents]')){changeVoice(el);return;}
  if(el.matches('[data-midi-tuning]')){
    const p=players[Number(el.dataset.midiTuning)];
    saveTuning(p,el.value,initialMembers(p,el.value));
    document.getElementById(el.id)?.focus({preventScroll:true});return;
  }
  if(el.id==='world-midi'){
    const field=$('#world-members'),p=players[selected];
    field.disabled=!['voices','mpe'].includes(el.value);
    field.value=initialMembers(p,el.value).join(', ');return;
  }
  if(el.dataset.field&&!['volume','velocity','deadzone'].includes(el.dataset.field)){changePlayer(Number(el.dataset.player),el.dataset.field,el.value);return;}
  if(el.matches('[data-source-latch]')) {
    performanceEngine.setChordPadLatch(Number(el.dataset.source),el.checked);save();return;
  }
  if(el.matches('[data-transition]')) {
    const source=Number(el.dataset.source), p=players[source];
    const next=transitionSettings({...p.transition,[el.dataset.transition]:el.type==='checkbox'?el.checked:el.valueAsNumber});
    if(el.type==='number')el.value=next.toleranceMs;
    p.transition=next;
    if(!next.smooth || el.type==='number') sequencer.flushTransition(source);
    refreshSourceLatches();save();return;
  }
  switch(el.id){
    case 'logic-port':
    case 'logic-channel':{
      const plan=logicJamPlan($('#logic-channel').value);
      $('#logic-channel-table').innerHTML=logicJamTable(plan);
      $('#apply-logic-jam').disabled=plan.blocked.length>0 || !midi.outputs.some(p=>p.id===$('#logic-port').value);
      break;
    }
    case 'mapping-mode':{
      const hint=$('#oneshot-info');
      if(hint)hint.hidden=el.value!=='oneshot';
      break;
    }
    case 'world-collection':case 'world-tradition':{
      const p=players[selected],scale=selectedScale(el.id,el.value);
      if(!scale)break;
      p.worldBank=normalizeBank({...normalizeBank(p.worldBank,p.id),scale:scale.id},p.id);
      $('#world-scale-filters').innerHTML=scaleFields('world',scale.id,lang);
      document.getElementById(el.id)?.focus();previewBank();save();break;
    }
    case 'degree-collection':case 'degree-tradition':case 'degree-scale':case 'degree-tonic':{
      if(!editor || editor.kind!=='button')break;
      if(el.id==='degree-tonic')editor.bank.tonic=Number(el.value);
      else {const scale=selectedScale(el.id,el.value);if(!scale)break;editor.bank.scale=scale.id;}
      const chord=$('#mapping-type').value==='chord';
      if(chord)editor.bank.voicing=$('#edit-voicing').value;
      $('#degree-library').outerHTML=renderDegreePicker(editor.bank,lang,noteName,chord,true);
      document.getElementById(el.id)?.focus();break;
    }
    case 'world-scale':case 'world-tonic':case 'world-voicing':{
      const p=players[selected];p.worldBank=normalizeBank({...normalizeBank(p.worldBank,p.id),scale:$('#world-scale').value,tonic:Number($('#world-tonic').value),voicing:$('#world-voicing').value},p.id);
      save();previewBank();break;
    }
    case 'mapping-type':renderMappingFields();break;
    case 'chord-quality':{
      const prior=el.dataset.previous||chordQuality(editor.mapping.notes??[60,64,67]);
      if(el.value==='custom'){
        const root=Number($('#mapping-note').value);
        const pitches=CHORD_INTERVALS[prior]?.map(interval=>root+interval);
        if(pitches?.every(n=>n>=0&&n<=127))writeVoicePitches(pitches);
        renderChordVoices();
      }
      el.dataset.previous=el.value;
      $('#custom-notes-field').classList.toggle('hidden',el.value!=='custom');updateOctaves();break;
    }
    case 'custom-notes':{
      const pitches=parseChordNotes(el.value);if(pitches)writeVoicePitches(pitches);renderChordVoices();break;
    }
    case 'mapping-octave':{
      const root=Number($('#mapping-note').value), shift=12*(Number(el.value)-(Math.floor(Math.round(root)/12)-1));
      if($('#chord-quality')?.value==='custom'){
        const pitches=parseChordNotes($('#custom-notes').value);
        if(pitches){writeVoicePitches(pitches.map(note=>note+shift));renderChordVoices();}
      } else {$('#mapping-note').value=root+shift;$('#note-preview').textContent=noteName(root+shift);syncNoteCents();updateOctaves();}
      break;
    }
    case 'mapping-cents':{
      if(!applyNoteCents(el)){
        syncNoteCents();toast(tr('Perde 0–127 MIDI aralığında olmalı.','The resulting pitch must be in MIDI range 0–127.'));
      }
      break;
    }
    case 'mapping-note':{
      syncNoteCents();
      if($('#chord-quality')?.value!=='custom'){updateOctaves();break;}
      const pitches=parseChordNotes($('#custom-notes').value);
      if(!pitches||!el.value.trim())break;
      const delta=Number(el.value)-pitches[0], moved=pitches.map(n=>n+delta);
      if(moved.every(n=>n>=0&&n<=127)){writeVoicePitches(moved);renderChordVoices();}
      else {writeVoicePitches(pitches);toast(tr('Akor MIDI aralığının dışına çıkıyor.','The chord would exceed the MIDI range.'));}
      break;
    }
    case 'control-action':case 'axis-action':$('#custom-cc-field')?.classList.toggle('hidden',el.value!=='custom');break;
    case 'drum-choice':$('#mapping-note').value=DRUMS.find(d=>d.id===el.value)?.note??36;break;
    case 'drum-kit-select':{
      const p=players[selected];
      if(loadPlayerDrumKit(p,el.value)){
        save();render();$('#drum-kit-select')?.focus({preventScroll:true});
      }
      break;
    }
    case 'follow-drum-style':players[selected].followDrumStyle=el.checked;save();break;
    case 'pad-duration':{
      const p=players[selected], next=withPadDuration(p,el.value);
      if(next!==p){resetPlayerPerformance(selected);players[selected]=next;save();render();}
      break;
    }
    case 'pad-preset':{
      if(players[selected].customMode)break;
      if(el.value==='custom'){resetPlayerPerformance(selected);players[selected].padPreset='custom';delete players[selected].sequence;}
      else {resetPlayerPerformance(selected);players[selected]=padPreset(players[selected],el.value);}
      save();render();break;
    }
    case 'sequence-style':changeSequenceSetting('pattern',el.value);break;
    case 'sequence-source':changeSequenceSetting('source',Number(el.value));break;
    case 'sequence-rate':changeSequenceSetting('rate',el.value);break;
    case 'sequence-play-chord':changeSequenceSetting('playChord',el.checked);break;
    case 'sequence-gate':changeSequenceSetting('gate',Number(el.value)/100);break;
    case 'bpm':case 'sequence-tempo':{
      bpm=Math.round(clamp(el.value,40,240));sequencer.setBpm(bpm);
      for(const input of $$('#bpm,#sequence-tempo'))input.value=String(bpm);
      save();break;
    }
    case 'input-select':clearIncoming();panelPrograms.clear(el.value);midiPanel?.refresh();inputId=el.value;if(!await midi.setInput(inputId)){inputId=midi.selectedInput;render();toast(tr('Seçilen MIDI girişi açılamadı.','The selected MIDI input could not be opened.'));}break;
    case 'input-target':clearIncoming();inputTarget=Number(el.value);break;
    case 'input-channel':clearIncoming();inputChannel=Number(el.value);break;
    case 'import-input':await importSession(el.files[0]);el.value='';break;
  }
});
document.addEventListener('input',async e=>{
  const el=e.target;
  if(el.dataset.field&&['volume','velocity','deadzone'].includes(el.dataset.field)){
    changePlayer(Number(el.dataset.player),el.dataset.field,el.value);const output=el.closest('.field')?.querySelector('output');if(output)output.textContent=el.value+(el.dataset.field==='velocity'?'':'%');return;
  }
  if(el.id==='sequence-gate'){$('#sequence-gate-value').textContent=el.value+'%';return;}
  if(el.id==='axis-sensitivity'){$('#axis-sensitivity-value').textContent=sensitivityText(el.value);return;}
  if(el.id==='master'){master=Number(el.value)/100;audio.setMaster(master);$('#master-value').textContent=el.value+'%';save();return;}
  if(el.hasAttribute('data-helper-control')){const slot=selected,action=el.dataset.helperControl,value=Number(el.value)/100;if(await startPlaying())performanceEngine.control(slot,action,value,'slider');return;}
  if(el.id==='mapping-cents'){applyNoteCents(el);return;}
  if(el.id==='mapping-note'&&$('#note-preview')){$('#note-preview').textContent=noteName(clamp(el.value,0,127));syncNoteCents();}
});

let padMove=null;
function dropCard(event) {
  const card=document.elementFromPoint(event.clientX,event.clientY)?.closest('[data-pad-card]');
  return card && Number(card.dataset.slot)===padMove.slot ? card : null;
}
function clearPadMove() {
  padMove?.handle.classList.remove('moving');
  padMove?.over?.classList.remove('swap-target');
  padMove=null;
}
document.addEventListener('pointerdown',event=>{
  const handle=event.target.closest('[data-move-pad]');
  if (!handle || event.button!==0 || padMove) return;
  event.preventDefault();
  handle.focus();
  padMove={handle,slot:selected,from:Number(handle.dataset.movePad),id:event.pointerId,over:null,x:event.clientX,y:event.clientY,dragged:false};
  handle.classList.add('moving');
  handle.setPointerCapture(event.pointerId);
});
document.addEventListener('pointermove',event=>{
  if (padMove?.id!==event.pointerId) return;
  const card=dropCard(event);
  if(Math.hypot(event.clientX-padMove.x,event.clientY-padMove.y)>5)padMove.dragged=true;
  padMove.over?.classList.remove('swap-target');
  padMove.over=card;
  if(card && Number(card.dataset.padCard)!==padMove.from)card.classList.add('swap-target');
});
document.addEventListener('pointerup',event=>{
  if (padMove?.id!==event.pointerId) return;
  const {from,slot,dragged}=padMove,card=dropCard(event);
  clearPadMove();
  if (!card || slot!==selected) return;
  const to=Number(card.dataset.padCard);
  if (to===from) {
    if (!dragged) { openButtonEditor(from); $('#binding-target').focus(); }
    return;
  }
  assignButton(slot,from,to,players[slot].buttons[from]);
  render();document.querySelector('[data-move-pad="'+to+'"]')?.focus();
  toast(buttonLabel(from,lang)+' ↔ '+buttonLabel(to,lang));
});
for (const type of ['pointercancel','lostpointercapture']) document.addEventListener(type,event=>{
  if(padMove?.id===event.pointerId)clearPadMove();
});
async function pointerDown(e){
  const pad=e.target.closest('[data-pad],[data-test-note],[data-pedal-hold]');
  if(!pad || e.button>0) return;
  e.preventDefault();
  const slot=Number(pad.dataset.slot??selected), pedal=pad.hasAttribute('data-pedal-hold');
  const index=pad.hasAttribute('data-pad')?Number(pad.dataset.pad):null;
  const note=pad.hasAttribute('data-test-note')?Number(pad.dataset.testNote):null;
  const key=`pointer:${e.pointerId}`,record={slot,index,note,pedal,down:true,started:false,key,pad};
  pointerKeys.set(e.pointerId,record);
  if(!pedal)pad.classList.add('pressed');
  try{pad.setPointerCapture(e.pointerId);}catch{}
  if(await startPlaying()){
    if(!record.down)return;
    record.started=true;
    if(pedal)performanceEngine.setPedal(slot,true,key);
    else if(index!==null)performanceEngine.button(slot,index,true,1,key);
    else performanceEngine.localTest(slot,note,true,key);
  }
}
function pointerUp(e){
  const record=pointerKeys.get(e.pointerId);
  if(!record)return;
  record.down=false;pointerKeys.delete(e.pointerId);
  if(record.pedal){
    if(record.started)performanceEngine.setPedal(record.slot,false,record.key);
    return;
  }
  record.pad.classList.remove('pressed');
  if (record.started){
    if(record.index!==null) performanceEngine.button(record.slot,record.index,false,1,record.key);
    else performanceEngine.localTest(record.slot,record.note,false,record.key);
  } else if(record.index!==null)paintHeldButton(record.slot,record.index);
}
document.addEventListener('pointerdown',pointerDown);
document.addEventListener('pointerup',pointerUp);document.addEventListener('pointercancel',pointerUp);document.addEventListener('lostpointercapture',pointerUp);
if (window.parent !== window && new URLSearchParams(location.search).get('performance') === '1') {
  window.addEventListener('tihulu-performance-language', event => {
    if (event.detail !== 'en' && event.detail !== 'tr') return;
    pendingDeskLanguage = event.detail;
    applyDeskLanguage();
  });
  for (const type of ['pointerup','pointercancel','lostpointercapture']) document.addEventListener(type,applyDeskLanguage);
}
document.addEventListener('keydown',async e=>{
  if(calibration) return;
  if(e.key==='Escape'){if($('#modal').open)closeModal();else panic();return;}
  if(e.ctrlKey||e.metaKey||e.altKey||e.repeat)return;
  const target=e.target,editing=target.matches('input,select,textarea,[contenteditable=true]');if(editing||$('#modal').open)return;
  if((e.key==='Enter'||e.key===' ')&&target.matches('[data-edit-button],[data-edit-axis]')){e.preventDefault();target.dispatchEvent(new MouseEvent('click',{bubbles:true}));return;}
  if((e.key==='Enter'||e.key===' ')&&target.matches('[data-pedal-hold]')){
    e.preventDefault();const slot=selected,key=e.key===' '?'Space':'Enter',source=`keyboard-pedal:${key}`;
    const record={slot,pedal:true,down:true,source};keyboardKeys.set(key,record);
    if(await startPlaying() && record.down)performanceEngine.setPedal(slot,true,source);
    return;
  }
  if((e.key==='Enter'||e.key===' ')&&target.matches('[data-pad],[data-test-note]')){
    e.preventDefault();const slot=selected,key=e.key===' '?'Space':'Enter',index=target.hasAttribute('data-pad')?Number(target.dataset.pad):null,note=Number(target.dataset.testNote),record={slot,index,note,down:true,source:'accessible'};keyboardKeys.set(key,record);target.classList.add('pressed');if(await startPlaying()){if(!record.down)return;if(index!==null)performanceEngine.button(slot,index,true,1,'accessible');else performanceEngine.localTest(slot,note,true,'accessible');}return;
  }
  if((target.matches('button')||target.matches('summary'))&&(e.key==='Enter'||e.key===' '))return;
  if(e.code==='Space'){e.preventDefault();performanceEngine.running||startTask?stopPlaying():await startPlaying();return;}
  if(/^[1-4]$/.test(e.key)){selectPlayer(Number(e.key)-1);return;}
  const index=visiblePads(players[selected]).find(i=>KEYS[i]===e.key.toLowerCase());if(index===undefined)return;e.preventDefault();const slot=selected,record={slot,index,down:true,source:'keyboard'};keyboardKeys.set(e.code,record);
  if(await startPlaying()){if(record.down)performanceEngine.button(slot,index,true,1,'keyboard');}
});
document.addEventListener('keyup',e=>{
  const key=e.code==='Space'?'Space':e.key==='Enter'?'Enter':e.code,record=keyboardKeys.get(key);if(!record)return;record.down=false;
  if(record.pedal){keyboardKeys.delete(key);performanceEngine.setPedal(record.slot,false,record.source);return;}
  if(record.index!==null)performanceEngine.button(record.slot,record.index,false,1,record.source);else performanceEngine.localTest(record.slot,record.note,false,'accessible');keyboardKeys.delete(key);$$(`[data-test-note="${record.note}"]`).forEach(el=>el.classList.remove('pressed'));
});
releaseOnStudioBlur(releaseHandInputs);
document.addEventListener('visibilitychange',()=>{
  // The score shares the background-capable clock with the accompaniment.
  // A tab switch releases physical inputs. Freeze and pagehide still stop it.
  if(document.hidden) releaseHandInputs();
  else if(performanceEngine.running && audio.context && !audio.ready) audio.start().then(ok=>{
    if (!ok && performanceEngine.running) toast(tr('Tarayıcı sesi askıya aldı. Sesi sürdürmek için Durdur, ardından Sesi başlat düğmesine bas.', 'The browser suspended audio. Press Stop, then Start playing to resume sound.'));
  });
});
document.addEventListener('freeze',()=>stopPlaying());
window.addEventListener('tihulu-studio-pause',()=>stopPlaying());
window.addEventListener('pagehide',()=>{stopPlaying();liveWindow?.close();});
$('#modal').addEventListener('click',e=>{if(e.target===$('#modal')){const b=$('#modal').getBoundingClientRect();if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)closeModal();}});
$('#modal').addEventListener('cancel',()=>{modalKind='';editor=null;});
gamepadPolling = createGamepadPolling({
  isControlActive(index) {
    const slot=connected.findIndex(device=>device?.index===index);
    if (slot<0) return false;
    return [...heldButtons[slot].values()].some(sources=>sources.has('gamepad')) ||
      Object.values(axisValues[slot]).some(value=>Math.abs(value)>.025);
  },
  onFrame(pads, options) { input.poll(pads, options); },
  onGap({indices,reason}) {
    for (const index of indices) {
      const slot=connected.findIndex(device=>device?.index===index);
      if (slot<0) continue;
      performanceEngine.releaseGamepad(slot,{keepLatchedNotes:document.hidden && ['sampling-gap','report-hidden','stale-held-report'].includes(reason)});
      const held=heldButtons[slot];
      for (const [button,sources] of held) {
        sources.delete('gamepad');
        if (!sources.size) held.delete(button);
        paintHeldButton(slot,button);
      }
      axisValues[slot]={};
      axisOutputs[slot]={};
      for (const axis of AXES) updateAxisVisual(slot,axis.id,0);
    }
  },
  onStatus({state}) {
    pollingStatus=state;
    const status=$('#gamepad-warning');
    status.textContent=inputWarning();status.hidden=!status.textContent;
    liveWindow?.update();
  }
});
liveWindow = createLiveWindow({
  getState:()=>({lang, running:performanceEngine.running, connected:connected.filter(Boolean).length, warning:inputWarning()}),
  onSource:win=>{
    sequenceClockWindow=win;
    sequencer.refreshClock();
    gamepadPolling.setSourceWindow(win);
  },
  onToggle:()=>performanceEngine.running||startTask ? stopPlaying(true) : startPlaying(true),
  onPanic:panic
});
const panelRoutes={};
function refreshPanelRoutes() {
  for(const p of players) {
    const receiver=midiControlTarget(p,players);
    const next={mode:p.output,output:p.midiOutput,channel:midiMainChannel(receiver),target:p.helperTarget,role:p.role,tuning:midiTuningMode(receiver)};
    if(JSON.stringify(panelRoutes['player'+p.id])!==JSON.stringify(next))panelRoutes['player'+p.id]=next;
  }
  return panelRoutes;
}
const panelRoot=createMidiPanel();$('#loop-panel').after(panelRoot);
midiPanel=mountMidiPanel(panelRoot,{
  storageKey:'tihulu-gamepad-panel',language:()=>document.documentElement.lang==='de'?'de':lang,currentPart:()=> 'player'+selected,
  targetLabels:Object.fromEntries(players.map(p=>['player'+p.id,[`Player ${p.id+1}`,`Oyuncu ${p.id+1}`,`Spieler ${p.id+1}`]])),
  engine:{get routes(){return refreshPanelRoutes();},ports:()=>({outputs:midi.outputs}),
    control:(part,action,value,owner)=>performanceEngine.control(Number(part.slice(6)),action,value,owner,'midi-panel'),
    releaseControl:(part,owner)=>performanceEngine.releasePanelControl(Number(part.slice(6)),owner)},
  perform:async callback=>{if(await startPlaying())callback();},
  getNoteRange:part=>players[Number(part.slice(6))]?.noteRange ?? null,
  setNoteRange:(part,range)=>{const ok=performanceEngine.setNoteRange(Number(part.slice(6)),range);if(ok)save();return ok;},
  canSetNoteRange:part=>players[Number(part.slice(6))]?.role!=='drums',
  canControl:(part,spec)=>{const p=players[Number(part.slice(6))];return p.output!=='internal' && midi.outputs.some(o=>o.id===p.midiOutput) || p.output!=='midi' && !spec.wireOnly && !(p.role==='drums' && (spec.pitchedOnly || ['pitch','modulation','attack','decay','release','vibratoRate','vibratoDepth','sustain'].includes(spec.action)));},
  getProfile:route=>selectInstrumentProfile(window.TihuluFX?.getHostContext?.() ? profilesFromHost(window.TihuluFX.getHostContext()) : panelPrograms.snapshot(),route.channel),
});
window.addEventListener('tihulu-host-context',()=>midiPanel.refresh());
new MutationObserver(()=>midiPanel.refresh()).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
document.addEventListener('change',e=>{
  if(e.target.matches('select[data-field="chordSound"]'))warmRange(null,e.target.value);
});
render();gamepadPolling.start();
if(!navigator.getGamepads)toast(tr('Bu tarayıcı kol girişini sunmuyor. Ekrandaki pad’ler ve klavye çalışır.','This browser does not expose gamepads. On-screen pads and keyboard remain available.'));
