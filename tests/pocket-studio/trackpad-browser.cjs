// SPDX-License-Identifier: AGPL-3.0-or-later
// node tests/pocket-studio/trackpad-browser.cjs http://localhost:8000/mobile-studio/
const assert = require('node:assert/strict');
const {chromium} = require('playwright');

function installProbe() {
  const packets = [], meters = [];
  const output = Object.assign(new EventTarget(), {
    id:'trackpad-test', name:'Trackpad test output', state:'connected', type:'output',
    async open() { return this; }, send(bytes) { packets.push(Array.from(bytes)); },
  });
  const access = Object.assign(new EventTarget(), {
    outputs:new Map([[output.id, output]]), inputs:new Map(),
  });
  Object.defineProperty(navigator, 'requestMIDIAccess', {value:async () => access});
  const connect = AudioNode.prototype.connect;
  AudioNode.prototype.connect = function(destination, ...options) {
    if (destination instanceof AudioDestinationNode) {
      const meter = this.context.createAnalyser();
      connect.call(this, meter);
      meters.push(meter);
    }
    return connect.call(this, destination, ...options);
  };
  window.trackpadTest = {
    packets, sounding:() => meters.some(meter => {
      const samples = new Float32Array(meter.fftSize);
      meter.getFloatTimeDomainData(samples);
      return samples.some(sample => Math.abs(sample) > .0001);
    }),
  };
}

async function check(url) {
  const browser = await chromium.launch({executablePath:process.env.CHROME_BIN});
  try {
    const page = await browser.newPage({isMobile:true, hasTouch:true, viewport:{width:390,height:844}});
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
    await page.addInitScript(installProbe);
    await page.goto(url);
    const tab = page.locator('button[data-tab=trackpad]'), surface = page.locator('#trackpad-surface');
    const readout = page.locator('#note-readout');
    const contacts = count => page.waitForFunction(n =>
      document.querySelectorAll('#trackpad-surface .trackpad-contact').length === n, count);
    const notes = () => page.evaluate(() => trackpadTest.packets.filter(([status]) =>
      [0x80, 0x90].includes(status & 0xf0)));
    const resetPackets = () => page.evaluate(() => {trackpadTest.packets.length = 0;});
    const cdp = await page.context().newCDPSession(page);
    const touch = (type, touchPoints) => cdp.send('Input.dispatchTouchEvent', {type,touchPoints});
    await tab.click();
    for (const [width,height] of [[320,660],[390,844],[844,390],[768,1024]]) {
      await page.setViewportSize({width,height});
      await surface.scrollIntoViewIfNeeded();
      const box = await surface.boundingBox();
      assert.ok(box.width > 220 && box.height > 80 && box.x >= 0 && box.x + box.width <= width + 1,
        'Playable surface fits at ' + width + ' × ' + height);
    }
    await page.setViewportSize({width:390,height:844});
    await page.selectOption('#trackpad-mode','fretted');
    await surface.scrollIntoViewIfNeeded();
    let box = await surface.boundingBox();
    const point = (id, x) => ({id,x:Math.round(box.x + box.width*x),y:Math.round(box.y + box.height*.5)});
    const first = point(1,.14);
    await touch('touchStart',[first]);
    await contacts(1);
    await page.waitForFunction(() => trackpadTest.sounding());
    const startingNote = await readout.textContent();
    assert.notEqual(startingNote,'—');
    await touch('touchMove',[point(1,.63)]);
    await page.waitForFunction(previous => document.querySelector('#note-readout').textContent !== previous, startingNote);
    await touch('touchCancel',[]);
    await contacts(0);
    assert.equal(await readout.textContent(),'—');

    await page.click('#mixer-open');
    await page.click('#midi-connect');
    await page.selectOption('#route-trackpad-mode','both');
    await page.selectOption('#route-trackpad-output','trackpad-test');
    await page.check('#tuned-trackpad');
    await page.click('#mixer-close');
    await page.selectOption('#trackpad-mode','fretless');
    await surface.scrollIntoViewIfNeeded();
    box = await surface.boundingBox();
    const second = point(2,.75);
    await resetPackets();
    await touch('touchStart',[point(1,.14)]);
    await touch('touchStart',[point(1,.14),second]);
    await contacts(2);
    const attacks = await notes();
    assert.equal(attacks.length,2);
    assert.ok(attacks.every(([status,,velocity]) => (status & 0xf0) === 0x90 && velocity > 0));
    const firstChannel = attacks[0][0] & 15, secondChannel = attacks[1][0] & 15;
    assert.notEqual(firstChannel,secondChannel);
    await resetPackets();
    await touch('touchMove',[point(1,.16),second]);
    await page.waitForFunction(channel => trackpadTest.packets.some(([status]) => status === (0xe0 | channel)), firstChannel);
    assert.equal((await notes()).length,0,'Short fretless slide keeps the original note');
    await touch('touchEnd',[second]);
    await contacts(1);
    assert.deepEqual(await notes(),[[0x80 | secondChannel,attacks[1][1],0]]);
    await touch('touchEnd',[]);
    await contacts(0);
    assert.deepEqual((await notes()).at(-1),[0x80 | firstChannel,attacks[0][1],0]);

    for (const action of ['#panic','button[data-tab=drums]']) {
      await surface.scrollIntoViewIfNeeded();
      box = await surface.boundingBox();
      await resetPackets();
      await touch('touchStart',[point(1,.14)]);
      await contacts(1);
      const [[status,note]] = await notes();
      await page.locator(action).evaluate(el => el.click());
      await contacts(0);
      assert.ok((await notes()).some(([value,key]) => value === (0x80 | (status & 15)) && key === note));
      await touch('touchEnd',[]);
      await tab.click();
    }

    await surface.focus();
    await page.keyboard.press('Home');
    await page.keyboard.down('Space');
    await contacts(1);
    const keyNote = await readout.textContent();
    await page.keyboard.press('ArrowRight');
    assert.notEqual(await readout.textContent(),keyNote);
    await page.keyboard.up('Space');
    await contacts(0);
    assert.equal(await readout.textContent(),'—');
    // The selected makam and its per-degree offsets survive reopening the instrument.
    await page.selectOption('#trackpad-mode','fretted');
    await page.selectOption('#trackpad-root','7');
    await page.selectOption('#trackpad-scale','tr.nihavend');
    await page.selectOption('#trackpad-octave','3');
    await page.goto(url.split('#')[0] + '#trackpad');
    await page.reload();
    assert.equal(await tab.getAttribute('aria-pressed'),'true');
    assert.equal(await page.inputValue('#trackpad-mode'),'fretted');
    assert.equal(await page.inputValue('#trackpad-root'),'7');
    assert.equal(await page.inputValue('#trackpad-scale'),'tr.nihavend');
    assert.equal(await page.inputValue('#trackpad-octave'),'3');
    await surface.focus();
    await page.keyboard.down('Enter');
    assert.equal(await readout.textContent(),'G3');
    await page.keyboard.press('ArrowRight');
    assert.equal(await readout.textContent(),'A3 +3.77¢');
    await page.keyboard.up('Enter');
    await contacts(0);
    assert.deepEqual(errors,[]);
    console.log('Trackpad passed responsive layout, first-touch audio, fretted slides, independent fretless MIDI bends, single-finger lift, cancel, panic, tab change, keyboard play, and restored G3 Nihâvend tuning.');
  } finally {
    await browser.close();
  }
}

check(process.argv[2]).catch(error => {console.error(error);process.exitCode = 1;});
