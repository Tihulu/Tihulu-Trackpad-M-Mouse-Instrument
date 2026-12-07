// SPDX-License-Identifier: AGPL-3.0-or-later
import {pitchAtX, vibratoDepth} from '../mobile-studio/trackpad.js';
import {DEFAULT_DRUMS} from '../mobile-studio/pad-library.js';
import {calibratedLid,lidNeutralPosition} from './device-controls.js';
import {clamp, mappedValue} from './settings.js';
import {lockGesture} from './touchbar-studio.js';

import {assignedDrums, chordAt, contactVelocity, hitPad, isAdmitted, isString, melodyLayout, orientPoint, stringPitch} from './instrument-modes.js';
export const drumPads=assignedDrums;
export class Performance {
  constructor({engine, settings, onContact, onHaptic, onLid, onSlot, onStart, onError, onVoice}) {
    Object.assign(this,{engine,settings,onContact,onHaptic,onLid,onSlot,onStart,onError,onVoice});
    this.contacts=new Map();
    this.slots=new Map();
    this.lidSwitch=new Map();
    this.lidInput='off';
    this.locked=new Map();
    this.epoch=0;
  }
  ready(run) {
    if(this.engine.running){run();return;}
    const epoch=this.epoch;
    if(!this.starting) {
      this.starting=this.engine.start().then(ready=>{if(ready && epoch===this.epoch)this.onStart?.();return ready;})
        .catch(error=>{this.onError?.(error);return false;}).finally(()=>{if(epoch===this.epoch)this.starting=null;});
    }
    this.starting.then(ready=>{if(ready && epoch===this.epoch)run();});
  }
  contact(key,source,role,sample) {
    if(!Number.isFinite(sample.x)||!Number.isFinite(sample.y)||role==='off')return;
    const cfg=this.settings()[source];
    const point=sample.oriented?sample:orientPoint(source,cfg,sample.x,sample.y);
    const x=clamp(point.x),y=clamp(point.y);
    let c=this.contacts.get(key);
    if(!c){
      c={key,source,role,startY:y,controls:new Map(),started:false,gate:false,voiceKeys:[],serial:0};
      if(role==='instrument')c.layout=melodyLayout(cfg);
      this.contacts.set(key,c);
    }
    Object.assign(c,{x,y,rawX:sample.x,rawY:sample.y,pressure:sample.pressure,size:sample.size,pressed:sample.pressed===true});
    const maps=c.role==='helper'?(cfg.pedal?.gesture!=='off' && cfg.pedal?.share===false?[]:cfg.helperMappings):cfg.instrumentMappings;
    maps.forEach((m,i)=>{
      const value=mappedValue(m,c);
      if(value===null || c.controls.get(i)===value)return;
      c.controls.set(i,value);
      this.ready(()=>{
        if(this.contacts.get(key)!==c || c.controls.get(i)!==value)return;
        if(m.target==='sustain' && cfg.separateSustain && this.engine.setSurfacePedal)
          this.engine.setSurfacePedal(source,key+':map:'+i,value>=.5,this.settings());
        else this.engine.setHelper(m.target,value,key+':map:'+i,m.cc);
      });
    });
    if(c.role==='instrument')this.instrument(c,cfg);
    this.onContact?.(c,true);
  }
  instrument(c,cfg) {
    let active=isAdmitted(cfg,c);
    if(active && !c.gate && cfg.maxContacts && this.contacts.size>cfg.maxContacts) {
      let used=0;
      for(const peer of this.contacts.values())if(peer!==c && peer.source===c.source && peer.role==='instrument' && peer.gate)used++;
      if(used>=cfg.maxContacts){c.waiting=true;active=false;}
    }
    const attack=active&&!c.gate;
    if(attack || !isAdmitted(cfg,c))c.waiting=false;
    if(cfg.sizeSustain && Number.isFinite(c.size)) {
      const pedal=clamp(c.size)>=cfg.sustainThreshold;
      if(pedal!==c.sizePedal) {
        c.sizePedal=pedal;
        if(pedal)this.ready(()=>{
          if(this.contacts.get(c.key)!==c || !c.sizePedal)return;
          if(this.engine.setSurfacePedal)this.engine.setSurfacePedal(c.source,c.key+':sizePedal',true,this.settings());
          else this.engine.setHelper('sustain',1,c.key+':sizePedal');
        });
        else this.engine.releaseHelper(c.key+':sizePedal');
      }
    }
    if(!active){if(c.gate)this.endInstrument(c);return;}
    const previous=c.pitch;
    const oldPad=c.pad;
    let pitches=[],drum=null;
    if(attack){c.startY=c.y;c.gate=true;c.serial++;}
    if(cfg.mode==='drums'){
      if(attack || cfg.padLayout?.startsWith('strip'))c.pad=hitPad(cfg,c.x,c.y);
      if(!attack && c.pad===oldPad)return;
      drum=assignedDrums(cfg)[c.pad];pitches=[drum.note];
    } else if(cfg.mode==='chords') {
      if(attack)c.pad=hitPad(cfg,c.x,c.y);
      pitches=chordAt(cfg,c.pad).notes;
    } else if(isString(cfg.mode)) {
      c.gesture??={};
      pitches=[stringPitch(cfg,c.gesture,c.x,c.y).pitch];
    } else pitches=[pitchAtX(c.layout,c.x)];
    const velocity=contactVelocity(cfg,c);
    c.pitch=pitches[0];c.pitches=pitches;
    c.depth=cfg.vibrato && !(isString(cfg.mode)&&cfg.stringBend)?vibratoDepth(c.startY,c.y):0;
    // A browser-only session plays saved motor presets through the selected audio/MIDI output.
    const route=this.onVoice?cfg.surfaceRoute:'sound';
    const sound=route!=='motor',motor=['motor','both'].includes(route);
    if(motor && (attack || drum || previous!==c.pitch)) {
      c.motor=drum?'drum':'note';
      this.onVoice?.({owner:c.key,source:c.source,notes:pitches,velocity,kind:drum?'drum':'note',gain:cfg.motorGain});
    }
    if(drum){if(sound)this.ready(()=>this.engine.drum(drum,velocity));}
    else if(attack && sound){
      const serial=c.serial;
      this.ready(()=>{
        if(this.contacts.get(c.key)!==c || !c.gate || serial!==c.serial)return;
        c.voiceKeys=c.pitches.map((pitch,i)=>{
          const owner=i===0?c.key:c.key+':chord:'+i;
          if(this.engine.surfaceNoteOn)this.engine.surfaceNoteOn(owner,pitch,velocity,c.depth,c.source,this.settings());
          else this.engine.trackpadOn(owner,pitch,velocity,c.depth);
          return owner;
        });
        c.started=true;
      });
    } else if(c.started){
      c.voiceKeys.forEach((owner,i)=>this.engine.trackpadMove(owner,pitches[i],c.depth));
    }
    const cue=drum?'drum':attack?'attack':['fretted','guitar','piano'].includes(cfg.mode)&&previous!==c.pitch?'fret':'';
    if(cue)this.onHaptic?.(cue,c.source);
  }
  endInstrument(c) {
    for(const owner of c.voiceKeys)this.engine.trackpadOff(owner);
    if(c.motor==='note')this.onVoice?.({owner:c.key,source:c.source,notes:[],velocity:0,kind:'note'});
    const freed=c.gate;
    c.voiceKeys=[];c.started=false;c.motor=false;c.gate=false;c.gesture=null;c.serial++;
    if(freed && c.role==='instrument')queueMicrotask(()=>{
      for(const peer of this.contacts.values())if(peer.source===c.source && peer.waiting){
        this.instrument(peer,this.settings()[peer.source]);this.onContact?.(peer,true);
      }
    });
  }
  release(key) {
    const c=this.contacts.get(key);
    if(!c)return;
    this.contacts.delete(key);
    this.endInstrument(c);
    if(c.sizePedal)this.engine.releaseHelper(c.key+':sizePedal');
    for(const i of c.controls.keys())this.engine.releaseHelper(key+':map:'+i);
    this.onContact?.(c,false);
  }
  toggle(owner,target='sustain',cc=64,neutral) {
    if(this.locked.has(owner)){this.engine.releaseHelper(owner);this.locked.delete(owner);}
    else {
      this.locked.set(owner,true);
      this.ready(()=>{if(this.locked.has(owner))this.engine.setHelper(target,1,owner,cc,this.settings(),neutral);});
    }
    return this.locked.has(owner);
  }
  selectLidInput(source) {
    if (!['off','preview','hardware'].includes(source) || source===this.lidInput) return;
    if (this.lidInput!=='off') this.releaseLid(this.lidInput);
    this.lidInput=source;
  }
  lid(degrees, source, time=globalThis.performance.now()) {
    if (!Number.isFinite(degrees) || degrees<5 || degrees>175) return;
    if (source!==this.lidInput) {
      if (source==='preview' && this.lidInput==='off') this.onLid?.({degrees,source});
      return;
    }
    const cfg=this.settings().lid;
    const owner='lid:'+source,prior=this.lidSwitch.get(owner);
    const sample=calibratedLid(degrees,cfg,prior,time);if(!sample)return;
    const {pos}=sample;
    const pressed=pos >= (cfg.threshold + (prior?.pressed ? -2 : 0))/100;
    const state={pressed,degrees,...sample};
    this.lidSwitch.set(owner,state);
    this.onLid?.({degrees,pos,source,pressed});
    if(cfg.target==='off')return;
    const target=cfg.target==='wah'?'cc':cfg.target;
    const cc=cfg.target==='wah'?4:cfg.cc;
    const neutral=cfg.target==='pitch'?0:lidNeutralPosition(cfg);
    if(cfg.mode==='switch' && cfg.behavior==='lock'){
      // A first sample establishes the current position without latching a pedal.
      if(prior && !prior.pressed && pressed)this.toggle(owner,target,cc,neutral);
      return;
    }
    const v=cfg.mode==='switch' ? Number(pressed) : pos;
    this.ready(()=>{
      if(this.lidSwitch.get(owner)===state)
        this.engine.setHelper(target,target==='pitch' && cfg.mode!=='switch'?2*v-1:v,owner,cc,this.settings(),neutral);
    });
  }
  releaseLid(source) {
    const owner='lid:'+source;
    this.lidSwitch.delete(owner);this.locked.delete(owner);this.engine.releaseHelper(owner);
  }
  slotState(index) {
    const state=this.slots.get(index), key='bar:slot:'+index;
    const locked=state?.latched===true || this.locked.has(key);
    return {active:state?.pedal ?? (locked || Boolean(state?.fingers.size)),locked};
  }
  slidePedal(index) {
    let state=this.slots.get(index);
    if (!state) {
      state={fingers:new Map(),latched:false,pedal:false};
      this.slots.set(index,state);
    }
    return state;
  }
  updateSlidePedal(index,state) {
    const key='bar:slot:'+index;
    const active=state.latched || [...state.fingers.values()].some(f=>f.hold);
    if (active!==state.pedal) {
      state.pedal=active;
      if (active) this.ready(()=>{
        if (this.slots.get(index)===state && state.pedal) this.engine.setHelper('sustain',1,key);
      });
      else this.engine.releaseHelper(key);
    }
    if (!state.latched && !state.fingers.size) this.slots.delete(index);
    this.onSlot?.(index,active,state.latched);
  }
  toggleSlotLock(index) {
    const cfg=this.settings().slots[index];
    if (cfg?.action!=='sustain' || cfg.release!=='slide') return;
    const state=this.slidePedal(index);
    state.latched=!state.latched;
    this.updateSlidePedal(index,state);
  }
  slot(index, down, value, source='screen', contact='single', cancelled=false, point) {
    if (!Number.isInteger(index) || index < 0 || index >= this.settings().slots.length) return;
    const cfg=this.settings().slots[index], key='bar:slot:'+index;
    const finger=source+':'+contact;
    let state=this.slots.get(index);
    if (!down && !state?.fingers.has(finger)) return;
    if (cfg.action==='sustain' && cfg.release==='slide') {
      if (down) {
        state=this.slidePedal(index);
        if (state.fingers.has(finger)) return;
        const hold=!state.latched;
        state.latched=false;
        state.fingers.set(finger,{hold,start:point?.x,width:point?.width});
      } else {
        const touch=state.fingers.get(finger);
        if (!cancelled && touch.hold && point && lockGesture(touch.start,point.x,point.y,touch.width)) state.latched=true;
        state.fingers.delete(finger);
      }
      this.updateSlidePedal(index,state);
      return;
    }
    const first=!state;
    if (first) {
      state={started:false, fingers:new Map()};
      this.slots.set(index,state);
    }
    const newTouch=!state.fingers.has(finger);
    const continuous=cfg.action==='cc' || cfg.action==='pitch';
    const level=Number.isFinite(value) ? clamp(value) : state.fingers.get(finger) ?? .5;
    const update=amount=>this.engine.setHelper(cfg.action,cfg.action==='pitch' ? 2*amount-1 : amount,key,cfg.value);
    if (!down) {
      const dominant=[...state.fingers.keys()].at(-1)===finger;
      state.fingers.delete(finger);
      if (state.fingers.size) {
        if (continuous && dominant) update([...state.fingers.values()].at(-1));
        return;
      }
      this.slots.delete(index);
      if (state.started) this.engine.trackpadOff(key);
      if (cfg.release==='spring' || (continuous && cancelled)) this.engine.releaseHelper(key);
      else if (continuous) update(level);
      const locked=this.locked.has(key);
      this.onSlot?.(index,locked,locked);
      return;
    }

    state.fingers.set(finger,level);
    if (first) {
      if (cfg.action==='panic') { this.panic(); return; }
      if (cfg.action==='note') this.ready(()=>{
        if (this.slots.get(index)!==state) return;
        this.engine.trackpadOn(key,cfg.value,100,0);
        state.started=true;
      });
      if (cfg.action==='sustain') {
        if (cfg.release==='keep') this.toggle(key);
        else this.ready(()=>{if (this.slots.get(index)===state) this.engine.setHelper('sustain',1,key);});
      }
      this.onSlot?.(index,true,this.locked.has(key));
    }
    if (newTouch && cfg.action==='drum') {
      const pad=DEFAULT_DRUMS.find(p=>p.note===cfg.value) || {voice:'snare',note:cfg.value};
      this.ready(()=>this.engine.drum(pad,100));
    }
    if (continuous) this.ready(()=>{
      if (this.slots.get(index)===state && [...state.fingers.keys()].at(-1)===finger && state.fingers.get(finger)===level) update(level);
    });
  }
  clearSlot(index) {
    const state=this.slots.get(index), key='bar:slot:'+index;
    this.slots.delete(index);
    if (state?.started) this.engine.trackpadOff(key);
    this.engine.releaseHelper(key);
    this.locked.delete(key);
    this.onSlot?.(index,false);
  }
  panic() {
    this.epoch++;this.starting=null;
    for(const key of [...this.contacts.keys()])this.release(key);
    this.slots.clear();this.locked.clear();this.lidSwitch.clear();
    if (this.onSlot) this.settings().slots?.forEach((_,index)=>this.onSlot(index,false,false));
    this.engine.panic();
  }
}
