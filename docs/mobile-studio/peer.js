// SPDX-License-Identifier: AGPL-3.0-or-later
import {normalizeInstrumentProfile} from './instrument-profiles.js';
import {openInternet} from './pairing-internet.js';

// Local WebRTC pairing only accepts host candidates. The optional Internet
// transport exchanges encrypted events and never accepts remote SDP.
const LABEL='tihulu-mobile-midi';
const PROTOCOL='tihulu-midi/1';
const PROFILE_LABEL='tihulu-instrument-profiles';
const PROFILE_PROTOCOL='tihulu-instrument-profiles/1';
const PROFILE_READY='ready';
const MAX_PROFILE=8192;
const PREFIX='TM1';
const MAX_SDP=16384;
const MAX_BUFFER=32768;
const PING='ping';
const PONG='pong';
// The receiver advertises this optional framing in the v1 profile. A sender
// that has not seen it must keep sending one ordinary channel message at a time.
const TIMED_MIDI=1;
const PANIC=Uint8Array.of(0x50,0x41,0x4e,0x31); // PAN1, never a MIDI packet
// Keep transport controls on the same ordered channel as live notes and panic.
// The epoch distinguishes a new opt-in from commands in flight at revocation.
const SEQUENCE=Uint8Array.of(0x53,0x45,0x51,0x31); // SEQ1
const SEQUENCE_HEADER=8; // magic + big-endian uint32 epoch
const MAX_SEQUENCE=SEQUENCE_HEADER+24*1024;
const MAX_MESSAGES=32;
const HEADER=10; // version, count, and one big-endian float64 sender time in ms
const MAX_FRAME=HEADER+3*MAX_MESSAGES;
const validTime=ms=>Number.isFinite(ms) && ms>=0 && ms<=Number.MAX_SAFE_INTEGER;
const packetLength=status=>(status&0xe0)===0xc0?2:3;

function validCommand(command) {
  return command && ['start','settings','stop'].includes(command.type) &&
    Number.isSafeInteger(command.id) && command.id>0 && (command.group===0 || command.group===1);
}

function encodeSequence(command,epoch) {
  if(!validCommand(command))return null;
  try {
    const json=JSON.stringify(command);
    if(json.length+SEQUENCE_HEADER>MAX_SEQUENCE)return null;
    const payload=new TextEncoder().encode(json);
    if(payload.length+SEQUENCE_HEADER>MAX_SEQUENCE)return null;
    const bytes=new Uint8Array(payload.length+SEQUENCE_HEADER);
    bytes.set(SEQUENCE);new DataView(bytes.buffer).setUint32(4,epoch);
    bytes.set(payload,SEQUENCE_HEADER);
    return bytes;
  } catch {return null;}
}

export function validMidiPacket(bytes) {
  if (!(Array.isArray(bytes) || bytes instanceof Uint8Array)) return false;
  const s=bytes[0];
  if (!Number.isInteger(s) || s<0x80 || s>0xef) return false;
  return bytes.length===packetLength(s) &&
    Number.isInteger(bytes[1]) && bytes[1]>=0 && bytes[1]<128 &&
    (bytes.length===2 || (Number.isInteger(bytes[2]) && bytes[2]>=0 && bytes[2]<128));
}

function encodeFrame({time,packets}) {
  const bytes=new Uint8Array(HEADER+packets.reduce((sum,p)=>sum+p.length,0));
  bytes[0]=TIMED_MIDI;bytes[1]=packets.length;
  new DataView(bytes.buffer).setFloat64(2,time);
  let offset=HEADER;
  for(const packet of packets){bytes.set(packet,offset);offset+=packet.length;}
  return bytes;
}

// Validate the whole frame before forwarding even the first note-on.
function decodeFrame(bytes) {
  const count=bytes[1];
  if(bytes[0]!==TIMED_MIDI || !count || count>MAX_MESSAGES ||
     bytes.length<HEADER+2*count || bytes.length>HEADER+3*count)return null;
  const time=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength).getFloat64(2);
  if(!validTime(time))return null;
  const packets=[];
  for(let offset=HEADER;offset<bytes.length;) {
    const packet=bytes.subarray(offset,offset+packetLength(bytes[offset]));
    if(!validMidiPacket(packet))return null;
    packets.push(Array.from(packet));offset+=packet.length;
  }
  return packets.length===count?{time,packets}:null;
}

