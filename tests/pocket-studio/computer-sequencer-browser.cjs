// SPDX-License-Identifier: AGPL-3.0-or-later
// node tests/pocket-studio/computer-sequencer-browser.cjs http://localhost:8765/mobile-studio/
const assert=require('node:assert/strict');
const {withPairedSong,loadSong,checkDownbeats,heldNotes}=require('./network-clock-browser.cjs');

// Hold *all* phone traffic, including heartbeats, then forward it in order.
// This leaves the two browser clocks and the receiver's timers untouched.
function pauseLink(){
  const proto=RTCDataChannel.prototype,send=proto.send,queue=[];
  proto.send=function(data){queue.push([this,data]);};
  window.resumeLink=()=>{
    proto.send=send;
    for(const [dc,data] of queue)send.call(dc,data);
    return queue.filter(([,data])=>typeof data!=='string').length;
  };
}

function checkScore(frames,out){
  const commands=frames.filter(({bytes:b})=>String.fromCharCode(...b.slice(0,4))==='SEQ1')
    .map(({bytes})=>JSON.parse(new TextDecoder().decode(Uint8Array.from(bytes.slice(8)))));
  assert.deepEqual(commands.filter(c=>c.type!=='settings').map(c=>c.type),['start','stop']);
  assert.equal(commands[0].bpm,107);
  assert.equal(commands[0].steps.length,60,'The phone must send the whole arrangement across set changes');
  assert.ok(frames.some(({bytes:[s,,v]})=>s===0x94&&v),'Live Trackpad must use direct MIDI');
  assert.ok(!frames.some(({bytes:[s]})=>s===1 || ([0,1,2,9].includes(s&15)&&s>=128&&s<160)),
    'Phone sent duplicate accompaniment MIDI while the computer owned playback');
  checkDownbeats(out);
  const arp=out.filter(({bytes:[s,,v]})=>s===0x91&&v);
  assert.deepEqual(arp.slice(0,17).map(({bytes})=>bytes[1]),
    [50,62,57,62,50,65,62,62,43,59,55,55,43,62,59,55,45],
    'Missing or doubled synthwave steps across Dm, G and Am');
  assert.ok(Math.abs(arp[16].at-arp[0].at-8*60000/107)<300,'Computer lost the 107 BPM tempo');
  assert.deepEqual(heldNotes(out),[]);
}

async function quiet(computer){
  const before=await computer.evaluate(()=>logicOut.length);
  await computer.waitForTimeout(450);
  const out=await computer.evaluate(()=>logicOut);
  assert.equal(out.length,before,'A sequencer continued after stop or disconnect');
  assert.deepEqual(heldNotes(out),[]);
}

