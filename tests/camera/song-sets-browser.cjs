// SPDX-License-Identifier: AGPL-3.0-or-later
// node tests/camera/song-sets-browser.cjs http://localhost:8000/camera/
const assert=require('node:assert/strict');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE || 'playwright');

// Observe MIDI at the receiver. A release of a different source must not
// silence held notes, and stale timers must never send new notes after panic.
function installDevices() {
  const sounding=window.sounding=new Set();
  const bends=window.bends=new Map();
  const port=Object.assign(new EventTarget(),{name:'Hand output',id:'test',state:'connected',type:'output',
    async open(){return this;},
    send([status,pitch,value]) {
      const channel=status&15, message=status&240, key=channel*128+pitch;
      if (message===224) bends.set(channel,(pitch+128*value-8192)/4096);
      if (message===144 && value) sounding.add(key);
      if (message===128 || message===144 && !value) sounding.delete(key);
      if (message===176 && (pitch===120 || pitch===123))
        for (const note of sounding) if ((note>>7)===channel) sounding.delete(note);
    }});
  Object.defineProperty(navigator,'requestMIDIAccess',{value:async()=>Object.assign(new EventTarget(),
    {inputs:new Map(),outputs:new Map([[port.id,port]])})});
  navigator.mediaDevices.getUserMedia=async()=>{
    const canvas=document.createElement('canvas');
    const ctx=canvas.getContext('2d');
    const stream=canvas.captureStream(25);
    const timer=setInterval(()=>ctx.fillRect(0,0,300,150),40);
    stream.addEventListener('inactive',()=>clearInterval(timer),{once:true});
    return stream;
  };
}

// The mapper sees a continuous five-finger shape, then a fist. Real frame
// delivery, debounce, gesture output and accompaniment still run in the app.
const detector=`export function loadPlayerTracker(){
  return {close(){},detect(){
    const pts=Array.from({length:21},()=>({x:.5,y:.5,z:0}));
    pts[0].y=.7;
    for(const i of [5,9,13,17]){
      const x=.5+(i-11)*.01;
      for(let j=0;j<4;j++)pts[i+j]={x,y:.5-.06*j,z:0};
      if(window.fist)pts[i+3].y=.5;
    }
    pts[4].x=window.fist ? .5 : .36;
    return {landmarks:[pts]};
  }};
}`;

