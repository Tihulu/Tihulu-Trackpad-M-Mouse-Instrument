import {PerformanceLoop} from './performance-loop.mjs';
// SPDX-License-Identifier: AGPL-3.0-or-later
import { Sequencer, SEQUENCE_PATTERNS, transitionSettings } from './sequencer.js';
export {transitionSettings};
import { normalizeDrumPattern, drumsAtStep } from './drum-pattern.mjs';
import { panelControls, controlRest, customAction, canonicalPanelAction } from './panel-controls.js';
import { SoundEngine } from './audio.js';
import { isPadSound } from './pad-sounds.js';
import { DRUMS, DRUM_KIT_TONES } from './drum-kits.js';
import { MidiManager } from './midi.js';
import { TunedMidi, defaultMembers, parseMembers, validateRoutes } from './tuned-midi.js';
import {normalizeNoteRange, noteInRange, sameNoteRange} from './note-range.js';

export const PATTERNS = Object.freeze({arp: SEQUENCE_PATTERNS.synth, bass: SEQUENCE_PATTERNS.bass});
export const DEFAULT_CHANNELS = Object.freeze({chords: 1, arp: 2, bass: 3, drums: 10, air: 4, helper: 1, trackpad: 1});
// Keep the original Pocket mid-tom assignment; several new instruments
// intentionally share a GM substitute, but have distinct local sounds.
export const DRUM_NOTES = Object.freeze(Object.fromEntries(DRUMS.map(({id,note})=>[id,id==='tommid'?48:note])));
const DRUM_IDS = new Map(Object.entries(DRUM_NOTES).reverse().map(([name, pitch]) => [pitch, name]));
const toneIds = new Set(DRUM_KIT_TONES.map(({id})=>id));
export const drumTone = id => toneIds.has(id)?id:'studio';
const defaults = {chords:'grand-piano',arp:'studio-prism',bass:'studio-current',trackpad:'grand-piano'};
export const partSound = (part,id) => isPadSound(id)?id:defaults[part];
export const BUS = Object.freeze({chords: 0, arp: 1, bass: 2, drums: 3, air: 4, helper: 0, trackpad: 5});
export const MIX_PARTS = Object.freeze(['chords', 'arp', 'bass', 'rhythm']);
const SEQUENCE_PART = ['arp','arp','bass','bass'];
const FOLLOWERS = [{source:0, arp:1, bass:2}, {source:3, arp:0, bass:3}];
const SEQUENCE_SEAT = SEQUENCE_PART.map((part,slot)=>FOLLOWERS.findIndex(lane=>lane[part]===slot));
const touchPrefix = seat => seat === 1 ? 'touch2:' : 'touch:';
const CONTROL = {...Object.fromEntries(panelControls.map(({action})=>[action,action])), pitch: 'pitch', vibrato: 'modulation', filter: 'brightness', expression: 'expression', sustain: 'sustain'};
const AIR_EFFECTS = ['filter', 'vibrato', 'sustain'];
const NEUTRAL = {...controlRest, pitch: 0, modulation: 0, brightness: .82, expression: 1, sustain: 0};
const bound = (value, min, max) => Math.max(min, Math.min(max, value));
const isPitch = n => Number.isFinite(n) && n >= 0 && n <= 127;
const owns = (object, key) => Object.hasOwn(object, key);
const keyOf = (...parts) => JSON.stringify(parts);
const internal = route => route.mode !== 'midi';
const external = route => route.mode !== 'internal' && Boolean(route.output);

// The local instrument and Pocket's paired sound bank share one document
// audio session. Ambient can mix with other apps and follows the iPhone ringer.
export class PocketAudio extends SoundEngine {
  static mixWithMusic = false;

  static get session() {
    try { return globalThis.navigator?.audioSession; }
    catch { return null; }
  }

  preparePlayback() {
    if (!this._monitor || !this.masterVolume) return;
    try {
      const session = PocketAudio.session;
      const type = session?.type;
      // Preserve capture, calls and specialized sessions owned by other tools.
      if (!session || (type && !['auto','playback','ambient'].includes(type))) return;
      const target = PocketAudio.mixWithMusic ? 'ambient' : 'playback';
      if (type !== target) session.type = target;
    } catch { /* Some embedded browsers expose a read-only session. */ }
  }

  // MIDI can start the engine without a speaker. Recheck at actual local
  // attacks for later routing changes, accompaniment and Tabletop seats.
  _voice(...args) {
    this.preparePlayback();
    return super._voice(...args);
  }

  setMaster(value) {
    super.setMaster(value);
    if (this.activeVoiceCount) this.preparePlayback();
  }
}

