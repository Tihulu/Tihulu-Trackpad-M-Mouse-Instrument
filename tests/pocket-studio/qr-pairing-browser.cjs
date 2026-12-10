// SPDX-License-Identifier: AGPL-3.0-or-later
// Exercise QR pixels and the live UI around a real two-context WebRTC connection.
const assert=require('node:assert/strict');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE || 'playwright');

async function run(url) {
  const browser=await chromium.launch({executablePath:process.env.CHROME_BIN,args:[
    '--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream',
    '--allow-loopback-in-peer-connection','--disable-features=WebRtcHideLocalIpsWithMdns',
  ]});
  const errors=[];
  try {
    const computerContext=await browser.newContext({permissions:['microphone'],viewport:{width:980,height:940}});
    const phoneContext=await browser.newContext({permissions:['microphone'],viewport:{width:390,height:844},isMobile:true,hasTouch:true});
    await computerContext.addInitScript(()=>{
      window.packets=[];
      const port={id:'iac',name:'Logic IAC',state:'connected',send:bytes=>packets.push([...bytes])};
      Object.defineProperty(navigator,'requestMIDIAccess',{value:async()=>({inputs:new Map(),outputs:new Map([[port.id,port]])})});
      Object.defineProperty(navigator,'bluetooth',{value:undefined});
    });
    await phoneContext.addInitScript(()=>{
      Object.defineProperty(navigator,'bluetooth',{value:undefined});
      Object.defineProperty(navigator,'requestMIDIAccess',{value:undefined});
    });
    const computer=await computerContext.newPage(),phone=await phoneContext.newPage();
    for(const page of [computer,phone])page.on('pageerror',error=>errors.push(String(error)));
    await computer.goto(url+'#pairing');
    await computer.waitForSelector('body[data-pocket-ready="true"]');
    await computer.click('#peer-backup > summary');
    await computer.uncheck('#peer-bank');
    await computer.click('#peer-offer');
    assert.match(await computer.textContent('#peer-status'),/Connect MIDI/);
    assert.equal(await computer.locator('#peer-qr-card').isHidden(),true);
    await computer.click('#midi-connect');await computer.selectOption('#receiver-output','iac');
    await computer.click('#peer-offer');await computer.waitForSelector('#peer-qr-card:not([hidden])');
    const invite=await computer.evaluate(async()=>{
      const {decodeQRImage}=await import('./pairing-qr.js');
      return decodeQRImage(document.querySelector('#peer-qr'));
    });
    assert.match(invite,/^https:\/\/tihulu\.github\.io\/.*#pair=TQ1\./);
    const original=await computer.inputValue('#peer-code');
    assert.match(original,/^TM1\.O\./);
    // A native phone camera opens the URL; importing it does not connect before
    // the musician asks to create the reply.
    await phone.goto(url+new URL(invite).hash);
    await phone.waitForSelector('#peer-invite:not([hidden])');
    assert.equal(new URL(phone.url()).hash,'#pairing');
    assert.equal(await phone.inputValue('#peer-code'),'');
    await phone.click('#peer-reply');await phone.waitForSelector('#peer-qr-card:not([hidden])');
    assert.match(await phone.inputValue('#peer-code'),/^TM1\.A\./);
    assert.equal(await phone.locator('#pairing').evaluate(e=>e.scrollWidth<=e.clientWidth+1),true);
    // Scan the visible 360px QR, not its original higher-resolution canvas.
    const replyPNG=await phone.locator('#peer-qr').screenshot();
    await computer.setInputFiles('#peer-image-file',{name:'reply.png',mimeType:'image/png',buffer:replyPNG});
    await computer.waitForFunction(()=>document.querySelector('#peer-status').textContent==='Receiving MIDI').catch(async error=>{
      console.error('QR receive state',await computer.evaluate(()=>({pair:document.querySelector('#peer-status').textContent,qr:document.querySelector('#peer-qr-status').textContent,incoming:document.querySelector('#peer-paste').value.slice(0,40),visibility:document.visibilityState})),await phone.textContent('#peer-status'));throw error;
    });
    await phone.waitForFunction(()=>document.querySelector('#peer-status').textContent.startsWith('Paired.'));
    assert.equal(await computer.locator('#peer-qr-card').isHidden(),true);
    assert.equal(await phone.locator('#peer-qr-card').isHidden(),true);
    await phone.selectOption('#route-chords-mode','midi');
    await phone.selectOption('#route-chords-output','peer-midi');
    await phone.selectOption('#route-chords-channel','5');
    await phone.click('#mixer-close');await phone.click('#audio-start');
    await phone.click('[data-tab=chords]');
    await phone.locator('[data-chord="0"]').first().dispatchEvent('pointerdown',{pointerId:91,pointerType:'touch',button:0,buttons:1});
    await computer.waitForFunction(()=>packets.some(bytes=>bytes[0]===0x94&&bytes[2]>0));
    await phone.locator('[data-chord="0"]').first().dispatchEvent('pointerup',{pointerId:91,pointerType:'touch',button:0,buttons:0});
    await computer.waitForFunction(()=>packets.some(bytes=>bytes[0]===0x84));
    assert.equal(await computer.evaluate(()=>packets.filter(bytes=>(bytes[0]&0xf0)===0x90).length>0),true);
    await computer.click('#peer-close');
    await phone.click('#mixer-open');
    // Data-channel close and ICE failure can race in different Chromium builds;
    // either terminal event must retire the session and its outgoing QR.
    await phone.waitForFunction(()=>document.querySelector('#peer-close').disabled && !document.querySelector('#peer-code').value);
    assert.match(await phone.textContent('#peer-status'),/Pairing ended|Pairing failed/);
    assert.equal(await computer.inputValue('#peer-code'),'');
    assert.equal(await phone.inputValue('#peer-code'),'');

    // An answer opened in a different window must not create another receiver.
    await phone.evaluate(()=>document.querySelector('#peer-image-file').value='');
    await phone.setInputFiles('#peer-image-file',{name:'old-reply.png',mimeType:'image/png',buffer:replyPNG});
    await phone.waitForFunction(()=>document.querySelector('#peer-status').textContent.includes('same receiving window'));
    assert.equal(await phone.inputValue('#peer-code'),'');
    await cameraPair(computer,phone);
    await checkCameraLifecycle(phone);
    assert.deepEqual(errors,[]);
    await computerContext.close();await phoneContext.close();
    console.log('PASS QR invite deep link, phone consent, rendered reply photo, real WebRTC MIDI note/on-off, two live camera scans, disconnect, wrong-window recovery and camera cancellation.');
  }finally{await browser.close();}
}

async function showToCamera(page,png) {
  await page.evaluate(async data=>{
    const image=new Image();image.src=data;await image.decode();
    Object.defineProperty(navigator.mediaDevices,'getUserMedia',{configurable:true,value:async()=>{
      const canvas=document.createElement('canvas');canvas.width=640;canvas.height=640;
      const context=canvas.getContext('2d');context.fillStyle='white';context.fillRect(0,0,640,640);
      context.imageSmoothingEnabled=false;
      const stream=canvas.captureStream(10);window.scannerFixture={canvas,stream};
      context.drawImage(image,Math.floor((640-image.width)/2),Math.floor((640-image.height)/2));
      stream.getVideoTracks()[0].requestFrame?.();return stream;
    }});
  },'data:image/png;base64,'+png.toString('base64'));
}
async function cameraPair(computer,phone) {
  await computer.click('#peer-offer');await computer.waitForSelector('#peer-qr-card:not([hidden])');
  await showToCamera(phone,await computer.locator('#peer-qr').screenshot());
  await phone.click('#peer-scan');
  await phone.waitForSelector('#peer-qr-card:not([hidden])');
  assert.equal(await phone.evaluate(()=>scannerFixture.stream.getVideoTracks()[0].readyState),'ended');
  await showToCamera(computer,await phone.locator('#peer-qr').screenshot());
  await computer.click('#peer-scan');
  await computer.waitForFunction(()=>document.querySelector('#peer-status').textContent==='Receiving MIDI');
  await phone.waitForFunction(()=>document.querySelector('#peer-status').textContent.startsWith('Paired.'));
  assert.equal(await computer.evaluate(()=>scannerFixture.stream.getVideoTracks()[0].readyState),'ended');
  await computer.click('#peer-close');
  await phone.waitForFunction(()=>document.querySelector('#peer-close').disabled && !document.querySelector('#peer-code').value);
}

async function checkCameraLifecycle(page) {
  // Cancellation while the permission prompt is still pending must stop a late
  // stream and must not reopen the camera after the dialog is dismissed.
  await page.evaluate(()=>{
    window.cameraStops=0;
    Object.defineProperty(navigator.mediaDevices,'getUserMedia',{configurable:true,value:()=>new Promise(resolve=>{window.resolveCamera=resolve;})});
  });
  await page.click('#peer-scan');
  await page.waitForFunction(()=>typeof resolveCamera==='function');
  await page.click('#peer-scan-stop');
  await page.evaluate(()=>resolveCamera({getTracks:()=>[{stop(){cameraStops++;}}]}));
  await page.waitForFunction(()=>cameraStops===1);
  assert.equal(await page.locator('#peer-scanner').isHidden(),true);
  await page.evaluate(()=>{
    Object.defineProperty(navigator.mediaDevices,'getUserMedia',{configurable:true,value:async()=>{throw new DOMException('Denied','NotAllowedError');}});
  });
  await page.click('#peer-scan');
  await page.waitForFunction(()=>document.querySelector('#peer-qr-status').textContent.includes('declined'));
  assert.equal(await page.locator('#peer-image').isEnabled(),true);
  assert.equal(await page.locator('#peer-scan').isEnabled(),true);
  // A real captured video track is stopped when the pairing section is closed.
  await page.evaluate(()=>{
    Object.defineProperty(navigator.mediaDevices,'getUserMedia',{configurable:true,value:async()=>{
      const canvas=document.createElement('canvas');canvas.width=640;canvas.height=480;
      const ctx=canvas.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,640,480);
      const stream=canvas.captureStream(5);window.cameraTrack=stream.getVideoTracks()[0];return stream;
    }});
  });
  await page.click('#peer-scan');
  await page.waitForFunction(()=>document.querySelector('#peer-video').srcObject?.getVideoTracks()[0].readyState==='live');
  await page.locator('#pairing > summary').click();
  await page.waitForFunction(()=>cameraTrack.readyState==='ended');
}
run(process.argv[2] || 'http://127.0.0.1:8765/mobile-studio/').catch(error=>{console.error(error);process.exitCode=1;});
