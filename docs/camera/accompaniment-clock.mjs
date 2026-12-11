// SPDX-License-Identifier: AGPL-3.0-or-later
import {MeterClock,STRIDE,EPSILON,transitionSettings} from './meter-clock.99b13c45041cd18f1176ae1427871b983fe142b2.mjs';
export {transitionSettings};
/** One musical clock for four independently routed, chord-following accompaniment parts. */
export const SEQUENCE_PATTERNS = Object.freeze({
  bass: Object.freeze(['root', 'octave', 'groove', 'arp', 'disco', 'dub']),
  synth: Object.freeze(['up', 'down', 'updown', 'pulse', 'house', 'synthwave']),
});

const ACCENTS = [110, 86, 98, 90, 106, 84, 100, 91];
// Each non-rest number selects an actual chord tone; a short chord repeats its
// nearest available degree. The octave token always refers to the played root.
const BASS_RHYTHMS = {
  groove: {tones:[0,null,0,2,null,0,'octave',1], velocities:[118,0,82,101,0,100,112,87]},
  disco: {tones:[0,'octave',0,'octave',0,'octave',null,2], velocities:[117,88,106,93,115,89,0,101]},
  dub: {tones:[0,null,null,null,2,null,null,1,0,null,null,null,null,2,null,null],
    velocities:[119,0,0,0,85,0,0,82,111,0,0,0,0,87,0,0]},
};
const HOUSE = [0,92,0,105,0,88,0,111];
const WAVE = [0,2,1,'octave',0,3,2,'octave'];
const PULSE = [1, 0, .82, .91, 1, 0, .94, 0];
const FIXED_CHORD = Object.freeze([60, 64, 67]);
const SLOT_COUNT = 4;
const validSlot = slot => Number.isInteger(slot) && slot >= 0 && slot < SLOT_COUNT;
const bound = (value, low, high) => Math.min(high, Math.max(low, value));

function configFor(slot, raw, previous = {}) {
  const part = ['bass','synth'].includes(raw.part) ? raw.part : (previous.part || 'bass');
  const patterns = SEQUENCE_PATTERNS[part];
  const pattern = raw.pattern ?? (part === previous.part ? previous.pattern : null);
  return {
    enabled: typeof raw.enabled === 'boolean' ? raw.enabled : (previous.enabled ?? false),
    part,
    pattern: patterns.includes(pattern) ? pattern : patterns[0],
    rate: Object.hasOwn(STRIDE, raw.rate) ? raw.rate : (previous.rate || '1/8'),
    gate: Number.isFinite(raw.gate) ? bound(raw.gate, .1, .95) : (previous.gate ?? .72),
    follow: typeof raw.follow === 'boolean' ? raw.follow : (previous.follow ?? true),
    source: validSlot(raw.source) ? raw.source : (previous.source ?? slot),
  };
}

function snapshot(values) {
  const notes = Array.isArray(values) ? values.filter(n => Number.isFinite(n) && n >= 0 && n <= 127) : [];
  return [...new Set(notes)];
}

function ascendingThenDescending(tones, step) {
  if (tones.length === 1) return tones[0];
  const period = 2 * (tones.length - 1);
  const phase = step % period;
  return tones[phase < tones.length ? phase : period - phase];
}

function voiceStep(config, chord, step) {
  const beat = step % 8;
  let velocity = ACCENTS[beat];
  let notes;
  if (config.part === 'bass') {
    // The first played note supplies the bass root, even when it is not the
    // lowest note in the voicing. Fold its pitch class into C2–B2 (MIDI 36–47).
    const root = chord[0], lowRoot = 36 + root % 12;
    const intervals = [...new Set(chord.map(note => ((note - root) % 12 + 12) % 12))].sort((a,b) => a-b);
    const tones = intervals.map(interval => lowRoot + interval);
    let bass = lowRoot;
    if (config.pattern === 'octave') bass += 12 * (step % 2);
    if (config.pattern === 'arp') bass = ascendingThenDescending(tones, step);
    const rhythm = BASS_RHYTHMS[config.pattern];
    if (rhythm) {
      const position = step % rhythm.tones.length;
      const tone = rhythm.tones[position];
      if (tone === null) return {notes:[], velocity:0};
      bass = tone === 'octave' ? lowRoot + 12 : tones[Math.min(tone, tones.length - 1)];
      velocity = rhythm.velocities[position];
    }
    notes = [bass];
  } else {
    // Preserve the actual keyboard/pad voicing, including octaves, sevenths,
    // altered fifths and inversions. The oscillator and MIDI port share it.
    const tones = [...chord].sort((a,b) => a-b);
    if (config.pattern === 'pulse') {
      if (!PULSE[beat]) return {notes:[], velocity:0};
      notes = tones;
      velocity = Math.round(velocity * PULSE[beat]);
    } else if (config.pattern === 'house') {
      if (!HOUSE[beat]) return {notes:[], velocity:0};
      notes = tones; velocity = HOUSE[beat];
    } else if (config.pattern === 'synthwave') {
      const tone = WAVE[beat], root = chord[0];
      // At the top of the MIDI range, fold the octave back to the original
      // pitch. Clamping e.g. C9+12 to 127 would change its note name to G.
      const upperRoot = root <= 115 ? root + 12 : root;
      notes = [tone === 'octave' ? upperRoot : tones[Math.min(tone, tones.length - 1)]];
    } else if (config.pattern === 'down') notes = [tones[tones.length - 1 - step % tones.length]];
    else if (config.pattern === 'updown') notes = [ascendingThenDescending(tones, step)];
    else notes = [tones[step % tones.length]];
  }
  return {notes, velocity};
}

