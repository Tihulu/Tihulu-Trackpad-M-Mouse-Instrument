import {test} from 'node:test';
import assert from 'node:assert/strict';
import {MidiPeer, validMidiPacket} from '../../docs/mobile-studio/peer.js';

const sdp = [
  'v=0', 'o=- 0 0 IN IP4 127.0.0.1', 's=-', 't=0 0',
  'm=application 9 UDP/DTLS/SCTP webrtc-datachannel', 'a=ice-ufrag:test',
  'a=ice-pwd:0123456789abcdefghijklmnop',
  'a=fingerprint:sha-256 ' + Array(32).fill('A0').join(':'),
  'a=candidate:1 1 UDP 12345 laptop.local 41320 typ host', 'a=sctp-port:5000', ''
].join('\r\n');
const event = (type,fields = {})=>Object.assign(new Event(type),fields);
const withPayload = (code,payload) => {
  const parts=code.split('.');
  parts[3]=Buffer.from(payload).toString('base64url');
  return parts.join('.');
};

class Endpoint extends EventTarget {
  constructor(label,opts){
    super();
    Object.assign(this, {label,...opts,readyState:'connecting',bufferedAmount:0,maxRetransmits:null,
      maxPacketLifeTime:null,other:null,sent:[]});
  }
  open() {this.readyState='open';this.dispatchEvent(event('open'));}
  send(data) {
    this.sent.push(data);
    if (!this.other || this.other.readyState!=='open') return;
    const copy = typeof data === 'string' ? data : Uint8Array.from(data).buffer;
    this.other.dispatchEvent(event('message',{data:copy}));
  }
  close() {
    if (this.readyState === 'closed') return;
    this.readyState='closed';this.dispatchEvent(event('close'));
    this.other?.close();
  }
}

let id=0;
function machine({gather=true}={}) {
  const env=new EventTarget(),connections=[],timers=new Map(),rtcConfig=[];
  let now=0,next=0;
  const timer=(fn,delay,repeat)=>{const key=++next;timers.set(key,{fn,due:now+delay,delay,repeat});return key;};
  class PC extends EventTarget {
    constructor(cfg){super();connections.push(this);rtcConfig.push(cfg);this.channels=[];this.iceGatheringState=gather?'complete':'new';}
    async createOffer(){return {type:'offer',sdp};}
    async createAnswer(){return {type:'answer',sdp};}
    async setLocalDescription(value){this.localDescription=value;}
    async setRemoteDescription(value){this.remoteDescription=value;}
    createDataChannel(label,opts){this.data=new Endpoint(label,opts);this.channels.push(this.data);return this.data;}
    close(){this.closed=true;}
  }
  Object.assign(env,{isSecureContext:true,crypto:{getRandomValues:array=>array.fill(++id)},RTCPeerConnection:PC,
    performance:{now:()=>now},setTimeout:(fn,ms)=>timer(fn,ms,false),clearTimeout:k=>timers.delete(k),
    setInterval:(fn,ms)=>timer(fn,ms,true),clearInterval:k=>timers.delete(k)});
  const trace={states:[],roles:[],bytes:[],profiles:[],closed:0};
  const peer=new MidiPeer({env,onState:s=>trace.states.push(s),onOpen:r=>trace.roles.push(r),
    onBytes:b=>trace.bytes.push(b),onClose:()=>trace.closed++,onProfile:p=>trace.profiles.push(p)});
  function tick(ms) {
    const until=now+ms;
    while(true){
      const entry=[...timers.entries()].filter(([,t])=>t.due<=until).sort((a,b)=>a[1].due-b[1].due)[0];
      if(!entry)break;
      const [k,t]=entry;now=t.due;
      if(t.repeat)t.due+=t.delay; else timers.delete(k);
      t.fn();
    }
    now=until;
  }
  return {env,connections,rtcConfig,timers,trace,peer,tick};
}

