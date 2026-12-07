// SPDX-License-Identifier: AGPL-3.0-or-later
// node tests/performance-studio/ensemble-browser.cjs http://localhost:8000/
const assert = require('node:assert/strict');
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

function installDevices() {
  const packets = [];
  const sounding = new Set();
  const input = Object.assign(new EventTarget(), {
    id:'keys', name:'Ensemble keyboard', type:'input', state:'connected',
    async open() { return this; },
  });
  const output = Object.assign(new EventTarget(), {
    id:'ensemble', name:'Ensemble MIDI', type:'output', state:'connected',
    async open() { return this; },
    send(bytes) {
      const [status, note, value] = bytes;
      const command = status & 0xf0;
      const key = (status & 15) * 128 + note;
      if (command === 0x90 && value) sounding.add(key);
      if (command === 0x80 || (command === 0x90 && !value)) sounding.delete(key);
      if (command === 0xb0 && (note === 120 || note === 123)) {
        for (const pitch of sounding) if ((pitch >> 7) === (status & 15)) sounding.delete(pitch);
      }
      packets.push([...bytes]);
    },
  });
  const access = Object.assign(new EventTarget(), {
    inputs:new Map([[input.id,input]]), outputs:new Map([[output.id,output]]),
  });
  const fixture = window.ensembleTest = {
    token:crypto.randomUUID(), sounding, packets, requests:0, pad:false, polls:0,
    keyDown() { input.onmidimessage?.({data:Uint8Array.of(0x90,60,96)}); },
    keyUp() { input.onmidimessage?.({data:Uint8Array.of(0x80,60,0)}); },
  };
  Object.defineProperty(navigator,'requestMIDIAccess',{value:async () => {
    fixture.requests++;
    return access;
  }});
  Object.defineProperty(navigator,'getGamepads',{value:() => {
    fixture.polls++;
    return [{
      index:0, id:'Synthetic Xbox', connected:true, mapping:'standard', timestamp:performance.now(),
      axes:[0,0,0,0], buttons:Array.from({length:17}, (_,i) => {
        const pressed = i === 0 && fixture.pad;
        return {pressed,touched:pressed,value:Number(pressed)};
      }),
    }];
  }});
}

// Install in the loaded instrument frame. During a browser init script the
// iframe may still report about:blank even though its eventual URL is /camera/.
function installHandCamera() {
  const fixture=window.ensembleTest;
  fixture.pinched = false;
  fixture.detected = 0;
  navigator.mediaDevices.getUserMedia = async () => {
    const canvas = document.createElement('canvas');
    canvas.width = 320;
    canvas.height = 240;
    const ctx = canvas.getContext('2d');
    const draw = () => ctx.fillRect(0,0,320,240);
    draw();
    const timer = setInterval(draw,40);
    const stream = canvas.captureStream(25);
    stream.addEventListener('inactive',() => clearInterval(timer),{once:true});
    return stream;
  };
  const connect = AudioNode.prototype.connect;
  const meters = [];
  AudioNode.prototype.connect = function(target,...args) {
    if (target instanceof AudioDestinationNode) {
      const meter = this.context.createAnalyser();
      meter.fftSize = 512;
      connect.call(this,meter);
      meters.push(meter);
    }
    return connect.call(this,target,...args);
  };
  fixture.hasSound = () => meters.some(meter => {
    if (meter.context.state !== 'running') return false;
    const samples = new Float32Array(meter.fftSize);
    meter.getFloatTimeDomainData(samples);
    return samples.some(value => Math.abs(value) > .0001);
  });
}

// Supply only the detector observations. The real camera stream, gesture mapper,
// session clocks and synth still run inside the embedded Hand Studio.
const trackerModule = `
  export function loadPlayerTracker() {
    return {
      detect() {
        const points = Array.from({length:21}, () => ({x:.5,y:.5,z:0}));
        points[0].y = .7;
        points[4].x = .38;
        points[8].x = ensembleTest.pinched ? .39 : .60;
        ensembleTest.detected++;
        return {landmarks:[points]};
      },
      close() {},
    };
  }
`;

