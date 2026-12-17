// SPDX-License-Identifier: AGPL-3.0-or-later
import {canonicalPanelAction,controlRest} from '../mobile-studio/panel-controls.js';
import {noteInRange,normalizeNoteRange} from '../mobile-studio/note-range.js';
import {performanceTimers} from './performance-timers.mjs';
import {TUNED_WHEEL_SCALE} from './melody-midi.js';
import {midiMembers,midiMainChannel,midiControlTarget,midiTuningMode} from './world-bank.js?v=xbox-tuning-1';
import { sequencePart } from './sequence-settings.js';
import { padSoundFor } from './pad-behavior.js?v=seq-1';
import {resolvePartRoute} from '../shared/accompaniment-part-routes.mjs';
import {isPadSound} from '../mobile-studio/pad-sounds.js';
// Performance state is kept separate from the interface so changing a view cannot lose a note-off.
const clamp = (v, min, max) => Math.min(max, Math.max(min, Number(v) || 0));
const neutral = action => controlRest[action] ?? ({ pitch: 0, sustain: false, expression: 1, volume: 1, pan: .5, brightness: .82, reverb: .08 })[action] ?? 0;
const actionFor = action => action === 'cc:64' ? 'sustain' : canonicalPanelAction(action);
const pedalDown = value => typeof value === 'boolean' ? value : Number(value) >= 0.5;
const fractional = note => Number.isFinite(note) && !Number.isInteger(note);
const hasTunedPads = player => Object.values(player.buttons ?? {}).some(pad =>
  pad?.type === 'note' ? fractional(pad.note) : pad?.type === 'chord' && pad.notes.some(fractional));
const idlePedal = () => ({ active: false, held: false, latched: false });
const localActions = new Set([...Object.keys(controlRest),'sustain']);
const sequenceTone = player => player?.role === 'pads' ? sequencePart(player.padPreset) : null;
const silentSource = player => (player?.accompaniment?.dry === false && player.accompaniment.source === player.id) || Boolean(sequenceTone(player)) &&
  !(player.sequence?.playChord === true && (player.sequence.source ?? player.id) === player.id);
const OCTAVES_UP = Array.from({length:10}, (_,i) => (i + 1) * 12);
const LAYER_OFFSETS = [...OCTAVES_UP, ...OCTAVES_UP.map(offset => -offset)];
const availablePitch = (pitch, occupied) => pitch >= 0 && pitch <= 127 && !occupied.has(pitch);
// Only a player's single toggled chord has a stable owner across changes.
// Other hands, notes, loop voices and players retain independent releases.
// Touch browsers allocate a fresh pointer id for each tap. Keep the device
// prefix (e.g. p1:pointer) so the next tap can take over the same pitches.
const inputPrefix = key => key.split(':',2).join(':');
const voiceKey = (record,note) => record.isChord && record.mode==='toggle'
  ? `${inputPrefix(record.key)}:chord-latch:n${note}` : `${record.key}:n${note}`;

function layeredPitch(note, chord, occupied) {
  const tones = [...new Set([...chord,note])].sort((a,b) => a-b);
  // Keep even wide/inverted voicings intact whenever a whole octave shift fits.
  const offset = LAYER_OFFSETS.find(shift => tones.every(pitch => availablePitch(pitch+shift,occupied)));
  if (offset !== undefined) return note + offset;
  // Some voicings span both MIDI limits. Give each tone a free octave of its
  // pitch class first; equivalent octaves may fold together if space runs out.
  const used = new Set(occupied);
  for (const pitch of tones) {
    const candidates = LAYER_OFFSETS.map(shift => pitch + shift);
    const shifted = candidates.find(n => availablePitch(n,used)) ?? candidates.find(n => availablePitch(n,occupied));
    if (pitch === note) return shifted;
    if (shifted !== undefined) used.add(shifted);
  }
}

export class Performance {
  constructor({ audio, midi, getPlayers, onRhythm = () => {}, onEvent = () => {}, onButton = () => {}, onControl = () => {}, onPedal = () => {}, onPadLatch = () => {} }) {
    this.onRhythm = onRhythm; this.audio = audio; this.midi = midi; this.getPlayers = getPlayers;
    this.onEvent = onEvent; this.onButton = onButton; this.onControl = onControl; this.onPedal = onPedal; this.onPadLatch = onPadLatch;
    this.reportedPedals = Array.from({length: 4}, idlePedal);
    this.running = false; this.active = new Map(); this.toggles = new Map();
    this.localControls = new Map(); this.controlRoutes = new Map(); this.controlButtons = new Map();
    this.downKeys = new Set(); this.axisLast = new Map(); this.clock = 0;
    this.sequenceTransport = null;
    this.looper = null;
    this.sequenceNotes = new Map();
    this.mutedDrums = new Set();
    this.drumLocks = new Set();
    this.loopDrumLocks = new Set();
    this.inputNotes = new Map();
    this.delayedInputs = new Map();
    this.sourceChords = [[], [], [], []];
    this.latchedPads = new Map();
  }
  target(p) { return p.role === 'helper' ? p.helperTarget : p.id; }
  canInternal(p) { return p.output !== 'midi'; }
  canMidi(p) { return p.output !== 'internal' && Boolean(p.midiOutput); }

  allowsNote(slot,note) { return noteInRange(note,this.getPlayers()[slot]?.noteRange ?? null); }
  setNoteRange(slot,value) {
    const range=normalizeNoteRange(value), player=this.getPlayers()[slot];
    if (!player || range===undefined || player.role==='drums') return false;
    if (JSON.stringify(player.noteRange ?? null)===JSON.stringify(range)) return true;
    const claims=[...this.controlRoutes.values()].filter(r=>r.slot===slot).sort((a,b)=>a.order-b.order);
    this.stopPlayer(slot,true);
    for(const [key,record] of [...this.inputNotes])if(record.slot===slot){
      this.looper?.noteOff(key);
      if(record.internal)this.audio.noteOff(record.notes[0],slot,key);
      this.inputNotes.delete(key);
    }
    this.audio.releaseInputNotes?.(slot);
    player.noteRange=range;
    this._syncChord(slot,false,'live',true);
    for(const claim of claims)this.control(slot,claim.action,claim.value,claim.source,claim.inputSource);
    return true;
  }
  releasePanelControl(slot,source) {
    for (const [owner,route] of [...this.controlRoutes]) if (route.slot===slot && route.source===source) this._releaseControl(owner);
    this._syncPedals(source);
  }

