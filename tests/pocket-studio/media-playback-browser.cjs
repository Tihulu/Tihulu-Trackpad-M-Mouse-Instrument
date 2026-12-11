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
  Object.defineProperty(navigator, 'audioSession', {value:initial===null?undefined:{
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
    const mix=async(page,on)=>{
      await page.tap('#mixer-open');
      await page.setChecked('#mix-with-music',on);
      await page.tap('#mixer-close');
    };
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

    const music=await open('auto');
    assert.equal(await music.isChecked('#mix-with-music'),false);
    await mix(music,true);
    assert.deepEqual(await music.evaluate(()=>outputLog),[],'Saving the preference should not start audio');
    await music.reload();
    await music.waitForSelector('#trackpad-surface');
    assert.equal(await music.isChecked('#mix-with-music'),true);
    assert.deepEqual(await music.evaluate(()=>outputLog),[],'Restoring the preference should not claim audio');
    await music.tap('#lang');
    await music.tap('#mixer-open');
    assert.equal(await music.textContent('[data-t="mixWithMusic"]'),'Müzikle birlikte çal');
    assert.match(await music.textContent('#mix-with-music-info'),/sessiz mod/);
    await music.uncheck('#mix-rhythm-follow');
    assert.equal(await music.isChecked('#mix-with-music'),true,'Drum settings must not alter mixing');
    await music.tap('#mixer-close');
    await music.tap('#trackpad-surface');
    await music.waitForSelector('#audio-start.playing');
    assert.deepEqual(await music.evaluate(()=>outputLog),['ambient','context']);
    await mix(music,false);
    assert.equal(await music.evaluate(()=>navigator.audioSession.type),'playback');
    await mix(music,true);
    await music.tap('#trackpad-surface');
    assert.deepEqual(await music.evaluate(()=>outputLog),['ambient','context','playback','ambient']);
    await music.evaluate(()=>resetCategory('play-and-record'));
    await mix(music,false);
    await mix(music,true);
    await music.tap('#trackpad-surface');
    assert.equal(await music.evaluate(()=>navigator.audioSession.type),'play-and-record');
    await music.evaluate(()=>{resetCategory('auto');window.denyPlayback=true;});
    await music.tap('#trackpad-surface');
    assert.equal(await music.evaluate(()=>outputContext.state),'running');
    await music.close();

    const unsupported=await open(null);
    await unsupported.tap('#mixer-open');
    assert.equal(await unsupported.isDisabled('#mix-with-music'),true);
    assert.match(await unsupported.textContent('#mix-with-music-info'),/browser/i);
    await unsupported.tap('#mixer-close');
    await unsupported.tap('#trackpad-surface');
    await unsupported.waitForSelector('#audio-start.playing');
    assert.deepEqual(await unsupported.evaluate(()=>outputLog),['context']);
    await unsupported.close();

    const midi=await open('auto');
    await midi.selectOption('#trackpad-output-mode','midi');
    await midi.tap('#trackpad-surface');
    await midi.waitForSelector('#audio-start.playing');
    await mix(midi,true);
    assert.deepEqual(await midi.evaluate(()=>outputLog),['context'],'MIDI alone must not claim media playback');
    await midi.selectOption('#trackpad-output-mode','both');
    await midi.tap('#trackpad-surface');
    assert.deepEqual(await midi.evaluate(()=>outputLog),['context','ambient']);
    assert.deepEqual(errors,[]);
    console.log('PASS Pocket media session, mixing preference, resume, recording, denied and unsupported sessions, MIDI and mixed output.',engine);
  } finally {
    await browser.close();
  }
})().catch(error=>{console.error(error);process.exitCode=1;});
