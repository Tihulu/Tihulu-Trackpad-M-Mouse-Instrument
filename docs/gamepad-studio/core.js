import {normalizeAccompaniment} from './gamepad-accompaniment.js?v=drum-kits-1';
import {normalizePartRoutes} from '../shared/accompaniment-part-routes.mjs';
import {transitionSettings} from './sequencer.js';
import {normalizeNoteRange} from '../mobile-studio/note-range.js';
import {isPadSound} from '../mobile-studio/pad-sounds.js';
// SPDX-License-Identifier: AGPL-3.0-or-later
import {normalizeBank} from './world-bank.js?v=xbox-tuning-1';
import {getScale} from '../shared/world-scales.js';
import { sequencePart, sequenceSettings } from './sequence-settings.js';
import {readRawFrame, sanitizeInputProfile, translateRawFrame} from './input-map.js';
export {standardInputProfile, sanitizeInputProfile, translateRawFrame} from './input-map.js';
/** Shared presets, import validation, and edge-triggered controller input. */
import { DRUMS, DRUM_KIT_PRESETS, DRUM_KIT_TONES, DRUM_SLOTS } from './drum-kits.js';
export { DRUMS, DRUM_KIT_PRESETS, DRUM_KIT_TONES } from './drum-kits.js';
const toneIds = DRUM_KIT_TONES.map(tone => tone.id);

export const BUTTONS = Object.freeze([
  ['A', 'A'], ['B', 'B'], ['X', 'X'], ['Y', 'Y'],
  ['LB', 'Left bumper'], ['RB', 'Right bumper'], ['LT', 'Left trigger'], ['RT', 'Right trigger'],
  ['View', 'View'], ['Menu', 'Menu'], ['LS', 'Left stick press'], ['RS', 'Right stick press'],
  ['↑', 'D-pad up'], ['↓', 'D-pad down'], ['←', 'D-pad left'], ['→', 'D-pad right'],
].map(([label, name], index) => Object.freeze({ id: index, index, label, name })));

export const AXES = Object.freeze([
  { id: 'lx', label: 'Left stick X', index: 0, kind: 'stick' },
  { id: 'ly', label: 'Left stick Y', index: 1, kind: 'stick' },
  { id: 'rx', label: 'Right stick X', index: 2, kind: 'stick' },
  { id: 'ry', label: 'Right stick Y', index: 3, kind: 'stick' },
  { id: 'lt', label: 'Left trigger', index: 6, kind: 'trigger' },
  { id: 'rt', label: 'Right trigger', index: 7, kind: 'trigger' },
].map(Object.freeze));

export const CONTROL_ACTIONS = Object.freeze([
  'off', 'pitch', 'modulation', 'expression', 'volume', 'brightness',
  'reverb', 'pan', 'chorus', 'sustain', 'pitchReset', 'panic',
]);
const channels = [10, 2, 3, 4];
const roles = ['drums', 'pads', 'helper', 'pads'];
const isFiniteNumber = value => typeof value === 'number' && Number.isFinite(value);
const clamp = (value, min, max, fallback = min) => isFiniteNumber(value) ? Math.min(max, Math.max(min, value)) : fallback;
const integer = (value, min, max, fallback = min) => Math.round(clamp(value, min, max, fallback));
const enumValue = (value, list, fallback) => list.includes(value) ? value : fallback;
const text = (value, fallback = '', max = 64) => typeof value === 'string' ? value.trim().slice(0, max) : fallback;
const copy = value => JSON.parse(JSON.stringify(value));
const validAction = action => CONTROL_ACTIONS.includes(action) || /^cc:(?:[0-9]|[1-9][0-9]|1[01][0-9]|12[0-7])$/.test(action || '');

function drum(id) {
  const found = DRUMS.find(item => item.id === id) || DRUMS[0];
  return { type: 'drum', drum: found.id, note: found.note, mode: 'oneshot' };
}
function control(action, mode = 'hold') { return { type: 'control', action, mode }; }
function axis(action = 'off', invert = false, mode = 'spring') { return { action, invert, mode, sensitivity: 1 }; }