async function pair() {
  const r=machine(),s=machine();
  const offer=await r.peer.makeOffer(),answer=await s.peer.answer(offer);
  await r.peer.accept(answer);
  const rc=r.connections[0].data,sc=new Endpoint(rc.label,{protocol:rc.protocol,ordered:true});
  s.connections[0].dispatchEvent(event('datachannel',{channel:sc}));
  rc.other=sc;sc.other=rc;rc.open();sc.open();
  return {r,s,rc,sc};
}

test('supports all and only complete MIDI channel-voice packets',()=>{
  for (let ch=0;ch<16;ch++) {
    for (const high of [0x80,0x90,0xa0,0xb0,0xe0])assert.equal(validMidiPacket([high+ch,0,127]),true);
    for (const high of [0xc0,0xd0])assert.equal(validMidiPacket(Uint8Array.from([high+ch,100])),true);
  }
  for (const invalid of [null,{},[],[0xf0,0,0],[0xf8],[0x92,60],[0x92,-1,9],[0x92,128,9],
    [0x92,2,NaN],[0x92,2,2.5],[0x92,2,9,0],[0xc2,8,7],[128.5,1,1],{0:144,1:12,2:65,length:3}]) {
    assert.equal(validMidiPacket(invalid),false);
  }
});

test('manual receiver offer and mobile answer forward exact ordered channel MIDI and close once',async()=>{
  const {r,s}=await pair();
  assert.deepEqual(r.rtcConfig,[{iceServers:[],iceCandidatePoolSize:0}]);
  assert.deepEqual(r.trace.roles,['receiver']);assert.deepEqual(s.trace.roles,['sender']);
  assert.deepEqual(r.trace.states,['gathering','waiting','connecting','connected']);
  for (const bytes of [[0x92,60,102],[0xb2,11,92],[0xe2,0,64],[0xc2,5],[0x82,60,0]]) {
    assert.equal(s.peer.send(bytes),true);assert.deepEqual(r.trace.bytes.at(-1),bytes);
  }
  assert.equal(s.peer.send([0xf0,0,0xf7]),false);assert.equal(r.peer.send([0x92,60,99]),false);
  r.tick(4500);s.tick(4500);assert.equal(r.trace.bytes.length,5);
  s.peer.close();s.peer.close();
  assert.equal(r.peer.state,'closed');assert.equal(r.trace.closed,1);assert.equal(s.trace.closed,1);
  assert.equal(s.peer.send([0x82,60,0]),false);assert.equal(r.timers.size+s.timers.size,0);
});

test('SDP codes reject corrupt, mismatched, audio-bearing and non-local candidate payloads without disturbing a pending offer',async()=>{
  const r=machine(),s=machine();const offer=await r.peer.makeOffer(),answer=await s.peer.answer(offer);
  assert.match(offer,/^TM1\.O\.[a-f0-9]{24}\.[A-Za-z0-9_-]+$/);
  await assert.rejects(r.peer.accept(offer),/wrong-role/);
  const different=machine(),differentOffer=await different.peer.makeOffer(),other=machine(),otherAnswer=await other.peer.answer(differentOffer);
  await assert.rejects(r.peer.accept(otherAnswer),/invalid-code/);
  for (const bad of ['bad-code',' '.repeat(24000),withPayload(offer,sdp+'m=audio 9 UDP/TLS/RTP/SAVPF 96\r\n'),
    withPayload(offer,sdp.replace('typ host','typ relay')),withPayload(offer,sdp.replace('a=fingerprint:','a=unknown:')),
    withPayload(offer,sdp.replace('v=0','v=1')),withPayload(offer,sdp+'a=x:\x00')]) {
    await assert.rejects(s.peer.answer(bad),/invalid-code/);
  }
  assert.equal(r.peer.state,'waiting');assert.equal(s.peer.state,'waiting');
  await r.peer.accept(answer);assert.equal(r.peer.state,'connecting');
  await assert.rejects(r.peer.accept(answer),/wrong-role/);
  for(const m of [r,s,different,other])m.peer.close();
});