const fail=code=>new Error(code);
function validSDP(sdp) {
  if (typeof sdp!=='string' || sdp.length>MAX_SDP || !/^v=0\r?\n/.test(sdp) ||
      /[^\t\x20-\x7e\r\n]/.test(sdp)) return false;
  const lines=sdp.split(/\r?\n/);
  const media=lines.filter(l=>l.startsWith('m='));
  return media.length===1 && /^m=application \d+ (?:UDP\/DTLS\/SCTP|DTLS\/SCTP) /.test(media[0]) &&
    lines.some(l=>l.startsWith('a=fingerprint:')) &&
    lines.some(l=>l.startsWith('a=ice-ufrag:')) &&
    lines.some(l=>l.startsWith('a=ice-pwd:')) &&
    lines.some(l=>l.startsWith('a=candidate:')) &&
    lines.filter(l=>l.startsWith('a=candidate:')).every(l=>/ typ host(?: |$)/.test(l));
}

function encode(role,id,sdp) {
  if (!validSDP(sdp)) throw fail('connection-failed');
  const payload=btoa(sdp).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
  return [PREFIX,role,id,payload].join('.');
}
function decode(text,role) {
  if (typeof text!=='string' || text.length>MAX_SDP*1.4+128) throw fail('invalid-code');
  const parts=text.trim().split('.');
  if (parts.length!==4 || parts[0]!==PREFIX || !['O','A'].includes(parts[1]) ||
      !/^[a-f0-9]{24}$/.test(parts[2]) || !/^[a-zA-Z0-9_-]+$/.test(parts[3])) throw fail('invalid-code');
  if (parts[1]!==role) throw fail('wrong-role');
  let sdp;
  try { sdp=atob(parts[3].replace(/-/g,'+').replace(/_/g,'/')); }
  catch { throw fail('invalid-code'); }
  if (!validSDP(sdp)) throw fail('invalid-code');
  return {id:parts[2],sdp};
}

function gather(pc,abort,env) {
  if (abort.aborted) return Promise.reject(fail('closed'));
  if (pc.iceGatheringState==='complete') return Promise.resolve();
  return new Promise((resolve,reject)=>{
    const changed=()=>{ if(pc.iceGatheringState==='complete') done(); };
    const ended=e=>{ if(e.candidate===null) done(); };
    const cancelled=()=>done(fail('closed'));
    const timeout=env.setTimeout(()=>done(fail('gather-timeout')),9000);
    function done(error) {
      pc.removeEventListener('icegatheringstatechange',changed);
      pc.removeEventListener('icecandidate',ended);
      abort.removeEventListener('abort',cancelled);
      env.clearTimeout(timeout);
      if (error) reject(error); else resolve();
    }
    pc.addEventListener('icegatheringstatechange',changed);
    pc.addEventListener('icecandidate',ended);
    abort.addEventListener('abort',cancelled,{once:true});
    changed();
  });
}

export class MidiPeer {
  constructor({onState=()=>{},onBytes=()=>{},onPanic=()=>{},onSequence=()=>{},onOpen=()=>{},onClose=()=>{},onProfile=()=>{},onSound=()=>{},onBank=()=>{},env=globalThis}={}) {
    this.onState=onState;this.onBytes=onBytes;this.onOpen=onOpen;this.onClose=onClose;this.env=env;
    this.onProfile=onProfile;this.profile=null;
    this.onSound=onSound;this.onBank=onBank;this.onPanic=onPanic;this.bank=false;
    this.onSequence=onSequence;this.computerSequencer=false;
    this.run=null;this.state='idle';
  }

  status(state) {
    if(this.state===state) return;
    this.state=state;
    this.onState(state);
  }

  get rttMs(){return this.run?.rttMs??null;}
  get canSequence(){return this.run?.role==='sender' && this.run.sequenceEpoch>0;}