function mappings(role) {
  const buttons = Object.fromEntries(BUTTONS.map(({ index }) => [index, { type: 'off' }]));
  const axes = Object.fromEntries(AXES.map(({ id }) => [id, axis()]));
  if (role === 'drums') {
    Object.assign(buttons, kitButtons(DRUM_KIT_PRESETS[0]));
    buttons[9] = control('panic');
    axes.rx = axis('brightness', false, 'keep');
    axes.ry = axis('expression', true, 'keep');
  } else if (role === 'custom') {
    // Hybrid controller: independent drums, D-pad chords, and four MIDI axes.
    // Trigger buttons act as drum hits; their continuous axes remain unassigned.
    Object.assign(buttons, kitButtons(DRUM_KIT_PRESETS[0]));
    buttons[8] = control('sustain', 'toggle');
    buttons[9] = control('panic');
    buttons[10] = control('pitchReset');
    buttons[11] = control('sustain');
    buttons[12] = {type:'chord',notes:[60,64,67],mode:'hold'};
    buttons[13] = {type:'chord',notes:[57,60,64],mode:'hold'};
    buttons[14] = {type:'chord',notes:[53,57,60],mode:'hold'};
    buttons[15] = {type:'chord',notes:[55,59,62],mode:'hold'};
    axes.lx = axis('pitch');
    axes.ly = axis('modulation', true, 'keep');
    axes.rx = axis('brightness', false, 'keep');
    axes.ry = axis('expression', true, 'keep');
  } else if (role === 'pads') {
    [60, 62, 64, 65, 67, 69, 71, 72].forEach((note, i) => { buttons[i] = { type: 'note', note, mode: 'hold' }; });
    buttons[8] = control('sustain', 'toggle'); buttons[9] = control('panic');
    buttons[10] = control('pitchReset'); buttons[11] = control('sustain');
    buttons[12] = { type: 'chord', notes: [60, 64, 67], mode: 'hold' };
    buttons[13] = { type: 'chord', notes: [57, 60, 64], mode: 'hold' };
    buttons[14] = { type: 'chord', notes: [53, 57, 60], mode: 'hold' };
    buttons[15] = { type: 'chord', notes: [55, 59, 62], mode: 'hold' };
    axes.lx = axis('pitch'); axes.ly = axis('modulation', true, 'keep');
    axes.rx = axis('brightness', false, 'keep'); axes.ry = axis('expression', true, 'keep');
  } else {
    buttons[0] = control('sustain'); buttons[1] = control('sustain', 'toggle');
    buttons[2] = control('pitchReset'); buttons[3] = control('panic'); buttons[9] = control('panic');
    axes.lx = axis('pitch'); axes.ly = axis('modulation', true, 'keep');
    axes.rx = axis('brightness', false, 'keep'); axes.ry = axis('expression', true, 'keep');
    axes.lt = axis('reverb'); axes.rt = axis('expression');
  }
  return { buttons, axes };
}

/** Fresh independent settings; no mutable preset objects are shared by players. */
export function createPlayer(index = 0) {
  const id = integer(index, 0, 3);
  const role = roles[id];
  return {
    id, name: `Player ${id + 1}`, role, kit: id === 1 ? 'electronic' : 'studio',
    noteSound: 'keys', chordSound: '',
    transition:transitionSettings(),
    output: 'both', midiOutput: '', channel: channels[id], volume: 0.8,
    deadzone: 0.12, velocity: 100, helperTarget: id, transpose: 0,
    inputChannel: channels[id], midiThru: false,
    worldBank: normalizeBank({midi:'voices'},id),
    ...(role === 'pads' ? {padPreset: 'notes'} : {}),
    ...mappings(role),
  };
}

