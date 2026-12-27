// SPDX-License-Identifier: AGPL-3.0-or-later
// Serve the Pages directory over localhost, then run with Playwright installed:
// node browser-smoke.cjs http://localhost:8000/mobile-studio/
// Set CHROME_BIN to select an installed Chromium executable.
const assert = require('node:assert/strict');
const { chromium } = require('playwright');

function installVirtualDevices() {
  const packets = [], helperPackets = [];
  const makeOutput = (id, name, log) => Object.assign(new EventTarget(), {
    id, name, type: 'output', state: 'connected',
    async open() { return this; }, send(message) { log.push(Array.from(message)); },
  });
  const output = makeOutput('test-out', 'Test MIDI output', packets);
  const helperOutput = makeOutput('helper-out', 'Logic Pro Virtual In', helperPackets);
  const keyboard = Object.assign(new EventTarget(), {
    id: 'test-keyboard', type: 'input', name: 'Hammer 88 Pro USB MIDI', state: 'connected',
    async open() { return this; },
  });
  const access = Object.assign(new EventTarget(), {
    outputs: new Map([[output.id, output], [helperOutput.id, helperOutput]]),
    inputs: new Map([[keyboard.id, keyboard]]),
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
  window.probe = {
    packets, helperPackets, contexts, oscillators,
    sendKey(bytes) { keyboard.onmidimessage({data: Uint8Array.from(bytes)}); },
    get midiRequests() { return midiRequests; },
    hasSound() {
      return meters.some(meter => {
        const samples = new Float32Array(meter.fftSize);
        meter.getFloatTimeDomainData(samples);
        return samples.some(sample => Math.abs(sample) > 0.0001);
      });
    },
  };
}

async function finger(page, pad, id) {
  const element = page.locator(`[data-chord="${pad}"]`);
  await element.scrollIntoViewIfNeeded();
  const {x, y, width, height} = await element.boundingBox();
  return {id, x: Math.round(x + width / 2), y: Math.round(y + height / 2)};
}

async function verifyHelperKeyboard(browser, url) {
  const context = await browser.newContext({viewport: {width: 900, height: 1000}});
  try {
    await context.addInitScript(installVirtualDevices);
    const page = await context.newPage();
    const sendKey = (status, note, velocity) =>
      page.evaluate(bytes => probe.sendKey(bytes), [status, note, velocity]);
    const clearPackets = () => page.evaluate(() => { probe.packets.length = probe.helperPackets.length = 0; });
    const helperNotes = () => page.evaluate(() =>
      probe.helperPackets.filter(([status]) => (status & 0xf0) === 0x90 || (status & 0xf0) === 0x80));

    await page.goto(url);
    await page.click('#mixer-open');
    await page.click('#midi-connect');
    await page.selectOption('#midi-input', {label: 'Hammer 88 Pro USB MIDI'});
    await page.selectOption('#route-helper-mode', 'midi');
    await page.selectOption('#route-helper-output', {label: 'Logic Pro Virtual In'});
    await page.selectOption('#route-helper-channel', '7');
    await page.click('#mixer-close');
    await page.click('[data-tab=helper]');
    assert.equal(await page.inputValue('#helper-keyboard-mode'), 'notes');
    await page.locator('#audio-start.playing').waitFor();
    await clearPackets();

    // A key on input channel 3 sounds before the pad is touched. The pad shapes it on output channel 7.
    await sendKey(0x92, 67, 103);
    assert.deepEqual(await helperNotes(), [[0x96, 67, 103]]);
    const surface = page.locator('#surface');
    await surface.scrollIntoViewIfNeeded();
    const {x, y, width, height} = await surface.boundingBox();
    await page.mouse.move(x + .5 * width, y + .5 * height);
    await page.mouse.down();
    await page.mouse.move(x + .85 * width, y + .25 * height);
    await page.waitForFunction(() =>
      probe.helperPackets.some(([status, , hi]) => status === 0xe6 && hi > 64) &&
      probe.helperPackets.some(([status, cc, value]) => status === 0xb6 && cc === 11 && value > 64 && value < 127));
    await sendKey(0x82, 67, 0);
    await page.mouse.up();
    assert.deepEqual(await helperNotes(), [[0x96, 67, 103], [0x86, 67, 0]]);
    assert.deepEqual(await page.evaluate(() => probe.packets), []);

    // In controls-only mode the pad still sends controls, without duplicating keys played directly into Logic.
    await page.selectOption('#helper-keyboard-mode', 'controls');
    await clearPackets();
    await sendKey(0x92, 70, 77);
    await surface.click({position: {x: width * .75, y: height * .25}});
    await sendKey(0x82, 70, 0);
    assert.deepEqual(await helperNotes(), []);
    assert.ok(await page.evaluate(() => probe.helperPackets.some(([status, , hi]) => status === 0xe6 && hi > 64)));

    await page.selectOption('#helper-keyboard-mode', 'notes');
    await clearPackets();
    await sendKey(0x92, 72, 85);
    await page.click('[data-tab=chords]');
    assert.deepEqual(await helperNotes(), [[0x96, 72, 85], [0x86, 72, 0]]);
    await clearPackets();
    await sendKey(0x82, 72, 0);
    await sendKey(0x92, 74, 90);
    await sendKey(0x82, 74, 0);
    assert.deepEqual(await helperNotes(), []);
    console.log('Passed USB keyboard notes, pitch bend and expression on the selected Helper destination and channel, controls-only mode, and release on tab change.');
  } finally {
    await context.close();
  }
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

async function verifyPadPresets(browser,url) {
  const ctx=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
  await ctx.addInitScript(installVirtualDevices);
  try {
    // A tablet on HTTP LAN may expose getRandomValues without randomUUID.
    await ctx.addInitScript(()=>Object.defineProperty(crypto,'randomUUID',{value:undefined,configurable:true}));
    const page=await ctx.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
    await page.goto(url);
    const browsable=await page.evaluate(()=>{
      const ids=[];
      const select=(id,v)=>{const field=document.getElementById(id);field.value=v;field.dispatchEvent(new Event('change'));};
      const collect=()=>ids.push(...Array.from(document.getElementById('scale').options,item=>item.value));
      for(const family of ['classical','world','jazz','experimental']){
        select('scale-family',family);
        if(family==='world'){
          for(const group of Array.from(document.getElementById('scale-tradition').options,item=>item.value).filter(Boolean)){
            select('scale-tradition',group);collect();
          }
        }else collect();
      }
      return ids;
    });
    assert.equal(browsable.length,134);
    assert.equal(new Set(browsable).size,134);
    assert.ok(browsable.includes('tr.furkans-ney'));
    await page.click('#lang');await page.click('#open-pad-library');
    await page.selectOption('#library-family','world');
    await page.selectOption('#library-tradition','Turkish / Anatolian');
    await page.selectOption('#library-item','kimseye-etmem-sikayet');
    assert.match(await page.innerText('#library-description'),/Nihavend/i);
    await page.click('#library-load');assert.equal(await page.inputValue('#scale'),'tr.nihavend-song53');
    assert.equal(await page.locator('#chord-sound optgroup').count(),17);
    assert.equal(await page.locator('#chord-sound option').count(),155);
    assert.equal(await page.locator('#chord-sound option[value="turkish-oud"]').textContent(),'Türk Udu');
    assert.equal(await page.locator('#chord-sound option[value="bouzouki-warm"]').textContent(),'Sıcak buzuki');
    assert.equal(await page.locator('#chord-sound option[value="kalimba-bright"]').textContent(),'Parlak kalimba');
    assert.equal(await page.locator('#chord-sound option[value="felt-grand"]').textContent(),'Keçeli kuyruklu piyano');
    await page.selectOption('#chord-sound','felt-piano');
    await page.selectOption('#arp-sound','kalimba');
    await page.selectOption('#bass-sound','jazz-hollow');
    await page.click('#pad-edit');await page.selectOption('#pad-slot','2');
    const voices=page.locator('#voice-rows .voice-row');
    // The new performance opens with a single C-sharp on pad 3. Use the
    // three-note response on pad 8 for the voicing and direct MIDI checks.
    assert.deepEqual(await voices.locator('select').evaluateAll(list=>list.map(s=>Number(s.value))),[61]);
    await page.selectOption('#pad-slot','7');
    assert.deepEqual(await voices.locator('select').evaluateAll(list=>list.map(s=>Number(s.value))),[50,54,57]);
    assert.deepEqual(await voices.locator('input').evaluateAll(list=>list.map(s=>Number(s.value))),[1.89,-13.21,3.77]);
    await page.selectOption('#pad-slot','15');await page.fill('#pad-name','Finale');
    await page.selectOption('#pad-sound','bouzouki');
    await page.click('#pad-save');await page.click('#open-pad-library');
    await page.fill('#library-name','Nihâvend jam');await page.click('#library-save');
    const bank=await page.inputValue('#library-item');assert.ok(bank);
    await page.click('#library-close');await page.click('#return-scale');await page.reload();
    assert.equal(await page.locator('html').getAttribute('lang'),'tr');
    assert.equal(await page.inputValue('#arp-sound'),'kalimba');assert.equal(await page.inputValue('#bass-sound'),'jazz-hollow');
    await page.selectOption('#chord-sound','keys');
    await page.click('#open-pad-library');await page.selectOption('#library-item',bank);await page.click('#library-load');
    assert.equal(await page.inputValue('#chord-sound'),'felt-piano');
    assert.equal(await page.locator('[data-chord="15"] small').innerText(),'Buzuki');
    assert.equal(await page.locator('[data-chord="15"] strong').innerText(),'Finale');
    await page.click('#open-pad-library');await page.selectOption('#library-family','jazz');
    assert.ok(await page.locator('#library-item option').count()>=18);
    assert.equal(await page.locator('#library-style').isVisible(),true);
    await page.selectOption('#library-style','microJazz');
    const jazzIds=await page.locator('#library-item option').evaluateAll(items=>items.map(item=>item.value));
    for(const id of ['menba-bayat','e-half-flat-blues','lost-spirit-31'])assert.ok(jazzIds.includes(id),id);
    assert.ok(!jazzIds.includes('when-the-saints'));
    await page.selectOption('#library-item','e-half-flat-blues');
    assert.ok((await page.getAttribute('#library-source','href')).startsWith('https:'));
    await page.click('#library-close');
    await page.click('[data-tab=drums]');assert.equal(await page.locator('#pads [data-drum]').count(),16);
    await page.click('#open-pad-library');await page.selectOption('#library-family','kits');
    const kitIds=await page.locator('#library-item option').evaluateAll(items=>items.map(el=>el.value));
    assert.ok(kitIds.length>=26);
    for(const id of ['gm-studio','toms-cymbals','house','jazz-ride','funk-percussion','turkish','davul','frame','tabla','deep808','cinematic'])assert.ok(kitIds.includes(id),id);
    await page.fill('#library-search','Kudüm');await page.selectOption('#library-item','frame');await page.click('#library-load');
    assert.equal(await page.inputValue('#drum-tone'),'frame');assert.equal(await page.inputValue('#rhythm-tone'),'frame');
    assert.equal(await page.locator('#pads [data-index="0"]').getAttribute('data-drum'),'bendirdum');
    await page.click('#open-pad-library');await page.selectOption('#library-family','kits');
    for(const [id,note] of [['toms-cymbals',41],['house',36],['funk-percussion',36],['jazz-ride',35]]) {
      await page.selectOption('#library-item',id);await page.click('#library-load');
      assert.match(await page.locator('#pads [data-index="0"] .pad-degree').innerText(),new RegExp(String(note)));
      if(id!=='jazz-ride') {await page.click('#open-pad-library');await page.selectOption('#library-family','kits');}
    }
    await page.selectOption('#drum-tone','brushes');
    await page.click('#drum-edit');await page.selectOption('#drum-slot','15');
    assert.ok(await page.locator('#drum-voice option').count()>=60);
    await page.fill('#drum-name','Final hit');await page.selectOption('#drum-voice','rim');await page.fill('#drum-midi','113');
    await page.click('#drum-save');await page.click('#open-pad-library');await page.fill('#library-name','My 16');
    await page.click('#library-save');const kit=await page.inputValue('#library-item');
    await page.click('#library-close');await page.selectOption('#drum-tone','studio');await page.click('#drum-edit');await page.selectOption('#drum-slot','15');
    await page.click('#drum-reset');await page.click('#open-pad-library');await page.selectOption('#library-item',kit);
    await page.click('#library-load');await page.reload();await page.click('[data-tab=drums]');
    assert.equal(await page.locator('#pads [data-index="15"] strong').innerText(),'Final hit');
    assert.equal(await page.inputValue('#drum-tone'),'brushes');
    assert.match(await page.locator('#pads [data-index="0"] .pad-degree').innerText(),/36/);
    assert.equal(await page.locator('#pads [data-index="1"]').getAttribute('data-drum'),'brushtap');
    assert.match(kit,/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/);
    await page.click('#mixer-open');await page.click('#midi-connect');
    for(const part of ['drums','chords','arp','bass']) {
      await page.selectOption('#route-'+part+'-mode','both');
      await page.selectOption('#route-'+part+'-output','test-out');
    }
    await page.click('#mixer-close');await page.click('#audio-start');
    await page.locator('#pads [data-index="15"]').click();
    await page.waitForFunction(()=>probe.packets.some(b=>b[0]===153&&b[1]===113&&b[2]>0));
    await page.click('[data-tab=chords]');await page.click('#latch');
    await page.click('#arp-enabled');await page.click('#bass-enabled');
    await page.click('#chord-direct');await page.evaluate(()=>{probe.packets.length=0;});
    await page.locator('#pads [data-index="7"]').click();
    await page.waitForFunction(()=>[145,146].every(s=>probe.packets.some(b=>b[0]===s&&b[2]>0)));
    assert.equal(await page.evaluate(()=>probe.packets.some(b=>b[0]===144&&b[2]>0)),false);
    await page.click('#chord-direct');await page.waitForFunction(()=>[50,54,57].every(n=>probe.packets.some(b=>b[0]===144&&b[1]===n)));
    await page.locator('#pads [data-index="7"]').click();await page.waitForFunction(()=>[50,54,57].every(n=>probe.packets.some(b=>b[0]===128&&b[1]===n)));
    assert.deepEqual(errors,[]);
  } finally {await ctx.close();}
}

async function verifyPerformanceLoop(browser,url) {
  const c=await browser.newContext({viewport:{width:900,height:1000}});
  try {
    await c.addInitScript(installVirtualDevices);
    const page=await c.newPage();
    await page.goto(url);
    await page.click('#mixer-open');await page.click('#midi-connect');
    for (const part of ['chords','bass','drums']) {
      await page.selectOption('#route-'+part+'-mode','both');
      await page.selectOption('#route-'+part+'-output','test-out');
    }
    await page.click('#mixer-close');await page.click('#audio-start');
    await page.fill('#tempo','240');await page.locator('#tempo').press('Tab');
    await page.click('#bass-enabled');
    await page.locator('#drum-pattern .drum-enable input').check();
    const panel=page.locator('.loop-panel'), field=page.locator('[data-loop-bars]');
    await panel.locator('summary').click();
    await field.fill('3');await page.click('[data-loop-action=record]');
    await page.waitForSelector('[data-loop-state=recording]');
    await page.keyboard.down('a');
    await page.waitForFunction(()=>probe.packets.some(b=>b[0]===0x92 && b[2]>0));
    await page.keyboard.up('a');
    await page.click('[data-tab=drums]');await page.locator('#pads [data-drum]').nth(4).click();
    await page.evaluate(()=>{probe.packets.length=0;});
    await page.waitForSelector('[data-loop-state=playing]');
    await page.waitForFunction(()=>[0x90,0x92,0x99].every(status=>probe.packets.some(b=>b[0]===status && b[2]>0)));
    await page.waitForFunction(()=>probe.packets.some(b=>b[0]===0x80));
    await page.click('[data-loop-action=stop]');await page.waitForSelector('[data-loop-state=idle]');
    await page.waitForTimeout(120);
    const before=await page.evaluate(()=>probe.packets.length);await page.waitForTimeout(500);
    assert.equal(await page.evaluate(()=>probe.packets.length),before);
    await page.click('[data-loop-action=play]');await page.waitForSelector('[data-loop-state=playing]');
    await page.click('#panic');await page.waitForSelector('[data-loop-state=idle]');
    await page.click('[data-loop-action=clear]');assert.equal(await page.locator('[data-loop-action=play]').isDisabled(),true);
    console.log('Passed a three-bar Pocket loop: live chord and drum, following bass/kit, repeat, Stop, replay, Panic and Clear.');
  } finally {await c.close();}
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
    assert.equal(await page.locator('[data-chord]').count(), 16);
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
    await page.click('#mixer-open');
    await page.click('#tune-pitched-parts');
    for(const part of ['chords','arp','bass'])assert.equal(await page.locator('#tuned-'+part).isChecked(),true);
    await page.selectOption('#pitch-check-part','chords');
    await page.evaluate(()=>{probe.packets.length=0;});
    await page.click('#midi-pitch-check button');
    await page.waitForFunction(()=>probe.packets.filter(b=>b[0]===0x84 && b[1]===69).length===2);
    const testBends=await page.evaluate(()=>probe.packets.filter(b=>b[0]===0xe4).map(b=>b[1]+128*b[2]));
    assert.ok(testBends.some(bend=>Math.abs(bend-(8192+.2*8191))<1));
    assert.equal(testBends.at(-1),8192);
    await page.fill('#members-chords','5-9'); await page.click('#mixer-close');
    await page.selectOption('#scale-family','world');
    await page.selectOption('#scale-tradition','Turkish / Anatolian');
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
    // This probe reads OscillatorNode frequencies. The default piano may
    // already be a decoded sample and use playbackRate instead.
    await page.selectOption('#chord-sound','keys');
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
    await page.selectOption('#scale-tradition','Levant / Arabic');
    await page.selectOption('#scale','ar.jins-sikah');
    assert.equal(await page.locator('[data-chord="3"]').isDisabled(),true);
    await page.selectOption('#scale-tradition','Turkish / Anatolian');
    await page.selectOption('#scale','tr.rast'); assert.equal(await page.locator('[data-chord="3"]').isDisabled(),false);
    assert.deepEqual(errors, []);
    await verifyHelperKeyboard(browser, url);
    await verifyPerformanceLoop(browser,url);
    await verifyStandaloneAir(browser, url);
    await verifyPadPresets(browser,url);
    console.log('Passed responsive EN/TR UI, audio resume, custom pad persistence, tuned oscillator frequencies, independent MIDI bends and accompaniment. Both 16-pad banks reload named setups, drum timbre and MIDI note are independent, and muted latched chords still drive bass and arpeggio. Standalone Air plays without MIDI, restores axis assignments and offers camera after XR failure.');
  } finally {
    await browser.close();
  }
}

main(process.argv[2]).catch(error => { console.error(error); process.exitCode = 1; });
