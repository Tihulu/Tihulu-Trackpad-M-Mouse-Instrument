// SPDX-License-Identifier: AGPL-3.0-or-later
// node tests/pocket-studio/trackpad-browser.cjs http://localhost:8000/mobile-studio/
const assert = require('node:assert/strict');
const {chromium} = require('playwright');

function installProbe() {
  const packets = [], drumPackets = [], meters = [], modulationGains = new Set();
  const port = (id, log) => Object.assign(new EventTarget(), {
    id, name:id, state:'connected', type:'output',
    async open() { return this; }, send(bytes) { log.push(Array.from(bytes)); },
  });
  const outputs = [port('trackpad-test',packets),port('drum-test',drumPackets)];
  const access = Object.assign(new EventTarget(), {
    outputs:new Map(outputs.map(out => [out.id,out])), inputs:new Map(),
  });
  let midiRequests = 0;
  Object.defineProperty(navigator,'requestMIDIAccess',{value:async () => {midiRequests++; return access;}});
  const connect = AudioNode.prototype.connect;
  AudioNode.prototype.connect = function(destination, ...options) {
    if (destination instanceof AudioParam && this instanceof GainNode) modulationGains.add(this);
    if (destination instanceof AudioDestinationNode) {
      const meter = this.context.createAnalyser();
      connect.call(this, meter);
      meters.push(meter);
    }
    return connect.call(this, destination, ...options);
  };
  window.trackpadTest = {
    packets, drumPackets, get midiRequests() { return midiRequests; },
    modulatedVoices:() => [...modulationGains].filter(node => node.gain.value > 1).length,
    sounding:() => meters.some(meter => {
      const samples = new Float32Array(meter.fftSize);
      meter.getFloatTimeDomainData(samples);
      return samples.some(sample => Math.abs(sample) > .0001);
    }),
  };
}

