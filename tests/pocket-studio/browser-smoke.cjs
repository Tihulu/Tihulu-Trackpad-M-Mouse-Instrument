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
  let midiRequests = 0;
  Object.defineProperty(navigator, 'requestMIDIAccess', {value: async () => { midiRequests++; return access; }});
  const contexts = [], meters = [], oscillators = [];
  const NativeContext = window.AudioContext;
  window.AudioContext = class extends NativeContext {
    constructor(...args) { super(...args); contexts.push(this); }
    createOscillator() {
      const oscillator=super.createOscillator();oscillators.push(oscillator);return oscillator;
    }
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
  window.probe = {packets, contexts, oscillators, get midiRequests() { return midiRequests; }, hasSound() {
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

async function verifyStandaloneAir(browser, url) {
  const context = await browser.newContext({isMobile: true, hasTouch: true, viewport: {width: 390, height: 844}});
  try {
    await context.addInitScript(installVirtualDevices);
    await context.addInitScript(() => {
      window.sensorCalls = {xr: 0, camera: 0};
      Object.defineProperty(navigator, 'xr', {value: {
        async requestSession() {
          sensorCalls.xr++;
          throw new DOMException('Depth unavailable', 'NotSupportedError');
        },
      }});
      window.XRWebGLLayer ??= class {};
      Object.defineProperty(navigator.mediaDevices, 'getUserMedia', {value: async () => {
        sensorCalls.camera++;
        throw new DOMException('Camera permission denied', 'NotAllowedError');
      }});
    });
    const page = await context.newPage();
    await page.goto(url);
    await page.click('[data-tab=air]');
    assert.equal(await page.inputValue('#air-axis-x'), 'note');
    assert.equal(await page.inputValue('#air-axis-y'), 'expression');
    assert.equal(await page.locator('#air-axis-z').count(), 0);
    await page.selectOption('#air-axis-y', 'note');
    assert.equal(await page.inputValue('#air-axis-x'), 'expression');
    await page.reload();
    await page.click('[data-tab=air]');
    assert.equal(await page.inputValue('#air-axis-y'), 'note');
    await page.locator('#surface').scrollIntoViewIfNeeded();
    const rect = await page.locator('#surface').boundingBox();
    const cdp = await context.newCDPSession(page);
    const point = {id: 1, x: Math.round(rect.x + .8 * rect.width), y: Math.round(rect.y + .5 * rect.height)};
    await cdp.send('Input.dispatchTouchEvent', {type:'touchStart', touchPoints:[point]});
    await page.waitForFunction(() => probe.hasSound());
    const note = await page.innerText('#note-readout');
    point.y = Math.round(rect.y + .2 * rect.height);
    await cdp.send('Input.dispatchTouchEvent', {type:'touchMove', touchPoints:[point]});
    await page.waitForFunction(previous => document.querySelector('#note-readout').textContent !== previous, note);
    await cdp.send('Input.dispatchTouchEvent', {type:'touchEnd', touchPoints:[]});
    await page.waitForFunction(() => !document.querySelector('#surface').classList.contains('active'));
    assert.equal(await page.evaluate(() => probe.midiRequests), 0);

    await page.selectOption('#air-mode', 'beam');
    assert.equal(await page.locator('#camera-fallback').isVisible(), true);
    assert.deepEqual(await page.evaluate(() => sensorCalls), {xr:0, camera:0});
    await page.selectOption('#source', 'depth');
    await page.selectOption('#air-axis-x', 'filter');
    await page.click('#sensor-start');
    await page.locator('#camera-fallback').waitFor({state:'visible'});
    assert.deepEqual(await page.evaluate(() => sensorCalls), {xr:1, camera:0});
    await page.click('#camera-fallback');
    await page.waitForFunction(() => sensorCalls.camera === 1);
    assert.equal(await page.inputValue('#source'), 'camera');
    assert.equal(await page.inputValue('#air-mode'), 'beam');
    assert.equal(await page.inputValue('#air-axis-x'), 'filter');
    assert.equal(await page.inputValue('#air-axis-z'), 'note');
    await page.selectOption('#source', 'touch');
    assert.equal(await page.locator('#air-axis-z').count(), 0);
    assert.equal(await page.evaluate(() => probe.midiRequests), 0);

    // A returning Logic user can enable the device synth without losing the saved destination.
    await page.click('#mixer-open');
    await page.click('#midi-connect');
    await page.selectOption('#route-air-mode', 'midi');
    await page.selectOption('#route-air-output', 'test-out');
    await page.selectOption('#route-air-channel', '7');
    await page.click('#mixer-close');
    await page.reload();
    await page.click('[data-tab=air]');
    await page.click('#air-speaker');
    await page.click('#mixer-open');
    assert.equal(await page.inputValue('#route-air-mode'), 'both');
    assert.equal(await page.inputValue('#route-air-output'), 'test-out');
    assert.equal(await page.inputValue('#route-air-channel'), '7');
    assert.equal(await page.evaluate(() => probe.midiRequests), 0);
  } finally {
    await context.close();
  }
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
    // Reserve a synth's member channels and exercise a saved custom pad on real Web Audio.
    await page.click('#panic');
    await page.click('#arp-enabled'); await page.click('#bass-enabled');
    await page.click('#mixer-open'); await page.check('#tuned-chords');
    await page.fill('#members-chords','5-9'); await page.click('#mixer-close');
    await page.selectOption('#scale','tr.rast');
    await page.click('#pad-edit'); await page.selectOption('#pad-slot','3');
    await page.fill('#pad-name','My voicing'); await page.selectOption('#pad-recipe','minor');
    const voices=page.locator('#voice-rows .voice-row');
    for(const [index,note,cents] of [[0,60,20],[1,64,-13],[2,67,8]]) {
      await voices.nth(index).locator('select').selectOption(String(note));
      await voices.nth(index).locator('input').fill(String(cents));
    }
    await page.click('#pad-save'); await page.reload(); await page.click('#audio-start');
    assert.equal(await page.locator('#scale').inputValue(),'tr.rast');
    assert.equal(await page.locator('[data-chord="3"] strong').innerText(),'My voicing');
    await page.click('#mixer-open'); await page.click('#midi-connect');
    assert.equal(await page.locator('#tuned-chords').isChecked(),true); await page.click('#mixer-close');
    await page.keyboard.down('f');
    await page.waitForFunction(()=>[148,149,150].every(status=>probe.packets.some(b=>b[0]===status&&b[2]>0)));
    await page.waitForFunction(()=>[60.2,63.87,67.08].every(pitch=>{
      const hz=440*2**((pitch-69)/12);
      return probe.oscillators.some(o=>Math.abs(o.frequency.value-hz)<.001);
    }));
    await page.keyboard.up('f');
    const cents=await page.evaluate(()=>[228,229,230].map(s=>{
      const bend=probe.packets.find(b=>b[0]===s);return Math.round((((bend[2]<<7)+bend[1])-8192)*200/8192);
    }));
    assert.deepEqual(cents,[20,-13,8]);
    await page.selectOption('#scale','ar.jins-sikah');
    assert.equal(await page.locator('[data-chord="3"]').isDisabled(),true);
    await page.selectOption('#scale','tr.rast'); assert.equal(await page.locator('[data-chord="3"]').isDisabled(),false);
    assert.deepEqual(errors, []);
    await verifyStandaloneAir(browser, url);
    console.log('Passed responsive EN/TR UI, audio resume, custom pad persistence, tuned oscillator frequencies, independent MIDI bends and accompaniment. Standalone Air plays without MIDI, restores axis assignments and offers camera after XR failure.');
  } finally {
    await browser.close();
  }
}

main(process.argv[2]).catch(error => { console.error(error); process.exitCode = 1; });
