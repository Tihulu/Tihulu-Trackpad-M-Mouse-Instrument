// SPDX-License-Identifier: AGPL-3.0-or-later
import {normalizeInstrumentProfile} from './instrument-profiles.js';

// Manual, one-to-one pairing. ICE uses local interfaces; neither SDP nor music
// is uploaded. The receiver makes the offer, and only the answerer sends MIDI.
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

export function validMidiPacket(bytes) {
  if (!(Array.isArray(bytes) || bytes instanceof Uint8Array)) return false;
  const s=bytes[0];
  if (!Number.isInteger(s) || s<0x80 || s>0xef) return false;
  const two=(s&0xf0)===0xc0 || (s&0xf0)===0xd0;
  return bytes.length===(two?2:3) &&
    Number.isInteger(bytes[1]) && bytes[1]>=0 && bytes[1]<128 &&
    (two || (Number.isInteger(bytes[2]) && bytes[2]>=0 && bytes[2]<128));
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
  constructor({onState=()=>{},onBytes=()=>{},onOpen=()=>{},onClose=()=>{},onProfile=()=>{},env=globalThis}={}) {
    this.onState=onState;this.onBytes=onBytes;this.onOpen=onOpen;this.onClose=onClose;this.env=env;
    this.onProfile=onProfile;this.profile=null;
    this.run=null;this.state='idle';
  }

  status(state) {
    if(this.state===state) return;
    this.state=state;
    this.onState(state);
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
    const leaving=()=>this.finish(run,'closed');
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
        const elapsed=this.env.performance.now()-run.lastPacket;
        if(elapsed>7000 || channel.bufferedAmount>MAX_BUFFER) {this.finish(run,'failed');return;}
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
        return;
      }
      if(run.role!=='receiver' || !(e.data instanceof ArrayBuffer) || e.data.byteLength>3) {
        this.finish(run,'failed');return;
      }
      const bytes=new Uint8Array(e.data);
      if(!validMidiPacket(bytes)){this.finish(run,'failed');return;}
      run.lastPacket=this.env.performance.now();
      this.onBytes(Array.from(bytes));
    });
    if(channel.readyState==='open')open();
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
      if(run.role==='sender')this.onProfile(null);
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
      if(run.role!=='sender' || typeof event.data!=='string' || event.data.length>MAX_PROFILE) {
        channel.close();return;
      }
      let message,profile;
      try {
        message=JSON.parse(event.data);
        if(!message || message.version!==1 || !Object.hasOwn(message,'profile'))throw new Error('invalid-profile');
        profile=message.profile===null ? null : normalizeInstrumentProfile(message.profile);
        if(message.profile!==null && !profile)throw new Error('invalid-profile');
      } catch {channel.close();return;}
      this.onProfile(profile);
    });
    if(channel.readyState==='open')open();
  }

  setProfile(value) {
    const profile=value===null ? null : normalizeInstrumentProfile(value);
    if(value!==null && !profile)return false;
    this.profile=profile;
    return this.sendProfile(this.run);
  }

  sendProfile(run) {
    const channel=run?.profileChannel;
    if(this.run!==run || !run?.opened || !run.profileReady || run.role!=='receiver' || channel?.readyState!=='open')return false;
    const payload=JSON.stringify({version:1,profile:this.profile});
    if(payload.length>MAX_PROFILE || channel.bufferedAmount>MAX_PROFILE*2){channel.close();return false;}
    if(run.profileSent===payload)return true;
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

  send(bytes) {
    const run=this.run;
    if(!run?.opened || run.role!=='sender' || run.channel.readyState!=='open' || !validMidiPacket(bytes))return false;
    if(run.channel.bufferedAmount>MAX_BUFFER){this.finish(run,'failed');return false;}
    try{run.channel.send(Uint8Array.from(bytes));return true;}
    catch{this.finish(run,'failed');return false;}
  }

  finish(run,state) {
    if(this.run!==run)return;
    this.run=null;run.abort.abort();run.removePageListener?.();
    this.env.clearInterval(run.heartbeat);this.env.clearTimeout(run.deadline);this.env.clearTimeout(run.disconnected);
    try {run.profileChannel?.close();run.channel?.close();} finally {run.pc.close();}
    if(run.role==='sender')this.onProfile(null);
    if(run.opened)this.onClose();
    this.status(state);
  }
  close(){if(this.run)this.finish(this.run,'closed');}
}
