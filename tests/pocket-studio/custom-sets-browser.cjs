// SPDX-License-Identifier: AGPL-3.0-or-later
const assert=require('node:assert/strict');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_BIN});
  try{
    const page=await browser.newPage({viewport:{width:390,height:820},hasTouch:true});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(6000);
    await page.addInitScript(()=>{
      const live=window.live=new Set();window.strikes=[];
      const port=Object.assign(new EventTarget(),{id:'monitor',name:'Test',type:'output',state:'connected',async open(){return this;},
        send([status,pitch,value]){
          const ch=status&15,key=128*ch+pitch,kind=status&240;
          if(kind===144&&value){live.add(key);strikes.push([ch,pitch]);}
          if(kind===128||kind===144&&!value)live.delete(key);
          if(kind===176&&[120,123].includes(pitch))for(const n of live)if((n>>7)===ch)live.delete(n);
        }});
      const access=Object.assign(new EventTarget(),{inputs:new Map(),outputs:new Map([[port.id,port]])});
      Object.defineProperty(navigator,'requestMIDIAccess',{value:async()=>access});
    });
    const panel=page.locator('#pocket-custom-0');
    const click=s=>page.click(s);
    const custom=s=>panel.locator('.cs-'+s);
    const store=(n=0)=>page.evaluate(n=>JSON.parse(localStorage.getItem('tihulu.customSets.v1:pocket-'+n)),n);
    const rows=async()=> (await store()).sets[0].steps;
    const select=(s,v)=>page.selectOption(s,String(v));
    const state=async value=>page.waitForFunction(value=>document.querySelector('#pocket-custom-0 .custom-sets').dataset.playing===value,String(value));
    await page.goto(process.argv[2]);await page.waitForSelector('body[data-pocket-ready]');
    assert.equal(await page.locator('.song-sets').count(),0);
    await click('#lang');await click('#pad-edit');await page.fill('#pad-name','Loose D');
    await select('#pad-sound','felt-piano');await page.fill('#voice-rows .voice-row:nth-child(1) input','12.5');
    await click('#pad-save');
    await custom('toggle').click();
    await custom('name').fill('A <live>');await custom('beats').fill('1.5');
    await custom('record').click();
    for(const n of [0,0,2])await page.tap('#pads [data-chord="'+n+'"]');
    await custom('record').click();
    assert.deepEqual((await rows()).map(x=>x.beats),[3,1.5]);
    const snapshot=(await rows())[0];
    assert.equal(snapshot.label,'Loose D');assert.equal(snapshot.sound,'felt-piano');
    assert.equal(snapshot.notes[0]%1,.125);
    await custom('pad').selectOption('custom');
    await custom('symbol').fill('junk');await custom('add').click();
    assert.ok(await custom('error').textContent());
    await custom('symbol').fill('Dm = D3 A3 D4 F4');await custom('beats').fill('2');
    await custom('add').click();
    assert.deepEqual((await rows())[2].notes,[50,57,62,65]);
    await custom('step').last().click();await custom('earlier').click();
    await custom('beats').fill('1');await custom('apply').click();
    assert.equal((await rows())[1].beats,1);
    await custom('step').last().click();await custom('delete').click();
    assert.equal((await rows()).length,2);
    await custom('order').locator('summary').click();await custom('queue').click();
    await custom('new').click();await custom('name').fill('B');
    await custom('pad').selectOption('custom');await custom('symbol').fill('Am/E');await custom('add').click();
    await custom('queue').click();await custom('loop').check();
    assert.deepEqual((await store()).queue,[0,1]);
    await custom('copy').click();await custom('remove').click();await custom('yes').click();
    assert.equal((await store()).sets.length,2);
    await page.reload();await page.waitForSelector('body[data-pocket-ready]');
    assert.equal(await custom('tab').first().innerText(),'A <live>');
    assert.equal(await custom('loop').isChecked(),true);
    assert.equal(await custom('record').getAttribute('aria-pressed'),'false');
    await click('#pad-edit');await click('#pad-reset');assert.deepEqual((await rows())[0],snapshot);
    await click('#mixer-open');await click('#midi-connect');
    for(const [part,channel] of Object.entries({chords:1,arp:2,bass:3,drums:10})){
      await select('#route-'+part+'-mode','both');
      await select('#route-'+part+'-output','monitor');
      await select('#route-'+part+'-channel',channel);
    }
    await click('#mixer-close');await click('#audio-start');
    await page.fill('#tempo','200');await page.locator('#tempo').press('Tab');
    await click('#arp-enabled');await click('#bass-enabled');
    await page.locator('#drum-pattern .groove-picker select').nth(1).selectOption('notes');
    await page.check('#drum-pattern .drum-enable input');
    await custom('play').click();await state(true);
    await page.waitForFunction(()=>[0,1,2,9].every(c=>strikes.some(([ch])=>c===ch)));
    await page.waitForFunction(()=>document.querySelector('.cs-status').textContent.includes('Am/E'));
    await click('[data-tab="trackpad"]');await page.waitForSelector('#backing-stop');
    await page.waitForFunction(()=>document.querySelector('#backing-stop').innerText.includes('Loose D'));
    await click('#backing-stop');await state(false);await page.waitForFunction(()=>!live.size);
    await click('[data-tab="chords"]');
    await custom('cue').click();
    await custom('step').first().click();await state(true);await state(false);
    await custom('play').click();await click('#panic');await state(false);
    await page.waitForTimeout(360);assert.ok(await page.evaluate(()=>!live.size));
    await click('#open-pad-library');await select('#library-family','all');await select('#library-item','radiohead-creep');await click('#library-load');
    assert.equal(await panel.isVisible(),false);await click('#pocket-switch-sets');
    assert.equal(await panel.isVisible(),true);assert.deepEqual((await rows())[0],snapshot);
    await click('#pocket-switch-sets');assert.equal(await page.locator('.song-sets').isVisible(),true);
    assert.deepEqual((await page.locator('#pads strong').allTextContents()).slice(0,4),['G','B/F#','C/G','Cm/G']);
    await click('#return-scale');
    await page.setViewportSize({width:1120,height:820});
    await click('#table-toggle');await click('#table-setup');await select('#table-bank-group',1);
    await click('#pocket-custom-1 .cs-toggle');await click('#pocket-custom-1 .cs-add');
    assert.equal((await store(1)).sets[0].steps.length,1);assert.equal((await rows()).length,2);
    await select('#table-bank-group',0);await click('#table-toggle');
    for(const width of [320,375,820,1220]){
      await page.setViewportSize({width,height:850});
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'overflow '+width);
    }
    assert.deepEqual(errors,[]);console.log('PASS Pocket free sets, exact pitches, manual steps, queue, recall, backing, panic, preset switch and two pad groups.');
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