/** Touch, USB and optical/gyro input share one clock and independently routed buses. */
export class MusicEngine {
  constructor({onNotice = () => {}, onStep = () => {}, onPorts = () => {}, onInput = () => {}, onMidiContext = () => {}, onNoteRangeChange = () => {}, noteRanges = {}, audio, requestMIDIAccess, clock = {}} = {}) {
    this.audio = audio ?? new PocketAudio();
    this.routes = Object.fromEntries(Object.entries(DEFAULT_CHANNELS).map(([part, channel]) =>
      [part, {mode: 'internal', channel, output: ''}]));
    this.noteRanges = Object.fromEntries(Object.keys(DEFAULT_CHANNELS).filter(part => part !== 'drums').map(part =>
      [part, normalizeNoteRange(noteRanges?.[part]) ?? null]));
    this.onNoteRangeChange = onNoteRangeChange;
    this.notice=onNotice;
    this.routeError='';
    this.running = false;
    this.epoch = 0;
    this.onInput = onInput;
    this.onStep = onStep;
    this.gestures = new Map();
    this.directChords = true;
    this.secondDirectChords = true;
    this.sounds = FOLLOWERS.map(()=>({...defaults}));
    this.drumTones = FOLLOWERS.map(()=>'studio');
    this.rhythmTones = FOLLOWERS.map(()=>null);
    this.drumPatterns = [normalizeDrumPattern(),normalizeDrumPattern()];
    this.transitions=FOLLOWERS.map(()=>transitionSettings());
    // Each automatic score can delegate its DAW notes independently. Keep
    // local sound, USB, live gestures and note ownership on the normal path.
    this.computerOwners=[null,null];
    this.chordActive = [false,false];
    this.chordSource = [null,null];
    this.drumLatched = [new Set(),new Set()];
    this.drumMuted = [false,false];
    this.keys = new Map();
    this.helperKeyboardThrough = false;
    this.keyOrder = 0;
    this.inputPort = '';
    this.stepOrder = 0;
    this.voices = new Map();
    this.trackpadVoices = new Map();
    this.controls = new Map();
    this.drumTimers = new Map();
    this.airAnchor = null;
    this.airVoice = null;
    this.peerSender = null;
    // A paired sound bank follows the performance before channel rounding or
    // MIDI routing. Receiver playback never enters this event stream.
    this.mirror = null;
    this.remoteAudio = null;
    this.midi = new MidiManager({
      requestMIDIAccess,
      onChange: ports => {
        if (this.inputPort && this.midi.selectedInput !== this.inputPort) this._clearKeyboard();
        if (!ports.outputs.some(port => port.id === this.routes.air.output)) this.airAnchor = null;
        this.inputPort = this.midi.selectedInput;
        const outputs = ports.outputs.map(port => port.id);
        this.tuned?.portsChanged(outputs);
        for (const voice of this.trackpadVoices.values()) {
          if (!outputs.includes(voice.output)) voice.wire = false;
        }
        onPorts(ports);
      },
      onMessage: message => { this._input(message.data); onMidiContext(message); },
    });
    this.seq = new Sequencer({
      ...clock,
      withTime:(time,run)=>this._withMidiTime(time,run),
      onStep: (slot, step, notes) => onStep(SEQUENCE_PART[slot]+(slot===0 || slot===3 ? '2' : ''), step, notes),
      onGrid: (step,time) => {
        for (const [seat,pattern] of this.drumPatterns.entries()) {
          if (!this._drumActive(seat)) continue;
          for (const {id,note,velocity,sendMidi} of drumsAtStep(pattern,step)) {
            this.drum({voice:({hat:'closedhat',openHat:'openhat',highTom:'tomhigh',midTom:'tommid',lowTom:'tomlow'})[id] ?? id,note},velocity,'backing',seat,sendMidi,time);
          }
          onStep(seat===1?'rhythm2':'rhythm',step,[]);
        }
      },
      onNoteOn: (slot, note, velocity, owner) => this._on(SEQUENCE_PART[slot], owner, note, velocity, false, SEQUENCE_SEAT[slot]),
      onNoteOff: (slot, note, owner) => this._off(SEQUENCE_PART[slot], owner, note),
    });
    this.tuned=new TunedMidi(this.midi,(output,channel)=>this._memberControls(output,channel),onNotice,this.seq);
    this.loop = new PerformanceLoop({transport:this.seq,
      noteOn:(owner,event)=>this._loopInput(owner,event,true),
      noteOff:(owner,event)=>this._loopInput(owner,event,false),
      drum:hit=>this.drum(hit,hit.velocity,'loop',hit.seat),
      release:()=>this._releaseLoop(),
    });
    this.setSequence('arp', {enabled: false, pattern: 'up'});
    this.setSequence('bass', {enabled: false, pattern: 'groove'});
  }

  _withMidiTime(time,run) {
    return Number.isFinite(time) && this.midi.withTime ? this.midi.withTime(time,run) : run();
  }

  async start() {
    const epoch = this.epoch;
    const ready = await this.audio.start();
    if (epoch !== this.epoch) return false;
    this.running = ready || this.midi.ready || this.midi.outputs.length > 0;
    if (this.running) this.seq.start();
    return this.running;
  }

  ports() { return {inputs: this.midi.inputs, outputs: this.midi.outputs}; }
  getNoteRange(part) {
    const range = owns(this.noteRanges, part) ? this.noteRanges[part] : null;
    return range ? {...range} : null;
  }
  setNoteRange(part, value) {
    const range = normalizeNoteRange(value);
    if (!owns(this.noteRanges, part) || range === undefined) return false;
    if (sameNoteRange(this.noteRanges[part], range)) return true;
    // Release captured destinations before changing the filter. A later
    // note-off still belongs to the original note even if it is now excluded.
    if (part === 'air') this.airOff();
    if (part === 'trackpad') for (const owner of [...this.trackpadVoices.keys()]) this.trackpadOff(owner);
    for (const voice of [...this.voices.values()]) {
      if (voice.part === part) this._off(part, voice.owner, voice.note);
    }
    this.tuned.clear(part);
    // Dispose this part's local pedal tails without resetting another part's
    // controls on the shared chords/helper bus or sending channel-wide panic.
    this._cut(part === 'air' ? 'air:local' : '["' + part + '",');
    this.noteRanges[part] = range;
    this.onNoteRangeChange(part, this.getNoteRange(part));
    return true;
  }
  async connectMIDI() {
    if (!await this.midi.connect()) throw Object.assign(new Error(this.midi.state), {code: this.midi.state});
    return this.ports();
  }
  setPeerOutput(sendOrNull) {
    const sender = typeof sendOrNull === 'function' ? sendOrNull : null;
    if (sender === this.peerSender) return;
    if (this.routes.air.output === 'peer-midi') this.airAnchor = null;
    if (this.routes.trackpad.output === 'peer-midi' && this.peerSender) {
      this.tuned.clear('trackpad');
      for (const voice of this.trackpadVoices.values()) voice.wire = false;
    }
    this.peerSender = sender;
    this.midi.setPeerOutput(sender);
  }

  async setInput(id = '') {
    this._clearKeyboard();
    return this.midi.setInput(id);
  }

  get keyboardPart() { return this.helperKeyboardThrough ? 'helper' : 'chords'; }

  _keyboardLocalOnly() {
    if (!this.helperKeyboardThrough) return true;
    // A virtual cable delivers anything sent to its output back to its input.
    // A hardware synth can legitimately have identically named input and output ports.
    const input = this.midi.access?.inputs.get(this.midi.selectedInput);
    const output = this.midi.access?.outputs.get(this.routes.helper.output);
    if (!input || !output || !input.name || input.name !== output.name) return false;
    return /\bIAC\b|loopMIDI|loopBE|MIDI Through/i.test([input.name,input.manufacturer,output.manufacturer].join(' '));
  }