test('cancelling pending ICE releases resources and stale events cannot close a replacement',async()=>{
  const m=machine({gather:false});
  const opening=m.peer.makeOffer();await new Promise(resolve=>setImmediate(resolve));
  assert.equal(m.timers.size,1);const pc=m.connections[0];m.peer.close();
  await assert.rejects(opening,/closed/);
  assert.equal(m.timers.size,0);assert.equal(pc.closed,true);assert.equal(m.trace.closed,0);
  const next=m.peer.makeOffer();await new Promise(resolve=>setImmediate(resolve));m.tick(9500);
  await assert.rejects(next,/gather-timeout/);assert.equal(m.peer.state,'failed');
  pc.dispatchEvent(event('iceconnectionstatechange'));assert.equal(m.peer.state,'failed');
});

test('network failure, event loss and backpressure release the receiver and suppress stale packets',async()=>{
  const {r,s,rc}=await pair();
  const pc=r.connections[0];pc.iceConnectionState='disconnected';pc.dispatchEvent(event('iceconnectionstatechange'));
  r.tick(500);pc.iceConnectionState='connected';pc.dispatchEvent(event('iceconnectionstatechange'));r.tick(2000);
  assert.equal(r.peer.state,'connected');
  pc.iceConnectionState='disconnected';pc.dispatchEvent(event('iceconnectionstatechange'));r.tick(1800);
  assert.equal(r.peer.state,'failed');assert.equal(r.trace.closed,1);assert.equal(s.trace.closed,1);
  rc.dispatchEvent(event('message',{data:Uint8Array.from([0x90,60,80]).buffer}));assert.equal(r.trace.bytes.length,0);
  const other=await pair();other.sc.bufferedAmount=100000;
  assert.equal(other.s.peer.send([0xe3,0,64]),false);assert.equal(other.r.trace.closed,1);
  const silent=await pair();silent.rc.other=null;silent.r.tick(7600);
  assert.equal(silent.r.peer.state,'failed');assert.equal(silent.r.timers.size,0);silent.s.peer.close();
});

test('malformed incoming MIDI and reversed channel direction end the pair without forwarding them',async()=>{
  for(const invalid of [[0xf0,1,0xf7],[0x90,1],[0x90,128,80],[0x90,60,89,1]]) {
    const {r,sc}=await pair();sc.send(Uint8Array.from(invalid));
    assert.equal(r.trace.closed,1);assert.equal(r.trace.bytes.length,0);
  }
  const {r,rc,s}=await pair();rc.send(Uint8Array.from([0x90,60,90]));assert.equal(s.peer.state,'failed');assert.equal(r.trace.bytes.length,0);
});

test('page departure and accept timeout close the peer; insecure context has a precise error',async()=>{
  const {r,s}=await pair();s.env.dispatchEvent(event('pagehide'));assert.equal(r.trace.closed,1);assert.equal(s.timers.size,0);
  const a=machine(),b=machine();await a.peer.accept(await b.peer.answer(await a.peer.makeOffer()));
  a.tick(16001);assert.equal(a.peer.state,'failed');assert.equal(a.trace.closed,0);b.peer.close();
  const c=machine();c.env.isSecureContext=false;await assert.rejects(c.peer.makeOffer(),/unsupported/);assert.equal(c.connections.length,0);
});


const profile = (family='mellotron',name='Vintage Mellotron') => ({version:1,profiles:[{channel:0,family,name,source:'host-track'}]});
function profileChannel({r,s},ready=true) {
  const phone=s.connections[0].channels.find(channel=>channel.label==='tihulu-instrument-profiles');
  const desktop=new Endpoint(phone.label,{protocol:phone.protocol,ordered:true});
  r.connections[0].dispatchEvent(event('datachannel',{channel:desktop}));
  phone.other=desktop;desktop.other=phone;
  desktop.open();if(ready)phone.open();
  return {phone,desktop};
}

