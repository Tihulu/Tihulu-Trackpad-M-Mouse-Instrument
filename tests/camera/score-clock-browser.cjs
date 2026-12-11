// SPDX-License-Identifier: AGPL-3.0-or-later
// node tests/camera/score-clock-browser.cjs http://localhost:8000/camera/
const assert=require('node:assert/strict');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE || 'playwright');

async function check(url) {
  const browser=await chromium.launch({executablePath:process.env.CHROME_BIN});
  const page=await browser.newPage({viewport:{width:390,height:844}});
  page.setDefaultTimeout(7000);
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  try {
    const key='tihulu.handStudio.accompaniment.v1';
    await page.addInitScript(key=>{
      const sent=window.sent=[];
      const port=Object.assign(new EventTarget(),{id:'midi',name:'Sequencer monitor',type:'output',state:'connected',
        async open(){return this;},send(bytes){sent.push([performance.now(),...bytes]);}});
      Object.defineProperty(navigator,'requestMIDIAccess',{value:async()=>Object.assign(new EventTarget(),
        {inputs:new Map(),outputs:new Map([[port.id,port]])})});
      localStorage.setItem(key,JSON.stringify({bpm:126,arp:'synthwave',bass:'groove',smooth:true,toleranceMs:120,
        drums:{enabled:true,style:'custom',trigger:'notes',rows:{kick:Array(16).fill(true)}}}));
    },key);
    await page.goto(url);
    const saved=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)),key);
    const load=async(id,stage=false)=>{
      await page.click('#openPresets');
      await page.selectOption('#presetGroup','all');
      await page.selectOption('#presetChoice',id);
      if(id==='bir-sevda-geldi-basima')assert.equal((await saved()).bpm,126,'Preview must keep the manual tempo');
      await page.click(stage?'#songWorkspace':'#loadPreset');
      await page.waitForSelector('#presetDialog',{state:'hidden'});
    };
    await load('bir-sevda-geldi-basima');
    let state=await saved();
    assert.deepEqual([state.bpm,state.meter.numerator,state.meter.denominator,state.drums.style,state.drums.enabled],
      [152,9,8,'aksak',true]);
    await load('jazz-take-five');
    state=await saved();
    assert.deepEqual([state.meter.numerator,state.meter.denominator,state.drums.style],[5,4,'oddJazz']);
    await load('daft-punk-veridis-quo');
    state=await saved();
    assert.deepEqual([state.bpm,state.meter.numerator,state.meter.denominator,state.drums.style],[107,4,4,'house']);
    assert.deepEqual(state.drums.custom.rows.kick,Array(16).fill(true),'A preset must not erase manual drum edits');
    await page.selectOption('#output','midi');
    await page.click('#scan');await page.selectOption('#port','midi');
    const start=new Date('2026-01-01T00:00:00Z');
    await page.clock.install({time:start});
    await page.clock.pauseAt(new Date(start.getTime()+1000));
    const click=selector=>page.evaluate(s=>document.querySelector(s).click(),selector);
    const events=()=>page.evaluate(()=>sent);
    const hits=events=>events.filter(([,s,,v])=>(s&240)===144 && v);
    const beat=60000/107;
    await click('#fingerSongSets .ss-play');
    await page.clock.runFor(Math.ceil(16*beat)+40);
    const data=hits(await events());
    const kicks=data.filter(([,s,n])=>s===0x99 && n===36);
    assert.equal(kicks.length,17);
    const chords=[50,43,45,53,52,50];
    for(const [i,offset] of [0,4,8,12,14,16].entries()){
      const expected=kicks[0][0]+offset*beat;
      assert.ok(Math.abs(kicks[offset][0]-expected)<1.01);
      assert.ok(data.some(([at,s,n])=>n===chords[i]&&s!==0x99&&at===kicks[offset][0]),'Chord missed tick '+offset);
    }
    await click('#fingerSongSets .ss-stop');
    await page.clock.runFor(400);
    assert.equal(hits(await events()).length,data.length);
    const held=await page.evaluate(()=>{
      const notes=new Set();
      for(const [,s,n,v] of sent){
        const key=(s&15)*128+n;
        if((s&240)===144 && v)notes.add(key);
        if((s&240)===128 || ((s&240)===144&&!v))notes.delete(key);
      }
      return [...notes];
    });
    assert.deepEqual(held,[]);
    await page.clock.resume();
    await page.waitForSelector('#layout:enabled');
    await load('daft-punk-veridis-quo',true);
    assert.equal(await page.inputValue('#songTempo'),'107');
    await page.evaluate(()=>{sent.length=0;});
    await page.click('#songPlay');
    await page.waitForFunction(()=>sent.some(([,s,n,v])=>s===0x99&&n===36&&v));
    await page.click('#songPause');
    const before=hits(await events()).length;
    await page.waitForTimeout(450);
    assert.equal(hits(await events()).length,before);
    await page.click('#songPanic');
    assert.deepEqual(errors,[]);
    console.log('PASS Hand preset BPM, 9/8, 5/4, custom drum recall, Veridis Quo chord and drum timing across sets, Stop, practice and pause.');
  } catch(error) {
    console.error(errors,await page.evaluate(()=>({state:document.querySelector('#status')?.textContent,
      attacks:window.sent?.filter(([,s,,v])=>(s&240)===144&&v).slice(0,14)})));
    throw error;
  } finally {await browser.close();}
}
check(process.argv[2]).catch(error=>{console.error(error);process.exitCode=1;});
