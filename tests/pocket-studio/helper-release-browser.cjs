// SPDX-License-Identifier: AGPL-3.0-or-later
// UI_BROWSER=webkit or chromium, served Pocket Studio URL as argument.
const assert = require('node:assert/strict');
const driver = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const engine = process.env.UI_BROWSER || 'chromium';

(async () => {
  const browser = await driver[engine].launch({
    executablePath: engine === 'chromium' ? process.env.CHROME_BIN : process.env.WEBKIT_BIN,
  });
  try {
    const page = await browser.newPage({isMobile:true, hasTouch:true, viewport:{width:393,height:852}});
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.addInitScript(() => {
      window.sent = [];
      const port = {id:'pad-out',name:'Pad output',type:'output',state:'connected',
        async open(){return this;}, send(bytes){window.sent.push(Array.from(bytes));}};
      Object.defineProperty(navigator,'requestMIDIAccess',{value:async () => ({
        inputs:new Map(), outputs:new Map([[port.id,port]]),
      })});
    });
    await page.goto(process.argv[2]);
    await page.tap('#mixer-open');
    await page.tap('#midi-connect');
    await page.selectOption('#route-helper-mode','both');
    await page.selectOption('#route-helper-output','pad-out');
    await page.selectOption('#route-helper-channel','7');
    await page.tap('#mixer-close');
    await page.tap('[data-tab=helper]');
    await page.waitForSelector('#audio-start.playing');
    await page.selectOption('#axis-x','filter');
    await page.selectOption('#axis-y','vibrato');
    const pad = page.locator('#surface');
    const point = () => page.locator('#surface-dot').evaluate(el => [el.style.left,el.style.top]);
    const values = () => page.evaluate(() => [74,1].map(cc =>
      window.sent.filter(([status,n]) => status === 0xb6 && n === cc).at(-1)?.[2]));
    const reset = async () => {
      assert.deepEqual(await point(),['','']);
      assert.equal(await page.textContent('#note-readout'),'—');
      assert.deepEqual(await values(),[104,0]);
      assert.equal(await page.isDisabled('#helper-reset'),true);
    };
    const tap = () => pad.tap({position:{x:80,y:40}});
    assert.equal(await page.isChecked('#helper-keep'),false);
    await tap();
    await reset();
    await page.tap('#helper-keep');
    await tap();
    const [filter,vibrato] = await values();
    assert.ok(filter > 0 && filter < 64 && vibrato > 64);
    const held = await point();
    assert.ok(parseFloat(held[0]) < 50 && parseFloat(held[1]) < 50);
    await page.tap('#helper-test');
    assert.deepEqual(await point(),held);
    assert.deepEqual(await values(),[filter,vibrato]);
    await page.tap('#helper-reset');
    await reset();
    assert.equal(await page.isChecked('#helper-keep'),true);

    await pad.scrollIntoViewIfNeeded();
    const {x,y,width,height} = await pad.boundingBox();
    await page.mouse.move(x+width/2,y+height/2);
    await page.mouse.down();
    await page.mouse.move(x+width*.75,y+height*.8);
    const dragged = await point();
    await page.mouse.up();
    assert.ok(parseFloat(dragged[0]) > 60 && parseFloat(dragged[1]) > 60);
    assert.deepEqual(await point(),dragged);
    await page.uncheck('#helper-keep');
    await reset();
    await page.check('#helper-keep');
    await tap();
    await page.tap('#panic');
    await reset();
    await tap();
    await page.selectOption('#source','motion');
    assert.equal(await page.isVisible('#helper-release'),false);
    await reset();
    await page.selectOption('#source','touch');
    await page.tap('[data-tab=air]');
    assert.equal(await page.isVisible('#helper-release'),false);
    await tap();
    assert.deepEqual(await point(),['','']);
    await page.tap('[data-tab=helper]');
    await tap();
    await page.reload();
    await page.tap('[data-tab=helper]');
    assert.equal(await page.isChecked('#helper-keep'),true);
    assert.deepEqual(await point(),['','']);
    assert.equal(await page.isDisabled('#helper-reset'),true);
    assert.deepEqual(errors,[]);
    console.log('PASS Expression pad touch, drag, spring, held MIDI, reset, panic, scope and saved preference.',engine);
  } finally {
    await browser.close();
  }
})().catch(error => {console.error(error); process.exitCode=1;});