export class Sequencer extends MeterClock {
  constructor({
    onNoteOn = () => {}, onNoteOff = () => {}, onVoicesChanged = () => {}, onStep = () => {}, onBeat = () => {}, onGrid = () => {}, slotCount = SLOT_COUNT, meter,
    clock = () => globalThis.performance.now(), withTime = (_time,run)=>run(),
    setTimer = (fn, ms) => setTimeout(fn, ms), clearTimer = timer => clearTimeout(timer),
  } = {}) {
    super(meter);
    this.onVoicesChanged = onVoicesChanged;
    this.pendingInputChords = new Map();
    this.onNoteOn = onNoteOn; this.onNoteOff = onNoteOff; this.onStep = onStep; this.onBeat = onBeat;
    this.loopClock = false; this.performanceLoop = null;
    this.withTime = withTime;
    this.scores = new Set(); this.pendingScores = new Set();
    this.onGrid = onGrid; this.gridEnabled = false; this.nextGridTick = 0; this.lastGridTick = null;
    this.clock = clock; this.setTimer = setTimer; this.clearTimer = clearTimer;
    this.running = false; this.bpm = 110;
    this.metronome = false; this.nextBeatTick = 0; this.lastBeatTick = null;
    this.origin = null; this.originTick = 0; this.pendingInputTime = null; this.timer = null; this.generation = 0; this.noteId = 0;
    this.chords = Array.from({length:SLOT_COUNT}, () => []);
    this.parts = Array.from({length:Number.isInteger(slotCount) ? bound(slotCount, SLOT_COUNT, 16) : SLOT_COUNT}, (_,slot) => ({
      slot, config:configFor(slot, {source:slot % SLOT_COUNT}), nextTick:0, lastTick:null, gateEnd:null, voices:[], step:-1, waitingForChord:false,
    }));
  }

  _chord(part) { return part.config.follow ? this.chords[part.config.source] : FIXED_CHORD; }
  _ready(part) { return part.config.enabled && !part.waitingForChord && this._chord(part).length > 0; }
  _tickMs() { return 60000 / this.bpm / 4; }
  _phase(time) { return this.origin === null ? 0 : this.originTick + (time - this.origin) / this._tickMs(); }
  _timeAt(tick) { return this.origin + (tick - this.originTick) * this._tickMs(); }

  // A song or custom set contributes its next chord to the very same wake
  // as the grid, arp and bass. Waiting for user-gesture audio unlock must not
  // spend part of the first chord. Each pad set owns its own cancellation.
  scoreClock(prepare = () => true) {
    let active = null;
    const cancel = () => {
      if (!active) return;
      const pending=this.pendingScores.delete(active);
      const scheduled = this.scores.delete(active);
      active = null;
      if((pending || scheduled) && this.running && !this.scores.size)this._pump();
    };
    const play = (next,stop) => {
      cancel();
      const score = active = {next,stop,tick:0};
      this.pendingScores.add(score);
      const start = ok => {
        if (!this.pendingScores.delete(score)) return;
        if (!ok || !this.running) { stop(); if(this.running)this._pump(); return; }
        // Joining a running rhythm on an arbitrary sixteenth would put a
        // quarter-rate bass and the first chord on different pulses.
        const position=this.positionTicks;
        const bar=Math.floor(position/this.barSteps)*this.barSteps;
        const pulse=this.gridEnabled || this.metronome ? 4 : 1;
        score.tick=bar+Math.min(this.barSteps,Math.ceil((position-bar-EPSILON)/pulse)*pulse);
        this.scores.add(score);
        this._pump();
      };
      let ready;
      try { ready = prepare(); }
      catch(error){ start(false); throw error; }
      if (ready?.then) ready.then(start,()=>start(false));
      else start(ready);
    };
    return {play,cancel};
  }
  _scoreSteps(phase) {
    if (!this.scores.size) return;
    this._committing = true;
    try {
      for (const score of this.scores) {
        // Read past wholly expired steps without sounding them or painting
        // intermediate pages. Bound the work after a very long suspension.
        for (let skipped=0; score.tick <= phase + EPSILON; skipped++) {
          const tick=score.tick, event=skipped<2048 ? score.next() : null;
          if (!event || !Number.isFinite(event.beats) || event.beats<=0) {
            this.withTime(this._timeAt(tick),score.stop);
            break;
          }
          score.tick += event.beats * 4;
          if (score.tick > phase + EPSILON) {
            this.playAtTick(tick,()=>this.withTime(this._timeAt(tick),event.play));
            break;
          }
        }
      }
    } finally { this._committing = false; }
  }

