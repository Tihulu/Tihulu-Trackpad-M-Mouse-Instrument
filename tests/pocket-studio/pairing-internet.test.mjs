// SPDX-License-Identifier: AGPL-3.0-or-later
import test from 'node:test';
import assert from 'node:assert/strict';
import {webcrypto} from 'node:crypto';
import {openInternet,readInternetTicket} from '../../docs/mobile-studio/pairing-internet.js';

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