test('receiver profile snapshots arrive initially, update and clear without sharing the MIDI channel',async()=>{
  const paired=await pair(),{r,s}=paired;
  assert.equal(r.peer.setProfile(profile()),false); // Stored until the optional channel opens.
  const {phone,desktop}=profileChannel(paired);
  assert.deepEqual(s.trace.profiles,[profile()]);
  assert.deepEqual(r.trace.bytes,[]);
  assert.equal(r.peer.setProfile(profile('winds','Studio Flute')),true);
  assert.deepEqual(s.trace.profiles.at(-1),profile('winds','Studio Flute'));
  const before=desktop.sent.length;
  r.peer.setProfile(profile('winds','Studio Flute'));
  assert.equal(desktop.sent.length,before);
  r.peer.setProfile(null);assert.equal(s.trace.profiles.at(-1),null);
  s.peer.send([0x92,64,99]);assert.deepEqual(r.trace.bytes,[[0x92,64,99]]);
  assert.ok(paired.rc.sent.every(packet=>typeof packet!=='string' || packet==='ping' || packet==='pong'));
  s.peer.close();assert.equal(phone.readyState,'closed');assert.equal(desktop.readyState,'closed');
});

test('an earlier receiver closing the optional metadata channel leaves both MIDI players connected',async()=>{
  const {r,s}=await pair();
  // Original TM1 receivers reject every extra datachannel with channel.close().
  const optional=s.connections[0].channels.find(channel=>channel.label==='tihulu-instrument-profiles');
  optional.close();
  assert.equal(s.peer.state,'connected');assert.equal(r.peer.state,'connected');
  assert.equal(s.peer.send([0xb0,64,127]),true);
  assert.deepEqual(r.trace.bytes,[[0xb0,64,127]]);
  r.tick(4500);s.tick(4500);
  assert.equal(s.peer.state,'connected');
  s.peer.close();
});

test('invalid profile data and reversed direction close only the metadata channel',async()=>{
  for(const payload of ['bad JSON',JSON.stringify({version:2,profile:profile()}),
    JSON.stringify({version:1,profile:{version:1,profiles:[{channel:17,family:'mellotron',name:'Bad',source:'host-track'}]}}),
    JSON.stringify({version:1,profile:{version:1,profiles:[{channel:0,family:'unknown',name:'Bad',source:'host-track'}]}}),
    'x'.repeat(8193),Uint8Array.from([0x90,60,99])]) {
    const paired=await pair(),{r,s}=paired,{desktop,phone}=profileChannel(paired);
    desktop.send(payload);
    assert.equal(phone.readyState,'closed');
    assert.equal(s.trace.profiles.at(-1),null);
    assert.equal(s.peer.send([0x90,60,99]),true);
    assert.deepEqual(r.trace.bytes,[[0x90,60,99]]);
    s.peer.close();
  }
  const paired=await pair(),{phone}=profileChannel(paired);
  phone.send(JSON.stringify({version:1,profile:profile()}));
  assert.equal(phone.readyState,'closed');
  assert.equal(paired.s.peer.send([0x80,60,0]),true);
  paired.s.peer.close();
});

test('metadata pressure, disconnect and stale snapshots cannot retain a previous instrument',async()=>{
  const paired=await pair(),{r,s}=paired,{phone,desktop}=profileChannel(paired);
  r.peer.setProfile(profile());
  desktop.bufferedAmount=17000;
  assert.equal(r.peer.setProfile(profile('synth','Alchemy')),false);
  assert.equal(s.trace.profiles.at(-1),null);
  assert.equal(s.peer.send([0xe0,0,64]),true);
  s.peer.close();
  const snapshot=JSON.stringify({version:1,profile:profile()});
  const count=s.trace.profiles.length;
  phone.dispatchEvent(event('message',{data:snapshot}));
  assert.equal(s.trace.profiles.length,count);
  await s.peer.answer(await r.peer.makeOffer());
  phone.dispatchEvent(event('message',{data:snapshot}));
  assert.equal(s.trace.profiles.length,count);
  r.peer.close();s.peer.close();
});


