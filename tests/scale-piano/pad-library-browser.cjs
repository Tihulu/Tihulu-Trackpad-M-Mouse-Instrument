// SPDX-License-Identifier: AGPL-3.0-or-later
const assert = require('node:assert/strict');
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_BIN});
  try {
    const page=await browser.newPage({viewport:{width:375,height:812},hasTouch:true});
    page.setDefaultTimeout(6000);
    const errors=[];page.on('pageerror',e=>errors.push(String(e)));
    await page.addInitScript(()=>{
      window.wire=[];
      const port={id:'percussion',state:'connected',name:'Test',send:data=>wire.push(Array.from(data))};
      Object.defineProperty(navigator,'requestMIDIAccess',{value:async()=>({inputs:new Map(),outputs:new Map([[port.id,port]])})});
    });
    await page.goto(process.argv[2]);
    await page.click('#openSongs');
    await page.selectOption('#songChoice',{index:1});
    await page.click('#loadSong');
    assert.equal(await page.locator('#chordInstrument option').count(),108);
    await page.selectOption('#chordInstrument','kaval');
    await page.locator('[data-song-chord]').first().tap();
    assert.equal(await page.inputValue('#chordInstrument'),'kaval');
    assert.equal(await page.inputValue('#preset'),'grand-piano');
    await page.selectOption('#chordInstrument','cinema-strings');
    await page.locator('[data-song-chord]').first().tap();
    assert.equal(await page.inputValue('#preset'),'grand-piano');
    await page.locator('#drumLibrary summary').click();
    await page.selectOption('#drumLayout','davul');
    await page.selectOption('#drumTone','lofi');
    assert.equal(await page.locator('#drumPads button').count(),16);
    await page.locator('#drumPads button').first().tap();
    await page.click('#lang');
    assert.equal(await page.inputValue('#chordInstrument'),'cinema-strings');
    await page.reload();
    await page.waitForSelector('#chordInstrument');
    assert.equal(await page.inputValue('#drumLayout'),'davul');
    assert.equal(await page.inputValue('#drumTone'),'lofi');
    assert.equal(await page.inputValue('#chordInstrument'),'cinema-strings');
    await page.locator('#drumLibrary summary').click();
    await page.click('#connect');
    await page.selectOption('#output','percussion');
    await page.selectOption('#mode','midi');
    assert.equal(await page.isDisabled('#chordInstrument'),true);
    assert.equal(await page.isDisabled('#drumTone'),true);
    await page.evaluate(()=>{window.wire=[];});
    await page.locator('#drumPads button').first().tap();
    await page.waitForFunction(()=>wire.some(m=>m[0]===0x89));
    const hits=await page.evaluate(()=>wire);
    assert.deepEqual(hits,[[0x99,35,104],[0x89,35,0]]);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    assert.deepEqual(errors,[]);
    console.log('Scale Piano passed independent chord timbre, phone, TR, reload, drum layouts and isolated MIDI CH10 note lifecycle.');
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
