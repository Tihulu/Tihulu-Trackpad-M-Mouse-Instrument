// SPDX-License-Identifier: AGPL-3.0-or-later
// node tests/pocket-studio/trackpad-focus-browser.cjs http://localhost:8000/mobile-studio/
const assert = require('node:assert/strict');
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

(async () => {
  const browser = await chromium.launch({executablePath:process.env.CHROME_BIN});
  try {
    const page = await browser.newPage({isMobile:true,hasTouch:true,viewport:{width:393,height:852},deviceScaleFactor:3});
    const surface = page.locator('#trackpad-surface');
    const cursor = surface.locator('.trackpad-key-cursor');
    const dots = surface.locator('.trackpad-contact');
    const readout = page.locator('#note-readout');
    const silent = async () => {
      assert.equal(await dots.count(),0);
      assert.equal(await readout.textContent(),'—');
    };
    const idle = async reason => {
      await silent();
      assert.equal(await cursor.isVisible(),false,reason);
    };
    await page.goto(process.argv[2]);
    await page.tap('[data-tab=trackpad]');
    await page.selectOption('#trackpad-root','7');
    await page.selectOption('#trackpad-octave','4');
    for (const mode of ['fretted','fretless']) {
      await page.selectOption('#trackpad-mode',mode);
      await idle('Entering Trackpad');
      await surface.tap();
      await idle('Finger lifted');
      // A browser can show its focus outline without any pitch selection.
      await page.focus('#trackpad-vibrato');
      for (const id of ['trackpad-find-scale','trackpad-songs','trackpad-tune-scale']) {
        await page.keyboard.press('Tab');
        assert.ok(await page.locator('#'+id).evaluate(el => el.matches(':focus')));
      }
      await page.keyboard.press('Tab');
      assert.ok(await page.locator('#trackpad-extras summary').evaluate(el => el.matches(':focus')));
      await page.keyboard.press('Tab');
      assert.ok(await surface.evaluate(el => el.matches(':focus-visible')));
      await idle('Focus alone must not draw a marker on the first note');
      const pitch = await surface.getAttribute('aria-valuenow');
      await page.keyboard.press('ArrowRight');
      assert.notEqual(await surface.getAttribute('aria-valuenow'),pitch);
      assert.ok(await cursor.isVisible(),'Arrow navigation must show the selected pitch');
      assert.notEqual(await cursor.evaluate(el => getComputedStyle(el).borderTopStyle),'dashed');
      await silent();
      await page.keyboard.down('Space');
      assert.equal(await dots.count(),1);
      assert.notEqual(await readout.textContent(),'—');
      await page.keyboard.up('Space');
      await idle('Keyboard note released');
      await page.keyboard.press('ArrowLeft');
      assert.ok(await cursor.isVisible());
      await surface.tap();
      await idle('Returning to touch');
      await page.keyboard.press('Shift');
      await idle('Unrelated key must not restore the cursor after a tap');
      await page.keyboard.press('Home');
      assert.ok(await cursor.isVisible());
      await surface.click();
      await idle('Mouse released');
      await page.keyboard.press('End');
      await page.keyboard.press('Shift+Tab');
      await page.keyboard.press('Tab');
      await idle('Refocusing the surface must not restore an old selection marker');
    }
    console.log('PASS Pocket Trackpad focus, touch release, keyboard navigation and return to touch/mouse.');
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode=1; });