  sendPitch(player, note, velocity, owner) {
    const mode=midiTuningMode(player);
    const members=mode==='mpe' || !Number.isInteger(note)?midiMembers(player,this.getPlayers()):null;
    const channel=midiMainChannel(player);
    // A loop or sequencer can add a tuned voice after the stick moved, even
    // when the current bank is entirely integral. Reserve room before attack.
    if (mode==='voices' && members?.length) this._reserveTuning(player.midiOutput,channel);
    return this.midi.noteOn(player.midiOutput,channel,note,velocity,owner,members,mode);
  }
  _reserveTuning(output,channel) {
    for (const [owner,route] of this.controlRoutes) {
      if (route.wheelScale!==1 || route.output!==output || route.channel!==channel) continue;
      route.wheelScale=TUNED_WHEEL_SCALE;
      const value=route.value*route.wheelScale;
      this.midi.revisePitch?.(output,channel,owner,value);
      const local=this.localControls.get(owner);
      if (local) {
        local.value=value;
        this._applyLocal(local.target,'pitch');
      }
    }
  }

  setSequenceTransport(transport) {
    if (transport === this.sequenceTransport) return;
    this.sequenceTransport?.stop();
    this.sequenceTransport = transport;
    this.sourceChords = [[], [], [], []];
    for (let slot = 0; slot < 4; slot++) this._syncChord(slot);
  }

  drumGateOpen(slot) {
    const config=this.getPlayers()[slot]?.accompaniment, drums=config?.drums;
    if (!this.running || !drums?.enabled || this.mutedDrums.has(slot)) return false;
    return drums.trigger!=='notes' || Boolean(this.sourceChords[config.source ?? slot]?.length) || (drums.latch && (this.drumLocks.has(slot) || this.loopDrumLocks.has(slot)));
  }
  anyDrumGateOpen(){return this.getPlayers().some(p=>this.drumGateOpen(p.id));}
  clearDrumLock(slot) {
    this.drumLocks.delete(slot);
    this.loopDrumLocks.delete(slot);
  }
  resetDrumSource(slot){
    for (const player of this.getPlayers()) if ((player.accompaniment?.source ?? player.id)===slot) this.clearDrumLock(player.id);
    this.sequenceTransport?.setGridEnabled?.(this.anyDrumGateOpen());
    this.onDrumGate?.();
  }
  setDrumGate(slot, previous){
    const next=this.getPlayers()[slot]?.accompaniment, drums=next?.drums;
    if(!drums) return;
    if (!drums.enabled || !drums.latch || drums.trigger !== 'notes' || previous?.source !== next.source) this.clearDrumLock(slot);
    if (drums.enabled && drums.latch && drums.trigger === 'notes') {
      const source = next.source ?? slot;
      for (const records of [this.active, this.inputNotes]) for (const record of records.values()) {
        if (record.slot === source && record.harmonyOrder) {
          const locks = record.mode === 'loop' ? this.loopDrumLocks : this.drumLocks;
          locks.add(slot);
        }
      }
    }
    this.onDrumGate?.();
  }
  // A mapped chord is one gesture. Individually held notes (including a MIDI
  // keyboard) form their own chord. Releasing the newest gesture reveals the
  // harmony that is still held underneath it. Generated notes never feed back.
  setChordPadLatch(slot, enabled) {
    const player=this.getPlayers()[slot];
    if (!player) return;
    player.chordPadLatch=enabled;
    this.latchedPads.delete(slot);
    if (enabled) {
      const held=[...this.active.values()].filter(r=>r.slot===slot && Number.isInteger(r.index) && r.harmonyOrder);
      const newest=held.sort((a,b)=>b.harmonyOrder-a.harmonyOrder)[0];
      if (newest) this.latchedPads.set(slot,newest);
    }
    this._syncChord(slot,false,'live',true);
    this.onSourceLatch?.(slot);
  }

  _syncChord(slot, retrigger = false, source = 'live', immediate = false) {
    if (!this.sequenceTransport) return;
    const lockPads=this.getPlayers()[slot]?.chordPadLatch===true;
    let chord = lockPads ? this.latchedPads.get(slot) : null, lastSingle = -1;
    const singles = new Set();
    for (const records of [this.active, this.inputNotes]) for (const record of records.values()) {
      if (record.slot !== slot || !record.harmonyOrder || (lockPads && Number.isInteger(record.index))) continue;
      if (record.isChord) {
        if (!chord || record.harmonyOrder > chord.harmonyOrder) chord = record;
      } else {
        lastSingle = Math.max(lastSingle, record.harmonyOrder);
        singles.add(record.notes[0]);
      }
    }
    const notes = chord && chord.harmonyOrder > lastSingle ? chord.notes : [...singles].sort((a,b) => a-b);
    const prior = this.sourceChords[slot], clock=this.sequenceTransport;
    this.delayedInputs.delete(slot);
    if (immediate) clock.cancelTransition?.(slot);
    if (prior.length === notes.length && prior.every((note,i) => note === notes[i]) && !retrigger &&
        !clock.pendingInputChords?.has(slot) && !clock.hasTransition?.(slot)) return;
    // A queued transition is already settled. A second 4 ms MIDI batch
    // here would make the sequencer play the old chord on the due tick.
    let batchInput=source==='midi' && !immediate;
    const apply=next=>this._commitChord(slot,next,retrigger,source,batchInput);
    if (!clock.transition) return apply(notes);
    clock.transition(slot,notes,this.getPlayers()[slot]?.transition,apply,{
      immediate,releasing:source==='midi' && !retrigger
    });
    batchInput=false;
  }

  // All followers of one source, including note-triggered drum lanes on
  // another player, must see the same harmony at the same transport position.
  _commitChord(slot,notes,retrigger,source,batchInput) {
    this.delayedInputs.delete(slot);
    this.sourceChords[slot] = [...notes];
    if (notes.length && retrigger) for(const player of this.getPlayers()) {
      const cfg=player.accompaniment, pattern=cfg?.drums;
      if (cfg?.source!==slot || !pattern?.enabled) continue;
      this.mutedDrums.delete(player.id);
      if (pattern.trigger==='notes' && pattern.latch) (source === 'loop' ? this.loopDrumLocks : this.drumLocks).add(player.id);
    }
    const options = {retrigger, keepMuted:!retrigger, gridEnabled:this.anyDrumGateOpen()};
    if (batchInput) this.sequenceTransport.queueInputChord(slot,notes,options);
    else this.sequenceTransport.setChord(slot,notes,options);
    this.onDrumGate?.();
  }