  _releaseKeyboardVoices() {
    const part = this.keyboardPart;
    for (const [id, key] of this.keys) {
      if (!key.fromLoop) this._off(part, 'usb:' + id, key.note);
    }
    // Release the old local voices even if another performer still owns sustain.
    this._cut('["' + part + '","usb:');
  }

  _routeKeyboardControl(key, claim) {
    const part = this.keyboardPart, route = this.routes[part];
    claim.part = part;
    claim.local = part === 'chords' || internal(route);
    this._applyLocal(claim.bus, claim.action);
    if (!this._keyboardLocalOnly() && external(route)) {
      // MidiManager encodes positive bends with 8191 steps above center.
      const value = claim.action === 'pitch' && claim.value > 0 ? claim.value * 8192 / 8191 : claim.value;
      this.midi.control(route.output, route.channel, claim.action, value, key);
    }
  }

  _restoreKeyboard() {
    // Replay the latest physical controls in their original order before any held keys.
    const controls = [...this.controls].filter(([,claim]) => claim.inputChannel && !claim.fromLoop);
    for (const [key, claim] of controls.sort((a,b) => a[1].order - b[1].order)) this._routeKeyboardControl(key, claim);
    for (const [id, key] of this.keys) {
      if (!key.fromLoop) this._on(this.keyboardPart, 'usb:' + id, key.note, key.velocity, this._keyboardLocalOnly());
    }
  }

  setHelperKeyboardThrough(enabled) {
    enabled = Boolean(enabled);
    if (this.helperKeyboardThrough === enabled) return;
    this._releaseKeyboardVoices();
    for (const [key, claim] of this.controls) {
      if (claim.inputChannel && !claim.fromLoop) this.midi.releaseOwner(key);
    }
    this.helperKeyboardThrough = enabled;
    this._restoreKeyboard();
    if (this.keys.size) this._follow();
  }

  _cut(prefix) {
    this.audio.releasePrefix?.(prefix);
    this.mirror?.(['cut',prefix]);
  }

  setVolume(value) {
    if (!Number.isFinite(value)) return;
    this.audio.setMaster(bound(value, 0, 1));
    this.remoteAudio?.setMaster(bound(value, 0, 1));
  }
  setPartLevel(part, value, seat = 0) {
    if (!MIX_PARTS.includes(part) || !FOLLOWERS[seat] || !Number.isFinite(value)) return;
    const bus=part==='rhythm' ? BUS.drums : BUS[part];
    this.audio.setMixLevel(bus, seat, bound(value,0,1));
    this.mirror?.(['mix',bus,seat,bound(value,0,1)]);
  }
  setTempo(bpm) { return this.seq.setBpm(bpm); }
  setPartSound(part, id, seat = 0) {
    if (!owns(defaults,part) || !this.sounds[seat] || !isPadSound(id)) return false;
    if (this.sounds[seat][part]===id) return true;
    this.sounds[seat][part]=id;
    this.mirror?.(['patch',part,seat,id]);
    // A latched chord can audition a new bank immediately. Keep note owners,
    // sustained tails, pad-specific sounds and external MIDI fully independent.
    if (part==='chords') for (const [key,voice] of this.voices) {
      if (voice.part!==part || voice.seat!==seat || voice.override) continue;
      if (voice.local) this.audio.noteOn(voice.note,voice.velocity,voice.bus,key,id,seat);
      this.mirror?.(['on',part,key,voice.note,voice.velocity,id,seat]);
    }
    if (part==='trackpad' && !seat) for (const voice of this.trackpadVoices.values()) {
      if (voice.local) {
        this.audio.noteOn(voice.pitch,voice.velocity,BUS.trackpad,voice.key,id);
        if (voice.depth) this.audio.setNoteVibrato(voice.depth,BUS.trackpad,voice.key);
      }
      this.mirror?.(['on',part,voice.key,voice.pitch,voice.velocity,id,0]);
      if (voice.depth) this.mirror?.(['move',voice.key,voice.pitch,voice.depth]);
    }
    return true;
  }
  setDrumTone(id, seat = 0) {
    if (!FOLLOWERS[seat] || !toneIds.has(id) || this.drumTones[seat]===id) return;
    this.drumTones[seat]=id;
    this.mirror?.(['patch','drums',seat,id]);
  }
  setRhythmTone(id, seat = 0) {
    if (!FOLLOWERS[seat] || (id!==null && !toneIds.has(id)) || this.rhythmTones[seat]===id) return;
    this.rhythmTones[seat]=id;
    this.mirror?.(['patch','rhythm',seat,id??this.drumTones[seat]]);
  }
  setSequence(part, settings = {}, seat = 0) {
    if (!owns(PATTERNS, part) || !FOLLOWERS[seat]) return false;
    const lane=FOLLOWERS[seat];
    return this.seq.configure(lane[part], {...settings, part: part === 'arp' ? 'synth' : 'bass', source: lane.source, follow: true});
  }
  sequenceSettings(part,seat=0) {
    const {enabled,pattern,rate,gate}=this.seq.state(FOLLOWERS[seat][part]);
    return {enabled,pattern,rate,gate};
  }
  setTransition(value,seat=0) {
    if(!FOLLOWERS[seat])return;
    const previous=this.transitions[seat];
    this.transitions[seat]=transitionSettings(value);
    if(previous.smooth && (!this.transitions[seat].smooth || previous.toleranceMs!==this.transitions[seat].toleranceMs))this.seq.flushTransition(FOLLOWERS[seat].source);
  }

