// SPDX-License-Identifier: AGPL-3.0-or-later
// node tests/pocket-studio/grid-layout-browser.cjs http://localhost:8000/mobile-studio/
const assert=require('node:assert/strict');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE || 'playwright');

async function check(url) {
  const browser=await chromium.launch({executablePath:process.env.CHROME_BIN});
  try {
    const page=await browser.newPage({hasTouch:true,viewport:{width:320,height:680}});
    page.setDefaultTimeout(7000);
    const errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    const cdp=await page.context().newCDPSession(page);
    await page.goto(url);
    await page.click('#audio-start');
    await page.evaluate(()=>document.fonts.ready);
    const tab=name=>page.click('[data-tab="'+name+'"]');
    async function choose(part,size) {
      const picker=page.locator('#grid-size-'+part);
      await picker.locator('[data-size="'+size+'"]').tap();
      assert.equal(await picker.locator('[aria-pressed="true"]').getAttribute('data-size'),String(size));
      assert.ok(await picker.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
    }
    async function grid(selector,side,minimum=44) {
      const view=await page.locator(selector).evaluate(el=>{
        const pads=[...el.children];
        const fits=pad=>{
          const box=pad.getBoundingClientRect();
          return pad.scrollWidth<=pad.clientWidth+1 && pad.scrollHeight<=pad.clientHeight+1 &&
            [...pad.children].every(label=>{
              const text=label.getBoundingClientRect();
              return !text.width || (text.left>=box.left-1 && text.right<=box.right+1 &&
                text.top>=box.top-1 && text.bottom<=box.bottom+1);
            });
        };
        return {
          width:innerWidth,overflow:document.documentElement.scrollWidth-innerWidth,
          count:pads.length,cols:new Set(pads.map(p=>p.offsetLeft)).size,
          rows:new Set(pads.map(p=>p.offsetTop)).size,
          clipped:pads.filter(p=>!fits(p)).map(p=>p.textContent),
          w:Math.min(...pads.map(p=>p.offsetWidth)),h:Math.min(...pads.map(p=>p.offsetHeight))
        };
      });
      const context=selector+' '+side+'×'+side+' '+JSON.stringify(view);
      assert.equal(view.count,side*side,context);
      assert.equal(view.cols,side,context);
      assert.equal(view.rows,side,context);
      assert.deepEqual(view.clipped,[],context);
      assert.ok(view.overflow<=1 && view.w>=minimum && view.h>=minimum,context);
      return view;
    }
    // Use rendered coordinates inside the seat so that a rotated Tabletop
    // player sees the very same layout as the standalone drum grid.
    async function bottomRow(selector,expected=['kick','snare','closedhat','openhat']) {
      const row=await page.locator(selector).evaluate(el=>{
        const pads=[...el.children], bottom=Math.max(...pads.map(p=>p.offsetTop));
        return pads.filter(p=>p.offsetTop===bottom).sort((a,b)=>a.offsetLeft-b.offsetLeft)
          .map(p=>[p.dataset.drum,p.getAttribute('aria-keyshortcuts')]);
      });
      assert.deepEqual(row.slice(0,4),expected.slice(0,row.length).map((voice,i)=>[voice,'ASDF'[i]]));
    }
    async function hold(selector) {
      const target=page.locator(selector+' .pad:not(:disabled)').last();
      await target.scrollIntoViewIfNeeded();
      const boxes=()=>page.locator(selector+' .pad').evaluateAll(pads=>pads.map(el=>{
        const b=el.getBoundingClientRect();return [b.x+scrollX,b.y+scrollY,b.width,b.height];
      }));
      const before=await boxes(), b=await target.boundingBox();
      await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{id:1,x:b.x+b.width/2,y:b.y+b.height/2}]});
      assert.equal(await target.getAttribute('aria-pressed'),'true');
      if (selector==='#pads') assert.notEqual(await page.textContent('#note-readout'),'—');
      assert.deepEqual(await boxes(),before,'No movement as the note readout changes');
      await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
      assert.equal(await target.getAttribute('aria-pressed'),'false');
      assert.deepEqual(await boxes(),before,'No movement on release');
    }

    await grid('#pads',4);
    for (const width of [320,390,691,768,1024,1440]) {
      await page.setViewportSize({width,height:860});
      for (const part of ['chords','drums']) {
        await tab(part);
        assert.equal(await page.locator('.pad-size-picker:visible').count(),1);
        let prior=null;
        for (const side of [3,4,5]) {
          await choose(part,side);
          const next=await grid('#pads',side);
          if(part==='drums')await bottomRow('#pads');
          if (prior) assert.ok(next.w<prior.w && next.h<prior.h,part+' '+width+'px '+side+'×'+side);
          prior=next;
          if(width===320 || width===1024) await hold('#pads');
        }
      }
    }
    await page.selectOption('#drum-tone','deep808');
    await bottomRow('#pads',['subkick','snare','closedhat','openhat']);
    await page.click('#drum-edit');
    await page.selectOption('#drum-voice','gong');
    await page.fill('#drum-midi','82');
    await page.click('#drum-save');
    await page.selectOption('#drum-tone','anatolian');
    await bottomRow('#pads',['gong','darbukatek','darbukaka','tambourine']);
    await page.click('#drum-edit');await page.click('#drum-reset');
    await bottomRow('#pads',['darbukadum','darbukatek','darbukaka','tambourine']);
    await page.selectOption('#drum-tone','studio');
    await bottomRow('#pads');
    await page.setViewportSize({width:320,height:680});
    await page.click('#lang');
    await choose('drums',5);
    await tab('chords');await choose('chords',3);
    await tab('drums');await grid('#pads',5);
    await page.reload();await page.evaluate(()=>document.fonts.ready);
    await tab('chords');await grid('#pads',3);
    await tab('drums');await grid('#pads',5);
    await page.click('#table-toggle');await page.click('#table-setup');
    await choose('chords',5);await choose('drums',3);
    await page.selectOption('#table-bank-group','1');
    await choose('chords',4);await choose('drums',5);
    await page.click('#table-setup');
    await page.click('.table-layout summary');
    for(const part of ['air','helper'])await page.uncheck('[data-table-visible="'+part+'"]');
    for(const part of ['chords2','drums2'])await page.check('[data-table-visible="'+part+'"]');
    await page.selectOption('[data-table-angle="chords"]','90');
    await page.selectOption('[data-table-angle="drums"]','270');
    await page.click('.table-layout summary');
    for(const [width,height] of [[320,568],[568,320],[768,1024],[1024,768]]) {
      await page.setViewportSize({width,height});
      for(const [part,side] of Object.entries({chords:5,drums:3,chords2:4,drums2:5})){
        const selector='#table-'+part+'-pads';
        await grid(selector,side,width===320 ? 44 : 28);
        if(part.startsWith('drums'))await bottomRow(selector);
        if (width===768) await hold(selector);
      }
    }
    assert.deepEqual(errors,[]);
    console.log('Independent chord/drum grids, all three pad sizes, touch/readout stability, restored preferences and rotated Tabletop seats passed.');
  } finally {await browser.close();}
}
check(process.argv[2]).catch(error=>{console.error(error);process.exitCode=1;});
