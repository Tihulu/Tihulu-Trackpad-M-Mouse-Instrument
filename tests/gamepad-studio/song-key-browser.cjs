// SPDX-License-Identifier: AGPL-3.0-or-later
// node tests/gamepad-studio/song-key-browser.cjs http://127.0.0.1:8765/gamepad-studio/
const assert=require('node:assert/strict');
const browsers=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const browserName=process.env.UI_BROWSER||'chromium';

async function main(url){
  assert.ok(url,'Supply the Gamepad Studio URL');
  const browser=await browsers[browserName].launch({executablePath:browserName==='chromium'?process.env.CHROME_BIN:undefined});
  try{
    const page=await browser.newPage({viewport:{width:390,height:844}}),errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    await page.goto(url);
    await page.click('[data-select-player="1"]');
    const config=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('tihulu-gamepad-studio-v1')));
    const choose=async(id)=>{
      await page.click('#song-presets');
      await page.selectOption('#song-collection','all');
      await page.selectOption('#song-choice',id);
    };
    await choose('jazz-autumn-leaves');
    const root=page.locator('[data-song-key-root]'),scale=page.locator('[data-song-key-scale]');
    const summary=page.locator('[data-song-key-label]');
    assert.equal(await root.inputValue(),'7');
    assert.equal(await scale.inputValue(),'classical.Natural Minor');
    assert.match(await summary.innerText(),/G.*Natural Minor.*\(OG\)/);
    await root.selectOption('9');
    assert.doesNotMatch(await summary.innerText(),/\(OG\)/);
    await scale.selectOption('classical.Major');
    assert.match(await summary.innerText(),/A.*Major/);
    assert.doesNotMatch(await summary.innerText(),/\(OG\)/);
    assert.match(await page.locator('#song-preview .song-grid li').first().innerText(),/Dmaj7/);
    assert.ok(await page.locator('#modal').evaluate(d=>d.scrollWidth<=d.clientWidth),'key controls fit the phone viewport');
    await page.click('[data-song-key-original]');
    assert.equal(await root.inputValue(),'7');
    assert.equal(await scale.inputValue(),'classical.Natural Minor');
    assert.match(await summary.innerText(),/\(OG\)/);
    await root.selectOption('9');await scale.selectOption('classical.Major');
    await page.selectOption('#song-choice','daft-punk-veridis-quo');
    assert.match(await summary.innerText(),/\(OG\)/,'another factory song starts in its original key');
    await page.selectOption('#song-choice','jazz-autumn-leaves');
    assert.equal(await root.inputValue(),'7');
    assert.equal(await scale.inputValue(),'classical.Natural Minor');
    await root.selectOption('9');await scale.selectOption('classical.Major');
    await page.click('#song-load');
    const changed=(await config()).players[1];
    assert.deepEqual(changed.songKey,{tonicMidi:57,scaleId:'classical.Major'});
    assert.deepEqual(changed.buttons[0].notes,[50,57,61,66]);
    assert.deepEqual(changed.buttons[6].notes,[45,56,61,64]);
    assert.match(await page.locator('[data-song-current-key]').innerText(),/A.*Major/);
    assert.doesNotMatch(await page.locator('[data-song-current-key]').innerText(),/\(OG\)/);
    await page.reload();
    await page.waitForSelector('[data-song-current-key]');
    assert.deepEqual((await config()).players[1].songKey,changed.songKey);
    assert.deepEqual((await config()).players[1].buttons,changed.buttons);

    await page.click('#song-presets');
    await page.click('.song-save summary');
    await page.fill('#song-name','Autumn A major');
    await page.click('#song-save-form button[type=submit]');
    const id=await page.locator('#song-choice').inputValue();
    await page.click('[data-close-modal]');
    await page.click('[data-select-player="3"]');
    await page.click('#song-presets');
    await page.selectOption('#song-collection','mine');
    await page.selectOption('#song-choice',id);
    assert.equal(await page.locator('#song-key-controls .song-key-control').isVisible(),false);
    assert.match(await page.locator('#song-preview').innerText(),/A.*Major/);
    await page.click('#song-load');
    const recalled=(await config()).players[3];
    assert.deepEqual(recalled.songKey,changed.songKey);
    assert.deepEqual(recalled.buttons,changed.buttons);
    await choose('jazz-autumn-leaves');
    assert.match(await summary.innerText(),/\(OG\)/);
    await page.click('#song-load');
    assert.deepEqual((await config()).players[3].buttons[0].notes,[48,55,58,63]);
    assert.match(await page.locator('[data-song-current-key]').innerText(),/\(OG\)/);
    assert.deepEqual(errors,[]);
    console.log(JSON.stringify({ok:true,checks:['original OG','root and mode','preview voicings','phone layout','original restore','new song reset','session recall','personal recall','original reload']}));
  }finally{await browser.close();}
}
main(process.argv[2]).catch(error=>{console.error(error);process.exitCode=1;});