  setDrumPattern(seat, pattern) {
    if (!FOLLOWERS[seat]) return;
    const next=normalizeDrumPattern(pattern), prior=this.drumPatterns[seat];
    if (!next.enabled || !next.latch || next.trigger!=='notes' || next.trigger!==prior.trigger) this.drumLatched[seat].clear();
    if (next.enabled && next.trigger==='notes' && next.latch && this.chordActive[seat]) this.drumLatched[seat].add(this.chordSource[seat]);
    this.drumPatterns[seat] = next;
    this.drumMuted[seat]=false;
    this._syncDrumClock();
  }
  _syncDrumClock() {
    this.seq.setGridEnabled(this.drumPatterns.some((_,seat)=>this._drumActive(seat)));
  }
  _drumActive(seat) {
    const pattern=this.drumPatterns[seat];
    return pattern.enabled && !this.drumMuted[seat] && (pattern.trigger==='continuous' || this.chordActive[seat] || this.drumLatched[seat].size > 0);
  }

  setRoute(part, settings = {}) {
    if (!owns(this.routes, part)) return false;
    const old = this.routes[part];
    const next = {
      mode: ['internal', 'midi', 'both'].includes(settings.mode) ? settings.mode : old.mode,
      channel: Number.isInteger(settings.channel) ? bound(settings.channel, 1, 16) : old.channel,
      output: typeof settings.output === 'string' ? settings.output : old.output,
    };
    this.routeError='';
    if (Object.hasOwn(defaultMembers,part)) {
      next.tuned=settings.tuned ?? old.tuned ?? false;
      next.members=settings.members ?? old.members ?? defaultMembers[part];
      if(typeof next.tuned!=='boolean' || !parseMembers(next.members))this.routeError='invalidMembers';
    }
    // On an already configured instrument, choose spare channels when the
    // suggested Trackpad pool is occupied. Explicit channel lists stay exact.
    if (part === 'trackpad' && next.tuned && settings.members == null && next.members === defaultMembers.trackpad &&
        validateRoutes({...this.routes, trackpad: next}) === 'memberConflict') {
      const channels = [5,6,7,8,9,11,12,13,14,15,16,2,3,4,1].filter(channel =>
        !validateRoutes({...this.routes, trackpad: {...next, members: String(channel)}}));
      if (channels.length) next.members = channels.slice(0, 5).join(',');
    }
    this.routeError ||= validateRoutes({...this.routes,[part]:next});
    if(this.routeError){this.notice(this.routeError);return false;}
    if (old.mode === next.mode && old.channel === next.channel && old.output === next.output && old.tuned===next.tuned && old.members===next.members) return false;
    // Release using the old captured destination. Other parts can still own the same MIDI pitch.
    if (part === 'air') this.airOff();
    if (part === 'trackpad') {
      for (const owner of this.trackpadVoices.keys()) this.trackpadOff(owner);
    }
    for (const voice of [...this.voices.values()]) {
      if (voice.part === part) this._off(part, voice.owner, voice.note);
    }
    for (const [key, control] of [...this.controls]) {
      if (control.part !== part) continue;
      if (control.inputChannel && !control.fromLoop) this.midi.releaseOwner(key);
      else this.releaseControl(part, control.owner);
    }
    if (part === 'drums') this._clearDrums();
    if (part === 'chords' || part === 'helper') {
      // These parts share a synth bus, but either one can be rerouted on its own.
      this._cut('["' + part + '",');
    } else {
      this.audio.stopPlayer(BUS[part]);
      this.mirror?.(['stop',BUS[part]]);
      // The single stop packet reset the remote player, including its controls.
      for (const action of Object.keys(NEUTRAL)) this._restoreLocal(BUS[part], action);
    }
    this.tuned.clear(part);
    this.routes[part] = next;
    if (part === this.keyboardPart) this._restoreKeyboard();
    return true;
  }

  _on(part, owner, note, velocity, localOnly = false, seat = 0, override = null) {
    if (!this.running || !noteInRange(note, this.noteRanges[part])) return;
    const key = keyOf(part, owner, note);
    const timbre = override || this.sounds[seat]?.[part] || 'keys';
    const mixSeat = MIX_PARTS.includes(part) ? seat : null;
    const held = this.voices.get(key);
    if (held) {
      // Switching latched pads may retain a common note with a new instrument.
      if (held.override !== override) {
        if ((held.override || this.sounds[seat][part])!==timbre) {
          if (held.local) this.audio.noteOn(note,velocity,held.bus,key,timbre,mixSeat);
          this.mirror?.(['on',part,key,note,velocity,timbre,seat]);
        }
        held.override=override;
        held.velocity=velocity;
      }
      return;
    }
    const route = this.routes[part], bus = BUS[part];
    const computer=this.computerOwners[seat];
    const delegated=computer!==null && route.output==='peer-midi' &&
      (part==='arp' || part==='bass' || (part==='chords' && owner===touchPrefix(seat)+computer));
    const local = internal(route), wire = !localOnly && external(route) && !delegated;
    if (local) this.audio.noteOn(note, velocity, bus, key, timbre, mixSeat);
    this.mirror?.(['on',part,key,note,velocity,timbre,seat]);
    if (wire && route.tuned) this.tuned.start(key,part,route,note,velocity);
    else if(wire) {
      if(!Number.isInteger(note))this.notice('roundedWire');
      this.midi.noteOn(route.output,route.channel,Math.round(note),velocity,key);
    }
    this.voices.set(key, {part, owner, note, local, wire, bus, seat, velocity, override, output: route.output, channel: route.channel,tuned:route.tuned});
  }

  _off(part, owner, note) {
    const key = keyOf(part, owner, note), voice = this.voices.get(key);
    if (!voice) return;
    this.voices.delete(key);
    if (voice.local) this.audio.noteOff(note, voice.bus, key);
    this.mirror?.(['off',voice.bus,key]);
    if(voice.wire && voice.tuned)this.tuned.off(key);
    else if (voice.wire) this.midi.noteOff(voice.output, voice.channel, Math.round(note), key);
  }

  setDirectChords(enabled, seat = 0) {
    enabled = Boolean(enabled);
    const field = seat === 1 ? 'secondDirectChords' : 'directChords';
    if (this[field] === enabled) return;
    this[field] = enabled;
    const prefix = touchPrefix(seat);
    for (const [id, {notes, velocity, seat:group, sound}] of this.gestures) {
      if (group !== seat) continue;
      for (const note of notes) {
        if (enabled) this._on('chords', prefix + id, note, velocity, false, seat, sound);
        else this._off('chords', prefix + id, note);
      }
    }
    if (!enabled) {
      // Release sustained pad voices without touching USB keys on the same synth.
      const ownedKeys = '["chords","' + prefix;
      this._cut(ownedKeys);
      this.tuned.clear('chords',ownedKeys);
    }
  }

