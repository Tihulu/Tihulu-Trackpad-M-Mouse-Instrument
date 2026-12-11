// SPDX-License-Identifier: AGPL-3.0-or-later
// UI_BROWSER=chromium node tests/pocket-studio/scale-studio-browser.cjs http://localhost:8000/mobile-studio/
const assert = require('node:assert/strict');
const driver = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const engine = process.env.UI_BROWSER || 'chromium';

async function check(url) {
  const browser = await driver[engine].launch({
    executablePath:engine === 'chromium' ? process.env.CHROME_BIN : process.env.WEBKIT_BIN,
  });
  try {
    const page = await browser.newPage({viewport:{width:360,height:780},isMobile:true,hasTouch:true});
    page.setDefaultTimeout(8000);
    const errors = [];
    page.on('pageerror',error => errors.push(error.message));
    await page.addInitScript(()=>{
      window.messages=[];
      const port=Object.assign(new EventTarget(),{
        id:'tuner-test',name:'Tuning test',state:'connected',type:'output',
        async open(){},send(bytes){window.messages.push(Array.from(bytes));},
      });
      Object.defineProperty(navigator,'requestMIDIAccess',{value:async()=>Object.assign(new EventTarget(),{
        inputs:new Map(),outputs:new Map([[port.id,port]]),
      })});
    });
    await page.goto(url.split('#')[0]+'#trackpad');
    const tap = selector => page.locator(selector).tap();
    const state = () => page.evaluate(()=>JSON.parse(localStorage.getItem('tihulu-pocket-instrument-v1')));
    const result = id => page.locator('#scale-results button[data-scale="'+id+'"]');
    const degree = '#tune-degrees button[data-degree="1"]', key = 'tr.ussak@7';
    const cents = async () => Number((await page.inputValue('#tune-cents')).replace(',','.'));
    const near = (actual,expected,tolerance=.011) =>
      assert.ok(Math.abs(actual-expected)<tolerance,actual+' should be close to '+expected);
    const surface = page.locator('#trackpad-surface');
    const checkPitch = async (index,expected) => {
      await surface.focus();
      await page.keyboard.press('Home');
      for(let i=0;i<index;i++) await page.keyboard.press('ArrowRight');
      near(Number(await surface.getAttribute('aria-valuenow')),expected,.0002);
    };
    const chooseUssak = async () => {
      await page.fill('#scale-search','ussak');
      await result('tr.ussak').tap();
      await page.selectOption('#tune-root','7');
      await tap(degree);
      near(await cents(),8*1200/53-200);
    };

    await page.waitForSelector('body[data-pocket-ready]');
    await tap('#lang');
    await tap('#trackpad-find-scale');
    await page.uncheck('#scale-micro-only');
    await page.fill('#scale-search','rast');
    await result('gr.rast-ascending').waitFor();
    await page.check('#scale-micro-only');
    assert.ok(await result('gr.rast-ascending').isHidden());
    assert.ok(await result('tr.rast').isVisible());
    await page.locator('#scale-results .scale-audition').first().tap();
    assert.equal(await page.locator('.scale-audition[aria-pressed=true]').count(),1);
    await chooseUssak();
    assert.equal(await page.locator('.scale-audition[aria-pressed=true]').count(),0);
    assert.ok(await page.locator('#scale-studio').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
    const raised = 9*1200/53-200;
    await tap('#tune-plus-comma');
    near(await cents(),raised);
    await tap('#tune-reset');
    near(await cents(),8*1200/53-200);
    await tap('#tune-plus-comma');
    await tap('#tune-play');
    await tap('#tune-apply');
    await page.reload();
    await surface.waitFor();
    assert.equal(await page.inputValue('#trackpad-scale'),'tr.ussak');
    assert.equal(await page.inputValue('#trackpad-root'),'7');
    await checkPitch(1,69+raised/100);

    await tap('#trackpad-tune-scale');
    await tap(degree);
    near(await cents(),raised);
    await page.fill('#tune-cents','100');
    assert.ok(await page.isDisabled('#tune-apply'),'The edited second degree would overtake the third');
    await page.fill('#tune-cents','13,25');
    await tap('#tune-sign');
    near(await cents(),-13.25);
    assert.ok(await page.isEnabled('#tune-apply'));
    await tap('#tune-cancel');
    near((await state()).trackpad.tunings[key][1],raised);

    // The same scale and root in the chord bank must start at catalog tuning.
    await tap('[data-tab="chords"]');
    await tap('#chords-find-scale');
    await chooseUssak();
    await page.fill('#tune-cents','-24.5');
    await tap('#tune-apply');
    near((await state()).tunings[key][1],-24.5);
    near((await state()).trackpad.tunings[key][1],raised);
    await tap('[data-tab="trackpad"]');
    await tap('#trackpad-tune-scale');
    await tap('#tune-reset-all');
    await tap('#tune-apply');
    assert.equal((await state()).trackpad.tunings?.[key]?.[1],undefined);
    await checkPitch(1,67+8*12/53);

    await page.selectOption('#trackpad-scale','classical.Major');
    await tap('#trackpad-extras summary');
    await tap('button[data-extra-note="3"]');
    await tap('#trackpad-tune-scale');
    await tap('#tune-degrees [data-extra="3"]');
    await page.fill('#tune-cents','-20.5');
    await tap('#tune-apply');
    await page.reload();
    await surface.waitFor();
    const saved = await state();
    near(saved.trackpad.extraCentsByScale['classical.Major@7'][3],-20.5);
    near(saved.tunings[key][1],-24.5);
    await checkPitch(5,74.795);
    await page.selectOption('#trackpad-output-mode','both');
    await page.selectOption('#trackpad-output-port','tuner-test');
    await tap('#mixer-open');
    await page.check('#tuned-trackpad');
    await tap('#mixer-close');
    await page.evaluate(()=>window.messages.length=0);
    await tap('#trackpad-tune-scale');
    await tap('#tune-degrees [data-extra="3"]');
    await tap('#tune-play');
    await tap('#tune-cancel');
    assert.ok(!await page.evaluate(()=>window.messages.some(([status])=>(status&240)===144)),'Preview stays local');
    await checkPitch(5,74.795);
    await page.keyboard.down('Space');
    await page.keyboard.up('Space');
    const messages=await page.evaluate(()=>window.messages);
    const attack=messages.findIndex(([s,n,v])=>(s&240)===144 && n===75 && v);
    assert.ok(attack>=0,'Played E-flat 5');
    const channel=messages[attack][0]&15;
    const [,lsb,msb]=messages.slice(0,attack).findLast(([s])=>s===(224|channel));
    near((msb*128+lsb-8192)*200/8192,-20.5,.02);
    assert.ok(messages.some(([s,n])=>s===(128|channel) && n===75));

    // Keep the same contact across a 53-division Nihâvend run and its return.
    // Each fret must use the same MIDI key and cents in both directions.
    await page.selectOption('#trackpad-scale','tr.nihavend-song53');
    const glide=page.locator('#trackpad-glide');
    assert.equal(await glide.inputValue(),'auto');
    assert.equal(await glide.getAttribute('data-ms'),'36');
    await checkPitch(1,67+9*12/53);
    await page.evaluate(()=>window.messages.length=0);
    await page.keyboard.down('Space');
    await page.keyboard.press('ArrowRight');
    await page.waitForFunction(ch=>window.messages.some(([s,a,b])=>s===(224|ch) && a+128*b-8192===3864),channel);
    await page.keyboard.up('Space');
    const connected=await page.evaluate(()=>window.messages);
    assert.equal(connected.filter(([s])=>s===(144|channel)).length,1);
    const bends=connected.filter(([s])=>s===(224|channel)).map(([,a,b])=>a+128*b-8192);
    assert.equal(bends.shift(),155);
    assert.equal(bends.shift(),155,'Mark the start of the glide at the held tuning');
    assert.equal(bends.pop(),0);
    assert.ok(bends.length>1 && bends.every((v,i)=>v>(bends[i-1]??155)));
    assert.equal(bends.at(-1),3864);
    await glide.selectOption('0');
    await checkPitch(0,67);
    await page.evaluate(()=>window.messages.length=0);
    await page.keyboard.down('Space');
    for(const direction of ['Right','Right','Right','Right','Right','Left','Right','Right','Left'])
      await page.keyboard.press('Arrow'+direction);
    await page.keyboard.up('Space');
    const slide=await page.evaluate(()=>window.messages);
    const played=[],released=[];
    let bend=0;
    for(const [status,a,b] of slide){
      if(status===(224|channel))bend=(b*128+a-8192)/4096;
      if(status===(144|channel) && b)played.push({key:a,pitch:a+bend});
      if(status===(128|channel))released.push(a);
    }
    const keys=[67,69,70,72,73,74,73,74,75,74];
    assert.deepEqual(played.map(event=>event.key),keys);
    assert.deepEqual(released,keys);
    const steps=[0,9,13,22,26,31,26,31,35,31];
    played.forEach(({pitch},i)=>near(pitch,67+steps[i]*12/53,.00025));
    assert.equal(bend,0);
    await page.reload();
    await surface.waitFor();
    assert.equal(await glide.inputValue(),'0');
    await page.selectOption('#trackpad-mode','fretless');
    assert.equal(await glide.isVisible(),false);
    assert.deepEqual(errors,[]);
    console.log('PASS Pocket mobile World search, Uşşak comma edits, separate pad tuning and extra E♭.',engine);
  } finally {
    await browser.close();
  }
}
check(process.argv[2]).catch(error=>{console.error(error);process.exitCode=1;});