  sequenceNoteOn(slot, note, velocity, owner, part) {
    const player = this.getPlayers()[slot], tone = part || sequenceTone(player);
    const route = resolvePartRoute(player?.accompaniment?.routes,tone==='bass'?'bass':'arp',{
      mode:'follow',output:player?.midiOutput,channel:midiMainChannel(player),
      internal:this.canInternal(player),midi:this.canMidi(player),voice:tone
    });
    if (!this.running || !tone || !Number.isFinite(note) || note < 0 || note > 127 || !owner) return;
    if (!(velocity > 0)) { this.sequenceNoteOff(slot,note,owner); return; }
    velocity = clamp(Math.round(velocity * (player.velocity ?? 100) / 100),1,127);
    const key = `p${slot}:sequence:${owner}:n${note}`;
    if (this.sequenceNotes.has(key)) return;
    // A MIDI channel cannot retrigger a gated pitch independently of its dry
    // held owner. Keep the dry chord unchanged and give the synth its own register.
    if (tone === 'synth' && !silentSource(player)) {
      const dry = new Set();
      for (const records of [this.active,this.inputNotes]) for (const r of records.values()) {
        if (!r.harmonyOrder) continue;
        const sameBus = r.internal && (r.target ?? r.slot) === slot;
        const sameChannel = r.midi && route.midi && r.output === route.output && r.channel === route.channel;
        if (sameBus || sameChannel) for (const pitch of r.notes) dry.add(pitch);
      }
      if (dry.size) {
        note = layeredPitch(note,this.sourceChords[slot],dry);
        if (note === undefined) return;
      }
    }
    if (!this.allowsNote(slot,note)) return;
    const custom=route.mode!=='follow';
    const record={key,slot,note,output:custom?route.port:player.midiOutput,
      channel:custom?route.channel:midiMainChannel(player),internal:route.internal,midi:route.midi,
      voice:custom&&isPadSound(route.voice)?route.voice:(tone==='bass'?'studio-current':'studio-prism')};
    this.sequenceNotes.set(key,record);
    if (tone === 'bass') this.onRhythm('bass',note,velocity,slot);
    if (record.midi) {
      // The main player's MPE master is channel 1. An independently routed
      // accompaniment instead owns the selected channel and can still use
      // voice-based tuning for fractional pitches.
      const sender = custom ? {...player,midiOutput:record.output,channel:record.channel,output:'midi',
        ...(midiTuningMode(player)==='mpe'?{worldBank:{...player.worldBank,midi:'voices'}}:{})} : player;
      this.sendPitch(sender,note,velocity,key);
    }
    if (record.internal) this.audio.noteOn(note,velocity,slot,key,record.voice);
    this.onEvent({slot,kind:'note',notes:[note],velocity,channel:record.channel,internal:record.internal,midi:record.midi,source:'sequence'});
  }

  setDryChord(slot) {
    const player=this.getPlayers()[slot], audible=!silentSource(player);
    for (const [key,record] of this.active) {
      if(record.slot!==slot || !record.harmonyOrder)continue;
      const internal=audible && this.canInternal(player);
      const midi=audible && this.canMidi(player) && Boolean(record.output);
      const melodyNote=midiTuningMode(player)==='melody'?Math.max(...record.notes):null;
      for(const note of record.notes) {
        const owner=voiceKey(record,note);
        if(record.internal!==internal) {
          if(internal)this.audio.noteOn(note,record.velocity ?? 92,record.target,owner,
            padSoundFor(this.getPlayers()[record.target],record.isChord,record.sound));
          else this.audio.noteOff(note,record.target,owner);
        }
        if(record.midi!==midi && (melodyNote===null || melodyNote===note)) {
          if(midi)this.sendPitch(player,note,record.velocity ?? 92,owner);
          else this.midi.noteOff(record.output,record.channel,note,owner);
        }
      }
      record.internal=internal;record.midi=midi;
    }
    for(const [key,record] of this.inputNotes) {
      if(record.slot!==slot || record.internal===audible)continue;
      if(audible)this.audio.noteOn(record.notes[0],record.velocity,slot,key,padSoundFor(player));
      else this.audio.noteOff(record.notes[0],slot,key);
      record.internal=audible;
    }
  }
  drumStep(slot, {id,note,velocity,sendMidi=true}) {
    const player=this.getPlayers()[slot];
    if (!this.running || !player || this.mutedDrums.has(slot)) return;
    const key='p'+slot+':drum-sequence:'+id;
    this._release(key);
    const route=resolvePartRoute(player.accompaniment?.routes,'drums',{
      mode:'follow',output:player.midiOutput,channel:10,internal:this.canInternal(player),midi:this.canMidi(player),voice:player.kit
    });
    const channel=10,internal=route.internal,midi=sendMidi && route.midi;
    const record={slot,key,mode:'oneshot',drum:true,notes:[note],channel,
      output:route.mode==='follow'?player.midiOutput:route.port,internal,midi,grid:true};
    this.active.set(key,record);
    const strength=clamp(Math.round(velocity*(player.velocity ?? 100)/100),1,127);
    this.onRhythm('drum',note,strength,slot);
    if (midi) this.midi.noteOn(record.output,channel,note,strength,key+':n'+note);
    if (internal) {
      const kit=route.mode==='follow'?player.kit:route.voice;
      if(kit && kit!==player.kit)this.audio.setKit(slot,kit);
      try {this.audio.playDrum(({hat:'closedhat',openHat:'openhat',highTom:'tomhigh',midTom:'tommid',lowTom:'tomlow'})[id] || id,strength,slot,key+':drum');}
      finally {if(kit && kit!==player.kit)this.audio.setKit(slot,player.kit);}
    }
    record.timer=performanceTimers.setTimeout(()=>this._release(key),85);
    this.onEvent({slot,kind:'note',notes:[note],velocity:strength,channel,internal,midi,source:'sequence'});
  }
  sequenceNoteOff(slot, note, owner) {
    this._releaseSequence(`p${slot}:sequence:${owner}:n${note}`);
  }
  releaseAccompaniment(slot) {
    for(const [key,record] of [...this.sequenceNotes])
      if(record.slot===slot)this._releaseSequence(key);
    for(const [key,record] of [...this.active])
      if(record.slot===slot&&record.grid)this._release(key);
  }

  _releaseSequence(key) {
    const record = this.sequenceNotes.get(key);
    if (!record) return;
    this.sequenceNotes.delete(key);
    if (record.midi) this.midi.noteOff(record.output,record.channel,record.note,key);
    if (record.internal) this.audio.noteOff(record.note,record.slot,key);
  }

