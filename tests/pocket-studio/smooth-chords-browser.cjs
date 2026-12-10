// SPDX-License-Identifier: AGPL-3.0-or-later
// node tests/pocket-studio/smooth-chords-browser.cjs http://localhost:8000/mobile-studio/
const assert = require('node:assert/strict');
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

function receiver() {
  const held = window.held = new Set();
  const log = window.log = [];
  const output = Object.assign(new EventTarget(), {
    id:'monitor', name:'Chord monitor', state:'connected', type:'output',
    async open(){return this;},
    send([status,pitch,value]){
      const type = status & 240, ch = 1 + (status & 15), key = ch*128 + pitch;
      if (type===176 && (pitch===120 || pitch===123)) {
        for (const n of held) if ((n>>7)===ch) held.delete(n);
      }
      if (type!==144 && type!==128) return;
      const on = type===144 && value>0;
      log.push({ch,pitch,on,at:performance.now()});
      if (on) held.add(key); else held.delete(key);
    },
  });
  const access = Object.assign(new EventTarget(), {inputs:new Map(), outputs:new Map([[output.id,output]])});
  Object.defineProperty(navigator,'requestMIDIAccess',{value:async()=>access});
}

async function verify(page,url) {
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(receiver);
  const start = new Date('2026-01-02T12:00:00Z');
  await page.clock.install({time:start});
  await page.goto(url);
  page.setDefaultTimeout(6000);
  const click = s=>page.click(s);
  const pad = n=>'#pads [data-chord="'+n+'"]';
  const settings = ()=>page.evaluate(()=>['smooth-changes','change-tolerance','restrike-common'].map(id=>{
    const el=document.getElementById(id);
    return el.type==='checkbox'?el.checked:Number(el.value);
  }));
  const clear = ()=>page.evaluate(()=>log.length=0);
  const packets = ()=>page.evaluate(()=>log);
  const voices = channel=>page.evaluate(ch=>Array.from(held).filter(key=>(key>>7)===ch).map(key=>key&127).sort((a,b)=>a-b),channel);
  const checkLayout = async()=>{
    for (const width of [320,390,850]) {
      await page.setViewportSize({width,height:820});
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'viewport '+width);
    }
  };

  await page.waitForSelector('body[data-pocket-ready]');
  assert.deepEqual(await settings(),[false,50,false]);
  assert.equal(await page.isDisabled('#change-tolerance'),true);
  assert.equal(await page.isEnabled('#restrike-common'),true);
  assert.deepEqual(await page.locator('#change-tolerance').evaluate(el=>[el.type,el.min,el.max]),['range','10','120']);
  await page.check('#smooth-changes');
  await page.fill('#change-tolerance','80');
  assert.equal(await page.textContent('#change-ms'),'80 ms');
  assert.equal(await page.getAttribute('#change-tolerance','aria-valuetext'),'80 ms');
  await page.check('#restrike-common');
  await checkLayout();
  await click('#lang');
  assert.deepEqual(await settings(),[true,80,true]);
  assert.equal(await page.locator('html').getAttribute('lang'),'tr');
  assert.equal(await page.textContent('[data-t=smoothChanges]'),'Yumuşak geçiş');
  assert.equal(await page.textContent('[data-t=restrikeCommon]'),'Ortak notaları yeniden çal');
  await checkLayout();
  await click('#lang');
  await click('#table-toggle');
  await click('#table-setup');
  await page.selectOption('#table-bank-group','1');
  assert.deepEqual(await settings(),[false,50,false]);
  await page.check('#smooth-changes');
  await page.fill('#change-tolerance','30');
  await page.reload();
  await page.waitForSelector('.table-playing');
  await click('#table-setup');
  assert.deepEqual(await settings(),[true,30,false]);
  await page.selectOption('#table-bank-group','0');
  assert.deepEqual(await settings(),[true,80,true]);
  await click('#table-toggle');
  await page.uncheck('#smooth-changes');
  await page.uncheck('#restrike-common');
  console.log('PASS narrow layouts, language switch, independent banks and persistence');

  await click('#mixer-open');
  await click('#midi-connect');
  for (const part of ['chords','arp','bass','drums']) {
    await page.selectOption('#route-'+part+'-mode','both');
    await page.selectOption('#route-'+part+'-output','monitor');
  }
  await click('#mixer-close');
  await click('#audio-start');
  await click('#latch');
  await click(pad(0));
  await page.waitForFunction(()=>held.size===3);
  assert.deepEqual(await voices(1),[60,64,67]);
  await clear();
  await click(pad(2));
  assert.deepEqual(await voices(1),[64,67,71]);
  const common = events=>events.filter(e=>e.ch===1 && [64,67].includes(e.pitch));
  assert.deepEqual(common(await packets()),[],'C to Em ties E and G by default');
  await page.check('#restrike-common');
  await clear();
  await click(pad(0));
  assert.deepEqual(await voices(1),[60,64,67]);
  const repeated = common(await packets());
  for (const note of [64,67]) assert.deepEqual(repeated.filter(e=>e.pitch===note).map(e=>e.on),[false,true]);
  await click(pad(0));
  assert.deepEqual(await voices(1),[]);

  // Another player holding the same E and G must not receive either note-off.
  await click('#table-toggle');
  await click('.table-layout summary');
  await page.check('[data-table-visible="chords2"]');
  await click('.table-layout summary');
  const press = (bank,index,id,type)=>page.dispatchEvent('#table-'+bank+'-pads [data-index="'+index+'"]',type,
    {pointerType:'touch',pointerId:id,button:0,bubbles:true});
  const tap = async n=>{
    await press('chords',n,1,'pointerdown');
    await press('chords',n,1,'pointerup');
  };
  await press('chords2',2,2,'pointerdown');
  await tap(0);
  await clear();
  await tap(2);
  await tap(2);
  assert.deepEqual(common(await packets()),[]);
  assert.deepEqual(await voices(1),[64,67,71]);
  await press('chords2',2,2,'pointerup');
  assert.deepEqual(await voices(1),[]);
  await click('#table-toggle');
  await click('#latch');
  console.log('PASS tied and re-struck common notes and independent MIDI owners');

  // Drive the production timers with browser virtual time. A sixteenth is 125 ms
  // here. This allows both early and late changes without wall-clock races.
  await page.fill('#tempo','120');await page.locator('#tempo').press('Tab');
  await page.selectOption('#arp-rate','1/16');
  await page.selectOption('#bass-rate','1/16');
  await page.selectOption('#bass-style','root');
  await click('#arp-enabled');await click('#bass-enabled');
  await page.check('#drum-pattern .drum-enable input');
  await page.focus(pad(0));
  await page.clock.pauseAt(new Date(start.getTime()+30*60*1000));
  const down=k=>page.keyboard.down(k),up=k=>page.keyboard.up(k);
  const run=ms=>page.clock.runFor(ms);
  const noteOns=(events,ch)=>events.filter(e=>e.on && e.ch===ch);
  const hits=(events,ch)=>noteOns(events,ch).map(e=>e.pitch);
  // With the option disabled the second press starts a fresh downbeat.
  await clear();
  await down('a');await run(180);await up('a');
  await run(30);await down('d');await run(60);await up('d');
  assert.deepEqual(hits(await packets(),10),[36,42,36,42]);
  await run(300);
  await page.evaluate(()=>document.getElementById('smooth-changes').click());
  assert.deepEqual(await settings(),[true,80,true]);
  await clear();
  await down('a');await run(180);await up('a');
  await run(30);await down('d'); // Em, 40 ms before the pulse
  await run(280);await up('d');
  await run(20);await down('a'); // C, 10 ms after the pulse
  await run(165);
  const events=await packets();
  assert.deepEqual(hits(events,10),[36,42,42,38,42],'the kick never repeats on a change');
  assert.deepEqual(hits(events,2).slice(0,4),[60,64,71,64],'the arpeggio retains its step');
  assert.equal(hits(events,3).at(-1),36);
  for (const ch of [2,3]) {
    const attacks=noteOns(events,ch);
    assert.equal(attacks.length,6,'one attack per pulse on channel '+ch);
    assert.deepEqual(attacks.map(e=>Math.round((e.at-attacks[0].at)/125)),[0,1,2,3,4,5]);
  }
  await up('a');await run(400);
  assert.equal(await page.evaluate(()=>held.size),0);
  await clear();await run(500);
  assert.deepEqual(await packets(),[],'a long rest stops every note-triggered part');
  await down('a');await run(85);
  assert.deepEqual(hits(await packets(),10),[36,42]);
  await up('a');await run(20);await down('d');
  await page.evaluate(()=>document.getElementById('panic').click());
  await up('d');await clear();await run(700);
  assert.equal(await page.evaluate(()=>held.size),0);
  assert.deepEqual((await packets()).filter(e=>e.on),[],'panic cancels pending changes');
  assert.deepEqual(errors,[]);
  console.log('PASS early and late changes, arpeggio and bass phase, drum groove, rests and panic');
}

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_BIN});
  try {await verify(await browser.newPage({viewport:{width:390,height:820},hasTouch:true}),process.argv[2]);}
  finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
