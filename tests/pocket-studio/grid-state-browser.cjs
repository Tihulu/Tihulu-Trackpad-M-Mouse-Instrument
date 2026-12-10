// SPDX-License-Identifier: AGPL-3.0-or-later
// node tests/pocket-studio/grid-state-browser.cjs http://localhost:8000/mobile-studio/
const assert=require('node:assert/strict');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE || 'playwright');
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_BIN});
  const page=await browser.newPage({viewport:{width:375,height:808},hasTouch:true});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.setDefaultTimeout(4500);
  const click=s=>page.click(s);
  const select=(id,v)=>page.selectOption('#'+id,String(v));
  const tab=part=>click('[data-tab="'+part+'"]');
  const size=async(part,n)=>{
    await click('#grid-size-'+part+' button[data-size="'+n+'"]');
    assert.equal(await page.locator('#pads button.pad').count(),n*n);
  };
  const stored=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('tihulu-pocket-instrument-v1')));
  const labels=()=>page.locator('#pads strong').allTextContents();
  const load=async(family,id)=>{
    await click('#open-pad-library');await select('library-family',family);
    await select('library-item',id);await click('#library-load');
  };
  const save=async name=>{
    await click('#open-pad-library');await page.fill('#library-name',name);await click('#library-save');
    const id=await page.inputValue('#library-item');await click('#library-close');return id;
  };
  try{
    await page.goto(process.argv[2]);
    await page.waitForSelector('body[data-pocket-ready]');
    assert.equal((await labels()).length,16);
    await size('chords',5);
    await click('#pad-edit');
    assert.equal(await page.locator('#pad-slot option').count(),25);
    await select('pad-slot',24);await select('pad-sound','felt-piano');
    await page.fill('#pad-name','Pad 25');await click('#pad-save');
    assert.equal((await labels())[24],'Pad 25');
    // Replacing a grid must also retire a latched owner.
    await click('#latch');await page.tap('#pads [data-chord="24"]');
    assert.equal(await page.locator('#pads .active').count(),1);
    await size('chords',3);await click('#latch');
    await page.keyboard.down('o');
    assert.equal(await page.locator('#pads .active').count(),0);
    assert.equal(await page.textContent('#note-readout'),'—');
    await page.keyboard.up('o');
    await click('#pad-edit');assert.equal(await page.locator('#pad-slot option').count(),9);
    await click('#pad-editor-close');
    const saved=await save('Compact chord test');
    await tab('drums');assert.equal((await labels()).length,16);
    await size('drums',5);await load('kits','frame');
    assert.equal((await labels()).length,25);
    await click('#drum-edit');assert.equal(await page.locator('#drum-slot option').count(),25);
    await select('drum-slot',24);await page.fill('#drum-name','D25');await page.fill('#drum-midi','112');await click('#drum-save');
    await size('drums',3);await click('#drum-edit');
    assert.equal(await page.locator('#drum-slot option').count(),9);await click('#drum-close');
    const drums=await save('Compact kit');await size('drums',4);
    await page.reload();await page.waitForSelector('body[data-pocket-ready]');
    assert.equal((await labels()).length,9);
    assert.deepEqual((await stored()).gridSizes,{chords:3,drums:4});
    await size('chords',5);assert.equal((await labels())[24],'Pad 25');
    await load('mine',saved);assert.equal((await labels())[24],'Pad 25');
    await page.keyboard.down('o');assert.equal(await page.textContent('#note-readout'),'Pad 25');
    await page.keyboard.up('o');assert.equal(await page.locator('#pads .active').count(),0);
    await tab('drums');assert.equal((await labels()).length,16);
    await size('drums',5);assert.equal((await labels())[24],'D25');
    await load('kits','house');await load('mine',drums);
    assert.equal((await labels())[24],'D25');assert.equal((await stored()).drums[24].note,112);
    await click('#drum-edit');await select('drum-slot',24);await click('#drum-reset');
    assert.notEqual((await labels())[24],'D25');
    await tab('chords');await size('chords',3);await load('all','daft-punk-veridis-quo');
    const expected=start=>Array.from({length:9},(_,i)=>['Dm','G','Am','F','Am/E'][(i+start)%5]);
    assert.deepEqual(await labels(),expected(0));
    assert.equal(await page.locator('.ss-set').count(),7);
    await click('.ss-next');assert.deepEqual(await labels(),expected(9));
    await click('#pad-edit');await select('pad-slot',7);await page.fill('#pad-name','Edited 17');await click('#pad-save');
    await click('.ss-edit summary');await page.check('.ss-loop');await page.check('.ss-follow');
    await click('.ss-chord[data-step="0"]');
    await page.selectOption('.ss-symbol','0');await page.fill('.ss-beats','0.5');await click('.ss-replace');
    await click('.ss-play');await page.waitForSelector('#pads .active');
    await size('chords',5);assert.equal(await page.locator('#pads .active').count(),0);
    assert.equal(await page.getAttribute('.song-sets','data-playing'),'false');
    assert.equal(await page.locator('.ss-set').count(),3);
    assert.equal((await labels())[9],'Dm');assert.equal((await labels())[16],'Edited 17');
    assert.ok(await page.isChecked('.ss-loop'));assert.ok(await page.isChecked('.ss-follow'));
    await size('chords',3);
    assert.equal(await page.getAttribute('.song-sets','data-page'),'1');
    assert.equal((await labels())[7],'Edited 17');
    await page.reload();await page.waitForSelector('#pads .pad');
    assert.equal((await labels())[7],'Edited 17');
    assert.deepEqual(errors,[]);
    console.log('PASS Pocket tap, latch, hidden keys, 25th chord and drum, named saves, reload and song set resizing');
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
