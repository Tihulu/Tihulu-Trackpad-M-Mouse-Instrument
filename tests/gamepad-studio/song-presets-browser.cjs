// SPDX-License-Identifier: AGPL-3.0-or-later
// node song-presets-browser.cjs http://localhost:8000/gamepad-studio/
const assert = require('node:assert/strict');
const {chromium} = require('playwright');

function installFixture() {
  const controllers = Array.from({length:4}, (_,i) => ({
    id:'Virtual Xbox '+i, index:i, connected:true, mapping:'standard',
    buttons:Array(17).fill(0), axes:[0,0,0,0]
  }));
  Object.defineProperty(navigator, 'getGamepads', {value:() => controllers});
  const packets=[];
  const port={id:'virtual-out',type:'output',name:'Logic Pro Virtual In',state:'connected',send:bytes=>packets.push([...bytes])};
  Object.defineProperty(navigator,'requestMIDIAccess',{value:async()=>({inputs:new Map(),outputs:new Map([[port.id,port]])})});
  const tones = [];
  const meters = [];
  const create = BaseAudioContext.prototype.createOscillator;
  BaseAudioContext.prototype.createOscillator = function() {
    const osc = create.call(this);
    const tone = {hz:0, ended:false};
    const set = osc.frequency.setValueAtTime.bind(osc.frequency);
    osc.frequency.setValueAtTime = (hz,time) => {
      tone.hz = hz;
      return set(hz,time);
    };
    osc.addEventListener('ended', () => tone.ended = true);
    tones.push(tone);
    return osc;
  };
  const connect = AudioNode.prototype.connect;
  AudioNode.prototype.connect = function(to,...rest) {
    if (to instanceof AudioDestinationNode) {
      const meter = this.context.createAnalyser();
      meter.fftSize = 512;
      connect.call(this,meter);
      meters.push(meter);
    }
    return connect.call(this,to,...rest);
  };
  window.fixture = {
    tones, controllers, packets,
    audible:() => meters.some(m => {
      const buffer = new Float32Array(m.fftSize);
      m.getFloatTimeDomainData(buffer);
      return buffer.some(v => Math.abs(v) > .0001);
    })
  };
}