  chordOn(owner, notes, velocity = 100, seat = 0, fromLoop = false, sound = null) {
    if (!this.running || !Array.isArray(notes) || owner == null) return;
    const next = [...new Set(notes.filter(isPitch))];
    if (!next.length || velocity <= 0) { this.chordOff(owner); return; }
    if (!FOLLOWERS[seat]) return;
    const id = String(owner), voiceOwner = touchPrefix(seat) + id;
    if (this.gestures.has(id) && this.gestures.get(id).seat!==seat) this.chordOff(id);
    const prior = this.gestures.get(id)?.notes ?? [];
    // Only this gesture's voices are replaced. The MIDI manager keeps the
    // reference counts of USB keys and the other Tabletop seat intact.
    const restrike=this.transitions[seat].retriggerCommon &&
      (prior.length!==next.length || prior.some((p,i)=>p!==next[i]));
    for (const note of prior) if (restrike || !next.includes(note)) this._off('chords', voiceOwner, note);
    this.drumMuted[seat]=false;
    if(!isPadSound(sound))sound=null;
    this.gestures.set(id, {notes:next,velocity,seat,fromLoop,sound,order:++this.stepOrder});
    if (!fromLoop) this.loop.noteOn('chord:'+id,{kind:'chord',notes:next,velocity,seat,sound});
    if (seat === 1 ? this.secondDirectChords : this.directChords) for (const note of next) this._on('chords', voiceOwner, note, velocity, false, seat, sound);
    // A scheduled score boundary is exact. Smooth-change grace is only for
    // manual input and must not postpone this chord to a later subdivision.
    this._follow(false,this.seq.inputTick!=null ? seat : -1);
  }

  chordOff(owner, changingStep = false, immediate = false) {
    const id = String(owner), gesture = this.gestures.get(id);
    if (!gesture) return;
    this.gestures.delete(id);
    if (!gesture.fromLoop) this.loop.noteOff('chord:'+id);
    for (const note of gesture.notes) this._off('chords', touchPrefix(gesture.seat) + id, note);
    // The automatic player releases each chord immediately before starting
    // its successor. Never reset the arp/bass/drum clock in that tiny gap.
    // The final step still releases followers even if no next attack arrives.
    if (changingStep) queueMicrotask(()=>{if(!this.gestures.has(id))this._follow(false,gesture.seat);});
    else this._follow(false,immediate || gesture.fromLoop ? gesture.seat : -1);
  }

  helperTestOn(owner, note = 60) {
    if (owner == null || !isPitch(note)) return;
    this.helperTestOff(owner);
    this._on('helper', 'test:' + String(owner), note, 100);
  }

  helperTestOff(owner) {
    const key = 'test:' + String(owner);
    for (const voice of this.voices.values()) {
      if (voice.part === 'helper' && voice.owner === key) this._off('helper', key, voice.note);
    }
  }

  trackpadOn(owner, pitch, velocity = 100, depth = 0, route = this.routes.trackpad) {
    if (!this.running || owner == null || !isPitch(pitch) || !Number.isFinite(velocity) || velocity <= 0) return false;
    this.trackpadOff(owner);
    if (!noteInRange(pitch, this.noteRanges.trackpad)) return false;
    // A platform can reuse a pointer ID while its previous note is sustained.
    const key = keyOf('trackpad', ++this.stepOrder);
    depth = Number.isFinite(depth) ? bound(depth, 0, 1) : 0;
    const voice = {key, pitch, depth, velocity:bound(Math.round(velocity), 1, 127), local:internal(route),
      wire:false, rounded:false, output:route.output, tuned:route.tuned, channel:route.channel};
    this.trackpadVoices.set(owner, voice);
    this.mirror?.(['on','trackpad',key,pitch,voice.velocity,this.sounds[0].trackpad,0]);
    if (depth) this.mirror?.(['move',key,pitch,depth]);
    if (voice.local) {
      this.audio.noteOn(pitch, voice.velocity, BUS.trackpad, key, this.sounds[0].trackpad);
      if (depth) this.audio.setNoteVibrato(depth, BUS.trackpad, key);
    }
    if (external(route) && this.midi.outputs.some(port => port.id === route.output)) {
      if (route.tuned) voice.wire = this.tuned.start(key, 'trackpad', route, pitch, voice.velocity, depth);
      else {
        if (depth) this._trackpadModulation(voice, depth);
        voice.wire = this.midi.noteOn(route.output, route.channel, Math.round(pitch), voice.velocity, key);
        if (!voice.wire && depth) this._trackpadModulation(voice, 0);
        if (!Number.isInteger(pitch)) { this.notice('roundedWire'); voice.rounded = true; }
      }
    }
    return true;
  }

  _trackpadModulation(voice, depth) {
    // Standard MIDI has a single CC1 for this channel. With a separate owner,
    // returning Y to neutral restores the other finger/pedal without a note-off.
    const owner = 'vibrato:' + voice.key;
    if (depth) this.midi.control(voice.output, voice.channel, 'modulation', depth, owner);
    else this.midi.releaseOwner(owner);
  }