  async internet(ticket='') {
    this.close();
    const role=ticket?'sender':'receiver';
    const run=this.run={role,abort:new AbortController(),internet:true,opened:false};
    const leaving=()=>{if(this.run===run)this.close();};
    this.env.addEventListener?.('pagehide',leaving);
    run.removePageListener=()=>this.env.removeEventListener?.('pagehide',leaving);
    this.status('gathering');
    try {
      const relay=await openInternet({env:this.env,signal:run.abort.signal,ticket,
        onOpen:()=>{
          if(this.run!==run)return;
          run.opened=true;run.profileReady=true;
          this.status('connected');
          this.onOpen(role);this.sendProfile(run);
        },
        onData:(kind,data)=>{
          if(this.run!==run || !run.opened)return false;
          if(role==='sender')return kind==='profile' && this.readProfile(run,data);
          if(kind==='midi' && validMidiPacket(data)){this.onBytes(data);return true;}
          if(kind==='midi-batch' && Array.isArray(data) && data.length<=MAX_FRAME &&
             data.every(v=>Number.isInteger(v) && v>=0 && v<=255))
            return this.readFrame(run,Uint8Array.from(data));
          if(kind==='sound' && Array.isArray(data)) {
            if(this.bank)this.onSound(data);
            return true;
          }
          return false;
        },
        onClose:reason=>this.finish(run,reason==='ended'?'closed':reason==='expired'?'expired':'failed')
      });
      this.check(run);run.relay=relay;
      if(!run.opened)this.status('waiting');
      return relay.ticket;
    }catch(e) {
      if(this.run===run)this.finish(run,e.message==='expired'?'expired':'failed');
      throw e;
    }
  }

  begin(role,id) {
    if(!this.env.RTCPeerConnection || this.env.isSecureContext===false || !this.env.crypto?.getRandomValues) {
      throw fail('unsupported');
    }
    this.close();
    const pc=new this.env.RTCPeerConnection({iceServers:[],iceCandidatePoolSize:0});
    const run={pc,id,role,abort:new AbortController(),channel:null,opened:false,
      heartbeat:null,deadline:null,disconnected:null,lastPacket:0};
    this.run=run;
    pc.addEventListener('connectionstatechange',()=>{
      if(this.run!==run)return;
      if(pc.connectionState==='failed' || pc.connectionState==='closed') this.finish(run,'failed');
    });
    pc.addEventListener('iceconnectionstatechange',()=>{
      if (this.run !== run) return;
      this.env.clearTimeout(run.disconnected);
      if (pc.iceConnectionState === 'failed') this.finish(run,'failed');
      if (pc.iceConnectionState === 'disconnected') {
        run.disconnected = this.env.setTimeout(()=>this.finish(run,'failed'),1800);
      }
    });
    pc.addEventListener('datachannel',event=>{
      if(this.run===run && event.channel.label===PROFILE_LABEL) {
        this.bindProfiles(run,event.channel);return;
      }
      if(this.run!==run || role!=='sender' || run.channel) {event.channel.close();return;}
      this.bind(run,event.channel);
    });
    const leaving=()=>{if(this.run===run)this.close();};
    this.env.addEventListener?.('pagehide',leaving);
    run.removePageListener=()=>this.env.removeEventListener?.('pagehide',leaving);
    this.status('gathering');
    return run;
  }

  bind(run,channel) {
    if(channel.label!==LABEL || channel.protocol!==PROTOCOL || !channel.ordered ||
       channel.maxRetransmits!=null || channel.maxPacketLifeTime!=null) {
      channel.close();this.finish(run,'failed');return;
    }
    run.channel=channel;
    channel.binaryType='arraybuffer';
    const open=()=>{
      if(this.run!==run || run.opened)return;
      run.opened=true;run.lastPacket=this.env.performance.now();
      this.env.clearTimeout(run.deadline);
      run.heartbeat=this.env.setInterval(()=>{
        if(this.run!==run)return;
        const now=this.env.performance.now(),elapsed=now-run.lastPacket;
        if(elapsed>7000 || channel.bufferedAmount>MAX_BUFFER) {this.finish(run,'failed');return;}
        // Keep one probe outstanding: v1 heartbeats have no sequence number.
        if(run.pingAt!=null)return;
        run.pingAt=now;
        try {channel.send(PING);} catch {this.finish(run,'failed');}
      },1500);
      this.status('connected');
      if (this.run === run) this.onOpen(run.role);
      this.sendProfile(run);
      // The phone opens the optional return channel only after MIDI is ready.
      // Earlier receivers reject extra channels while continuing their MIDI session.
      if (this.run===run && run.role==='sender') {
        try {
          this.bindProfiles(run,run.pc.createDataChannel(PROFILE_LABEL,{ordered:true,protocol:PROFILE_PROTOCOL}),true);
        } catch { /* Older peers can keep playing MIDI without profile discovery. */ }
      }
    };
    channel.addEventListener('open',open);
    channel.addEventListener('close',()=>this.finish(run,'closed'));
    channel.addEventListener('error',()=>this.finish(run,'failed'));
    channel.addEventListener('message',e=>{
      if(this.run!==run || channel.readyState!=='open')return;
      if(e.data===PING || e.data===PONG) {
        run.lastPacket=this.env.performance.now();
        if(e.data===PING){try{channel.send(PONG);}catch{this.finish(run,'failed');}}
        else if(run.pingAt!=null){run.rttMs=run.lastPacket-run.pingAt;run.pingAt=null;}
        return;
      }
      if(run.role!=='receiver' || !(e.data instanceof ArrayBuffer) ||
         e.data.byteLength>(run.sequenceEpoch?MAX_SEQUENCE:MAX_FRAME)) {
        this.finish(run,'failed');return;
      }
      const bytes=new Uint8Array(e.data);
      if(bytes.length>3) {
        if(!this.readFrame(run,bytes))this.finish(run,'failed');
        else run.lastPacket=this.env.performance.now();
        return;
      }
      if(!validMidiPacket(bytes)){this.finish(run,'failed');return;}
      run.lastPacket=this.env.performance.now();
      this.onBytes(Array.from(bytes));
    });
    if(channel.readyState==='open')open();
  }