/** Change the playing role while keeping the player's destination and mix. */
export function rolePreset(role, index = 0, currentConfig) {
  const base = currentConfig ? sanitizePlayer(currentConfig, index) : createPlayer(index);
  const hybrid = role === 'custom';
  const nextRole = hybrid ? 'pads' : enumValue(role, ['drums', 'pads', 'helper'], base.role);
  const { padPreset: _previousLayout, sequence: _previousSequence, customMode: _previousCustom,
    songId, songPage, songKey, songEdits, ...routing } = base;
  return { ...routing, role:nextRole, ...(nextRole==='pads' ? {padPreset:hybrid?'custom':'notes'} : {}),
    ...(hybrid?{customMode:true}:{}), ...mappings(hybrid?'custom':nextRole),
    // A melodic D-pad must not inherit GM drum channel 10 from P1's drum role.
    channel:nextRole==='pads' && base.channel===10 ? 1 : base.channel };
}

function sanitizeButton(value, fallback) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return copy(fallback);
  const mode = enumValue(value.mode, ['hold', 'toggle', 'oneshot'], 'hold');
  const label = text(value.label, '', 32);
  let result;
  if (value.type === 'off') result = { type: 'off' };
  else if (value.type === 'drum') {
    const sound = DRUMS.find(item => item.id === value.drum) || DRUMS[0];
    result = { type: 'drum', drum: sound.id, note: integer(value.note, 0, 127, sound.note), mode: 'oneshot' };
  } else if (value.type === 'note') result = { type: 'note', note: clamp(value.note, 0, 127, 60), mode };
  else if (value.type === 'chord') {
    const raw = Array.isArray(value.notes) ? value.notes : [60, 64, 67];
    const notes = [...new Set(raw.filter(isFiniteNumber).map(n => clamp(n, 0, 127)))].slice(0, 8);
    result = { type: 'chord', notes: notes.length ? notes : [60, 64, 67], mode };
  } else if (value.type === 'control' && validAction(value.action)) {
    result = { type: 'control', action: value.action, mode: enumValue(value.mode, ['hold', 'toggle'], 'hold') };
    if (isFiniteNumber(value.value)) result.value = clamp(value.value, 0, 1);
  } else result = copy(fallback);
  if ((result.type === 'note' || result.type === 'chord') && isPadSound(value.sound)) result.sound = value.sound;
  if (label) result.label = label;
  return result;
}

const maxKits = 24;
function readSongEdits(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return;
  const edits = {};
  for (const [step,edit] of Object.entries(raw)) {
    if (!/^(0|[1-9]\d{0,3})$/.test(step) || Number(step) >= 2048 || typeof edit?.base !== 'string') continue;
    const button = sanitizeButton(edit.button,{type:'off'});
    if (button.type === 'note' || button.type === 'chord') edits[step] = {base:edit.base.slice(0,320),button};
  }
  return Object.keys(edits).length ? edits : undefined;
}
const kitName = value => text(value, '', 48);
const nameKey = name => name.normalize('NFC').toLowerCase();
const userKitId = id => typeof id === 'string' && /^user-(?:[1-9]|1[0-9]|2[0-4])$/.test(id);

function kitButtons(preset) {
  return Object.fromEntries(DRUM_SLOTS.map((slot, i) => [slot, drum(preset.voices[i])]));
}

function readKitButtons(buttons) {
  if (!buttons || !DRUM_SLOTS.every(slot => Object.hasOwn(buttons,slot)
      && buttons[slot] && typeof buttons[slot] === 'object' && !Array.isArray(buttons[slot]))) return null;
  return Object.fromEntries(DRUM_SLOTS.map(slot => [slot, sanitizeButton(buttons[slot], {type:'off'})]));
}

function readSavedKits(value) {
  if (!Array.isArray(value)) return [];
  const kits = [], ids = new Set(), names = new Set();
  for (const raw of value.slice(0, maxKits)) {
    const name = kitName(raw?.name);
    if (!name || !userKitId(raw.id) || ids.has(raw.id) || names.has(nameKey(name)) || !toneIds.includes(raw.kit)) continue;
    const buttons = readKitButtons(raw.buttons);
    if (!buttons) continue;
    kits.push({id:raw.id, name, kit:raw.kit, buttons});
    ids.add(raw.id); names.add(nameKey(name));
  }
  return kits;
}