  trackpadMove(owner, pitch, depth = 0, mode = 'fretless', glideMs = 0) {
    const voice = this.trackpadVoices.get(owner);
    if (!voice || !isPitch(pitch)) return;
    if (!noteInRange(pitch, this.noteRanges.trackpad)) { this.trackpadOff(owner); return; }
    depth = Number.isFinite(depth) ? bound(depth, 0, 1) : 0;
    if (pitch === voice.pitch && depth === voice.depth) return;
    const duration = mode === 'fretted' && Number.isFinite(glideMs) ? bound(glideMs,0,160) : 0;
    if (this.mirror) {
      const move = ['move',voice.key,pitch,depth];
      if (duration) move.push(pitch === voice.pitch ? 0 : duration);
      this.mirror(move);
    }
    if (voice.local) {
      if (pitch !== voice.pitch) {
        if (duration) this.audio.glideNote(pitch, BUS.trackpad, voice.key, duration);
        else this.audio.glideNote(pitch, BUS.trackpad, voice.key);
      }
      if (depth !== voice.depth) this.audio.setNoteVibrato(depth, BUS.trackpad, voice.key);
    }
    if (voice.wire) {
      if (voice.tuned) this.tuned.retune(voice.key, pitch, voice.velocity, depth, mode, duration);
      else {
        if (depth !== voice.depth) this._trackpadModulation(voice, depth);
        if (!Number.isInteger(pitch) && !voice.rounded) { this.notice('roundedWire'); voice.rounded = true; }
        const note = Math.round(pitch);
        if (note !== Math.round(voice.pitch)) {
          this.midi.noteOff(voice.output, voice.channel, Math.round(voice.pitch), voice.key);
          voice.wire = this.midi.noteOn(voice.output, voice.channel, note, voice.velocity, voice.key);
          if (!voice.wire && depth) this._trackpadModulation(voice, 0);
        }
      }
    }
    voice.pitch = pitch;
    voice.depth = depth;
  }

  trackpadOff(owner) {
    const voice = this.trackpadVoices.get(owner);
    if (!voice) return;
    this.trackpadVoices.delete(owner);
    const held = voice.tuned ? this.tuned.off(voice.key) : undefined;
    if (voice.local) this.audio.noteOff(voice.pitch, BUS.trackpad, voice.key, held);
    this.mirror?.(['off',BUS.trackpad,voice.key]);
    if (!voice.tuned && voice.wire) {
      this.midi.releaseOwner(voice.key);
      if (voice.depth) this._trackpadModulation(voice, 0);
    }
  }

  _follow(deferAttack = false, immediateSeat = -1, releasing = false) {
    // USB and the first manual bank share a source. The second bank only
    // influences its own followers, including when both play the same pitches.
    // In Helper mode a live keyboard can solo over a pad or a recorded
    // keyboard part. Keep the harmony of that accompaniment while it plays.
    const keys=[...this.keys.values()];
    const recorded=this.helperKeyboardThrough ? keys.filter(key=>key.fromLoop) : [];
    const harmony=recorded.length ? recorded : keys;
    const sources = [harmony.length ? {usb:true,fromLoop:harmony.every(k=>k.fromLoop),
      notes:[...new Set(harmony.map(key=>key.note))].sort((a,b)=>a-b),
      order:this.helperKeyboardThrough ? -1 : this.keyOrder} : null, null];
    for (const gesture of this.gestures.values()) {
      if (!sources[gesture.seat] || gesture.order > sources[gesture.seat].order) sources[gesture.seat]=gesture;
    }
    for(const [seat,active] of sources.entries()) {
      const source=FOLLOWERS[seat].source;
      const kind=!active?null:active.fromLoop?'loop':active.usb?'usb':'manual';
      this.seq.transition(source,active?.notes??[],this.transitions[seat],notes=>{
        this.chordSource[seat]=kind;
        const pattern=this.drumPatterns[seat];
        if(kind && !this.drumMuted[seat] && pattern.enabled && pattern.trigger==='notes' && pattern.latch) this.drumLatched[seat].add(kind);
        if(this.chordActive[seat] && !kind && pattern.enabled && pattern.trigger!=='continuous' && !this.drumLatched[seat].size)this.onStep(seat===1?'rhythm2':'rhythm',-1,[]);
        this.chordActive[seat]=!!kind;
        const gridEnabled=this.drumPatterns.some((_,seat)=>this._drumActive(seat));
        this.seq.setChord(source,notes,{gridEnabled,deferAttack:deferAttack && seat===0});
      },{immediate:seat===immediateSeat || !!active?.fromLoop, releasing:releasing && kind==='usb'});
    }
  }

  drum(pitch, velocity = 110, source = 'live', seat = 0, sendMidi = true, time) {
    const assignment = pitch && typeof pitch === 'object' ? pitch : null;
    const note = assignment ? assignment.note : typeof pitch === 'string' ? DRUM_NOTES[pitch] : pitch;
    const name = assignment ? assignment.voice : typeof pitch==='string'?pitch:DRUM_IDS.get(note);
    if (!owns(DRUM_NOTES, name) || !Number.isInteger(note) || !isPitch(note) || velocity <= 0 || !this.running) return;
    const route = this.routes.drums;
    if (source==='live') this.loop.drum({voice:name,note,velocity,seat});
    const owner = (source==='loop' ? 'loop:drum:' : 'drum:') + note;
    if (internal(route)) {
      const tone=this.drumTones[seat];
      if (source==='backing') this.audio.playDrum(name,velocity,BUS.drums,owner,this.rhythmTones[seat]??tone,seat,true);
      else if (seat===1) this.audio.playDrum(name,velocity,BUS.drums,owner,tone,seat);
      else if (tone==='studio') this.audio.playDrum(name,velocity,BUS.drums,owner);
      else this.audio.playDrum(name,velocity,BUS.drums,owner,tone);
    }
    this.mirror?.(['hit',name,velocity,owner,source==='backing' ? this.rhythmTones[seat]??this.drumTones[seat] : this.drumTones[seat],seat,source==='backing']);
    if (!external(route) || !sendMidi ||
        (source==='backing' && route.output==='peer-midi' && this.computerOwners[seat]!==null)) return;
    // A second hit must articulate even if it arrives within the previous gate.
    this.seq.clearTimer(this.drumTimers.get(owner));
    this.midi.releaseOwner(owner);
    this.midi.noteOn(route.output, route.channel, note, velocity, owner);
    const deadline = Number.isFinite(time) ? time+85 : null;
    this.drumTimers.set(owner, this.seq.setTimer(() => {
      this._withMidiTime(deadline,()=>this.midi.releaseOwner(owner));
      this.drumTimers.delete(owner);
    }, deadline===null ? 85 : Math.max(1,deadline-this.seq.clock())));
  }

  _clearDrums(prefix = '') {
    for (const [owner,timer] of this.drumTimers) {
      if (!owner.startsWith(prefix)) continue;
      this.seq.clearTimer(timer);
      this.midi.releaseOwner(owner); this.drumTimers.delete(owner);
    }
  }

