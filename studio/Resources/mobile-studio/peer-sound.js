// SPDX-License-Identifier: AGPL-3.0-or-later
// Bank events are separate from channel MIDI. A voice retains its exact pitch,
// owner, seat and patch even when the MIDI output only accepts rounded notes.
import {SoundEngine} from './audio.js';
import {BUS,MIX_PARTS} from './music.js';
import {PAD_SOUNDS,isPadSound} from './pad-sounds.js';
import {DRUMS,DRUM_KIT_TONES} from './drum-kits.js';
import {controlRest} from './panel-controls.js';

const patches=new Map(PAD_SOUNDS.map(p=>[p.id,p.name]));
const kits=new Map(DRUM_KIT_TONES.map(p=>[p.id,p.name]));
const drums=new Set(DRUMS.map(d=>d.id));
const pitched=new Set(['chords','arp','bass','helper','trackpad']);
const seat=x=>x===0 || x===1;
const bus=x=>Number.isInteger(x) && x>=0 && x<=5;
const pitch=x=>Number.isFinite(x) && x>=0 && x<=127;
const velocity=x=>pitch(x) && x>0;
const unit=x=>Number.isFinite(x) && x>=0 && x<=1;
const key=x=>typeof x==='string' && /^[ -~]{1,128}$/.test(x);
const percussion=part=>part==='drums' || part==='rhythm';

// Accept only bounded primitive values and identifiers in this receiver's own
// catalog. No remote audio, user-supplied patches, URLs or executable commands.
export function validSoundEvent(event) {
  if (!Array.isArray(event) || !event.length || event.length>7) return false;
  const [op,a,b,c,d,e,f]=event, n=event.length;
  switch (op) {
    case 'patch': return n===4 && seat(b) && (percussion(a) ? kits.has(c) : pitched.has(a) && isPadSound(c));
    case 'on': return n===7 && pitched.has(a) && key(b) && pitch(c) && velocity(d) && isPadSound(e) && seat(f);
    case 'off': return n===3 && bus(a) && key(b);
    case 'move': return key(a) && pitch(b) && unit(c) &&
      (n===4 || (n===5 && Number.isFinite(d) && d>=0 && d<=160));
    case 'air': return n===3 && pitch(a) && unit(b);
    case 'hit': return n===7 && drums.has(a) && velocity(b) && key(c) && kits.has(d) && seat(e) && typeof f==='boolean';
    case 'cc': return n===4 && bus(a) && typeof b==='string' && (b==='sustain' || Object.hasOwn(controlRest,b)) &&
      (b==='pitch' ? Number.isFinite(c) && Math.abs(c)<=1 : unit(c));
    case 'mix': return n===4 && Number.isInteger(a) && a>=0 && a<=3 && seat(b) && unit(c);
    case 'cut': return n===2 && key(a);
    case 'stop': return n===2 && bus(a);
    case 'panic': return n===1;
    default: return false;
  }
}

export class PeerSound {
  constructor(engine,onSound=()=>{},language=()=>'en',createAudio=()=>new SoundEngine()) {
    this.engine=engine;
    this.onSound=onSound;
    this.language=language;
    this.createAudio=createAudio;
    this.audio=null;
    this.sender=null;
    this.last=null;
    this.monitor=true;
  }
  get ready() { return Boolean(this.audio?.ready); }
  get activeVoiceCount() { return this.audio?.activeVoiceCount ?? 0; }
  get current() {
    if (!this.last) return null;
    const {part,seat,id}=this.last;
    const names=(percussion(part) ? kits : patches).get(id);
    return {part,seat,id,label:names[this.language()] ?? names.en};
  }

  // Call directly from the computer's connection gesture. The separate engine
  // protects its local keys, sustain, loops and external MIDI during panic.
  async start() {
    if (this.sender) return false;
    const audio=this.audio ??= this.createAudio();
    this.engine.remoteAudio=audio;
    audio.setMaster(this.engine.audio.masterVolume ?? .72);
    try {
      if (await audio.start()) return this.audio===audio;
    } catch {}
    if (this.audio===audio) this.close();
    return false;
  }