/** Kit recalls own the playable controls and the local sound model only. */
export function applyDrumKit(player, id) {
  if (player?.role !== 'drums') return player;
  const factory = DRUM_KIT_PRESETS.find(p => p.id === id);
  const preset = factory || player.drumKits?.find(p => p.id === id);
  if (!preset) return player;
  const buttons = factory ? kitButtons(factory) : readKitButtons(preset.buttons);
  if (!buttons) return player;
  return {...player, kit:preset.kit, drumKitPreset:id, buttons:{...player.buttons,...buttons}};
}

function sameButtons(a,b) {
  return DRUM_SLOTS.every(slot => {
    // Older sessions can omit an implied mode, or store object keys in a different order.
    return JSON.stringify(sanitizeButton(a?.[slot], {type:'off'})) === JSON.stringify(b[slot]);
  });
}

/** An edit to any musical button, its MIDI number or the timbre is a custom layout. */
export function currentDrumKit(player) {
  if (player?.role !== 'drums') return 'custom';
  const selected = player.drumKitPreset;
  const saved = player.drumKits?.find(p => p.id === selected);
  if (saved && player.kit === saved.kit && sameButtons(player.buttons,saved.buttons)) return selected;
  const factory = DRUM_KIT_PRESETS.find(p => p.kit === player.kit && sameButtons(player.buttons,kitButtons(p)));
  return factory?.id || 'custom';
}

/** The returned player can be saved using the normal gamepad session path. */
export function saveDrumKit(player, rawName) {
  const name = kitName(rawName);
  if (player?.role !== 'drums' || !name || !toneIds.includes(player.kit)) return player;
  const library = player.drumKits || [];
  const existing = library.find(p => nameKey(p.name) === nameKey(name));
  if (!existing && library.length >= maxKits) return player;
  const buttons = readKitButtons(player.buttons);
  if (!buttons) return player;
  let id = existing?.id;
  if (!id) {
    for (let i=1; i<=maxKits; ++i) {
      if (!library.some(p => p.id === 'user-'+i)) { id = 'user-'+i; break; }
    }
  }
  const preset = {id, name, kit:player.kit, buttons};
  return {...player, drumKitPreset:id, drumKits:existing ? library.map(p => p.id===id ? preset : p) : [...library,preset]};
}

export function deleteDrumKit(player,id) {
  if (!userKitId(id) || !player?.drumKits?.some(p => p.id === id)) return player;
  const {drumKitPreset,...rest} = player;
  return {...rest, ...(drumKitPreset !== id && drumKitPreset ? {drumKitPreset} : {}),
    drumKits:player.drumKits.filter(p => p.id !== id)};
}

