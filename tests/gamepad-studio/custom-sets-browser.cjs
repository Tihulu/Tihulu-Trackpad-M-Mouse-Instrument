// SPDX-License-Identifier: AGPL-3.0-or-later
// node tests/gamepad-studio/custom-sets-browser.cjs http://localhost:8000/gamepad-studio/
const assert = require('node:assert/strict');
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

(async()=>{
  const browser = await chromium.launch({executablePath:process.env.CHROME_BIN});
  try {
    const page = await browser.newPage({viewport:{width:375,height:820}});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.setDefaultTimeout(6000);
    await page.addInitScript(()=>{
      window.controllers=Array.from({length:4},(_,index)=>({
        index,id:'Xbox '+index,connected:true,mapping:'standard',buttons:Array(17).fill(0),axes:[0,0,0,0]
      }));
      Object.defineProperty(navigator,'getGamepads',{value:()=>window.controllers});
      window.packets=[];
      const port={id:'out',name:'MIDI receiver',type:'output',state:'connected',send:bytes=>packets.push([...bytes])};
      Object.defineProperty(navigator,'requestMIDIAccess',{value:async()=>({inputs:new Map(),outputs:new Map([['out',port]])})});
    });
    const click=selector=>page.click(selector);
    const player=i=>click('[data-select-player="'+i+'"]');
    const open=async()=>{
      const toggle=page.locator('#gamepad-custom-sets .cs-toggle');
      if(await toggle.getAttribute('aria-expanded')!=='true')await toggle.click();
    };
    const steps=()=>page.locator('.cs-step').allTextContents();
    const buttons=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('tihulu-gamepad-studio-v1')).players[3].buttons);
    const clear=()=>page.evaluate(()=>{packets.length=0;});
    const notes=()=>page.evaluate(()=>packets.filter(([s,n,v])=>(s&240)===144 && v>0).map(([,n])=>n));
    await page.goto(process.argv[2]);
    await page.waitForFunction(()=>document.querySelector('#connection-count')?.textContent.startsWith('4/4'));
    await player(3);await click('#midi-button');await click('[data-output="both"][data-player="3"]');
    await click('.pad-card [data-edit-button="0"]');
    await page.selectOption('#chord-quality','custom');
    await click('#custom-notes-field summary');
    await page.fill('#custom-notes','48, 55, 63');
    await page.fill('#pad-label','My Cm');await click('#save-mapping');
    const original=await buttons();
    assert.deepEqual(original[0].notes,[48,55,63]);
    await open();
    const pads=await page.locator('.cs-pad option').allTextContents();
    assert.equal(pads[0],'A · My Cm');
    assert.ok(pads.some(name=>name.startsWith('↑ · ')));
    await click('#start-button');await click('.cs-record');
    await page.evaluate(()=>{controllers[3].buttons[0]=1;});
    await page.waitForSelector('[data-pad="0"].pressed');
    await page.evaluate(()=>{controllers[3].buttons[0]=0;});
    await page.waitForSelector('[data-pad="0"].pressed',{state:'detached'});
    await page.keyboard.press('s');await click('[data-pad="2"]');await click('.cs-record');
    const recorded=await steps();
    assert.equal(recorded.length,3);
    assert.match(recorded[0],/My Cm/);
    assert.deepEqual(await buttons(),original);
    await player(1);await open();assert.equal((await steps()).length,0);
    await player(3);await open();assert.deepEqual(await steps(),recorded);
    await clear();await click('.cs-play');
    await page.waitForSelector('[data-pad="0"].pressed');
    assert.deepEqual(await notes(),[48,55,63]);
    await click('#panic-button');
    assert.equal(await page.locator('.music-pad.pressed').count(),0);
    await page.selectOption('#pad-preset','notes');
    await page.reload();await click('#midi-button');await open();
    const changed=await buttons();
    assert.equal(changed[0].note,60);
    await clear();await click('.cs-play');
    await page.waitForFunction(()=>packets.some(([s,n,v])=>(s&240)===144 && v>0));
    await click('.cs-stop');
    assert.deepEqual(await notes(),[48,55,63]);
    assert.deepEqual(await buttons(),changed);
    assert.equal(await page.evaluate(()=>packets.filter(([s])=>(s&240)===128).length),3);

    await click('#song-presets');
    await page.selectOption('#song-collection','popular');
    await page.selectOption('#song-choice','radiohead-creep');await click('#song-load');
    await click('.pad-card [data-edit-button="0"]');await page.fill('#pad-label','My G');await click('#save-mapping');
    const song=await buttons();
    await click('#gamepad-set-source');
    assert.deepEqual(await steps(),recorded);
    await page.reload();await page.waitForSelector('.cs-step');
    assert.deepEqual(await steps(),recorded);
    await click('.cs-play');await click('#gamepad-set-source');
    assert.deepEqual(await buttons(),song);
    assert.equal(await page.locator('[data-pad="0"] .pad-label').innerText(),'My G');
    assert.equal(await page.locator('.song-sets').count(),1);
    await click('#language-button');
    assert.equal(await page.locator('#gamepad-set-source').innerText(),'Kendi setlerim');
    await click('#gamepad-set-source');
    await click('.cs-arrange');
    for (const width of [320,375,760,1200]) {
      await page.setViewportSize({width,height:820});
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'overflow at '+width);
    }
    assert.deepEqual(errors,[]);
    console.log('PASS Gamepad custom sets, controller, keyboard, tap, MIDI, recall, assignment isolation, song edits and EN/TR');
  } finally {
    await browser.close();
  }
})().catch(error=>{console.error(error);process.exitCode=1;});
