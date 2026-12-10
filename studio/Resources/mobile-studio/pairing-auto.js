// SPDX-License-Identifier: AGPL-3.0-or-later
// One-shot signaling only. A random key travels exclusively in the invite
// fragment. The rendezvous receives one authenticated ciphertext, never MIDI.
import {pairingLink,readPairingCode} from './pairing-qr.js';

const TTL=120000, OPEN_TIMEOUT=6500, POST_TIMEOUT=6500;
const MAX_MESSAGE=4000; // Stay below the service's text/attachment threshold.
const encoder=new TextEncoder(),decoder=new TextDecoder('utf-8',{fatal:true});
const fail=reason=>new Error(reason);
const now=env=>env.Date?.now()??Date.now();
const base64=bytes=>btoa(String.fromCharCode(...bytes)).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
function bytes(value) {
  const data=Uint8Array.from(atob(value.replaceAll('-','+').replaceAll('_','/')),c=>c.charCodeAt(0));
  if(base64(data)!==value)throw fail('invalid-code');
  return data;
}

function checkTicket(ticket,env) {
  const match=/^(\d{10})\.([A-Za-z0-9_-]{43})$/.exec(ticket);
  if(!match)throw fail('invalid-code');
  const expiresAt=Number(match[1])*1000;
  if(expiresAt<=now(env))throw fail('expired');
  // Tolerate a small clock difference, never a long-lived invitation.
  if(expiresAt>now(env)+TTL+30000)throw fail('invalid-code');
  return {expiresAt,secret:bytes(match[2])};
}

export function readAutoTicket(text,env=globalThis) {
  if(typeof text!=='string' || !text.includes('#'))return '';
  const params=new URLSearchParams(text.slice(text.indexOf('#')+1));
  if(!params.has('auto'))return '';
  if(params.getAll('auto').length!==1 || params.getAll('pair').length!==1)throw fail('invalid-code');
  const ticket=params.get('auto');
  checkTicket(ticket,env);
  return ticket;
}

async function context(offer,ticket,env) {
  if(!env.crypto?.subtle || env.isSecureContext===false)throw fail('unavailable');
  if(!/^TM1\.O\.[a-f0-9]{24}\.[A-Za-z0-9_-]+$/.test(offer) || offer.length>23100)throw fail('invalid-code');
  const {expiresAt,secret}=checkTicket(ticket,env);
  const additionalData=encoder.encode('tihulu-midi-reply/1|'+expiresAt+'|'+offer);
  const [key,digest]=await Promise.all([
    env.crypto.subtle.importKey('raw',secret,'AES-GCM',false,['encrypt','decrypt']),
    env.crypto.subtle.digest('SHA-256',secret)
  ]);
  const topic='tihulu-'+Array.from(new Uint8Array(digest).subarray(0,24),b=>b.toString(16).padStart(2,'0')).join('');
  return {expiresAt,key,topic,additionalData,id:offer.split('.')[2]};
}

// The receiver shows a QR only after the server confirms the subscription,
// because notifications explicitly disable re-delivery and offline storage.
export async function createAutoInvite(offer,{signal,onAnswer,onFailure,env=globalThis}) {
  if(signal.aborted)throw fail('closed');
  const ticket=Math.floor((now(env)+TTL)/1000)+'.'+base64(env.crypto.getRandomValues(new Uint8Array(32)));
  const c=await context(offer,ticket,env);
  if(signal.aborted)throw fail('closed');
  return new Promise((resolve,reject)=>{
    const ws=new env.WebSocket('wss://ntfy.sh/'+c.topic+'/ws');
    let ready=false,stopped=false,pending=0;
    let timer=env.setTimeout(()=>stop('unavailable'),OPEN_TIMEOUT);
    function stop(reason) {
      if(stopped)return;
      stopped=true;
      signal.removeEventListener('abort',abort);
      env.clearTimeout(timer);
      ws.onmessage=ws.onerror=ws.onclose=null;
      try{ws.close();}catch{}
      if(!ready)reject(fail(reason));
      else if(reason && reason!=='closed')onFailure(reason);
    }
    const abort=()=>stop('closed');
    signal.addEventListener('abort',abort,{once:true});
    ws.onerror=ws.onclose=()=>stop('unavailable');
    ws.onmessage=async event=>{
      if(stopped || typeof event.data!=='string' || event.data.length>8192)return;
      if(now(env)>=c.expiresAt){stop('expired');return;}
      let packet;
      try{packet=JSON.parse(event.data);}catch{return;}
      if(packet?.topic!==c.topic)return;
      if(packet.event==='open' && !ready) {
        ready=true;env.clearTimeout(timer);
        timer=env.setTimeout(()=>stop('expired'),c.expiresAt-now(env));
        resolve({ticket,expiresAt:c.expiresAt});return;
      }
      if(!ready || packet.event!=='message' || pending>=3 || typeof packet.message!=='string' ||
         packet.message.length>MAX_MESSAGE || !/^TA1\.[A-Za-z0-9_-]{16}\.[A-Za-z0-9_-]+$/.test(packet.message))return;
      let answer;
      pending++;
      try {
        const [,iv,cipher]=packet.message.split('.');
        const plain=await env.crypto.subtle.decrypt({name:'AES-GCM',iv:bytes(iv),additionalData:c.additionalData},c.key,bytes(cipher));
        const compact=decoder.decode(plain);
        if(!compact.startsWith('TQ1.'))return;
        answer=await readPairingCode(compact);
        if(!answer.startsWith('TM1.A.'+c.id+'.'))return;
      }catch{return;}finally{pending--;}
      if(stopped || signal.aborted)return;
      if(now(env)>=c.expiresAt){stop('expired');return;}
      // Claim the first valid reply synchronously. A duplicate cannot replace
      // this session while setRemoteDescription is still pending.
      stop();onAnswer(answer);
    };
  });
}

export async function sendAutoReply(offer,answer,ticket,{signal,env=globalThis}) {
  if(signal.aborted)throw fail('closed');
  const c=await context(offer,ticket,env);
  if(!answer.startsWith('TM1.A.'+c.id+'.'))throw fail('invalid-code');
  const compact=new URL(await pairingLink(answer)).hash.slice('#pair='.length);
  const iv=env.crypto.getRandomValues(new Uint8Array(12));
  const cipher=await env.crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:c.additionalData},c.key,encoder.encode(compact));
  const body='TA1.'+base64(iv)+'.'+base64(new Uint8Array(cipher));
  if(body.length>MAX_MESSAGE)throw fail('too-large');
  if(signal.aborted)throw fail('closed');
  if(now(env)>=c.expiresAt)throw fail('expired');
  const post=new AbortController(),abort=()=>post.abort();
  const timer=env.setTimeout(abort,Math.min(POST_TIMEOUT,c.expiresAt-now(env)));
  signal.addEventListener('abort',abort,{once:true});
  try {
    const response=await env.fetch('https://ntfy.sh/'+c.topic+'?cache=no&firebase=no',{
      method:'POST',headers:{'Content-Type':'text/plain;charset=UTF-8'},body,
      credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',cache:'no-store',signal:post.signal
    });
    if(!response.ok)throw fail('unavailable');
  }finally{env.clearTimeout(timer);signal.removeEventListener('abort',abort);}
}
