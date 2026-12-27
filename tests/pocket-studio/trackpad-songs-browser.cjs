// SPDX-License-Identifier: AGPL-3.0-or-later
// UI_BROWSER=chromium node tests/pocket-studio/trackpad-songs-browser.cjs http://localhost:8000/mobile-studio/
const assert = require('node:assert/strict');
const driver = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const engine = process.env.UI_BROWSER || 'chromium';

async function check(url) {
  const browser = await driver[engine].launch({
    executablePath:engine === 'chromium' ? process.env.CHROME_BIN : process.env.WEBKIT_BIN,
  });
  try {
    const page = await browser.newPage({viewport:{width:320,height:740},isMobile:true,hasTouch:true});
    page.setDefaultTimeout(8000);
    const errors = [];
    page.on('pageerror',error => errors.push(error.message));
    const tap = selector => page.locator(selector).tap();
    const surface = page.locator('#trackpad-surface');
    const pitches = async () => {
      // Read the actual keyboard positions, including notes whose labels are
      // hidden to avoid overlap on small screens.
      const count = await surface.locator('.trackpad-guide').count();
      await surface.focus();
      const notes = [];
      for(let i=0;i<count;i++){
        await page.keyboard.press(i ? 'ArrowRight' : 'Home');
        notes.push(Number(await surface.getAttribute('aria-valuenow')));
      }
      return notes;
    };
    const choose = async (query,id) => {
      await page.fill('#trackpad-song-search',query);
      await tap('#trackpad-song-results button[data-song="'+id+'"]');
    };
    const free = [67,69,71,72,74,76,78,79];
    const creep = flat => [67,69,71,72,74,flat,76,78,79];
    const extra = '#tune-degrees button[data-extra="3"]';
    await page.goto(url.split('#')[0]+'#trackpad');
    await page.waitForSelector('body[data-pocket-ready]');
    await page.selectOption('#trackpad-root','7');
    await page.selectOption('#trackpad-scale','classical.Major');
    assert.deepEqual(await pitches(),free);

    await tap('#trackpad-songs');
    assert.ok(await page.locator('#scale-studio').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
    await page.check('#trackpad-song-micro');
    assert.equal(await page.locator('[data-song="radiohead-creep"]').count(),0);
    assert.equal(await page.locator('[data-song="repertoire-tr.ussak"]').count(),1);
    await page.uncheck('#trackpad-song-micro');
    const initialTempo=await page.inputValue('#tempo');
    assert.match(await page.locator('[data-song="radiohead-creep"] small').innerText(),/92 BPM · 4\/4/);
    await choose('creep','radiohead-creep');
    assert.ok(await page.isVisible(extra));
    await tap('#tune-cancel');
    assert.equal(await page.inputValue('#tempo'),initialTempo);
    assert.deepEqual(await pitches(),free,'Cancel must leave the free layout unchanged');

    await tap('#trackpad-find-scale');
    await tap('#scale-songs');
    await choose('radiohead','radiohead-creep');
    await tap('#tune-apply');
    assert.equal(await page.inputValue('#tempo'),'92');
    assert.equal(await page.locator('#drum-pattern .groove-picker select').first().inputValue(),'rock');
    assert.deepEqual(await pitches(),creep(75),'One E-flat between D and E in G major');
    await tap('#trackpad-tune-scale');
    await tap(extra);
    await page.fill('#tune-cents','-20.5');
    await tap('#tune-apply');
    await page.reload();
    await surface.waitFor();
    assert.deepEqual(await pitches(),creep(74.795),'Song selection and tuning survive reload');
    await tap('#trackpad-free');
    assert.deepEqual(await pitches(),free,'The free G major layout must not inherit the song');

    // The solo preset has its own pitches and local voice. Capture actual
    // auditions and strikes so a selector-only change can't pass this test.
    const solo='rock-jam-ince-tel-cumbus';
    await page.evaluate(async()=>{
      const {SoundEngine}=await import('./audio.js');
      const on=SoundEngine.prototype.noteOn;
      SoundEngine.prototype.noteOn=function(...args){
        window.lastSound=args[4];
        return on.apply(this,args);
      };
    });
    await page.selectOption('#trackpad-sound','oud');
    await tap('#trackpad-songs');
    await page.fill('#trackpad-song-search','cambaz');
    assert.deepEqual(await page.locator('#trackpad-song-results [data-song]').evaluateAll(items=>items.map(el=>el.dataset.song)),
      ['rock-jam-ince-tel',solo]);
    await page.check('#trackpad-song-micro');
    assert.equal(await page.locator('#trackpad-song-results [data-song]').count(),1);
    await choose('mor ve otesi cumbus',solo);
    assert.match(await page.textContent('#tune-name'),/Microtonal Cümbüş/);
    assert.ok(await page.locator('#scale-studio').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
    await tap('#tune-listen');
    await page.waitForFunction(()=>window.lastSound==='cumbus');
    await tap('#tune-cancel');
    assert.equal(await page.inputValue('#trackpad-sound'),'oud');
    assert.deepEqual(await pitches(),free);
    await page.selectOption('#trackpad-output-mode','midi');
    await tap('#trackpad-songs');
    await choose('cambaz',solo);
    await tap('#tune-apply');
    assert.equal(await page.inputValue('#trackpad-output-mode'),'midi');
    assert.equal(await page.inputValue('#trackpad-sound'),'cumbus');
    assert.equal(await page.inputValue('#trackpad-scale'),'tr.nihavend');
    assert.equal(await page.inputValue('#trackpad-root'),'6');
    assert.equal(await page.inputValue('#tempo'),'136');
    assert.deepEqual(await pitches(),[0,9,13,22,31,35,44,53].map(i=>+(66+i*12/53).toFixed(4)));
    await page.selectOption('#trackpad-output-mode','internal');
    await page.evaluate(()=>window.lastSound=null);
    await surface.press('Space');
    await page.waitForFunction(()=>window.lastSound==='cumbus');
    await page.selectOption('#trackpad-sound','turkish-oud');
    await tap('#trackpad-tune-scale');
    await page.selectOption('#trackpad-song-key [data-song-key-root]','9');
    await tap('#tune-apply');
    await page.reload();
    await surface.waitFor();
    assert.equal(await page.inputValue('#trackpad-sound'),'turkish-oud');
    assert.ok(Math.abs((await pitches())[1]-(69+9*12/53))<.0002);
    await tap('#trackpad-free');
    assert.equal(await page.inputValue('#trackpad-sound'),'oud');
    assert.deepEqual(await pitches(),free);

    await tap('#lang');
    await tap('#trackpad-songs');
    assert.match(await page.textContent('[data-song="'+solo+'"]'),/Mikrotonal Cümbüş/);
    await choose('gulnihal','yine-bir-gulnihal');
    await tap('#tune-apply');
    assert.equal(await page.inputValue('#trackpad-scale'),'tr.rast');
    assert.ok((await pitches()).some(note=>Math.abs(note-(67+17*12/53))<.0002),'Keep the Rast third');
    await tap('#trackpad-songs');
    await choose('creep','radiohead-creep');
    await tap('#tune-apply');
    assert.deepEqual(await pitches(),creep(74.795),'Recall the song-specific cents after a different song');

    // Match a playing bank without reloading its chord pads or stopping the clock.
    await tap('[data-tab="chords"]');
    await tap('#open-pad-library');
    await page.selectOption('#library-family','all');
    await page.selectOption('#library-item','daft-punk-veridis-quo');
    await tap('#library-load');
    const tempo = await page.inputValue('#tempo');
    await tap('#pocket-sets-0 .ss-play');
    await tap('[data-tab="trackpad"]');
    await tap('#trackpad-match');
    assert.equal(await page.inputValue('#trackpad-root'),'9');
    assert.equal(await page.inputValue('#trackpad-scale'),'classical.Natural Minor');
    assert.equal(await page.inputValue('#tempo'),tempo);
    assert.equal(await page.getAttribute('#pocket-sets-0 .song-sets','data-playing'),'true');
    await tap('#trackpad-free');
    assert.deepEqual(await pitches(),free);
    await tap('#backing-stop');
    assert.deepEqual(errors,[]);
    console.log('PASS Pocket Trackpad song search, Cümbüş preview and voice recall, Creep E♭ tuning, Rast, free layout and live backing.',engine);
  } finally {
    await browser.close();
  }
}
check(process.argv[2]).catch(error=>{console.error(error);process.exitCode=1;});
