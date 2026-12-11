// SPDX-License-Identifier: AGPL-3.0-or-later
// Experimental Internet pairing. The invitation never leaves the URL fragment.
// The public MQTT broker carries only anonymous, non-retained AES-GCM records.
import {PUBLIC_POCKET_URL} from './pairing-qr.js';

const ENDPOINT='wss://broker.emqx.io:8084/mqtt';
const utf8=new TextEncoder(),decode=new TextDecoder('utf-8',{fatal:true});
const b64=buf=>btoa(String.fromCharCode(...buf)).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
const error=name=>new Error(name);
const time=env=>env.Date?.now()??Date.now();
const nonce=(env,size)=>b64(env.crypto.getRandomValues(new Uint8Array(size)));
const TTL=120000,MAX=24576;

function parse(value,env) {
  const match=/^TI1\.(\d{10})\.([A-Za-z0-9_-]{43})$/.exec(value);
  if(!match)throw error('invalid-code');
  const expires=+match[1]*1000;
  if(expires<=time(env))throw error('expired');
  if(expires>time(env)+TTL+30000)throw error('invalid-code');
  const secret=Uint8Array.from(atob(match[2].replaceAll('-','+').replaceAll('_','/')+'='),ch=>ch.charCodeAt(0));
  if(b64(secret)!==match[2])throw error('invalid-code');
  return {expires,secret};
}

export function readInternetTicket(text,env=globalThis) {
  if(typeof text!=='string' || !text.includes('#internet='))return '';
  if(text.length>1024)throw error('invalid-code');
  const ticket=text.trim().slice(text.indexOf('#')+10);
  parse(ticket,env);
  return ticket;
}
export function internetLink(ticket) {
  parse(ticket,globalThis);
  return PUBLIC_POCKET_URL+'#internet='+ticket;
}

// MQTT 3.1.1 subset: clean session, one exact subscription, QoS 0, no retain.
// MQTT packets may be split across or combined in binary WebSocket messages.
function join(...parts) {
  const bytes=new Uint8Array(parts.reduce((n,a)=>n+a.length,0));
  let at=0;
  for(const part of parts){bytes.set(part,at);at+=part.length;}
  return bytes;
}
function field(text) {
  const value=utf8.encode(text);
  return join([value.length>>8,value.length&255],value);
}
function packet(type,...parts) {
  const body=join(...parts),header=[type];
  let n=body.length;
  do {const digit=n%128;n=Math.floor(n/128);header.push(digit|(n?128:0));}while(n);
  return join(header,body);
}
function reader(consume) {
  let data=new Uint8Array();
  return bytes=>{
    if(bytes.length+data.length>MAX*4)throw error('overflow');
    data=join(data,bytes);
    while(data.length>1) {
      let size=0,i=1,scale=1;
      for(;;) {
        if(i===data.length)return;
        if(i>3)throw error('overflow');
        const b=data[i++];size+=(b&127)*scale;
        if(size>MAX)throw error('overflow');
        if(!(b&128))break;
        scale*=128;
      }
      if(i+size>data.length)return;
      const message=data.slice(i,i+size),type=data[0];
      data=data.slice(i+size);consume(type,message);
    }
  };
}