  // The input monitor remains local-only. A sequence preset receives keyboard
  // harmony silently; only the part's generated notes use its output route.
  inputNote(slot, note, velocity, sourceKey) {
    if (!Number.isInteger(slot) || slot < 0 || slot > 3 || !Number.isInteger(note) || note < 0 || note > 127) return;
    const source = String(sourceKey ?? `${slot}:${note}`);
    const key = source.startsWith('input:') ? source : `input:${source}`;
    const prior = this.inputNotes.get(key);
    if (prior) {
      this.looper?.noteOff(key);
      if (prior.internal) this.audio.noteOff(prior.notes[0],prior.slot,key);
      this.inputNotes.delete(key);
    }
    if (this.running && velocity > 0 && this.allowsNote(slot,note)) {
      const internal = !silentSource(this.getPlayers()[slot]);
      this.inputNotes.set(key,{slot,key,notes:[note],velocity,internal,harmonyOrder:++this.clock});
      this.looper?.noteOn(key,{slot,notes:[note],velocity});
      if (internal) this.audio.noteOn(note,velocity,slot,key,padSoundFor(this.getPlayers()[slot]));
    }
    if (prior && prior.slot !== slot) this._syncChord(prior.slot,false,'live',true);
    this._syncChord(slot,this.running && velocity > 0,'midi');
    if (this.sequenceTransport?.hasTransition?.(slot)) this.delayedInputs.set(slot,key);
  }

  clearInputNotes(prefix = 'input:', {immediate = true} = {}) {
    if (typeof prefix !== 'string' || !prefix.startsWith('input:')) return;
    const slots = new Set();
    // After the last key-up there may be a pending release but no physical
    // keys in inputNotes. A disconnect or CC120 must still close that gate.
    for (const [slot,key] of this.delayedInputs) if (key.startsWith(prefix)) slots.add(slot);
    for (const [key,record] of this.inputNotes) {
      if (!key.startsWith(prefix)) continue;
      slots.add(record.slot);
      this.looper?.noteOff(key);
      if (record.internal) this.audio.noteOff(record.notes[0],record.slot,record.key);
      this.inputNotes.delete(key);
    }
    // CC123 respects the pedal and ordinary release envelopes. CC120 and
    // input disconnection also silence matching voices already held by sustain.
    if (immediate) this.audio.releasePrefix(prefix);
    for (const slot of slots) this._syncChord(slot,false,'live',true);
  }

  button(slot, index, down, value = 1, source = 'gamepad') {
    const p = this.getPlayers()[slot];
    const key = `p${slot}:${source}:${index}`;
    const mapping = p?.buttons[index];
    this.onButton(slot, index, down, source);
    if (!down) {
      this.downKeys.delete(key);
      const active = this.active.get(key);
      if (active?.mode === 'hold') this._release(key);
      const control = this.controlButtons.get(key);
      if (control?.mode !== 'toggle' && control) this._releaseButtonControl(key);
      return;
    }
    // A held key is not another hit. Toggle mode also needs a real release before its next press.
    if (this.downKeys.has(key)) return;
    this.downKeys.add(key);
    if (!p || !this.running || !mapping || mapping.type === 'off') return;
    if (mapping.type === 'control') {
      const action = actionFor(mapping.action);
      if (action === 'panic') { this.stopPlayer(slot,true); return; }
      const controlSource = `button:${source}:${index}`;
      if (action === 'pitchReset') { this.control(slot, 'pitch', 0, controlSource, source); return; }
      if (mapping.mode === 'toggle' && this.controlButtons.has(key)) { this._releaseButtonControl(key); return; }
      const owner = this.control(slot, action, action === 'sustain' ? true : 1, controlSource, source);
      if (owner) this.controlButtons.set(key, { slot, index, source, owner, action, mode: mapping.mode || 'hold' });
      return;
    }
    const mode = mapping.type === 'drum' ? 'oneshot' : mapping.mode || 'hold';
    // A filtered pad cannot take over a latch. Leave the current owner
    // and its followers together so tapping the original pad still stops it.
    const next=mapping.type==='chord' && mode==='toggle'
      ? (mapping.notes || []).filter(n=>this.allowsNote(slot,n)) : null;
    if (next && !next.length) return;
    this.mutedDrums.delete(slot);
    let ties;
    if (next) {
      let sameChordPad = false;
      for (const [owner, record] of this.active) {
        if (record.slot !== slot || !record.isChord || record.mode !== 'toggle') continue;
        sameChordPad ||= record.index === index;
        if (!sameChordPad && !p.transition?.retriggerCommon && record.sound===mapping.sound &&
            inputPrefix(owner)===inputPrefix(key) &&
            record.internal===(!silentSource(p) && this.canInternal(p)) &&
            record.midi===(!silentSource(p) && this.canMidi(p)) &&
            record.target===this.target(p) && record.output===p.midiOutput && record.channel===midiMainChannel(p)) {
          const melody=midiTuningMode(p)==='melody';
          ties=new Set(record.notes.filter(n=>next.includes(n) &&
            (!melody || (n===Math.max(...record.notes))===(n===Math.max(...next)))));
        }
        this._release(owner, false, ties);
      }
      if (sameChordPad) {
        if (this.latchedPads.get(slot)?.index===index) {this.latchedPads.delete(slot);this.onSourceLatch?.(slot);}
        this._syncChord(slot,false,'live',true);return;
      }
    } else if (mode === 'toggle' && this.active.has(key)) {
      if (this.latchedPads.get(slot)?.index===index) {this.latchedPads.delete(slot);this.onSourceLatch?.(slot);}
      this._release(key,false);this._syncChord(slot,false,'live',true);return;
    }
    this._release(key);
    const vel = clamp(Math.round((p.velocity ?? 100) * (index === 6 || index === 7 ? Math.max(.4, value) : 1)), 1, 127);
    const notes = [...new Set((mapping.type === 'chord' ? mapping.notes || [] : [mapping.note]).filter(note => Number.isFinite(note) && note >= 0 && note <= 127))];
    if (!notes.length) return;
    const gesture={slot,notes,velocity:vel,isChord:mapping.type==='chord',drum:mapping.type==='drum' ? mapping.drum : null};
    if (mapping.sound) gesture.sound=mapping.sound;
    if (gesture.drum) this.looper?.drum(gesture);
    else this.looper?.noteOn(key,gesture);
    this._startGesture(key,gesture,mode,index,ties);
  }

