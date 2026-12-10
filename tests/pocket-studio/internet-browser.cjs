// SPDX-License-Identifier: AGPL-3.0-or-later
// Exercise the Internet QR with WebRTC disabled on both sides. Normal CI replaces
// only the MQTT wire. An explicit opt-in uses synthetic notes on the public relay.
const assert=require('node:assert/strict');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const live=process.env.TIHULU_LIVE_INTERNET==='1';

async function instrument(ctx,links) {
  await ctx.exposeBinding('forward',({page},arr)=>{
    assert.equal(live,false);
    const other=links.pages.find(p=>p!==page);
    links.wire.push(Buffer.from(arr));
    return other.evaluate(data=>window.socket.deliver(data),arr);
  });
  await ctx.addInitScript(live=>{
    Object.defineProperty(window,'RTCPeerConnection',{value:undefined});
    Object.defineProperty(navigator,'requestMIDIAccess',{value:undefined});
    Object.defineProperty(navigator,'bluetooth',{value:undefined});
    window.connections=0;
    const original=WebSocket;
    window.WebSocket=class {
      constructor(url,protocol) {
        if(url!=='wss://broker.emqx.io:8084/mqtt'||protocol!=='mqtt')throw Error('unexpected service');
        window.connections++;
        if(live)return new original(url,protocol);
        this.readyState=1;this.bufferedAmount=0;window.socket=this;
        setTimeout(()=>this.onopen?.(),0);
      }
      deliver(arr) {
        this.onmessage?.({data:Uint8Array.from(arr).buffer});
      }
      send(data) {
        if(data[0]===16)return this.deliver([32,2,0,0]);
        if(data[0]===130)return this.deliver([144,3,0,1,0]);
        if(data[0]===192)return this.deliver([208,0]);
        if(data[0]!==48)throw Error('only non-retained publish');
        void window.forward([...data]);
      }
      close(){this.readyState=3;}
    };
  },live);
}

async function scan(page) {
  await page.waitForSelector('#peer-qr-card:not([hidden]) canvas');
  const data=(await page.locator('#peer-qr').screenshot()).toString('base64');
  const href=await page.evaluate(async data=>{
    const im=new Image();im.src='data:image/png;base64,'+data;await im.decode();
    return (await import('./pairing-qr.js')).decodeQRImage(im);
  },data);
  if(!href)throw Error('Unreadable Internet QR');
  const url=new URL(href);
  assert.equal(url.origin,'https://tihulu.github.io');
  assert.equal(url.search,'');
  assert.ok(/^#internet=TI1\.\d{10}\.[\w-]{43}$/.test(url.hash));
  return url.hash;
}

async function run(url) {
  const browser=await chromium.launch({executablePath:process.env.CHROME_BIN});
  const errors=[],links={pages:[],wire:[]};
  try {
    const [a,b]=await Promise.all([browser.newContext({viewport:{width:1040,height:850}}),
      browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true})]);
    await Promise.all([instrument(a,links),instrument(b,links)]);
    const [pc,mobile]=links.pages=await Promise.all([a.newPage(),b.newPage()]);
    for(const p of links.pages)p.on('pageerror',e=>errors.push(e.message));
    await pc.goto(url+'#pairing');await pc.waitForSelector('body[data-pocket-ready="true"]');
    await pc.evaluate(async()=>{
      const {SoundEngine}=await import('./audio.js');
      const orig=SoundEngine.prototype.noteOn;
      SoundEngine.prototype.noteOn=function(...args){
        const ok=orig.apply(this,args);
        if(ok)window.output=()=>({level:this.getLevel(),count:this._players[0].keys.size,state:this.context.state});
        return ok;
      };
    });
    assert.equal(await pc.evaluate(()=>window.connections),0);
    await pc.click('#peer-internet');
    const hash=await scan(pc);
    assert.equal(await pc.inputValue('#peer-code'),'');
    await mobile.goto(url+hash);
    await mobile.waitForSelector('#peer-monitor');
    assert.equal(new URL(mobile.url()).hash,'#pairing');
    assert.ok(await pc.locator('#peer-qr-card').isHidden());
    assert.equal(await mobile.evaluate(()=>window.connections),1);
    await mobile.uncheck('#peer-monitor');
    await mobile.click('#mixer-close');await mobile.click('#audio-start');
    await mobile.selectOption('#chord-sound','felt-piano');
    await pc.waitForFunction(()=>document.querySelector('#peer-bank-name')?.dataset.patch==='felt-piano');
    await mobile.click('#latch');await mobile.click('[data-chord="0"]');
    await pc.waitForFunction(()=>window.output?.().level>0 && window.output().count>=3);
    await mobile.selectOption('#chord-sound','bouzouki');
    await pc.waitForFunction(()=>document.querySelector('#peer-bank-name').dataset.patch==='bouzouki' && output().count>=3);
    await mobile.click('#panic');
    await pc.waitForFunction(()=>window.output().count===0);
    await mobile.click('#mixer-open');await mobile.click('#peer-close');
    await pc.waitForFunction(()=>document.querySelector('#peer-close').disabled);
    await pc.waitForFunction(()=>window.output().state==='closed');
    if(!live) {
      assert.ok(links.wire.length>=6);
      for(const msg of links.wire)for(const clear of ['felt-piano','bouzouki','chords',hash.split('.').at(-1),'TI1.'])
        assert.ok(!msg.includes(clear),'The relay must never receive plaintext');
      const expired=hash.replace(/\.\d{10}\./,'.1000000000.');
      await mobile.goto(url+expired);
      await mobile.waitForFunction(()=>document.querySelector('#peer-qr-status')?.textContent.includes('expired'));
      assert.equal(await mobile.evaluate(()=>window.connections),1);
      await pc.click('#peer-internet');await scan(pc);await pc.click('#peer-close');
      assert.equal(await pc.evaluate(()=>socket.readyState),3);
      assert.ok(await pc.locator('#peer-qr-card').isHidden());
    }
    assert.deepEqual(errors,[]);
    console.log('PASS Internet QR without WebRTC or Web MIDI, encrypted '+(live?'public':'mock')+' transport, receiver audio, held instrument swap, panic, disconnect.');
  }finally{await browser.close();}
}
run(process.argv[2]||'http://127.0.0.1:8765/mobile-studio/').catch(e=>{console.error(e);process.exitCode=1;});
