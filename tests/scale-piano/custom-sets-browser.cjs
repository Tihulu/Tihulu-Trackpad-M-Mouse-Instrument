// SPDX-License-Identifier: AGPL-3.0-or-later
// node tests/scale-piano/custom-sets-browser.cjs http://localhost:8000/scale-piano/
const assert=require('node:assert/strict');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_BIN});
  try{
    const page=await browser.newPage({viewport:{width:375,height:820},hasTouch:true});
    page.setDefaultTimeout(6000);
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.addInitScript(()=>{
      const input={id:'in',state:'connected',name:'Keyboard'};
      const bends=new Map();
      window.playKey=(n,v=95)=>input.onmidimessage({data:[0x90,n,v]});
      window.sounding=new Map();
      const output={id:'out',state:'connected',name:'Receiver',send([status,a,b]){
        const ch=status&15;
        switch(status&240){
          case 224:bends.set(ch,(a+128*b-8192)*12/8192);break;
          case 144:sounding.set(ch,a+(bends.get(ch)||0));break;
          case 128:sounding.delete(ch);break;
          case 176:if(a===120||a===123)sounding.delete(ch);break;
        }
      }};
      Object.defineProperty(navigator,'requestMIDIAccess',{value:async()=>({
        inputs:new Map([[input.id,input]]),outputs:new Map([[output.id,output]])})});
    });
    const click=s=>page.click(s);
    const open=async()=>{
      const toggle=page.locator('#pianoCustomSets .cs-toggle');
      if(await toggle.getAttribute('aria-expanded')!=='true')await toggle.click();
    };
    const pitches=()=>page.evaluate(()=>[...sounding.values()].sort((a,b)=>a-b));
    await page.goto(process.argv[2]);
    await open();
    await page.selectOption('#chordInstrument','kaval');
    await click('#connect');await page.selectOption('#mode','midi');
    await page.selectOption('#output','out');await page.selectOption('#input','in');
    await click('.cs-record');
    await page.evaluate(()=>{playKey(62);playKey(55);playKey(59);playKey(55,0);playKey(62,0);playKey(59,0);});
    assert.equal(await page.locator('.cs-step').count(),1);
    await page.locator('[data-note="55"]').tap();
    await click('.cs-record');
    assert.equal(await page.locator('.cs-step').count(),2);
    await page.check('.cs-loop');
    await page.check('#sustain');
    await page.evaluate(()=>playKey(64));
    await click('.cs-play');
    const notes=await pitches();
    assert.deepEqual(notes.map(Math.round),[55,59,62,64]);
    assert.ok(Math.abs(notes[1]-(55+17*12/53))<.002,'Rast third retains its cents');
    await click('.cs-stop');
    assert.deepEqual((await pitches()).map(Math.round),[64]);
    await page.evaluate(()=>playKey(64,0));
    await page.uncheck('#sustain');
    await click('.cs-play');await click('#panic');
    assert.deepEqual(await pitches(),[]);
    await click('.cs-play');
    await click('#openSongs');await page.selectOption('#songChoice','radiohead-creep');
    await click('#loadSong');assert.ok(await page.locator('#pianoCustom').isHidden());
    assert.deepEqual(await pitches(),[]);
    await click('#clearSong');await open();
    assert.equal(await page.locator('.cs-step').count(),2);
    await click('#lang');
    await page.reload();await open();
    assert.equal(await page.locator('.cs-step').count(),2);
    assert.equal(await page.locator('.cs-loop').isChecked(),true);
    assert.equal(await page.inputValue('#chordInstrument'),'kaval');
    assert.equal(await page.getAttribute('.cs-record','aria-pressed'),'false');
    if(await page.getAttribute('.cs-arrange','aria-expanded')!=='true')await click('.cs-arrange');
    await page.fill('.cs-bpm','92');
    await page.fill('.cs-beats','3.5');
    await click('.cs-add');
    assert.equal(await page.locator('.cs-step').count(),3);
    assert.match(await page.locator('.cs-step').last().textContent(),/3\.5 vuruş/);
    assert.equal(await page.inputValue('.cs-bpm'),'92');
    for(const width of [320,375,960]){
      await page.setViewportSize({width,height:810});
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'width '+width);
    }
    assert.deepEqual(errors,[]);
    console.log('PASS Scale Piano custom sets · tuned MIDI, touch, held notes, pedal, panic, preset return, reload, scale chords, TR.');
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
