// SPDX-License-Identifier: AGPL-3.0-or-later
// CHROME_BIN=... node tests/pocket-studio/note-range-browser.cjs http://localhost:8000/mobile-studio/
const assert=require('node:assert/strict');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE || 'playwright');

async function check(url) {
  const browser=await chromium.launch({executablePath:process.env.CHROME_BIN});
  try {
    const page=await browser.newPage({viewport:{width:1100,height:850}}),errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    await page.addInitScript(()=>{
      const packets=[];
      const output=Object.assign(new EventTarget(),{id:'range-test',name:'Range test',type:'output',state:'connected',open:async()=>{},send:bytes=>packets.push([...bytes])});
      Object.defineProperty(navigator,'requestMIDIAccess',{value:async()=>Object.assign(new EventTarget(),{inputs:new Map(),outputs:new Map([['range-test',output]])})});
      window.rangePackets=packets;
    });
    await page.goto(url.replace(/#.*$/,'')+'#trackpad');
    const low=page.locator('#trackpad-note-low'),high=page.locator('#trackpad-note-high');
    const surface=page.locator('#trackpad-surface'),mode=page.locator('#trackpad-mode');
    await low.waitFor();
    assert.equal(await low.inputValue(),'60');assert.equal(await high.inputValue(),'72');
    await high.selectOption('84');
    assert.equal(await surface.getAttribute('aria-valuemax'),'84');
    assert.equal(await page.locator('#trackpad-octave').isDisabled(),true);
    await page.locator('#trackpad-output-mode').selectOption('both');
    await page.locator('#trackpad-output-port').selectOption('range-test');
    await mode.selectOption('fretless');
    await surface.scrollIntoViewIfNeeded();
    const box=await surface.boundingBox();
    await page.mouse.move(box.x+box.width*.2,box.y+box.height*.55);
    await page.mouse.down();
    await page.waitForFunction(()=>rangePackets.some(([status])=>(status&240)===144));
    assert.equal(await page.locator('.trackpad-contact').count(),1);
    const attacks=await page.evaluate(()=>rangePackets.filter(([status])=>(status&240)===144));
    await page.evaluate(()=>{
      const select=document.querySelector('#trackpad-note-high');
      select.value='72';select.dispatchEvent(new Event('change',{bubbles:true}));
    });
    assert.equal(await page.locator('.trackpad-contact').count(),0,'Range editing releases held pointers.');
    const offs=await page.evaluate(()=>rangePackets.filter(([status])=>(status&240)===128));
    for(const [status,note] of attacks)assert.ok(offs.some(([off,key])=>off===(status-16)&&key===note),'Original MIDI destination receives its note-off.');
    await page.mouse.up();
    await page.locator('#trackpad-range-reset').click();
    assert.equal(await low.inputValue(),'60');assert.equal(await high.inputValue(),'72');
    assert.equal(await page.locator('#trackpad-octave').isDisabled(),false);
    await page.locator('#trackpad-root').selectOption('7');
    await page.locator('#trackpad-octave').selectOption('3');
    await page.locator('#trackpad-scale').selectOption('tr.rast');
    await low.selectOption('50');await high.selectOption('80');
    await page.reload();
    assert.equal(await low.inputValue(),'50');assert.equal(await high.inputValue(),'80');
    assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem('tihulu-pocket-instrument-v1')).noteRanges.trackpad),{low:50,high:80});
    await mode.selectOption('drums');
    assert.equal(await low.isVisible(),false);assert.equal(await high.isVisible(),false);
    assert.equal(await page.locator('.trackpad-drum').count(),16);
    await mode.selectOption('fretted');
    await page.locator('#trackpad-range-reset').click();
    await page.locator('#trackpad-root').selectOption('0');
    await page.locator('#trackpad-octave').selectOption('4');
    await page.locator('#trackpad-scale').selectOption('ar.jins-sikah');
    await low.selectOption('70');await high.selectOption('80');
    assert.equal(await surface.getAttribute('aria-disabled'),'true');
    assert.match(await surface.textContent(),/No notes from the selected scale/);
    await surface.focus();await page.keyboard.press('Space');
    assert.equal(await page.locator('.trackpad-contact').count(),0);
    await page.locator('#trackpad-range-reset').click();
    assert.equal(await surface.getAttribute('aria-disabled'),'false');
    assert.equal(await page.locator('.trackpad-guide').count(),3);
    const panel=page.locator('#pocket-midi-panel');
    await panel.evaluate(el=>{el.open=true;});
    await page.locator('#panel-part').selectOption('trackpad');
    assert.equal(await page.locator('#panel-lowest').inputValue(),'60');
    assert.equal(await page.locator('#panel-highest').inputValue(),'72');
    await page.locator('#panel-lowest').selectOption('48');
    await page.locator('#panel-highest').selectOption('84');
    assert.equal(await low.inputValue(),'48');assert.equal(await high.inputValue(),'84');
    await page.locator('#panel-reset-range').click();
    assert.equal(await low.inputValue(),'60');assert.equal(await high.inputValue(),'72');
    assert.equal(errors.length,0,errors.join('\n'));
    console.log('Pocket Trackpad note ranges: endpoint mapping, held MIDI cleanup, persistence, drums, finite scales and panel synchronization passed.');
  } finally {await browser.close();}
}
check(process.argv[2]).catch(error=>{console.error(error);process.exitCode=1;});
