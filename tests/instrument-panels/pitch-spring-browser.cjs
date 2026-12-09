// SPDX-License-Identifier: AGPL-3.0-or-later
// Real pointer, touch and keyboard gestures against the shipped shared panel.
// Serve docs/, then UI_BROWSER=firefox node tests/instrument-panels/pitch-spring-browser.cjs
// http://127.0.0.1:8765/mobile-studio/native-panel.html
// Only the native host is a fixture; panel rendering, MIDI ownership and byte
// encoding all run through the production native adapter and MidiManager.
const assert=require('node:assert/strict');
const playwright=require(process.env.PLAYWRIGHT_MODULE||'playwright');

function nativeHost(){
  window.nativeRequests=[];window.pitchEvents=[];
  window.nativeState={language:'en',storageKey:'tihulu-pitch-spring-fixture',port:'Spring test',profile:null,
    routes:[{id:'keyboard',label:'Keyboard',channel:3,mode:'internal',available:true,
      actions:['pitch','sustain','expression','brightness'],range:null,
      defaultRange:{low:0,high:127},rangeAvailable:true}]};
  window.webkit={messageHandlers:{nativePanel:{postMessage:async message=>{
    if(message==='snapshot')return structuredClone(window.nativeState);
    window.nativeRequests.push(structuredClone(message));
    return true;
  }}}};
  for(const name of ['pointerdown','pointermove','pointerup','pointercancel','gotpointercapture','lostpointercapture',
    'mousedown','mouseup','click','input','change','keydown','keyup','blur']){
    document.addEventListener(name,event=>{
      if(event.target.id!=='panel-pitch')return;
      const entry={type:name,value:event.target.value,pointerId:event.pointerId,buttons:event.buttons};
      window.pitchEvents.push(entry);
      queueMicrotask(()=>{entry.after=event.target.value;entry.live=document.getElementById('panel-pitch')?.value;});
    },true);
  }
}
const value=page=>page.locator('#panel-pitch').inputValue();
const pitchMessages=page=>page.evaluate(()=>nativeRequests.filter(m=>m.type==='control'&&m.bytes[0]===226));
const settle=page=>page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
async function position(page){
  await page.locator('#panel-pitch').scrollIntoViewIfNeeded();
  const box=await page.locator('#panel-pitch').boundingBox();
  assert.ok(box&&box.width>60,'the pitch slider is displayed');
  return {x:f=>box.x+box.width*f,y:box.y+box.height/2,box};
}
async function bent(page,sign=1){
  assert.ok(Number(await value(page))*sign>2500,'a held gesture changes pitch in the intended direction');
  const messages=await pitchMessages(page),last=messages.at(-1);
  assert.ok(last,'the gesture reaches the production MIDI owner');
  assert.equal(last.release,false,'a held gesture owns its MIDI pitch');
  assert.ok(((last.bytes[1]+128*last.bytes[2])-8192)*sign>2500,'MIDI pitch follows the visible control');
}
async function centered(page){
  // This includes the browser's native mouseup/input/change default actions.
  // Checking only inside pointerup missed Firefox restoring its old bend.
  await settle(page);
  assert.equal(await value(page),'0','release returns the slider to its centre');
  assert.equal(await page.locator('#panel-pitch').evaluate(el=>el.parentElement.querySelector('output').value),'0',
    'the numeric feedback returns to zero');
  const messages=await pitchMessages(page),last=messages.at(-1);
  assert.ok(messages.some(m=>m.bytes[1]!==0||m.bytes[2]!==64),'the test actually sent a non-centre bend');
  assert.deepEqual(last?.bytes,[226,0,64],'the final MIDI message centres the same channel');
  assert.equal(last.release,true,'the panel withdraws its owner on release');
}
async function pressTrack(page,fraction=.85){
  const p=await position(page);await page.mouse.move(p.x(fraction),p.y);await page.mouse.down();
  await bent(page,fraction<.5?-1:1);return p;
}

