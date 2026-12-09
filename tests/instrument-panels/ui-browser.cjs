// SPDX-License-Identifier: AGPL-3.0-or-later
// Serve docs/, then: CHROME_BIN=... node tests/instrument-panels/ui-browser.cjs http://localhost:8000/
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE || 'playwright');

function devices(){
  window.packets=[];
  const input=new EventTarget();Object.assign(input,{id:'keys',name:'USB keyboard',type:'input',state:'connected',open:async()=>input});
  const outputs=['A','B'].map(id=>({id,name:'Destination '+id,type:'output',state:'connected',send:bytes=>packets.push({id,bytes:[...bytes]})}));
  const access=new EventTarget();Object.assign(access,{inputs:new Map([[input.id,input]]),outputs:new Map(outputs.map(p=>[p.id,p]))});
  Object.defineProperty(navigator,'requestMIDIAccess',{value:async()=>access});
  window.playInput=(...data)=>{
    const event=new Event('midimessage');event.data=Uint8Array.from(data);
    input.onmidimessage?.(event);input.dispatchEvent(event);
  };
  window.disconnectOutput=id=>{
    const port=access.outputs.get(id);port.state='disconnected';
    const event=new Event('statechange');event.port=port;
    access.onstatechange?.(event);access.dispatchEvent(event);
  };
}
async function canonicalCamera(page){
  if(!process.env.CANONICAL_CAMERA)return;
  // Before the immutable camera generation is staged, run its canonical source graph.
  await page.route('**/camera/**',async route=>{
    const name=decodeURIComponent(new URL(route.request().url()).pathname.split('/camera/')[1])||'index.html';
    if(name.startsWith('vendor/')||!(/\.(?:mjs|js|css|html)$/.test(name)))return route.continue();
    const canonical=name.replace(/\.[0-9a-f]{40}(?=\.(?:mjs|js|css)$)/,'');
    const body=(await fs.readFile(path.join(__dirname,'../../docs/camera',canonical),'utf8')).replace(/\.[0-9a-f]{40}(?=\.(?:mjs|js|css)["'])/g,'');
    await route.fulfill({body,contentType:canonical.endsWith('.html')?'text/html':canonical.endsWith('.css')?'text/css':'text/javascript'});
  });
}
async function openPanel(page){
  await page.waitForSelector('#pocket-midi-panel');
  await page.locator('#pocket-midi-panel').evaluate(el=>el.open=true);
}
async function pianoRepertoireBounds(page){
  await page.selectOption('#mode','midi');
  await page.click('[data-family="classical"]');await page.selectOption('#scale','classical.Major');
  await page.selectOption('#tonic','60');
  await page.selectOption('#panel-lowest','60');await page.selectOption('#panel-highest','72');
  await page.locator('#keys [data-note="60"]').focus();
  await page.evaluate(()=>packets.length=0);await page.keyboard.press('KeyA');
  assert.ok(await page.evaluate(()=>packets.some(p=>(p.bytes[0]&240)===144&&p.bytes[1]===60&&p.bytes[2]>0)),
    'The displayed A shortcut starts at the selected range, not the old octave');
  await page.click('#openSongs');await page.fill('#songSearch','Kimseye');
  await page.selectOption('#songChoice','kimseye-etmem-sikayet');await page.click('#loadSong');
  const chord=await page.evaluate(async()=>{
    const {SONG_REPERTOIRE}=await import('/camera/song-repertoire.mjs');
    return SONG_REPERTOIRE.find(song=>song.id==='kimseye-etmem-sikayet').chords[2].notes.map(n=>n.midi+n.cents/100);
  });
  await page.selectOption('#panel-lowest','55');await page.selectOption('#panel-highest','60');
  await page.evaluate(()=>{packets.length=0;playInput(0x90,56,90);});
  const physical=await page.evaluate(()=>packets.find(p=>(p.bytes[0]&240)===144&&p.bytes[2]>0).bytes);
  await page.evaluate(()=>packets.length=0);
  const pad=page.locator('[data-song-chord="2"]');await pad.focus();await page.keyboard.down('Enter');
  const pitched=await page.evaluate(()=>{
    const bends=new Map(),notes=[];
    for(const {bytes:[status,a,b]} of packets){
      const channel=status&15;
      if((status&240)===224)bends.set(channel,a+b*128-8192);
      if((status&240)===144&&b){const bend=bends.get(channel)||0;notes.push(a+bend/(bend<0?8192:8191)*12);}
    }
    return notes;
  });
  const expected=chord.filter(pitch=>pitch>=55&&pitch<=60);
  assert.equal(pitched.length,expected.length);
  assert.ok(expected.some(pitch=>Math.abs(pitch-Math.round(pitch))>.001));
  assert.ok(pitched.every((pitch,i)=>Math.abs(pitch-expected[i])<.002),'Bounds retain each accepted source cent offset');
  assert.equal(await pad.getAttribute('aria-pressed'),'true');
  await page.selectOption('#panel-highest','56');await page.selectOption('#panel-lowest','56');
  assert.equal(await pad.getAttribute('aria-pressed'),'false','Retired song voices no longer light the pad');
  const released=await page.evaluate(()=>packets.filter(p=>(p.bytes[0]&240)===128).map(p=>p.bytes));
  assert.equal(released.length,expected.length,'Each bounded song voice receives one release');
  assert.ok(!released.some(p=>(p[0]&15)===(physical[0]&15)&&p[1]===physical[1]),'The in-range physical owner survives');
  await page.keyboard.up('Enter');
  await page.evaluate(()=>playInput(0x80,56,0));
  assert.ok(await page.evaluate(note=>packets.some(p=>(p.bytes[0]&240)===128&&(p.bytes[0]&15)===(note[0]&15)&&p.bytes[1]===note[1]),physical));
  console.log('PASS Scale repertoire with panel bounds: matching computer shortcut, exact cents, retired pad state and independent physical owner');
}
async function change(page,id,value){
  await page.locator('#panel-'+id).fill(String(value));
}
async function presetRoundtrip(page,key){
  await page.selectOption('#panel-pitch-mode','keep');
  await page.selectOption('#panel-group','play');await change(page,'pitch',4096);
  await page.selectOption('#panel-lowest','48');await page.selectOption('#panel-highest','84');
  await page.selectOption('#panel-group','tone');await change(page,'brightness',37);await change(page,'resonance',19);
  await page.click('#panel-reset-brightness');assert.equal(await page.inputValue('#panel-brightness'),'104');
  assert.equal(await page.inputValue('#panel-resonance'),'19','single reset leaves another control intact');
  await change(page,'brightness',37);
  await page.selectOption('#panel-group','mellotron');await change(page,'tapeWow',51);
  await page.click('#panel-lock');
  await page.locator('.panel-presets').evaluate(el=>el.open=true);
  await page.fill('#panel-preset-name','Stage tape');await page.click('#panel-preset-save');
  const bank=await page.evaluate(key=>JSON.parse(localStorage.getItem(key+'-presets-v1')),key);
  assert.equal(bank.presets.length,1);const record=bank.presets[0];
  assert.equal(record.pitchMode,'keep');assert.deepEqual(record.range,{low:48,high:84});
  assert.deepEqual(record.values,{pitch:4096,brightness:37,resonance:19,tapeWow:51});
  assert.equal('sustain' in record.values,false);assert.equal('output' in record,false);
  await page.selectOption('#panel-group','tone');await change(page,'brightness',100);
  await page.selectOption('#panel-lowest','36');await page.click('#panel-preset-load');
  await page.waitForFunction(()=>document.querySelector('#panel-group').value==='mellotron');
  assert.equal(await page.inputValue('#panel-tapeWow'),'51');assert.equal(await page.inputValue('#panel-lowest'),'48');
  assert.equal(await page.textContent('#panel-state'),'Off');
  await page.selectOption('#panel-group','tone');assert.equal(await page.inputValue('#panel-brightness'),'37');
  await page.selectOption('#panel-group','play');assert.equal(await page.inputValue('#panel-pitch'),'4096');
  await page.selectOption('#panel-pitch-mode','spring');assert.equal(await page.inputValue('#panel-pitch'),'0');
}
async function springAndPedal(page){
  assert.equal(await page.inputValue('#panel-pitch-mode'),'spring');
  await page.focus('#panel-pitch');await page.keyboard.down('End');
  assert.equal(await page.inputValue('#panel-pitch'),'8191');await page.keyboard.up('End');
  await page.waitForFunction(()=>document.querySelector('#panel-pitch').value==='0');
  await page.locator('#panel-sustain').dispatchEvent('pointerdown',{button:0,pointerId:1,clientX:0});
  await page.waitForFunction(()=>document.querySelector('#panel-state').textContent!=='Off');
  await page.locator('#panel-sustain').dispatchEvent('wheel',{deltaY:-30});
  await page.locator('#panel-sustain').dispatchEvent('pointerup',{pointerId:1,clientX:0});
  assert.equal(await page.locator('#panel-lock').getAttribute('aria-pressed'),'true');
  await page.click('#panel-lock');assert.equal(await page.textContent('#panel-state'),'Off');
}
async function germanAndMobile(page){
  await page.evaluate(()=>document.documentElement.lang='de');
  await page.waitForFunction(()=>document.querySelector('[data-panel-label=lowest]').textContent==='Tiefste Note');
  if(await page.locator('#panel-apply-all').isVisible())
    assert.equal(await page.textContent('#panel-apply-all'),'Auf alle Instrumente anwenden');
  await page.setViewportSize({width:390,height:844});
  const size=await page.locator('#pocket-midi-panel').evaluate(el=>({width:el.getBoundingClientRect().width,scroll:el.scrollWidth,client:el.clientWidth}));
  assert.ok(size.width<=390&&size.scroll<=size.client+1,JSON.stringify(size));
  await page.evaluate(()=>document.documentElement.lang='en');
  await page.setViewportSize({width:1280,height:1000});
}
async function gamepadApplyAll(page){
  // Four real Controller targets: internal drums, two destinations and three
  // distinct MIDI channels. Existing routing remains the user's routing.
  await page.evaluate(()=>{
    const saved=JSON.parse(localStorage.getItem('tihulu-gamepad-studio-v1'));
    saved.selected=1;saved.lang='en';
    for(const [index,player] of saved.players.entries()){
      Object.assign(player,{role:index===0?'drums':index===2?'helper':'pads',
        output:index===0?'internal':index===1?'both':'midi',midiOutput:index===2?'B':'A',
        channel:[10,3,6,8][index],helperTarget:index,
        noteRange:index===2?{low:48,high:84}:null});
      player.worldBank={...player.worldBank,midi:'nearest'};
    }
    localStorage.setItem('tihulu-gamepad-studio-v1',JSON.stringify(saved));
    for(const suffix of ['selection','settings','presets'])localStorage.removeItem('tihulu-gamepad-panel-'+suffix+'-v1');
  });
  await page.reload();await openPanel(page);await page.click('#midi-button');
  assert.equal(await page.locator('#panel-apply-all').isVisible(),true);
  const routing=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('tihulu-gamepad-studio-v1')).players.map(
    ({output,midiOutput,channel,helperTarget,worldBank})=>({output,midiOutput,channel,helperTarget,worldBank})));
  const beforeRoutes=await routing();
  // A sparse copy withdraws the destination's old panel pan, without taking
  // ownership of untouched controls or another performance surface's pedal.
  await page.selectOption('#panel-part','player3');await page.selectOption('#panel-group','mix');await change(page,'pan',91);
  await page.click('[data-select-player="2"]');await page.click('#sustain-button');
  await page.waitForFunction(()=>document.querySelector('#sustain-button').getAttribute('aria-pressed')==='true');
  await page.selectOption('#panel-part','player1');await page.selectOption('#panel-group','play');
  await page.selectOption('#panel-pitch-mode','keep');await change(page,'pitch',4096);await change(page,'modulation',27);
  await page.selectOption('#panel-lowest','48');await page.selectOption('#panel-highest','84');
  await page.selectOption('#panel-group','tone');await change(page,'brightness',37);
  await page.selectOption('#panel-group','mellotron');await change(page,'tapeWow',51);await page.click('#panel-lock');
  const before=await page.evaluate(()=>packets.length);
  await page.click('#panel-apply-all');
  await page.waitForFunction(()=>document.querySelector('#panel-apply-status').textContent.includes('4/4'));
  assert.equal(await page.inputValue('#panel-part'),'player1','copying keeps the selected panel target');
  assert.equal(await page.inputValue('#panel-group'),'mellotron','copying keeps the selected control set');
  assert.equal(await page.textContent('#panel-state'),'Off','a copied setting never locks sustain');
  assert.equal(await page.locator('#sustain-button').getAttribute('aria-pressed'),'true','the other surface still owns its pedal');
  assert.deepEqual(await routing(),beforeRoutes,'apply all never changes output, channel, helper target or tuning');
  const applied=await page.evaluate(index=>packets.slice(index),before);
  const history=await page.evaluate(()=>packets);
  for(const [id,channel] of [['A',3],['B',6],['A',8]]){
    for(const [cc,value] of [[74,37],[1,27],[17,51]])
      assert.ok((channel===3?history:applied).some(p=>p.id===id&&p.bytes[0]===0xb0+channel-1&&p.bytes[1]===cc&&p.bytes[2]===value),
        'copied CC '+cc+' reaches '+id+' channel '+channel);
    assert.ok((channel===3?history:applied).some(p=>p.id===id&&p.bytes[0]===0xe0+channel-1&&p.bytes[1]===0&&p.bytes[2]===96),
      'kept pitch reaches '+id+' channel '+channel);
  }
  assert.ok(applied.some(p=>p.id==='A'&&p.bytes[0]===0xb7&&p.bytes[1]===10&&p.bytes[2]===64),'old panel pan owner is withdrawn');
  assert.ok(applied.some(p=>p.id==='A'&&p.bytes[0]===0xb2&&p.bytes[1]===64&&p.bytes[2]===0),'source panel sustain releases');
  assert.equal(applied.some(p=>p.id==='B'&&p.bytes[0]===0xb5&&p.bytes[1]===64&&p.bytes[2]===0),false,
    'copying does not release another surface\'s sustain owner');
  const ranges=await page.evaluate(()=>JSON.parse(localStorage.getItem('tihulu-gamepad-studio-v1')).players.map(p=>p.noteRange));
  assert.deepEqual(ranges,[null,{low:48,high:84},{low:48,high:84},{low:48,high:84}],'bounds copy to pitched players and skip drums');
  if(process.env.PANEL_SCREENSHOTS)
    await page.locator('#pocket-midi-panel').screenshot({path:path.join(process.env.PANEL_SCREENSHOTS,'gamepad-studio-apply-all.png')});
  await page.selectOption('#panel-group','play');assert.equal(await page.inputValue('#panel-pitch'),'4096');
  for(const target of ['player2','player3']){
    await page.selectOption('#panel-part',target);assert.equal(await page.inputValue('#panel-pitch-mode'),'keep');
    assert.equal(await page.inputValue('#panel-pitch'),'4096');assert.equal(await page.inputValue('#panel-lowest'),'48');
    await page.selectOption('#panel-group','mellotron');assert.equal(await page.inputValue('#panel-tapeWow'),'51');
    await page.selectOption('#panel-group','play');
  }
  await page.selectOption('#panel-part','player0');
  assert.equal(await page.locator('#panel-lowest').isVisible(),false);assert.equal(await page.locator('#panel-pitch').isEnabled(),false);
  assert.equal(await page.locator('#panel-modulation').isEnabled(),false,'the drum bus has no pitched modulation');
  assert.equal(await page.inputValue('#panel-brightness'),'37','supported drum mixer/filter controls still copy');
  await page.selectOption('#panel-group','mellotron');assert.equal(await page.locator('#panel-tapeWow').isEnabled(),false);
  assert.equal(await page.inputValue('#panel-tapeWow'),'0','unsupported pitched family controls are skipped');
  await page.click('#panel-apply-all');
  await page.waitForFunction(()=>document.querySelector('#panel-apply-status').textContent.includes('4/4'));
  assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem('tihulu-gamepad-studio-v1')).players.map(p=>p.noteRange)),ranges,
    'copying from a drum target without a range does not erase pitched ranges');
  await page.click('#sustain-button');
  console.log('PASS gamepad-studio: apply all four targets, exact MIDI routes/channels, sparse owner cleanup, other pedal ownership, partial drum capabilities and persisted bounds');
}
async function run(base,hosts=['gamepad-studio','scale-piano','camera']){
  const browser=await chromium.launch({executablePath:process.env.CHROME_BIN});
  try{
    for(const host of hosts){
      const context=await browser.newContext({viewport:{width:1280,height:1000}});await context.addInitScript(devices);
      const page=await context.newPage();page.setDefaultTimeout(7000);
      const errors=[];page.on('pageerror',err=>{errors.push(err.message);console.error(host+': '+err.message);});
      if(host==='camera')await canonicalCamera(page);
      await page.goto(base+host+'/');await openPanel(page);
      if(host==='gamepad-studio'){
        await page.click('[data-select-player="1"]');await page.click('#midi-button');
        await page.click('[data-output="both"][data-player="1"]');
        await page.selectOption('#midi-output','A');await page.selectOption('#midi-channel','3');
        await page.selectOption('#panel-part','player1');
      }else if(host==='scale-piano'){
        await page.click('#connect');await page.selectOption('#output','A');await page.selectOption('#mode','midi');
        await page.selectOption('#input','keys');await page.uncheck('#lock');
        await page.evaluate(()=>playInput(0x90,60,90));
      }else{
        await page.selectOption('#layout','multiHelper');await page.selectOption('#output','midi');
        await page.click('#scan');await page.selectOption('#port','A');
        await page.fill('#channel','5');await page.locator('#channel').dispatchEvent('change');
      }
      await springAndPedal(page);
      const key=host==='gamepad-studio'?'tihulu-gamepad-panel':host==='scale-piano'?'tihulu-scale-panel':'tihulu-hand-panel';
      await presetRoundtrip(page,key);await germanAndMobile(page);
      await page.selectOption('#panel-group','mellotron');await change(page,'tapeFlutter',66);
      await page.waitForFunction(()=>packets.some(p=>p.id==='A'&&p.bytes[1]===18&&p.bytes[2]===66));
      if(process.env.PANEL_SCREENSHOTS){
        await fs.mkdir(process.env.PANEL_SCREENSHOTS,{recursive:true});
        await page.locator('#pocket-midi-panel').screenshot({path:path.join(process.env.PANEL_SCREENSHOTS,host+'-midi-panel.png')});
      }
      await page.click('#panel-lock');
      const before=await page.evaluate(()=>packets.length);
      if(host==='gamepad-studio'){
        await page.selectOption('#panel-part','player0');
        assert.equal(await page.locator('#panel-lowest').isVisible(),false,'drum target has no pitched range');
        await page.selectOption('#panel-part','player1');
        await page.selectOption('#midi-output','B');
      }else if(host==='scale-piano'){
        await page.selectOption('#output','B');
      }else{
        await page.click('#stop');await page.waitForFunction(()=>!document.querySelector('#port').disabled);
        await page.selectOption('#port','B');
      }
      const releases=await page.evaluate(index=>packets.slice(index),before);
      assert.ok(releases.some(p=>p.id==='A'&&p.bytes[1]===64&&p.bytes[2]===0),host+' releases old pedal');
      assert.ok(releases.some(p=>p.id==='A'&&p.bytes[1]===18&&p.bytes[2]===0),host+' resets old family control');
      assert.equal(await page.textContent('#panel-state'),'Off');
      await page.selectOption('#panel-group','mellotron');await change(page,'tapeWow',29);
      await page.waitForFunction(()=>packets.some(p=>p.id==='B'&&p.bytes[1]===17&&p.bytes[2]===29));
      // Unsupported built-in family controls remain visible but disabled in the smaller native synths.
      if(host==='scale-piano')await page.selectOption('#mode','internal');
      if(host==='camera'){await page.click('#stop');await page.waitForFunction(()=>!document.querySelector('#output').disabled);await page.selectOption('#layout','note');await page.selectOption('#output','synth');}
      await page.selectOption('#panel-group','mellotron');
      assert.equal(await page.locator('#panel-tapeWow').isEnabled(),host==='gamepad-studio');
      assert.deepEqual(errors,[],host+' page errors');
      console.log('PASS '+host+': shared presets, spring bend, latched pedal, independent reset, range, route cleanup, German and mobile layout');
      if(host==='gamepad-studio')await gamepadApplyAll(page);
      else assert.equal(await page.locator('#panel-apply-all').isVisible(),false,'single-target hosts hide apply all');
      if(host==='scale-piano')await pianoRepertoireBounds(page);
      assert.deepEqual(errors,[],host+' page errors after apply all');
      await context.close();
    }
  }finally{await browser.close();}
}
if(require.main===module)run(process.argv[2]||'http://localhost:8000/').catch(error=>{console.error(error);process.exitCode=1;});
module.exports={run};
