// SPDX-License-Identifier: AGPL-3.0-or-later
// node tests/pocket-studio/pad-layout-browser.cjs http://localhost:8000/mobile-studio/
const assert=require('node:assert/strict');
const {chromium}=require('playwright');

async function check(url) {
  const browser=await chromium.launch({executablePath:process.env.CHROME_BIN});
  try {
    const page=await browser.newPage({viewport:{width:393,height:852},hasTouch:true});
    await page.goto(url);
    await page.evaluate(async()=>{
      const {DRUM_KITS}=await import('./pad-library.js');
      const kit=DRUM_KITS.find(k=>k.id==='jazz-ride');
      const bank=structuredClone(kit.bank);
      bank[1].name='A very long alternate ride bell';
      const activeBank={scale:'major',tonic:60,voicing:'stack',pads:{0:{notes:[60,64,67],name:'Very long custom chord name'}}};
      const profile={drums:bank,activeBank,loadedBanks:{drums:{name:'Jazz · ride and cross-stick'},chords:{name:'Long custom chord bank'}}};
      localStorage.setItem('tihulu-pocket-instrument-v1',JSON.stringify({...profile,secondPads:profile}));
    });
    await page.reload();await page.click('#audio-start');await page.evaluate(()=>document.fonts.ready);
    const boxes=selector=>page.locator(selector).evaluateAll(els=>els.map(el=>{
      const b=el.getBoundingClientRect();return [b.x+scrollX,b.y+scrollY,b.width,b.height].map(v=>Math.round(v*8)/8);
    }));
    for(const width of [320,375,390,393,430,768,1024]){
      await page.setViewportSize({width,height:852});
      for(const tab of ['drums','chords']){
        await page.click('[data-tab="'+tab+'"]');
        const grid='#pads .pad', pads=page.locator(grid), before=await boxes(grid);
        assert.equal(before.length,16);
        for (let i=0;i<16;i++) {
          const pad=pads.nth(i);
          if(await pad.isDisabled())continue;
          await pad.focus();await page.keyboard.down('Enter');
          assert.notEqual(await page.locator('#note-readout').textContent(),'—');
          assert.deepEqual(await boxes(grid),before,width+'px '+tab+' pad '+i+' held');
          await page.keyboard.up('Enter');
          assert.deepEqual(await boxes(grid),before,width+'px '+tab+' pad '+i+' released');
        }
      }
    }
    await page.click('#table-toggle');await page.locator('.table-layout summary').click();
    for(const part of ['air','helper'])await page.uncheck('[data-table-visible="'+part+'"]');
    for(const part of ['chords2','drums2'])await page.check('[data-table-visible="'+part+'"]');
    await page.locator('.table-layout summary').click();
    const all='.table-seat:not([hidden]) .pad', panels=['chords','drums','chords2','drums2'];
    for(const width of [375,768,1024]){
      await page.setViewportSize({width,height:932});
      const before=await boxes(all);assert.equal(before.length,64);
      for(const part of panels){
        const target=page.locator('#table-'+part+'-pads .pad').nth(1);
        await target.focus();await page.keyboard.down('Enter');
        assert.deepEqual(await boxes(all),before,'four panels at '+width+' with active '+part);
        await page.keyboard.up('Enter');
      }
    }
    console.log('All 16 standalone chord and drum pad rectangles stayed fixed through press/release at 320, 375, 390, 393, 430, 768 and 1024 CSS px. Four 16-pad Tabletop panels stayed fixed at 375, 768 and 1024 px.');
  }finally{await browser.close();}
}
check(process.argv[2]).catch(error=>{console.error(error);process.exitCode=1;});
