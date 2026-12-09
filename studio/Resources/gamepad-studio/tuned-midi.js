// SPDX-License-Identifier: AGPL-3.0-or-later
// Legacy voice mode lends a channel to fractional pitches. In MPE mode each
// note takes its own member and performance controls stay on the zone master.
export class TunedMidi {
  constructor({send, remember, busy, onFull}) {
    this.send = send; this.remember = remember; this.busy = busy; this.onFull = onFull;
    this.voices = new Map();
    this.routes = new Map();
    this.configured = new Map();
  }
  route(port, channel) {
    const id = JSON.stringify([port, channel]);
    if (!this.routes.has(id)) this.routes.set(id, {port,channel, bend:8192, cc:new Map()});
    return this.routes.get(id);
  }
  configureMember(port, member) {
    let channels=this.configured.get(port);
    if(channels?.has(member))return true;
    const status=0xb0+member-1;
    // RPN 0: two semitones, zero cents. Deselect the RPN before playing.
    for(const [cc,value] of [[101,0],[100,0],[6,2],[38,0],[101,127],[100,127]])
      if(!this.send(port,[status,cc,value]))return false;
    if(!channels){channels=new Set();this.configured.set(port,channels);}
    channels.add(member);
    return true;
  }
  bend(voice) {
    const center=voice.mpe?8192:voice.route.bend;
    const amount=Math.max(0,Math.min(16383, center+Math.round(voice.offset*4096)));
    return this.send(voice.port,[0xe0+voice.member-1,amount&127,amount>>7]);
  }
  noteOn(port,channel,pitch,velocity,owner,members,mode) {
    const prior=this.voices.get(owner);
    if(prior)this.releaseVoice(prior);
    const member = members.find(candidate => !this.busy(port,candidate) &&
      ![...this.voices.values()].some(v=>v.port===port && v.member===candidate));
    if (!member) { this.onFull(); return false; }
    const note=Math.round(pitch), route=this.route(port,channel), mpe=mode==='mpe';
    const v={port,member,note,offset:pitch-note,route,owner,key:owner,down:true,mpe};
    if(mpe) {
      // Logic can switch the receiving instrument between phrases without a
      // Web MIDI port change. Refresh the range when the zone becomes active.
      if(![...this.voices.values()].some(voice=>voice.port===port && voice.mpe))this.configured.delete(port);
      if(!this.configureMember(port,member))return false;
    } else {
      for(const [cc,value] of route.cc)this.send(port,[0xb0+member-1,cc,value]);
    }
    if(!this.bend(v))return false;
    if(!this.send(port,[0x90+member-1,note,velocity])){
      if(!this.send(port,[0xe0+member-1,0,64]))this.remember(port,member,undefined,'pitch');
      return false;
    }
    this.voices.set(owner,v);
    return true;
  }
  noteOff(owner) {
    const v=this.voices.get(owner);if(!v)return false;
    if(v.down && !this.send(v.port,[0x80+v.member-1,v.note,0]))this.remember(v.port,v.member,v.note);
    v.down=false;
    if((v.route.cc.get(64)||0)<64)this.retire(v);
    else if(v.mpe) {
      // A fresh press of the same pad must not steal the sustained release tail.
      this.voices.delete(v.key);
      v.key=Symbol();this.voices.set(v.key,v);
    }
    return true;
  }
  retire(v) {
    this.voices.delete(v.key);
    if(!this.send(v.port,[0xe0+v.member-1,0,64]))this.remember(v.port,v.member,undefined,'pitch');
    if(v.mpe)return;
    const defaults={1:0,7:127,10:64,11:127,64:0,74:104,91:10,93:0};
    for(const cc of v.route.cc.keys()) this.send(v.port,[0xb0+v.member-1,cc,defaults[cc]??0]);
  }
  releaseVoice(v) {
    if(v.down && !this.send(v.port,[0x80+v.member-1,v.note,0]))this.remember(v.port,v.member,v.note);
    if(!v.mpe)this.send(v.port,[0xb0+v.member-1,64,0]);
    else if((v.route.cc.get(64)||0)>=64 && !this.send(v.port,[0xb0+v.member-1,120,0]))this.remember(v.port,v.member,v.note);
    this.retire(v);
  }
  releaseOwner(owner) {
    this.releaseWhere(v=>v.owner===owner);
  }
  releaseWhere(matches) {
    for(const v of [...this.voices.values()])if(matches(v))this.releaseVoice(v);
  }
  mainMessage(port,bytes) {
    const type=bytes[0]&240,channel=(bytes[0]&15)+1;
    if(type!==224 && type!==176)return;
    // A user sending RPN/control reset on a member may change its bend range.
    if(type===176 && [6,38,96,97,121].includes(bytes[1]))this.configured.get(port)?.delete(channel);
    if(type===176 && ([0,6,32,38,96,97,98,99,100,101].includes(bytes[1])||bytes[1]>=120))return;
    const route=this.route(port,channel);
    if(type===224)route.bend=bytes[1]+128*bytes[2];
    else route.cc.set(bytes[1],bytes[2]);
    for(const v of [...this.voices.values()]){
      if(v.route!==route)continue;
      if(!v.mpe){
        if(type===224)this.bend(v);
        else this.send(port,[0xb0+v.member-1,bytes[1],bytes[2]]);
      }
      if(type===176 && bytes[1]===64 && bytes[2]<64 && !v.down)this.retire(v);
    }
  }
  clear(port) {
    this.releaseWhere(v=>!port || v.port===port);
    for(const [k,r] of this.routes)if(!port || r.port===port)this.routes.delete(k);
    if(port)this.configured.delete(port);
    else this.configured.clear();
  }
}
