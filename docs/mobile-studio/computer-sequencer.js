// SPDX-License-Identifier: AGPL-3.0-or-later
import {MusicEngine, PATTERNS} from './music.js';
import {normalizeNoteRange, sameNoteRange} from './note-range.js';
import {performanceTimers} from './performance-timers.mjs';
import {barSteps, validGroups, validSignature} from '../camera/meter.mjs';

const parts = ['chords','arp','bass','drums'];
const lanes = ['kick','snare','hat','lowTom'];
const inRange = (n,min,max) => Number.isFinite(n) && n >= min && n <= max;
const flag = value => typeof value === 'boolean';
const groupNumber = group => group === 0 || group === 1;
const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);

function validPattern(pattern,meter) {
  if (!record(pattern) || !flag(pattern.enabled)) return false;
  if (pattern.trigger !== undefined && !['notes','continuous'].includes(pattern.trigger)) return false;
  if (pattern.latch !== undefined && !flag(pattern.latch)) return false;
  if (pattern.style !== undefined && typeof pattern.style !== 'string') return false;
  const length = barSteps(meter);
  return lanes.every(lane => {
    const row = pattern.rows?.[lane];
    return (!pattern.rows || (Array.isArray(row) && row.length === length && row.every(flag))) &&
      (!pattern.sounds || typeof pattern.sounds[lane] === 'string') &&
      (!pattern.muted || flag(pattern.muted[lane]));
  });
}

// Both ends perform the same checks before transferring responsibility for
// a score. The wire protocol carries musical values only, never port IDs,
// instrument programs, channel-wide controllers or a remote clock function.
export function validSequenceCommand(command) {
  if (!record(command) || !groupNumber(command.group) || !Number.isSafeInteger(command.id) || command.id <= 0) return false;
  if (command.type === 'stop') return true;
  const {type, bpm, meter, routes, directChords, transition, sequences, noteRanges, drumPattern, steps, loop, startAt = 0} = command;
  if (type !== 'settings' && type !== 'start') return false;
  if (!inRange(bpm,30,300) || !record(meter) || !validSignature(meter.numerator,meter.denominator) ||
      !validGroups(meter.groups,meter.numerator) || !flag(directChords) || !validPattern(drumPattern,meter)) return false;
  if (!record(routes) || !parts.every(part => Number.isInteger(routes[part]) && inRange(routes[part],0,16))) return false;
  if (noteRanges !== undefined && (!record(noteRanges) ||
      !['chords','arp','bass'].every(part => normalizeNoteRange(noteRanges[part]) !== undefined))) return false;
  if (!flag(transition?.smooth) || !flag(transition.retriggerCommon) || !inRange(transition.toleranceMs,10,120)) return false;
  for (const part of ['arp','bass']) {
    const seq = sequences?.[part];
    if (!flag(seq?.enabled) || !PATTERNS[part].includes(seq.pattern) || !['1/4','1/8','1/16'].includes(seq.rate) ||
        (seq.gate !== undefined && !inRange(seq.gate,.1,.95))) return false;
  }
  if (type === 'settings') return loop === undefined || flag(loop);
  return flag(loop) && Array.isArray(steps) && inRange(steps.length,1,2048) &&
    Number.isInteger(startAt) && inRange(startAt,0,steps.length-1) &&
    steps.every(step => inRange(step?.beats,1/16,256) && Array.isArray(step.notes) &&
      inRange(step.notes.length,1,16) && step.notes.every(note => inRange(note,0,127)));
}

function configure(session,command) {
  const {engine} = session;
  session.loop = command.loop ?? session.loop;
  engine.setTempo(command.bpm);
  engine.seq.setMeter(command.meter);
  for (const part of parts) {
    const channel = command.routes[part], output = channel ? 'peer-midi' : '';
    const range = command.noteRanges?.[part] ?? null;
    if (part === 'chords' && (engine.routes.chords.output !== output || engine.routes.chords.channel !== channel ||
        !sameNoteRange(engine.getNoteRange(part),range))) engine.setDirectChords(false);
    engine.setRoute(part,{mode:'midi',output,channel:channel || 1});
    if (part !== 'drums') engine.setNoteRange(part,range);
  }
  engine.setDirectChords(command.directChords && !!command.routes.chords);
  engine.setTransition(command.transition);
  for (const part of ['arp','bass']) {
    const {enabled,pattern,rate,gate} = command.sequences[part];
    engine.setSequence(part,{enabled:enabled && !!command.routes[part],pattern,rate,gate});
  }
  const {enabled,style,sounds,rows,muted} = command.drumPattern;
  // The remote grid belongs to the score. Start on its first chord (even
  // for a continuously running phone kit) and release it with the score.
  engine.setDrumPattern(0,{enabled:enabled && !!command.routes.drums,style,sounds,rows,muted,
    meter:command.meter,trigger:'notes',latch:false});
}

export class ComputerSequencer {
  constructor({deliver, onChange = () => {}, clock = {
    setTimer:performanceTimers.setTimeout, clearTimer:performanceTimers.clearTimeout,
  }}) {
    this.deliver = deliver;
    this.onChange = onChange;
    this.clock = clock;
    this.sessions = new Map();
  }

  get active() { return this.sessions.size > 0; }

  _stop(group) {
    const session = this.sessions.get(group);
    if (!session) return;
    this.sessions.delete(group);
    session.score.cancel();
    session.engine.running = false;
    session.engine.panic();
    this.onChange(this.active);
  }

  stopAll() {
    for (const group of [...this.sessions.keys()]) this._stop(group);
  }

  receive(command) {
    if (!validSequenceCommand(command)) {
      if (groupNumber(command?.group)) this._stop(command.group);
      else this.stopAll();
      return false;
    }
    const {group,id,type} = command;
    const current = this.sessions.get(group);
    if (type !== 'start') {
      if (current?.id !== id) return false;
      if (type === 'stop') this._stop(group);
      else configure(current,command);
      return true;
    }
    if (current && current.id >= id) return false;
    this._stop(group);

    // Each pad bank can start, loop and stop independently. Reuse Pocket's
    // score clock, MIDI ownership and gate handling without starting audio
    // or requesting any Web MIDI permissions from this engine.
    const engine = new MusicEngine({clock:this.clock,audio:{stopPlayer(){},setControl(){},noteOff(){},panic(){}}});
    engine.setPeerOutput(bytes => {
      const kind = bytes[0] & 0xf0;
      if (kind === 0x80 || kind === 0x90) this.deliver(bytes,group);
    });
    const score = engine.seq.scoreClock(() => true);
    const session = {id,engine,score};
    configure(session,command);
    const steps = command.steps.map(({beats,notes}) => ({beats,notes:[...notes]}));
    let position = command.startAt ?? 0;
    this.sessions.set(group,session);
    engine.running = true;
    engine.seq.start();
    score.play(() => {
      if (position === steps.length) {
        if (!session.loop) return null;
        position = 0;
      }
      const {beats,notes} = steps[position++];
      return {beats,play() {
        engine.chordOff('score',true,true);
        engine.chordOn('score',notes,100);
      }};
    },() => this._stop(group));
    this.onChange(this.active);
    return true;
  }
}
