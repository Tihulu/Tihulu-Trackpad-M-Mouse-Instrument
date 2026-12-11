// SPDX-License-Identifier: AGPL-3.0-or-later
import {validSequenceCommand} from './computer-sequencer.js';

// Only the four DAW parts in this score move to the receiver. The phone's
// own clock continues to paint the cursor and drive all other destinations.
function settings(engine,group,loop){
  const routes={};
  for(const part of ['chords','arp','bass','drums']){
    const route=engine.routes[part];
    const paired=route.output==='peer-midi' && route.mode!=='internal';
    // A per-note pitch-bend pool must remain on the phone, together with
    // the live voices that can be sharing its member channels.
    if(paired && route.tuned)return null;
    routes[part]=paired ? route.channel : 0;
  }
  if(!Object.values(routes).some(Boolean))return null;
  const {enabled,rows,sounds,style,trigger,latch,muted}=engine.drumPatterns[group];
  const {chords,arp,bass}=engine.noteRanges;
  return {
    routes,loop,bpm:engine.seq.bpm,meter:engine.seq.meter,noteRanges:{chords,arp,bass},
    directChords:group===0?engine.directChords:engine.secondDirectChords,
    transition:engine.transitions[group],
    sequences:{arp:engine.sequenceSettings('arp',group),bass:engine.sequenceSettings('bass',group)},
    drumPattern:{enabled,rows,sounds,style,trigger,latch,muted},
  };
}

export class ScoreSender {
  constructor(engine,peer,changed=()=>{}){
    this.engine=engine;
    this.peer=peer;
    this.changed=changed;
    this.serial=0;
    this.sessions=new Map();
    this.fallback=new Set();
  }
  release(session,send=true){
    if(!session || this.sessions.get(session.group)!==session)return;
    const {group,id}=session;
    this.sessions.delete(group);
    this.engine.computerOwners[group]=null;
    if(send)this.peer.sendSequence({type:'stop',group,id});
    this.changed();
  }
  disconnect(){
    this.fallback.clear();
    for(const session of this.sessions.values())this.release(session,false);
  }
  begin(session,describe,resolve){
    if(!this.peer.canSequence || !describe)return;
    const {group,owner}=session;
    const snapshot=describe();
    const state=snapshot && settings(this.engine,group,snapshot.loop);
    if(state){
      const {steps,startAt}=snapshot;
      const id=++this.serial;
      const command={type:'start',id,group,...state,startAt,
        steps:steps.map(step=>({notes:resolve(step),beats:step.beats}))};
      if(validSequenceCommand(command) && this.peer.sendSequence(command)){
        Object.assign(session,{id,loop:snapshot.loop,single:snapshot.single,last:JSON.stringify(state)});
        this.sessions.set(group,session);
        this.engine.computerOwners[group]=owner;
        this.changed();
        return;
      }
    }
    this.fallback.add(session);
    this.changed();
  }
  sync(){
    for(const session of this.sessions.values()){
      const {group,id,loop}=session;
      const state=settings(this.engine,group,loop);
      const key=JSON.stringify(state);
      if(key===session.last)continue;
      const command={type:'settings',id,group,...state};
      if(state && validSequenceCommand(command) && this.peer.sendSequence(command))session.last=key;
      else{
        this.fallback.add(session);
        this.release(session);
      }
    }
  }
  clock(group,owner,prepare,resolve=step=>step.notes){
    const local=this.engine.seq.scoreClock(prepare);
    let session;
    const cancel=()=>{
      local.cancel();
      if(this.fallback.delete(session))this.changed();
      this.release(session);
      session=null;
    };
    return {
      cancel,
      setLoop:loop=>{
        if(session?.id && !session.single){session.loop=loop;this.sync();}
      },
      // Live queue edits can move the current occurrence. Hand back the
      // rest of this run at the next chord instead of cutting a held chord.
      orderChanged:()=>{if(session?.id)session.edited=true;},
      play:(next,stop,describe)=>{
        cancel();
        const active=session={group,owner};
        let read=0;
        local.play(()=>{
          const event=next();
          if(!event)return null;
          read++;
          return {beats:event.beats,play:()=>{
            if(session!==active)return;
            // A cancelled unlock must never start the computer. If the
            // phone skipped expired steps at launch, preserve its timeline.
            if(read===1)this.begin(active,describe,resolve);
            if(active.edited && this.sessions.get(group)===active){
              this.fallback.add(active);
              this.release(active);
            }
            event.play();
          }};
        },stop);
      },
    };
  }
}
