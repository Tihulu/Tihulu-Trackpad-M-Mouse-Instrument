// SPDX-License-Identifier: AGPL-3.0-or-later
// UI_BROWSER=webkit node tests/pocket-studio/trackpad-fullscreen-browser.cjs http://localhost:8000/mobile-studio/
const assert = require('node:assert/strict');
const driver = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const engine = process.env.UI_BROWSER || 'chromium';

async function check(url) {
  const browser = await driver[engine].launch({
    executablePath:engine === 'chromium' ? process.env.CHROME_BIN : process.env.WEBKIT_BIN,
  });
  try {
    const page = await browser.newPage({isMobile:true,hasTouch:true,viewport:{width:320,height:720}});
    page.setDefaultTimeout(8000);
    const errors = [];
    page.on('pageerror',error => errors.push(error.message));
    // iPhone or a frame with no native fullscreen permission.
    await page.addInitScript(() => Object.defineProperty(document,'fullscreenEnabled',{value:false,configurable:true}));
    await page.goto(url.split('#')[0]+'#trackpad');
    await page.waitForSelector('body[data-pocket-ready]');
    const stage = page.locator('#trackpad-screen'), surface = page.locator('#trackpad-surface');
    const tap = selector => page.locator(selector).tap();
    const playing = () => page.getAttribute('#pocket-sets-0 .song-sets','data-playing');
    const open = () => tap('#trackpad-fullscreen'), close = () => tap('#trackpad-exit-fullscreen');
    const readout = () => page.textContent('#note-readout');
    await page.selectOption('#trackpad-root','7');
    await page.selectOption('#trackpad-scale','classical.Major');
    await page.check('#trackpad-vibrato');
    await page.locator('#play-title').evaluate(el => el.scrollIntoView({block:'center'}));
    assert.equal(await page.textContent('#trackpad-fullscreen'),'Full screen');
    const before = await page.evaluate(() => scrollY);
    await open();
    assert.ok((await surface.boundingBox()).height > 640);
    await tap('#trackpad-rotate');
    const box = await surface.boundingBox();
    assert.ok(box.height > 690 && box.width > 230);
    // In the rotated layout the long screen axis plays low to high. The
    // short axis must move just one contact's vibrato, never its pitch.
    const finger = (type,id,x,y) => surface.evaluate((el,{type,id,x,y}) => {
      const r = el.getBoundingClientRect();
      el.dispatchEvent(new PointerEvent(type,{pointerId:id,pointerType:'touch',button:0,buttons:1,
        bubbles:true,cancelable:true,clientX:r.left+x*r.width,clientY:r.top+y*r.height}));
    },{type,id,x,y});
    await finger('pointerdown',21,.2,.04);
    await finger('pointerdown',22,.2,.95);
    assert.equal(await readout(),'G4 · G5');
    await finger('pointermove',21,.7,.04);
    assert.equal(await readout(),'G4 ∿100% · G5');
    await finger('pointerup',22,.2,.95);
    await close();
    assert.equal(await readout(),'—');
    assert.equal(await surface.locator('.trackpad-contact').count(),0);
    assert.equal(await surface.getAttribute('data-sideways'),null);
    assert.ok(Math.abs(before - await page.evaluate(() => scrollY)) < 2);

    await tap('#lang');
    await tap('[data-tab="chords"]');
    assert.equal(await page.isVisible('#trackpad-fullscreen'),false);
    await tap('#open-pad-library');
    await page.selectOption('#library-family','all');
    await page.selectOption('#library-item','radiohead-creep');
    await tap('#library-load');
    await tap('#pocket-sets-0 .ss-play');
    await tap('[data-tab="trackpad"]');
    await tap('#trackpad-match');
    assert.equal(await page.textContent('#trackpad-fullscreen'),'Tam ekran');
    await open();
    assert.equal(await page.textContent('#trackpad-rotate'),'Yatay');
    await tap('#trackpad-rotate');
    await page.setViewportSize({width:820,height:365});
    await page.waitForSelector('#trackpad-screen #trackpad-surface:not([data-sideways])');
    assert.equal(await page.isVisible('#trackpad-rotate'),false);
    const landscape = await surface.boundingBox();
    assert.ok(landscape.width > 780 && landscape.height > 265);
    assert.equal(await surface.locator('.trackpad-guide.extra').count(),1);
    assert.ok(await stage.locator('#panic').isVisible());
    assert.ok(await stage.locator('#backing-stop').isVisible());
    await page.keyboard.press('Escape');
    assert.equal(await stage.count(),0);
    assert.equal(await playing(),'true','Closing the view must not stop accompaniment');
    await open();
    await tap('#backing-stop');
    assert.equal(await playing(),'false');
    await close();
    await page.selectOption('#trackpad-mode','drums');
    await tap('#grid-size-trackpad [data-size="5"]');
    await open();
    assert.equal(await stage.locator('.trackpad-drum').count(),25);
    assert.ok(await surface.evaluate(el => el.scrollHeight <= el.clientHeight + 1));
    await close();

    // Simulate native entry and the browser's own exit gesture.
    await page.evaluate(() => {
      window.turns = [];
      let active;
      Object.defineProperty(screen,'orientation',{value:{
        lock:async value => turns.push(value),unlock:() => turns.push('unlock'),
      }});
      Object.defineProperty(document,'fullscreenEnabled',{value:true});
      Object.defineProperty(document,'fullscreenElement',{get:() => active});
      HTMLElement.prototype.requestFullscreen = async function() {
        active=this;
        document.dispatchEvent(new Event('fullscreenchange'));
      };
      document.exitFullscreen = async () => {
        active=null;
        document.dispatchEvent(new Event('fullscreenchange'));
      };
    });
    await open();
    await page.evaluate(() => document.exitFullscreen());
    assert.equal(await stage.count(),0);
    assert.deepEqual(await page.evaluate(() => turns),['landscape','unlock']);
    assert.equal(await page.locator('#trackpad-pane #trackpad-surface').count(),1);
    assert.deepEqual(errors,[]);
    console.log('PASS '+engine+': full screen, sideways vibrato, rotation, backing, drum grid, browser exit');
  } finally {
    await browser.close();
  }
}
check(process.argv[2]).catch(error => {console.error(error);process.exitCode=1;});
