// SPDX-License-Identifier: AGPL-3.0-or-later
// Serve the Pages directory over localhost, then run with Playwright installed:
// node browser-smoke.cjs http://localhost:8000/mobile-studio/
// Set CHROME_BIN to select an installed Chromium executable.
const assert = require('node:assert/strict');
const { chromium } = require('playwright');

function installVirtualDevices() {
  const packets = [];
  const output = Object.assign(new EventTarget(), {
    id: 'test-out', type: 'output', name: 'Test MIDI output', state: 'connected',
    async open() { return this; }, send(message) { packets.push(Array.from(message)); },
  });
  const access = Object.assign(new EventTarget(), {
    outputs: new Map([[output.id, output]]), inputs: new Map(),
  });
  Object.defineProperty(navigator, 'requestMIDIAccess', {value: async () => access});
  const contexts = [], meters = [];
  const NativeContext = window.AudioContext;
  window.AudioContext = class extends NativeContext {
    constructor(...args) { super(...args); contexts.push(this); }
  };
  const connect = AudioNode.prototype.connect;
  AudioNode.prototype.connect = function(destination, ...options) {
    if (destination instanceof AudioDestinationNode) {
      const meter = this.context.createAnalyser();
      meter.fftSize = 512;
      connect.call(this, meter);
      meters.push(meter);
    }
    return connect.call(this, destination, ...options);
  };
  window.probe = {packets, contexts, hasSound() {
    return meters.some(meter => {
      const samples = new Float32Array(meter.fftSize);
      meter.getFloatTimeDomainData(samples);
      return samples.some(sample => Math.abs(sample) > 0.0001);
    });
  }};
}

async function finger(page, pad, id) {
  const element = page.locator(`[data-chord="${pad}"]`);
  await element.scrollIntoViewIfNeeded();
  const {x, y, width, height} = await element.boundingBox();
  return {id, x: Math.round(x + width / 2), y: Math.round(y + height / 2)};
}

async function main(url) {
  assert.ok(url, 'Pass the URL of a served mobile-studio directory');
  const browser = await chromium.launch({executablePath: process.env.CHROME_BIN});
  try {
    const context = await browser.newContext({isMobile: true, hasTouch: true, viewport: {width: 390, height: 844}});
    await context.addInitScript(installVirtualDevices);
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(url);
    await page.locator('[data-chord="0"]').waitFor();
    assert.equal(await page.locator('[data-chord]').count(), 8);
    for (const locale of ['en', 'tr']) {
      if (locale === 'tr') await page.click('#lang');
      assert.equal(await page.locator('html').getAttribute('lang'), locale);
      assert.equal(await page.locator('[data-tab=chords]').innerText(), locale === 'tr' ? 'Akor padleri' : 'Chord pads');
      for (const width of [320, 390, 768, 1024]) {
        await page.setViewportSize({width, height: 900});
        for (const tab of ['chords', 'drums', 'air', 'helper']) {
          await page.click(`[data-tab=${tab}]`);
          assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${locale} ${tab} at ${width}`);
        }
      }
    }
    await page.click('#lang');
    await page.click('[data-tab=chords]');
    await page.click('#mixer-open');
    await page.click('#midi-connect');
    for (const [part, channel] of [['chords', 1], ['arp', 2], ['bass', 3]]) {
      await page.selectOption(`#route-${part}-mode`, 'both');
      await page.selectOption(`#route-${part}-output`, 'test-out');
      await page.selectOption(`#route-${part}-channel`, String(channel));
    }
    await page.click('#mixer-close');
    await page.click('#audio-start');
    await page.waitForFunction(() => probe.contexts[0]?.state === 'running');
    await page.click('#arp-enabled');
    await page.click('#bass-enabled');
    await page.selectOption('#arp-style', 'up');
    await page.selectOption('#bass-style', 'root');
    await page.selectOption('#arp-rate', '1/16');
    await page.selectOption('#bass-rate', '1/16');
    await page.evaluate(() => probe.contexts[0].suspend());
    const cdp = await context.newCDPSession(page);
    const touch = (type, touchPoints) => cdp.send('Input.dispatchTouchEvent', {type, touchPoints});
    const first = await finger(page, 0, 6), second = await finger(page, 1, 7);
    async function listenForChord(chord, bass) {
      await page.waitForFunction(({chord, bass}) => {
        const notes = status => probe.packets.filter(b => b[0] === status && b[2]).map(b => b[1] % 12);
        return chord.every(n => notes(0x91).includes(n)) && notes(0x92).includes(bass);
      }, {chord, bass});
    }
    await touch('touchStart', [first]);
    await page.waitForFunction(() => probe.contexts[0].state === 'running' && probe.hasSound());
    await listenForChord([0, 4, 7], 0);
    await page.evaluate(() => { probe.packets.length = 0; });
    await touch('touchStart', [first, second]);
    await listenForChord([2, 5, 9], 2);
    await page.evaluate(() => { probe.packets.length = 0; });
    await touch('touchEnd', [second]);
    await listenForChord([0, 4, 7], 0);
    await touch('touchEnd', []);
    await page.waitForFunction(() => [60, 64, 67].every(n => probe.packets.some(b => b[0] === 0x80 && b[1] === n)));
    assert.deepEqual(errors, []);
    console.log('Passed responsive EN/TR UI, audio resume and multichannel chord, arpeggiator and bass gestures.');
  } finally {
    await browser.close();
  }
}

main(process.argv[2]).catch(error => { console.error(error); process.exitCode = 1; });