/** Imported JSON is data, never executable configuration. */
export function sanitizePlayer(raw, index = 0) {
  const defaults = createPlayer(index);
  const source = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  const drumKits = readSavedKits(source.drumKits);
  const knownPreset = DRUM_KIT_PRESETS.some(p => p.id === source.drumKitPreset) || drumKits.some(p => p.id === source.drumKitPreset);
  const role = enumValue(source.role, ['drums', 'pads', 'helper'], defaults.role);
  const hybrid=role==='pads' && source.customMode===true;
  const preset = mappings(hybrid?'custom':role);
  const padPreset=enumValue(source.padPreset,['notes','dj','chords','bass','bass-seq','synth-seq','custom'],source.buttons?'custom':'notes');
  const part=sequencePart(padPreset);
  const hasSong = role === 'pads' && (padPreset === 'custom' || part)
    && typeof source.songId === 'string' && /^[a-zA-Z0-9_.-]{1,129}$/.test(source.songId);
  const keyScale = hasSong && getScale(source.songKey?.scaleId);
  const songKey = keyScale && Number.isInteger(source.songKey?.tonicMidi)
    && source.songKey.tonicMidi >= 0 && source.songKey.tonicMidi <= 127
    ? {tonicMidi:source.songKey.tonicMidi, scaleId:keyScale.id} : null;
  const songEdits = hasSong && readSongEdits(source.songEdits);
  const buttons = Object.fromEntries(BUTTONS.map(({ index: button }) => [button,
    sanitizeButton(source.buttons?.[button], preset.buttons[button]),
  ]));
  const axes = Object.fromEntries(AXES.map(({ id }) => {
    const value = source.axes?.[id];
    return [id, value && typeof value === 'object' ? {
      action: validAction(value.action) ? value.action : preset.axes[id].action,
      invert: value.invert === true,
      mode: enumValue(value.mode, ['spring', 'keep'], preset.axes[id].mode),
      sensitivity: clamp(value.sensitivity, 0.25, 2, 1),
    } : copy(preset.axes[id])];
  }));
  return {
    id: defaults.id, name: text(source.name, defaults.name, 32) || defaults.name, role,
    ...(hybrid ? {customMode:true} : {}),
    noteRange:normalizeNoteRange(source.noteRange) ?? null,
    ...(role === 'pads' ? {padPreset:hybrid?'custom':padPreset} : {}),
    ...(hasSong ? {songId:source.songId, songPage:integer(source.songPage,0,4095)} : {}),
    ...(songKey ? {songKey} : {}),
    ...(songEdits ? {songEdits} : {}),
    ...(source.chordPadLatch===true ? {chordPadLatch:true} : {}),
    // Earlier saved toggled chords always re-attacked shared pitches.
    transition:transitionSettings(source.transition ?? {
      retriggerCommon:Object.values(buttons).some(b=>b.type==='chord' && b.mode==='toggle'),
    }),
    ...(source.accompaniment ? {accompaniment:{...normalizeAccompaniment(source.accompaniment,index),...(source.accompaniment.routes ? {routes:normalizePartRoutes(source.accompaniment.routes)} : {})}} : {}),
    ...(source.worldBank && typeof source.worldBank==='object'?{worldBank:normalizeBank(source.worldBank,index)}:{}),
    ...(role === 'pads' && part ? {sequence:sequenceSettings(part,source.sequence,index)} : {}),
    ...(['jam', 'drums', 'helpers'].includes(source.namePreset) ? { namePreset: source.namePreset } : {}),
    ...(drumKits.length ? {drumKits} : {}),
    ...(knownPreset ? {drumKitPreset:source.drumKitPreset} : {}),
    ...(typeof source.followDrumStyle === 'boolean' ? {followDrumStyle:source.followDrumStyle} : {}),
    kit: enumValue(source.kit, toneIds, defaults.kit),
    noteSound: isPadSound(source.noteSound) ? source.noteSound : defaults.noteSound,
    chordSound: isPadSound(source.chordSound) ? source.chordSound : defaults.chordSound,
    output: enumValue(source.output, ['both', 'internal', 'midi'], defaults.output),
    midiOutput: text(source.midiOutput, '', 512), channel: integer(source.channel, 1, 16, defaults.channel),
    volume: clamp(source.volume, 0, 1, defaults.volume),
    deadzone: clamp(source.deadzone, 0, 0.45, defaults.deadzone),
    velocity: integer(source.velocity, 1, 127, defaults.velocity),
    helperTarget: integer(source.helperTarget, 0, 3, defaults.helperTarget),
    transpose: integer(source.transpose, -24, 24, 0),
    inputChannel: integer(source.inputChannel, 1, 16, defaults.inputChannel),
    midiThru: source.midiThru === true, buttons, axes,
  };
}

export function sanitizeConfig(raw) {
  const source = raw && typeof raw === 'object' ? raw : {};
  const players = Array.isArray(source) ? source : source.players;
  return {
    version: 1,
    players: Array.from({ length: 4 }, (_, index) => sanitizePlayer(players?.[index], index)),
    master: clamp(source.master, 0, 1, 0.75),
    bpm: integer(source.bpm, 30, 240, 110),
    language: enumValue(source.language, ['tr', 'en'], 'en'),
  };
}

