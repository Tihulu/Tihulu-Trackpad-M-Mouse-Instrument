// SPDX-License-Identifier: AGPL-3.0-or-later
// UI_BROWSER=webkit node tests/shared/meter-browser.cjs http://localhost:8000/
const assert=require('node:assert/strict');
const driver=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const engine=process.env.UI_BROWSER||'chromium';
async function check(browser,base,path){
  const pocket=path==='mobile-studio/',hand=path==='camera/';
  const page=await browser.newPage({isMobile:true,hasTouch:true,viewport:{width:320,height:740}});
  const errors=[];
  page.on('pageerror',e=>{errors.push(e.message);console.warn(path,e.message);});
  page.setDefaultTimeout(9000);
  const meter=page.locator('#meter-preset'),grid=page.locator('.drum-pattern-grid').first();
  const row=grid.locator('.drum-pattern-row').first();
  const select=value=>meter.selectOption(value);
  async function verify(steps,indices){
    assert.equal(await row.locator('button').count(),steps);
    assert.deepEqual(await row.locator('button.drum-accent').allTextContents(),indices.map(String));
    if(pocket)assert.equal(await page.locator('#arp-steps b').count(),steps);
    if(!pocket&&!hand&&await meter.inputValue()!=='custom')assert.equal(await page.locator('.beat-lights i').count(),Number((await meter.inputValue()).split('/')[0]));
  }
  async function show(){
    await meter.waitFor({state:'attached'});
    if(!pocket)await meter.evaluate(el=>el.closest('details').open=true);
    await meter.waitFor();
  }
  try{
    await page.goto(new URL(path,base).href);
    await show();
    assert.equal(await meter.inputValue(),'4/4');
    await verify(16,[1,5,9,13]);
    const initial=await row.locator('button').last().getAttribute('aria-pressed');
    await select('9/8');
    await verify(18,[1,5,9,13]);
    const last=row.locator('button').last();
    const before=await last.getAttribute('aria-pressed');
    await last.tap();
    assert.notEqual(await last.getAttribute('aria-pressed'),before);
    await select('9/8:3+3+3');
    await verify(18,[1,7,13]);
    assert.notEqual(await last.getAttribute('aria-pressed'),before);
    await select('5/4');
    await verify(20,[1,13]);
    await select('custom');
    await page.fill('#meter-numerator','11');
    await page.selectOption('#meter-denominator','16');
    await page.fill('#meter-groups','3+3+2');
    assert.ok(await page.isDisabled('.meter-apply'));
    await verify(20,[1,13]);
    await page.fill('#meter-groups','3+3+2+3');
    assert.ok(await page.locator('.studio-meter').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
    await page.tap('.meter-apply');
    await verify(11,[1,4,7,9]);
    await page.reload();await show();
    assert.equal(await page.inputValue('#meter-groups'),'3+3+2+3');
    await verify(11,[1,4,7,9]);
    await select('9/8');
    assert.notEqual(await last.getAttribute('aria-pressed'),before);
    await select('4/4');
    assert.equal(await last.getAttribute('aria-pressed'),initial);
    if(!hand){
      const record=page.locator('[data-loop-action=record]');
      await record.evaluate(el=>{const section=el.closest('details');if(section)section.open=true;});
      await select('9/8');
      await record.tap();
      await page.waitForSelector('#meter-preset:disabled');
      await page.tap('[data-loop-action=stop]');
      assert.ok(await meter.isEnabled());
    }
    assert.deepEqual(errors,[]);
    console.log('PASS',engine,path,'9/8 groupings, 5/4, custom 11/16 validation, step edits, recall and loop guard');
  } finally {await page.close();}
}
(async()=>{
  const browser=await driver[engine].launch({executablePath:engine==='chromium'?process.env.CHROME_BIN:process.env.WEBKIT_BIN});
  try{
    for(const path of ['mobile-studio/','gamepad-studio/','camera/'])await check(browser,process.argv[2],path);
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
