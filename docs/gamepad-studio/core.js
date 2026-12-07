import {normalizeAccompaniment} from './gamepad-accompaniment.js';
// SPDX-License-Identifier: AGPL-3.0-or-later
import {normalizeBank} from './world-bank.js?v=xbox-tuning-1';
import { sequencePart, sequenceSettings } from './sequence-settings.js';
import {readRawFrame, sanitizeInputProfile, translateRawFrame} from './input-map.js';
export {standardInputProfile, sanitizeInputProfile, translateRawFrame} from './input-map.js';
/** Shared presets, import validation, and edge-triggered controller input. */
export const DRUMS = Object.freeze([
  { id: 'kick', name: 'Kick', note: 36, color: '#b5ef50' },
  { id: 'snare', name: 'Snare', note: 38, color: '#f5a66f' },
  { id: 'closedhat', name: 'Closed hi-hat', note: 42, color: '#8ed6ff' },
  { id: 'openhat', name: 'Open hi-hat', note: 46, color: '#e4c776' },
  { id: 'clap', name: 'Clap', note: 39, color: '#d49dfa' },
  { id: 'tomlow', name: 'Low tom', note: 45, color: '#f496a9' },
  { id: 'tommid', name: 'Mid tom', note: 47, color: '#c4a4fd' },
  { id: 'tomhigh', name: 'High tom', note: 50, color: '#9dc3ff' },
  { id: 'crash', name: 'Crash', note: 49, color: '#ecd782' },
  { id: 'ride', name: 'Ride', note: 51, color: '#92d8d0' },
  { id: 'rim', name: 'Rim', note: 37, color: '#d7c6ac' },
  { id: 'cowbell', name: 'Cowbell', note: 56, color: '#efb0da' },
]);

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
    ['kick', 'snare', 'closedhat', 'openhat', 'clap', 'crash', 'tomlow', 'ride'].forEach((id, i) => { buttons[i] = drum(id); });
    buttons[9] = control('panic');
    buttons[10] = drum('tommid'); buttons[11] = drum('tomhigh');
    buttons[12] = drum('cowbell'); buttons[13] = drum('rim');
    buttons[14] = drum('tomlow'); buttons[15] = drum('tomhigh');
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
  const nextRole = enumValue(role, ['drums', 'pads', 'helper'], base.role);
  const { padPreset: _previousLayout, sequence: _previousSequence, ...routing } = base;
  return { ...routing, role: nextRole, ...(nextRole === 'pads' ? {padPreset: 'notes'} : {}), ...mappings(nextRole) };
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
  if (label) result.label = label;
  return result;
}

/** Imported JSON is data, never executable configuration. */
export function sanitizePlayer(raw, index = 0) {
  const defaults = createPlayer(index);
  const source = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  const role = enumValue(source.role, ['drums', 'pads', 'helper'], defaults.role);
  const preset = mappings(role);
  const padPreset=enumValue(source.padPreset,['notes','dj','chords','bass','bass-seq','synth-seq','custom'],source.buttons?'custom':'notes');
  const part=sequencePart(padPreset);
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
    ...(role === 'pads' ? {padPreset} : {}),
    ...(source.chordPadLatch===true ? {chordPadLatch:true} : {}),
    ...(source.accompaniment ? {accompaniment:normalizeAccompaniment(source.accompaniment,index)} : {}),
    ...(source.worldBank && typeof source.worldBank==='object'?{worldBank:normalizeBank(source.worldBank,index)}:{}),
    ...(role === 'pads' && part ? {sequence:sequenceSettings(part,source.sequence,index)} : {}),
    ...(['jam', 'drums', 'helpers'].includes(source.namePreset) ? { namePreset: source.namePreset } : {}),
    kit: enumValue(source.kit, ['studio', 'electronic', 'lofi', 'jazz', 'funk'], defaults.kit),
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
