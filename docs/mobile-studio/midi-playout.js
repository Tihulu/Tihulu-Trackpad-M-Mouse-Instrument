// SPDX-License-Identifier: AGPL-3.0-or-later
import {performanceTimers} from './performance-timers.mjs';

export const midiDelays=[0,25,50,100,150];
const keyOf=([status,n])=>((status&15)<<8)|n;
const isNote=([s])=>s<0xa0;
const attack=([s,,velocity])=>(s&240)===0x90&&velocity>0;
const limit=512;

// A paired phone and a DAW computer have unrelated monotonic time origins.
// Estimate their offset plus the fastest observed transit. It can decrease
// immediately but can rise only at clock-drift speed, never with a late beat.
// Keep pending work private so aborting cannot clear another IAC user's queue.
export class MidiPlayout {
  constructor(deliver,{clock=()=>performance.now(),timers=performanceTimers,delay=0}={}){
    this.deliver=deliver; this.clock=clock; this.timers=timers;
    this.queue=[]; this.started=new Map(); this.timer=null; this.delay=midiDelays.includes(delay)?delay:0;
    this.reset();
  }
  reset(){
    this.cancel();
    this.offset=null; this.lastArrival=null; this.lastStamp=null;
    this.frames=0; this.late=0; this.peak=0;
  }
  _disarm(){
    if(this.timer!==null)this.timers.clearTimeout(this.timer);
    this.timer=null;
  }
  cancel(channel){
    this._disarm();
    for(const key of this.started.keys())if(channel===undefined || (key>>8)===channel)this.started.delete(key);
    this.queue=channel===undefined?[]:this.queue.filter(item=>(item.bytes[0]&15)!==channel);
    this._arm();
  }
  // A physical hit/release on an automated pitch takes precedence. In
  // particular, a Stop arriving before the buffered attack must stay silent.
  manual(bytes){
    if(!isNote(bytes))return;
    const key=keyOf(bytes);
    this.started.delete(key);
    if(!this.queue.length)return;
    this.queue=this.queue.filter(item=>!isNote(item.bytes)||keyOf(item.bytes)!==key);
    if(!this.queue.length)this._disarm();
  }
  _arm(){
    if(this.timer!==null||!this.queue.length)return;
    const wake=this.queue[0].due;
    this.timer=this.timers.setTimeout(()=>{
      this.timer=null;
      this._drain(this.clock());
      this._arm();
    },Math.max(1,wake-this.clock()));
  }
  _drain(now){
    while(this.queue.length && this.queue[0].due<=now+.15){
      const item=this.queue[0], {bytes,due,stamp}=item;
      const key=keyOf(bytes);
      if(isNote(bytes)&&!attack(bytes)){
        // If a stall exceeds the buffer, a hat and its release may arrive
        // together. Preserve a short gate, never longer than the original.
        const on=this.started.get(key);
        if(on){
          const end=on.at+Math.min(24,stamp-on.stamp);
          if(end>now+.15){item.due=end;break;}
          this.started.delete(key);
        }
      }
      this.queue.shift();
      // Do not replay a burst after background suspension. Still send releases.
      if(attack(bytes)&&now-due>200)continue;
      if(this.deliver(bytes)&&attack(bytes))this.started.set(key,{at:now,stamp});
    }
  }
  push(bytes,stamp){
    const now=this.clock();
    if(this.lastArrival===null||now-this.lastArrival>5000||stamp<this.lastStamp-2000){
      this.offset=now-stamp;
    }else if(this.lastStamp!==stamp){
      this.offset=Math.min(this.offset+(now-this.lastArrival)*.0002,now-stamp);
    }
    const variation=Math.max(0,now-stamp-this.offset);
    if(this.lastStamp!==stamp){
      this.frames++;
      this.peak=Math.max(this.peak,variation);
      if(variation>this.delay+1)this.late++;
    }
    this.lastArrival=now;this.lastStamp=stamp;
    if(!this.delay)return this.deliver(bytes);
    if(this.queue.length>=limit)return false;
    // A delayed drum gate must not wait behind a newer chord on another
    // channel. Keep each channel ordered, including pitch bends and re-attacks.
    let due=Math.max(now,now+this.delay-variation),index=this.queue.length;
    while(index>0){
      const prev=this.queue[index-1];
      if(prev.due<=due)break;
      if((prev.bytes[0]&15)===(bytes[0]&15)){due=prev.due;break;}
      index--;
    }
    if(index===0)this._disarm();
    this.queue.splice(index,0,{bytes:[...bytes],due,stamp});
    this._drain(now);
    this._arm();
    return true;
  }
}
