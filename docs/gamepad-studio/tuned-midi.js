// SPDX-License-Identifier: AGPL-3.0-or-later
// The receiving instrument listens to the player's main and reserved voice channels.
// Only a fractional pitch borrows a channel. Its bend is never sent to the main channel.
export class TunedMidi {
  constructor({send, remember, busy, onFull}) {
    this.send = send; this.remember = remember; this.busy = busy; this.onFull = onFull;
    this.voices = new Map();
    this.routes = new Map();
  }
  route(port, channel) {
    const id = JSON.stringify([port, channel]);
    if (!this.routes.has(id)) this.routes.set(id, {port,channel, bend:8192, cc:new Map()});
    return this.routes.get(id);
  }
  bend(voice) {
    const amount = Math.max(0,Math.min(16383, voice.route.bend + Math.round(voice.offset * 4096)));
    return this.send(voice.port,[0xe0+voice.member-1,amount&127,amount>>7]);
  }
  noteOn(port,channel,pitch,velocity,owner,members) {
    this.releaseOwner(owner);
    const member = members.find(candidate => !this.busy(port,candidate) &&
      ![...this.voices.values()].some(v=>v.port===port && v.member===candidate));
    if (!member) { this.onFull(); return false; }
    const note=Math.round(pitch), route=this.route(port,channel);
    const v={port,member,note,offset:pitch-note,route,owner,down:true};
    // Reset the reusable member's continuous controls. Master controls already
    // received on the source channel apply before the new note starts.
    for(const [cc,value] of route.cc) this.send(port,[0xb0+member-1,cc,value]);
    if(!this.bend(v))return false;
    if(!this.send(port,[0x90+member-1,note,velocity])){
      this.send(port,[0xe0+member-1,0,64]);return false;
    }
    this.voices.set(owner,v);
    return true;
  }
  noteOff(owner) {
    const v=this.voices.get(owner);if(!v)return false;
    if(v.down && !this.send(v.port,[0x80+v.member-1,v.note,0]))this.remember(v.port,v.member,v.note);
    v.down=false;
    if((v.route.cc.get(64)||0)<64)this.retire(v);
    return true;
  }
  retire(v) {
    this.voices.delete(v.owner);
    if(!this.send(v.port,[0xe0+v.member-1,0,64]))this.remember(v.port,v.member,undefined,'pitch');
    const defaults={1:0,7:127,10:64,11:127,64:0,74:104,91:10,93:0};
    for(const cc of v.route.cc.keys()) this.send(v.port,[0xb0+v.member-1,cc,defaults[cc]??0]);
  }
  releaseOwner(owner) {
    const v=this.voices.get(owner);if(!v)return;
    if(v.down && !this.send(v.port,[0x80+v.member-1,v.note,0]))this.remember(v.port,v.member,v.note);
    this.send(v.port,[0xb0+v.member-1,64,0]);this.retire(v);
  }
  releaseWhere(matches) {
    for(const v of [...this.voices.values()])if(matches(v))this.releaseOwner(v.owner);
  }
  mainMessage(port,bytes) {
    const type=bytes[0]&240,channel=(bytes[0]&15)+1;
    if(type!==224 && type!==176)return;
    // Channel mode, bank select, RPN and data entry have device-specific meanings.
    if(type===176 && ([0,6,32,38,96,97,98,99,100,101].includes(bytes[1])||bytes[1]>=120))return;
    const route=this.route(port,channel);
    if(type===224)route.bend=bytes[1]+128*bytes[2];
    else route.cc.set(bytes[1],bytes[2]);
    for(const v of [...this.voices.values()]){
      if(v.route!==route)continue;
      if(type===224)this.bend(v);
      else{
        this.send(port,[0xb0+v.member-1,bytes[1],bytes[2]]);
        if(bytes[1]===64 && bytes[2]<64 && !v.down)this.retire(v);
      }
    }
  }
  clear(port) {
    this.releaseWhere(v=>!port || v.port===port);
    for(const [k,r] of this.routes)if(!port || r.port===port)this.routes.delete(k);
  }
}