async function check(url) {
  const browser=await chromium.launch({executablePath:process.env.CHROME_BIN});
  const page=await browser.newPage({viewport:{width:390,height:890}});
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.addInitScript(installDevices);
  await page.route('**/standalone-tracker*.mjs',route=>route.fulfill({contentType:'application/javascript',body:detector}));
  page.setDefaultTimeout(6000);
  const select=(id,v)=>page.selectOption(id,v);
  const click=id=>page.locator(id).click();
  const sounding=()=>page.evaluate(()=>[...window.sounding].map(n=>n%128).sort((a,b)=>a-b));
  const concert=()=>page.evaluate(()=>[...window.sounding].map(n=>n%128+(window.bends.get(n>>7)||0)).sort((a,b)=>a-b));
  const labels=()=>page.locator('#fingerLegend .fingerChord').allTextContents();
  const stageLabels=()=>page.locator('#songFingerBank strong').allTextContents();
  const sets=page.locator('.song-sets');
  const active=pageIndex=>page.locator('.song-sets[data-page="'+pageIndex+'"]').waitFor();
  const chooseOutput=async()=>{
    await select('#output','midi');
    await click('#scan');await select('#port','test');
  };
  try {
    await page.goto(url);
    // Build a free sequence without loading a song. The camera supplies a
    // single debounced attack even when the hand stays open for many frames.
    await select('#layout','fingerChords');
    await click('#proView');await click('#fingerLegend button[data-finger="1"]');
    await page.fill('#finger1-name','My opening');await page.press('#finger1-name','Tab');
    await select('#finger1-mode','intervals');
    await page.fill('#finger1-notes','0, 4.125, 7');await page.press('#finger1-notes','Tab');
    await chooseOutput();
    const custom=page.locator('#handCustomSets');
    const customRows=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('tihulu.customSets.v1:hand')).sets[0].steps);
    await click('.cs-toggle');
    assert.equal(await custom.locator('.cs-pad option').count(),6);
    await page.fill('.cs-beats','2');await click('.cs-add');
    const opening=(await customRows())[0];
    assert.equal(opening.label,'My opening');assert.equal(opening.beats,2);
    assert.deepEqual(opening.notes,[60,64.125,67]);
    await click('.cs-record');await click('#start');
    await page.waitForFunction(()=>JSON.parse(localStorage.getItem('tihulu.customSets.v1:hand')).sets[0].steps.length===2);
    await page.waitForTimeout(340);
    const saved=await customRows();
    assert.equal(saved.length,2);assert.equal(saved[1].beats,2);assert.equal(saved[1].index,4);
    assert.deepEqual(await sounding(),saved[1].notes);
    await click('.cs-record');await click('.cs-play');await page.locator('.fingerChip.setPlaying').waitFor();
    assert.deepEqual(await concert(),[...new Set([...opening.notes,...saved[1].notes])].sort((a,b)=>a-b));
    await click('.cs-stop');assert.deepEqual(await sounding(),saved[1].notes);
    await click('#stop');await page.locator('#layout:enabled').waitFor();
    assert.deepEqual(await sounding(),[]);
    await page.reload();await custom.locator('.cs-play').waitFor();
    assert.deepEqual(await customRows(),saved);
    await select('#layout','note');assert.ok(!await custom.isVisible());
    // Saved pitches must still request bend channels in another layout.
    await select('#layout','chord');assert.ok(await custom.isVisible());
    await chooseOutput();
    await click('.cs-play');await page.waitForFunction(()=>window.sounding.size>0);
    assert.deepEqual(await concert(),opening.notes);
    await click('#stop');await page.locator('#layout:enabled').waitFor();
    assert.deepEqual(await sounding(),[]);
    await click('#basicView');
    await click('#openPresets');await select('#presetGroup','popular');
    await select('#presetChoice','radiohead-creep');await click('#loadPreset');
    await active(0);
    assert.match(await page.locator('.ss-source').getAttribute('href'),/^https:\/\//);
    const first=await labels();
    assert.deepEqual(first,['G','B/F#','C/G','Cm/G','G']);
    assert.equal(await sets.locator('.ss-set').count(),2);
    await click('.ss-next');await active(1);
    const second=await labels();
    assert.deepEqual(second.slice(0,3),['B/F#','C/G','Cm/G']);
    await click('.ss-set[data-page="0"]');await active(0);
    await click('.ss-prev');
    assert.deepEqual(await labels(),second);

    // Edit this set, then leave it and restore it from both forms of storage.
    await click('#proView');await click('#fingerLegend button[data-finger="1"]');
    await page.fill('#finger1-name','My voicing');await page.press('#finger1-name','Tab');
    await click('#switchHandSets');
    assert.ok(await custom.isVisible());assert.deepEqual(await customRows(),saved);
    assert.ok(!await sets.isVisible());
    await click('#switchHandSets');await active(1);
    assert.equal((await labels())[0],'My voicing');
    await click('.ss-prev');assert.deepEqual(await labels(),first);
    await click('.ss-next');assert.equal((await labels())[0],'My voicing');
    await click('#openPresets');await page.fill('#presetName','Set test');await click('#savePreset');
    await click('#closePresets');
    await page.reload();await active(1);
    assert.equal((await labels())[0],'My voicing');
    await click('.ss-prev');await click('#openPresets');await select('#presetGroup','mine');
    await click('#loadPreset');await active(1);
    assert.equal((await labels())[0],'My voicing');

    await chooseOutput();
    await click('.ss-play');await page.locator('.fingerChip.setPlaying').waitFor();
    assert.ok((await sounding()).length>1);
    await click('.ss-next');await active(0);
    assert.equal(await sets.getAttribute('data-playing'),'true');
    assert.deepEqual(await sounding(),[43,55,59,62]);
    await click('.ss-stop');assert.deepEqual(await sounding(),[]);
    await page.locator('#layout:enabled').waitFor();

    // Imported chords past the first five (including repeated symbols and
    // a short final set) must work on stage and map back to the camera.
    await page.evaluate(async()=>{
      const {makeImportedSong}=await import('./song-import-core.mjs');
      const {saveImportedSong}=await import('./song-import.mjs');
      const parsed={sequence:['C','Am','C','G','F','Dm','E','A','F','G','B','Em'],url:'https://akorlar.com/demo'};
      saveImportedSong(makeImportedSong(parsed,{id:'imported-hand-test',title:'Test',bpm:240}));
    });
    await click('#openStage');await select('#stageCollection','imported');
    await select('#stagePiece','imported-hand-test');await click('#performPiece');await active(0);
    assert.deepEqual(await stageLabels(),['C','Am','C','G','F']);
    assert.deepEqual(await labels(),await stageLabels());
    await click('.ss-next');assert.deepEqual(await stageLabels(),['Dm','E','A','F','G']);
    assert.deepEqual(await labels(),await stageLabels());
    await click('.ss-next');await active(2);
    assert.deepEqual((await stageLabels()).slice(0,2),['B','Em']);
    assert.equal(await page.locator('#songProgression button').count(),2);
    await click('.ss-edit summary');await click('.ss-loop');await click('.ss-follow');
    await page.fill('.ss-beats','1.5');await click('.ss-replace');
    assert.equal(await page.locator('#songSeek').getAttribute('max'),String(96*(1.5+4)-1));
    await click('.ss-add');assert.equal(await page.locator('#songProgression button').count(),3);
    await click('.ss-delete');assert.equal(await page.locator('#songProgression button').count(),2);
    await click('.ss-queue');assert.equal(await page.locator('.ss-queue-item').count(),4);
    await click('.ss-remove');assert.equal(await page.locator('.ss-queue-item').count(),3);
    await click('.ss-full');
    await click('#cameraLanguage');
    assert.match(await page.innerText('.ss-play'),/Çal/);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
    await click('#cameraLanguage');

    // Use brief, non-integral beat lengths for all steps, then check timed
    // playback across two boundaries and a loop back to the first set.
    const seed=await page.evaluate(()=>{
      const key='tihulu.songOrder.v1:hand:5:imported-hand-test';
      const plan=JSON.parse(localStorage.getItem(key));
      for(const pair of plan.steps) pair[1]=.4;
      localStorage.setItem(key,JSON.stringify(plan));
      return plan;
    });
    assert.ok(seed.loop && seed.follow);
    await click('#freeWorkspace');await active(0);
    assert.equal(await page.locator('#stageSongSets').isVisible(),false);
    await click('#openStage');await click('#performPiece');await active(0);
    await click('.ss-play');await active(1);await active(2);await active(0);
    assert.equal(await sets.getAttribute('data-playing'),'true');
    await click('#songPanic');await page.waitForTimeout(340);
    assert.deepEqual(await sounding(),[]);
    assert.equal(await sets.getAttribute('data-playing'),'false');

    // A physical pad + release changes the bank once. The score and queue
    // use independent transports and must yield to each other cleanly.
    const pad=page.locator('#songFingerBank button').nth(4);
    await pad.focus();await page.keyboard.down('Enter');
    assert.ok((await sounding()).length>1);
    await page.keyboard.up('Enter');await active(1);
    assert.deepEqual(await sounding(),[]);
    await click('#songPlay');await page.locator('#songPause:enabled').waitFor();
    await click('.ss-play');await page.locator('#songPause:disabled').waitFor();
    await click('#songPanic');
    assert.deepEqual(await sounding(),[]);

    // Camera frames repeat continuously. Only the first stable observation
    // may advance the bank. A fist and panic must both leave the port quiet.
    await click('.ss-set[data-page="0"]');await click('#songCamera');await active(1);
    await page.waitForTimeout(400);assert.equal(await sets.getAttribute('data-page'),'1');
    assert.ok((await sounding()).length>1);
    await page.evaluate(()=>window.fist=true);await page.waitForTimeout(460);
    assert.deepEqual(await sounding(),[]);
    await click('#songPanic');
    await click('#freeWorkspace');await active(0);
    await click('#openPresets');await select('#presetGroup','all');
    await select('#presetChoice','kimseye-etmem-sikayet');await click('#songWorkspace');
    await page.locator('#songPlay').waitFor();
    assert.equal(await sets.count(),0,'The full score retains its section banks');
    assert.deepEqual(errors,[]);
    console.log('Hand sets: free capture, tuned playback, stage, saved edits, imports, gestures, practice, MIDI and panic passed.');
  } catch (error) {
    console.error(errors,await page.evaluate(()=>['#songStatus','#status','#presetNotice','#stageNotice','.ss-position','#cameraStats','#hands']
      .map(s=>document.querySelector(s)?.textContent)));
    throw error;
  } finally {await browser.close();}
}
check(process.argv[2]).catch(error=>{console.error(error);process.exitCode=1;});