const EPSILON = 0.012;
// Preserve fine stick motion for 14-bit pitch bends. Performance deduplicates at MIDI resolution.
const AXIS_CHANGE_STEP = 1 / 32768;
const RELEASE = 0.35;
const ARM_REST = 0.05;
// Analog triggers have a calibrated zero and no stick deadzone. An already
// displaced trigger, including light pressure, must release before it can play.
const armTolerance = id => id === 'lt' || id === 'rt' ? 0 : EPSILON;
const isSlot = slot => Number.isInteger(slot) && slot >= 0 && slot < 4;
const silentAxes = () => ({lx: 0, ly: 0, rx: 0, ry: 0, lt: 0, rt: 0});

function frameChanged(previous, next) {
  if (!previous || previous.mapping !== next.mapping) return true;
  return ['buttons', 'axes'].some(key => {
    const values = next[key], old = previous[key];
    return values.length !== old.length || values.some((value, index) => {
      const difference = Math.abs(value - old[index]);
      return difference >= 0.005 || (value === 0 && old[index] !== 0);
    });
  });
}

/** Assign browser devices to four stable players, translating physical input before play. */
export class GamepadInput {
  constructor({onConnect = () => {}, onDisconnect = () => {}, onButton = () => {}, onAxis = () => {}, onAxisReset = onAxis, onActivity = () => {}, onRawFrame = () => {}, onReset = () => {}} = {}) {
    this.onConnect = onConnect; this.onDisconnect = onDisconnect;
    this.onButton = onButton; this.onAxis = onAxis; this.onAxisReset = onAxisReset; this.onActivity = onActivity;
    this.onRawFrame = onRawFrame; this.onReset = onReset;
    this.slots = Array(4).fill(null);
    this.deadzones = Array(4).fill(0.12);
  }

