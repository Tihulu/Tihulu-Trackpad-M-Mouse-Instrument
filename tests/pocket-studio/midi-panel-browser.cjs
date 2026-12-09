// SPDX-License-Identifier: AGPL-3.0-or-later
// node tests/pocket-studio/midi-panel-browser.cjs http://localhost:8000/mobile-studio/
const assert = require('node:assert/strict');
const {chromium} = require('playwright');

async function check(url) {
  const browser = await chromium.launch({executablePath:process.env.CHROME_BIN});
  try {
    const page = await browser.newPage({viewport:{width:390,height:844},hasTouch:true});
    const errors = [];
    page.on('pageerror',error=>errors.push(String(error)));
    await page.addInitScript(()=>{
      window.packets=[];
      const port={id:'panel-test',name:'Panel test',state:'connected',send:bytes=>window.packets.push([...bytes])};
      Object.defineProperty(navigator,'requestMIDIAccess',{value:async()=>({inputs:new Map(),outputs:new Map([[port.id,port]])})});
      localStorage.setItem('tihulu-pocket-mixer-v1',JSON.stringify({routes:{chords:{mode:'both',output:port.id,channel:3},bass:{mode:'midi',output:port.id,channel:7}}}));
    });
    await page.goto(url+'#midi-panel');
    await page.waitForSelector('body[data-pocket-ready="true"]');
    assert.equal(await page.locator('#pocket-midi-panel').evaluate(el=>el.open),true);
    await page.locator('#midi-connect').evaluate(el=>el.click());
    await page.waitForFunction(()=>document.querySelector('#panel-route').textContent.includes('Panel test'));
    await page.click('#audio-start');
    const pedal=page.locator('#panel-sustain');
    await pedal.scrollIntoViewIfNeeded();
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth),true);
    const box=await pedal.boundingBox(), x=box.x+12, y=box.y+box.height/2;
    const pedalValues=()=>page.evaluate(()=>window.packets.filter(([s,c])=>s===178 && c===64).map(b=>b[2]));
    const moveDown=async()=>{await page.mouse.move(x,y); await page.mouse.down();};
    await moveDown(); await page.mouse.up();
    assert.deepEqual(await pedalValues(),[127,0]);
    await moveDown(); await page.mouse.move(x+55,y); await page.mouse.up();
    assert.equal(await page.textContent('#panel-state'),'Locked');
    assert.deepEqual(await pedalValues(),[127,0,127]);
    await pedal.click();
    assert.equal((await pedalValues()).at(-1),0);
    await pedal.hover(); await page.mouse.wheel(0,100);
    await page.waitForFunction(()=>document.querySelector('#panel-state').textContent==='Locked');
    await page.click('#panel-lock');
    await pedal.focus(); await page.keyboard.down('Space');
    assert.equal((await pedalValues()).at(-1),127);
    await page.keyboard.up('Space');
    assert.equal((await pedalValues()).at(-1),0);
    const cdp=await page.context().newCDPSession(page);
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
    await cdp.send('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]});
    assert.equal(await page.textContent('#panel-state'),'Off');
    assert.equal((await pedalValues()).at(-1),0);
    await page.selectOption('#panel-part','bass');
    await page.locator('#panel-pitch').focus();
    await page.keyboard.down('End');
    assert.deepEqual(await page.evaluate(()=>window.packets.at(-1)),[230,127,127]);
    await page.keyboard.up('End');
    assert.deepEqual(await page.evaluate(()=>window.packets.at(-1)),[230,0,64]);
    await page.selectOption('#panel-group','tone');
    await page.locator('#panel-brightness').fill('32');
    assert.deepEqual(await page.evaluate(()=>window.packets.at(-1)),[182,74,32]);
    await page.selectOption('#panel-group','custom');
    await page.selectOption('#panel-cc','102');
    await page.locator('#panel-cc-102').fill('93');
    assert.deepEqual(await page.evaluate(()=>window.packets.at(-1)),[182,102,93]);
    await page.click('#panel-lock'); await page.click('#panic');
    assert.equal(await page.textContent('#panel-state'),'Off');
    assert.deepEqual(errors,[]);
    console.log('Pocket MIDI panel passed mobile layout, hold, slide, wheel, keyboard, touch cancel, channel routing, 14-bit spring, custom CC and Panic.');
  } finally {await browser.close();}
}
check(process.argv[2]).catch(error=>{console.error(error); process.exitCode=1;});