  // Timed song notes have their own owner. A physical hit on the same pad,
  // the user's latch mode and the performance looper remain independent.
  songButton(slot, index, down, stopping = true) {
    const key = `p${slot}:song:${index}`;
    // A step transition releases the old dry notes but must never send
    // an empty chord to followers before the next attack in this same tick.
    this._release(key,false);
    if (!down && stopping) this._syncChord(slot,false,'live',true);
    this.onButton(slot,index,down,'song');
    if (!down || !this.running) return;
    const player = this.getPlayers()[slot], mapping = player?.buttons[index];
    if (!['chord','note'].includes(mapping?.type)) return this._syncChord(slot,false,'live',true);
    const isChord = mapping.type === 'chord';
    this._startGesture(key,{
      slot, notes:isChord ? mapping.notes : [mapping.note], isChord,
      velocity:player.velocity, sound:mapping.sound
    },'song',null);
    // A full note-range rejection is a rest, not a held previous chord.
    if (!this.active.has(key)) this._syncChord(slot,false,'live',true);
  }

  // A free-play set owns its captured notes, even if the original button is
  // reassigned. Never feed the result back into either recorder or pad latch.
  customSetChord(slot, chord, continuing = false) {
    const player = this.getPlayers()[slot], key = `p${slot}:custom-set`;
    this._release(key, false);
    if (this.running && player?.role === 'pads' && chord) {
      this._startGesture(key,{
        slot, notes:chord.notes, isChord:chord.notes.length>1,
        velocity:player.velocity, sound:chord.sound
      },'song',null);
      if (this.active.has(key)) return true;
    }
    // A new step will update harmony directly. Avoid an empty chord between
    // steps that could restart the drums and arpeggiator on every attack.
    if (!continuing) this._syncChord(slot,false,'live',true);
    return false;
  }

  // A recorded gesture retains its fractional pitches but uses its player's
  // current route. Loop owners never enter the capture path a second time.
  replayGesture(owner, gesture) {
    if (!this.running || !this.getPlayers()[gesture.slot]) return;
    if (gesture.sustain) {
      this.control(gesture.slot,'sustain',true,owner,'loop');
      return;
    }
    const key=`p${gesture.slot}:loop:${owner}`;
    this._release(key);
    this._startGesture(key,gesture,gesture.drum ? 'oneshot' : 'loop',null);
  }
  releaseLoopGesture(owner, gesture) {
    if (gesture.sustain) this.control(gesture.slot,'sustain',false,owner,'loop');
    else this._release(`p${gesture.slot}:loop:${owner}`);
  }
  releaseLoopVoices() {
    for (const player of this.getPlayers()) {
      const prefix=`p${player.id}:loop:`;
      for (const key of this.active.keys()) if (key.startsWith(prefix)) this._release(key);
      this.audio.releasePrefix(prefix);
      this.midi.releasePrefix(prefix);
    }
    this.loopDrumLocks.clear();
    this.sequenceTransport?.setGridEnabled(this.anyDrumGateOpen());
    this.onDrumGate?.();
  }

