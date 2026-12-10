// SPDX-License-Identifier: AGPL-3.0-or-later
const assert=require('node:assert/strict');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_BIN});
  const page=await browser.newPage({viewport:{width:375,height:812}});
  page.setDefaultTimeout(5000);
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  const labels=()=>page.locator('#pads strong').allTextContents();
  const click=s=>page.click(s);
  const load=async(id)=>{
    await click('#open-pad-library');
    await page.selectOption('#library-family','all');
    await page.selectOption('#library-item',id);
    await click('#library-load');
  };
  const current=()=>page.locator('#pocket-sets-0 .song-sets').getAttribute('data-page');
  try{
    await page.goto(process.argv[2]);
    await click('#lang');
    await load('radiohead-creep');
    const creep=['G','B/F#','C/G','Cm/G'];
    assert.deepEqual((await labels()).slice(0,8),[...creep,...creep]);
    const beats=async()=> (await page.locator('#pads small').allTextContents()).map(n=>parseFloat(n));
    assert.deepEqual((await beats()).slice(0,8),Array(8).fill(8));
    assert.equal(await page.locator('#pocket-sets-0 .ss-set').count(),1);
    await load('daft-punk-veridis-quo');
    const order=Array(12).fill(['Dm','G','Am','F','Am/E']).flat();
    const cycle=order.slice(0,16);
    assert.deepEqual(await labels(),cycle);
    assert.deepEqual((await beats()).slice(0,5),[4,4,4,2,2]);
    assert.equal(await page.getAttribute('.ss-source','href'),'https://www.chordlines.com/daft-punk/veridis-quo');
    assert.deepEqual(await page.locator('#pads .pad-degree span').allTextContents(),cycle.map((_,i)=>String(i+1)));
    await click('.ss-next');assert.equal(await current(),'1');
    await click('#pad-edit');await page.selectOption('#pad-slot','1');await page.fill('#pad-name','G solo');
    await click('#pad-save');await click('.ss-prev');assert.deepEqual(await labels(),cycle);
    await click('.ss-next');assert.equal((await labels())[1],'G solo');
    await click('#pad-edit');await page.selectOption('#pad-slot','1');await click('#pad-reset');
    assert.deepEqual(await labels(),order.slice(16,32));
    await click('.ss-edit summary');
    for(const width of [320,375,820,1220]){
      await page.setViewportSize({width,height:850});
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'overflow '+width);
    }
    if(process.env.SONG_SHOT)await page.locator('#pocket-sets-0').screenshot({path:process.env.SONG_SHOT});
    await click('.ss-only');await page.check('.ss-loop');
    await page.selectOption('.ss-enqueue','2');
    await click('.ss-queue');await click('.ss-queue');
    assert.deepEqual(await page.locator('.ss-order button').allTextContents(),['2','3','3']);
    await click('.ss-remove');assert.equal(await current(),'2');
    await click('.ss-full');await click('.ss-prev');
    await page.check('.ss-follow');
    await click('.ss-chord[data-step="15"]');
    await page.fill('.ss-beats','0.125');await click('.ss-replace');
    await click('#pads [data-chord="15"]');
    await page.waitForSelector('.song-sets[data-page="2"]');
    await page.reload();assert.equal(await current(),'2');assert.ok(await page.isChecked('.ss-loop'));
    await click('.ss-play');await page.waitForSelector('#pads [data-chord="0"].active');
    await click('#panic');assert.equal(await page.locator('#pads .active').count(),0);
    assert.equal(await page.getAttribute('.song-sets','data-playing'),'false');
    await click('.ss-edit summary');await click('.ss-reset');
    await click('.ss-chord[data-step="0"]');
    await page.selectOption('.ss-symbol','3');await click('.ss-add');
    assert.deepEqual((await labels()).slice(0,4),['Dm','F','G','Am']);
    await click('.ss-chord[data-step="1"]');await click('.ss-delete');
    assert.deepEqual(await labels(),cycle);
    await load('jazz-blue-bossa');
    assert.ok((await labels()).includes('Ebm7'));
    await click('#return-scale');assert.equal(await page.locator('.song-sets').count(),0);
    assert.deepEqual(errors,[]);
    console.log('PASS Pocket sets, navigation, source, edit, reset, cue, timed follow, loop, auto, panic, restore, 320–1220 px');
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