test('receiver waits for the phone listener and publishes the latest profile after its ready request',async()=>{
  const paired=await pair(),{r,s}=paired;
  r.peer.setProfile(profile());
  const {phone,desktop}=profileChannel(paired,false);
  assert.deepEqual(desktop.sent,[]);
  r.peer.setProfile(profile('winds','Studio Flute'));
  assert.deepEqual(desktop.sent,[]);
  phone.open();
  assert.deepEqual(s.trace.profiles,[profile('winds','Studio Flute')]);
  assert.equal(desktop.sent.length,1);
  s.peer.close();
});

test('negotiated groups retain one exact sender time, raw and manual packets stay synchronous',async()=>{
  const p=await pair(),{s,r,sc}=p,events=[];
  r.peer.onBytes=(...event)=>events.push(event);
  const raw=[144,60,99],time=924117.125;
  s.peer.send(raw,time);
  assert.deepEqual(events,[[raw]]);
  assert.equal(s.peer.panic(),false);
  const {desktop}=profileChannel(p);
  const notes=[[144,50,105],[144,57,105],[144,62,105],[144,65,105],[145,50,110],[146,38,110]];
  for(const note of notes){
    const copy=[...note];
    assert.ok(s.peer.send(copy,time));copy[1]=2;
  }
  assert.equal(sc.sent.length,1);
  await Promise.resolve();
  assert.equal(sc.sent.length,2);
  assert.deepEqual(events.slice(1),notes.map(note=>[note,time]));
  s.peer.send([129,50,0],time+100);
  s.peer.send([130,38,0],time+101);
  s.peer.send([193,5],time+101);
  s.peer.send([208,89]);
  assert.deepEqual(events.slice(-4),[
    [[129,50,0],time+100],[[130,38,0],time+101],[[193,5],time+101],[[208,89]]
  ]);
  assert.equal(sc.sent.length,5);
  for(const bad of [NaN,-1,Infinity,null,'23',1e100]){
    s.peer.send([128,60,0],bad);
    assert.deepEqual(events.at(-1),[[128,60,0]]);
  }
  desktop.send(JSON.stringify({version:1,profile:null,bank:false}));
  assert.equal(s.peer.panic(),false);
  s.peer.send(raw,time);
  assert.deepEqual(events.at(-1),[raw]);
  const count=sc.sent.length;await Promise.resolve();
  assert.equal(sc.sent.length,count);
  s.peer.close();
});

test('panic follows queued MIDI and never forwards a channel-wide command',async()=>{
  const p=await pair(),{s,r,sc}=p,events=[];
  profileChannel(p);
  r.peer.onBytes=(...event)=>events.push(event);
  r.peer.onPanic=()=>events.push('panic');
  assert.equal(r.peer.panic(),false);
  for(let note=0;note<33;note++)s.peer.send([145,note,89],0);
  assert.equal(sc.sent.length,1);
  assert.ok(s.peer.panic());
  assert.equal(sc.sent.length,3);
  assert.equal(events.length,34);
  assert.deepEqual(events.slice(-2),[[[145,32,89],0],'panic']);
  s.peer.send([129,32,0],56.5);s.peer.close();
  assert.deepEqual(events.at(-1),[[129,32,0],56.5]);
  await Promise.resolve();
  assert.equal(events.length,35);
  const other=await pair();
  other.sc.send(sc.sent[2]);
  assert.equal(other.r.peer.state,'failed');
});

