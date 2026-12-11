// SPDX-License-Identifier: AGPL-3.0-or-later
// UI_BROWSER=chromium node tests/pocket-studio/extra-notes-browser.cjs http://localhost:8000/mobile-studio/
const assert = require('node:assert/strict');
const driver = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const engine = process.env.UI_BROWSER || 'chromium';

async function check(url) {
  const browser = await driver[engine].launch({
    executablePath:engine === 'chromium' ? process.env.CHROME_BIN : process.env.WEBKIT_BIN,
  });
  try {
    const page = await browser.newPage({viewport:{width:1100,height:850}});
    const errors = [];
    page.on('pageerror',error => errors.push(error.message));
    await page.addInitScript(() => {
      window.noteEvents = [];
      const out = Object.assign(new EventTarget(),{
        id:'extra-test',name:'Trackpad test',state:'connected',type:'output',open:async()=>{},
        send([status,note]) {
          if ([0x80,0x90].includes(status & 0xf0)) window.noteEvents.push([status,note]);
        },
      });
      Object.defineProperty(navigator,'requestMIDIAccess',{value:async()=>Object.assign(new EventTarget(),{
        inputs:new Map(),outputs:new Map([[out.id,out]]),
      })});
    });
    await page.goto(url.split('#')[0]+'#trackpad');
    const surface = page.locator('#trackpad-surface');
    const guides = surface.locator('.trackpad-guide');
    const labels = () => guides.allTextContents();
    const root = page.locator('#trackpad-root'), scale = page.locator('#trackpad-scale');
    const summary = page.locator('#trackpad-extras summary');
    const flat = page.locator('button[data-extra-note="3"]');
    await root.selectOption('7');
    await scale.selectOption('classical.Major');
    await page.selectOption('#trackpad-note-high','84');
    assert.equal(await page.inputValue('#trackpad-note-low'),'67');
    const original = await labels();
    assert.deepEqual(original.slice(4,6),['D','E']);
    await summary.click();
    await flat.click();
    const added = await labels();
    assert.deepEqual(added,[...original.slice(0,5),'E♭',...original.slice(5)]);
    assert.equal(await flat.getAttribute('aria-pressed'),'true');
    assert.equal(await summary.locator('#trackpad-extra-names').textContent(),'E♭');
    assert.equal(await scale.inputValue(),'classical.Major');
    await flat.click();
    assert.deepEqual(await labels(),original);
    await flat.click();
    await page.reload();
    await surface.waitFor();
    assert.deepEqual(await labels(),added);
    await page.selectOption('#trackpad-mode','drums');
    assert.ok(await summary.isHidden());
    await page.selectOption('#trackpad-mode','fretless');
    assert.equal(await surface.locator('.trackpad-guide.extra').textContent(),'E♭');
    await page.selectOption('#trackpad-mode','fretted');
    await root.selectOption('0');
    assert.ok(!(await labels()).includes('E♭'),'C major must not inherit G major edits');
    await root.selectOption('7');
    await scale.selectOption('classical.Dorian');
    assert.ok(!(await labels()).includes('E♭'),'G Dorian must not inherit G major edits');
    await scale.selectOption('classical.Major');
    assert.deepEqual(await labels(),added);

    await page.selectOption('#trackpad-output-mode','both');
    await page.selectOption('#trackpad-output-port','extra-test');
    const checkRelease = async () => {
      const packets = await page.evaluate(()=>window.noteEvents.splice(0));
      assert.equal(packets.length,2);
      const channel = packets[0][0] & 15;
      assert.deepEqual(packets,[[0x90|channel,75],[0x80|channel,75]]);
      assert.equal(await surface.locator('.trackpad-contact').count(),0);
      assert.equal(await page.textContent('#note-readout'),'—');
    };
    await surface.focus();
    await page.keyboard.press('Home');
    for(let i=0;i<5;i++) await page.keyboard.press('ArrowRight');
    assert.equal(await surface.getAttribute('aria-valuenow'),'75');
    await page.keyboard.down('Space');
    await page.waitForFunction(()=>window.noteEvents.length>0);
    assert.equal(await page.textContent('#note-readout'),'E♭5');
    await page.keyboard.up('Space');
    await checkRelease();

    // Clear the added degree while held. A later pointerup must be harmless.
    if (!await flat.isVisible()) await summary.click();
    await surface.scrollIntoViewIfNeeded();
    const box = await guides.nth(5).boundingBox();
    await page.mouse.move(box.x+box.width/2,box.y+box.height/2);
    await page.mouse.down();
    assert.equal(await page.textContent('#note-readout'),'E♭5');
    await page.locator('#trackpad-extras-clear').evaluate(button=>button.click());
    assert.equal(await surface.locator('.trackpad-contact').count(),0);
    await page.mouse.up();
    await checkRelease();
    assert.deepEqual(await labels(),original);
    await page.reload();
    await surface.waitFor();
    assert.deepEqual(await labels(),original);
    assert.deepEqual(errors,[]);
    console.log('PASS Pocket G major plus E♭5, per-scale persistence, keyboard and pointer MIDI release.',engine);
  } finally {
    await browser.close();
  }
}
check(process.argv[2]).catch(error=>{console.error(error);process.exitCode=1;});