  readFrame(run,bytes) {
    if(this.run!==run || !run.acceptTiming || !run.opened || run.role!=='receiver')return false;
    if(bytes.length===PANIC.length && PANIC.every((v,i)=>v===bytes[i])) {
      run.sequenceIds=null;
      this.onPanic();
      return true;
    }
    if(!run.internet && run.sequenceEpoch && SEQUENCE.every((v,i)=>v===bytes[i])) {
      if(bytes.length<=SEQUENCE_HEADER || bytes.length>MAX_SEQUENCE)return false;
      const epoch=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength).getUint32(4);
      if(!epoch || epoch>run.sequenceEpoch)return false;
      if(!run.acceptSequence || epoch!==run.sequenceEpoch)return true;
      try {
        const json=new TextDecoder('utf-8',{fatal:true}).decode(bytes.subarray(SEQUENCE_HEADER));
        const command=JSON.parse(json);
        if(!validCommand(command))return false;
        const ids=run.sequenceIds??=[0,0];
        if(command.type==='start' && command.id>ids[command.group])ids[command.group]=command.id;
        if(command.type==='stop' && ids[command.group]===command.id)ids[command.group]=0;
        this.onSequence(command);
        return true;
      }catch{return false;}
    }
    const frame=decodeFrame(bytes);
    if(!frame)return false;
    for(const packet of frame.packets) {
      if(this.run!==run)return false;
      this.onBytes(packet,frame.time);
    }
    return true;
  }

  bindProfiles(run,channel,created=false) {
    if(this.run!==run || run.profileChannel || (!created && run.role!=='receiver') ||
       channel.label!==PROFILE_LABEL || channel.protocol!==PROFILE_PROTOCOL || !channel.ordered ||
       channel.maxRetransmits!=null || channel.maxPacketLifeTime!=null) {
      channel.close();return;
    }
    run.profileChannel=channel;
    const clear=()=>{
      if(this.run!==run || run.profileChannel!==channel)return;
      run.profileChannel=null;run.profileSent=null;run.profileReady=false;
      if(run.role==='sender'){run.timed=false;run.sequenceEpoch=0;this.onProfile(null);this.onBank(false);}
      else {
        this.revokeSequence(run);
        if(this.bank)this.onSound(['panic']);
      }
    };
    const open=()=>{
      if(this.run!==run || run.profileChannel!==channel)return;
      if(run.role==='sender') {
        try {channel.send(PROFILE_READY);} catch {channel.close();}
      } else this.sendProfile(run);
    };
    channel.addEventListener('open',open);
    channel.addEventListener('close',clear);
    channel.addEventListener('error',()=>{clear();channel.close();});
    channel.addEventListener('message',event=>{
      if(this.run!==run || run.profileChannel!==channel || channel.readyState!=='open')return;
      if(run.role==='receiver' && event.data===PROFILE_READY) {
        run.profileReady=true;this.sendProfile(run);return;
      }
      if(typeof event.data!=='string' || event.data.length>MAX_PROFILE) {
        channel.close();return;
      }
      try {
        const message=JSON.parse(event.data);
        if(run.role==='receiver' && Array.isArray(message) && event.data.length<=1024) {
          if(this.bank)this.onSound(message);
        }else if(run.role!=='sender' || !this.readProfile(run,message))channel.close();
      }catch{channel.close();}
    });
    if(channel.readyState==='open')open();
  }

  readProfile(run,message) {
    if(!message || message.version!==1 || !Object.hasOwn(message,'profile'))return false;
    const profile=message.profile===null?null:normalizeInstrumentProfile(message.profile);
    if(message.profile!==null && !profile)return false;
    run.timed=message.timedMidi===TIMED_MIDI;
    const before=run.sequenceEpoch;
    run.sequenceEpoch=(!run.internet && run.timed && message.computerSequencer===1 &&
      Number.isInteger(message.sequenceEpoch) && message.sequenceEpoch>0 && message.sequenceEpoch<=0xffffffff)
        ?message.sequenceEpoch:0;
    this.onProfile(profile);
    const enabled=message.bank===true;
    if(run.mirror!==enabled || before!==run.sequenceEpoch){run.mirror=enabled;this.onBank(enabled);}
    return true;
  }

  revokeSequence(run) {
    run.acceptSequence=false;
    const active=run.sequenceIds?.some(Boolean);
    run.sequenceIds=null;
    if(active)this.onPanic();
  }

  setComputerSequencer(value) {
    this.computerSequencer=Boolean(value);
    if(!this.computerSequencer && this.run?.role==='receiver')this.revokeSequence(this.run);
    return this.sendProfile(this.run);
  }

  sendSequence(command) {
    const run=this.run;
    if(!this.canSequence || !run.opened)return false;
    const bytes=encodeSequence(command,run.sequenceEpoch);
    const limit=run.pc.sctp?.maxMessageSize;
    const stop=command?.type==='stop' && validCommand(command);
    // Avoid starting a score that would overflow the MIDI buffer. Stop
    // gets priority, with a disconnect as the final all-notes-off fallback.
    if(bytes && !(limit>0 && bytes.length>limit) && this.flush(run) && this.run===run &&
       (stop || run.channel.bufferedAmount+bytes.length<=MAX_BUFFER) && this.write(run,bytes,true))return true;
    if(stop)this.finish(run,'failed');
    return false;
  }

  setBank(value) {
    this.bank=Boolean(value);
    this.sendProfile(this.run);
  }

  sendSound(event) {
    const run=this.run;
    if(!run?.opened || !run.mirror || run.role!=='sender' || !Array.isArray(event))return false;
    if(run.internet)return run.relay.send('sound',event);
    const channel=run.profileChannel;
    if(channel?.readyState!=='open')return false;
    if(channel.bufferedAmount>MAX_BUFFER){channel.close();return false;}
    try {channel.send(JSON.stringify(event));return true;}catch{channel.close();return false;}
  }

  setProfile(value) {
    const profile=value===null ? null : normalizeInstrumentProfile(value);
    if(value!==null && !profile)return false;
    this.profile=profile;
    return this.sendProfile(this.run);
  }

  sendProfile(run) {
    const channel=run?.profileChannel;
    if(this.run!==run || !run?.opened || !run.profileReady || run.role!=='receiver')return false;
    if(!run.internet && channel?.readyState!=='open')return false;
    const snapshot={version:1,profile:this.profile,bank:this.bank,timedMidi:TIMED_MIDI};
    if(!run.internet && this.computerSequencer) {
      if(!run.acceptSequence)run.sequenceEpoch=(run.sequenceEpoch || 0)+1;
      run.acceptSequence=true;
      snapshot.computerSequencer=1;snapshot.sequenceEpoch=run.sequenceEpoch;
    }
    const payload=JSON.stringify(snapshot);
    if(payload.length>MAX_PROFILE || channel?.bufferedAmount>MAX_PROFILE*2){channel?.close();return false;}
    if(run.profileSent===payload)return true;
    // A final negotiated frame may still be in flight on the MIDI channel
    // after its separate metadata channel closes.
    run.acceptTiming=true;
    if(run.internet) {
      if(!run.relay.send('profile',snapshot))return false;
      run.profileSent=payload;return true;
    }
    try {channel.send(payload);run.profileSent=payload;return true;}
    catch {channel.close();return false;}
  }

  check(run) { if(this.run!==run)throw fail('closed'); }
  problem(run,error) {
    if(this.run!==run)return fail('closed');
    this.finish(run,'failed');
    return ['invalid-code','wrong-role','gather-timeout','closed'].includes(error?.message)?
      error:fail('connection-failed');
  }

  async makeOffer() {
    if(!this.env.crypto?.getRandomValues)throw fail('unsupported');
    const token=this.env.crypto.getRandomValues(new Uint8Array(12));
    const id=Array.from(token,b=>b.toString(16).padStart(2,'0')).join('');
    const run=this.begin('receiver',id);
    try{
      const dc=run.pc.createDataChannel(LABEL,{ordered:true,protocol:PROTOCOL});
      this.bind(run,dc);
      const offer=await run.pc.createOffer();this.check(run);
      await run.pc.setLocalDescription(offer);this.check(run);
      await gather(run.pc,run.abort.signal,this.env);this.check(run);
      const code=encode('O',run.id,run.pc.localDescription.sdp);
      this.status('waiting');return code;
    }catch(error){throw this.problem(run,error);}
  }

  async answer(code) {
    const offer=decode(code,'O');
    const run=this.begin('sender',offer.id);
    try {
      await run.pc.setRemoteDescription({type:'offer',sdp:offer.sdp});this.check(run);
      const answer=await run.pc.createAnswer();this.check(run);
      await run.pc.setLocalDescription(answer);this.check(run);
      await gather(run.pc,run.abort.signal,this.env);this.check(run);
      const encoded=encode('A',run.id,run.pc.localDescription.sdp);
      if(!run.opened)this.status('waiting');
      return encoded;
    }catch(error){throw this.problem(run,error);}
  }

  async accept(code) {
    const answer=decode(code,'A'),run=this.run;
    if(!run || run.role!=='receiver' || this.state!=='waiting')throw fail('wrong-role');
    if(answer.id!==run.id)throw fail('invalid-code');
    this.status('connecting');
    try{
      await run.pc.setRemoteDescription({type:'answer',sdp:answer.sdp});this.check(run);
      if(!run.opened)run.deadline=this.env.setTimeout(()=>this.finish(run,'failed'),16000);
    }catch(error){throw this.problem(run,error);}
  }

  send(bytes,timestampMs) {
    const run=this.run;
    if(!run?.opened || run.role!=='sender' || !validMidiPacket(bytes))return false;
    const timed=run.timed && validTime(timestampMs);
    if(run.batch && (!timed || run.batch.time!==timestampMs) && !this.flush(run))return false;
    if(this.run!==run)return false;
    if(!timed)return this.write(run,bytes,false);
    if(!run.internet && !this.writable(run))return false;
    if(!run.batch) {
      const batch=run.batch={time:timestampMs,packets:[]};
      queueMicrotask(()=>{if(this.run===run && run.batch===batch)this.flush(run);});
    }
    run.batch.packets.push(Array.from(bytes));
    return run.batch.packets.length<MAX_MESSAGES || this.flush(run);
  }

  panic() {
    const run=this.run;
    if(!run?.opened || run.role!=='sender' || !run.timed || !this.flush(run))return false;
    return this.run===run && this.write(run,PANIC,true);
  }

  flush(run) {
    if(!run.batch)return true;
    const batch=run.batch;run.batch=null;
    return this.write(run,encodeFrame(batch),true);
  }

  writable(run) {
    if(run.channel.readyState!=='open')return false;
    if(run.channel.bufferedAmount>MAX_BUFFER){this.finish(run,'failed');return false;}
    return true;
  }

  write(run,bytes,timed) {
    if(run.internet)return run.relay.send(timed?'midi-batch':'midi',Array.from(bytes));
    if(!this.writable(run))return false;
    try{run.channel.send(timed?bytes:Uint8Array.from(bytes));return true;}
    catch{this.finish(run,'failed');return false;}
  }

  finish(run,state) {
    if(this.run!==run)return;
    this.run=null;run.batch=null;run.abort.abort();run.removePageListener?.();
    this.env.clearInterval(run.heartbeat);this.env.clearTimeout(run.deadline);this.env.clearTimeout(run.disconnected);
    try {run.profileChannel?.close();run.channel?.close();} finally {run.pc?.close();}
    if(run.role==='sender'){this.onProfile(null);this.onBank(false);}
    if(run.opened)this.onClose();
    this.status(state);
  }
  close(){
    const run=this.run;
    if(!run)return;
    this.flush(run);
    this.finish(run,'closed');
  }
}