async function run(url){
  await withPairedSong(url,'computer',async(computer,phone)=>{
    const negotiated=enabled=>phone.waitForFunction(expected=>
      document.querySelector('#peer-midi-stats').textContent.includes('Computer Sequencer')===expected,enabled);
    await negotiated(true);
    await phone.selectOption('#route-trackpad-mode','midi');
    await phone.selectOption('#route-trackpad-output','peer-midi');
    await phone.selectOption('#route-trackpad-channel','5');
    await loadSong(phone);
    const play='#pocket-sets-0 .ss-play';
    await phone.click(play);
    await computer.waitForFunction(()=>logicOut.some(({bytes:[s,n,v]})=>s===0x90&&n===50&&v));
    await phone.evaluate(pauseLink);
    await computer.waitForFunction(()=>logicOut.some(({bytes:[s,n,v]})=>s===0x90&&n===43&&v));
    assert.equal(await phone.evaluate(()=>resumeLink()),0,'Automatic notes still depend on the phone');
    assert.match(await computer.textContent('#peer-midi-stats'),/Computer Sequencer.*Playing/);
    assert.equal(await computer.isDisabled('#receiver-delay'),true);

    // Hold a real Trackpad touch while stopping the backing from another tab.
    await phone.click('[data-tab=trackpad]');
    const surface=phone.locator('#trackpad-surface');
    await surface.scrollIntoViewIfNeeded();
    const box=await surface.boundingBox(),cdp=await phone.context().newCDPSession(phone);
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',
      touchPoints:[{id:1,x:box.x+box.width/2,y:box.y+box.height/2}]});
    await computer.waitForFunction(()=>[0x94,0x90].every(status=>
      logicOut.some(({bytes:[s,n,v]})=>s===status&&v&&(s===0x94||n===45))));
    await phone.click('#backing-stop');
    await computer.waitForFunction(()=>logicOut.some(({bytes:[s,n]})=>s===0x80&&n===45));
    await computer.waitForTimeout(250); // Allow the last drum gate to release.
    assert.deepEqual(heldNotes(await computer.evaluate(()=>logicOut)).map(k=>k.split('/')[0]),['4'],
      'Backing stop must leave only the live solo on channel 5');
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    await computer.waitForFunction(()=>logicOut.some(({bytes:[s]})=>s===0x84));
    await quiet(computer);
    const {frames,out}=await computer.evaluate(()=>({frames:framesIn,out:logicOut}));
    checkScore(frames,out);

    // Returning to the previous buffered mode must not require another QR.
    await computer.selectOption('#receiver-delay','100');
    await negotiated(false);
    await computer.evaluate(()=>{framesIn.length=0;logicOut.length=0;});
    await phone.click('[data-tab=chords]');
    await phone.click(play);
    await computer.waitForFunction(()=>logicOut.some(({bytes:[s,,v]})=>s===0x90&&v));
    const fallback=await computer.evaluate(()=>({first:framesIn.find(({bytes})=>bytes[0]===1)?.at,
      played:logicOut.find(({bytes:[s,,v]})=>s===0x90&&v).at}));
    assert.ok(fallback.played-fallback.first>=85,'Timed MIDI did not resume with a 100 ms buffer');
    await phone.click('#pocket-sets-0 .ss-stop');
    await computer.waitForTimeout(300);
    await quiet(computer);

    // A manually entered voicing must travel through the same transport.
    await computer.selectOption('#receiver-delay','computer');
    await negotiated(true);
    await phone.click('#pocket-switch-sets');
    const custom=phone.locator('#pocket-custom-0');
    await custom.locator('.cs-pad').selectOption('custom');
    await custom.locator('.cs-symbol').fill('Em = E3 B3 E4 G4');
    await custom.locator('.cs-beats').fill('4');
    await custom.locator('.cs-add').click();
    await computer.evaluate(()=>{framesIn.length=0;logicOut.length=0;});
    await custom.locator('.cs-play').click();
    await computer.waitForFunction(()=>logicOut.some(({bytes:[s,,v]})=>s===0x91&&v));
    assert.equal(await computer.evaluate(()=>framesIn.some(({bytes})=>bytes[0]===1)),false);
    assert.deepEqual(await computer.evaluate(()=>logicOut.filter(({bytes:[s,,v]})=>s===0x90&&v)
      .map(({bytes})=>bytes[1])),[52,59,64,67]);
    await phone.click('#panic');
    await computer.waitForFunction(()=>logicOut.some(({bytes:[s,n]})=>s===0x80&&n===52));
    await computer.waitForTimeout(150);
    await quiet(computer);
    await computer.evaluate(()=>{logicOut.length=0;});
    await custom.locator('.cs-play').click();
    await computer.waitForFunction(()=>logicOut.some(({bytes:[s,,v]})=>s===0x91&&v));
    await computer.click('#peer-close');
    await quiet(computer);
  });
  console.log('PASS Computer Sequencer, Veridis Quo over QR, phone traffic paused across Dm–G, direct solo, selective stop, buffered fallback, custom set, panic and disconnect.');
}
run(process.argv[2]).catch(e=>{console.error(e);process.exitCode=1;});