const cases=[
  ['thumb drag and stable hover after release',async page=>{
    const p=await position(page);await page.mouse.move(p.x(.5),p.y);await page.mouse.down();
    await page.mouse.move(p.x(.85),p.y,{steps:5});await bent(page);
    await page.mouse.up();await centered(page);
    const count=(await pitchMessages(page)).length;
    // WebKit's old native thumb capture could emit input on an unpressed
    // hover near the thumb after an apparently successful spring return.
    for(const fraction of [.5,.2,.8,.5])await page.mouse.move(p.x(fraction),p.y);
    await centered(page);assert.equal((await pitchMessages(page)).length,count,'hover never reclaims pitch');
  }],
  ['track click, including late native input',async page=>{
    const p=await position(page);await page.mouse.click(p.x(.85),p.y);await centered(page);
    await page.mouse.click(p.x(.15),p.y);await centered(page);
  }],
  ['outside release at both ends',async page=>{
    let p=await pressTrack(page);await page.mouse.move(p.x(1.3),p.y-80,{steps:4});
    assert.equal(await value(page),'8191');await page.mouse.up();await centered(page);
    p=await pressTrack(page,.15);await page.mouse.move(Math.max(2,p.box.x-10),p.y+80,{steps:4});
    assert.equal(await value(page),'-8192');await page.mouse.up();await centered(page);
  }],
  ['keep mode retains a released drag and resets individually',async page=>{
    await page.selectOption('#panel-pitch-mode','keep');
    const p=await position(page);await page.mouse.move(p.x(.5),p.y);await page.mouse.down();
    await page.mouse.move(p.x(.85),p.y,{steps:5});await bent(page);
    const held=await value(page);await page.mouse.up();await settle(page);
    assert.equal(await value(page),held,'keep mode preserves the chosen bend');
    await page.locator('#panel-expression').focus();
    await page.mouse.move(p.x(.2),p.y);await settle(page);
    assert.equal(await value(page),held,'blur and hover do not change a kept bend');
    assert.equal((await pitchMessages(page)).at(-1).release,false);
    await page.click('#panel-reset-pitch');await centered(page);
  }],
  ['touch tap springs on release',async page=>{
    const p=await position(page);await page.touchscreen.tap(p.x(.85),p.y);await centered(page);
    await page.touchscreen.tap(p.x(.15),p.y);await centered(page);
  }],
  ['keyboard release springs and keep still works',async page=>{
    await page.locator('#panel-pitch').focus();await page.keyboard.down('End');await bent(page);
    await page.keyboard.up('End');await centered(page);
    await page.keyboard.down('Home');await bent(page,-1);await page.keyboard.up('Home');await centered(page);
    await page.selectOption('#panel-pitch-mode','keep');await page.locator('#panel-pitch').focus();
    await page.keyboard.press('End');assert.equal(await value(page),'8191');
    await page.click('#panel-reset-pitch');await centered(page);
  }],
  ['redraw while held retires the captured gesture',async page=>{
    const p=await pressTrack(page);
    await page.evaluate(()=>{
      window.capturedPitch=document.getElementById('panel-pitch');
      document.documentElement.dataset.desktopLanguage='de';
    });
    await page.waitForFunction(()=>document.getElementById('panel-pitch')!==window.capturedPitch);
    await page.mouse.up();await centered(page);
    await page.mouse.move(p.x(.5),p.y);await centered(page);
  }],
  ['capture loss cancels a held bend',async page=>{
    const p=await pressTrack(page);
    // Capture is pending until the next event. Establish it before asking the
    // browser to release it, so this really tests lostpointercapture.
    await page.mouse.move(p.x(.8),p.y);
    await page.waitForFunction(()=>pitchEvents.some(event=>event.type==='gotpointercapture'));
    await page.evaluate(()=>{
      const input=document.getElementById('panel-pitch');
      const id=window.pitchEvents.filter(e=>e.type==='pointerdown').at(-1).pointerId;
      if(input.hasPointerCapture(id))input.releasePointerCapture(id);
    });
    // Processing the next real movement dispatches the pending loss of capture.
    await page.mouse.move(p.x(.75),p.y);await centered(page);
    await page.mouse.up();await centered(page);
  }],
  ['wheel returns without interrupting an active drag',async page=>{
    const p=await position(page);await page.mouse.move(p.x(.5),p.y);await page.mouse.wheel(0,-80);
    await page.waitForFunction(()=>nativeRequests.some(m=>m.type==='control'&&m.bytes[0]===226&&!m.release&&
      (m.bytes[1]!==0||m.bytes[2]!==64)));
    await page.waitForFunction(()=>document.getElementById('panel-pitch').value==='0');
    await centered(page);
    await pressTrack(page);await page.mouse.wheel(0,-80);
    // The ordinary wheel release timer must not release a still-held mouse.
    await page.waitForTimeout(240);await bent(page);await page.mouse.up();await centered(page);
  }]
];

async function touchDrag(page,cancel){
  const p=await position(page),cdp=await page.context().newCDPSession(page);
  try{
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:p.x(.5),y:p.y}]});
    for(const fraction of [.6,.7,.85])
      await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:p.x(fraction),y:p.y}]});
    await bent(page);
    await cdp.send('Input.dispatchTouchEvent',{type:cancel?'touchCancel':'touchEnd',touchPoints:[]});
    await centered(page);
  }finally{await cdp.detach();}
}
async function check(url){
  const kind=process.env.UI_BROWSER||'chromium';
  assert.ok(['chromium','firefox','webkit'].includes(kind),'UI_BROWSER must name an installed Playwright browser');
  const executablePath=kind==='chromium'?process.env.CHROME_BIN:kind==='firefox'?process.env.FIREFOX_BIN:process.env.WEBKIT_BIN;
  const browser=await playwright[kind].launch({executablePath});
  const failures=[];
  try{
    const selected=[...cases];
    if(kind==='chromium')selected.push(['real touch drag releases',page=>touchDrag(page,false)],
      ['real touch cancellation releases',page=>touchDrag(page,true)]);
    for(const [name,run] of selected){
      const context=await browser.newContext({viewport:{width:1000,height:850},hasTouch:true});
      await context.addInitScript(nativeHost);const page=await context.newPage();page.setDefaultTimeout(6000);
      const errors=[];page.on('pageerror',error=>errors.push(error.message));
      try{
        await page.goto(url);await page.locator('#panel-pitch').waitFor();
        assert.equal(await page.inputValue('#panel-pitch-mode'),'spring');
        await run(page);assert.deepEqual(errors,[]);
        console.log('PASS '+kind+': '+name);
      }catch(error){
        failures.push(name+': '+error.message);
        console.error('FAIL '+kind+': '+name+'\n'+error.stack);
        console.error(JSON.stringify(await page.evaluate(()=>({events:window.pitchEvents,messages:window.nativeRequests}))
          .catch(error=>({traceError:error.message}))));
      }finally{
        await page.mouse.up().catch(()=>{});await context.close();
      }
    }
  }finally{await browser.close();}
  assert.deepEqual(failures,[],kind+' spring gesture regressions');
}
check(process.argv[2]||'http://127.0.0.1:8765/mobile-studio/native-panel.html').catch(error=>{
  console.error(error);process.exitCode=1;
});
