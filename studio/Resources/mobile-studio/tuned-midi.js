// SPDX-License-Identifier: AGPL-3.0-or-later
// A member channel has one bend value. Reserve it through the entire note,
// including sustain, so pressing another pad never retunes a sounding voice.
import {controlRest} from './panel-controls.js';
export const defaultMembers = {chords:'5-9', arp:'11-13', bass:'14-16', trackpad:'5-9'};

export function parseMembers(text) {
  if (typeof text !== 'string' || !text.trim()) return null;
  const channels = new Set();
  for (const span of text.trim().split(/\s*,\s*/)) {
    const match = /^(\d{1,2})(?:\s*-\s*(\d{1,2}))?$/.exec(span);
    if (!match) return null;
    const from = Number(match[1]), to = Number(match[2] ?? match[1]);
    if (from < 1 || to > 16 || from > to) return null;
    for (let ch = from; ch <= to; ch++) channels.add(ch);
  }
  return [...channels];
}

export function validateRoutes(routes) {
  const reservations = new Map(), bases = new Set();
  const pair = (route, ch) => JSON.stringify([route.output,ch]);
  const wired = Object.values(routes).filter(r=>r.mode!=='internal' && r.output);
  for (const route of wired) bases.add(pair(route,route.channel));
  for (const route of wired.filter(r=>r.tuned)) {
    const members = parseMembers(route.members);
    if (!members) return 'invalidMembers';
    for (const ch of members) {
      const key = pair(route,ch);
      if (ch===10 || bases.has(key) || reservations.has(key)) return 'memberConflict';
      reservations.set(key,true);
    }
  }
  return '';
}

// Keep the original key when it can carry both the tuning and the wheel.
// Otherwise bend from a nearby legal key, never from a clipped offset.
function anchor(pitch, sounding) {
  const note = Math.round(pitch);
  return Math.abs(sounding-note) <= 2 ? note : Math.max(0, Math.min(127, Math.round(sounding)));
}

