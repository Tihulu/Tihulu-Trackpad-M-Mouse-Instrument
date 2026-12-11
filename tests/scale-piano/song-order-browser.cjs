// SPDX-License-Identifier: AGPL-3.0-or-later
// node tests/scale-piano/song-order-browser.cjs http://localhost:8000/scale-piano/
const assert=require('node:assert/strict');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_BIN});
  try {
    const page=await browser.newPage({hasTouch:true,viewport:{width:375,height:810}});
    const errors=[];
    page.setDefaultTimeout(5000);
    page.on('pageerror',e=>errors.push(e.message));
    await page.addInitScript(()=>{
      window.events=[];
      window.held=new Set();
      const port={id:'test',name:'Test MIDI',state:'connected',send(bytes){
        const [status,note,velocity]=bytes;
        events.push([...bytes]);
        const key=(status&15)+'.'+note;
        if((status&240)===144 && velocity)held.add(key);
        if((status&240)===128 || ((status&240)===144 && !velocity))held.delete(key);
      }};
      Object.defineProperty(navigator,'requestMIDIAccess',{value:async()=>({
        inputs:new Map(),outputs:new Map([[port.id,port]])})});
    });
    const click=s=>page.click(s);
    const load=async id=>{
      await click('#openSongs');await page.selectOption('#songChoice',id);await click('#loadSong');
      assert.equal(await page.getAttribute('#songPalette','aria-pressed'),'true');
      assert.equal(await page.locator('#songPads button').count(),5);
      assert.equal(await page.locator('.song-sets').count(),0);
    };
    const labels=()=>page.locator('#songPads strong').allTextContents();
    const notes=()=>page.evaluate(()=>events.filter(m=>(m[0]&240)===144 && m[2]>0).map(m=>m[1]));
    const quiet=async()=>{
      assert.deepEqual(await page.evaluate(()=>Array.from(held)),[]);
      assert.equal(await page.locator('#songPads .active').count(),0);
    };
    const play=async()=>{
      await click('.ss-play');
      await page.waitForSelector('#songPads .active');
      assert.ok(await page.evaluate(()=>held.size>0));
    };
    await page.goto(process.argv[2]);
    await click('#connect');await page.selectOption('#output','test');
    await page.selectOption('#mode','midi');await page.selectOption('#midiTuning','poly');
    await load('repertoire-tr.saba');
    await page.evaluate(()=>events.length=0);
    await page.focus('[data-song-chord="1"]');await page.keyboard.down('Space');
    assert.deepEqual(await notes(),[60]);
    assert.deepEqual(await page.locator('#keys .active').evaluateAll(keys=>keys.map(k=>k.dataset.note)),['59']);
    assert.match(await page.textContent('#noteDisplay'),/B3 → C4\s+−5[.,]66/);
    await page.keyboard.up('Space');await quiet();
    await load('daft-punk-veridis-quo');
    await click('#songOrder');
    assert.deepEqual(await labels(),['Dm','G','Am','F','Am/E']);
    assert.equal(await page.locator('#pianoSets .ss-set').count(),12);
    assert.ok(await page.locator('.ss-reference').isVisible());
    const dm=[50,57,62,65], amOverE=[40,52,57,60];
    const sounding=()=>page.evaluate(()=>Array.from(held).map(k=>+k.split('.')[1]).sort((a,b)=>a-b));
    await page.evaluate(()=>events.length=0);
    await page.locator('[data-song-chord="0"]').tap();
    assert.deepEqual(await notes(),dm);await quiet();
    await page.evaluate(()=>events.length=0);
    await page.locator('[data-song-chord="4"]').tap();
    assert.deepEqual(await notes(),amOverE);await quiet();
    // Am/E carries the upper A minor notes through the turnaround.
    // The next downbeat must leave only the four D minor voices sounding.
    await page.evaluate(()=>events.length=0);
    await play();
    await page.waitForSelector('[data-song-chord="4"].active',{timeout:12500});
    assert.deepEqual(await sounding(),amOverE);
    await page.waitForSelector('.song-sets[data-page="1"]');
    assert.deepEqual(await sounding(),dm);
    await click('.ss-stop');await quiet();
    await click('.ss-prev');await click('.ss-next');assert.equal(await page.getAttribute('.song-sets','data-page'),'1');
    await click('#lang');assert.equal(await page.textContent('#songOrder'),'Şarkı sırası');
    assert.equal(await page.getAttribute('.song-sets','data-page'),'1');
    await click('.ss-edit summary');await page.waitForSelector('.ss-editor');
    for(const width of [320,375,740,1190]){
      await page.setViewportSize({width,height:815});
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'width '+width);
    }
    await click('.ss-edit summary');
    await play();await click('#songPalette');await quiet();
    assert.equal(await page.locator('.song-sets').count(),0);
    await load('kimseye-etmem-sikayet');
    const original=await labels();
    await click('#songOrder');
    assert.deepEqual(await labels(),['G3','D4','C♯4','D4','E♭4']);
    await page.evaluate(()=>events.length=0);
    await page.focus('[data-song-chord="2"]');await page.keyboard.down('Space');
    assert.deepEqual(await notes(),[61]);
    assert.match(await page.textContent('#noteDisplay'),/−11[.,]321/);
    assert.ok(await page.evaluate(()=>events.some(([s,l,h])=>(s&240)===224 && h*128+l<8192)));
    await click('.ss-next');await quiet();await page.keyboard.up('Space');
    await click('.ss-prev');await play();await click('.ss-stop');await quiet();
    await play();await click('#panic');await quiet();
    assert.equal(await page.getAttribute('.song-sets','data-playing'),'false');
    await click('#songPalette');assert.deepEqual(await labels(),original);
    await click('#songOrder');await play();await click('#clearSong');await quiet();
    assert.equal(await page.locator('.song-sets').count(),0);
    await page.waitForTimeout(950);await quiet();
    assert.deepEqual(errors,[]);
    console.log('PASS Scale Piano · five original pads, ordered sets, Am/E to Dm, cents, MIDI release, panic, navigation, TR and responsive editing.');
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
