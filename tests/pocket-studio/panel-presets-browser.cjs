// SPDX-License-Identifier: AGPL-3.0-or-later
// Real Pocket UI, real MIDI ownership and persistence. No fake panel implementation.
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE || 'playwright');

async function check(url) {
  const browser=await chromium.launch({executablePath:process.env.CHROME_BIN});
  try {
    const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,acceptDownloads:true});
    const errors=[];page.on('pageerror',error=>errors.push(String(error)));
    await page.addInitScript(()=>{
      window.packets=[];
      const port={id:'presets-test',name:'Preset test',state:'connected',send:bytes=>window.packets.push([...bytes])};
      Object.defineProperty(navigator,'requestMIDIAccess',{value:async()=>({inputs:new Map(),outputs:new Map([[port.id,port]])})});
      if(!localStorage.getItem('tihulu-pocket-mixer-v1'))
        localStorage.setItem('tihulu-pocket-mixer-v1',JSON.stringify({routes:{chords:{mode:'both',output:port.id,channel:3},bass:{mode:'midi',output:port.id,channel:7}}}));
    });
    await page.goto(url+'#midi-panel');await page.waitForSelector('body[data-pocket-ready="true"]');
    await page.locator('#midi-connect').evaluate(el=>el.click());
    await page.waitForFunction(()=>document.querySelector('#panel-route').textContent.includes('Preset test'));
    await page.click('#audio-start');await page.selectOption('#panel-part','chords');
    const last=()=>page.evaluate(()=>window.packets.at(-1));
    const bank=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('tihulu-pocket-panel-presets-v1')));
    const count=()=>page.evaluate(()=>window.packets.length);
    assert.equal(await page.inputValue('#panel-pitch-mode'),'spring');
    await page.focus('#panel-pitch');await page.keyboard.down('End');assert.deepEqual(await last(),[226,127,127]);
    await page.keyboard.up('End');assert.deepEqual(await last(),[226,0,64]);
    // The full drag is captured even when the pointer leaves the range element.
    await page.locator('#panel-pitch').scrollIntoViewIfNeeded();
    let box=await page.locator('#panel-pitch').boundingBox();
    await page.mouse.move(box.x+box.width*.75,box.y+box.height/2);await page.mouse.down();
    await page.mouse.move(box.x+box.width+40,box.y-50);await page.mouse.up();
    assert.equal(await page.inputValue('#panel-pitch'),'0');assert.deepEqual(await last(),[226,0,64]);
    await page.locator('#panel-pitch').dispatchEvent('wheel',{deltaY:-40});
    assert.notEqual(await page.inputValue('#panel-pitch'),'0');
    await page.waitForFunction(()=>document.querySelector('#panel-pitch').value==='0');
    assert.deepEqual(await last(),[226,0,64]);
    // Keep survives ordinary pointer/key release, blur and changing control banks.
    await page.selectOption('#panel-pitch-mode','keep');
    await page.focus('#panel-pitch');await page.keyboard.press('End');
    assert.equal(await page.inputValue('#panel-pitch'),'8191');assert.deepEqual(await last(),[226,127,127]);
    await page.focus('#panel-modulation');assert.equal(await page.inputValue('#panel-pitch'),'8191');
    await page.selectOption('#panel-group','tone');await page.selectOption('#panel-group','play');
    assert.equal(await page.inputValue('#panel-pitch'),'8191');
    await page.locator('#panel-pitch').fill('4096');
    await page.selectOption('#panel-lowest','48');await page.selectOption('#panel-highest','84');
    await page.selectOption('#panel-group','tone');
    await page.locator('#panel-brightness').fill('37');await page.locator('#panel-resonance').fill('18');
    await page.selectOption('#panel-group','mellotron');await page.locator('#panel-tapeWow').fill('51');
    await page.selectOption('#panel-group','custom');await page.selectOption('#panel-cc','85');await page.locator('#panel-cc-85').fill('77');
    await page.click('#panel-lock');
    await page.locator('.panel-presets').evaluate(el=>el.open=true);
    await page.fill('#panel-preset-name','Wide tape');await page.click('#panel-preset-save');
    let records=(await bank()).presets;assert.equal(records.length,1);
    const saved=records[0];assert.equal(saved.pitchMode,'keep');assert.deepEqual(saved.range,{low:48,high:84});
    assert.deepEqual(saved.values,{pitch:4096,brightness:37,resonance:18,tapeWow:51,'cc:85':77});
    assert.equal('sustain' in saved.values,false);assert.equal('route' in saved,false);
    // Loading restores the whole panel snapshot; a later pan edit loses only its panel owner.
    await page.selectOption('#panel-group','mix');await page.locator('#panel-pan').fill('91');
    await page.selectOption('#panel-group','tone');await page.locator('#panel-brightness').fill('101');
    await page.selectOption('#panel-lowest','40');
    await page.click('#panel-preset-load');
    assert.equal(await page.textContent('#panel-state'),'Off');
    assert.equal(await page.inputValue('#panel-group'),'custom');assert.equal(await page.inputValue('#panel-cc'),'85');
    assert.equal(await page.inputValue('#panel-cc-85'),'77');assert.equal(await page.inputValue('#panel-lowest'),'48');
    await page.selectOption('#panel-group','tone');assert.equal(await page.inputValue('#panel-brightness'),'37');
    assert.equal(await page.inputValue('#panel-resonance'),'18');
    await page.selectOption('#panel-group','mix');assert.equal(await page.inputValue('#panel-pan'),'64');
    await page.selectOption('#panel-group','play');assert.equal(await page.inputValue('#panel-pitch'),'4096');
    // Spring presets cannot latch a transient bend, even through activation without blur.
    await page.selectOption('#panel-pitch-mode','spring');assert.equal(await page.inputValue('#panel-pitch'),'0');
    await page.locator('#panel-pitch').fill('-3000');
    await page.locator('#panel-preset-name').evaluate(el=>el.value='Spring clean');
    await page.locator('#panel-preset-save').evaluate(el=>el.click());
    records=(await bank()).presets;assert.equal(records.length,2);
    const spring=records.find(p=>p.name==='Spring clean');assert.equal('pitch' in spring.values,false);
    await page.selectOption('#panel-pitch-mode','keep');await page.locator('#panel-pitch').fill('5200');
    await page.click('#panel-preset-load');assert.equal(await page.inputValue('#panel-pitch-mode'),'spring');
    assert.equal(await page.inputValue('#panel-pitch'),'0');assert.deepEqual(await last(),[226,0,64]);
    assert.ok(await page.evaluate(()=>window.packets.some(p=>p[0]===226&&p[1]===0&&p[2]===64)));
    // Rename, update and deletion mutate only the bank until Load is explicitly pressed.
    const beforeRename=await count();
    await page.fill('#panel-preset-name','Spring edited');await page.click('#panel-preset-rename');
    assert.equal(await count(),beforeRename);
    await page.locator('#panel-modulation').fill('27');await page.click('#panel-preset-update');
    assert.equal((await bank()).presets.find(p=>p.id===spring.id).values.modulation,27);
    await page.fill('#panel-preset-name','Wide tape');await page.click('#panel-preset-save');
    assert.match(await page.textContent('#panel-preset-status'),/already in use/);assert.equal((await bank()).presets.length,2);
    const downloadEvent=page.waitForEvent('download');await page.click('#panel-preset-export');
    const download=await downloadEvent;const exported=JSON.parse(await fs.readFile(await download.path(),'utf8'));
    assert.equal(exported.format,'tihulu-midi-panel');assert.equal(exported.presets.length,2);
    const beforeImport=await count();
    await page.locator('#panel-preset-file').setInputFiles({name:'invalid.json',mimeType:'application/json',
      buffer:Buffer.from(JSON.stringify({format:'tihulu-midi-panel',version:1,presets:[{...saved,values:{'cc:64':127}}]}))});
    await page.waitForFunction(()=>document.querySelector('#panel-preset-status').dataset.error==='true');
    assert.equal((await bank()).presets.length,2);assert.equal(await count(),beforeImport);
    await page.locator('#panel-preset-file').setInputFiles({name:'bank.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(exported))});
    await page.waitForFunction(()=>document.querySelector('#panel-preset-status').textContent.includes('Presets imported'));
    records=(await bank()).presets;assert.equal(records.length,4);assert.equal(new Set(records.map(p=>p.id)).size,4);
    assert.equal(await count(),beforeImport);
    await page.selectOption('#panel-presets',spring.id);await page.click('#panel-preset-delete');
    assert.equal((await bank()).presets.length,3);assert.equal(await count(),beforeImport);
    // Keep is a selected preference after reload, but opening never replays CCs or saved bends.
    await page.selectOption('#panel-pitch-mode','keep');await page.reload();
    await page.waitForSelector('body[data-pocket-ready="true"]');
    assert.equal(await page.inputValue('#panel-pitch-mode'),'keep');assert.equal(await page.inputValue('#panel-pitch'),'0');
    assert.equal((await bank()).presets.length,3);assert.equal(await count(),0);
    // Explicit target teardown and cancellation always clear a kept bend.
    await page.locator('#midi-connect').evaluate(el=>el.click());
    await page.waitForFunction(()=>document.querySelector('#panel-route').textContent.includes('Preset test'));
    await page.click('#audio-start');await page.selectOption('#panel-part','chords');
    await page.locator('#panel-pitch').fill('5000');await page.selectOption('#panel-part','bass');
    assert.ok(await page.evaluate(()=>window.packets.some(p=>p[0]===226&&p[1]===0&&p[2]===64)));
    await page.selectOption('#panel-part','chords');assert.equal(await page.inputValue('#panel-pitch'),'0');
    await page.locator('#panel-pitch').fill('3100');
    await page.locator('#pocket-midi-panel').evaluate(el=>el.open=false);
    await page.waitForFunction(()=>document.querySelector('#panel-pitch').value==='0');
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
    // An audio unlock can defer execution. Preset loads are transactions:
    // bank browsing keeps an explicit recall, but retarget/next recall/destroy cancels stale work.
    const queued=await page.evaluate(async()=>{
      const {mountMidiPanel,createMidiPanel}=await import('./midi-panel.js');
      const root=createMidiPanel();root.id='component-fixture';document.body.append(root);
      const queue=[],calls=[],releases=[];
      const engine={routes:{a:{mode:'internal',output:'',channel:1},b:{mode:'internal',output:'',channel:2}},
        ports:()=>({outputs:[]}),control:(...args)=>calls.push(args),releaseControl:(...args)=>releases.push(args)};
      const base={name:'A',id:'a',group:'tone',cc:3,pitchMode:'spring',range:null,values:{brightness:39,modulation:21}};
      localStorage.setItem('tihulu-panel-fixture-presets-v1',JSON.stringify({format:'tihulu-midi-panel',version:1,
        presets:[base,{...base,id:'b',name:'B',values:{resonance:33}}]}));
      const api=mountMidiPanel(root,{engine,perform:callback=>queue.push(callback),language:()=> 'en',
        currentPart:()=> 'a',storageKey:'tihulu-panel-fixture'});
      const field=id=>root.querySelector('#panel-'+id);
      const select=(id,value)=>{field(id).value=value;field(id).dispatchEvent(new Event('change'));};
      const load=id=>{select('presets',id);field('preset-load').click();};
      const flush=()=>{const pending=queue.splice(0);for(const work of pending)work();return calls.splice(0);};
      load('a');select('group','play');const afterBank=flush();
      load('a');select('part','b');const afterRetarget=flush();
      select('part','a');load('a');load('b');const afterReplace=flush();
      load('a');api.destroy();const afterDestroy=flush();
      engine.getNoteRange=()=>null;engine.setNoteRange=()=>true;
      const capped=mountMidiPanel(root,{engine,perform:callback=>callback(),language:()=> 'en',currentPart:()=> 'a',
        storageKey:'tihulu-panel-capability-fixture',canControl:(_part,spec)=>['portamento','glideTime','sustain'].includes(spec.action),
        canSetNoteRange:()=>false});
      select('group','glide');
      const internalGlide=!field('glideTime').disabled,hiddenDrumRange=field('range').hidden;
      engine.routes.a={mode:'midi',output:'missing',channel:1};capped.refresh(true);
      const missingMidiDisabled=field('glideTime').disabled;capped.destroy();root.remove();
      return {afterBank,afterRetarget,afterReplace,afterDestroy,releases,internalGlide,hiddenDrumRange,missingMidiDisabled};
    });
    assert.deepEqual(queued.afterBank.map(call=>call.slice(0,3)),[['a','brightness',39/127],['a','modulation',21/127]]);
    assert.deepEqual(queued.afterRetarget,[]);
    assert.deepEqual(queued.afterReplace.map(call=>call.slice(0,3)),[['a','resonance',33/127]]);
    assert.deepEqual(queued.afterDestroy,[]);
    assert.ok(queued.releases.some(call=>call[1]==='panel-brightness'));
    assert.equal(queued.internalGlide,true);assert.equal(queued.hiddenDrumRange,true);assert.equal(queued.missingMidiDisabled,true);
    // A standalone editor and its Stage pane can both stay open. Saving in one
    // must not replace presets created or edited by the other already-open view.
    const sharedBank=await page.evaluate(async()=>{
      const {mountMidiPanel,createMidiPanel}=await import('./midi-panel.js');
      const storageKey='tihulu-panel-multi-view-fixture',key=storageKey+'-presets-v1';
      localStorage.removeItem(key);
      const calls=[];
      const engine={routes:{a:{mode:'internal',output:'',channel:1}},ports:()=>({outputs:[]}),
        control:(...args)=>calls.push(args),releaseControl:()=>{}};
      const views=Array.from({length:2},()=>{
        const root=createMidiPanel();document.body.append(root);
        const api=mountMidiPanel(root,{engine,perform:fn=>fn(),language:()=> 'en',currentPart:()=> 'a',storageKey});
        return {root,api,field:id=>root.querySelector('#panel-'+id)};
      });
      for(const [index,name] of ['Standalone','Stage'].entries()) {
        views[index].field('preset-name').value=name;views[index].field('preset-save').click();
      }
      const names=()=>JSON.parse(localStorage.getItem(key)).presets.map(preset=>preset.name);
      const saved=names();
      window.dispatchEvent(new StorageEvent('storage',{key}));
      const menus=views.map(view=>Array.from(view.field('presets').options).slice(1).map(option=>option.text));
      views[0].field('preset-delete').click();
      views[1].field('preset-name').value='Stage renamed';views[1].field('preset-rename').click();
      const remaining=names();
      for(const view of views){view.api.destroy();view.root.remove();}
      localStorage.removeItem(key);
      return {saved,menus,remaining,calls};
    });
    assert.deepEqual(sharedBank.saved,['Standalone','Stage']);
    assert.deepEqual(sharedBank.menus,[['Standalone','Stage'],['Standalone','Stage']]);
    assert.deepEqual(sharedBank.remaining,['Stage renamed']);
    assert.deepEqual(sharedBank.calls,[],'Preset library changes never play or change controls automatically.');
    await page.evaluate(()=>localStorage.setItem('tihulu-pocket-panel-settings-v1','{'));
    await page.reload();await page.waitForSelector('body[data-pocket-ready="true"]');
    assert.equal((await bank()).presets.length,3);assert.equal(await page.inputValue('#panel-pitch-mode'),'spring');
    assert.deepEqual(errors,[]);
    console.log('Panel presets passed real MIDI spring/keep, outside drag, wheel return, save/load/update/rename/delete, bounds, export/import, safe sustain, no unsolicited replay and target teardown.');
  } finally {await browser.close();}
}
check(process.argv[2]).catch(error=>{console.error(error);process.exitCode=1;});