test('invalid, oversized or unannounced frames never deliver partial MIDI',async()=>{
  const source=await pair();profileChannel(source);
  source.s.peer.send([144,50,90],45);source.s.peer.send([145,38,105],45);
  await Promise.resolve();
  const valid=source.sc.sent[0];source.s.peer.close();
  for(const change of [
    frame=>{frame[0]=2;},frame=>{frame[1]=1;},frame=>{frame[1]=33;},
    frame=>{frame[frame.length-1]=255;},
    frame=>new DataView(frame.buffer).setFloat64(2,Infinity),
    frame=>new DataView(frame.buffer).setFloat64(2,-1),
    frame=>new DataView(frame.buffer).setFloat64(2,NaN),
    frame=>frame.slice(0,-1),()=>new Uint8Array(107),null
  ]){
    const p=await pair(),frame=valid.slice();
    if(change)profileChannel(p);
    p.sc.send(change?.(frame)??frame);
    assert.deepEqual(p.r.trace.bytes,[]);
    assert.equal(p.r.peer.state,'failed');
  }
});

test('network failure discards unsent attacks and a closing receiver stops mid-batch',async()=>{
  const p=await pair();profileChannel(p);
  p.s.peer.send([144,60,100],15);
  p.sc.dispatchEvent(event('error'));
  await Promise.resolve();
  assert.equal(p.sc.sent.length,0);
  const q=await pair();profileChannel(q);
  q.r.peer.onBytes=bytes=>{q.r.trace.bytes.push(bytes);q.r.peer.close();};
  q.s.peer.send([144,51,100],55);q.s.peer.send([145,31,99],55);
  await Promise.resolve();
  assert.deepEqual(q.r.trace.bytes,[[144,51,100]]);
  const slow=await pair();profileChannel(slow);
  slow.s.peer.send([144,60,100],55);slow.sc.bufferedAmount=33100;
  await Promise.resolve();
  assert.equal(slow.s.peer.state,'failed');
  assert.deepEqual(slow.r.trace.bytes,[]);
});

test('heartbeat measures a WebRTC round trip without extra packets or unsolicited samples',async()=>{
  const {r,sc,rc}=await pair();
  assert.equal(r.peer.rttMs,null);
  sc.send('pong');assert.equal(r.peer.rttMs,null);
  sc.other=null;r.tick(1500);
  assert.deepEqual(rc.sent,['ping']);
  r.tick(12.5);sc.other=rc;sc.send('pong');
  assert.equal(r.peer.rttMs,12.5);
  r.tick(1);sc.send('pong');
  assert.equal(r.peer.rttMs,12.5);
  r.peer.close();assert.equal(r.peer.rttMs,null);
});

const start={type:'start',group:0,id:1,bpm:107,steps:Array.from({length:60},()=>({notes:[50,57,62,65],beats:4}))};
const stop={type:'stop',group:0,id:1};

test('computer sequencer requires local opt-in and shares reliable ordering with MIDI and panic',async()=>{
  const p=await pair(),{r,s,sc}=p,events=[],modes=[];
  r.peer.onSequence=command=>events.push(command);
  r.peer.onBytes=(...args)=>events.push(args);
  r.peer.onPanic=()=>events.push('panic');
  s.peer.onProfile=()=>modes.push(s.peer.canSequence);
  assert.equal(s.peer.sendSequence(start),false);
  profileChannel(p);
  assert.equal(s.peer.canSequence,false);
  assert.equal(s.peer.sendSequence(start),false);
  assert.ok(r.peer.setComputerSequencer(true));
  assert.equal(r.peer.sendSequence(start),false);
  assert.deepEqual(modes,[false,true]);
  const live=[148,76,90],settings={type:'settings',id:1,group:0,bpm:120};
  assert.ok(s.peer.send(live,1));
  assert.ok(s.peer.sendSequence(start));
  assert.ok(s.peer.sendSequence(settings));
  assert.ok(s.peer.send(live));
  assert.ok(s.peer.send(live,2));
  assert.ok(s.peer.sendSequence(stop));
  assert.ok(s.peer.panic());
  await Promise.resolve();
  assert.deepEqual(events,[[live,1],start,settings,[live],[live,2],stop,'panic']);
  assert.equal(sc.sent.length,7);
  assert.equal(r.peer.setComputerSequencer(false),true);
  assert.equal(s.peer.sendSequence(start),false);
  assert.deepEqual(modes,[false,true,false]);
  assert.equal(events.length,7);
  s.peer.close();
});