// The computer admits one phone. Both endpoints pin their partner's fresh
// nonce and authenticate direction, expiry and sequence before handling data.
export async function openInternet({ticket='',signal,onOpen,onData,onClose,env=globalThis}) {
  if(!env.crypto?.subtle || !env.WebSocket || env.isSecureContext===false)throw error('unsupported');
  if(signal.aborted)throw error('closed');
  const host=!ticket,side=host?'r':'s',other=host?'s':'r';
  if(host)ticket='TI1.'+Math.floor((time(env)+TTL)/1000)+'.'+nonce(env,32);
  const {secret,expires}=parse(ticket,env);
  const [key,digest]=await Promise.all([
    env.crypto.subtle.importKey('raw',secret,'AES-GCM',false,['encrypt','decrypt']),
    env.crypto.subtle.digest('SHA-256',secret)
  ]);
  if(signal.aborted)throw error('closed');
  const root='tihulu/v1/'+b64(new Uint8Array(digest).slice(0,24))+'/';
  const incoming=root+other,outgoing=root+side;
  const aad=direction=>utf8.encode('Tihulu Internet 1|'+expires+'|'+direction);
  const id=nonce(env,16);
  return new Promise((resolve,reject)=>{
    const ws=new env.WebSocket(ENDPOINT,'mqtt');
    ws.binaryType='arraybuffer';
    let stage='start',closed=false,draining=false,peer='',connected=false,sent=0,received=0;
    let last=0,heart=null,batchTimer=null,batch=[],queued=0,decoding=0;
    let sending=Promise.resolve(),reading=Promise.resolve();
    let timeout=env.setTimeout(()=>stop('unavailable'),12000);
    const abort=()=>stop('closed');
    signal.addEventListener('abort',abort,{once:true});

    function stop(reason) {
      if(closed)return;
      // On a deliberate disconnect, finish admitted events before the signed
      // goodbye. Network failures still discard pending events immediately.
      draining=connected && reason==='closed' && ws.readyState===1;
      if(draining) {
        flush();
        if(closed)return; // queue or payload bounds can fail inside flush()
      }
      closed=true;signal.removeEventListener('abort',abort);
      env.clearTimeout(timeout);env.clearInterval(heart);env.clearTimeout(batchTimer);
      batch=[];ws.onclose=ws.onerror=ws.onmessage=ws.onopen=null;
      // Even after the network vanishes the opposite end will release all
      // voices on its heartbeat deadline. Never play an offline message later.
      const end=()=>{try{ws.close();}catch{}};
      if(draining) {
        sendRecord('bye',[]);sending.finally(end);
      }else end();
      if(stage!=='ready')reject(error(reason));
      else if(reason!=='closed')onClose(reason);
    }
    function transmit(data) {
      if(ws.readyState!==1 || ws.bufferedAmount>65536)throw error('slow');
      ws.send(data);
    }
    function sendRecord(type,payload) {
      if(queued>=48){stop('slow');return;}
      const raw=utf8.encode(JSON.stringify([id,peer,++sent,type,payload]));
      if(raw.length>MAX-256){stop('overflow');return;}
      queued++;
      sending=sending.then(async()=>{
        if(closed && !draining)return;
        const iv=env.crypto.getRandomValues(new Uint8Array(12));
        const encrypted=await env.crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:aad(outgoing)},key,raw);
        if(!closed || draining)transmit(packet(0x30,field(outgoing),iv,new Uint8Array(encrypted)));
      }).catch(()=>{draining=false;stop('unavailable');}).finally(()=>queued--);
    }
    function flush() {
      env.clearTimeout(batchTimer);batchTimer=null;
      if(!closed && batch.length)sendRecord('data',batch);
      batch=[];
    }
    function send(kind,data) {
      if(!connected || closed)return false;
      batch.push([kind,data]);
      // Equal-time MIDI voices already arrive in one frame. Do not add a
      // second 10 ms collection window before encrypting a rhythmic attack.
      if(batch.length>=24 || kind==='profile' || kind==='midi-batch')flush();
      else if(!batchTimer)batchTimer=env.setTimeout(flush,10);
      return !closed;
    }
    function admit() {
      connected=true;last=time(env);
      env.clearTimeout(timeout);
      onOpen();
    }
    async function decrypt(bytes) {
      let record;
      try {
        const raw=await env.crypto.subtle.decrypt({name:'AES-GCM',iv:bytes.slice(0,12),additionalData:aad(incoming)},key,bytes.slice(12));
        record=JSON.parse(decode.decode(raw));
      }catch{return;} // Ignore injection, including valid records reflected to the opposite topic.
      if(closed || !Array.isArray(record) || record.length!==5)return;
      const [source,dest,n,type,payload]=record;
      if(typeof source!=='string' || !/^[A-Za-z0-9_-]{22}$/.test(source) || (peer && source!==peer) ||
         !Number.isSafeInteger(n) || n<=received)return;
      if(!connected && time(env)>=expires){stop('expired');return;}
      if(!peer) {
        if(n!==1 || (host ? type!=='hello' || dest!=='' : type!=='welcome' || dest!==id))return;
        peer=source;received=n;
        if(host)sendRecord('welcome',[]);
        else {sendRecord('confirm',[]);admit();}
        return;
      }
      if(dest!==id)return;
      if(n!==received+1){stop('gap');return;}
      received=n;last=time(env);
      if(type==='bye'){stop('ended');return;}
      if(!connected) {
        if(host && type==='confirm')admit();
        return;
      }
      if(type==='beat')return;
      if(type!=='data' || !Array.isArray(payload) || payload.length>24){stop('invalid-code');return;}
      for(const item of payload) {
        if(closed)return;
        if(!Array.isArray(item)||item.length!==2 || !onData(item[0],item[1])){stop('invalid-code');return;}
      }
    }
    const read=reader((type,bytes)=>{
      if(closed)return;
      if(stage==='start') {
        if(type!==32 || bytes.length!==2 || bytes[0] || bytes[1])throw error('unavailable');
        stage='subscribe';transmit(packet(0x82,[0,1],field(incoming),[0]));return;
      }
      if(stage==='subscribe') {
        if(type!==144 || bytes.length!==3 || bytes[0] || bytes[1]!==1 || bytes[2])throw error('unavailable');
        if(time(env)>=expires)throw error('expired');
        stage='ready';env.clearTimeout(timeout);
        timeout=env.setTimeout(()=>stop(time(env)>=expires?'expired':'unavailable'),
          host?expires-time(env):Math.min(14000,expires-time(env)));
        let pingAt=time(env);
        heart=env.setInterval(()=>{
          if(!connected) {
            if(time(env)>=expires){stop('expired');return;}
            if(time(env)-pingAt>15000) {
              try{transmit(packet(192));pingAt=time(env);}catch{stop('unavailable');}
            }
          }else if(time(env)-last>5500)stop('timeout');
          else sendRecord('beat',[]);
        },1200);
        resolve({ticket,send});
        if(!host)sendRecord('hello',[]);
        return;
      }
      if(type!==48)return; // no retained publications, QoS>0 or duplicates
      const length=(bytes[0]<<8)|bytes[1];
      if(length!==incoming.length || bytes.length<length+30 || decode.decode(bytes.slice(2,length+2))!==incoming)return;
      if(++decoding>64){stop('overflow');return;}
      reading=reading.then(()=>decrypt(bytes.slice(length+2))).catch(()=>stop('unavailable')).finally(()=>decoding--);
    });
    ws.onopen=()=>{
      try{transmit(packet(16,field('MQTT'),[4,2,0,45],field('tp'+nonce(env,14))));}
      catch{stop('unavailable');}
    };
    ws.onmessage=e=>{
      if(!(e.data instanceof ArrayBuffer)){stop('unavailable');return;}
      try{read(new Uint8Array(e.data));}catch(err){stop(err.message==='expired'?'expired':'unavailable');}
    };
    ws.onclose=ws.onerror=()=>stop('unavailable');
  });
}
