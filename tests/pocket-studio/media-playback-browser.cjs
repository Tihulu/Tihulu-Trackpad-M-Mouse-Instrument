// SPDX-License-Identifier: AGPL-3.0-or-later
// Run against /mobile-studio/ with UI_BROWSER=chromium or webkit.
const assert = require('node:assert/strict');
const driver = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const engine = process.env.UI_BROWSER || 'chromium';

// Desktop engines have no physical ringer switch. Observe session requests
// and their ordering while still running the real Web Audio graph.
function probe(initial) {
  const log = window.outputLog = [];
  let category = initial;
  Object.defineProperty(navigator, 'audioSession', {value:{
    get type() { return category; },
    set type(value) {
      log.push(value);
      if (window.denyPlayback) throw new DOMException('Read-only', 'NotAllowedError');
      category=value;
    }
  }});
  window.resetCategory = value => { category=value; };
  const Context = window.AudioContext;
  window.AudioContext = class extends Context {
    constructor(options) {
      super(options);
      window.outputContext=this;
      log.push('context');
    }
  };
}

(async () => {
  const browser=await driver[engine].launch({executablePath:engine==='chromium'?process.env.CHROME_BIN:process.env.WEBKIT_BIN});
  try {
    const errors=[];
    const open=async type=>{
      const page=await browser.newPage({isMobile:true,hasTouch:true,viewport:{width:393,height:852}});
      page.on('pageerror',e=>errors.push(e.message));
      await page.addInitScript(probe,type);
      await page.goto(process.argv[2]+'#trackpad');
      await page.locator('#trackpad-surface').waitFor();
      assert.deepEqual(await page.evaluate(()=>outputLog),[],'Opening Trackpad must not claim audio');
      return page;
    };
    const page=await open('auto');
    const surface=page.locator('#trackpad-surface');
    await surface.tap();
    await page.waitForSelector('#audio-start.playing');
    assert.deepEqual(await page.evaluate(()=>outputLog),['playback','context']);
    await surface.tap();
    assert.deepEqual(await page.evaluate(()=>outputLog),['playback','context'],'No category churn on each note');
    await page.evaluate(async()=>{await outputContext.suspend();resetCategory('ambient');});
    await surface.tap();
    await page.waitForFunction(()=>outputContext.state==='running');
    assert.deepEqual(await page.evaluate(()=>outputLog),['playback','context','playback']);
    await page.evaluate(()=>resetCategory('play-and-record'));
    await surface.tap();
    assert.equal(await page.evaluate(()=>navigator.audioSession.type),'play-and-record');
    await page.evaluate(()=>{resetCategory('auto');window.denyPlayback=true;});
    await surface.tap();
    assert.equal(await page.evaluate(()=>outputContext.state),'running');
    // Model a pending start that Safari only allows on touchend. The
    // second resume must unlock the same context, not issue another note.
    await page.evaluate(async()=>{
      await outputContext.suspend();
      const resume=outputContext.resume.bind(outputContext);
      let release;
      window.retries=0;
      outputContext.resume=()=>{
        if (++window.retries===1) return new Promise(resolve=>{release=resolve;});
        return resume().then(release);
      };
    });
    await surface.tap();
    await page.waitForFunction(()=>outputContext.state==='running');
    assert.equal(await page.evaluate(()=>window.retries),2);
    assert.equal(await page.textContent('#note-readout'),'—');
    await page.close();

    const midi=await open('auto');
    await midi.selectOption('#trackpad-output-mode','midi');
    await midi.tap('#trackpad-surface');
    await midi.waitForSelector('#audio-start.playing');
    assert.deepEqual(await midi.evaluate(()=>outputLog),['context'],'MIDI alone must not claim media playback');
    await midi.selectOption('#trackpad-output-mode','both');
    await midi.tap('#trackpad-surface');
    assert.deepEqual(await midi.evaluate(()=>outputLog),['context','playback']);
    assert.deepEqual(errors,[]);
    console.log('PASS Pocket media session, resume, recording, denied session, MIDI and mixed output.',engine);
  } finally {
    await browser.close();
  }
})().catch(error=>{console.error(error);process.exitCode=1;});