  _loopInput(owner,event,down) {
    if (event.kind==='chord') {
      if (down) this.chordOn(owner,event.notes,event.velocity,event.seat,true,event.sound);
      else this.chordOff(owner);
    } else if (event.kind==='usb') {
      if (down) {
        this.keys.set(owner,{note:event.note,channel:event.channel,fromLoop:true});
        this.keyOrder=++this.stepOrder;this.drumMuted[0]=false;
        this._on('chords',owner,event.note,event.velocity,true);
      } else { this.keys.delete(owner); this._off('chords',owner,event.note); }
      this._follow();
    } else if (event.kind==='pedal') {
      if (event.usb) {
        if (down) this.controls.set(owner,{part:'chords',owner,inputChannel:event.usb,fromLoop:true,action:'sustain',bus:BUS.chords,local:true,value:event.value,order:++this.stepOrder});
        else this.controls.delete(owner);
        this._applyLocal(BUS.chords,'sustain');
      } else if (down) this.control(event.part,'sustain',event.value,owner,true);
      else this.releaseControl(event.part,owner);
    }
  }
  _releaseLoop() {
    for(const [seat,source] of this.chordSource.entries())if(source==='loop')this.seq.flushTransition(FOLLOWERS[seat].source);
    for (const [seat,locks] of this.drumLatched.entries()) if (locks.delete('loop')) {
      if (!this._drumActive(seat)) this.onStep(seat===1?'rhythm2':'rhythm',-1,[]);
    }
    this._syncDrumClock();
    this._clearDrums('loop:drum:');
    this._cut('loop:drum:');
    for (const prefix of ['["chords","touch:loop:', '["chords","touch2:loop:', '["chords","loop:']) {
      this._cut(prefix); this.tuned.clear('chords',prefix);
    }
  }

  control(part, target, value, owner = 'touch', fromLoop = false, neutral) {
    if (!this.running || !owns(this.routes, part) || (!owns(CONTROL, target) && !customAction(target)) || !Number.isFinite(value)) return;
    const action = CONTROL[target] ?? target, route = this.routes[part], bus = BUS[part];
    const key = keyOf('control', part, owner, action);
    neutral ??= NEUTRAL[action] ?? 0;
    const normalized = bound(value, action === 'pitch' ? -1 : 0, 1);
    if (!fromLoop && action==='sustain') {
      const wasDown=(this.controls.get(key)?.value ?? 0)>=.5;
      if (!wasDown && normalized>=.5) this.loop.noteOn(key,{kind:'pedal',part,value:normalized});
      if (wasDown && normalized<.5) this.loop.noteOff(key);
    }
    this.controls.set(key, {part, owner, action, bus, fromLoop, neutral, local: internal(route), value: normalized, order: ++this.stepOrder});
    this._applyLocal(bus, action, undefined, internal(route));
    if (external(route)) {
      this.midi.control(route.output, route.channel, action, normalized, key, neutral);
      if(part==='air' && owner==='panel-'+action) this._writeAirControl(action);
      this.tuned.update();
    }
  }

  _memberControls(output,channel) {
    const values={};
    for(const claim of [...this.controls.values()].sort((a,b)=>a.order-b.order)) {
      const route=this.routes[claim.part];
      if(claim.inputChannel || !external(route) || route.output!==output || route.channel!==channel)continue;
      const action = canonicalPanelAction(claim.action);
      values[action]=action==='sustain'?Math.max(values.sustain??0,claim.value):claim.value;
    }
    return values;
  }
  _controlValue(bus, action, neutral, localOnly) {
    let value = neutral, order = -1;
    for (const claim of this.controls.values()) {
      if ((localOnly && !claim.local) || claim.bus !== bus || claim.action !== action) continue;
      if (action === 'sustain') value = Math.max(value, claim.value);
      else if (claim.order > order) { value = claim.value; order = claim.order; }
    }
    return value;
  }
  _restoreLocal(bus, action, neutral = NEUTRAL[action]) {
    const value=this._controlValue(bus,action,neutral,true);
    this.audio.setControl(bus,action,action==='sustain' ? value>=.5 : value);
  }
  _applyLocal(bus, action, neutral = NEUTRAL[action], local = true) {
    if (local) this._restoreLocal(bus, action, neutral);
    this.sendBankControl(bus,action,neutral);
  }
  sendBankControl(bus,action,neutral=NEUTRAL[action]) {
    if (this.mirror && owns(NEUTRAL,action)) {
      this.mirror(['cc',bus,action,this._controlValue(bus,action,neutral,false)]);
    }
  }

  releaseControl(part, owner = 'touch') {
    for (const [key, claim] of this.controls) {
      if (claim.part !== part || claim.owner !== owner) continue;
      this.controls.delete(key);
      if (claim.action==='sustain' && !claim.fromLoop) this.loop.noteOff(key);
      this.midi.releaseOwner(key);
      if(part==='air' && owner==='panel-'+claim.action) this._writeAirControl(claim.action);
      this._applyLocal(claim.bus, claim.action, claim.neutral, claim.local);
    }
    this.tuned.update();
  }