  /** Current bar step (legacy pattern position for standard 4/4) or -1 while waiting. */
  state(slot) {
    if (!Number.isInteger(slot) || !this.parts[slot]) return null;
    const part = this.parts[slot];
    return {...part.config, chord:part.waitingForChord ? [] : [...this._chord(part)], step:part.step, playing:part.voices.length > 0, waitingForChord:part.waitingForChord};
  }

  configure(slot, options = {}) {
    if (!Number.isInteger(slot) || !this.parts[slot] || !options || typeof options !== 'object') return false;
    const part = this.parts[slot], previous = part.config;
    const next = configFor(slot, options, previous);
    if (Object.keys(next).every(key => previous[key] === next[key])) return false;
    const gateOnly = Object.keys(next).every(key => key === 'gate' || previous[key] === next[key]);
    part.config = next;
    if (previous.enabled !== next.enabled || previous.source !== next.source || previous.follow !== next.follow) part.waitingForChord = false;
    if (gateOnly && part.gateEnd !== null) {
      part.gateEnd = part.lastTick + this._pulseLength(part,part.lastTick) * next.gate;
    } else if (!gateOnly) {
      this._silence(part, true);
      this._join(part);
    }
    this._pump();
    return true;
  }

  // MIDI carries each key separately. Settle a burst once per source before
  // its followers attack, while live monitoring, other players and drums continue.
  queueInputChord(sourceSlot, values, options) {
    if (!this.running || !validSlot(sourceSlot)) return;
    let batch = this.pendingInputChords.get(sourceSlot);
    if (!batch) {
      batch = {tick:this.positionTicks, retrigger:false};
      this.pendingInputChords.set(sourceSlot, batch);
      batch.timer = this.setTimer(() => {
        if (this.pendingInputChords.get(sourceSlot) !== batch) return;
        this.playAtTick(batch.tick, () => this.setChord(sourceSlot, batch.notes, {
          retrigger:batch.retrigger, keepMuted:!batch.retrigger,
        }));
      }, 4);
    }
    batch.notes = values;
    batch.retrigger ||= options.retrigger;
    this.setGridEnabled(options.gridEnabled);
  }