export class TunedMidi {
  constructor(midi, stateFor, notice, timer) {
    this.midi=midi;this.stateFor=stateFor;this.notice=notice;this.voices=new Map();
    this.timer=timer;
  }
  start(key, part, route, pitch, velocity, vibrato = 0) {
    const prior=this.voices.get(key);
    if(prior)this.end(key,prior);
    const occupied=new Set([...this.voices.values()].filter(v=>v.output===route.output).map(v=>v.channel));
    const channel=parseMembers(route.members)?.find(ch=>!occupied.has(ch));
    if(!channel){this.notice('memberFull');return false;}
    const state=this.stateFor(route.output,route.channel);
    const note=part==='trackpad' ? anchor(pitch,pitch+2*(state.pitch??0)) : Math.round(pitch);
    const voice={part,output:route.output,base:route.channel,channel,note,bend:(pitch-note)/2,velocity,vibrato,released:false};
    this.write(key,voice,state);
    if(this.midi.noteOn(voice.output,channel,note,velocity,key)){this.voices.set(key,voice);return true;}
    this.midi.releaseOwner(key);
    return false;
  }
  cancelGlide(voice) {
    if (!voice.glide) return;
    this.timer.clearTimer(voice.glide.handle);
    voice.glide = null;
  }
  retune(key, pitch, velocity, vibrato = 0, mode = 'fretless', duration = 0) {
    const voice = this.voices.get(key);
    if (!voice || voice.released) return;
    const depthChanged = vibrato !== voice.vibrato;
    voice.vibrato = vibrato;
    // A Y move must neither restart a slide nor snap to the destination.
    if (pitch === voice.glide?.target) {
      if (depthChanged) this.write(key, voice, this.stateFor(voice.output, voice.base));
      return;
    }
    // Sample on the input event too. Consecutive contacts may arrive before
    // the next timer callback, when audio is already partway to the old fret.
    if (voice.glide && duration > 0 && mode === 'fretted') {
      voice.glide.sample();
      if (this.voices.get(key) !== voice) return;
    }
    this.cancelGlide(voice);
    if (duration > 0 && mode === 'fretted') {
      // Use the last sounding fractional pitch on reversals. Interpolate the
      // whole musical interval in semitones, never the two raw bend numbers.
      const from = voice.note + 2 * voice.bend;
      if (depthChanged) this.write(key, voice, this.stateFor(voice.output, voice.base));
      if (from === pitch) return;
      this.midi.repeatPitch(voice.output, voice.channel, key);
      const start = this.timer.clock();
      const glide = voice.glide = {target:pitch};
      glide.sample = (lifting=false) => {
        const elapsed = Math.max(0, this.timer.clock() - start);
        const done = elapsed >= duration;
        const current = done ? pitch : from + (pitch - from) * (elapsed / duration);
        // An attack at finger-up is audible on plucked patches. Keep
        // the previous in-range bend if this sample needs another key.
        if (lifting) {
          const wheel=this.stateFor(voice.output,voice.base).pitch ?? 0;
          if (Math.abs(current+2*wheel-voice.note)>2) return 0;
        }
        this.setPitch(key, voice, current, velocity, false, pitch);
        return done ? 0 : duration - elapsed;
      };
      const advance = () => {
        if (voice.glide !== glide || this.voices.get(key) !== voice || voice.released) return;
        const remaining = glide.sample();
        if (voice.glide !== glide) return;
        if (!remaining) voice.glide = null;
        else glide.handle = this.timer.setTimer(advance, Math.min(5, remaining));
      };
      glide.handle = this.timer.setTimer(advance, Math.min(5, duration));
      return;
    }
    this.setPitch(key, voice, pitch, velocity, mode === 'fretted');
  }
  setPitch(key, voice, pitch, velocity, stepped, destination = pitch) {
    // Frets use the same key and cent offset as a fresh touch from either
    // direction. Fretless slides keep one sounding key through the bend range.
    const state = this.stateFor(voice.output, voice.base);
    const sounding = pitch + 2 * (state.pitch ?? 0);
    const next = anchor(destination, sounding);
    const reanchor = next !== voice.note && (stepped || Math.abs(sounding - voice.note) > 2);
    if (reanchor) {
      if (!stepped && voice.glide) this.midi.repeatPitch(voice.output, voice.channel, key);
      this.midi.noteOff(voice.output, voice.channel, voice.note, key);
      // Cross the receiver's bend limit at the current interpolated pitch.
      // Retune before the attack, keeping the same member, finger and CC1.
      voice.note = next;
    }
    voice.bend = (pitch - voice.note) / 2;
    this.write(key, voice, state);
    if (reanchor && !this.midi.noteOn(voice.output, voice.channel, voice.note, velocity, key)) this.end(key, voice);
  }
  write(key,v,state) {
    // Receiver pitch-bend sensitivity is set by the musician to ±2 semitones.
    this.midi.control(v.output,v.channel,'pitch',Math.max(-1,Math.min(1,v.bend+(state.pitch??0))),key);
    // Keep each voice's tuning bend and Y vibrato while mirroring the
    // controls actually in use, including a pedal-held voice and late notes.
    v.applied ??= new Set();
    const actions = new Set([...v.applied, ...Object.keys(state), 'modulation']);
    actions.delete('pitch');
    actions.delete('sustain');
    for(const target of actions) {
      const value = target === 'modulation' && v.vibrato > 0 ? Math.max(v.vibrato, state.modulation ?? 0) : state[target];
      if(value !== undefined || v.applied.has(target)) {
        const neutral = controlRest[target] ?? 0;
        this.midi.control(v.output,v.channel,target,value ?? neutral,key,neutral);
        if(value === undefined) v.applied.delete(target);
        else v.applied.add(target);
      }
    }
  }
  update() {
    for(const [key,v] of this.voices) {
      const state=this.stateFor(v.output,v.base);
      if(v.released && !(state.sustain>=.5))this.end(key,v);
      else if (v.part==='trackpad' && Math.abs(v.bend+(state.pitch??0))>1) {
        // A pedal-held member has not sent Note Off yet.
        this.setPitch(key,v,v.note+2*v.bend,v.velocity,false,v.glide?.target);
      } else this.write(key,v,state);
    }
  }
  off(key) {
    const v=this.voices.get(key);
    if(!v)return;
    const sustain=this.stateFor(v.output,v.base).sustain>=.5;
    let held;
    if (sustain && v.glide) {
      v.glide.sample(true);
      if (this.voices.get(key)!==v) return;
      held=v.note+2*v.bend;
    }
    this.cancelGlide(v);
    if(sustain)v.released=true;
    else this.end(key,v);
    return held;
  }
  end(key,v) {
    this.cancelGlide(v);
    // MidiManager sends the note-off before resetting the bend and CCs.
    this.midi.releaseOwner(key);this.voices.delete(key);
  }
  clear(part, prefix='') {
    for(const [key,v] of this.voices)if((!part || v.part===part) && key.startsWith(prefix))this.end(key,v);
  }
  portsChanged(ids) {
    for(const [key,v] of this.voices)if(!ids.includes(v.output))this.end(key,v);
  }
}
