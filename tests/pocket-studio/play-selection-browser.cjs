// SPDX-License-Identifier: AGPL-3.0-or-later
// node tests/pocket-studio/play-selection-browser.cjs http://localhost:8000/mobile-studio/
const assert = require('node:assert/strict');
const driver = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const engine = process.env.UI_BROWSER || 'chromium';

(async () => {
  const browser = await driver[engine].launch({executablePath:engine==='chromium'?process.env.CHROME_BIN:process.env.WEBKIT_BIN});
  try {
    const page = await browser.newPage({isMobile:true,hasTouch:true,viewport:{width:393,height:852}});
    await page.goto(process.argv[2]);
    await page.tap('[data-tab=trackpad]');
    const surface = page.locator('#trackpad-surface');
    const output = page.locator('#trackpad-routing [data-t=output]');
    const guarded = target => target.evaluate(el => ['touchstart','selectstart','contextmenu'].map(type =>
      !el.dispatchEvent(new Event(type,{bubbles:true,cancelable:true}))));
    const canSelect = target => target.evaluate(el => getComputedStyle(el).webkitUserSelect !== 'none');
    assert.equal(await canSelect(output),false,'The Output label must not become a selection handle');
    assert.equal(await canSelect(page.locator('#play-guide')),false);
    assert.deepEqual(await guarded(surface),[true,true,true]);
    assert.deepEqual(await guarded(page.locator('#trackpad-output-mode')),[false,false,false]);
    assert.deepEqual(await guarded(output),[false,false,false],'Allow page scrolling next to the surface');
    // Recreate an old selection near the surface before starting a long slide.
    await surface.scrollIntoViewIfNeeded();
    await output.evaluate(el => {
      el.style.webkitUserSelect = 'text';
      getSelection().selectAllChildren(el);
    });
    assert.equal(await page.evaluate(() => getSelection().toString()),'Output');
    let lift;
    if (engine==='chromium') {
      const cdp = await page.context().newCDPSession(page);
      const touch = (type,touchPoints) => cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
      const {x,y,width,height} = await surface.boundingBox();
      await touch('touchStart',[{id:1,x:x+width*.8,y:y+height*.7}]);
      await page.waitForTimeout(700);
      await touch('touchMove',[{id:1,x:x+width*.2,y:y+height*.2}]);
      lift=()=>touch('touchEnd',[]);
    } else {
      await surface.tap();
      assert.equal(await page.evaluate(() => getSelection().isCollapsed),true);
      await surface.hover();
      await page.mouse.down();
      lift=()=>page.mouse.up();
    }
    assert.equal(await page.evaluate(() => getSelection().isCollapsed),true);
    assert.equal(await surface.locator('.trackpad-contact').count(),1);
    assert.notEqual(await page.textContent('#note-readout'),'—');
    await lift();
    assert.equal(await page.textContent('#note-readout'),'—');
    await page.tap('[data-tab=chords]');
    assert.deepEqual(await guarded(page.locator('#pads .pad strong').first()),[true,true,true]);
    await page.tap('#pad-edit');
    const name = page.locator('#pad-name');
    await name.fill('Demo');
    assert.deepEqual(await guarded(name),[false,false,false]);
    await name.selectText();
    assert.equal(await name.evaluate(el => el.selectionEnd-el.selectionStart),4);
    console.log('PASS Pocket play-surface selection cleanup, note release and editable pad labels.',engine);
  } finally {
    await browser.close();
  }
})().catch(error => {console.error(error); process.exitCode=1;});
