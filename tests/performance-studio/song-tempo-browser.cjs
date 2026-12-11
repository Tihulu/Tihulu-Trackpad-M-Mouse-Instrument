// SPDX-License-Identifier: AGPL-3.0-or-later
// node tests/performance-studio/song-tempo-browser.cjs http://localhost:8000/
const assert = require('node:assert/strict');
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

async function check(url) {
  const browser=await chromium.launch({executablePath:process.env.CHROME_BIN});
  try {
    const page=await browser.newPage({viewport:{width:1440,height:1000}});
    page.setDefaultTimeout(15000);
    // Keep Hand loading until the first song selection has actually been applied.
    let releaseHand;
    const handReady=new Promise(resolve=>{releaseHand=resolve;});
    await page.route(/\/camera\/\?performance=1/, async route=>{
      await handReady;
      await route.continue();
    });
    await page.goto(url,{waitUntil:'domcontentloaded'});
    await page.locator('#layout-grid').click();
    const studio=key=>page.frameLocator('iframe[data-studio="'+key+'"]');
    const gamepad=studio('gamepad'), pocket=studio('pocket'), hand=studio('hand');
    const tempo=(frame,id)=>frame.locator(id).inputValue();
    async function setManual(frame,id,value) {
      const field=frame.locator(id);
      await field.fill(String(value));
      await field.press('Tab');
    }
    async function chooseGamepad() {
      await gamepad.locator('#song-presets').click();
      await gamepad.locator('#song-collection').selectOption('popular');
      await gamepad.locator('#song-choice').selectOption('cranberries-zombie');
    }
    await gamepad.locator('body[data-performance-studio]').waitFor({state:'attached'});
    await pocket.locator('body[data-performance-studio]').waitFor({state:'attached'});
    // Observe the actual sequencer receiving tempo edits, as well as each visible field.
    for (const [frame,module] of [[gamepad,'./sequencer.js?v=world-1'],[pocket,'./sequencer.js']]) {
      await frame.locator('body').evaluate(async (_,module)=>{
        const {Sequencer}=await import(module);
        const previous=Sequencer.prototype.setBpm;
        Sequencer.prototype.setBpm=function(bpm) {
          const result=previous.call(this,bpm);
          window.testSequencerBpm=this.bpm;
          return result;
        };
      },module);
    }
    await setManual(gamepad,'#bpm',127);
    await chooseGamepad();
    assert.match(await gamepad.locator('#song-preview').innerText(),/Recording tempo · 83 BPM/);
    assert.equal(await tempo(gamepad,'#bpm'),'127','Browsing keeps the current clock');
    await gamepad.locator('#song-load').click();
    assert.equal(await tempo(gamepad,'#bpm'),'83');
    assert.equal(await tempo(pocket,'#tempo'),'83');
    for (const frame of [gamepad,pocket]) assert.equal(await frame.locator('body').evaluate(()=>window.testSequencerBpm),83);
    releaseHand();
    await hand.locator('body[data-performance-studio]').waitFor({state:'attached'});
    assert.equal(await tempo(hand,'#accompanimentBpm'),'83','A late panel gets the song tempo');

    await hand.locator('#openStage').click();
    await hand.locator('#stageCollection').selectOption('popular');
    await hand.locator('#stagePiece').selectOption('radiohead-creep');
    await hand.locator('#performPiece').click();
    await hand.locator('#songPanel').waitFor();
    assert.equal(await tempo(hand,'#songTempo'),'92');
    assert.equal(await tempo(hand,'#accompanimentBpm'),'92');
    assert.equal(await tempo(gamepad,'#bpm'),'92');
    assert.equal(await tempo(pocket,'#tempo'),'92');
    await page.locator('#session-settings').click();
    await page.locator('#session-bpm').fill('197');
    await page.locator('#apply-tempo').click();
    await page.locator('#close-settings').click();
    assert.equal(await tempo(hand,'#songTempo'),'197','The active song follows the shared session clock');
    await chooseGamepad();
    await gamepad.locator('#song-load').click();
    assert.equal(await tempo(hand,'#songTempo'),'83');

    await setManual(pocket,'#tempo',118);
    await pocket.locator('[data-tab="chords"]').click();
    await pocket.locator('#open-pad-library').click();
    await pocket.locator('#library-name').fill('My chords');
    await pocket.locator('#library-save').click();
    await pocket.locator('#library-load').click();
    assert.equal(await tempo(pocket,'#tempo'),'118','A personal bank keeps the manual tempo');
    assert.equal(await tempo(gamepad,'#bpm'),'83','A personal bank cannot change other clocks');
    await pocket.locator('[data-tab="drums"]').click();
    await pocket.locator('#open-pad-library').click();
    await pocket.locator('#library-family').selectOption('kits');
    await pocket.locator('#library-item').selectOption('house');
    await pocket.locator('#library-load').click();
    assert.equal(await tempo(pocket,'#tempo'),'118','A drum kit keeps the manual tempo');

    await setManual(gamepad,'#bpm',129);
    await pocket.locator('[data-tab="chords"]').click();
    await pocket.locator('#open-pad-library').click();
    await pocket.locator('#library-family').selectOption('popular');
    await pocket.locator('#library-item').selectOption('cranberries-zombie');
    assert.match(await pocket.locator('#library-description').innerText(),/Recording tempo · 83 BPM/);
    assert.equal(await tempo(pocket,'#tempo'),'118');
    await pocket.locator('#library-load').click();
    for (const [frame,id] of [[pocket,'#tempo'],[gamepad,'#bpm'],[hand,'#accompanimentBpm']]) {
      assert.equal(await tempo(frame,id),'83');
    }
    await page.locator('#session-settings').click();
    assert.equal(await page.locator('#session-bpm').inputValue(),'83');
    await page.locator('#close-settings').click();
    await pocket.locator('#open-pad-library').click();
    await pocket.locator('#library-family').selectOption('all');
    await pocket.locator('#library-item').selectOption('bir-sevda-geldi-basima');
    assert.equal(await tempo(gamepad,'#bpm'),'83','Preview must not change another studio');
    await pocket.locator('#library-load').click();
    for (const [frame,id] of [[pocket,'#tempo'],[gamepad,'#bpm'],[hand,'#accompanimentBpm']]) {
      assert.equal(await tempo(frame,id),'152');
      assert.equal(await frame.locator('#meter-preset').inputValue(),'9/8');
    }
    assert.equal(await pocket.locator('#drum-pattern .groove-picker select').first().inputValue(),'aksak');
    await setManual(gamepad,'#bpm',121);
    await setManual(pocket,'#tempo',132);
    await page.reload();
    await page.waitForSelector('#studio-count[data-ready="true"]');
    assert.equal(await tempo(gamepad,'#bpm'),'121');
    assert.equal(await tempo(pocket,'#tempo'),'132','Restoring the active bank preserves the manual tempo');
    console.log('Selected songs, late panels, manual edits, custom banks, kits and session restore passed.');
  } finally {await browser.close();}
}
check(process.argv[2]).catch(error=>{console.error(error);process.exitCode=1;});
