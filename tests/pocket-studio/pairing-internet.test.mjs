// SPDX-License-Identifier: AGPL-3.0-or-later
import test from 'node:test';
import assert from 'node:assert/strict';
import {webcrypto} from 'node:crypto';
import {openInternet,readInternetTicket} from '../../docs/mobile-studio/pairing-internet.js';
import {MidiPeer} from '../../docs/mobile-studio/peer.js';

const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function until(check) {
  for(let i=0;i<200;i++){if(check())return;await wait(5);}
  assert.fail('Timed out waiting for transport');
}

function network() {
  const sockets=[],wire=[];
  let now=1800000000000,drop=false;
  class Socket {
    readyState=1;bufferedAmount=0;
    constructor(url,protocol) {
      assert.equal(url,'wss://broker.emqx.io:8084/mqtt');assert.equal(protocol,'mqtt');
      sockets.push(this);queueMicrotask(()=>this.onopen?.());
    }
    close(){this.readyState=3;}
    emit(bytes) {this.onmessage?.({data:Uint8Array.from(bytes).buffer});}
    send(bytes) {
      if(bytes[0]===16){this.emit([32]);this.emit([2,0,0]);return;}
      if(bytes[0]===130){this.emit([144,3,0,1,0]);return;}
      if(bytes[0]===192){this.emit([208,0]);return;}
      assert.equal(bytes[0],48);
      wire.push(bytes);
      if(!drop)for(const s of sockets)if(s!==this)s.emit(bytes);
    }
  }
  const env={crypto:webcrypto,isSecureContext:true,WebSocket:Socket,Date:{now:()=>now},setTimeout,clearTimeout,setInterval,clearInterval};
  const add=async(ticket='')=>{
    const controller=new AbortController();
    const link={packets:[],errors:[],opens:0,close:()=>controller.abort()};
    const channel=await openInternet({ticket,env,signal:controller.signal,
      onOpen:()=>link.opens++,onData:(kind,value)=>{link.packets.push([kind,value]);return true;},
      onClose:r=>link.errors.push(r)});
    return Object.assign(link,channel);
  };
  return {sockets,wire,add,env,advance:ms=>now+=ms,drop:value=>drop=value,
    shutdown(){for(const s of sockets)s.onerror?.();}};
}

test('two-minute bearer token, one phone, private records and a closed invitation on abort',async t=>{
  const n=network();t.after(()=>n.shutdown());
  const host=await n.add(),hash='#internet='+host.ticket;
  assert.equal(readInternetTicket(hash,n.env),host.ticket);
  assert.throws(()=>readInternetTicket(hash+'&extra',n.env),/invalid-code/);
  const phone=await n.add(host.ticket);
  await until(()=>host.opens===1 && phone.opens===1);
  const second=await n.add(host.ticket);
  phone.send('sound',['patch','chords',0,'felt-piano']);
  await until(()=>host.packets.length===1);
  assert.equal(host.opens,1);assert.equal(second.opens,0);
  assert.ok(n.wire.every(b=>!Buffer.from(b).includes('felt-piano') && !Buffer.from(b).includes(host.ticket.split('.')[2])));
  const frame=n.wire.at(-1),broken=frame.slice();broken[broken.length-3]^=2;
  n.sockets[0].emit(broken);n.sockets[0].emit(frame);n.sockets[1].emit(frame);
  n.advance(120000);
  await assert.rejects(n.add(host.ticket),/expired/);
  assert.throws(()=>readInternetTicket(hash,n.env),/expired/);
  phone.send('midi',[0x90,60,110]);
  await until(()=>host.packets.length===2);
  assert.deepEqual(host.packets,[['sound',['patch','chords',0,'felt-piano']],['midi',[144,60,110]]]);
  assert.deepEqual(phone.packets,[]);
  second.close();phone.close();await until(()=>host.errors.includes('ended'));
  assert.equal(n.sockets[0].readyState,3);
});

test('a dropped note-off or out-of-order record closes playback instead of hanging a voice',async t=>{
  const n=network();t.after(()=>n.shutdown());
  const host=await n.add(),phone=await n.add(host.ticket);await until(()=>host.opens);
  phone.send('midi',[144,60,110]);await until(()=>host.packets.length);
  n.drop(true);
  const before=n.wire.length;
  phone.send('midi',[128,60,0]);await until(()=>n.wire.length>before);
  n.drop(false);phone.send('midi',[144,62,110]);
  await until(()=>host.errors.includes('gap'));
  assert.deepEqual(host.packets,[['midi',[144,60,110]]]);
  assert.equal(host.send('profile',null),false);
  phone.close();
});

test('cancel, expired invitation, no crypto and bad token cannot open a new subscription',async t=>{
  const n=network();t.after(()=>n.shutdown());
  const controller=new AbortController();controller.abort();
  await assert.rejects(openInternet({signal:controller.signal,env:n.env}),/closed/);
  await assert.rejects(openInternet({signal:controller.signal,env:{...n.env,isSecureContext:false}}),/unsupported/);
  await assert.rejects(n.add('TI1.1000000000.'+'A'.repeat(43)),/expired/);
  await assert.rejects(n.add('TI1.1900000000.'+'A'.repeat(43)),/invalid-code/);
  assert.equal(n.sockets.length,0);
  const host=await n.add();host.close();assert.equal(n.sockets[0].readyState,3);
});

test('Internet peers preserve exact times, flush groups, panic and graceful note-offs',async t=>{
  const n=network(),events=[],delays=[];
  t.after(()=>n.shutdown());
  n.env.setTimeout=(fn,ms)=>{delays.push(ms);return setTimeout(fn,ms);};
  const host=new MidiPeer({env:n.env,onBytes:(...event)=>events.push(event),onPanic:()=>events.push('panic')});
  let ready=false;
  const phone=new MidiPeer({env:n.env,onProfile:()=>{ready=true;}});
  await phone.internet(await host.internet());
  await until(()=>ready);
  assert.equal(phone.rttMs,null);assert.equal(host.rttMs,null);
  const before=n.wire.length;
  delays.length=0;
  phone.send([144,50,100],2100.25);phone.send([146,38,110],2100.25);
  await until(()=>events.length===2);
  assert.equal(n.wire.length,before+1);
  assert.ok(!delays.includes(10),'No relay collection delay on a complete MIDI batch');
  phone.send([145,57,105],2150);
  assert.ok(phone.panic());
  phone.send([144,64,88]);
  phone.send([128,64,0],2380.75);
  phone.close();
  await until(()=>host.state==='closed');
  assert.deepEqual(events,[
    [[144,50,100],2100.25],[[146,38,110],2100.25],[[145,57,105],2150],
    'panic',[[144,64,88]],[[128,64,0],2380.75]
  ]);
});

test('invalid relay byte values cannot wrap around into a valid timed command',async t=>{
  const n=network(),events=[];
  t.after(()=>n.shutdown());
  const host=new MidiPeer({env:n.env,onBytes:b=>events.push(b),onPanic:()=>events.push('panic')});
  const phone=await n.add(await host.internet());
  await until(()=>phone.packets.length===1);
  assert.equal(phone.packets[0][1].timedMidi,1);
  phone.send('midi-batch',[0x150,0x41,0x4e,0x31]);
  await until(()=>host.state==='failed');
  assert.deepEqual(events,[]);
});
