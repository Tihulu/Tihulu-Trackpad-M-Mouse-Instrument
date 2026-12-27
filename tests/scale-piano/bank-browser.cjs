// SPDX-License-Identifier: AGPL-3.0-or-later
// node tests/scale-piano/bank-browser.cjs URL [STAGE_URL]
const assert = require('node:assert/strict');
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

const legacy = `
  grand-piano electric-piano drawbar-organ baglama oud kanun-sampled kanun ney
  tanbur kemence mey analog-lead warm-pad pulse-keys sub-bass bright-piano
  upright-piano reed-electric-piano clavinet harpsichord church-organ reed-organ accordion nylon-guitar
  steel-guitar muted-guitar harp mandolin violin viola cello string-ensemble
  flute clarinet oboe bassoon trumpet french-horn trombone marimba
  vibraphone glockenspiel tubular-bell celesta finger-bass picked-bass acoustic-bass glass-pad
  soft-lead saw-pad
`.trim().split(/\s+/);
const storeKey = 'tihulu-scale-piano-v1';

function midiFixture() {
  window.soundBankMessages = [];
  const output = {id:'bank-test',name:'External instrument',type:'output',state:'connected',
    send:bytes=>soundBankMessages.push([...bytes])};
  Object.defineProperty(navigator,'requestMIDIAccess',{value:async()=>({inputs:new Map(),outputs:new Map([[output.id,output]])})});
}

async function checkChoices(page,catalog,lang='en',group='all') {
  const expected=catalog.presets.filter(p=>group==='all'||p.group===group);
  const options=await page.locator('#preset option').evaluateAll(nodes=>nodes.map(n=>({id:n.value,name:n.textContent})));
  assert.equal(options.length,expected.length);
  assert.deepEqual(options.map(x=>x.id).sort(),expected.map(p=>p.id).sort());
  for(const option of options)assert.equal(option.name,expected.find(p=>p.id===option.id).name[lang],option.id+' label');
}

