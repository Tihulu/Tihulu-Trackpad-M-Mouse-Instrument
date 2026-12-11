// SPDX-License-Identifier: AGPL-3.0-or-later
// UI_BROWSER=webkit node tests/pocket-studio/pad-micro-browser.cjs http://localhost:8000/mobile-studio/
const assert=require('node:assert/strict');
const driver=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const engine=process.env.UI_BROWSER||'chromium';

(async()=>{
  const browser=await driver[engine].launch({executablePath:engine==='chromium'?process.env.CHROME_BIN:process.env.WEBKIT_BIN});
  try {
    const page=await browser.newPage({viewport:{width:320,height:740},isMobile:true,hasTouch:true});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.setDefaultTimeout(7000);
    await page.addInitScript(()=>{
      const connect=AudioNode.prototype.connect, meters=[];
      AudioNode.prototype.connect=function(destination,...args){
        if(destination instanceof AudioDestinationNode){
          const meter=this.context.createAnalyser();
          meter.fftSize=512;connect.call(this,meter);meters.push(meter);
        }
        return connect.call(this,destination,...args);
      };
      window.previewHeard=()=>meters.some(meter=>{
        const samples=new Float32Array(meter.fftSize);
        meter.getFloatTimeDomainData(samples);
        return samples.some(x=>Math.abs(x)>.0001);
      });
    });
    await page.goto(process.argv[2]);
    await page.waitForSelector('body[data-pocket-ready]');
    await page.tap('#lang');
    await page.selectOption('#scale-family','world');
    await page.selectOption('#scale-tradition','Turkish / Anatolian');
    await page.selectOption('#scale','tr.rast');
    const edit=async()=>{
      await page.tap('#pad-edit');
      await page.selectOption('#pad-slot','3');
    };
    await edit();
    const rows=page.locator('#voice-rows .voice-row'), first=rows.first();
    const tune=first.locator('.voice-tune'), note=first.locator('select'), cents=first.locator('input');
    const tools=first.locator('.voice-tools'), steps=tools.locator('[data-cent-step]');
    const restore=tools.getByText('Geri al',{exact:true});
    assert.equal(await tune.textContent(),'Akort');
    await rows.nth(1).locator('.voice-tune').tap();
    await tune.tap();
    assert.equal(await page.locator('.voice-tools:visible').count(),1);
    assert.ok(await tools.isVisible());
    assert.ok(await page.locator('#pad-editor').evaluate(el=>el.scrollWidth<=el.clientWidth));
    assert.equal(await cents.inputValue(),'-1.89');
    for(let i=0;i<3;i++)await steps.last().tap();
    assert.equal(await note.inputValue(),'66');
    assert.equal(await cents.inputValue(),'-33.96');
    await steps.first().tap();
    assert.equal(await note.inputValue(),'65');
    assert.equal(await cents.inputValue(),'43.4');
    await tools.getByText('0¢',{exact:true}).tap();
    assert.equal(await cents.inputValue(),'0');
    await steps.nth(1).tap();
    assert.equal(await cents.inputValue(),'-1');
    await steps.nth(2).tap();
    assert.equal(await cents.inputValue(),'0');
    for(const [bound,indices] of [['0',[0,1]],['127',[2,3]]]){
      await note.selectOption(bound);
      for(const index of indices)assert.ok(await steps.nth(index).isDisabled());
    }
    await cents.fill('1');
    assert.ok(await page.isDisabled('#pad-save'));
    assert.ok(await tools.locator('.voice-listen').isDisabled());
    await restore.tap();
    assert.equal(await note.inputValue(),'65');
    assert.equal(await cents.inputValue(),'-1.89');
    await steps.last().tap();
    assert.equal(await cents.inputValue(),'20.75');
    await page.selectOption('#pad-sound','felt-piano');
    await tools.locator('.voice-listen').tap();
    await page.waitForFunction(()=>window.previewHeard());
    await page.tap('#pad-save');
    await page.reload();
    await edit();
    assert.equal(await cents.inputValue(),'20.75');
    const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('tihulu-pocket-instrument-v1')).customBanks['tr.rast@0'][3]);
    // Rast degrees 4, 6 and 8 are 22, 40 and 53 commas above C. Only the first voice moved.
    assert.ok(Math.abs(saved.notes[0]-(60+23*12/53))<1e-10);
    assert.deepEqual(saved.notes.slice(1),[60+40*12/53,72]);
    assert.equal(saved.sound,'felt-piano');
    await page.selectOption('#pad-recipe','single');
    assert.ok(await first.locator('.voice-remove').isDisabled());
    assert.ok(await tune.isEnabled());
    assert.deepEqual(errors,[]);
    console.log('PASS Pocket pad tuning on '+engine+': exact Rast voices, comma and cent steps, MIDI bounds, restore, preview and recall.');
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