  setMonitor(enabled) {
    this.monitor=Boolean(enabled);
    this.engine.audio.setMonitor?.(!this.sender || this.monitor);
  }

  sendTo(send) {
    if (!send) {
      if (!this.sender) { this.monitor=true; return; }
      this.engine.mirror=null;
      this.sender=null;
      this.setMonitor(true);
      return;
    }
    if (this.audio || this.sender===send || typeof send!=='function') return;
    const engine=this.engine;
    this.sender=send;
    this.setMonitor(this.monitor);
    engine.mirror=event=>{
      if (this.sender===send && validSoundEvent(event)) send(event);
    };
    // Each note carries its patch. Send a first selection for the idle label,
    // the existing mix and held controls before restoring any held notes.
    engine.mirror(['patch','chords',0,engine.sounds[0].chords]);
    for (const channel of [BUS.chords,BUS.arp,BUS.bass,BUS.drums]) for (const seat of [0,1]) {
      const level=engine.audio.getMixLevel?.(channel,seat) ?? 1;
      if (level!==1) engine.mirror?.(['mix',channel,seat,level]);
    }
    const sent=new Set();
    for (const claim of engine.controls.values()) {
      const id=claim.bus+'-'+claim.action;
      if (!sent.has(id)) engine.sendBankControl(claim.bus,claim.action);
      sent.add(id);
    }
    for (const [key,voice] of engine.voices) {
      const {part,note,velocity,seat,override}=voice;
      engine.mirror?.(['on',part,key,note,velocity,override || engine.sounds[seat][part] || 'keys',seat]);
    }
    if (engine.airVoice) engine.mirror?.(['air',engine.airVoice.pitch,engine.airVoice.level]);
    for (const {key,pitch,velocity,depth} of engine.trackpadVoices.values()) {
      engine.mirror?.(['on','trackpad',key,pitch,velocity,engine.sounds[0].trackpad,0]);
      if (depth) engine.mirror?.(['move',key,pitch,depth]);
    }
  }

  _select(part,seat,id) {
    if (this.last?.part===part && this.last.seat===seat && this.last.id===id) return;
    this.last={part,seat,id};
    this.onSound(this.current);
  }

  receive(event) {
    const audio=this.audio;
    if (!audio || !validSoundEvent(event)) return false;
    const [op,a,b,c,d,e,f]=event;
    switch(op) {
      case 'patch': this._select(a,b,c); break;
      case 'on':
        if (!audio.noteOn(c,d,BUS[a],b,e,MIX_PARTS.includes(a)?f:null)) return false;
        this._select(a,f,e); break;
      case 'off': audio.noteOff(0,a,b); break;
      case 'move':
        // An explicit zero updates only the Y axis during a glide.
        if (d !== 0) audio.glideNote(b,BUS.trackpad,a,d);
        audio.setNoteVibrato(c,BUS.trackpad,a); break;
      case 'air': audio.glideAir(a,b,BUS.air,'air:local'); this._select('air',0,'air'); break;
      case 'hit':
        if (!audio.playDrum(a,b,BUS.drums,c,d,e,f)) return false;
        this._select(f?'rhythm':'drums',e,d); break;
      case 'cc': audio.setControl(a,b,b==='sustain'?c>=.5:c); break;
      case 'mix': audio.setMixLevel(a,b,c); break;
      case 'cut': audio.releasePrefix(a); break;
      case 'stop': audio.stopPlayer(a); break;
      case 'panic': audio.panic(); break;
    }
    return true;
  }

  close() {
    this.sendTo(null);
    this.last=null;
    const audio=this.audio;
    this.audio=null;
    if (!audio) return;
    if (this.engine.remoteAudio===audio) this.engine.remoteAudio=null;
    audio.panic();
    try { audio.context?.close?.()?.catch(()=>{}); } catch {}
  }
}
