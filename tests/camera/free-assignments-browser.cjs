// SPDX-License-Identifier: AGPL-3.0-or-later
// Serve docs, then pass the URL to the Hand Studio directory.
const assert=require('node:assert/strict');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE || 'playwright');
async function check(url){
  const browser=await chromium.launch({executablePath:process.env.CHROME_BIN});
  try{
    const page=await browser.newPage({viewport:{width:390,height:850}});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.setDefaultTimeout(6000);
    const select=(id,value)=>page.selectOption('#'+id,value);
    const value=id=>page.inputValue('#'+id);
    const edit=async(target,kind,text)=>{
      await select('freeTarget',target);
      if(await page.isEnabled('#freeKind'))await select('freeKind',kind);
      await page.fill('#freeValue',text);
      await page.click('#freeApply');
      assert.equal(await value('freeValue'),'');
      assert.equal(await page.isEnabled('#freeReset'),true);
      return page.innerText('#freeCurrent');
    };
    await page.goto(url);
    await page.click('#freeAssignments summary');
    assert.match(await edit('note-0','notes','G7'),/G7/);
    await page.fill('#freeValue','C4 E4');
    assert.equal(await page.isEnabled('#freeApply'),false);
    await select('layout','chord');
    assert.match(await edit('chord-0','chord','F#m7'),/F♯4 · A4 · C♯5 · E5/);
    await select('layout','fingerChords');
    await select('scaleFamily','World');
    await select('scaleGroup','Levant / Arabic');
    await select('scale','ar.jins-sikah');
    const expected=await edit('finger-4','notes','Bb2 E3-20 G#3+25');
    assert.match(expected,/B♭2 · E3 -20¢ · A♭3 \+25¢/);
    await select('scaleGroup','Turkish / Anatolian');
    await select('scale','tr.furkans-ney');
    await select('root','76');
    await page.reload();
    assert.equal(await value('layout'),'fingerChords');
    await page.click('#freeAssignments summary');
    await select('freeTarget','finger-4');
    assert.equal(await page.innerText('#freeCurrent'),expected);
    await page.click('#freeReset');
    assert.equal(await page.isDisabled('#freeReset'),true);
    await select('layout','chord');
    assert.match(await page.innerText('#freeCurrent'),/F♯4 · A4 · C♯5 · E5/);
    await select('layout','note');
    assert.match(await page.innerText('#freeCurrent'),/G7/);
    await page.click('#cameraLanguage');
    assert.match(await page.innerText('#freeAssignments summary'),/Serbest nota/);
    assert.ok(await page.locator('#freeAssignments').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
    assert.deepEqual(errors,[]);
    console.log('PASS independent notes and chords, finite references, scale/root changes, reload and reset at 390 px');
  }finally{await browser.close();}
}
check(process.argv[2]).catch(e=>{console.error(e);process.exitCode=1;});
