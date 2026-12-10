// SPDX-License-Identifier: AGPL-3.0-or-later
// node tests/gamepad-studio/sequence-latch-browser.cjs http://localhost:8000/gamepad-studio/
const assert=require('node:assert/strict');
const {chromium}=require('playwright');

async function check(url) {
  const browser=await chromium.launch({executablePath:process.env.CHROME_BIN});
  try {
    const p=await browser.newPage();p.setDefaultTimeout(6000);
    await p.addInitScript(()=>{
      window.wire=[];
      const port={id:'qa',type:'output',name:'QA',state:'connected',open:async()=>{},send:m=>wire.push([...m])};
      Object.defineProperty(navigator,'requestMIDIAccess',{value:async()=>Object.assign(new EventTarget(),{inputs:new Map(),outputs:new Map([['qa',port]])})});
    });
    await p.goto(url);
    await p.evaluate(async()=>{
      const {createPlayer}=await import('./core.js'),players=[0,1,2,3].map(createPlayer);
      const player=players[1];
      Object.assign(player,{role:'pads',padPreset:'bass-seq',channel:2,output:'midi',midiOutput:'qa',sequence:{pattern:'root',rate:'1/16',source:1},accompaniment:{source:1,arp:'up',dry:false}});
      player.buttons[0]={type:'chord',notes:[60,64,67],mode:'hold'};
      player.buttons[1]={type:'chord',notes:[62,65,69],mode:'hold'};
      localStorage.setItem('tihulu-gamepad-studio-v1',JSON.stringify({version:1,players,selected:1,bpm:200,lang:'en'}));
    });
    await p.reload();await p.click('#midi-button');await p.click('#start-button');
    const tile=i=>p.locator('[data-pad="'+i+'"]');
    const switcher=p.locator('[data-source-latch=sequence]'),backing=p.locator('[data-source-latch=accompaniment]');
    async function windowOfNotes(){
      const from=await p.evaluate(()=>wire.length);await p.waitForTimeout(380);
      return p.evaluate(from=>wire.slice(from).filter(([s,,v])=>s===145&&v>0).map(m=>m[1]),from);
    }
    await tile(0).focus();await p.keyboard.down('a');assert.ok((await windowOfNotes()).includes(36));await p.keyboard.up('a');
    assert.deepEqual(await windowOfNotes(),[]);
    await switcher.check();await tile(0).click();
    let notes=await windowOfNotes();assert.ok(notes.includes(36)&&notes.some(n=>[60,64,67].includes(n)));
    assert.equal(await tile(0).getAttribute('aria-description'),'Sequencer chord latched');
    await tile(1).click();notes=await windowOfNotes();
    assert.ok(notes.includes(38)&&notes.some(n=>[62,65,69].includes(n)));assert.ok(!notes.some(n=>[36,60,64,67].includes(n)));
    await p.click('#sustain-button');assert.equal(await p.getAttribute('#sustain-button','aria-pressed'),'true');
    await tile(1).click();assert.deepEqual(await windowOfNotes(),[]);
    assert.equal(await p.getAttribute('#sustain-button','aria-pressed'),'true','releasing sequencer latch should leave CC64 alone');
    await p.click('#sustain-button');
    const pedal=p.locator('[data-pedal-hold]');await pedal.focus();await p.keyboard.down('Enter');
    assert.equal(await pedal.getAttribute('aria-pressed'),'true');await p.keyboard.up('Enter');
    assert.equal(await pedal.getAttribute('aria-pressed'),'false');
    await p.locator('summary').filter({hasText:/^Accompaniment$/}).click();
    assert.equal(await backing.isChecked(),true);await backing.uncheck();assert.equal(await switcher.isChecked(),false);
    const option=(field,panel='sequence')=>p.locator(`[data-transitions=${panel}] [data-transition=${field}]`);
    const smooth=option('smooth'), ms=option('toleranceMs'), strike=option('retriggerCommon');
    assert.equal(await ms.inputValue(),'50');assert.ok(await ms.isDisabled());
    assert.equal(await strike.isChecked(),false);
    await option('retriggerCommon','accompaniment').check();
    assert.ok(await strike.isChecked());assert.equal(await smooth.isChecked(),false);
    await option('smooth','accompaniment').check();
    assert.ok(await smooth.isChecked());assert.ok(await ms.isEnabled());
    await ms.fill('62');await ms.blur();
    assert.equal(await option('toleranceMs','accompaniment').inputValue(),'62');
    await p.selectOption('#sequence-source','2');
    assert.equal(await smooth.isChecked(),false);assert.equal(await strike.isChecked(),false);
    assert.ok(await option('smooth','accompaniment').isChecked());
    await p.selectOption('#sequence-source','1');
    await backing.check();await p.reload();assert.equal(await switcher.isChecked(),true);
    assert.ok(await smooth.isChecked());assert.ok(await strike.isChecked());assert.equal(await ms.inputValue(),'62');
    await p.click('#midi-button');await p.click('#start-button');assert.deepEqual(await windowOfNotes(),[],'reload arms the setting without reviving sound');
    await tile(0).click();await p.click('#panic-button');assert.deepEqual(await windowOfNotes(),[]);
    assert.equal(await tile(0).getAttribute('aria-description'),null);
    await p.setViewportSize({width:375,height:800});await p.click('#language-button');
    const controls=p.locator('[data-transitions=sequence]');
    assert.match(await controls.innerText(),/Yumuşak geçiş/);
    assert.match(await controls.innerText(),/Ortak notaları yeniden çal/);
    assert.ok(await controls.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
    assert.equal(await ms.inputValue(),'62');
    console.log('Passed held and latched bass+arp, C→Dm replacement and same-pad stop with MIDI, independent CC64, per-source transition controls in both panels, reload and Panic.');
  } finally {await browser.close();}
}
check(process.argv[2]).catch(e=>{console.error(e);process.exitCode=1;});