  setDeadzone(slot, value) {
    if (isSlot(slot)) this.deadzones[slot] = clamp(value, 0, 0.45, 0.12);
  }
  latestRaw(slot) { return this.slots[slot]?.raw || null; }
  /** A real, released analog trigger can initialize its inverted CC endpoint on Start. */
  isTriggerResting(slot, id) {
    const state = this.slots[slot];
    if (!state || state.capture || (id !== 'lt' && id !== 'rt') || state.blockedAxes?.has(id)) return false;
    const logicalIndex = id === 'lt' ? 6 : 7;
    const binding = state.profile
      ? (state.profile.buttons[logicalIndex] ?? state.profile.axes[id])
      : (state.raw.mapping === 'standard' ? {kind:'button', index:logicalIndex} : null);
    if (!binding) return false;
    const readings = binding.kind === 'button' ? state.raw.buttons : state.raw.axes;
    if (binding.index >= readings.length) return false;
    return translateRawFrame(state.raw, state.profile, this.deadzones[slot]).axes[id] === 0;
  }
  setProfile(slot, profile) {
    const state = this.slots[slot];
    if (!state) return false;
    state.profile = sanitizeInputProfile(profile);
    this._rearm(slot, state, 'profile');
    return true;
  }
  setCapture(slot, enabled) {
    const state = this.slots[slot];
    if (!state) return false;
    if (state.capture === Boolean(enabled)) return true;
    state.capture = Boolean(enabled);
    this._rearm(slot, state, 'capture');
    return true;
  }
  _release(slot, state, emitAxisRelease = true) {
    state.pressed.forEach((down, index) => { if (down) this.onButton(slot, index, false, 0); });
    if (emitAxisRelease) {
      for (const [id, value] of Object.entries(state.axes)) if (value !== 0) this.onAxisReset(slot, id, 0);
    }
    state.pressed.fill(false); state.axes = silentAxes();
  }
  _rearm(slot, state, reason) {
    // A lost sample interval has already released its performance owners. Sending a
    // synthetic centered axis would create another owner and override a live helper.
    this._release(slot, state, reason !== 'sampling-gap');
    // Refresh from the most recent sample. Leaving capture while LT is held or a stick is
    // displaced must never turn the calibration gesture into a note or controller change.
    const logical = translateRawFrame(state.raw, state.profile, this.deadzones[slot]);
    state.blockedButtons = new Set();
    state.blockedAxes = new Set();
    logical.buttons.forEach((value, index) => { if (value > ARM_REST) state.blockedButtons.add(index); });
    for (const [id, value] of Object.entries(logical.axes)) if (Math.abs(value) > armTolerance(id)) state.blockedAxes.add(id);
    state.revision++;
    if ((reason === 'profile' || reason === 'capture') && !state.connecting) this.onReset(slot, reason);
  }
  _disconnect(slot, emitAxisRelease = true) {
    const state = this.slots[slot];
    if (!state) return;
    this._release(slot, state, emitAxisRelease);
    this.slots[slot] = null;
    this.onDisconnect(slot);
  }
  _attach(slot, index, pad, raw) {
    const state = {index, id: raw.id, raw, reported: null, profile: null, capture: false,
      pressed: Array(16).fill(false), axes: silentAxes(), revision: 0, connecting: true};
    this.slots[slot] = state;
    // The application restores this device's saved profile synchronously here.
    this.onConnect(slot, pad);
    this._rearm(slot, state);
    state.connecting = false;
    state.reported = raw;
    this.onRawFrame(slot, raw);
  }
  _play(slot, state) {
    const revision = state.revision;
    const logical = translateRawFrame(state.raw, state.profile, this.deadzones[slot]);
    for (const [index, value] of logical.buttons.entries()) {
      if (state.blockedButtons.has(index)) {
        if (value <= ARM_REST) state.blockedButtons.delete(index);
        continue;
      }
      const down = state.pressed[index] ? value > RELEASE : value >= 0.55;
      if (down === state.pressed[index]) continue;
      state.pressed[index] = down;
      this.onButton(slot, index, down, value);
      if (state.revision !== revision || this.slots[slot] !== state) return;
      if (down) this.onActivity(slot);
    }
    for (const [id, value] of Object.entries(logical.axes)) {
      if (state.blockedAxes.has(id)) {
        if (Math.abs(value) <= armTolerance(id)) state.blockedAxes.delete(id);
        continue;
      }
      const old = state.axes[id];
      if (Math.abs(value - old) < AXIS_CHANGE_STEP && (value !== 0 || old === 0)) continue;
      state.axes[id] = value;
      this.onAxis(slot, id, value);
      if (state.revision !== revision || this.slots[slot] !== state) return;
      if (Math.abs(value) > 0.02) this.onActivity(slot);
    }
  }
  poll(gamepads, {rearmIndices} = {}) {
    const current = new Map();
    for (const [arrayIndex, pad] of Array.from(gamepads || []).entries()) {
      if (!pad || pad.connected === false) continue;
      const index = Number.isInteger(pad.index) && pad.index >= 0 ? pad.index : arrayIndex;
      current.set(index, pad);
    }
    for (let slot = 0; slot < 4; slot++) {
      const state = this.slots[slot];
      const pad = state && current.get(state.index);
      if (state && (!pad || String(pad.id || '') !== state.id || String(pad.mapping || '') !== state.raw.mapping)) {
        this._disconnect(slot, !rearmIndices?.has(state.index));
      }
    }
    for (const [index, pad] of current) {
      let slot = this.slots.findIndex(state => state?.index === index);
      if (slot < 0) {
        slot = this.slots.indexOf(null);
        if (slot >= 0) this._attach(slot, index, pad, readRawFrame(pad, index));
        continue;
      }
      const state = this.slots[slot];
      const raw = readRawFrame(pad, index);
      state.raw = raw;
      // The physical index may exceed three. Only this slot uses its first fresh
      // sample as a baseline; held and displaced controls re-arm on neutral.
      const rearming = rearmIndices?.has(index);
      if (rearming) this._rearm(slot, state, 'sampling-gap');
      const revision = state.revision;
      if (frameChanged(state.reported, raw)) {
        state.reported = raw;
        this.onRawFrame(slot, raw);
      }
      if (rearming || state.capture || state.revision !== revision || this.slots[slot] !== state) continue;
      if (state.profile || raw.mapping === 'standard') this._play(slot, state);
    }
  }
  reset() { for (let slot = 0; slot < 4; slot++) this._disconnect(slot); }
}
