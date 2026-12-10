// SPDX-License-Identifier: AGPL-3.0-or-later
// Shared by Pocket, Gamepad and Hand. The single sequencer timer schedules
// changes before its drum and pitched attacks, including after a BPM edit.
export function transitionSettings(value) {
  const ms=value?.toleranceMs;
  return {
    smooth:value?.smooth===true,
    toleranceMs:Number.isFinite(ms)?Math.max(10,Math.min(120,Math.round(ms))):50,
    retriggerCommon:value?.retriggerCommon===true,
  };
}

const same=(a,b)=>a.length===b.length && a.every((note,i)=>b[i]===note);
const EPS=1e-7;
export class ChordClock {
  constructor() {
    this._timing=new Map();
    this._changes=new Map();
    this._committing=false;
  }
  hasTransition(slot) { return this._changes.has(slot); }
  cancelTransition(slot) {
    this._timing.delete(slot);
    return this._changes.delete(slot);
  }
  _resetTransitions() {
    this._changes.clear();
    this._timing.clear();
  }
  flushTransition(slot) {
    const change=this._changes.get(slot);
    if(!change)return false;
    this._changes.delete(slot);
    const {notes,smooth,retriggerCommon,toleranceMs}=change;
    this._timing.set(slot,{notes,smooth,retriggerCommon,toleranceMs});
    change.apply(change.notes);
    return true;
  }

  // A release gets a fixed deadline. Repeated frames and another player's
  // input must never extend it. A new chord can replace it without first
  // sending an empty chord and destroying the transport phase.
  transition(slot,values,raw,apply,{immediate=false}={}) {
    if(!Number.isInteger(slot)||slot<0||slot>=this.chords.length)return false;
    const settings=transitionSettings(raw);
    const notes=Array.isArray(values)?values.slice():[];
    const previous=this._timing.get(slot)?.notes ?? this.chords[slot];
    const pending=this._changes.get(slot);
    const timed=settings.smooth && !immediate && this.running && this.origin!==null;
    if(timed && pending && same(notes,pending.notes)) {
      pending.apply=apply;
      return false;
    }
    this._changes.delete(slot);
    if(timed && previous.length && !same(previous,notes)) {
      const now=this.clock(),phase=this._phase(now);
      const tick=Math.ceil(phase-EPS);
      const wait=(tick-phase)*this._tickMs();
      // Late input belongs to the running pulse. Never play that pulse a
      // second time or cut off its current gate. An early change may wait
      // at most half a sixteenth so two adjacent windows cannot overlap.
      if(!notes.length || (wait>EPS && wait<=Math.min(settings.toleranceMs,this._tickMs()/2))) {
        this._changes.set(slot,{...settings,notes,apply,tick:notes.length?tick:Infinity,
          deadline:now+settings.toleranceMs});
        this._pump();
        return false;
      }
    }
    this._timing.set(slot,{...settings,notes});
    apply(notes);
    return true;
  }

  // Called once at the top of _pump. Several outputs can be due together,
  // so apply all their source changes before dispatching this tick.
  _commitDue() {
    if(!this._changes.size)return;
    const now=this.clock(),phase=this._phase(now);
    this._committing=true;
    try {
      for(const [slot,event] of this._changes){
        if(!this.running)break;
        if(now+EPS>=event.deadline || phase+EPS>=event.tick)this.flushTransition(slot);
      }
    } finally { this._committing=false; }
  }
  _nextChange(phase,now) {
    let wake=Infinity;
    for(const event of this._changes.values())
      wake=Math.min(wake,event.tick,phase+(event.deadline-now)/this._tickMs());
    return wake;
  }

  // Only already sounding notes can be tied or re-articulated. Keep the
  // original gate end and step, and never change any other source's owners.
  _keepGate(part,notes,velocity) {
    const policy=this._timing.get(part.config.source);
    if(!policy)return false;
    const phase=this._phase(this.clock());
    if(policy.retriggerCommon && phase<part.gateEnd-EPS && phase<part.nextTick-EPS &&
       (!policy.smooth || (phase-part.lastTick)*this._tickMs()>policy.toleranceMs)) {
      const common=part.voices.filter(voice=>notes.includes(voice.note));
      if(common.length){
        const generation=this.generation;
        for(const {note,owner} of common)this.onNoteOff(part.slot,note,owner);
        this.onVoicesChanged?.(part.slot,part.voices.filter(voice=>!common.includes(voice)));
        for(const {note,owner} of common){
          if(generation!==this.generation || !this.running)return true;
          this.onNoteOn(part.slot,note,velocity,owner);
        }
        if(generation===this.generation)this.onVoicesChanged?.(part.slot,part.voices);
      }
    }
    return policy.smooth;
  }
}
