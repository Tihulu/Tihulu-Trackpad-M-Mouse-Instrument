// SPDX-License-Identifier: AGPL-3.0-or-later
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {webcrypto,randomBytes} from 'node:crypto';
import {createAutoInvite,sendAutoReply,readAutoTicket} from '../../docs/mobile-studio/pairing-auto.js';

const code=(role,sdp='s=test')=>'TM1.'+role+'.0123456789abcdef01234567.'+Buffer.from('v=0\r\n'+sdp+'\r\n').toString('base64url');
const offer=code('O'),answer=code('A');
function fixture() {
  let clock=1800000000000,listener;
  const timers=new Set(),posts=[],answers=[],failures=[];
  const controller=new AbortController();
  const env={
    crypto:webcrypto,Date:{now:()=>clock},
    setTimeout(fn,ms){const job={fn,ms};timers.add(job);return job;},
    clearTimeout(job){timers.delete(job);},
    WebSocket:class {
      constructor(url){
        const match=/^wss:\/\/ntfy\.sh\/(tihulu-[a-f0-9]{48})\/ws$/.exec(url);
        assert.ok(match);this.topic=match[1];listener=this;
      }
      close(){this.closed=true;}
      emit(event,message,topic=this.topic){return this.onmessage?.({data:JSON.stringify({topic,event,message})});}
    },
    async fetch(url,opts){posts.push({url,...opts});return {ok:true};},
  };
  const options={env,signal:controller.signal,onAnswer:x=>answers.push(x),onFailure:x=>failures.push(x)};
  async function start(open=true){
    const pending=createAutoInvite(offer,options);
    while(!listener)await new Promise(r=>setImmediate(r));
    if(!open)return {pending};
    await listener.emit('open');
    return pending;
  }
  return {options,start,timers,posts,controller,failures,answers,get ws(){return listener;},advance(ms){clock+=ms;}};
}

test('one encrypted answer is bound to the offer, expires and cannot be replayed',async()=>{
  const f=fixture(),{ticket}=await f.start();
  const link='https://example.test/#pair=abc&auto='+ticket;
  assert.equal(readAutoTicket(link,f.options.env),ticket);
  assert.equal(readAutoTicket(link.split('&')[0],f.options.env),'');
  assert.throws(()=>readAutoTicket(link+'&auto='+ticket,f.options.env),/invalid-code/);
  await sendAutoReply(code('O','s=other'),answer,ticket,f.options);
  await sendAutoReply(offer,answer,ticket,f.options);
  const [wrong,post]=f.posts;
  assert.equal(post.url,'https://ntfy.sh/'+f.ws.topic+'?cache=no&firebase=no');
  assert.equal(post.referrerPolicy,'no-referrer');
  assert.equal(post.credentials,'omit');
  assert.equal(post.redirect,'error');
  assert.match(post.body,/^TA1\.[A-Za-z0-9_-]{16}\.[A-Za-z0-9_-]+$/);
  for(const secret of [answer,offer,ticket.split('.')[1],'TM1.','TQ1.'])assert.equal((post.url+post.body).includes(secret),false);
  await f.ws.emit('message',wrong.body);
  await f.ws.emit('message',post.body,'other');
  await f.ws.emit('message',post.body.slice(0,-3)+'!Xx');
  await f.ws.emit('message',post.body.slice(0,-3)+(post.body.at(-3)==='A'?'B':'A')+post.body.slice(-2));
  await f.ws.emit('message',answer);
  assert.deepEqual(f.answers,[]);assert.ok(!f.ws.closed);
  await Promise.all([f.ws.emit('message',post.body),f.ws.emit('message',post.body)]);
  assert.deepEqual(f.answers,[answer]);assert.ok(f.ws.closed);assert.equal(f.timers.size,0);
  f.advance(120000);
  assert.throws(()=>readAutoTicket(link,f.options.env),/expired/);
  await assert.rejects(sendAutoReply(offer,answer,ticket,f.options),/expired/);
  assert.equal(f.posts.length,2);
});

test('receiver closes if cancelled before or after subscription or abandoned by the service',async()=>{
  const early=fixture(),{pending}=await early.start(false);
  early.controller.abort();await assert.rejects(pending,/closed/);
  assert.ok(early.ws.closed);assert.equal(early.timers.size,0);
  const late=fixture();await late.start();late.controller.abort();
  assert.ok(late.ws.closed);assert.deepEqual(late.failures,[]);
  const failed=fixture();await failed.start();failed.ws.onerror();
  assert.ok(failed.ws.closed);assert.deepEqual(failed.failures,['unavailable']);
  const expired=fixture();await expired.start();
  const [job]=expired.timers;
  assert.equal(job.ms,120000);
  expired.advance(job.ms);job.fn();
  assert.ok(expired.ws.closed);assert.deepEqual(expired.failures,['expired']);
});

test('no plaintext or oversized fallback to the network when encryption or delivery fails',async()=>{
  const f=fixture(),{ticket}=await f.start();
  await assert.rejects(sendAutoReply(offer,answer,ticket,{...f.options,env:{...f.options.env,isSecureContext:false}}),/unavailable/);
  await assert.rejects(sendAutoReply(offer,offer,ticket,f.options),/invalid-code/);
  await assert.rejects(sendAutoReply(offer,code('A',randomBytes(5000).toString('hex')),ticket,f.options),/too-large/);
  assert.equal(f.posts.length,0);
  f.options.env.fetch=async()=>({ok:false});
  await assert.rejects(sendAutoReply(offer,answer,ticket,f.options),/unavailable/);
  f.controller.abort();
  await assert.rejects(sendAutoReply(offer,answer,ticket,f.options),/closed/);
  assert.equal(f.timers.size,0);
});