test('sequence permission loss stops active groups and ignores delayed starts after re-enabling',async()=>{
  const p=await pair(),{r,s,sc}=p,events=[];
  r.peer.onSequence=command=>events.push(command);
  r.peer.onPanic=()=>events.push('panic');
  r.peer.setComputerSequencer(true);
  const {phone}=profileChannel(p);
  assert.ok(s.peer.sendSequence(start));
  const other={...start,group:1,id:2};
  assert.ok(s.peer.sendSequence(other));
  assert.ok(s.peer.sendSequence(stop));
  assert.ok(r.peer.setComputerSequencer(false));
  sc.send(sc.sent[0]);
  assert.ok(r.peer.setComputerSequencer(true));
  sc.send(sc.sent[0]);
  assert.ok(s.peer.sendSequence(other));
  phone.close();
  assert.deepEqual(events,[start,other,stop,'panic',other,'panic']);
  assert.equal(s.peer.canSequence,false);
  assert.equal(s.peer.sendSequence(start),false);
  assert.ok(s.peer.send([144,60,100]));
  assert.deepEqual(r.trace.bytes,[[144,60,100]]);
  s.peer.close();
});

test('sender declines invalid or oversized scores, preserves timed fallback and fails closed on stop pressure',async()=>{
  const p=await pair(),{r,s,sc}=p;
  r.peer.setComputerSequencer(true);profileChannel(p);
  const circular={...start};circular.self=circular;
  for(const command of [null,{},circular,{...start,type:'synth'},{...start,id:0},{...start,group:2},
    {...start,id:1.5},{...start,steps:'x'.repeat(24576)},{...start,steps:'ş'.repeat(13000)}]) {
    assert.equal(s.peer.sendSequence(command),false);
  }
  s.connections[0].sctp={maxMessageSize:1024};
  assert.equal(s.peer.sendSequence(start),false);
  s.connections[0].sctp.maxMessageSize=65536;
  sc.bufferedAmount=32000;
  assert.equal(s.peer.sendSequence(start),false);
  assert.equal(sc.sent.length,0);
  assert.ok(s.peer.send([144,65,90],567));
  sc.bufferedAmount=0;
  assert.ok(s.peer.sendSequence(start));
  assert.deepEqual(r.trace.bytes,[[144,65,90]]);
  sc.bufferedAmount=33000;
  assert.equal(s.peer.sendSequence(stop),false);
  assert.equal(r.trace.closed,1);
  assert.equal(s.peer.canSequence,false);
});

test('invalid and unannounced sequence commands cannot reach MIDI or the sequencer',async()=>{
  const source=await pair();source.r.peer.setComputerSequencer(true);profileChannel(source);
  source.s.peer.sendSequence(start);
  const valid=source.sc.sent[0],prefix=valid.slice(0,8);
  source.s.peer.close();
  for(const payload of [null,[],[255],new Array(24577).fill(32),
    ...['{','null','[]',JSON.stringify({...start,group:9}),JSON.stringify({...start,id:'1'}),
      JSON.stringify({...start,type:'midi'})].map(text=>new TextEncoder().encode(text))]) {
    const p=await pair(),events=[];
    p.r.peer.onSequence=c=>events.push(c);
    if(payload)p.r.peer.setComputerSequencer(true);
    profileChannel(p);
    p.sc.send(payload?Uint8Array.from([...prefix,...payload]):valid);
    assert.deepEqual(events,[]);
    assert.deepEqual(p.r.trace.bytes,[]);
    assert.equal(p.r.peer.state,'failed');
  }
});
