// SPDX-License-Identifier: AGPL-3.0-or-later
// node tests/camera/chord-changes-browser.cjs http://localhost:8000/camera/
const assert=require('node:assert/strict');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE || 'playwright');

async function check(url) {
  const browser=await chromium.launch({executablePath:process.env.CHROME_BIN});
  try {
    const page=await browser.newPage({viewport:{width:320,height:700}});
    page.setDefaultTimeout(6000);
    const errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    await page.goto(url);
    const pick=id=>page.locator('#accompaniment'+id);
    const options=()=>page.evaluate(()=>['accompanimentSmooth','accompanimentTolerance','accompanimentRetrigger','legato'].map(id=>{
      const el=document.getElementById(id);
      return el.type==='checkbox'?el.checked:el.valueAsNumber;
    }));
    await pick('Title').click();
    assert.deepEqual(await options(),[false,50,false,true]);
    assert.ok(await pick('Tolerance').isDisabled());
    await pick('Smooth').check();
    await pick('Tolerance').fill('210');
    await pick('Tolerance').blur();
    assert.equal(await pick('Tolerance').inputValue(),'120');
    await pick('Tolerance').fill('75');
    await pick('Tolerance').blur();
    await pick('Retrigger').check();
    assert.deepEqual(await options(),[true,75,true,false]);
    await page.reload();
    await pick('Title').click();
    assert.deepEqual(await options(),[true,75,true,false]);
    await page.click('#openPresets');
    await page.fill('#presetName','Smooth chord changes');
    await page.click('#savePreset');
    await page.click('#closePresets');
    await page.evaluate(()=>document.querySelector('#legato').click());
    assert.deepEqual(await options(),[true,75,false,true]);
    await pick('Smooth').uncheck();
    await page.click('#openPresets');
    await page.selectOption('#presetGroup','mine');
    await page.click('#loadPreset');
    await page.locator('#presetDialog').waitFor({state:'hidden'});
    assert.deepEqual(await options(),[true,75,true,false]);
    await page.click('#cameraLanguage');
    assert.equal(await pick('SmoothLabel').textContent(),'Yumuşak geçiş');
    assert.equal(await pick('ToleranceLabel').textContent(),'Tolerans (ms)');
    assert.equal(await pick('RetriggerLabel').textContent(),'Ortak notaları yeniden çal');
    assert.ok(await page.locator('#cameraAccompaniment .chordTiming').evaluate(el=>el.scrollWidth<=el.clientWidth));

    // Listen for a fresh attack on the same Web Audio gain. Another source
    // still owns E, so only G should receive a new envelope.
    const attacks=await page.evaluate(async()=>{
      const {createGestureOutput}=await import('./output.mjs');
      const output=await createGestureOutput({mode:'synth',controllers:['sustain']});
      const original=AudioParam.prototype.setTargetAtTime;
      const released=new Set();
      let attacks=0;
      try {
        await output.resumeAudio();
        output.updateControls([60,64,67],{sustain:1});
        output.updateSource('other',[64]);
        AudioParam.prototype.setTargetAtTime=function(value,...args){
          if (value===0) released.add(this);
          if (value>0 && released.delete(this))attacks++;
          return original.call(this,value,...args);
        };
        output.updateControls([64,67,71],{sustain:1},{rearticulatePitches:[64,67]});
        output.updateControls([64,67,71],{sustain:1});
        return attacks;
      } finally {
        AudioParam.prototype.setTargetAtTime=original;
        await output.close();
      }
    });
    assert.equal(attacks,1);

    // Run the real accompaniment panel and timer against a controlled clock.
    // One hit on each sixteenth makes an accidental restart easy to detect.
    const start=new Date('2026-01-01T00:00:00Z');
    await page.clock.install({time:start});
    await page.clock.pauseAt(new Date(start.getTime()+1000));
    await page.evaluate(async()=>{
      const {mountCameraAccompaniment}=await import('./camera-accompaniment.mjs');
      const panel=document.querySelector('#cameraAccompaniment').cloneNode(true);
      document.body.appendChild(document.createElement('div')).attachShadow({mode:'open'}).append(panel);
      const events=window.events=[];
      const output={
        updateSource:(name,notes)=>events.push([name,...notes.map(n=>n.pitch)]),
        releaseSource:name=>events.push([name]),
        drumHit:hit=>events.push([hit.id]),releaseDrums(){}
      };
      const api=window.api=mountCameraAccompaniment({element:panel,acquireOutput:()=>output,releaseIdle(){},onError:message=>{throw Error(message);}});
      api.restore({smooth:true,toleranceMs:50,bpm:120,arp:'up',bass:'root',dry:false,
        drums:{enabled:true,trigger:'notes',rows:{kick:Array(16).fill(true),hat:[],snare:[],lowTom:[]}}});
      window.play=(notes,chord=true)=>api.harmony('live',chord?notes:[],notes,output);
      window.toggle=()=>panel.querySelector('#accompanimentSmooth').click();
    });
    const play=(notes,chord=true)=>page.evaluate(([notes,chord])=>window.play(notes,chord),[notes,chord]);
    const events=()=>page.evaluate(()=>window.events.splice(0));
    const advance=ms=>page.clock.runFor(ms);
    const first=[['kick'],['accompaniment:arp',60],['accompaniment:bass',36]];
    await play([60,64,67]);
    assert.deepEqual(await events(),first);
    await advance(35);await play([]);
    await advance(20);await play([62,65,69]);
    await advance(69);
    assert.deepEqual(await events(),[]);
    await advance(1);
    assert.deepEqual(await events(),[['kick']]);
    await advance(105);
    assert.deepEqual(await events(),[['accompaniment:arp'],['accompaniment:bass']]);
    await play([64,67,71]); // 20 ms before tick 2
    await advance(20);
    assert.deepEqual(await events(),[['kick'],['accompaniment:arp',67],['accompaniment:bass',40]]);
    await play([]);
    await advance(30);await play([]);
    await advance(19);
    assert.deepEqual(await events(),[]);
    await advance(1);
    assert.deepEqual(await events(),[['accompaniment:arp'],['accompaniment:bass']]);
    await play([60],false);
    await advance(40);await play([],false);
    await advance(30);await play([62],false);
    await advance(54);assert.deepEqual(await events(),[['kick']]);
    await advance(1);assert.deepEqual(await events(),[['kick']]);
    await play([],false);
    await page.evaluate(()=>window.toggle());
    assert.equal(await page.evaluate(()=>window.api.snapshot().smooth),false);
    await play([60,64,67]);
    assert.deepEqual(await events(),first);
    await play([]);
    assert.deepEqual(await events(),[['accompaniment:arp'],['accompaniment:bass']]);
    await page.evaluate(()=>window.toggle());
    await play([60,64,67]);
    await advance(100);await play([64,67,71]);
    await page.evaluate(()=>window.api.stop());
    await events();
    await advance(600);
    assert.deepEqual(await events(),[]);
    assert.deepEqual(errors,[]);
    console.log('Hand Studio chord changes passed');
  } finally {await browser.close();}
}
check(process.argv[2]).catch(error=>{console.error(error);process.exitCode=1;});
