// SPDX-License-Identifier: AGPL-3.0-or-later
// Run with docs/ served locally: node touchbar-browser.cjs http://localhost:8000/mac-studio/
const assert=require('node:assert/strict');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_BIN||undefined});
  try{
    const page=await browser.newPage({viewport:{width:1260,height:900}});
    const errors=[];page.on('pageerror',e=>errors.push(String(e)));
    await page.addInitScript(()=>{
      const commands=[],port={id:'one',name:'Virtual monitor'},emit=detail=>window.dispatchEvent(new CustomEvent('macstudio-native',{detail}));
      let active=false;
      window.webkit={messageHandlers:{macStudio:{postMessage(m){
        commands.push(m);if(m.type==='start')active=true;if(m.type==='stop')active=false;
        if(['status','start','stop'].includes(m.type))queueMicrotask(()=>{
          emit({type:'ports',inputs:[],outputs:[port]});emit({type:'devices',touchBar:true,haptics:true,musicalHaptics:true});
          emit({type:'capture',active});
        });
      }}}};window.barProbe={commands,emit};
    });
    await page.goto(process.argv[2]||'http://localhost:8080/mac-studio/');
    await page.waitForSelector('body[data-studio-ready=true]');
    await page.click('#bridge-connect');await page.click('#start-audio');await page.click('[data-device=touchbar]');
    assert.equal(await page.locator('.touchbar-key').count(),8);
    await page.click('[data-tb-page=profiles]');
    await page.selectOption('#output-mode','both');await page.selectOption('#midi-port','one');
    if(await page.isChecked('#route-tuned'))await page.uncheck('#route-tuned');
    const clear=()=>page.evaluate(()=>barProbe.commands.length=0);
    const midi=bytes=>page.waitForFunction(bytes=>barProbe.commands.some(m=>m.type==='midi'&&String(m.bytes)===String(bytes)),bytes);
    const packet=(id,i,down,x,y=.8,width=150,extra={})=>page.evaluate(e=>barProbe.emit(e),{type:'touchbar',owner:id,index:i,down,value:x,y,width,...extra});
    const details=async(s)=>{const d=page.locator('.tb-details').filter({has:page.getByText(s,{exact:true})}).first();if(!await d.evaluate(e=>e.open))await d.locator('summary').click();return d;};
    await page.selectOption('#tb-layout','piano');
    assert.equal(await page.locator('[data-zone=keys] .tb-note').count(),8);
    await clear();await packet('finger1',0,true,.04);await midi([144,60,100]);
    await packet('finger2',0,true,.40,.1);await midi([144,63,100]);
    await packet('finger1',0,false,.04);await midi([128,60,0]);await packet('finger2',0,false,.4,.1);await midi([128,63,0]);
    await clear();await packet('same-a',0,true,.04);await packet('same-b',0,true,.04);await midi([144,60,100]);
    await packet('same-a',0,false,.04);
    assert.equal(await page.evaluate(()=>barProbe.commands.filter(m=>m.type==='midi'&&m.bytes.join()==='144,60,100').length),1);
    assert.equal(await page.evaluate(()=>barProbe.commands.some(m=>m.type==='midi'&&m.bytes.join()==='128,60,0')),false);
    await packet('same-b',0,false,.04);await midi([128,60,0]);
    await clear();await packet('s',1,true,.1);await midi([176,64,127]);await packet('s',1,false,.92);
    await packet('a',0,true,.04);await packet('a',0,false,.04);await midi([144,60,100]);
    assert.equal(await page.evaluate(()=>barProbe.commands.some(m=>m.type==='midi'&&m.bytes.join()==='128,60,0')),false);
    await packet('s2',1,true,.45);await midi([176,64,0]);await midi([128,60,0]);await packet('s2',1,false,.45);
    await clear();await packet('cancel',1,true,.2);await packet('cancel',1,false,.99,2,150,{cancelled:true});
    assert.equal(await page.locator('[data-zone=sustain]').getAttribute('aria-pressed'),'false');
    await packet('outside',1,true,.1);await packet('outside',1,false,.99,.5,160,{inside:false});
    assert.equal(await page.locator('[data-zone=sustain]').getAttribute('aria-pressed'),'false');
    await page.selectOption('#tb-layout','keyboard');assert.equal(await page.locator('.tb-zone').count(),6);
    await page.getByRole('button',{name:'Return to saved playing layout'}).click();assert.equal(await page.locator('#tb-layout').inputValue(),'piano');
    await page.selectOption('#tb-layout','helper');await clear();await packet('expression',3,true,.3);await midi([176,11,38]);
    await packet('expression',3,false,.75);await midi([176,11,95]);
    await packet('bend',1,true,1);await midi([224,127,127]);await packet('bend',1,false,.8);await midi([224,0,64]);
    await page.selectOption('#tb-layout','chords');await clear();
    const first=page.locator('[data-zone=chords] [data-cell="0"]');await first.focus();await page.keyboard.down('Space');
    for(const n of [60,64,67])await midi([144,n,100]);await page.keyboard.up('Space');for(const n of [60,64,67])await midi([128,n,0]);
    const zone=await details('Zones & playing settings');await zone.getByLabel('Profile channel').selectOption('4');
    await zone.getByLabel('Musical output').selectOption('motor');await clear();
    await packet('motor',0,true,.04);
    await page.waitForFunction(()=>barProbe.commands.some(m=>m.type==='hapticTone'&&m.notes.join()==='60'&&m.gain===1));
    assert.equal(await page.evaluate(()=>barProbe.commands.some(m=>m.type==='midi'&&(m.bytes[0]&240)===144)),false);
    await packet('motor',0,false,.04);await page.waitForFunction(()=>barProbe.commands.some(m=>m.type==='hapticTone'&&m.notes.length===0));
    await zone.getByLabel('Musical output').selectOption('mix');
    const os=await details('Saved Touch Bar profiles');await os.getByLabel('Profile name').fill('Live keys');await os.getByRole('button',{name:'Save profile'}).click();
    await page.selectOption('#tb-layout','fretless');await clear();
    await packet('r',0,true,.75);await midi([147,60,100]);await midi([227,0,96]);await packet('r',0,false,.99);await midi([131,60,0]);await midi([227,0,64]);
    await os.getByRole('button',{name:'Load',exact:true}).click();assert.equal(await page.locator('#tb-layout').inputValue(),'chords');
    const bank=page.locator('.tb-details').filter({has:page.getByText(/^Synth controls ·/)});
    await bank.locator('summary').click();await bank.getByLabel('Preset',{exact:true}).selectOption('71');await bank.getByLabel('Neutral',{exact:true}).fill('43');await bank.getByRole('button',{name:'Add control'}).click();
    assert.equal(await page.locator('[data-zone=cc71]').count(),1);await clear();
    await packet('cc',2,true,1);await midi([179,71,127]);await packet('cc',2,false,.85);await midi([179,71,108]);
    await page.waitForFunction(()=>barProbe.commands.some(m=>m.type==='touchbarState'&&Math.abs(m.positions[2]-.85)<.001));
    await page.keyboard.press('Escape');await midi([179,71,43]);
    // A changed output releases the original destination, and after reload both profile and CC bank survive.
    await page.reload();await page.click('[data-device=touchbar]');assert.equal(await page.locator('[data-zone=cc71]').count(),1);
    await page.selectOption('#tb-layout','piano');
    for(const w of [320,390,768,1440]){
      await page.setViewportSize({width:w,height:850});
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'overflow at '+w);
      assert.ok((await page.locator('[data-zone=keys]').boundingBox()).width>=230);
    }
    await page.click('#lang');assert.equal(await page.getByRole('button',{name:'Piyano ve denetimler'}).isVisible(),true);
    assert.match(await page.locator('[data-zone=keys] [data-cell="0"]').textContent(),/^Do4/);
    await page.click('[data-tb-page=slots]');assert.equal(await page.locator('#tb-custom-slots').isVisible(),true);
    assert.deepEqual(errors,[]);console.log('Touch Bar — native and screen keys, chord voicings, slide lock, cancellation, strips, fixed channel, synth CC neutral, profile recall and responsive layout passed.');
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