// Poll from the test driver. Older Playwright versions compile waitForFunction
// predicates in the page, where Hand Studio correctly enforces its script policy.
async function waitForReading(frame, read, label, arg) {
  const deadline = Date.now() + 12000;
  do {
    if (await frame.evaluate(read, arg)) return;
    await new Promise(resolve => setTimeout(resolve, 15));
  } while (Date.now() < deadline);
  assert.fail('Timed out waiting for ' + label);
}

async function check(url) {
  assert.ok(url,'Supply the Performance Studio URL.');
  const browser = await chromium.launch({executablePath:process.env.CHROME_BIN});
  try {
    const context = await browser.newContext({viewport:{width:1440,height:1050}});
    await context.addInitScript(installDevices);
    await context.route('**/standalone-tracker.*.mjs', route => route.fulfill({
      contentType:'application/javascript', body:trackerModule,
    }));
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    page.setDefaultTimeout(12000);
    await page.goto(url);
    const paths = {pocket:'mobile-studio',hand:'camera',gamepad:'gamepad-studio',piano:'scale-piano'};
    const frames = {};
    for (const [key,path] of Object.entries(paths)) {
      const element = await page.waitForSelector('iframe[data-studio="' + key + '"]',{state:'attached'});
      frames[key] = await element.contentFrame();
      await frames[key].waitForURL(u => u.pathname.endsWith('/' + path + '/'));
    }
    function gridColumns() {
      return page.locator('#stage').evaluate(stage => getComputedStyle(stage).gridTemplateColumns.split(' ').length);
    }
    assert.equal(await gridColumns(),2);
    await page.setViewportSize({width:390,height:844});
    assert.equal(await gridColumns(),1);
    await page.setViewportSize({width:1440,height:1050});
    const tokens = () => Promise.all(Object.values(frames).map(frame => frame.evaluate(() => ensembleTest.token)));
    const originalTokens = await tokens();
    assert.equal(page.frames().length,5,'One mounted instance per instrument');
    for (const frame of Object.values(frames)) assert.equal(await frame.evaluate(() => ensembleTest.requests),0);
    await page.click('#layout-focus');
    async function choose(key) {
      await page.focus('#focus-instrument');
      await page.selectOption('#focus-instrument',key);
    }
    const {pocket,piano,gamepad,hand} = frames;
    await hand.evaluate(installHandCamera);

    await page.click('#session-settings');
    await page.fill('#session-bpm','126');
    await page.click('#apply-tempo');
    for (const [frame,selector] of [[pocket,'#tempo'],[hand,'#accompanimentBpm'],[gamepad,'#bpm']]) {
      await waitForReading(frame, id => document.querySelector(id)?.value === '126','shared tempo',selector);
    }
    if (await page.locator('dialog[open]').count()) await page.keyboard.press('Escape');

    await choose('pocket');
    await pocket.click('#mixer-open');
    await pocket.click('#midi-connect');
    for (const [part,channel] of [['chords','1'],['arp','2']]) {
      await pocket.selectOption('#route-' + part + '-mode','midi');
      await pocket.selectOption('#route-' + part + '-output','ensemble');
      await pocket.selectOption('#route-' + part + '-channel',channel);
    }
    await pocket.click('#mixer-close');
    await pocket.click('#audio-start');
    await pocket.click('#arp-enabled');
    await pocket.click('#latch');
    await pocket.click('#pads .pad');
    await pocket.waitForFunction(() => ensembleTest.sounding.size >= 3);

    await choose('piano');
    await piano.click('#connect');
    await piano.selectOption('#output','ensemble');
    await piano.selectOption('#mode','midi');
    await piano.selectOption('#input','keys');
    await piano.evaluate(() => ensembleTest.keyDown());
    await piano.waitForFunction(() => ensembleTest.sounding.size === 1);

    await choose('gamepad');
    await gamepad.click('#midi-button');
    await gamepad.selectOption('#role-select','pads');
    await gamepad.click('[data-output="midi"][data-player="0"]');
    await gamepad.selectOption('#midi-output','ensemble');
    await gamepad.click('#start-button');
    await gamepad.waitForFunction(() => document.querySelector('#live-dot.active') && ensembleTest.polls > 0);

    await choose('hand');
    await hand.click('#start');
    await waitForReading(hand, () => ensembleTest.detected >= 2,'hand tracking');
    await choose('piano');
    await piano.locator('.key[aria-disabled=false]').first().focus();
    assert.ok(await piano.evaluate(() => document.hasFocus()));
    assert.equal(await hand.evaluate(() => document.hasFocus()),false);
    // A real gamepad read and a real MIDI input remain live without their iframe receiving focus.
    await gamepad.evaluate(() => { ensembleTest.pad = true; });
    await gamepad.waitForFunction(() => ensembleTest.sounding.size > 0);
    const steps = () => pocket.evaluate(() => ensembleTest.packets.filter(([s,,v]) => s === 0x91 && v > 0).length);
    const arpBefore = await steps();
    await hand.evaluate(() => { ensembleTest.pinched = true; });
    await waitForReading(hand, () => ensembleTest.hasSound(),'hand synth output');
    assert.ok(await pocket.evaluate(() => ensembleTest.sounding.size >= 3));
    assert.equal(await piano.evaluate(() => ensembleTest.sounding.size),1);
    assert.ok(await gamepad.evaluate(() => ensembleTest.sounding.size > 0));
    await pocket.waitForFunction(before => ensembleTest.packets.filter(([s,,v]) => s === 0x91 && v > 0).length > before,arpBefore);

    await page.click('[data-lang=tr]');
    assert.equal(await page.locator('html').getAttribute('lang'),'tr');
    await page.click('#stage-mode');
    assert.equal(await page.locator('#stage-mode').getAttribute('aria-pressed'),'true');
    assert.deepEqual(await tokens(),originalTokens);
    assert.ok(await pocket.evaluate(() => ensembleTest.sounding.size >= 3));
    assert.ok(await gamepad.evaluate(() => ensembleTest.sounding.size > 0));
    await page.click('#stage-mode');
    await page.click('#layout-focus');

    for (const width of [390,768,1440]) {
      await page.setViewportSize({width,height:850});
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),'Host overflow at '+width);
      await choose('piano');
      await choose('hand');
      assert.deepEqual(await tokens(), originalTokens,'Switching and resizing must preserve every document');
    }
    await page.click('#layout-grid');
    assert.deepEqual(await tokens(), originalTokens);
    await gamepad.evaluate(() => { ensembleTest.pad = false; });
    await gamepad.waitForFunction(() => !ensembleTest.sounding.size);
    await piano.evaluate(() => ensembleTest.keyUp());
    await piano.waitForFunction(() => !ensembleTest.sounding.size);
    assert.ok(await pocket.evaluate(() => ensembleTest.sounding.size >= 3),'Other releases keep the chord sounding');

    await gamepad.evaluate(() => { ensembleTest.pad = true; });
    await gamepad.waitForFunction(() => ensembleTest.sounding.size > 0);
    await piano.evaluate(() => ensembleTest.keyDown());
    await piano.waitForFunction(() => ensembleTest.sounding.size > 0);
    await page.click('#panic');
    for (const frame of [pocket,piano,gamepad]) await frame.waitForFunction(() => !ensembleTest.sounding.size);
    await waitForReading(hand, () => !document.querySelector('#video').srcObject && !ensembleTest.hasSound(),'camera and synth release');
    const stopped = await steps();
    await page.waitForTimeout(700);
    assert.equal(await steps(),stopped,'The arpeggiator must stay silent after global release');
    assert.deepEqual(errors,[]);
    console.log('Four mounted instruments: overlapping Pocket chord and arp, Scale Piano MIDI, unfocused gamepad and live Hand camera gesture synth. Layout changes retain all four sessions and global release stops ringing and scheduled notes.');
  } finally {
    await browser.close();
  }
}
check(process.argv[2]).catch(error => {console.error(error);process.exitCode = 1;});
