// SPDX-License-Identifier: AGPL-3.0-or-later
// Two isolated contexts, rendered QR, no Web MIDI. Measure the real signal
// connected to each AudioDestinationNode instead of relying on a status label.
const assert=require('node:assert/strict');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const {installTransport,readRenderedQR}=require('./one-scan-browser.cjs');

function listen() {
  Object.defineProperty(navigator,'requestMIDIAccess',{value:undefined});
  const connect=AudioNode.prototype.connect;
  const taps=[];
  AudioNode.prototype.connect=function(target,...args) {
    if (target instanceof AudioDestinationNode) {
      const analyser=this.context.createAnalyser();
      analyser.fftSize=1024;
      connect.call(this,analyser);
      const samples=new Float32Array(analyser.fftSize);
      taps.push(()=>{
        if (analyser.context.state!=='running') return false;
        analyser.getFloatTimeDomainData(samples);
        return samples.some(v=>Math.abs(v)>.0001);
      });
    }
    return connect.call(this,target,...args);
  };
  window.audible=()=>taps.some(read=>read());
}
const audible=(page,expected)=>page.waitForFunction(wanted=>window.audible()===wanted,expected,{timeout:8000});

async function run(url) {
  const browser=await chromium.launch({executablePath:process.env.CHROME_BIN,args:[
    '--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream',
    '--allow-loopback-in-peer-connection','--disable-features=WebRtcHideLocalIpsWithMdns',
  ]});
  const errors=[],relay={messages:[]};
  try {
    const [desktop,mobile]=await Promise.all([
      browser.newContext({permissions:['microphone'],viewport:{width:1000,height:910}}),
      browser.newContext({permissions:['microphone'],viewport:{width:390,height:844},isMobile:true,hasTouch:true}),
    ]);
    for(const ctx of [desktop,mobile]) {
      await installTransport(ctx,relay);
      await ctx.addInitScript(listen);
    }
    const [computer,phone]=await Promise.all([desktop.newPage(),mobile.newPage()]);
    relay.receiver=computer;
    for(const page of [computer,phone])page.on('pageerror',error=>errors.push(error.message));
    await computer.goto(url+'#pairing');
    await computer.waitForSelector('body[data-pocket-ready="true"]');
    assert.equal(await computer.isChecked('#peer-bank'),true);
    await computer.evaluate(async()=>{
      const {SoundEngine}=await import('./audio.js');
      const note=SoundEngine.prototype.noteOn;
      SoundEngine.prototype.noteOn=function(...args) {
        const ok=note.apply(this,args);
        if(ok)window.heldBank=()=>[...this._players[0].keys.values()].map(v=>[v.note,v.sound.id]);
        return ok;
      };
    });
    await computer.click('#peer-quick');
    const {hash,auto}=await readRenderedQR(computer);
    assert.ok(auto);
    await phone.goto(url+hash);
    await phone.waitForSelector('#peer-monitor');
    await phone.uncheck('#peer-monitor');
    assert.equal(await phone.inputValue('#route-chords-mode'),'internal');
    await phone.click('#mixer-close');
    await phone.click('#audio-start');
    await phone.selectOption('#chord-sound','felt-piano');
    const selection=id=>computer.waitForFunction(text=>document.querySelector('#peer-bank-name')?.textContent.includes(text),id,{timeout:7000});
    await selection('Felt piano');
    await phone.click('#latch');
    await phone.click('[data-chord="0"]');
    await audible(computer,true);
    assert.equal(await phone.evaluate(()=>window.audible()),false,'Phone monitoring should be muted');
    const first=await computer.evaluate(()=>window.heldBank());
    assert.ok(first.length>=3 && first.every(([,id])=>id==='felt-piano'));
    await phone.selectOption('#chord-sound','bouzouki');
    await selection('Bouzouki');
    await computer.waitForFunction(()=>window.heldBank().every(([,id])=>id==='bouzouki'));
    assert.deepEqual(await computer.evaluate(()=>window.heldBank()),first.map(([pitch])=>[pitch,'bouzouki']));
    await audible(computer,true);
    await phone.click('#panic');
    await audible(computer,false);
    await phone.selectOption('#chord-sound','cinema-strings');
    await phone.click('[data-chord="1"]');
    await audible(computer,true);
    await computer.click('#peer-close');
    await audible(computer,false);
    await audible(phone,true); // Restores the saved local volume after disconnect.
    await phone.click('#panic');
    assert.equal(relay.messages.length,1,'The signaling service must never carry instrument messages');
    assert.deepEqual(errors,[]);
    console.log('PASS one-scan sound bank, Web Audio output without MIDI, live held-patch changes, phone monitor, panic and disconnect.');
  } finally {await browser.close();}
}
run(process.argv[2]||'http://127.0.0.1:8765/mobile-studio/').catch(error=>{console.error(error);process.exitCode=1;});
