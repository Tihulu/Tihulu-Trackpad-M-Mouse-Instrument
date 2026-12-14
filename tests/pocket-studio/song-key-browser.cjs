// SPDX-License-Identifier: AGPL-3.0-or-later
// node tests/pocket-studio/song-key-browser.cjs http://localhost:8767/
const assert=require('node:assert/strict');
const browsers=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const browserName=process.env.UI_BROWSER||'chromium';
const originalId='sezen-aksu-gulumse';
const target={tonicMidi:57,scaleId:'classical.Major'};
const chord=[45,57,61,64];

(async()=>{
  const browser=await browsers[browserName].launch({executablePath:browserName==='chromium'?process.env.CHROME_BIN:undefined});
  const base=(process.argv[2]||'http://127.0.0.1:8767/').replace(/\/?$/,'/');
  const errors=[];
  try{
    const pocket=await browser.newPage({viewport:{width:375,height:812},hasTouch:true});
    pocket.setDefaultTimeout(8000);
    pocket.on('pageerror',error=>errors.push('Pocket: '+error.message));
    const stored=()=>pocket.evaluate(()=>JSON.parse(localStorage.getItem('tihulu-pocket-instrument-v1')));
    const choose=async()=>{
      await pocket.click('#open-pad-library');
      await pocket.selectOption('#library-family','all');
      await pocket.selectOption('#library-item',originalId);
    };
    const keyHost=pocket.locator('#library-song-key');
    await pocket.goto(base+'mobile-studio/');
    await pocket.waitForSelector('body[data-pocket-ready]');
    await choose();
    assert.match(await keyHost.locator('[data-song-key-label]').textContent(),/G.*Natural Minor \(OG\)/);
    await keyHost.locator('[data-song-key-root]').selectOption('9');
    await keyHost.locator('[data-song-key-scale]').selectOption('classical.Major');
    assert.match(await keyHost.locator('[data-song-key-label]').textContent(),/^A.*Major$/);
    assert.doesNotMatch(await pocket.textContent('#library-description'),/G minor|C-minor/);
    assert.ok(await pocket.locator('#pad-presets').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
    await pocket.click('#library-load');
    assert.deepEqual((await stored()).activeBank.songKey,target);
    assert.deepEqual((await stored()).activeBank.pads[0].notes,chord);
    assert.match(await pocket.textContent('#pocket-song-key'),/^A.*Major$/);
    await pocket.click('#open-pad-library');
    await pocket.fill('#library-name','Gülümse · A major');
    await pocket.click('#library-save');
    const personalId=await pocket.inputValue('#library-item');
    await pocket.click('#library-close');
    await choose();
    assert.match(await keyHost.locator('[data-song-key-label]').textContent(),/\(OG\)/);
    await pocket.click('#library-load');
    assert.deepEqual((await stored()).activeBank.pads[0].notes,[43,55,58,62]);
    await pocket.click('#open-pad-library');
    await pocket.selectOption('#library-family','mine');
    await pocket.selectOption('#library-item',personalId);
    await pocket.click('#library-load');
    await pocket.reload();
    await pocket.waitForSelector('body[data-pocket-ready]');
    assert.deepEqual((await stored()).activeBank.songKey,target);
    assert.deepEqual((await stored()).activeBank.pads[0].notes,chord);

    await pocket.click('[data-tab="trackpad"]');
    await pocket.click('#trackpad-match');
    assert.equal(await pocket.inputValue('#trackpad-root'),'9');
    assert.equal(await pocket.inputValue('#trackpad-scale'),'classical.Major');
    assert.deepEqual((await stored()).trackpad.songKey,target);
    await pocket.click('#trackpad-songs');
    await pocket.fill('#trackpad-song-search','gulumse');
    await pocket.click('[data-song="'+originalId+'"]');
    const trackpadKey=pocket.locator('#trackpad-song-key');
    assert.match(await trackpadKey.locator('[data-song-key-label]').textContent(),/\(OG\)/);
    await pocket.click('#tune-apply');
    assert.equal(await pocket.inputValue('#trackpad-root'),'7');
    assert.equal(await pocket.inputValue('#trackpad-scale'),'classical.Natural Minor');
    assert.ok(await pocket.isVisible('#trackpad-match'),'same song in a different key can still match the pad bank');
    await pocket.click('#trackpad-match');
    assert.equal(await pocket.inputValue('#trackpad-root'),'9');
    await pocket.click('#trackpad-tune-scale');
    await trackpadKey.locator('[data-song-key-original]').click();
    await trackpadKey.locator('[data-song-key-root]').selectOption('9');
    await trackpadKey.locator('[data-song-key-scale]').selectOption('classical.Major');
    for(const width of [320,375,820]){
      await pocket.setViewportSize({width,height:812});
      assert.ok(await pocket.locator('#scale-studio').evaluate(el=>el.scrollWidth<=el.clientWidth+1),'Trackpad picker overflow '+width);
    }
    await pocket.click('#tune-apply');
    await pocket.reload();
    await pocket.waitForSelector('body[data-pocket-ready]');
    await pocket.click('[data-tab="trackpad"]');
    assert.equal(await pocket.inputValue('#trackpad-root'),'9');
    assert.equal(await pocket.inputValue('#trackpad-scale'),'classical.Major');
    assert.match(await pocket.textContent('#trackpad-song-title'),/A.*Major/);

    const piano=await browser.newPage({viewport:{width:375,height:812},hasTouch:true});
    piano.setDefaultTimeout(8000);
    piano.on('pageerror',error=>errors.push('Piano: '+error.message));
    await piano.addInitScript(()=>{
      window.sent=[];window.held=new Set();
      const port={id:'key-test',name:'Key test MIDI',state:'connected',send(bytes){
        sent.push([...bytes]);const [status,note,velocity]=bytes,id=(status&15)+'.'+note;
        if((status&240)===144 && velocity)held.add(id);
        if((status&240)===128 || ((status&240)===144 && !velocity))held.delete(id);
      }};
      Object.defineProperty(navigator,'requestMIDIAccess',{value:async()=>({inputs:new Map(),outputs:new Map([[port.id,port]])})});
    });
    const pianoSaved=()=>piano.evaluate(()=>JSON.parse(localStorage.getItem('tihulu-scale-piano-v1')));
    await piano.goto(base+'scale-piano/');
    await piano.click('#openSongs');
    await piano.selectOption('#songChoice',originalId);
    const pianoKey=piano.locator('#songKeyChoice');
    assert.match(await pianoKey.locator('[data-song-key-label]').textContent(),/G.*Natural Minor \(OG\)/);
    await pianoKey.locator('[data-song-key-root]').selectOption('9');
    await pianoKey.locator('[data-song-key-scale]').selectOption('classical.Major');
    assert.doesNotMatch(await piano.textContent('#songPreview'),/G minor|C-minor/);
    await piano.click('#loadSong');
    assert.deepEqual((await pianoSaved()).songKey,target);
    await piano.reload();
    assert.match(await piano.textContent('#loadedSongDetails'),/^A.*Major/);
    assert.doesNotMatch(await piano.textContent('#loadedSongDetails'),/\(OG\)/);
    await piano.click('#connect');await piano.selectOption('#output','key-test');await piano.selectOption('#mode','midi');
    await piano.evaluate(()=>sent.length=0);
    await piano.locator('[data-song-chord="0"]').tap();
    assert.deepEqual(await piano.evaluate(()=>sent.filter(m=>(m[0]&240)===144 && m[2]>0).map(m=>m[1])),chord);
    assert.deepEqual(await piano.evaluate(()=>[...held]),[]);
    await piano.click('#openSongs');
    await pianoKey.locator('[data-song-key-root]').selectOption('9');
    await pianoKey.locator('[data-song-key-scale]').selectOption('classical.Major');
    await pianoKey.locator('[data-song-key-original]').click();
    assert.match(await pianoKey.locator('[data-song-key-label]').textContent(),/G.*Natural Minor \(OG\)/);
    await piano.click('#loadSong');
    assert.match(await piano.textContent('#loadedSongDetails'),/\(OG\)/);
    await piano.evaluate(()=>sent.length=0);
    await piano.locator('[data-song-chord="0"]').tap();
    assert.deepEqual(await piano.evaluate(()=>sent.filter(m=>(m[0]&240)===144 && m[2]>0).map(m=>m[1])),[43,55,58,62]);
    assert.deepEqual(await piano.evaluate(()=>[...held]),[]);
    await piano.click('#openSongs');
    await piano.selectOption('#songChoice','jazz-blue-bossa');
    await pianoKey.locator('[data-song-key-root]').selectOption('2');
    await piano.click('#loadSong');
    await piano.click('#songOrder');
    await piano.click('#pianoSets .ss-next');
    assert.equal(await piano.locator('[data-song-chord="0"] strong').textContent(),'Fm7');
    await piano.evaluate(()=>sent.length=0);
    await piano.locator('[data-song-chord="0"]').tap();
    assert.deepEqual(await piano.evaluate(()=>sent.filter(m=>(m[0]&240)===144 && m[2]>0).map(m=>m[1])),[53,56,60,63]);
    assert.deepEqual(await piano.evaluate(()=>[...held]),[]);
    // A deliberate comparison selected with the new controls is persistent.
    // A versionless legacy session still migrates even if a stale key remains.
    await piano.click('#openSongs');
    await piano.selectOption('#songChoice','ayriliq');
    await pianoKey.locator('[data-song-key-scale]').selectOption('az.bayati-shiraz');
    await piano.click('#loadSong');
    await piano.reload();
    assert.equal(await piano.inputValue('#scale'),'az.bayati-shiraz');
    assert.equal((await pianoSaved()).factorySongTuningVersion,1);
    assert.equal((await pianoSaved()).songKey.scaleId,'az.bayati-shiraz');
    await piano.evaluate(()=>{
      const key='tihulu-scale-piano-v1',state=JSON.parse(localStorage.getItem(key));
      delete state.factorySongTuningVersion;
      localStorage.setItem(key,JSON.stringify(state));
    });
    await piano.reload();
    assert.equal(await piano.inputValue('#scale'),'az.ayriliq-symbtr53');
    assert.equal((await pianoSaved()).songKey.scaleId,'az.ayriliq-symbtr53');
    assert.deepEqual(errors,[]);
    console.log('PASS Pocket and Scale Piano: G minor OG → A major, personal save/reload, Trackpad matching and independent picker, later jazz pages, exact MIDI notes and original restoration.');
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
