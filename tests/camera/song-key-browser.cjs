// node tests/camera/song-key-browser.cjs http://127.0.0.1:8767/camera/
const assert=require('node:assert/strict');
const browsers=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const browserName=process.env.UI_BROWSER||'chromium';

async function main(url){
  const browser=await browsers[browserName].launch({executablePath:browserName==='chromium'?process.env.CHROME_BIN:undefined});
  try{
    const page=await browser.newPage({viewport:{width:390,height:844}}),errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    await page.addInitScript(()=>{
      window.sent=[];
      const port=Object.assign(new EventTarget(),{name:'Song key output',id:'key-test',state:'connected',type:'output',async open(){return this;},send(bytes){window.sent.push([...bytes]);}});
      Object.defineProperty(navigator,'requestMIDIAccess',{value:async()=>Object.assign(new EventTarget(),{inputs:new Map(),outputs:new Map([[port.id,port]])})});
    });
    await page.goto(url);
    const dialog=page.locator('#presetDialog');
    await page.click('#openPresets');await page.selectOption('#presetGroup','all');
    await page.selectOption('#presetChoice','sezen-aksu-gulumse');
    const root=dialog.locator('[data-song-key-root]'),scale=dialog.locator('[data-song-key-scale]');
    assert.match(await dialog.locator('[data-song-key-label]').innerText(),/G.*Natural Minor.*\(OG\)/);
    await root.selectOption('9');await scale.selectOption('classical.Major');
    assert.match(await dialog.locator('[data-song-key-label]').innerText(),/A.*Major/);
    assert.doesNotMatch(await dialog.locator('[data-song-key-label]').innerText(),/\(OG\)/);
    assert.ok(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth),'key selector fits a phone');
    await page.click('#loadPreset');
    assert.equal(await page.inputValue('#scale'),'classical.Major');
    assert.equal(await page.inputValue('#root'),'57');
    assert.match(await page.locator('#fingerSongSets .song-key-active').innerText(),/A.*Major/);
    // The test also reads the actual persisted key, independent of UI labels.
    const bank=await page.evaluate(()=>Object.keys(localStorage).map(k=>{try{return JSON.parse(localStorage.getItem(k));}catch{return null;}}).find(v=>v?.handSets?.id==='sezen-aksu-gulumse'));
    assert.deepEqual(bank.handSets.songKey,{tonicMidi:57,scaleId:'classical.Major'});
    await page.reload();
    assert.equal(await page.inputValue('#scale'),'classical.Major');
    assert.equal(await page.inputValue('#root'),'57');
    await page.selectOption('#output','midi');await page.click('#scan');await page.selectOption('#port','key-test');
    await page.click('#fingerSongSets .ss-play');
    await page.waitForFunction(()=>window.sent.some(([s,n,v])=>(s&240)===144&&v>0));
    const notes=await page.evaluate(()=>[...new Set(window.sent.filter(([s,n,v])=>(s&240)===144&&v>0&&(s&15)!==9).map(([,n])=>n))].sort((a,b)=>a-b));
    assert.deepEqual(notes,[45,57,61,64]);
    await page.click('#fingerSongSets .ss-stop');await page.locator('#layout:enabled').waitFor();
    await page.click('#openPresets');await page.selectOption('#presetGroup','all');
    await page.selectOption('#presetChoice','kimseye-etmem-sikayet');
    assert.match(await dialog.locator('[data-song-key-label]').innerText(),/\(OG\)/);
    await root.selectOption('9');await scale.selectOption('classical.Major');
    await page.click('#songWorkspace');
    assert.match(await page.locator('#songPieceDetails').innerText(),/A.*Major/);
    const state=await page.evaluate(async()=>{
      const {createSongDraft,compileSong}=await import('./song-library.mjs');
      const score=compileSong({...createSongDraft(),songKey:{tonicMidi:57,scaleId:'classical.Major'}});
      return {melody:score.melody.length,chords:score.accompaniment.length,key:score.songKey};
    });
    assert.ok(state.melody>100);assert.ok(state.chords>10);assert.equal(state.key.scaleId,'classical.Major');
    await page.click('#stageBrowser > summary');
    const stage=page.locator('#repertoireStage');
    await stage.locator('[data-song-key-original]').click();await page.click('#performPiece');
    assert.match(await page.locator('#songPieceDetails').innerText(),/\(OG\)/);
    assert.deepEqual(errors,[]);
    console.log('Hand song keys PASS: G minor to A major, MIDI pitches, recall, full score and OG restore.');
  }finally{await browser.close();}
}
main(process.argv[2]).catch(error=>{console.error(error);process.exitCode=1;});