  _startGesture(key,gesture,mode,index,ties) {
    const {slot,velocity,isChord=false,drum}=gesture, p=this.getPlayers()[slot];
    const notes=drum ? gesture.notes : gesture.notes.filter(note=>this.allowsNote(slot,note));
    if (!notes.length) return;
    const sourceOnly=!drum && silentSource(p);
    const tuningMode=midiTuningMode(p), advanced=tuningMode==='mpe' || tuningMode==='melody';
    // All physical drum pads use GM channel 10, including mixed Custom-mode pads.
    const channel=drum?10:midiMainChannel(p);
    const melodyNote=!drum && tuningMode==='melody'?Math.max(...notes):null;
    const record={slot,index,key,mode,notes,velocity,sound:gesture.sound,target:this.target(p),output:p.midiOutput,channel,
      internal:!sourceOnly && this.canInternal(p),midi:!sourceOnly && this.canMidi(p),drum:Boolean(drum),timer:null,
      capture:index!==null && !drum, harmonyOrder:drum ? 0 : ++this.clock,isChord};
    const firstLatch=mode==='toggle' && !this.isPadLatched(slot,index);
    this.active.set(key,record);
    let unlatching=false;
    if (Number.isInteger(index) && !drum && p.chordPadLatch) {
      if (this.latchedPads.get(slot)?.index===index) {this.latchedPads.delete(slot);unlatching=true;}
      else this.latchedPads.set(slot,record);
      this.onSourceLatch?.(slot);
    }
    if (firstLatch) this.onPadLatch(slot,index,true);
    const tone=padSoundFor(this.getPlayers()[record.target],isChord,record.sound);
    for (const note of notes) {
      if(ties?.has(note)) continue;
      const owner=voiceKey(record,note);
      if (record.midi && (melodyNote===null || note===melodyNote)) {
        if(drum)this.midi.noteOn(p.midiOutput,channel,note,velocity,owner);
        else this.sendPitch(p,note,velocity,owner);
      }
      if (record.internal && !drum) this.audio.noteOn(note,velocity,record.target,owner,tone);
    }
    if (drum) this.onRhythm('drum',notes[0],velocity,slot);
    else if (!sourceOnly && p.padPreset === 'bass') this.onRhythm('bass',notes[0],velocity,slot);
    if (record.internal && drum) this.audio.playDrum(drum,velocity,record.target,`${key}:drum`);
    if (!sourceOnly) this.onEvent({slot,kind:'note',notes,velocity,midi:record.midi,internal:record.internal,channel});
    if (!drum) this._syncChord(slot,true,mode==='loop' ? 'loop' : 'live',unlatching || mode==='loop' || mode==='song');
    if (record.capture) this.onPadStrike?.(slot,index,notes);
    if (mode==='oneshot') record.timer=performanceTimers.setTimeout(()=>{
      if (this.active.get(key)===record) this._release(key);
    },drum ? 90 : 300);
  }
  /** A logical pad stays lit while any of its input sources owns a toggled note or chord. */
  isPadLatched(slot, index) {
    for (const record of this.active.values()) {
      if (record.slot === slot && record.index === index && record.mode === 'toggle') return true;
    }
    return false;
  }
  _release(key, updateChord = true, ties) {
    const r = this.active.get(key); if (!r) return;
    performanceTimers.clearTimeout(r.timer);
    for (const note of r.notes) {
      if(ties?.has(note)) continue;
      const owner=voiceKey(r,note);
      if (r.midi) this.midi.noteOff(r.output,r.channel,note,owner);
      if (r.internal && !r.drum) this.audio.noteOff(note,r.target,owner);
    }
    this.active.delete(key);
    if (r.capture) this.looper?.noteOff(key);
    if (updateChord && r.harmonyOrder) this._syncChord(r.slot,false,'live',r.mode==='loop');
    if (r.mode === 'toggle' && !this.isPadLatched(r.slot, r.index)) this.onPadLatch(r.slot, r.index, false);
  }
  control(slot, action, value, source = 'manual', inputSource = 'manual') {
    const midiAction = action;
    action = actionFor(action);
    const p = this.getPlayers()[slot]; if (!p || action === 'off') return;
    const owner = `p${slot}:control:${source}:${action}`;
    // An explicitly assigned CC64 axis retains its continuous travel on external
    // half-damper instruments. The local synth and pedal indicator use the MIDI midpoint.
    const partialPedal = midiAction === 'cc:64' && clamp(value, 0, 1) > 0;
    if (action === 'sustain' && !pedalDown(value) && !partialPedal) {
      // An up event relinquishes this owner's original route, even if routing or
      // playback changed before pointer-up/physical release arrived.
      this._releaseControl(owner);
      this._syncPedals(source);
      return;
    }
    if (!this.running) return;
    const val = action === 'sustain' ? pedalDown(value) : clamp(value, action === 'pitch' ? -1 : 0, 1);
    const target = this.target(p);
    const receiver=midiControlTarget(p,this.getPlayers());
    const channel=midiMainChannel(receiver), midiMode=midiTuningMode(receiver);
    const sendMidi=this.canMidi(p) && (midiMode!=='mpe' || midiMembers(receiver,this.getPlayers()).length>0);
    const route = { slot, target, action, value: val, source, inputSource, order: ++this.clock, internal: this.canInternal(p), midi: sendMidi, output: p.midiOutput, channel, midiMode };
    const old = this.controlRoutes.get(owner);
    if (old && (old.target !== target || old.internal !== route.internal || old.midi !== route.midi || old.output !== route.output || old.channel !== route.channel || old.midiMode !== midiMode)) this._releaseControl(owner);
    if (action==='sustain' && inputSource!=='loop' && val!==Boolean(this.controlRoutes.get(owner)?.value)) {
      if (val) this.looper?.noteOn(owner,{slot,sustain:true});
      else this.looper?.noteOff(owner);
    }
    // Reserve tuning room for every voice, including whole notes in a mixed
    // chord. Keep the same travel until the wheel returns to center.
    let localValue = val, midiValue = partialPedal ? clamp(value, 0, 1) : val;
    if (action === 'pitch' && sendMidi && val) {
      if (midiMode === 'voices') {
        route.wheelScale = this.controlRoutes.get(owner)?.wheelScale ??
          (hasTunedPads(receiver) || this.midi.hasTunedVoices?.(p.midiOutput,channel) ? TUNED_WHEEL_SCALE : 1);
        localValue = midiValue = val * route.wheelScale;
      } else if (midiMode === 'melody') {
        // MelodyMidi scales the MIDI wheel itself before adding the note's tuning.
        localValue = val * TUNED_WHEEL_SCALE;
      }
    }
    this.controlRoutes.set(owner, route);
    if (this.canInternal(p)) {
      if (action === 'sustain' && !val) this.localControls.delete(owner);
      else this.localControls.set(owner, { target, action, value: localValue, order: route.order });
      this._applyLocal(target, action);
    }
    if (sendMidi) this.midi.control(p.midiOutput, channel, midiAction, midiValue, owner,midiMode);
    if (action === 'sustain') this._syncPedals(source);
    else this.onControl(slot, action, val, source);
    this.onEvent({ slot, kind: 'control', action, value: val, channel, midi: sendMidi, internal: this.canInternal(p) });
    return owner;
  }
  _releaseControl(owner, pendingLocal) {
    const old = this.controlRoutes.get(owner);
    const local = this.localControls.get(owner);
    if (old?.action==='sustain' && old.inputSource!=='loop') this.looper?.noteOff(owner);
    this.localControls.delete(owner); this.controlRoutes.delete(owner);
    if (local && pendingLocal) pendingLocal.set(`${local.target}:${local.action}`, local);
    else if (local) this._applyLocal(local.target, local.action);
    if (old?.midi) this.midi.releaseOwner(owner);
  }
  _releaseButtonControl(key) {
    const control = this.controlButtons.get(key); if (!control) return;
    this._releaseControl(control.owner);
    this.controlButtons.delete(key); this.toggles.delete(key);
    if (control.action === 'sustain') this._syncPedals(`button:${control.source}`);
    else this.onControl(control.slot, control.action, neutral(control.action), `button:${control.source}`);
  }
  /** Physical pedals, screen holds and the screen latch own CC64 independently. */
  setPedal(slot, down, source = 'screen') {
    if (typeof source !== 'string' || !source) return false;
    return Boolean(this.control(slot, 'sustain', down, `pedal:hold:${source}`, 'screen-pedal-hold'));
  }
  setPedalLatch(slot, enabled) {
    return Boolean(this.control(slot, 'sustain', enabled, 'pedal:latch', 'screen-pedal-latch'));
  }
  togglePedalLatch(slot) {
    return this.setPedalLatch(slot, !this.pedalState(slot).latched);
  }
  pedalState(slot) {
    const p = this.getPlayers()[slot];
    const state = idlePedal();
    if (!p) return state;
    const target = this.target(p);
    if (this.canInternal(p)) {
      for (const claim of this.localControls.values()) {
        if (claim.target === target && claim.action === 'sustain' && claim.value) { state.active = true; break; }
      }
    }
    const watchesMidi = this.canMidi(p), channel=midiMainChannel(midiControlTarget(p,this.getPlayers()));
    // A port can disappear while a local pedal stays down. Prefer the actual last
    // delivered CC64 state when the MIDI backend exposes it.
    const delivered = watchesMidi && typeof this.midi.sustainActive === 'function'
      ? this.midi.sustainActive(p.midiOutput, channel) : null;
    if (delivered) state.active = true;
    for (const route of this.controlRoutes.values()) {
      if (route.action !== 'sustain' || !route.value) continue;
      if (route.slot === slot) {
        if (route.inputSource === 'screen-pedal-hold') state.held = true;
        if (route.inputSource === 'screen-pedal-latch') state.latched = true;
      }
      if (watchesMidi && delivered === null && route.midi && route.output === p.midiOutput && route.channel === channel) state.active = true;
    }
    return state;
  }
  refreshPedals() { this._syncPedals('midi-state'); }
  _syncPedals(source) {
    for (let slot = 0; slot < this.getPlayers().length; slot++) {
      const state = this.pedalState(slot), prior = this.reportedPedals[slot];
      if (prior.active === state.active && prior.held === state.held && prior.latched === state.latched) continue;
      this.reportedPedals[slot] = state;
      this.onControl(slot, 'sustain', state.active, source);
      this.onPedal(slot, {...state});
    }
  }
  _applyLocal(target, action) {
    const claims = [...this.localControls.values()].filter(c => c.target === target && c.action === action).sort((a,b) => b.order - a.order);
    const value = action === 'sustain' ? claims.some(c => c.value) : (claims[0]?.value ?? neutral(action));
    this.audio.setControl(target, action, value);
  }
  // External local sources (for example a MIDI keyboard) share the same control arbitration
  // as gamepads. The caller supplies a stable source owner; actions are keyed independently.
  // This method never forwards a MIDI message.
  localControl(owner, target, action, value) {
    action = actionFor(action);
    if (!this.running || typeof owner !== 'string' || !owner || !Number.isInteger(target) || target < 0 || target > 3 || !localActions.has(action)) return;
    const key = `local:${owner}:${action}`;
    const old = this.localControls.get(key);
    if (action === 'sustain' && !pedalDown(value)) {
      this.looper?.noteOff(key);
      if (old) { this.localControls.delete(key); this._applyLocal(old.target, action); }
      this._syncPedals('midi-input');
      return;
    }
    if (old && old.target !== target) {
      this.localControls.delete(key);
      this._applyLocal(old.target, old.action);
    }
    const val = action === 'sustain' ? Boolean(value) : clamp(value, action === 'pitch' ? -1 : 0, 1);
    if (action==='sustain' && (!old || old.target!==target)) this.looper?.noteOn(key,{slot:target,sustain:true});
    this.localControls.set(key, { target, action, value: val, order: ++this.clock, externalOwner: owner });
    this._applyLocal(target, action);
    if (action === 'sustain') this._syncPedals('midi-input');
    return key;
  }
  // Prefix matching applies only to external local owners, never player/helper claims.
  releaseLocalOwner(prefix = 'midi-input:') {
    if (typeof prefix !== 'string') return;
    const dirty = new Map();
    for (const [key, claim] of this.localControls) if (claim.externalOwner?.startsWith(prefix)) {
      this.localControls.delete(key);
      if (claim.action==='sustain') this.looper?.noteOff(key);
      dirty.set(`${claim.target}:${claim.action}`, claim);
    }
    for (const { target, action } of dirty.values()) this._applyLocal(target, action);
    this._syncPedals('input-release');
  }
  axis(slot, axis, raw) {
    const p = this.getPlayers()[slot], mapping = p?.axes[axis];
    if (!p || !mapping || mapping.action === 'off' || !this.running) return;
    const trigger = axis === 'lt' || axis === 'rt';
    const physical = clamp(raw, trigger ? 0 : -1, 1);
    const centered = physical === 0;
    // Sensitivity changes the response between neutral and maximum travel. Even a
    // light setting can reach full bend, fully open a filter, or engage a pedal.
    const sensitivity = Number.isFinite(mapping.sensitivity) ? clamp(mapping.sensitivity, 0.25, 2) : 1;
    const input = Math.sign(physical) * Math.pow(Math.abs(physical), 1 / sensitivity);
    if (mapping.mode === 'keep' && centered) return;
    const base = Number(neutral(actionFor(mapping.action)));
    let value;
    if (mapping.action === 'pitch') value = centered ? 0 : (mapping.invert ? -input : input);
    else if (trigger) {
      // Inverting swaps the released and fully squeezed CC values. A reversed
      // expression pedal opens as it is squeezed, without a jump at either end.
      const far = base >= .5 ? 0 : 1;
      const rest = mapping.invert ? far : base;
      const end = mapping.invert ? base : far;
      value = rest + (end - rest) * input;
    } else {
      // A centered stick is musically neutral: no vibrato/bend, full expression/volume.
      // Each half travels toward its corresponding endpoint. Inversion swaps the halves.
      const signed = mapping.invert ? -input : input;
      value = base + (signed < 0 ? signed * base : signed * (1 - base));
    }
    const key = `${slot}:${axis}`;
    // At most one message per quantized MIDI value, even on high-rate gamepads.
    const quantized = mapping.action === 'pitch' ? Math.round(8192 + value * (value < 0 ? 8192 : 8191)) : Math.round(value * 127);
    const signature = `${mapping.action}:${mapping.mode}:${mapping.invert}:${sensitivity}:${this.target(p)}:${p.output}:${p.midiOutput}:${midiMainChannel(midiControlTarget(p,this.getPlayers()))}:${p.worldBank?.midi}:${quantized}:${centered}`;
    if (this.axisLast.get(key) === signature) return;
    this.axisLast.set(key, signature);
    // An analog sustain assignment transmits its full CC64 travel to the DAW. The
    // local synth uses the MIDI switch threshold; physical button pedals stay binary.
    const outbound = mapping.action === 'sustain' ? 'cc:64' : mapping.action;
    this.control(slot, outbound, value, axis, 'gamepad');
    return value;
  }
  /** Initialize only inverted spring CCs. Ordinary presets need no messages on Start. */
  primeTriggerRests(slot, isResting) {
    const applied = {};
    if (!this.running) return applied;
    for (const id of ['lt', 'rt']) {
      const mapping = this.getPlayers()[slot]?.axes[id];
      if (!mapping?.invert || mapping.mode !== 'spring' || ['off', 'pitch'].includes(mapping.action) || !isResting(id)) continue;
      const value = this.axis(slot, id, 0);
      if (value !== undefined) applied[id] = value;
    }
    return applied;
  }
  localTest(slot, note, down, token = 'test') {
    const key = `p${slot}:test:${token}:${note}`;
    if (!down) { this._release(key); return; }
    const p = this.getPlayers()[slot];
    if (!p || !this.running || this.active.has(key) || !Number.isInteger(note) || !this.allowsNote(slot,note)) return;
    const target = this.target(p);
    const internal = !silentSource(p);
    this.active.set(key, { slot, key, mode: 'hold', notes: [note], target, internal, midi: false, drum: false, timer: null, capture:true, harmonyOrder: ++this.clock });
    this.looper?.noteOn(key,{slot,notes:[note],velocity:92});
    if (internal) this.audio.noteOn(note, 92, target, `${key}:n${note}`,padSoundFor(this.getPlayers()[target]));
    this._syncChord(slot,true);
  }
  releaseBindings(slot, indices, {keepHeld = false,continuing = false} = {}) {
    if (indices.includes(this.latchedPads.get(slot)?.index)) {this.latchedPads.delete(slot);this.onSourceLatch?.(slot);}
    for (const [key, record] of this.active) {
      if (keepHeld && record.mode === 'hold') continue;
      if (record.slot === slot && indices.includes(record.index)) this._release(key, false);
    }
    for (const [key, control] of this.controlButtons) {
      if (control.slot === slot && indices.includes(control.index)) this._releaseButtonControl(key);
    }
    if(!continuing)this._syncChord(slot,false,'live',!keepHeld);
  }
  releaseHands() {
    const slots = new Set();
    for (const [key, record] of this.active) if (!key.includes(':gamepad:') && record.mode === 'hold') {
      this._release(key, false); slots.add(record.slot);
    }
    for (const slot of slots) this._syncChord(slot);
    for (const [key, control] of this.controlButtons) if (control.source !== 'gamepad' && control.mode !== 'toggle') this._releaseButtonControl(key);
    for (const key of this.downKeys) if (!key.includes(':gamepad:')) this.downKeys.delete(key);
    for (const [owner, route] of this.controlRoutes) {
      if (route.inputSource === 'screen-pedal-hold') this._releaseControl(owner);
    }
    this._syncPedals('input-release');
  }
  // A gap in this physical controller's samples invalidates its held state, except for explicitly latched
  // musical notes during a hidden-tab sampling gap. Other input sources may still use the same player.
  releaseGamepad(slot, {keepLatchedNotes=false}={}) {
    if (!Number.isInteger(slot) || slot < 0 || slot >= 4) return;
    const prefix = `p${slot}:gamepad:`;
    if (!keepLatchedNotes && this.latchedPads.get(slot)?.key.startsWith(prefix)) {
      this.latchedPads.delete(slot);this.onSourceLatch?.(slot);
    }
    for (const [key,record] of this.active) if (key.startsWith(prefix) && !(keepLatchedNotes && record.mode==='toggle')) this._release(key,false);
    this._syncChord(slot,false,'live',!keepLatchedNotes);
    for (const key of this.downKeys) if (key.startsWith(prefix)) this.downKeys.delete(key);
    for (const key of this.toggles.keys()) if (key.startsWith(prefix)) this.toggles.delete(key);
    for (const key of this.controlButtons.keys()) if (key.startsWith(prefix)) this.controlButtons.delete(key);
    // Axis owners and button owners have different routing keys. Ownership is
    // recorded when the control arrives, independently of later mapping changes.
    const routes = [...this.controlRoutes].filter(([, route]) => route.slot === slot && route.inputSource === 'gamepad');
    const pendingLocal = new Map();
    // Remove older claims first so a stale axis value cannot briefly regain control
    // between two releases. Set each affected local parameter once, after all removals.
    routes.sort(([, first], [, second]) => first.order - second.order);
    for (const [owner] of routes) this._releaseControl(owner, pendingLocal);
    for (const { target, action } of pendingLocal.values()) this._applyLocal(target, action);
    if (!keepLatchedNotes) {
      this.midi.releasePrefix(prefix);
      this.audio.releasePrefix(prefix);
    }
    for (const key of this.axisLast.keys()) if (key.startsWith(`${slot}:`)) this.axisLast.delete(key);
    this._syncPedals('gamepad-release');
    this.onEvent({slot, kind: 'release', source: 'gamepad'});
  }
  stopPlayer(slot, waitForChord = false) {
    this.latchedPads.delete(slot);this.onSourceLatch?.(slot);
    this.clearDrumLock(slot);this.resetDrumSource(slot);
    if (waitForChord) {
      this.mutedDrums.add(slot);
      for (const lane of [4+slot*2,5+slot*2]) this.sequenceTransport?.muteUntilNextChord(lane);
    }
    if (waitForChord) this.sequenceTransport?.muteUntilNextChord(slot);
    else this.sequenceTransport?.stopSlot(slot);
    for (const [key,record] of this.sequenceNotes) if (record.slot === slot) this._releaseSequence(key);
    for (const [key, record] of this.active) if (record.slot === slot) this._release(key,false);
    this._syncChord(slot,false,'live',true);
    for (const key of this.toggles.keys()) if (key.startsWith(`p${slot}:`)) this.toggles.delete(key);
    for (const key of this.downKeys) if (key.startsWith(`p${slot}:`)) this.downKeys.delete(key);
    for (const [key, control] of this.controlButtons) if (control.slot === slot) this.controlButtons.delete(key);
    this.midi.releasePrefix(`p${slot}:`);
    const dirty = [];
    for (const [owner, claim] of this.localControls) if (owner.startsWith(`p${slot}:`)) { dirty.push(claim); this.localControls.delete(owner); }
    for (const [owner,route] of this.controlRoutes) if (owner.startsWith(`p${slot}:`)) {
      if (route.action==='sustain' && route.inputSource!=='loop') this.looper?.noteOff(owner);
      this.controlRoutes.delete(owner);
    }
    // The sound bus can also contain a keyboard or another helper's test notes.
    // Stop only this source's voices, including already-released sustained notes.
    this.audio.releasePrefix(`p${slot}:`);
    for (const { target, action } of dirty) this._applyLocal(target, action);
    for (const key of this.axisLast.keys()) if (key.startsWith(`${slot}:`)) this.axisLast.delete(key);
    this.sequenceTransport?.setGridEnabled?.(this.anyDrumGateOpen());this.onDrumGate?.();
    this._syncPedals('player-release');
    this.onEvent({ slot, kind: 'release' });
  }
  panic() {
    this.latchedPads.clear();this.onSourceLatch?.();
    this.mutedDrums=new Set([0,1,2,3]);this.drumLocks.clear();this.loopDrumLocks.clear();
    this.sequenceTransport?.stop();
    for (const key of this.sequenceNotes.keys()) this._releaseSequence(key);
    for (const key of [...this.active.keys()]) this._release(key,false);
    for (const key of this.inputNotes.keys()) this.looper?.noteOff(key);
    this.inputNotes.clear();this.delayedInputs.clear();
    this.sourceChords = [[], [], [], []];
    this.toggles.clear(); this.localControls.clear(); this.controlRoutes.clear(); this.controlButtons.clear(); this.downKeys.clear(); this.axisLast.clear();
    this.audio.panic(); this.midi.panic(); this._syncPedals('panic');
    this.sequenceTransport?.setGridEnabled?.(false);this.onDrumGate?.();
    if (this.running) this.sequenceTransport?.start();
  }
}