  /** Fractional MIDI pitch drives the local oscillator continuously and the external
   *  synth through note plus pitch bend (receiver range ±2 semitones). */
  air(pitch, level = .8, effects = {}) {
    if (!this.running || !Number.isFinite(pitch) || !Number.isFinite(level)) return;
    if (level <= 0) { this.airOff(); return; }
    pitch = bound(pitch, 0, 127); level = bound(level, 0, 1);
    if (!noteInRange(pitch, this.noteRanges.air)) { this.airOff(); return; }
    const route = this.routes.air;
    const wired = external(route) && this.midi.outputs.some(port => port.id === route.output);
    for (const target of AIR_EFFECTS) {
      const owner = 'air:' + target;
      const claim = this.controls.get(keyOf('control', 'air', owner, CONTROL[target]));
      if (Number.isFinite(effects[target])) {
        if (claim?.value !== effects[target] || (wired && this.airAnchor === null)) {
          this.control('air', target, effects[target], owner);
        }
      } else if (claim) {
        this.releaseControl('air', owner);
      }
    }
    if (internal(route)) this.audio.glideAir(pitch, level, BUS.air, 'air:local');
    this.airVoice={pitch,level};
    this.mirror?.(['air',pitch,level]);
    if (!wired) return;
    const begin = this.airAnchor === null || Math.abs(pitch - this.airAnchor) > 2;
    if (begin) {
      if (this.airAnchor !== null) this.midi.releaseOwner('air:key');
      // Prefer the unbent note when the bend axis is already displaced on
      // contact. Keep the total note glide + bend within the receiver's ±2.
      const bend = Number.isFinite(effects.pitch) ? bound(effects.pitch, -1, 1) : 0;
      const base = Math.round(pitch - 2 * bend);
      this.airAnchor = bound(base, Math.max(0, Math.ceil(pitch - 2)), Math.min(127, Math.floor(pitch + 2)));
    }
    this.airGlide = (pitch - this.airAnchor) / 2;
    this.airLevel = level;
    this._writeAirControl('pitch');
    this._writeAirControl('expression');
    if (begin) this.midi.noteOn(route.output, route.channel, this.airAnchor, 106, 'air:key');
  }

  _writeAirControl(action) {
    if (this.airAnchor === null || (action !== 'pitch' && action !== 'expression')) return;
    const route = this.routes.air;
    const panel = this.controls.get(keyOf('control','air','panel-'+action,action));
    if (action === 'pitch') {
      this.midi.control(route.output,route.channel,action,bound(this.airGlide + (panel?.value ?? 0),-1,1),'air:bend');
    } else {
      this.midi.control(route.output,route.channel,action,this.airLevel * (panel?.value ?? 1),'air:level');
    }
  }

  airOff() {
    this.airVoice=null;
    this.audio.noteOff(0, BUS.air, 'air:local');
    this.mirror?.(['off',BUS.air,'air:local']);
    this.midi.releaseOwner('air:key');
    for (const target of AIR_EFFECTS) {
      const owner = 'air:' + target;
      if (this.controls.has(keyOf('control', 'air', owner, CONTROL[target]))) this.releaseControl('air', owner);
    }
    this.midi.releaseOwner('air:bend');
    this.midi.releaseOwner('air:level');
    this.airAnchor = null;
  }

  _input(bytes) {
    if (bytes.length < 2) return;
    const [status, note, velocity = 0] = bytes;
    const channel = (status & 15) + 1, kind = status & 240;
    if ((kind === 144 || kind === 128) && isPitch(note)) {
      this.onInput({channel, note, velocity: kind === 144 ? velocity : 0});
    }
    // Channel discovery works as soon as the keyboard is selected, even
    // before the separate audio gesture unlocks the performance engine.
    if (!this.running) return;
    if (kind === 176 && (note === 120 || note === 123)) {
      this._clearKeyboard(channel, {resetControls: note === 120});
      return;
    }
    const controller = kind === 224 ? 'pitch' : kind === 176 ?
      ({1: 'modulation', 11: 'expression', 64: 'sustain', 74: 'brightness'}[note]) : null;
    if (controller) {
      const key = keyOf('usbControl', channel, controller);
      const value = controller === 'pitch' ? (((velocity << 7) | note) - 8192) / 8192 : velocity / 127;
      if (controller==='sustain') {
        const wasDown=(this.controls.get(key)?.value ?? 0)>=.5;
        if (!wasDown && value>=.5) this.loop.noteOn(key,{kind:'pedal',usb:channel,value});
        if (wasDown && value<.5) this.loop.noteOff(key);
      }
      const claim = {owner: 'usb:' + channel, inputChannel: channel, action: controller,
        bus: BUS.chords, value, order: ++this.stepOrder};
      this.controls.set(key, claim);
      this._routeKeyboardControl(key, claim);
      return;
    }
    if (!isPitch(note) || (kind !== 144 && kind !== 128)) return;
    const id = keyOf(channel, note), owner = 'usb:' + id;
    if (kind === 144 && velocity > 0) {
      if (this.keys.has(id)) this._off(this.keyboardPart, owner, note);
      this.loop.noteOn(owner,{kind:'usb',note,channel,velocity});
      this.drumMuted[0]=false;
      this.keys.set(id, {note, channel, velocity});
      this.keyOrder = ++this.stepOrder;
      this._on(this.keyboardPart, owner, note, velocity, this._keyboardLocalOnly());
    } else {
      this.keys.delete(id); this.loop.noteOff(owner);
      this._off(this.keyboardPart, owner, note);
    }
    this._follow(true,-1,kind===128 || velocity===0);
  }

  _clearKeyboard(channel, {resetControls = true} = {}) {
    if (resetControls) {
      for (const [key, claim] of this.controls) {
        if (claim.fromLoop || !claim.inputChannel || (channel && channel !== claim.inputChannel)) continue;
        if (claim.action==='sustain') this.loop.noteOff(key);
        this.controls.delete(key);
        this.midi.releaseOwner(key);
        this._applyLocal(claim.bus, claim.action, claim.neutral, claim.local);
      }
    }
    for (const [id, key] of this.keys) {
      if (key.fromLoop || (channel && key.channel !== channel)) continue;
      this.loop.noteOff('usb:'+id);
      this._off(this.keyboardPart, 'usb:' + id, key.note);
      this.keys.delete(id);
    }
    if (resetControls) this._cut('["' + this.keyboardPart + '","usb:[' + (channel ? channel + ',' : ''));
    this.drumLatched[0].delete('usb');
    this._follow(false,0);
  }

  panic() {
    ++this.epoch;
    this.seq.stop();
    this.chordActive.fill(false);this.chordSource.fill(null);this.drumLatched.forEach(locks=>locks.clear());this.drumMuted.fill(true);
    this._syncDrumClock();
    this.gestures.clear(); this.keys.clear();
    this._clearDrums();
    this.airOff();
    this.tuned.clear();
    this.midi.panic();
    this.voices.clear(); this.trackpadVoices.clear(); this.controls.clear();
    this.audio.panic();
    this.remoteAudio?.panic();
    this.mirror?.(['panic']);
    if (this.running) this.seq.start();
  }
}
