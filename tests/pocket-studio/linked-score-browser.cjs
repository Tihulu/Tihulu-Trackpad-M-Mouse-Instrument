// SPDX-License-Identifier: AGPL-3.0-or-later
// node tests/pocket-studio/linked-score-browser.cjs http://localhost:8765/mobile-studio/
const assert=require('node:assert/strict');
const {withPairedSong,heldNotes}=require('./network-clock-browser.cjs');

const songId='daft-punk-veridis-quo';
const directChords=[[50,57,62,65],[43,55,59,62]];
async function loadScore(studio,app){
  const fields=studio.locator(app==='gamepad'?'#player-accompaniment':'#accompanimentFields');
  // The static preset buttons can appear before the iframe binds its controls.
  await fields.locator('[aria-label="Arpeggiator"]').waitFor({state:'attached'});
  if(app==='gamepad'){
    await studio.locator('#song-presets').click();
    await studio.locator('#song-search').fill('Veridis');
    await studio.locator('#song-choice').selectOption(songId);
    await studio.locator('#song-load').click();
  }else{
    await studio.locator('#openPresets').click();
    await studio.locator('#presetGroup').selectOption('all');
    await studio.locator('#presetChoice').selectOption(songId);
    await studio.locator('#loadPreset').click();
    await studio.locator('#presetDialog').waitFor({state:'hidden'});
  }
  const details=fields.locator('xpath=ancestor::details[1]');
  if(!await details.evaluate(el=>el.open))await details.locator('summary').first().click();
  assert.equal(await studio.locator(app==='gamepad'?'#bpm':'#accompanimentBpm').inputValue(),'107');
  assert.equal(await fields.locator('.groove-picker select').first().inputValue(),'house');
  await fields.locator('[aria-label="Arpeggiator"]').selectOption('synthwave');
  await fields.locator('[aria-label="Bass"]').selectOption('groove');
  await fields.locator('.groove-picker select').last().selectOption('notes');
  await fields.locator('.drum-enable input').last().check();
  return studio.locator(app==='gamepad'?'#gamepad-song-sets':'#fingerSongSets');
}

function verify({frames,out},app){
  const commands=frames.filter(({bytes})=>String.fromCharCode(...bytes.slice(0,4))==='SEQ1')
    .map(({bytes})=>JSON.parse(new TextDecoder().decode(Uint8Array.from(bytes.slice(8)))));
  assert.deepEqual(commands.map(c=>c.type),['start','settings','stop'],app);
  const [first,update]=commands;
  assert.equal(first.bpm,107);
  assert.equal(first.steps.length,60);
  assert.equal(update.loop,!first.loop);
  assert.equal(update.steps,undefined,app+' retransmitted the score on a loop change');
  assert.equal(first.drumPattern.style,'house');
  assert.deepEqual(first.steps.slice(0,2).map(s=>s.notes),directChords);
  assert.ok(commands.every(c=>c.id===first.id && c.group===first.group));
  assert.ok(!frames.some(({bytes:[s]})=>s===1 || (s>=128 && s<160)),app+' duplicated score in the MIDI stream');
  const attacks=out.filter(({bytes:[s,,v]})=>(s&240)===0x90 && v);
  const chords=attacks.filter(({bytes:[s]})=>s===0x90);
  assert.deepEqual(chords.map(({bytes})=>bytes[1]),directChords.flat(),app);
  assert.ok(Math.abs(chords[4].at-chords[0].at-4*60000/107)<250,app+' lost the four-beat Dm');
  for(const [i,notes] of directChords.entries()){
    const downbeat=attacks.filter(e=>Math.abs(e.at-chords[4*i].at)<60);
    for(const [status,note] of [[0x91,notes[0]],[0x92,i?43:38],[0x99,36]]){
      assert.equal(downbeat.filter(({bytes:[s,n]})=>s===status && n===note).length,1,
        app+' expected one synchronized attack on MIDI channel '+(1+(status&15)));
    }
  }
  assert.deepEqual(heldNotes(out),[],app+' left notes on the DAW');
}

async function run(url){
  await withPairedSong(url,'computer',async(computer,phone)=>{
    await phone.waitForFunction(()=>document.querySelector('#peer-midi-stats').textContent.includes('Computer Sequencer'));
    for(const [part,channel] of [['chords',1],['arp',2],['bass',3],['drums',10]]){
      const route='#route-'+part;
      await phone.selectOption(route+'-mode','midi');
      await phone.selectOption(route+'-output','peer-midi');
      await phone.selectOption(route+'-channel',String(channel));
    }
    for(const app of ['gamepad','hand']){
      await phone.click('#pair-'+app);
      const panel=await loadScore(phone.frameLocator('#paired-frame'),app);
      await computer.evaluate(()=>{framesIn.length=0;logicOut.length=0;});
      await panel.locator('.ss-play').click();
      await computer.waitForFunction(()=>logicOut.some(({bytes:[s,n,v]})=>s===0x90 && n===50 && v));
      await panel.locator('.ss-loop').click();
      await computer.waitForFunction(()=>logicOut.some(({bytes:[s,n,v]})=>s===0x90 && n===43 && v));
      await panel.locator('.ss-stop').click();
      await computer.waitForFunction(()=>logicOut.some(({bytes:[s,n]})=>s===0x80 && n===43));
      const count=await computer.evaluate(()=>logicOut.length);
      await computer.waitForTimeout(400);
      const data=await computer.evaluate(()=>({frames:framesIn,out:logicOut}));
      assert.equal(data.out.length,count,app+' kept playing after Stop');
      verify(data,app);
      await phone.click('#paired-close');
      await phone.waitForSelector('#mixer[open]');
      assert.match(await phone.textContent('#peer-midi-stats'),/Computer Sequencer/);
    }
  });
  console.log('PASS one local QR pair for Gamepad and Hand, one 60-step Veridis Quo transfer each, four synchronized DAW channels, Stop, return to mixer.');
}
run(process.argv[2]).catch(e=>{console.error(e);process.exitCode=1;});
