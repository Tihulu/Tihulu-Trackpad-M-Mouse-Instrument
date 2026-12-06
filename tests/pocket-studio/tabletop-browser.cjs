// SPDX-License-Identifier: AGPL-3.0-or-later
// node tabletop-browser.cjs http://localhost:8000/mobile-studio/
const assert=require('node:assert/strict');
const {chromium}=require('playwright');

async function run(url) {
  assert.ok(url,'Supply the Pocket Studio URL.');
  const browser=await chromium.launch({executablePath:process.env.CHROME_BIN});
  try {
    const context=await browser.newContext({viewport:{width:1024,height:768},hasTouch:true});
    const page=await context.newPage(),errors=[];
    page.on('pageerror',err=>errors.push(err.message));
    await page.addInitScript(()=>{
      const key='tihulu-pocket-instrument-v1';
      if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify({
        root:7,scale:'tr.nihavend-song53',drums:[{voice:'kick',note:35,name:'Saved kick'}],
        sequences:{arp:{enabled:false,pattern:'down',rate:'1/16'}},
      }));
      Object.defineProperty(DeviceOrientationEvent,'requestPermission',{value:async()=>'granted',configurable:true});
      window.requests=0;
      Object.defineProperty(navigator,'requestMIDIAccess',{value:()=>{window.requests++;throw Error('Expected standalone audio');}});
      const meters=[],connect=AudioNode.prototype.connect;
      AudioNode.prototype.connect=function(to,...args){
        if(to instanceof AudioDestinationNode){const meter=this.context.createAnalyser();meter.fftSize=256;connect.call(this,meter);meters.push(meter);}
        return connect.call(this,to,...args);
      };
      window.audible=()=>meters.some(m=>{const data=new Float32Array(m.fftSize);m.getFloatTimeDomainData(data);return data.some(n=>Math.abs(n)>.0001);});
    });
    await page.goto(url);
    await page.click('#table-toggle');
    await page.waitForSelector('.table-playing');
    assert.equal(await page.locator('#table-chords-pads .pad').count(),16);
    assert.equal(await page.locator('#table-drums-pads .pad').count(),16);
    // Observe ownership at the real engine's entry points. Original methods still
    // generate the Web Audio graph; the device analyser above observes its output.
    await page.evaluate(async()=>{
      window.log=[];window.contacts=new Map();
      document.addEventListener('pointerdown',e=>{
        const surface=e.target.closest('#surface,#table-helper-surface');
        if(surface)contacts.set(surface.id,e.pointerId);
      },true);
      const {MusicEngine}=await import(new URL('./music.js',location.href));
      for(const name of ['chordOn','chordOff','drum','air','airOff','control','releaseControl','helperTestOn','helperTestOff']){
        const method=MusicEngine.prototype[name];
        MusicEngine.prototype[name]=function(...args){window.log.push([name,...args]);return method.apply(this,args);};
      }
    });
    await page.click('#audio-start');
    const cdp=await context.newCDPSession(page);
    const point=async(selector,id,x=.5,y=.5)=>{
      const box=await page.locator(selector).boundingBox();
      assert.ok(box,selector);
      return {id,x:Math.round(box.x+box.width*x),y:Math.round(box.y+box.height*y)};
    };
    const tap=(type,touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
    const chord=await point('#table-chords-pads [data-index="0"]',1);
    const drum=await point('#table-drums-pads [data-index="9"]',2);
    const air=await point('#surface',3,.22,.73);
    const helper=await point('#table-helper-surface',4,.28,.65);
    const note=await point('#table-helper-note',5);
    await tap('touchStart',[chord,drum,air,helper,note]);
    await page.waitForFunction(()=>audible() && ['chordOn','drum','air','control','helperTestOn'].every(n=>log.some(e=>e[0]===n)));
    assert.equal(await page.locator('#table-chords-pads [data-index="0"]').getAttribute('aria-pressed'),'true');
    assert.equal(await page.locator('#table-drums-pads [data-index="9"]').getAttribute('aria-pressed'),'true');
    assert.equal(await page.locator('#table-helper-note').getAttribute('aria-pressed'),'true');
    // Focus and pointer capture may move during a multi-finger gesture on
    // touchscreens. Neither means that the musician lifted the Air finger.
    await page.evaluate(()=>{
      const air=document.getElementById('surface');
      air.focus();document.getElementById('table-helper-note').focus();
      air.releasePointerCapture(contacts.get('surface'));
      air.dispatchEvent(new PointerEvent('lostpointercapture',{
        pointerType:'touch',pointerId:contacts.get('surface'),buttons:0,bubbles:true,
      }));
    });
    assert.ok(await page.locator('#surface').evaluate(el=>el.classList.contains('active')));
    // Air is turned 90°: physical screen (.22, .73 down) is local (.73, .22 up).
    assert.ok(Math.abs(parseInt(await page.innerText('#axis-value-x'))-73)<=2);
    assert.ok(Math.abs(parseInt(await page.innerText('#axis-value-y'))-22)<=2);
    // Helper is turned 270°: local X=1-.65, Y=1-.28. Its controllers belong to a different owner.
    const controls=await page.evaluate(()=>log.filter(e=>e[0]==='control' && e[1]==='helper'));
    assert.ok(controls.some(e=>e[2]==='pitch'&&e[4]==='table-x'&&Math.abs(e[3]-(.35*2-1))<.03));
    assert.ok(controls.some(e=>e[2]==='expression'&&e[4]==='table-y'&&Math.abs(e[3]-.72)<.03));
    await page.evaluate(()=>log.length=0);
    // Simulate an OS interruption for just the two XY contacts, using the actual
    // browser pointer IDs. Three contacts are still physically down on Chromium.
    await page.evaluate(()=>{
      for(const id of ['surface','table-helper-surface']){
        document.getElementById(id).dispatchEvent(new PointerEvent('pointercancel',{
          bubbles:true,pointerType:'touch',pointerId:contacts.get(id),
        }));
      }
    });
    await page.waitForFunction(()=>!document.getElementById('surface').classList.contains('active') &&
      !document.getElementById('table-helper-surface').classList.contains('active'));
    assert.equal(await page.locator('#table-helper-note').getAttribute('aria-pressed'),'true');
    assert.equal(await page.locator('#table-chords-pads [data-index="0"]').getAttribute('aria-pressed'),'true');
    assert.ok(await page.evaluate(()=>audible() && !log.some(e=>e[0]==='helperTestOff')));
    await tap('touchEnd',[]);
    await page.waitForFunction(()=>!document.querySelector('#table-stage [aria-pressed="true"]'));
    // Legacy settings stay on set 1. Change the second kit and second chord
    // accompaniment through the actual Instrument settings and preset dialog.
    assert.equal(await page.locator('#table-drums-pads [data-index="0"] strong').innerText(),'Saved kick');
    await page.locator('.table-layout summary').click();
    for(const part of ['air','helper'])await page.uncheck('[data-table-visible="'+part+'"]');
    for(const part of ['chords2','drums2'])await page.check('[data-table-visible="'+part+'"]');
    await page.locator('[data-table-visible="drums2"]').locator('../..').locator('button').click();
    await page.selectOption('#library-family','kits');
    await page.selectOption('#library-item','toms-cymbals');await page.click('#library-load');
    await page.locator('.table-layout summary').click();
    await page.click('#table-setup');
    assert.equal(await page.inputValue('#table-bank-group'),'1');
    await page.selectOption('#root','4');await page.click('#bass-enabled');
    await page.locator('#drum-pattern .drum-enable input').check();
    await page.locator('#drum-pattern button[aria-label="Low tom, step 1"]').click();
    await page.selectOption('#table-bank-group','0');
    assert.equal(await page.inputValue('#root'),'7');
    assert.equal(await page.inputValue('#arp-style'),'down');
    assert.equal(await page.locator('#bass-enabled').getAttribute('aria-checked'),'false');
    assert.equal(await page.locator('#drum-pattern .drum-enable input').isChecked(),false);
    await page.click('#arp-enabled');await page.selectOption('#table-bank-group','1');
    assert.equal(await page.inputValue('#root'),'4');
    assert.equal(await page.locator('#drum-pattern .drum-enable input').isChecked(),true);
    assert.equal(await page.locator('#bass-enabled').getAttribute('aria-checked'),'true');
    await page.click('#table-setup');
    assert.equal(await page.locator('.table-seat:not([hidden])').count(),4);
    await page.evaluate(()=>window.scrollTo(0,0));
    const touches=[];
    for(const [index,part] of ['chords','chords2','drums','drums2'].entries()){
      touches.push(await point('#table-'+part+'-pads [data-index="0"]',10+index));
    }
    await page.evaluate(()=>log.length=0);
    await tap('touchStart',touches);
    await page.waitForFunction(()=>log.filter(e=>e[0]==='chordOn').length===2 && log.filter(e=>e[0]==='drum').length>=2);
    const snapshot=await page.evaluate(()=>log.filter(e=>e[0]==='chordOn'||e[0]==='drum'));
    assert.deepEqual(snapshot.filter(e=>e[0]==='chordOn').map(e=>e[4]).sort(),[0,1]);
    assert.ok(snapshot.some(e=>e[0]==='drum'&&e[1].note===35));
    assert.ok(snapshot.some(e=>e[0]==='drum'&&e[1].note===41));
    // Rotating just one player's panel retires its captures. The second pad
    // remains held and its active bass/drum track survives the change.
    await page.evaluate(()=>document.querySelector('[data-rotate="chords"]').click());
    assert.equal(await page.getAttribute('#table-chords-pads [data-index="0"]','aria-pressed'),'false');
    assert.equal(await page.getAttribute('#table-chords2-pads [data-index="0"]','aria-pressed'),'true');
    assert.equal(await page.getAttribute('#table-drums2-pads [data-index="0"]','aria-pressed'),'true');
    await tap('touchEnd',[]);await page.waitForFunction(()=>!document.querySelector('#table-stage [aria-pressed="true"]'));
    await page.reload();await page.waitForSelector('.table-playing');
    assert.equal(await page.locator('#table-drums2-pads [data-index="0"] .pad-degree').innerText(),'MIDI 41');
    await page.click('#table-setup');assert.equal(await page.inputValue('#table-bank-group'),'1');
    assert.equal(await page.inputValue('#root'),'4');assert.equal(await page.locator('#drum-pattern .drum-enable input').isChecked(),true);
    await page.click('#table-setup');
    await page.locator('.table-layout summary').click();
    await page.selectOption('[data-table-angle="chords"]','0');
    for(const part of ['air','helper'])await page.check('[data-table-visible="'+part+'"]');
    for(const part of ['chords2','drums2'])await page.uncheck('[data-table-visible="'+part+'"]');
    await page.locator('.table-layout summary').click();
    const axesByAngle=[[0,.78,.64],[90,.36,.78],[180,.22,.36],[270,.64,.22]];
    for(const [angle,expectedX,expectedY] of axesByAngle) {
      await page.locator('.table-layout summary').click();
      await page.selectOption('[data-table-angle="air"]',String(angle));
      await page.locator('.table-layout summary').click();
      const finger=await point('#surface',6,.78,.36);
      await tap('touchStart',[finger]);
      for(const [axis,value] of [['x',expectedX],['y',expectedY]]){
        const percent=parseInt(await page.innerText('#axis-value-'+axis));
        assert.ok(Math.abs(percent-value*100)<=2,axis+' at '+angle+'°, measured '+percent);
      }
      await tap('touchEnd',[]);
    }
    // Choose an angle explicitly and cycle another directly on its own card.
    await page.locator('.table-layout summary').click();
    await page.selectOption('[data-table-angle="air"]','180');
    await page.uncheck('[data-table-visible="drums"]');
    await page.locator('.table-layout summary').click();
    await page.click('[data-rotate="chords"]');
    await page.reload();
    await page.waitForSelector('.table-playing');
    assert.equal(await page.locator('[data-seat="drums"]').isVisible(),false);
    assert.equal(await page.locator('[data-seat="air"]').getAttribute('data-angle'),'180');
    assert.equal(await page.locator('[data-seat="chords"]').getAttribute('data-angle'),'90');
    await page.click('#lang');
    assert.equal(await page.locator('#table-title').innerText(),'Masa topluluğu');
    await page.click('#table-toggle');await page.click('[data-tab="air"]');
    assert.equal(await page.locator('#sensor-pane #surface').count(),1);
    assert.equal(await page.locator('#surface').isVisible(),true);
    await page.selectOption('#air-note-low','55');await page.selectOption('#air-note-high','67');
    await page.click('[data-tab="helper"]');await page.selectOption('#source','motion');
    await page.check('#helper-mirror-x');await page.check('#helper-mirror-z');
    assert.equal(await page.isChecked('#helper-mirror-y'),false);
    await page.click('#audio-start');await page.click('#sensor-start');
    await page.evaluate(()=>{
      window.orientationSample=(alpha,beta,gamma)=>window.dispatchEvent(new DeviceOrientationEvent('deviceorientation',{alpha,beta,gamma}));
      orientationSample(0,0,0);orientationSample(12,10,18);
    });
    const readAxes=()=>page.locator('[id^="axis-value-"]').allTextContents();
    const before=(await readAxes()).map(v=>parseInt(v));
    assert.ok(before.every(v=>Number.isFinite(v)&&v!==50),await page.innerText('#sensor-status'));
    for(const [index,axis] of ['x','y','z'].entries()) {
      const toggle=page.locator('#helper-mirror-'+axis),on=await toggle.isChecked();
      await toggle.setChecked(!on);
      const actual=(await readAxes()).map(v=>parseInt(v));
      for(const [i,value] of actual.entries()) assert.equal(value,i===index?100-before[i]:before[i]);
      await toggle.setChecked(on);
    }
    await page.reload();
    await page.click('[data-tab="air"]');assert.equal(await page.inputValue('#air-note-low'),'55');assert.equal(await page.inputValue('#air-note-high'),'67');
    await page.click('[data-tab="helper"]');await page.selectOption('#source','motion');
    assert.equal(await page.isChecked('#helper-mirror-x'),true);assert.equal(await page.isChecked('#helper-mirror-y'),false);assert.equal(await page.isChecked('#helper-mirror-z'),true);
    await page.selectOption('#source','touch');
    await page.click('#table-toggle');
    for(const [w,h] of [[320,568],[768,1024],[1024,768],[1280,850]]){
      await page.setViewportSize({width:w,height:h});
      const bounds=await page.evaluate(()=>({page:document.documentElement.scrollWidth,width:innerWidth,
        panels:[...document.querySelectorAll('.table-seat:not([hidden])')].map(card=>{
          const c=card.getBoundingClientRect(),f=card.querySelector('.table-face').getBoundingClientRect();
          return {dw:Math.abs(c.width-f.width),dh:Math.abs(c.height-f.height),bottom:c.bottom};
        })}));
      assert.ok(bounds.page<=w+1,JSON.stringify(bounds));
      assert.ok(bounds.panels.every(r=>r.dw<4&&r.dh<4),JSON.stringify(bounds));
      if(w>=768) assert.ok(bounds.panels.every(r=>r.bottom<=h+1),JSON.stringify(bounds));
    }
    assert.equal(await page.evaluate(()=>requests),0);
    assert.deepEqual(errors,[]);
    console.log('PASS: real Web Audio, five touch contacts, four simultaneous pad windows, independent accompaniment, retained legacy/second banks, selective release, Air note limits and three Helper mirrors.');
  } finally {await browser.close();}
}
run(process.argv[2]).catch(e=>{console.error(e);process.exitCode=1;});