async function checkExpressionAndKit(page) {
  const surface = page.locator('#trackpad-surface');
  const mode = page.locator('#trackpad-mode');
  const output = page.locator('#trackpad-output-mode');
  const port = page.locator('#trackpad-output-port');
  const vibrato = page.locator('#trackpad-vibrato');
  const readout = page.locator('#note-readout');
  const cdp = await page.context().newCDPSession(page);
  const send = (type,touchPoints) => cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
  const quiet = () => page.waitForFunction(() => !trackpadTest.sounding());
  const clear = () => page.evaluate(() => {
    trackpadTest.packets.length = 0; trackpadTest.drumPackets.length = 0;
  });
  const notes = () => page.evaluate(() =>
    trackpadTest.packets.filter(([status]) => (status & 0xf0) === 0x90));
  assert.equal(await page.evaluate(() => trackpadTest.midiRequests),0);
  await output.selectOption('internal');
  await output.selectOption('both');
  await port.selectOption('trackpad-test');
  assert.equal(await page.evaluate(() => trackpadTest.midiRequests),1,'The inline output selector connects MIDI');
  await vibrato.check();
  for (const playMode of ['fretted','fretless']) {
    await mode.selectOption(playMode);
    await surface.scrollIntoViewIfNeeded();
    const box = await surface.boundingBox();
    const point = (id,x,y) => ({id,x:Math.round(box.x+x*box.width),y:Math.round(box.y+y*box.height)});
    const low = point(1,.19,.66), high = point(2,.78,.81);
    await clear();
    await send('touchStart',[low]);
    await send('touchStart',[low,high]);
    const attacks = await notes();
    assert.equal(attacks.length,2,playMode + ' starts both notes');
    const [chA,chB] = attacks.map(([status]) => status & 15);
    assert.notEqual(chA,chB);
    const pitch = await readout.textContent();
    const maxDepth = packet => (packet[0] & 0xf0) === 0xb0 && packet[1] === 1 && packet[2] > 0;
    assert.ok(!(await page.evaluate(() => trackpadTest.packets)).some(maxDepth),'Both contacts start neutral at different heights');
    await clear();
    const assertCC = async (channel, positive) => {
      await page.waitForFunction(([channel,positive]) => trackpadTest.packets.some(([status,cc,v]) =>
        status === (0xb0|channel) && cc === 1 && (positive ? v > 0 : v === 0)), [channel,positive]);
      const messages = await page.evaluate(() => trackpadTest.packets);
      assert.ok(messages.every(([status,cc]) => status === (0xb0|channel) && cc === 1),
        'A vertical movement only changes CC1 on its own channel');
      assert.equal((await readout.textContent()).replace(/ ∿\d+%/g,''),pitch,'Vertical movement preserves both pitches');
    };
    const raisedA = point(1,.19,.37), raisedB = point(2,.78,.56);
    await send('touchMove',[raisedA,high]);
    await assertCC(chA,true);
    await page.waitForFunction(() => trackpadTest.modulatedVoices() === 1);
    await clear();
    await send('touchMove',[raisedA,raisedB]);
    await assertCC(chB,true);
    await page.waitForFunction(() => trackpadTest.modulatedVoices() === 2);
    await clear();
    await send('touchMove',[low,raisedB]);
    await assertCC(chA,false);
    await page.waitForFunction(() => trackpadTest.modulatedVoices() === 1);
    await clear();
    await send('touchMove',[low,high]);
    await assertCC(chB,false);
    await page.waitForFunction(() => trackpadTest.modulatedVoices() === 0);
    await send('touchEnd',[]);
  }

  // Keep one note held across both checkbox transitions, including movement while disabled.
  await surface.scrollIntoViewIfNeeded();
  const {x,y,width,height} = await surface.boundingBox();
  const finger = heightFraction => ({id:1,x:x+.46*width,y:y+heightFraction*height});
  await clear();
  await send('touchStart',[finger(.82)]);
  const [[attack,note]] = await notes();
  const channel = attack & 15;
  await send('touchMove',[finger(.54)]);
  await page.waitForFunction(() => trackpadTest.modulatedVoices() === 1);
  const toggle = async (at, target) => {
    const box = await target.boundingBox();
    const second = {id:2,x:box.x+box.width/2,y:box.y+box.height/2};
    assert.ok(await target.evaluate((el,p) => el.contains(document.elementFromPoint(p.x,p.y)),second),
      'The checkbox is reachable with the free finger: ' + JSON.stringify(second));
    await send('touchStart',[finger(at),second]);
    await send('touchEnd',[second]);
  };
  const packets = () => page.evaluate(() => trackpadTest.packets);
  await clear();
  await toggle(.54,vibrato);
  assert.equal(await vibrato.isChecked(),false);
  assert.deepEqual(await packets(),[[0xb0|channel,1,0]],'Turning vibrato off resets CC1 while keeping the held note');
  await page.waitForFunction(() => trackpadTest.modulatedVoices() === 0);
  await clear();
  await send('touchMove',[finger(.42)]);
  assert.deepEqual(await packets(),[]);
  await toggle(.42,page.locator('label.trackpad-vibrato-field span'));
  assert.equal(await vibrato.isChecked(),true);
  // This is higher than the original attack but below the newly established neutral point.
  await send('touchMove',[finger(.5)]);
  assert.deepEqual(await packets(),[]);
  assert.equal(await page.evaluate(() => trackpadTest.modulatedVoices()),0);
  await send('touchMove',[finger(.22)]);
  await page.waitForFunction(() => trackpadTest.modulatedVoices() === 1);
  const resumed = await packets();
  assert.ok(resumed.length > 0 && resumed.every(([status,cc,depth]) =>
    status === (0xb0|channel) && cc === 1 && depth > 0));
  assert.equal(await surface.locator('.trackpad-contact').count(),1);
  await send('touchEnd',[]);
  const noteEvents = (await packets()).filter(([status]) => [0x80,0x90].includes(status & 0xf0));
  assert.deepEqual(noteEvents,[[0x80|channel,note,0]],'Lifting the original finger ends the uninterrupted note');

  for (const route of ['midi','internal','both']) {
    await output.selectOption(route);
    await quiet();
    await clear();
    await surface.focus();
    await page.keyboard.down('Space');
    await page.waitForFunction(() => document.querySelector('#trackpad-surface .trackpad-contact'));
    if (route !== 'internal') await page.waitForFunction(() =>
      trackpadTest.packets.some(([status]) => (status & 0xf0) === 0x90));
    if (route !== 'midi') await page.waitForFunction(() => trackpadTest.sounding());
    assert.equal((await notes()).length,route === 'internal' ? 0 : 1);
    assert.equal(await page.evaluate(() => trackpadTest.sounding()),route !== 'midi');
    await page.keyboard.up('Space');
  }

  // Make an actual edit in Drum Pads and play that assignment back on the Trackpad.
  await page.click('button[data-tab=drums]');
  await page.click('#drum-edit');
  await page.fill('#drum-name','Custom bell');
  await page.selectOption('#drum-voice','cowbell');
  await page.fill('#drum-midi','77');
  await page.click('#drum-save');
  await page.click('button[data-tab=trackpad]');
  await mode.selectOption('drums');
  const pads = page.locator('[data-trackpad-drum]');
  assert.equal(await pads.count(),16);
  assert.match(await pads.first().innerText(),/Custom bell/);
  await output.selectOption('both');
  await port.selectOption('drum-test');
  await page.click('#mixer-open');
  assert.equal(await page.inputValue('#route-drums-output'),'drum-test');
  assert.equal(await page.inputValue('#route-trackpad-output'),'trackpad-test');
  await page.click('#mixer-close');
  await pads.first().scrollIntoViewIfNeeded();
  const at = async (index,id) => {
    const b = await pads.nth(index).boundingBox();
    return {id,x:b.x+b.width/2,y:b.y+b.height/2};
  };
  const kick = await at(0,1), snare = await at(1,2);
  await quiet();
  await clear();
  await send('touchStart',[kick]);
  await page.waitForFunction(() => trackpadTest.sounding());
  await send('touchStart',[kick,snare]);
  await send('touchMove',[await at(4,1),snare]);
  await send('touchEnd',[]);
  const hits = await page.evaluate(() =>
    trackpadTest.drumPackets.filter(([status]) => (status & 0xf0) === 0x90));
  assert.deepEqual(hits.map(([status,note]) => [status,note]), [[0x99,77],[0x99,38]]);
  assert.equal((await notes()).length,0,'A drum hit only uses the percussion route');

  const drumKeys = 'asdfghjkzxcvbnm,qwertyuio';
  const drumNotes = () => page.evaluate(() => trackpadTest.drumPackets
    .filter(([status,,velocity]) => status === 0x99 && velocity > 0).map(([,note]) => note));
  const gridButton = size => page.locator('#grid-size-trackpad button[data-size="' + size + '"]');
  const checkGrid = async size => {
    const count = size * size;
    assert.equal(await pads.count(),count);
    const columns = await surface.locator('.trackpad-drum-grid').evaluate(el =>
      getComputedStyle(el).gridTemplateColumns.split(' ').length);
    assert.equal(columns,size);
    assert.deepEqual(await pads.evaluateAll(buttons => buttons.map(el => el.getAttribute('aria-keyshortcuts'))),
      [...drumKeys.slice(0,count).toUpperCase()]);
    assert.match(await pads.first().innerText(),/Custom bell/);
  };
  await checkGrid(4);
  await output.selectOption('midi');
  await gridButton(3).click();
  await checkGrid(3);
  await pads.last().focus();
  await clear();
  for (const key of ['x',',','q','o']) await page.keyboard.press(key);
  assert.deepEqual(await drumNotes(),[],'Shortcuts beyond a 3×3 kit do not trigger hidden drums');
  await page.keyboard.press('z');
  assert.equal((await drumNotes()).length,1);

  await gridButton(5).click();
  await checkGrid(5);
  await page.click('#trackpad-edit-drums');
  await page.selectOption('#drum-slot','24');
  await page.fill('#drum-name','Last bell');
  await page.selectOption('#drum-voice','cowbell');
  await page.fill('#drum-midi','88');
  await page.click('#drum-save');
  assert.match(await pads.last().innerText(),/Last bell/);
  const expected = await pads.locator('small').evaluateAll(labels => labels.map(el => Number(el.textContent.match(/\d+/)[0])));
  assert.equal(expected.at(-1),88);
  await pads.first().focus();
  await clear();
  for (const key of drumKeys) await page.keyboard.press(key);
  assert.deepEqual(await drumNotes(),expected,'All 25 keys trigger their displayed assignments exactly once');
  assert.deepEqual(await notes(),[],'Extra drums stay on the percussion route');

  await pads.last().scrollIntoViewIfNeeded();
  await clear();
  await send('touchStart',[await at(24,1)]);
  assert.equal(await surface.locator('.trackpad-drum.active').count(),1);
  await gridButton(4).evaluate(button => button.click());
  await send('touchEnd',[]);
  await checkGrid(4);
  assert.equal(await surface.locator('.trackpad-drum.active').count(),0);
  assert.equal(await readout.textContent(),'—');
  await pads.first().focus();
  await page.keyboard.press('o');
  assert.deepEqual(await drumNotes(),[88],'A resize during a touch clears the hold without a second hit');
  await gridButton(5).click();
  await checkGrid(5);
  assert.match(await pads.last().innerText(),/Last bell/);
  await page.click('button[data-tab=drums]');
  await page.click('#drum-edit');
  await page.selectOption('#drum-slot','24');
  assert.equal(await page.inputValue('#drum-name'),'Last bell');
  assert.equal(await page.inputValue('#drum-midi'),'88');
  await page.click('#drum-close');
  await page.click('button[data-tab=trackpad]');
  await checkGrid(5);
  await mode.selectOption('fretted');
  assert.equal(await page.locator('#grid-size-trackpad').isVisible(),false);
  assert.equal(await port.inputValue(),'trackpad-test');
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
    await checkExpressionAndKit(page);
    assert.deepEqual(errors,[]);
    console.log('Trackpad passed responsive layout, first-touch audio, fretted slides, independent fretless MIDI bends, single-finger lift, cancel, panic, tab change, keyboard play, restored G3 Nihâvend tuning, per-finger CC1 and local vibrato, live vibrato toggling during a held note, all sound routes, and shared drum assignments.');
  } finally {
    await browser.close();
  }
}

check(process.argv[2]).catch(error => {console.error(error);process.exitCode = 1;});
