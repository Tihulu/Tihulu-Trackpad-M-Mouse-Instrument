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
    const {notes,smooth}=change;
    this._timing.set(slot,{notes,smooth});
    change.apply(change.notes);
    return true;
  }

  // A release gets a fixed deadline. Repeated frames and another player's
  // input must never extend it. A new chord can replace it without first
  // sending an empty chord and destroying the transport phase.
  transition(slot,values,raw,apply,{immediate=false,releasing=false}={}) {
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
      // USB sends a separate note-off for each finger. A partial release
      // must not turn the last key lifted into a new root on a nearby tick.
      // Live monitoring is immediate, only the backing waits for the grip.
      const release=!notes.length || (releasing && notes.length<previous.length &&
        notes.every(n=>previous.includes(n)));
      if(release || (wait>EPS && wait<=Math.min(settings.toleranceMs,this._tickMs()/2))) {
        this._changes.set(slot,{smooth:true,notes,apply,tick:release?Infinity:tick,
          deadline:now+settings.toleranceMs});
        this._pump();
        return false;
      }
    }
    this._timing.set(slot,{smooth:settings.smooth,notes});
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

  // Re-strikes belong to direct chord voices. Backing voices only attack
  // on their own steps, even if a chord changes on a faster subdivision.
  _keepGate(part) {
    return this._timing.get(part.config.source)?.smooth===true;
  }
}
