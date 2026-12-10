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
        await page.selectOption('#song-tradition','Turkish / Anatolian');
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
    await page.selectOption('#degree-tradition','Turkish / Anatolian');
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
    assert.equal(await label(4),'G–B–D');
    await page.waitForTimeout(220);
    assert.ok(await page.evaluate(hz=>fixture.tones.some(t=>Math.abs(t.hz-hz)<.01&&!t.ended),p3Hz), 'Other player kept sustaining C4');
    await page.evaluate(()=>fixture.controllers[2].buttons[0]=0);
    await page.waitForFunction(hz=>fixture.tones.filter(t=>Math.abs(t.hz-hz)<.01).every(t=>t.ended),p3Hz);
    const frequencies = [55,55+17*12/53,55+31*12/53].map(n=>440*2**((n-69)/12));
    await page.evaluate(()=>fixture.controllers[3].buttons[4]=1);
    await page.waitForFunction(list=>fixture.audible() && list.every(hz=>fixture.tones.some(t=>Math.abs(t.hz-hz)<.01&&!t.ended)),frequencies);
    await page.evaluate(()=>fixture.controllers[3].buttons[4]=0);
    await page.waitForFunction(list=>list.every(hz=>fixture.tones.filter(t=>Math.abs(t.hz-hz)<.01).every(t=>t.ended)),frequencies);
    await page.click('#song-presets');
    await page.click('.song-save summary');
    await page.fill('#song-name','My Rast set');
    await page.click('#song-save-form button[type=submit]');
    assert.match(await page.locator('#song-status').innerText(),/Saved on this device/);
    const id = await page.locator('#song-choice').inputValue();
    await page.click('[data-close-modal]');
    await page.reload();
    assert.equal(await label(4),'G–B–D');
    await player(1); await choose(id); await page.click('#song-load');
    assert.equal(await label(4),'G–B–D');
    const recalled = (await config()).players;
    assert.deepEqual(recalled[1].buttons[4].notes,after[3].buttons[4].notes);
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
    // Exercise the real polling/assignment path through the selected Logic port.
    // A pitch-check probe alone cannot detect a broken pad or rounded chord.
    const playXbox=async (button,count)=>{
      await page.evaluate(index=>{fixture.packets.length=0;fixture.controllers[3].buttons[index]=1;},button);
      await page.waitForFunction(n=>fixture.packets.filter(b=>(b[0]&240)===144 && b[2]>0).length>=n,count);
      const packets=await page.evaluate(()=>fixture.packets.slice());
      await page.evaluate(index=>fixture.controllers[3].buttons[index]=0,button);
      await page.waitForFunction(n=>fixture.packets.filter(b=>(b[0]&240)===128).length>=n,count);
      return packets;
    };
    function wireNotes(packets) {
      const bends=Array(16).fill(null), notes=[];
      for(const [status,a,b] of packets) {
        const channel=status&15;
        if((status&240)===224)bends[channel]=a+128*b;
        if((status&240)===144 && b>0)notes.push({channel:channel+1,note:a,bend:bends[channel]});
      }
      return notes;
    }
    await page.selectOption('#pad-tuning-3','mpe');
    assert.equal((await config()).players[3].worldBank.midi,'mpe');
    assert.deepEqual((await config()).players.slice(0,3),afterJam.slice(0,3));
    assert.equal(await page.locator('#route-channel-3').isDisabled(),true);
    assert.equal(await page.inputValue('#route-channel-3'),'1');
    await page.click('#start-button');
    const pitches=afterJam[3].buttons[4].notes;
    const bent=pitches.map(n=>8192+Math.round((n-Math.round(n))*4096));
    const chord=wireNotes(await playXbox(4,3));
    assert.equal(new Set(chord.map(n=>n.channel)).size,3);
    assert.deepEqual(chord.map(n=>[n.note,n.bend]),pitches.map((n,i)=>[Math.round(n),bent[i]]));
    assert.ok(chord.every(n=>n.channel!==1 && n.channel!==10));
    await page.click('#session-button');await page.click('#logic-jam');
    await page.selectOption('#logic-channel','1');
    assert.equal(await page.locator('#apply-logic-jam').isDisabled(),true);
    assert.match(await page.locator('#logic-channel-table [role=status]').innerText(),/P4/);
    await page.selectOption('#logic-channel','3');
    assert.equal(await page.locator('#apply-logic-jam').isEnabled(),true);
    await page.click('[data-close-modal]');
    await player(3);await page.click('[data-view="play"]');
    await page.selectOption('#pad-tuning-3','melody');
    assert.equal(await page.inputValue('#midi-channel'),String(afterJam[3].channel));
    const top=pitches.length-1;
    assert.deepEqual(wireNotes(await playXbox(4,1)),[{channel:afterJam[3].channel,note:Math.round(pitches[top]),bend:bent[top]}]);
    await page.locator('.pad-card [data-edit-button="0"]').click();
    await page.selectOption('#mapping-type','note');
    await page.fill('#mapping-note','69');await page.fill('#mapping-cents','40');
    await page.selectOption('#mapping-mode','hold');assert.equal(await page.inputValue('#mapping-note'),'69.4');
    await page.click('#save-mapping');
    const melody=wireNotes(await playXbox(0,1));
    assert.deepEqual(melody,[{channel:afterJam[3].channel,note:69,bend:8192+Math.round(.4*4096)}]);
    await page.reload();
    assert.equal((await config()).players[3].worldBank.midi,'melody');
    assert.equal((await config()).players[3].buttons[0].note,69.4);
    await page.click('#midi-button');
    await page.click('#session-button');await page.click('#logic-jam');
    await page.selectOption('#logic-port','virtual-out');await page.click('#apply-logic-jam');
    assert.equal(await page.inputValue('#pad-tuning-3'),'melody');
    console.log('PASS: Xbox X chord (channel, note, bend)',chord,'and Xbox A melody',melody);
    await player(3);
    await page.click('[data-view="play"]');
    await page.click('#song-presets');
    await page.selectOption('#song-collection','popular');
    await page.selectOption('#song-choice','daft-punk-veridis-quo');
    assert.equal(await page.locator('#song-preview li').count(),12);
    const source=await page.locator('#song-preview a').first().getAttribute('href');
    await page.click('#song-load');
    assert.match(source,/^https:\/\//);
    assert.equal(await page.locator('.ss-source').getAttribute('href'),source);
    assert.equal(await page.locator('.ss-source').getAttribute('target'),'_blank');
    assert.match(await page.locator('#gamepad-song-sets h3').innerText(),/Veridis Quo/);
    const padLabels=()=>page.locator('.song-pads .pad-label').allTextContents();
    const firstCycle=['Dm','G','Am','F','Am/E'];
    assert.deepEqual(await padLabels(),[...firstCycle,...firstCycle,'Dm','G']);
    const veridis=(await config()).players[3].buttons;
    assert.deepEqual(veridis[0].notes,[50,57,62,65]);
    assert.deepEqual(veridis[4].notes,[40,52,57,60]);
    assert.deepEqual(await page.locator('.song-position').allTextContents(),Array.from({length:12},(_,i)=>String(i+1)));
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);

    // Start the audio/MIDI route from the song transport itself. Stopping a
    // timed note must release just that note, even with latch mode enabled.
    await page.selectOption('#pad-duration','toggle');
    await page.evaluate(()=>{fixture.packets.length=0;});
    await page.click('.ss-play');
    await page.waitForFunction(()=>fixture.packets.some(b=>(b[0]&240)===144 && b[2]>0));
    assert.equal(await page.locator('[data-pad="0"].pressed').count(),1);
    await page.click('.ss-stop');
    await page.waitForFunction(()=>fixture.packets.some(b=>(b[0]&240)===128));
    assert.equal(await page.locator('.music-pad.pressed,.music-pad.latched').count(),0);
    await page.selectOption('#pad-duration','hold');

    await page.click('.ss-edit summary');
    const count=await page.locator('.ss-order button').count();
    assert.ok(count>1);
    await page.selectOption('.ss-enqueue','1');
    await page.click('.ss-queue');
    assert.equal(await page.locator('.ss-order button').count(),count+1);
    await page.locator('.ss-order button').last().click();
    await page.click('.ss-remove');
    assert.equal(await page.locator('.ss-order button').count(),count);
    await page.click('.ss-set[data-page="0"]');
    await page.check('.ss-loop');
    await page.check('.ss-follow');
    await page.click('.ss-chord[data-step="11"]');
    await page.fill('.ss-beats','0.5');
    await page.click('.ss-replace');
    await page.click('.ss-edit summary');
    await page.evaluate(()=>{fixture.packets.length=0;fixture.controllers[3].buttons[15]=1;});
    await page.waitForSelector('.song-sets[data-page="1"]');
    assert.equal(await page.locator('[data-pad="15"].pressed').count(),1);
    const held=await page.evaluate(()=>fixture.packets.slice());
    assert.equal(wireNotes(held).length,1);
    assert.equal(held.filter(b=>(b[0]&240)===128).length,0);
    await page.evaluate(()=>fixture.controllers[3].buttons[15]=0);
    await page.waitForFunction(()=>fixture.packets.some(b=>(b[0]&240)===128));
    assert.equal((await config()).players[3].songPage,1);
    await page.click('.ss-edit summary');
    await page.click('.ss-chord[data-step="0"]');
    await page.selectOption('.ss-symbol','3');
    await page.click('.ss-replace');
    assert.equal(await label(0),'F');
    assert.equal(await page.locator('.map-row[data-edit-button="0"] .map-row-value span').innerText(),'F');
    await page.click('.ss-edit summary');
    await page.locator('.pad-card [data-edit-button="13"]').click();
    await page.fill('#pad-label','My second set');
    await page.click('#save-mapping');
    await page.click('.ss-prev');
    assert.equal(await label(13),'Am/E');
    await page.click('.ss-next');
    assert.equal(await label(13),'My second set');
    await page.reload();
    await page.waitForSelector('.song-sets[data-page="1"][data-playing="false"]');
    assert.ok(await page.isChecked('.ss-loop'));
    await page.click('.ss-prev');
    assert.equal(await label(0),'Dm');
    await page.click('.ss-next');
    assert.equal(await label(0),'F');
    assert.equal(await label(13),'My second set');
    await page.click('.ss-prev');
    await page.click('[data-output="internal"][data-player="3"]');
    await page.keyboard.down('z');
    await page.waitForSelector('[data-pad="12"].pressed');
    await page.keyboard.up('z');
    await page.waitForSelector('[data-pad="12"].pressed',{state:'detached'});
    await page.click('.ss-play');
    await page.waitForSelector('[data-pad="0"].pressed');
    await page.click('#panic-button');
    assert.equal(await page.locator('.song-sets').getAttribute('data-playing'),'false');
    assert.equal(await page.locator('.music-pad.pressed').count(),0);
    await page.selectOption('#pad-preset','notes');
    assert.equal(await page.locator('.song-sets').count(),0);
    assert.equal(await page.locator('.music-pad').count(),8);
    console.log('PASS: 12 ordered song pads, source, MIDI auto play/stop, queue editing, D-pad hold across sets, recall and panic.');
    assert.deepEqual(errors,[]);
    console.log('PASS: four virtual controllers, isolated held note, audible three-note Rast tuning (Hz)',frequencies,'save/reload, cross-player recall, EN/TR.');
  } finally {await browser.close();}
}
main(process.argv[2]).catch(error=>{console.error(error);process.exitCode=1;});