async function run(url,stageURL) {
  assert.ok(url,'Pass the Scale Piano URL');
  const browser=await chromium.launch({executablePath:process.env.CHROME_BIN || process.env.PEN_CHROME_BIN,
    args:process.getuid?.()===0?['--no-sandbox']:[]});
  try {
    let context=await browser.newContext({viewport:{width:1280,height:900}});
    await context.addInitScript(midiFixture);
    let page=await context.newPage();
    page.setDefaultTimeout(10000);
    const errors=[];page.on('pageerror',e=>errors.push(e.message));
    await page.goto(url);await page.waitForSelector('#preset option',{state:'attached'});
    const catalog=await page.evaluate(async()=>{
      const response=await fetch('./sound-bank.json');
      if(!response.ok)throw Error('Sound catalogue HTTP '+response.status);
      return response.json();
    });
    assert.equal(catalog.presets.length,141);assert.equal(catalog.groups.length,15);
    assert.deepEqual(catalog.presets.slice(0,50).map(p=>p.id),legacy,'existing sound IDs and order remain stable');
    assert.equal(await page.locator('#soundBank option').count(),16);
    assert.equal(await page.inputValue('#preset'),'grand-piano');
    await checkChoices(page,catalog);

    // Studio is the default. Play actual recorded voices, then explicitly
    // audit all legacy model labels, oscillator spectra and saved IDs.
    assert.equal(await page.locator('.studio-mode').first().getAttribute('aria-pressed'),'true');
    assert.match(await page.innerText('#soundInfo'),/Recorded instrument/);
    const recordings=await page.evaluate(async()=>{
      const {PianoEngine}=await import('./engine.js');
      const {warmInstrument}=await import('../shared/studio-bank.mjs');
      const result=[];
      for(const [id,pitch,v] of [['grand-piano',60.25,44],['grand-piano',60.25,87],['grand-piano',60.25,116],
        ['baglama',55.15,105],['ney',66,90],['violin',67.2,96],['nylon-guitar',57,94],
        ['cumbus',80.75,100],['turkish-oud',62.15,96]]){
        const ctx=new OfflineAudioContext(2,24000,48000);
        Object.defineProperty(ctx,'state',{get:()=>'running'});
        const engine=new PianoEngine({createContext:()=>ctx});
        engine.configure({preset:id});await engine.startAudio();
        if(!await warmInstrument(ctx,id,pitch,v))throw Error('Not ready: '+id);
        engine.noteOn('test',pitch,v);
        const voice=[...engine.voices][0];
        if(!voice?.sound?.recorded)throw Error('Model fallback on '+id);
        voice.sound.glide(pitch+.31,100);
        const pcm=(await ctx.startRendering()).getChannelData(0);
        const peak=Math.max(...pcm.map(Math.abs));
        if(!(peak>.0001 && peak<1))throw Error('Invalid level for '+id+': '+peak);
        result.push([id,v,peak]);
      }
      return result;
    });
    assert.equal(recordings.length,9);
    await page.locator('.studio-mode').first().click();
    assert.match(await page.innerText('#soundInfo'),/Instrument model/);
    // Every visible choice resolves to its stable saved ID and correct acoustic description.
    for(const preset of catalog.presets) {
      await page.selectOption('#preset',preset.id);
      assert.equal(await page.inputValue('#preset'),preset.id);
      if(preset.id!=='grand-piano')assert.equal(await page.evaluate(key=>JSON.parse(localStorage.getItem(key)).preset,storeKey),preset.id);
      assert.match(await page.innerText('#soundInfo'),preset.kind==='sample'?/Recorded instrument/:/Instrument model/);
      assert.match(await page.innerText('#soundInfo'),preset.kind==='sample'||preset.naturalDecay>0?/Naturally fades/:/Sustains while/);
    }
    for(const group of catalog.groups) {
      await page.selectOption('#soundBank',group.id);
      await checkChoices(page,catalog,'en',group.id);
      const selected=await page.inputValue('#preset');
      assert.ok(catalog.presets.some(p=>p.id===selected && p.group===group.id),
        'bank selects a playable member: '+group.id);
    }

    await page.selectOption('#soundBank','turkish');await page.selectOption('#preset','oud');
    await page.selectOption('#soundBank','all');assert.equal(await page.inputValue('#preset'),'oud','showing all keeps the selected sound');
    await page.selectOption('#soundBank','turkish');assert.equal(await page.inputValue('#preset'),'oud','same-family filter keeps the sound');
    await page.click('#lang');await checkChoices(page,catalog,'tr','turkish');
    assert.equal(await page.locator('#soundLibrary').getAttribute('aria-label'),'Dahili ses');
    await page.reload();await page.waitForSelector('#preset option',{state:'attached'});
    assert.equal(await page.inputValue('#soundBank'),'turkish');assert.equal(await page.inputValue('#preset'),'oud');
    assert.equal(await page.locator('html').getAttribute('lang'),'tr');
    // Search works across banks and languages, even with an ASCII keyboard.
    await page.click('#openSoundFinder');
    assert.equal(await page.locator('[data-sound]').count(),catalog.presets.length);
    assert.equal(await page.locator('#soundSearch').evaluate(n=>n===document.activeElement),true);
    await page.fill('#soundSearch','TurK uDu');
    assert.equal(await page.locator('[data-sound]').count(),1);
    assert.equal(await page.innerText('[data-sound="turkish-oud"] strong'),'Türk Udu');
    await page.fill('#soundSearch','Oud');
    assert.deepEqual(await page.locator('[data-sound]').evaluateAll(nodes=>nodes.map(n=>n.dataset.sound).sort()),['oud','turkish-oud']);
    for(const [query,count] of [['turk',25],['Turkish',25],['selpe',1],['cogur',1],['studio-synth',12],['studio-current',1],['sol klarnet',1],['tongue drum',1],['KAYIT',1],['zzzxxx',0],['yayli tanbur',1],['CUMBUS',1]]){
      await page.fill('#soundSearch',query);
      assert.equal(await page.locator('[data-sound]').count(),count,query);
    }
    assert.equal(await page.innerText('[data-sound=cumbus] strong'),'Cümbüş');
    await page.click('[data-favorite=cumbus]');
    await page.click('[data-preview=cumbus]');
    await page.waitForSelector('[data-preview=cumbus][aria-pressed=true]');
    assert.equal(await page.inputValue('#preset'),'oud');
    await page.keyboard.press('Escape');
    await page.waitForSelector('#soundFinder',{state:'hidden'});
    assert.equal(await page.evaluate(key=>JSON.parse(localStorage.getItem(key)).preset,storeKey),'oud');
    await page.reload();await page.click('#openSoundFinder');await page.click('#favoriteFilter');
    assert.deepEqual(await page.locator('[data-sound]').evaluateAll(nodes=>nodes.map(n=>n.dataset.sound)),['cumbus']);
    await page.click('[data-favorite=cumbus]');
    assert.equal(await page.locator('[data-sound]').count(),0);
    await page.click('#favoriteFilter');await page.fill('#soundSearch','music box');
    await page.press('#soundSearch','Enter');
    assert.equal(await page.inputValue('#preset'),'music-box');assert.equal(await page.inputValue('#soundBank'),'percussion');
    await page.reload();await page.waitForSelector('#preset option',{state:'attached'});
    assert.equal(await page.inputValue('#preset'),'music-box');
    await page.click('#lang');await page.selectOption('#soundBank','all');

    // A built-in sound must never pretend to select an external instrument patch.
    await page.click('#connect');await page.selectOption('#output','bank-test');
    await page.selectOption('#mode','midi');
    assert.equal(await page.isDisabled('#preset'),true);assert.equal(await page.isDisabled('#soundBank'),true);
    assert.equal(await page.isDisabled('#openSoundFinder'),true);
    assert.match(await page.innerText('#soundInfo'),/MIDI instrument supplies the sound/);
    await page.selectOption('#mode','both');assert.equal(await page.isDisabled('#preset'),false);
    await page.evaluate(()=>soundBankMessages.length=0);
    await page.click('#openSoundFinder');
    await page.fill('#soundSearch','zurna');await page.click('[data-preview=zurna]');
    await page.waitForSelector('[data-preview=zurna][aria-pressed=true]');
    await page.waitForSelector('[data-preview=zurna][aria-pressed=false]');
    assert.deepEqual(await page.evaluate(()=>soundBankMessages),[],'auditions do not send any MIDI');
    await page.click('[data-sound=zurna]');
    assert.equal(await page.inputValue('#preset'),'zurna');
    await page.selectOption('#preset','drawbar-organ');await page.selectOption('#preset','kanun-sampled');
    assert.match(await page.innerText('#soundInfo'),/Choose the MIDI destination/);
    assert.equal(await page.evaluate(()=>soundBankMessages.some(([s,c])=>(s&240)===192||((s&240)===176&&(c===0||c===32)))),false,
      'local sound changes do not emit Program Change or Bank Select');
    await page.selectOption('#mode','internal');

    for(const width of [320,390,480,768,1280]) {
      await page.setViewportSize({width,height:900});
      await page.click('#openSoundFinder');
      assert.ok(await page.evaluate(()=>['soundFinder','soundResults','soundSearch'].every(id=>{
        const element=document.getElementById(id),box=element.getBoundingClientRect();
        return element.scrollWidth<=element.clientWidth+1 && box.left>=0 && box.right<=innerWidth+1;
      })), 'finder fits '+width);
      await page.click('#closeSoundFinder');
      const sizes=await page.evaluate(()=>({overflow:document.documentElement.scrollWidth-innerWidth,
        controls:['soundBank','preset'].map(id=>{const r=document.getElementById(id).getBoundingClientRect();return {left:r.left,right:r.right,height:r.height,width:r.width};})}));
      assert.ok(sizes.overflow<=1,'no page overflow at '+width);
      for(const size of sizes.controls)assert.ok(size.height>=44&&size.width>=110&&size.left>=0&&size.right<=width+1,'usable sound selector at '+width+' '+JSON.stringify(size));
    }
    // Existing saved sounds survive the new grouping. Inconsistent/obsolete filters recover.
    for(const preset of legacy) {
      const soundBank=catalog.presets.find(p=>p.id===preset).group==='mallets'?'keys':'mallets';
      await page.evaluate(({key,preset,soundBank})=>localStorage.setItem(key,JSON.stringify({preset,soundBank})),{key:storeKey,preset,soundBank});
      await page.reload();await page.waitForSelector('#preset option',{state:'attached'});
      assert.equal(await page.inputValue('#preset'),preset,'saved '+preset);
      assert.equal(await page.inputValue('#soundBank'),'all');
    }
    await page.evaluate(key=>localStorage.setItem(key,JSON.stringify({preset:'removed-voice',soundBank:'unknown-bank'})),storeKey);
    await page.reload();await page.waitForSelector('#preset option',{state:'attached'});
    assert.equal(await page.inputValue('#preset'),'grand-piano');assert.equal(await page.inputValue('#soundBank'),'all');

    if(stageURL) {
      // Retire the many restored document/audio contexts before mounting four
      // instruments together. Keep the actual saved state across this boundary.
      const storageState=await context.storageState();await context.close();
      context=await browser.newContext({storageState,viewport:{width:1440,height:1000}});
      await context.addInitScript(midiFixture);page=await context.newPage();
      page.setDefaultTimeout(10000);page.on('pageerror',e=>errors.push(e.message));
      await page.goto(stageURL);
      const element=await page.waitForSelector('iframe[data-studio="piano"]',{state:'attached'});
      const frame=await element.contentFrame();await frame.waitForSelector('#preset option',{state:'attached'});
      await checkChoices(frame,catalog);
      await frame.selectOption('#soundBank','mallets');
      await checkChoices(frame,catalog,'en','mallets');
      await frame.selectOption('#soundBank','percussion');
      const selected=catalog.presets.filter(p=>p.group==='percussion').at(-1).id;
      await frame.selectOption('#preset',selected);
      assert.equal(await frame.inputValue('#preset'),selected,'Stage uses the same sound bank');
      await page.reload();
      const reloaded=await (await page.waitForSelector('iframe[data-studio="piano"]',{state:'attached'})).contentFrame();
      await reloaded.waitForSelector('#preset option',{state:'attached'});
      assert.equal(await reloaded.inputValue('#preset'),selected,'Stage restores the stable selected sound');
    }
    assert.deepEqual(errors,[],'no application exceptions');
    console.log('Scale sound banks passed: '+catalog.presets.length+' named sounds, 15 filters, auditions, favorites and search, recorded/model behavior, saved IDs, TR/EN, MIDI-only routing and 320–1280 px'+(stageURL?', embedded Stage and reload.':'.'));
    await context.close();
  } finally {await browser.close();}
}
run(process.argv[2],process.argv[3]).catch(error=>{console.error(error);process.exitCode=1;});
