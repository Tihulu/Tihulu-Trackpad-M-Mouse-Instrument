// SPDX-License-Identifier: AGPL-3.0-or-later
// node tests/pocket-studio/live-tabs-browser.cjs http://localhost:8000/mobile-studio/
const assert=require('node:assert/strict');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE || 'playwright');

// Route the real built-in instruments and inspect the same performance at a
// virtual MIDI receiver. Independent channels distinguish one-shot drums,
// backing tracks and live notes, including the helper's shared internal bus.
function receiver() {
  const held=window.held=new Set(), attacks=window.attacks=[];
  const output=Object.assign(new EventTarget(),{id:'pocket-test',name:'Test monitor',state:'connected',type:'output',
    async open(){return this;},
    send([status,note,value]){
      const channel=(status&15)+1,kind=status&240,key=channel*128+note;
      if(kind===144 && value){held.add(key);attacks.push([channel,note]);}
      if(kind===128 || (kind===144 && !value))held.delete(key);
      if(kind===176 && [120,123].includes(note))for(const k of held)if((k>>7)===channel)held.delete(k);
    }
  });
  const access=Object.assign(new EventTarget(),{inputs:new Map(),outputs:new Map([[output.id,output]])});
  Object.defineProperty(navigator,'requestMIDIAccess',{value:async()=>access});
  window.sounding=ch=>[...held].filter(k=>(k>>7)===ch).map(k=>k&127).sort((a,b)=>a-b);
  const connect=AudioNode.prototype.connect;
  AudioNode.prototype.connect=function(destination,...args){
    if(destination instanceof AudioDestinationNode) {
      const meter=this.context.createAnalyser();
      connect.call(this,meter);
      const samples=new Float32Array(meter.fftSize);
      window.audible=()=>{meter.getFloatTimeDomainData(samples);return samples.some(v=>Math.abs(v)>.0001);};
    }
    return connect.call(this,destination,...args);
  };
}