  /** Most recent manual chord on sourceSlot. An empty array immediately releases every follower. */
  setChord(sourceSlot, values, {retrigger = false, keepMuted = false, gridEnabled = this.gridEnabled, deferAttack = false} = {}) {
    if (!validSlot(sourceSlot)) return false;
    const batch = this.pendingInputChords.get(sourceSlot);
    if (batch) {
      this.clearTimer(batch.timer);
      this.pendingInputChords.delete(sourceSlot);
    }
    const next = snapshot(values), previous = this.chords[sourceSlot];
    const changed = next.length !== previous.length || next.some((n,i) => n !== previous[i]);
    const gridChanged = this._grid(gridEnabled);
    if (!batch && !gridChanged && !changed && !(retrigger && !keepMuted && next.length && this.parts.some(part => part.waitingForChord && part.config.source === sourceSlot))) return false;
    this.chords[sourceSlot] = next;
    for (const part of this.parts) {
      if (!part.config.enabled || part.config.source !== sourceSlot) continue;
      if (part.waitingForChord) {
        if (next.length && !keepMuted) { part.waitingForChord = false; this._join(part); }
        continue;
      }
      if (!part.config.follow || !changed) continue;
      if (!next.length) this._silence(part, true);
      else if (!previous.length) this._join(part);
      else this._releaseChangedNotes(part, next);
    }
    if (deferAttack && this.running && !this._committing) this._queueInputPump();
    else this._pump();
    return true;
  }
  // Apply key releases synchronously, then let the remainder of the incoming
  // MIDI chord arrive before attacking a scheduled bass, arpeggio or drum step.
  _queueInputPump() {
    if (this.pendingInputTime !== null) return;
    this._cancelTimer();
    this.pendingInputTime = this.clock();
    const generation = this.generation;
    this.timer = this.setTimer(() => {
      if (generation === this.generation) this._pump();
    }, 1);
  }
  clearChord(slot) { return this.setChord(slot, []); }
  stopSlot(slot) { return this.configure(slot, {enabled:false}); }
  /** Player-local panic releases this lane without disarming its preset or muting its source for others. */
  muteUntilNextChord(slot) {
    if (!Number.isInteger(slot) || !this.parts[slot]) return false;
    const part = this.parts[slot];
    if (!part.config.enabled || part.waitingForChord) return false;
    part.waitingForChord = true;
    this._silence(part, true); this._pump();
    return true;
  }
  /** Move the one pending gate/beat timer between window hosts without resetting the musical clock. */
  get positionTicks() { return this._phase(this.clock()); }
  // Loop events retain their musical timestamp even when a JS callback wakes a
  // few milliseconds late. _pump still checks wall time and skips expired gates.
  playAtTick(tick, play) {
    const previous=this.inputTick;
    this.inputTick=tick;
    try { play(); } finally { this.inputTick=previous; }
  }
  keepLoopClock(active) {
    if (this.loopClock === active) return;
    this.loopClock = active; this._pump();
  }
  refreshClock() {
    if (this.running) { this._pump(); this.performanceLoop?.refresh(); }
  }

  setGridEnabled(enabled) {
    if (!this._grid(enabled)) return false;
    this._pump(); return true;
  }
  _grid(enabled) {
    const next = Boolean(enabled);
    if (this.gridEnabled === next) return false;
    this.gridEnabled = next;
    this.nextGridTick = Math.ceil((this.inputTick ?? this._phase(this.pendingInputTime ?? this.clock())) - EPSILON);
    if (this.nextGridTick === this.lastGridTick) this.nextGridTick++;
    return true;
  }
  setBpm(value) {
    if (!Number.isFinite(value)) return false;
    const bpm = bound(value, 30, 300);
    if (bpm === this.bpm) return false;
    // A tempo edit preserves the current fractional step and rescales remaining gates.
    const now = this.clock();
    if (this.origin !== null) { this.originTick = this._phase(now); this.origin = now; }
    this.bpm = bpm; this._pump(); this.performanceLoop?.refresh(); return true;
  }

  start() {
    if (this.running) return;
    this.running = true;
    this._pump();
  }
  stop() {
    this._resetTransitions();
    this.running = false;
    for (const batch of this.pendingInputChords.values()) this.clearTimer(batch.timer);
    this.pendingInputChords.clear();
    this.performanceLoop?.stop(); this.performanceLoop?.resetInputs();
    for (const score of [...this.scores,...this.pendingScores]) score.stop();
    this.pendingScores.clear(); this.scores.clear();
    this._cancelTimer(); this.origin = null; this.originTick = 0;
    this.nextBeatTick = 0; this.lastBeatTick = null;
    this.chords = Array.from({length:SLOT_COUNT}, () => []);
    for (const part of this.parts) { this._silence(part, true); part.nextTick = 0; part.waitingForChord = false; }
  }
  panic() { this.stop(); }

