// Run with the Pages directory served locally: node pitch-check-browser.cjs http://localhost:8000/
const assert = require('node:assert/strict');
const {chromium} = require('playwright');

(async () => {
  const base = new URL(process.argv[2]);
  const browser = await chromium.launch({executablePath:process.env.CHROME_BIN});
  try {
    const page = await browser.newPage();
    // Test the public module in a browser with a MIDI port that records bytes.
    const fixture = new URL('./shared/test-pitch-check', base).href;
    await page.route(fixture, req => req.fulfill({contentType:'text/html', body:'<div id="test"></div>'}));
    await page.goto(fixture);
    await page.clock.install();
    await page.evaluate(async () => {
      const {mountPitchCheck} = await import('./pitch-check.js');
      const port = {id:'logic', name:'Logic Pro Virtual In', send:b=>window.messages.push(b)};
      Object.assign(window, {messages:[], destination:{port,channel:2,range:12}, lang:'en', busy:false});
      window.check = mountPitchCheck(document.querySelector('#test'), {
        route:()=>window.destination, language:()=>window.lang, before:()=>!window.busy,
      });
    });
    const click = () => page.getByRole('button').evaluate(b=>b.click());
    const bytes = () => page.evaluate(()=>window.messages);
    await click();
    await page.clock.runFor(3100);
    assert.deepEqual(await bytes(), [[225,0,64],[145,69,92],[129,69,0],[225,17,66],[145,69,92],[129,69,0],[225,0,64]]);
    await page.evaluate(()=>{window.messages=[];window.destination={...window.destination,channel:1,range:2};window.lang='tr';window.check.refresh();});
    assert.equal(await page.getByRole('button').textContent(),'Logic’te akordu test et');
    await click();
    await page.clock.runFor(1700);
    assert.deepEqual((await bytes()).slice(-2),[[224,102,76],[144,69,92]]);
    // A changed output must release the original note and restore its bend.
    await page.evaluate(()=>{window.destination=null;window.check.refresh();});
    assert.deepEqual((await bytes()).slice(-2),[[128,69,0],[224,0,64]]);
    const length=(await bytes()).length;
    await page.clock.runFor(2500);
    await click();
    assert.equal((await bytes()).length,length);
    assert.match(await page.getByRole('status').textContent(),/MIDI çıkışı seç/);
    await page.evaluate(()=>{
      window.destination={port:{send:b=>window.messages.push(b)},channel:1,range:2};
      window.busy=true;
    });
    await click();
    assert.equal((await bytes()).length,length);
    await page.evaluate(()=>{window.busy=false;});
    await click();
    await click();
    assert.deepEqual((await bytes()).slice(-1),[[128,69,0]]);
    console.log('Passed reference and +40-cent MIDI tones, route cancellation, stop, busy device and EN/TR labels.');
  } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1;});