async function main(url) {
  assert.ok(url,'Supply the local or published Gamepad Studio URL');
  const browser = await chromium.launch({executablePath:process.env.CHROME_BIN});
  try {
    const context = await browser.newContext({viewport:{width:390,height:844}});
    await context.addInitScript(installFixture);
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', e=>errors.push(e.message));
    const player = n => page.click('[data-select-player="' + n + '"]');
    const choose = async id => {
      await page.click('#song-presets');
      if(id==='yine-bir-gulnihal'){
        await page.selectOption('#song-collection','world');
        await page.selectOption('#song-tradition','Turkish / Ottoman');
      } else await page.selectOption('#song-collection','mine');
      await page.selectOption('#song-choice',id);
    };
    const config = () => page.evaluate(()=>JSON.parse(localStorage.getItem('tihulu-gamepad-studio-v1')));
    const label = i => page.locator('[data-pad="' + i + '"] .pad-label').innerText();

    await page.goto(url);
    await page.waitForFunction(()=>document.querySelector('#connection-count')?.textContent.startsWith('4/4'));
    await player(3);
    await page.click('#song-presets');
    assert.equal(await page.locator('#song-choice-row').isVisible(),false);
    await page.selectOption('#song-collection','world');
    await page.selectOption('#song-tradition','Japan');
    await page.selectOption('#song-choice','repertoire-asia.koto-m0420');
    assert.match(await page.locator('#song-choice option:checked').innerText(),/Sakura Sakura/);
    await page.selectOption('#song-collection','jazz');
    await page.selectOption('#song-jazz','microtonal-jazz');
    assert.deepEqual((await page.locator('#song-choice option').evaluateAll(opts=>opts.map(o=>o.value).filter(Boolean))).sort(),
      ['e-half-flat-blues','lost-spirit-31','menba-bayat']);
    await page.click('[data-close-modal]');
    for(let i=0;i<8;i++){
      await page.locator('.pad-card [data-edit-button="'+i+'"]').click();
      assert.equal(await page.locator('#modal').isVisible(),true);
      assert.equal(await page.evaluate(()=>fixture.tones.length),0);
      await page.click('[data-close-modal]');
    }
    await page.locator('.pad-card [data-edit-button="0"]').click();
    await page.selectOption('#mapping-type','chord');
    assert.doesNotMatch(await page.locator('#degree-library summary').innerText(),/Nih|Kimseye/);
    await page.click('#degree-library summary');
    await page.selectOption('#degree-collection','world');
    await page.selectOption('#degree-tradition','Turkish / Ottoman');
    await page.selectOption('#degree-scale','tr.nihavend-song53');
    await page.selectOption('#degree-tonic','55');
    await page.selectOption('#edit-voicing','thirds');
    await page.click('#use-world-degree');
    const exact = (await page.inputValue('#custom-notes')).split(',').map(Number);
    await page.selectOption('#mapping-octave','4');
    const raised = (await page.inputValue('#custom-notes')).split(',').map(Number);
    assert.deepEqual(raised,exact.map(n=>n+12));
    await page.fill('[data-voice-cents="1"]','-15.55');await page.locator('[data-voice-cents="1"]').press('Tab');
    const edited=(await page.inputValue('#custom-notes')).split(',').map(Number);
    assert.equal(edited[0],raised[0]);assert.equal(edited[1],Math.round(raised[1])-.1555);assert.equal(edited[2],raised[2]);
    await page.fill('#pad-label','My tuned chord');await page.click('#save-mapping');
    assert.equal(await label(0),'My tuned chord');await page.reload();
    assert.deepEqual((await config()).players[3].buttons[0].notes,edited);
    await page.locator('.pad-card [data-edit-button="0"]').click();
    assert.equal(await page.inputValue('#pad-label'),'My tuned chord');
    await page.click('[data-close-modal]');
    await player(2);
    await page.selectOption('#role-select','pads');
    await page.click('#start-button');
    await page.evaluate(()=>fixture.controllers[2].buttons[0]=1);
    const p3Hz = 440 * 2**((60-69)/12);
    await page.waitForFunction(hz=>fixture.tones.some(t=>Math.abs(t.hz-hz)<.01&&!t.ended),p3Hz);
    await player(3);
    await page.selectOption('#pad-preset','bass-seq');
    const before = (await config()).players;
    await choose('yine-bir-gulnihal');
    assert.match(await page.locator('#song-choice option:checked').evaluate(option=>option.parentElement.label),/^Songs$|^Song arrangements$/);
    assert.match(await page.locator('#song-preview').innerText(),/Segâh/);
    assert.equal(await page.locator('#song-preview a').count(),1);
    assert.ok(await page.evaluate(()=>document.querySelector('dialog').scrollWidth <= document.querySelector('dialog').clientWidth));
    await page.click('#song-load');
    const after = (await config()).players;
    assert.deepEqual(after.slice(0,3),before.slice(0,3));
    assert.equal(after[3].padPreset,'custom'); assert.equal(after[3].sequence,undefined);
    assert.equal(await label(2),'G–B–D');
    await page.waitForTimeout(220);
    assert.ok(await page.evaluate(hz=>fixture.tones.some(t=>Math.abs(t.hz-hz)<.01&&!t.ended),p3Hz), 'Other player kept sustaining C4');
    await page.evaluate(()=>fixture.controllers[2].buttons[0]=0);
    await page.waitForFunction(hz=>fixture.tones.filter(t=>Math.abs(t.hz-hz)<.01).every(t=>t.ended),p3Hz);
    const frequencies = [55,55+17*12/53,55+31*12/53].map(n=>440*2**((n-69)/12));
    await page.evaluate(()=>fixture.controllers[3].buttons[2]=1);
    await page.waitForFunction(list=>fixture.audible() && list.every(hz=>fixture.tones.some(t=>Math.abs(t.hz-hz)<.01&&!t.ended)),frequencies);
    await page.evaluate(()=>fixture.controllers[3].buttons[2]=0);
    await page.waitForFunction(list=>list.every(hz=>fixture.tones.filter(t=>Math.abs(t.hz-hz)<.01).every(t=>t.ended)),frequencies);
    await page.click('#song-presets');
    await page.click('.song-save summary');
    await page.fill('#song-name','My Rast set');
    await page.click('#song-save-form button[type=submit]');
    assert.match(await page.locator('#song-status').innerText(),/Saved on this device/);
    const id = await page.locator('#song-choice').inputValue();
    await page.click('[data-close-modal]');
    await page.reload();
    assert.equal(await label(2),'G–B–D');
    await player(1); await choose(id); await page.click('#song-load');
    assert.equal(await label(2),'G–B–D');
    const recalled = (await config()).players;
    assert.deepEqual(recalled[1].buttons[2].notes,after[3].buttons[2].notes);
    assert.deepEqual(recalled[3],after[3]);
    await choose(id);
    await page.click('.song-save summary');
    await page.fill('#song-name','Rehearsal 2');
    await page.click('#song-replace');
    assert.equal(await page.locator('#song-choice').inputValue(),id);
    assert.equal(await page.locator('#song-choice option:checked').innerText(),'Rehearsal 2');
    await page.reload();
    await choose(id);
    assert.equal(await page.locator('#song-choice option:checked').innerText(),'Rehearsal 2');
    await page.click('[data-close-modal]');
    await page.click('#language-button');
    assert.equal(await page.locator('#song-presets').innerText(),'Şarkı presetleri');
    await choose('yine-bir-gulnihal');
    assert.match(await page.locator('#song-tradition option:checked').innerText(),/Türk/);
    assert.match(await page.locator('#song-preview').innerText(),/Girişte/);
    await page.selectOption('#song-collection','mine');
    await page.selectOption('#song-choice',id);
    await page.click('#song-delete');
    assert.match(await page.locator('#song-status').innerText(),/Rehearsal 2/);
    await page.click('#song-delete-confirm');
    assert.equal(await page.locator('#song-choice option').evaluateAll((rows,id)=>rows.some(o=>o.value===id),id),false);
    assert.deepEqual((await config()).players.map(p=>p.buttons),recalled.map(p=>p.buttons));
    await page.reload(); await page.click('#song-presets');
    assert.equal(await page.locator('#song-choice option').evaluateAll((rows,id)=>rows.some(o=>o.value===id),id),false);
    await page.click('[data-close-modal]');
    await page.click('#midi-button');
    const beforeJam=(await config()).players;
    await page.click('#session-button');await page.click('#logic-jam');
    await page.selectOption('#logic-port','virtual-out');await page.click('#apply-logic-jam');
    const afterJam=(await config()).players;
    for(let i=0;i<4;i++){
      assert.deepEqual(afterJam[i].buttons,beforeJam[i].buttons);
      assert.deepEqual(afterJam[i].worldBank,beforeJam[i].worldBank);
      assert.equal(afterJam[i].output,'midi');
    }
    await page.selectOption('#pitch-check-player','3');
    const member=afterJam[3].worldBank.members[0];
    await page.click('#midi-pitch-check button');
    await page.waitForFunction(ch=>fixture.packets.filter(b=>b[0]===0x80+ch-1 && b[1]===69).length===2,member);
    assert.ok(await page.evaluate(ch=>fixture.packets.some(b=>b[0]===0xe0+ch-1 && Math.abs((b[1]+128*b[2])-(8192+.2*8191))<1),member));
    assert.deepEqual(errors,[]);
    console.log('PASS: four virtual controllers, isolated held note, audible three-note Rast tuning (Hz)',frequencies,'save/reload, cross-player recall, EN/TR.');
  } finally {await browser.close();}
}
main(process.argv[2]).catch(error=>{console.error(error);process.exitCode=1;});
