// SPDX-License-Identifier: AGPL-3.0-or-later
const assert=require('node:assert/strict');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE || 'playwright');

async function check(url) {
  const browser=await chromium.launch({executablePath:process.env.CHROME_BIN});
  try {
    const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true});
    const errors=[];page.on('pageerror',error=>errors.push(String(error)));
    await page.addInitScript(()=>{
      window.packets=[];
      const port={id:'apply-all',name:'Apply test',state:'connected',send:bytes=>window.packets.push([...bytes])};
      Object.defineProperty(navigator,'requestMIDIAccess',{value:async()=>({inputs:new Map(),outputs:new Map([[port.id,port]])})});
      localStorage.setItem('tihulu-pocket-mixer-v1',JSON.stringify({routes:{
        chords:{mode:'both',output:port.id,channel:3},bass:{mode:'midi',output:port.id,channel:7}
      }}));
    });
    await page.goto(url+'#midi-panel');await page.waitForSelector('body[data-pocket-ready="true"]');
    await page.locator('#midi-connect').evaluate(el=>el.click());
    await page.waitForFunction(()=>document.querySelector('#panel-route').textContent.includes('Apply test'));
    await page.click('#audio-start');await page.selectOption('#panel-part','chords');
    await page.selectOption('#panel-pitch-mode','keep');
    await page.locator('#panel-pitch').fill('4096');await page.locator('#panel-modulation').fill('23');
    await page.locator('#panel-brightness').fill('39');
    await page.selectOption('#panel-lowest','48');await page.selectOption('#panel-highest','84');
    await page.click('#panel-lock');await page.click('#panel-apply-all');
    await page.waitForFunction(()=>document.querySelector('#panel-apply-status').textContent.includes('Panel settings applied'));
    assert.equal(await page.inputValue('#panel-part'),'chords');
    assert.equal(await page.inputValue('#panel-pitch'),'4096');assert.equal(await page.textContent('#panel-state'),'Off');
    const packets=await page.evaluate(()=>window.packets);
    for(const packet of [[182,1,23],[182,74,39],[230,0,96]])
      assert.ok(packets.some(actual=>JSON.stringify(actual)===JSON.stringify(packet)),`Missing bass route packet ${packet}`);
    await page.selectOption('#panel-part','bass');
    assert.equal(await page.inputValue('#panel-pitch-mode'),'keep');assert.equal(await page.inputValue('#panel-pitch'),'4096');
    assert.equal(await page.inputValue('#panel-lowest'),'48');assert.equal(await page.inputValue('#panel-highest'),'84');
    await page.selectOption('#panel-part','drums');
    assert.equal(await page.locator('#panel-range').isVisible(),false);
    assert.equal(await page.locator('#panel-modulation').isDisabled(),true);
    assert.equal(await page.inputValue('#panel-brightness'),'39');
    assert.match(await page.textContent('#panel-apply-status'),/unavailable/i);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);

    const transaction=await page.evaluate(async()=>{
      const {mountMidiPanel,createMidiPanel}=await import('./midi-panel.js');
      const root=createMidiPanel();document.body.append(root);
      const queue=[],calls=[],releases=[],ranges=new Map(),claims=new Map([['b/hardware-sustain',1]]);
      const engine={routes:{a:{mode:'internal',output:'',channel:1},b:{mode:'internal',output:'',channel:2},
        drums:{mode:'internal',output:'',channel:10},offline:{mode:'midi',output:'missing',channel:3}},
        ports:()=>({outputs:[]}),control:(destination,action,value,owner)=>{calls.push([destination,action,value]);claims.set(destination+'/'+owner,value);},
        releaseControl:(destination,owner)=>{releases.push([destination,owner]);claims.delete(destination+'/'+owner);}};
      const api=mountMidiPanel(root,{engine,perform:fn=>queue.push(fn),language:()=> 'en',currentPart:()=> 'a',
        storageKey:'tihulu-apply-fixture',getNoteRange:id=>ranges.get(id)??null,setNoteRange:(id,value)=>{ranges.set(id,value);return true;},
        canSetNoteRange:id=>id!=='drums',canControl:(id,spec)=>id!=='drums'||['brightness','sustain'].includes(spec.action)});
      const field=id=>root.querySelector('#panel-'+id);
      const select=(id,value)=>{field(id).value=value;field(id).dispatchEvent(new Event('change'));};
      const edit=(id,value)=>{field(id).value=value;field(id).dispatchEvent(new Event('input'));};
      const flush=()=>{for(const work of queue.splice(0))work();return calls.splice(0);};
      select('part','b');select('group','mix');edit('pan',93);flush();
      select('part','a');select('group','play');select('pitch-mode','keep');edit('pitch',2048);edit('modulation',32);edit('brightness',45);flush();
      select('lowest','48');select('highest','84');
      field('apply-all').click();select('group','tone');const first=flush();
      const afterFirst={selected:field('part').value,group:field('group').value,status:field('apply-status').textContent,
        ranges:Object.fromEntries(ranges),hardware:claims.get('b/hardware-sustain'),releases:[...releases]};
      field('apply-all').click();engine.routes.b.channel=9;
      const afterRouteChange=flush(),routeStatus=field('apply-status').textContent;api.refresh(true);
      field('apply-all').click();select('lowest','50');const afterRangeEdit=flush();
      field('apply-all').click();edit('brightness',11);field('apply-all').click();field('apply-all').click();
      const afterReplacement=flush();
      const rangeBeforeDrums={...ranges.get('b')};
      select('part','drums');field('apply-all').click();flush();
      const rangeAfterDrums=ranges.get('b');
      field('apply-all').click();api.destroy();const afterDestroy=flush();root.remove();
      return {first,afterFirst,afterRouteChange,routeStatus,afterRangeEdit,afterReplacement,afterDestroy,rangeBeforeDrums,rangeAfterDrums};
    });
    assert.ok(transaction.first.some(call=>call[0]==='b'&&call[1]==='pitch'&&call[2]===2048/8191));
    assert.ok(transaction.first.some(call=>call[0]==='drums'&&call[1]==='brightness'));
    assert.ok(!transaction.first.some(call=>call[0]==='offline'||(call[0]==='drums'&&call[1]==='pitch')));
    assert.equal(transaction.afterFirst.selected,'a');assert.equal(transaction.afterFirst.group,'tone');
    assert.match(transaction.afterFirst.status,/3\/4.*unavailable/i);
    assert.equal(transaction.afterFirst.hardware,1);
    assert.deepEqual(transaction.afterFirst.ranges,{a:{low:48,high:84},b:{low:48,high:84}});
    assert.ok(transaction.afterFirst.releases.some(call=>call[0]==='b'&&call[1]==='panel-pan'));
    assert.ok(transaction.afterFirst.releases.every(call=>call[1].startsWith('panel-')));
    assert.deepEqual(transaction.afterRouteChange,[]);assert.match(transaction.routeStatus,/cancelled/);
    assert.deepEqual(transaction.afterRangeEdit,[]);
    assert.equal(transaction.afterReplacement.filter(call=>call[1]==='brightness').length,3);
    assert.ok(transaction.afterReplacement.filter(call=>call[1]==='brightness').every(call=>call[2]===11/127));
    assert.ok(transaction.afterReplacement.some(call=>call[0]==='b'&&call[1]==='pitch'&&call[2]===2048/8191));
    assert.deepEqual(transaction.rangeAfterDrums,transaction.rangeBeforeDrums);
    assert.deepEqual(transaction.afterDestroy,[]);assert.deepEqual(errors,[]);
    console.log('Apply to all passed actual Pocket MIDI routes, kept bend, bounds, drum skips, owner isolation, deferred replacement, routing/range cancellation and teardown.');
  } finally {await browser.close();}
}
check(process.argv[2]).catch(error=>{console.error(error);process.exitCode=1;});