async function verify(page,url) {
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(receiver);
  await page.goto(url);
  page.setDefaultTimeout(5000);
  const click=s=>page.click(s);
  const tab=part=>click('[data-tab='+part+']');
  const chord='#pads [data-chord="0"]';
  const notes=channel=>page.evaluate(ch=>sounding(ch),channel);
  const clear=()=>page.evaluate(()=>attacks.length=0);
  const played=(...channels)=>page.waitForFunction(list=>list.every(ch=>attacks.some(([c])=>c===ch)),channels);
  const backing=()=>played(2,3,10);
  const playing=()=>page.getAttribute('#pocket-sets-0 .song-sets','data-playing');
  const tempo=async bpm=>{await page.fill('#tempo',String(bpm));await page.locator('#tempo').press('Tab');};
  const quiet=async()=>{
    await page.waitForFunction(()=>!held.size);
    await clear();
    await page.waitForTimeout(550);
    assert.deepEqual(await page.evaluate(()=>attacks),[],'a stopped accompaniment woke up');
  };
  await click('#mixer-open');
  await click('#midi-connect');
  for(const [part,channel] of Object.entries({chords:1,arp:2,bass:3,air:4,trackpad:5,helper:7,drums:10})){
    await page.selectOption('#route-'+part+'-mode','both');
    await page.selectOption('#route-'+part+'-output','pocket-test');
    await page.selectOption('#route-'+part+'-channel',String(channel));
  }
  await click('#mixer-close');await click('#audio-start');
  await tempo(200);
  await click('#arp-enabled');await click('#bass-enabled');
  await page.locator('#drum-pattern .groove-picker select').nth(1).selectOption('notes');
  await page.check('#drum-pattern .drum-enable input');

  // A finger or key left down is temporary. It must never become a latch.
  await page.focus(chord);await page.keyboard.down('a');await played(1,2,3,10);
  await tab('drums');assert.deepEqual(await notes(1),[]);await page.keyboard.up('a');await quiet();

  // Record a one-bar phrase, leave the source tab, and hear another complete
  // pass while also playing the fretted surface. Only Stop ends the take.
  await tab('chords');
  await click('.loop-panel summary');await page.fill('[data-loop-bars]','1');
  await click('[data-loop-action=record]');await page.waitForSelector('[data-loop-state=recording]');
  await page.focus(chord);await page.keyboard.down('a');await played(1,2,3,10);
  await page.waitForTimeout(350);await page.keyboard.up('a');
  await page.waitForSelector('[data-loop-state=playing]');
  await tab('trackpad');await clear();
  await click('#trackpad-surface');await played(1,2,3,5,10);
  assert.equal(await page.getAttribute('[data-loop-state]','data-loop-state'),'playing');
  assert.match(await page.textContent('#backing-stop'),/Stop loop.*1\/1/);
  await click('#backing-stop');await quiet();
  assert.equal(await page.getAttribute('[data-loop-state]','data-loop-state'),'idle');
  assert.equal(await page.isEnabled('[data-loop-action=play]'),true,'the loop is still available');
  console.log('PASS momentary release and recorded loop with live trackpad');

  await tab('chords');await click('#latch');await click(chord);
  await backing();
  const latched=await notes(1);
  assert.ok(latched.length>=3);
  await tab('drums');await click('#pads [data-drum="kick"]');
  await click('#grid-size-drums [data-size="3"]');await page.selectOption('#drum-tone','deep808');
  await tab('air');await click('#surface');
  await tab('helper');await click('#helper-test');
  await tab('trackpad');await click('#trackpad-surface');
  await played(4,5,7);await clear();await backing();
  assert.deepEqual(await notes(1),latched);
  await page.waitForFunction(()=>audible());
  await click('#table-toggle');await clear();await backing();
  assert.deepEqual(await notes(1),latched);await click('#table-toggle');
  await tab('chords');assert.equal(await page.getAttribute(chord,'aria-pressed'),'true');
  await click(chord);await quiet();await click('#latch');
  console.log('PASS latch, bass, arpeggio, drums, air, helper and trackpad');

  // A short phrase spans two 3×3 sets. Both a page turn and the loop wrap
  // must really happen, without ever revisiting the hidden chord panel.
  await click('#grid-size-chords [data-size="3"]');
  await click('#open-pad-library');await page.selectOption('#library-family','all');
  await page.selectOption('#library-item','katibim-vocal-opening');await click('#library-load');
  await tempo(120);
  await click('.ss-edit summary');await page.check('.ss-loop');await click('.ss-play');
  assert.equal(await playing(),'true');
  await tab('drums');
  assert.equal(await playing(),'true','leaving the Chords tab stopped the song');
  await click('#grid-size-drums [data-size="5"]');
  await click('#pads [data-drum]');await clear();
  await page.waitForFunction(()=>document.querySelector('.song-sets').dataset.page==='1');
  await tab('trackpad');await click('#trackpad-surface');await played(1,2,3,5,10);
  await page.waitForFunction(()=>document.querySelector('.song-sets').dataset.page==='0');
  assert.equal(await playing(),'true');
  await tab('chords');assert.equal(await playing(),'true');
  assert.equal(await page.locator('#pads .active').count(),1);
  await click('#table-toggle');await clear();await played(1,2,3,10);
  await click('#table-toggle');assert.equal(await playing(),'true');
  await tab('helper');
  await click('#panic');assert.equal(await playing(),'false');await quiet();
  console.log('PASS auto song, hidden set change, loop wrap, Tabletop, return and Panic');

  // Stop accompaniment on another tab, leaving the player's note intact.
  await tab('chords');await click('#open-pad-library');await page.selectOption('#library-family','all');
  await page.selectOption('#library-item','daft-punk-veridis-quo');await click('#library-load');
  await tempo(120);await click('.ss-play');await tab('trackpad');
  await page.waitForSelector('#backing-stop');
  assert.match(await page.textContent('#backing-stop'),/Dm/);
  await page.waitForFunction(()=>document.querySelector('#backing-stop strong').textContent==='G');
  const cdp=await page.context().newCDPSession(page);
  const surface=page.locator('#trackpad-surface');
  await surface.scrollIntoViewIfNeeded();
  const box=await surface.boundingBox();
  await clear();
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',
    touchPoints:[{id:1,x:box.x+box.width/2,y:box.y+box.height/2}]});
  await played(5);
  const solo=await notes(5);assert.equal(solo.length,1);
  await click('#backing-stop');
  assert.equal(await playing(),'false');
  assert.deepEqual(await notes(1),[]);assert.deepEqual(await notes(5),solo);
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await quiet();
  assert.equal(await page.isVisible('#backing-stop'),false);
  await tab('chords');await click('#latch');await click(chord);await tab('drums');
  await click('#backing-stop');await quiet();
  assert.equal(await page.isVisible('#backing-stop'),false);
  assert.deepEqual(errors,[]);
  console.log('PASS backing status and selective stop preserve live notes');
}

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_BIN});
  try {
    const page=await browser.newPage({viewport:{width:390,height:840},hasTouch:true});
    await verify(page,process.argv[2]);
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
