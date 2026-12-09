// SPDX-License-Identifier: AGPL-3.0-or-later
// Browser contract checks use a fake native host; they do not simulate macOS audio or MIDI hardware.
const assert=require('node:assert/strict');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');

async function check(url) {
  const browser=await chromium.launch({executablePath:process.env.CHROME_BIN});
  try {
    const page=await browser.newPage({viewport:{width:1000,height:850}}),errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    await page.addInitScript(()=>{
      window.nativeRequests=[];
      window.nativeState={language:'en',storageKey:'tihulu-native-scale-panel',port:'Native test',profile:null,
        routes:[{id:'keyboard',label:'Scale Piano',channel:1,mode:'internal',available:true,
          actions:['pitch','sustain','volume','expression','pan'],range:JSON.parse(localStorage.getItem('mock-native-range')||'null'),
          defaultRange:{low:0,high:127},rangeAvailable:true}]};
      window.webkit={messageHandlers:{nativePanel:{postMessage:async message=>{
        if(message==='snapshot')return structuredClone(window.nativeState);
        window.nativeRequests.push(structuredClone(message));
        if(message.type==='range') {
          window.nativeState.routes[0].range=message.range;
          localStorage.setItem('mock-native-range',JSON.stringify(message.range));
        }
        return true;
      }}}};
    });
    await page.goto(url);
    const pitch=page.locator('#panel-pitch');await pitch.waitFor();
    assert.deepEqual(await page.evaluate(()=>nativeRequests),[],'Mounting never activates output.');
    assert.equal(await page.locator('#panel-pitch-mode').inputValue(),'spring');
    assert.equal(await page.locator('#panel-brightness').isDisabled(),true,'Unsupported local DSP stays disabled.');
    await pitch.focus();await page.keyboard.down('ArrowRight');
    await page.waitForFunction(()=>nativeRequests.some(message=>message.type==='control'&&message.bytes[0]===224&&!message.release));
    await page.keyboard.up('ArrowRight');
    await page.waitForFunction(()=>nativeRequests.some(message=>message.type==='control'&&message.bytes[0]===224&&message.release));
    assert.equal(await pitch.inputValue(),'0');
    await page.locator('#panel-pitch-mode').selectOption('keep');
    await pitch.focus();await page.keyboard.press('ArrowRight');
    assert.equal(await pitch.inputValue(),'1');
    await page.locator('#panel-reset-pitch').click();
    assert.equal(await pitch.inputValue(),'0');
    await page.locator('#panel-lowest').selectOption('60');
    await page.locator('#panel-highest').selectOption('72');
    await page.waitForFunction(()=>nativeState.routes[0].range?.high===72);
    assert.deepEqual(await page.evaluate(()=>nativeState.routes[0].range),{low:60,high:72});
    const rangeRequests=await page.evaluate(()=>nativeRequests.filter(m=>m.type==='range').length);
    await page.locator('#panel-lowest').selectOption('84');
    assert.equal(await page.locator('#panel-lowest').getAttribute('aria-invalid'),'true');
    assert.equal(await page.evaluate(()=>nativeRequests.filter(m=>m.type==='range').length),rangeRequests);
    await page.locator('#panel-lowest').selectOption('60');
    await page.locator('.panel-presets > summary').click();
    await page.locator('#panel-preset-name').fill('Native strings');
    await page.locator('#panel-preset-save').click();
    assert.match(await page.locator('#panel-preset-status').textContent(),/saved/i);
    await page.locator('#panel-preset-export').click();
    const exported=await page.evaluate(()=>nativeRequests.find(m=>m.type==='export'));
    assert.equal(exported.filename,'tihulu-midi-panel-presets.json');
    const preset=JSON.parse(exported.text).presets[0];
    assert.equal(preset.pitchMode,'keep');assert.deepEqual(preset.range,{low:60,high:72});
    await page.reload();await pitch.waitFor();
    await page.locator('.panel-presets > summary').click();
    await page.locator('#panel-presets').selectOption({label:'Native strings'});
    assert.equal(await page.locator('#panel-lowest').inputValue(),'60');
    await page.locator('#panel-reset-range').click();
    await page.waitForFunction(()=>nativeState.routes[0].range===null);
    await page.locator('#panel-preset-load').click();
    await page.waitForFunction(()=>nativeState.routes[0].range?.low===60&&nativeState.routes[0].range?.high===72);
    await page.evaluate(()=>{nativeState.routes[0].mode='midi';});
    await page.waitForFunction(()=>!document.getElementById('panel-brightness').disabled);
    await page.locator('#panel-group').selectOption('mellotron');
    const tape=page.locator('#panel-controls input[type=range]').first();
    assert.equal(await tape.isDisabled(),false,'External MIDI exposes the full family catalog.');
    await tape.focus();await page.keyboard.press('ArrowRight');
    assert.ok((await page.evaluate(()=>nativeRequests)).some(m=>m.type==='control'&&(m.bytes[0]&240)===176));
    const base={group:'mellotron',cc:3,pitchMode:'spring',range:null};
    const aliases={format:'tihulu-midi-panel',version:1,presets:[
      {...base,id:'legacy-cc',name:'Legacy CC',values:{'cc:14':90}},
      {...base,id:'named-only',name:'Named only',values:{tapeFlute:30}},
      {...base,id:'named-neutral',name:'Named neutral',values:{tapeFlute:0}},
      {...base,id:'empty',name:'No claims',values:{}}
    ]};
    await page.locator('#panel-preset-file').setInputFiles({name:'aliases.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(aliases))});
    await page.locator('#panel-presets').selectOption({label:'Legacy CC'});
    await page.locator('#panel-preset-load').click();
    await page.locator('#panel-presets').selectOption({label:'Named only'});
    await page.locator('#panel-preset-load').click();
    const lastTape=await page.evaluate(()=>nativeRequests.filter(m=>m.type==='control'&&m.bytes[1]===14).at(-1));
    assert.deepEqual(lastTape.bytes,[176,14,30]);assert.equal(lastTape.release,false,'A migrated custom CC remains a named native control.');
    await page.locator('#panel-presets').selectOption({label:'Named neutral'});
    await page.locator('#panel-preset-load').click();
    await page.locator('#panel-presets').selectOption({label:'No claims'});
    await page.locator('#panel-preset-load').click();
    const lastRelease=await page.evaluate(()=>nativeRequests.filter(m=>m.type==='control'&&m.bytes[1]===14).at(-1));
    assert.equal(lastRelease.release,true,'Even an unchanged neutral value withdraws its native owner.');
    assert.deepEqual(errors,[]);
    console.log('Native panel browser contract passed: no activation, capabilities, spring/keep, bounds, presets, export, and host routes.');
  } finally {await browser.close();}
}
check(process.argv[2]||'http://127.0.0.1:8761/mobile-studio/native-panel.html').catch(error=>{console.error(error);process.exitCode=1;});
