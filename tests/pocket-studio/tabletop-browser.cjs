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
    console.log('PASS: simultaneous four-seat playing on Web Audio, held-note isolation, rotated Air and Helper axes, remembered seats, EN/TR and responsive bounds.');
  } finally {await browser.close();}
}
run(process.argv[2]).catch(e=>{console.error(e);process.exitCode=1;});