  _silence(part, resetStep) {
    const voices = part.voices.splice(0);
    part.gateEnd = null;
    for (const {note, owner} of voices) this.onNoteOff(part.slot, note, owner);
    if (voices.length) this.onVoicesChanged(part.slot,part.voices);
    if (resetStep) {
      const hadStep = part.step !== -1;
      part.step = -1; part.lastTick = null;
      if (hadStep) this.onStep(part.slot, -1, []);
    }
  }
  _releaseChangedNotes(part, chord) {
    if (!part.voices.length || this._keepGate(part)) return;
    // Building a keyboard chord finger by finger must not clip a bass root
    // already ringing on this step. New chord tones enter on the next pulse.
    const index = part.patternStep;
    const {notes} = voiceStep(part.config, chord, index);
    const released = part.voices.filter(voice => !notes.includes(voice.note));
    part.voices = part.voices.filter(voice => notes.includes(voice.note));
    if (!part.voices.length) part.gateEnd = null;
    for (const {note, owner} of released) this.onNoteOff(part.slot, note, owner);
    if (released.length) this.onVoicesChanged(part.slot,part.voices);
  }
  _cancelTimer() {
    this.pendingInputTime = null;
    this.generation++;
    if (this.timer !== null) this.clearTimer(this.timer);
    this.timer = null;
  }
  _play(part, tick) {
    const index = part.patternStep = this._patternStep(part,tick);
    const pulse = voiceStep(part.config, this._chord(part), index);
    const notes = pulse.notes, velocity = this._accentVelocity(tick,pulse.velocity);
    part.lastTick = tick;
    part.step = this.commonTime ? index % 16 : tick % this.barSteps;
    part.gateEnd = notes.length ? tick + this._pulseLength(part,tick) * part.config.gate : null;
    const generation = this.generation;
    for (const note of notes) {
      const owner = `seq:${part.slot}:${++this.noteId}:${note}`;
      part.voices.push({note, owner, velocity});
      this.onNoteOn(part.slot, note, velocity, owner);
      if (generation !== this.generation) return;
    }
    if (notes.length) this.onVoicesChanged(part.slot,part.voices);
    if (generation === this.generation) this.onStep(part.slot, part.step, [...notes]);
  }
  _pump() {
    if(this._committing)return;
    this._commitDue();
    const inputTime = this.pendingInputTime;
    this._cancelTimer();
    if (!this.running) return;
    // An audio unlock may start the clock before the pending Play promise
    // resumes. A continuous drum kit must not spend its first kick alone.
    if(this.origin===null && this.pendingScores.size && !this.scores.size &&
       !this.loopClock && !this.parts.some(part=>this._ready(part)))return;
    const now = this.clock();
    if (this.origin === null) {
      // The first real chord starts immediately. Later parts join the same phase.
      this.origin = inputTime ?? now; this.originTick = 0; this.nextBeatTick = 0; this.lastBeatTick = null;
      this.nextGridTick = 0; this.lastGridTick = null;
      for (const part of this.parts) if (this._ready(part)) part.nextTick = 0;
    }
    const phase = this._phase(now), generation = this.generation;
    // A gate from the previous chord can be overdue in the same callback.
    // Give it its original release time before replacing that chord.
    for (const part of this.parts) {
      if (part.gateEnd !== null && part.gateEnd <= phase + EPSILON) {
        this.withTime(this._timeAt(part.gateEnd),()=>this._silence(part, false));
        if (generation !== this.generation) return;
      }
    }
    this._scoreSteps(phase);
    if (generation !== this.generation) return;
    const ready = this.parts.filter(part => this._ready(part));
    if (!this.scores.size && !this._changes.size && !ready.length && !this.metronome && !this.gridEnabled && !this.loopClock) { this.origin = null; this.originTick = 0; this.lastBeatTick = null; return; }
    let wake = this._nextChange(phase,now);
    for (const score of this.scores) wake = Math.min(wake,score.tick);
    if (this.metronome) {
      this._beat(phase);
      if (generation !== this.generation) return;
      wake = Math.min(wake,this.nextBeatTick);
    }
    if (this.gridEnabled) {
      if (this.nextGridTick <= phase + EPSILON) {
        const tick = Math.floor(phase + EPSILON);
        this.nextGridTick = tick + 1;
        if (phase - tick <= Math.min(.5, 80 / this._tickMs())) {
          this.lastGridTick = tick;
          const time = this._timeAt(tick);
          this.withTime(time,()=>this.onGrid(tick % this.barSteps,time));
          if (generation !== this.generation) return;
        }
      }
      wake = Math.min(wake, this.nextGridTick);
    }
    for (const part of ready) {
      if (part.config.follow && this.pendingInputChords.has(part.config.source)) continue;
      if (part.nextTick <= phase + EPSILON) {
        // After a suspended or throttled timer, play only a still-open current
        // gate. Past beats never produce a burst of Note On messages on resume.
        const tick = this._latestPulse(part,phase), stride = this._pulseLength(part,tick);
        part.nextTick = tick + stride;
        this._silence(part, false);
        if (generation !== this.generation) return;
        if (phase < tick + stride * part.config.gate - EPSILON)
          this.withTime(this._timeAt(tick),()=>this._play(part, tick));
        if (generation !== this.generation) return;
      }
      wake = Math.min(wake, part.nextTick, part.gateEnd ?? Infinity);
    }
    if (!Number.isFinite(wake)) return;
    const wakeTime = this._timeAt(wake);
    this.timer = this.setTimer(() => {
      if (generation !== this.generation) return;
      this.timer = null; this._pump();
    }, Math.max(1, Math.ceil(wakeTime - this.clock() - EPSILON)));
  }
}
