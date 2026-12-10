// SPDX-License-Identifier: AGPL-3.0-or-later
// Exercise the actual QR pixels, Web Crypto, WebRTC and MIDI UI. In CI only the
// public notification transport is replaced. Opt into one synthetic live pairing
// with TIHULU_LIVE_PAIR=1, never as part of a routine test job.
const assert=require('node:assert/strict');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const live=require.main===module && process.env.TIHULU_LIVE_PAIR==='1';

async function installTransport(context,relay) {
  if(!live) {
    // Even if a future implementation bypasses the mock, CI must stay offline.
    await context.route('https://ntfy.sh/**',route=>route.abort());
    await context.exposeBinding('__pairPublish',async(_source,{topic,message})=>{
      relay.messages.push({topic,message});
      return relay.receiver.evaluate(data=>window.__pairRelay.deliver(data),{topic,message});
    });
  }
  await context.addInitScript(({live})=>{
    window.__pairNetwork={posts:0,cameras:0,privacyErrors:0};
    Object.defineProperty(navigator,'bluetooth',{value:undefined});
    Object.defineProperty(navigator.mediaDevices,'getUserMedia',{configurable:true,value:async()=>{
      window.__pairNetwork.cameras++;throw new DOMException('No camera on this computer','NotFoundError');
    }});
    // Capture the secret before the app removes its one-use fragment from history.
    const secret=new URLSearchParams(location.hash.slice(1)).get('auto')?.split('.').at(-1);
    const originalFetch=window.fetch.bind(window);
    window.fetch=async(input,options)=>{
      const request=new Request(input,options),url=new URL(request.url);
      if(url.hostname!=='ntfy.sh')return originalFetch(input,options);
      const body=await request.clone().text();
      const flag=name=>url.searchParams.get(name) || request.headers.get(name) || request.headers.get('x-'+name);
      if(url.origin!=='https://ntfy.sh' || request.method!=='POST' || !/^\/tihulu-[a-f0-9]{48}$/.test(url.pathname) ||
        !/^TA1\.[a-zA-Z0-9_-]{16}\.[a-zA-Z0-9_-]+$/.test(body) || request.credentials!=='omit' ||
        request.referrerPolicy!=='no-referrer' || request.redirect!=='error' ||
        flag('cache')!=='no' || flag('firebase')!=='no' || body.length<50 || new TextEncoder().encode(body).length>4096 ||
        /TM1\.|TQ1\.|[?&#]pair=|ice-pwd|ice-ufrag|fingerprint:|candidate:|v=0\r?\n/.test(body+url.href) ||
        (secret && (url.href+body).includes(secret))) {
        window.__pairNetwork.privacyErrors++;
        throw Error('Refused an unexpected or non-private signaling request.');
      }
      window.__pairNetwork.posts++;
      if(live)return originalFetch(input,options);
      const topic=url.pathname.slice(1);
      await window.__pairPublish({topic,message:body});
      return new Response(JSON.stringify({id:'mock',event:'message',topic,message:body}),{
        status:200,headers:{'content-type':'application/json'},
      });
    };
    if(live)return;
    const sockets=new Set();
    window.__pairRelay={
      mode:'online',registered:0,closed:0,
      deliver({topic,message}) {
        let deliveries=0;
        for(const socket of sockets)if(socket.topic===topic && socket.readyState===1) {
          socket.emit('message',{event:'message',topic,message});deliveries++;
        }
        return deliveries;
      },
      active:()=>sockets.size,
    };
    class NotificationSocket extends EventTarget {
      static CONNECTING=0;static OPEN=1;static CLOSING=2;static CLOSED=3;
      constructor(input) {
        super();
        const url=new URL(input),match=/^\/([a-zA-Z0-9_-]{16,64})\/ws$/.exec(url.pathname);
        if(url.origin!=='wss://ntfy.sh' || !match)throw Error('Unexpected pairing socket.');
        this.url=url.href;this.topic=match[1];this.readyState=0;
        sockets.add(this);window.__pairRelay.registered++;
        setTimeout(()=>{
          if(this.readyState!==0)return;
          if(window.__pairRelay.mode==='offline'){this.emit('error');this.close();return;}
          this.readyState=1;this.emit('open');this.emit('message',{event:'open',topic:this.topic});
        },0);
      }
      emit(type,payload) {
        const event=type==='message'?new MessageEvent(type,{data:JSON.stringify(payload)}):new Event(type);
        this.dispatchEvent(event);this['on'+type]?.call(this,event);
      }
      close() {
        if(this.readyState===3)return;
        this.readyState=3;sockets.delete(this);window.__pairRelay.closed++;this.emit('close');
      }
    }
    window.WebSocket=NotificationSocket;
  },{live});
}

async function readRenderedQR(page) {
  await page.waitForSelector('#peer-qr-card:not([hidden]) #peer-qr');
  // Use the pixels shown to a camera, not the larger backing canvas or the link field.
  const png=await page.locator('#peer-qr').screenshot();
  const result=await page.evaluate(async data=>{
    const image=new Image();image.src=data;await image.decode();
    const {decodeQRImage,readPairingCode}=await import('./pairing-qr.js');
    const link=await decodeQRImage(image);
    return link && {link,matches:(await readPairingCode(link))===document.querySelector('#peer-code').value};
  },'data:image/png;base64,'+png.toString('base64'));
  assert.ok(result?.matches,'Visible invitation pixels must recover the current WebRTC offer.');
  const parsed=new URL(result.link),params=new URLSearchParams(parsed.hash.slice(1));
  assert.equal(parsed.protocol,'https:');assert.equal(parsed.search,'');assert.match(params.get('pair'),/^TQ1\./);
  return {hash:parsed.hash,auto:params.get('auto')};
}

async function playAndStop(computer,phone) {
  await phone.selectOption('#route-chords-mode','midi');
  await phone.selectOption('#route-chords-output','peer-midi');
  await phone.selectOption('#route-chords-channel','5');
  await phone.click('#mixer-close');await phone.click('#audio-start');await phone.click('[data-tab=chords]');
  const pad=phone.locator('[data-chord="0"]').first();
  await pad.dispatchEvent('pointerdown',{pointerId:71,pointerType:'touch',button:0,buttons:1});
  await computer.waitForFunction(()=>packets.some(([s,,v])=>s===0x94 && v>0));
  await pad.dispatchEvent('pointerup',{pointerId:71,pointerType:'touch',button:0,buttons:0});
  await computer.waitForFunction(()=>packets.filter(([s,,v])=>s===0x94 && v>0)
    .every(([,note])=>packets.some(([s,n])=>s===0x84 && n===note)));
  await computer.click('#peer-close');await phone.click('#mixer-open');
  for(const page of [computer,phone]) {
    await page.waitForFunction(()=>document.querySelector('#peer-close').disabled && !document.querySelector('#peer-code').value);
    assert.equal(await page.locator('#peer-qr-card').isHidden(),true);
  }
}

async function checkFallback(computer,phone,relay,url) {
  const previous=relay.messages[0];
  await computer.click('#peer-quick');
  const fresh=await readRenderedQR(computer);
  assert.ok(fresh.auto,'A new receiver should create a fresh automatic invitation.');
  assert.equal(await computer.evaluate(message=>window.__pairRelay.deliver(message),previous),0,
    'The old notification topic must retire with the previous connection.');
  const expired=new URLSearchParams(fresh.hash.slice(1));
  expired.set('auto','1000000000.'+fresh.auto.split('.')[1]);
  await phone.goto(url+'#'+expired.toString());
  await phone.waitForFunction(()=>document.querySelector('#peer-qr-status').textContent.includes('expired'));
  assert.equal(await phone.inputValue('#peer-code'),'');
  assert.equal(relay.messages.length,1,'An expired deep link must never publish a reply.');
  assert.equal(await computer.evaluate(()=>window.__pairRelay.active()),1,
    'A stale scan must not close the still-valid receiving window.');
  await computer.click('#peer-close');
  await computer.waitForFunction(()=>window.__pairRelay.active()===0);
  assert.equal(await computer.locator('#peer-qr-card').isHidden(),true);
  await computer.evaluate(()=>{window.__pairRelay.mode='offline';});
  await computer.click('#peer-quick');
  await computer.waitForSelector('#peer-backup[open]');
  const fallback=await readRenderedQR(computer);
  assert.equal(fallback.auto,null,'An unavailable relay falls back to a local two-scan invitation.');
  assert.equal(await computer.evaluate(()=>window.__pairRelay.active()),0);
  await computer.click('#peer-close');
}

async function run(url) {
  const browser=await chromium.launch({executablePath:process.env.CHROME_BIN,args:[
    '--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream',
    '--allow-loopback-in-peer-connection','--disable-features=WebRtcHideLocalIpsWithMdns',
  ]});
  const errors=[],relay={messages:[],receiver:null};
  try {
    const desktop=await browser.newContext({permissions:['microphone'],viewport:{width:980,height:940}});
    const mobile=await browser.newContext({permissions:['microphone'],viewport:{width:390,height:844},isMobile:true,hasTouch:true});
    await Promise.all([installTransport(desktop,relay),installTransport(mobile,relay)]);
    await desktop.addInitScript(()=>{
      window.packets=[];
      const port={id:'iac',name:'Synthetic MIDI output',state:'connected',send:data=>packets.push([...data])};
      Object.defineProperty(navigator,'requestMIDIAccess',{value:async()=>({inputs:new Map(),outputs:new Map([[port.id,port]])})});
    });
    await mobile.addInitScript(()=>Object.defineProperty(navigator,'requestMIDIAccess',{value:undefined}));
    const computer=relay.receiver=await desktop.newPage(),phone=await mobile.newPage();
    for(const page of [computer,phone])page.on('pageerror',error=>errors.push(String(error)));
    await computer.goto(url+'#pairing');await computer.waitForSelector('body[data-pocket-ready="true"]');
    await computer.click('#midi-connect');await computer.selectOption('#receiver-output','iac');
    await computer.click('#peer-quick');
    const invitation=await readRenderedQR(computer);
    assert.ok(/^\d{10}\.[a-zA-Z0-9_-]{43}$/.test(invitation.auto || ''),'Expected a one-scan invitation with an expiry and a secret.');
    // Opening the scanned link is the phone's only user action until connected.
    await phone.goto(url+invitation.hash);
    try {
      await Promise.all([
        computer.waitForFunction(()=>document.querySelector('#peer-status').textContent==='Receiving MIDI'),
        phone.waitForFunction(()=>document.querySelector('#peer-status').textContent.startsWith('Paired.')),
      ]);
    } catch(error) {
      for(const page of [computer,phone])console.error(await page.evaluate(()=>({
        network:window.__pairNetwork,status:document.querySelector('#peer-status')?.textContent,
        qr:document.querySelector('#peer-qr-status')?.textContent,
      })));
      throw error;
    }
    assert.equal(new URL(phone.url()).hash,'#pairing');
    for(const page of [computer,phone]) {
      assert.equal(await page.locator('#peer-qr-card').isHidden(),true);
      assert.equal(await page.locator('#pairing').evaluate(e=>e.scrollWidth<=e.clientWidth+1),true);
      const network=await page.evaluate(()=>window.__pairNetwork);
      assert.equal(network.cameras,0);assert.equal(network.privacyErrors,0);
      assert.equal(network.posts,page===phone?1:0,'Only one encrypted reply should be sent.');
    }
    if(!live){
      assert.equal(relay.messages.length,1);
      const {topic,message}=relay.messages[0],secret=invitation.auto.split('.')[1];
      assert.ok(!(topic+message).includes(secret),'The link secret must never reach the notification service.');
      await computer.waitForFunction(()=>window.__pairRelay.active()===0);
    }
    await playAndStop(computer,phone);
    if(!live)await checkFallback(computer,phone,relay,url);
    assert.deepEqual(errors,[]);
    console.log(`PASS one rendered QR, automatic encrypted reply (${live?'opt-in live':'local transport'}), no camera or second tap, WebRTC MIDI note-on/off and disconnect${live?'':', old topic retirement and offline fallback'}.`);
  }finally{await browser.close();}
}
module.exports={installTransport,readRenderedQR};
if(require.main===module)run(process.argv[2] || 'http://127.0.0.1:8765/mobile-studio/').catch(error=>{console.error(error);process.exitCode=1;});
