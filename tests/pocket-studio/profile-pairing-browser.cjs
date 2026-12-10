// SPDX-License-Identifier: AGPL-3.0-or-later
// Exercise the optional return channel over an actual browser-to-browser WebRTC pair.
const assert = require('node:assert/strict');
const {chromium} = require('playwright');

async function run(url) {
  const browser = await chromium.launch({executablePath:process.env.CHROME_BIN,args:[
    '--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream',
    '--allow-loopback-in-peer-connection','--disable-features=WebRtcHideLocalIpsWithMdns',
  ]});
  try {
    const pages = [];
    for (let i=0;i<2;i++) {
      const context = await browser.newContext({permissions:['microphone']});
      const page = await context.newPage();
      await page.route('**/profile-peer-test.html',route=>route.fulfill({contentType:'text/html',body:'<!doctype html><html></html>'}));
      await page.goto(new URL('profile-peer-test.html',url).href);
      await page.evaluate(async()=>{
        const {MidiPeer}=await import('./peer.js');
        window.received={profiles:[],bytes:[]};
        window.peer=new MidiPeer({onProfile:value=>received.profiles.push(value),onBytes:value=>received.bytes.push(value)});
      });
      pages.push(page);
    }
    const [desktop,phone]=pages;
    const snapshot = {version:1,profiles:[{channel:0,family:'mellotron',name:'Vintage Mellotron',source:'host-track'}]};
    await desktop.evaluate(profile=>peer.setProfile(profile),snapshot);
    const offer=await desktop.evaluate(()=>peer.makeOffer());
    const answer=await phone.evaluate(code=>peer.answer(code),offer);
    await desktop.evaluate(code=>peer.accept(code),answer);
    await phone.waitForFunction(()=>received.profiles.at(-1)?.profiles[0]?.family==='mellotron');
    assert.deepEqual(await phone.evaluate(()=>received.profiles.at(-1)),snapshot);
    await phone.evaluate(()=>peer.send([0x92,64,100]));
    await desktop.waitForFunction(()=>received.bytes.length===1);
    assert.deepEqual(await desktop.evaluate(()=>received.bytes),[[0x92,64,100]]);
    const next={version:1,profiles:[{channel:3,family:'winds',name:'Studio Flute',source:'host-track'}]};
    await desktop.evaluate(profile=>peer.setProfile(profile),next);
    await phone.waitForFunction(()=>received.profiles.at(-1)?.profiles[0]?.family==='winds');
    assert.deepEqual(await phone.evaluate(()=>received.profiles.at(-1)),next);
    await desktop.evaluate(()=>peer.setProfile(null));
    await phone.waitForFunction(()=>received.profiles.at(-1)===null);
    await phone.evaluate(()=>peer.send([0x82,64,0]));
    await desktop.waitForFunction(()=>received.bytes.length===2);
    await desktop.evaluate(profile=>peer.setProfile(profile),snapshot);
    await phone.waitForFunction(()=>received.profiles.at(-1)?.profiles[0]?.family==='mellotron');
    await desktop.evaluate(()=>peer.close());
    await phone.waitForFunction(()=>peer.run===null && received.profiles.at(-1)===null);
    for(const page of pages)await page.context().close();
    console.log('PASS real WebRTC profile discovery, host change, clear and disconnect alongside ordered MIDI notes.');
    await checkApp(browser,url);
  } finally { await browser.close(); }
}
async function checkApp(browser,url) {
  const desktopContext=await browser.newContext({permissions:['microphone']});
  const phoneContext=await browser.newContext({permissions:['microphone']});
  await desktopContext.addInitScript(()=>{
    window.packets=[];
    window.hostContext={trackName:'Vintage Mellotron',programs:[]};
    window.TihuluFX={outputId:'test',getHostContext:()=>hostContext};
    const port={id:'test',name:'Test DAW',state:'connected',send:bytes=>packets.push([...bytes])};
    Object.defineProperty(navigator,'requestMIDIAccess',{value:async()=>({inputs:new Map(),outputs:new Map([[port.id,port]])})});
    localStorage.setItem('tihulu-pocket-mixer-v1',JSON.stringify({receiver:'test',routes:{chords:{mode:'midi',output:'test',channel:3}}}));
  });
  const desktop=await desktopContext.newPage(),phone=await phoneContext.newPage(),errors=[];
  for(const page of [desktop,phone]) {
    page.on('pageerror',error=>errors.push(String(error)));
    await page.goto(url);
    await page.waitForSelector('body[data-pocket-ready="true"]');
  }
  await desktop.click('#mixer-open');
  await desktop.click('#midi-connect');
  await desktop.waitForFunction(()=>document.querySelector('#receiver-output').value==='test');
  await desktop.locator('#pairing > summary').click();
  await desktop.locator('#peer-backup > summary').click();
  await desktop.click('#peer-offer');
  await desktop.waitForFunction(()=>document.querySelector('#peer-code').value.startsWith('TM1.O.'));
  await phone.click('#mixer-open');
  await phone.locator('#pairing > summary').click();
  await phone.locator('#peer-backup > summary').click();
  await phone.locator('#peer-manual > summary').click();
  await phone.fill('#peer-paste',await desktop.inputValue('#peer-code'));
  await phone.click('#peer-join');
  await phone.waitForFunction(()=>document.querySelector('#peer-code').value.startsWith('TM1.A.'));
  await desktop.locator('#peer-manual > summary').click();
  await desktop.fill('#peer-paste',await phone.inputValue('#peer-code'));
  await desktop.click('#peer-accept');
  await desktop.waitForFunction(()=>document.querySelector('#peer-status').textContent==='Receiving MIDI');
  await phone.selectOption('#route-chords-mode','midi');
  await phone.selectOption('#route-chords-output','peer-midi');
  await phone.selectOption('#route-chords-channel','3');
  await phone.click('#mixer-close');
  await desktop.click('#mixer-close');
  await phone.locator('#pocket-midi-panel > summary').click();
  await phone.selectOption('#panel-group','follow');
  await phone.waitForSelector('#panel-tapeWow');
  assert.match(await phone.textContent('#panel-profile-status'),/Vintage Mellotron.*From host track name/);
  const before=await desktop.evaluate(()=>packets.length);
  const host=async context=>desktop.evaluate(value=>{
    window.hostContext=value;window.dispatchEvent(new Event('tihulu-host-context'));
  },context);
  await host({trackName:'Studio Flute',programs:[]});
  await phone.waitForSelector('#panel-breath');
  assert.match(await phone.textContent('#panel-profile-status'),/Studio Flute/);
  await phone.selectOption('#panel-group','strings');
  await host({trackName:'Retro Synth',programs:[]});
  await phone.waitForTimeout(100);
  assert.equal(await phone.inputValue('#panel-group'),'strings');
  assert.equal(await phone.locator('#panel-bowPressure').count(),1);
  await phone.selectOption('#panel-group','follow');
  await phone.waitForSelector('#panel-subOsc');
  await desktop.click('#mixer-open');
  await desktop.selectOption('#receiver-profile','mellotron');
  await phone.waitForSelector('#panel-tapeWow');
  assert.match(await phone.textContent('#panel-profile-status'),/Receiver’s selected set/);
  await desktop.selectOption('#receiver-profile','');
  await host({trackName:'Track 1',programs:[{channel:3,program:73,bankMSB:0,bankLSB:0}]});
  await phone.waitForSelector('#panel-breath');
  assert.match(await phone.textContent('#panel-profile-status'),/From MIDI program/);
  assert.equal(await desktop.evaluate(()=>packets.length),before,'Profile browsing sends no MIDI parameter changes.');
  await phone.locator('#panel-breath').fill('42');
  await desktop.waitForFunction(()=>packets.some(bytes=>bytes.join()==='178,2,42'));
  await desktop.click('#peer-close');
  await phone.waitForFunction(()=>document.querySelector('#panel-profile-status').textContent.startsWith('Waiting for an instrument set'));
  assert.equal(await phone.locator('#panel-breath').count(),0);
  assert.deepEqual(errors,[]);
  console.log('PASS paired app follows Mellotron, live host change and MIDI programs, preserves manual mode, receives manual override and clears on disconnect.');
  await desktopContext.close();await phoneContext.close();
}
run(process.argv[2] || 'http://localhost:8000/mobile-studio/').catch(error=>{console.error(error);process.exitCode=1;});
