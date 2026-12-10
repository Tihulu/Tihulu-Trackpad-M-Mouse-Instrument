// SPDX-License-Identifier: AGPL-3.0-or-later
// node tests/performance-studio/window-browser.cjs http://localhost:8000/
const assert = require('node:assert/strict');
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

function installInstrumentProbe() {
  window.instrumentToken = crypto.randomUUID();
  const probe = window.windowTestMIDI = {held:new Set(), arp:0};
  const output = Object.assign(new EventTarget(), {
    id:'window-test', name:'Window test output', type:'output', state:'connected',
    async open() { return this; },
    send([status, note, velocity]) {
      if (status === 0x90 && velocity) probe.held.add(note);
      if (status === 0x80 || (status === 0x90 && !velocity)) probe.held.delete(note);
      if (status === 0xb0 && [120,123].includes(note)) probe.held.clear();
      if (status === 0x91 && velocity) probe.arp++;
    },
  });
  Object.defineProperty(navigator,'requestMIDIAccess',{value:async () => Object.assign(new EventTarget(),{
    outputs:new Map([[output.id,output]]), inputs:new Map(),
  })});
}

const studios = ['pocket','hand','gamepad','piano'];
const panel = key => '[data-panel="'+key+'"]';
const dock = key => '[data-window-activate="'+key+'"]';
const handle = key => panel(key)+' [data-window-handle]';
const resize = key => panel(key)+' [data-window-resize]';

async function tick(page) {
  await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
}
async function bounds(page,key) {
  return page.locator(panel(key)).evaluate(el=>{
    const r=el.getBoundingClientRect(), stage=document.getElementById('stage').getBoundingClientRect();
    return {x:r.left-stage.left,y:r.top-stage.top,w:r.width,h:r.height,sw:stage.width,sh:stage.height};
  });
}
function assertInStage(r,key) {
  const epsilon=2;
  assert.ok(r.x>=-epsilon && r.y>=-epsilon && r.x+r.w<=r.sw+epsilon && r.y+r.h<=r.sh+epsilon,
    key+' is outside its workspace: '+JSON.stringify(r));
}
function assertRect(actual,expected,label) {
  for(const dimension of ['x','y','w','h']){
    assert.ok(Math.abs(actual[dimension]-expected[dimension])<=2,label+' '+dimension+': '+JSON.stringify(actual)+' vs '+JSON.stringify(expected));
  }
}
async function readDocumentTokens(page) {
  return page.locator('iframe[data-studio]').evaluateAll(frames =>
    Object.fromEntries(frames.map(f => [f.dataset.studio,f.contentWindow.instrumentToken])));
}
async function drag(page,selector,dx,dy,touchClient) {
  const locator=page.locator(selector);
  await locator.scrollIntoViewIfNeeded();
  const box=await locator.boundingBox();
  assert.ok(box,selector+' has no box');
  const isTitle=selector.endsWith('[data-window-handle]');
  // Keep a title drag away from the window action buttons.
  const x=box.x+(isTitle ? Math.min(50,box.width/4) : box.width/2), y=box.y+box.height/2;
  if (touchClient) {
    await touchClient.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y,id:1}]});
    for(let step=1;step<=6;step++){
      await touchClient.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x+dx*step/6,y:y+dy*step/6,id:1}]});
    }
    await touchClient.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  } else {
    await page.mouse.move(x,y);
    await page.mouse.down();
    await page.mouse.move(x+dx,y+dy,{steps:8});
    await page.mouse.up();
  }
  await tick(page);
}
function travel(before,axis,cap) {
  const extent = axis==='x' ? before.sw-before.w : before.sh-before.h;
  const left=before[axis], right=extent-left;
  return right>left ? Math.min(cap,right) : -Math.min(cap,left);
}

async function instrumentClick(page,key) {
  // Choose an exposed, non-control spot in the real instrument. Focusing the
  // iframe programmatically would miss a regression in its pointer handling.
  const point=await page.locator('iframe[data-studio="'+key+'"]').evaluate(frame=>{
    const r=frame.getBoundingClientRect();
    for(let y=Math.max(r.top+4,4);y<Math.min(r.bottom,innerHeight)-4;y+=8){
      for(let x=Math.max(r.left+4,4);x<Math.min(r.right,innerWidth)-4;x+=8){
        if(document.elementFromPoint(x,y)!==frame)continue;
        const inside=frame.contentDocument.elementFromPoint(x-r.left,y-r.top);
        if(inside && !inside.closest('a,button,input,select,textarea,[tabindex],[role=button]')) return {x,y};
      }
    }
    return null;
  });
  assert.ok(point,'Expected an exposed part of '+key);
  await page.mouse.click(point.x,point.y);
  await page.waitForSelector(panel(key)+'[data-front=true]');
}

async function latchPocket(page) {
  await page.click('#layout-focus');
  await page.selectOption('#focus-instrument','pocket');
  const pocket=await page.locator('iframe[data-studio=pocket]').elementHandle().then(el=>el.contentFrame());
  await pocket.click('#mixer-open');
  await pocket.click('#midi-connect');
  for(const [part,channel] of [['chords','1'],['arp','2']]){
    await pocket.selectOption('#route-'+part+'-mode','midi');
    await pocket.selectOption('#route-'+part+'-output','window-test');
    await pocket.selectOption('#route-'+part+'-channel',channel);
  }
  await pocket.click('#mixer-close');
  await pocket.click('#audio-start');
  await pocket.click('#arp-enabled');
  await pocket.click('#latch');
  await pocket.locator('#pads .pad').first().click();
  await pocket.waitForFunction(()=>windowTestMIDI.held.size>=3 && windowTestMIDI.arp>0);
  return pocket;
}

async function playStageTrackpad(page, touch) {
  const frame = await (await page.locator('iframe[data-studio="pocket"]').elementHandle()).contentFrame();
  assert.equal(new URL(frame.url()).hash,'#trackpad');
  assert.equal(await frame.locator('button[data-tab="trackpad"]').getAttribute('aria-pressed'),'true');
  assert.equal(await frame.locator('#sensor-pane').isVisible(),false);
  assert.equal(await frame.locator('#table-stage').isVisible(),false);
  const activations=await readDocumentTokens(page);
  const surface=frame.locator('#trackpad-surface');
  await page.click('#window-arrange');
  await page.click(dock('pocket'));
  for (const [width,height] of [[1280,720],[768,768],[320,568],[390,844]]) {
    await page.setViewportSize({width,height});
    await tick(page);
    await page.click('#window-arrange');
    await page.click(dock('pocket'));
    for (const side of [4,3,5,null]) {
      const mode=side?'drums':'fretless';
      await frame.selectOption('#trackpad-mode',mode);
      if(side){
        await frame.click('#grid-size-trackpad [data-size="'+side+'"]');
        assert.equal(await surface.locator('.trackpad-drum').count(),side*side);
      }
      await frame.evaluate(()=>scrollTo(0,0));
      await tick(page);
      const fits=await frame.evaluate(()=>['#trackpad-mode','#trackpad-surface'].every(id=>{
        const r=document.querySelector(id).getBoundingClientRect();
        return r.width>0 && r.height>0 && r.left>=0 && r.right<=innerWidth+1 && r.top>=0 && r.bottom<=innerHeight+1;
      }));
      const geometry=await frame.evaluate(()=>[innerWidth,innerHeight,document.getElementById('trackpad-surface').getBoundingClientRect().bottom]);
      assert.ok(fits,geometry.join('/')+' Stage must show both the playing surface and mode selector at '+width+' × '+height+' in '+mode+' '+(side||''));
    }
  }
  assert.equal(await frame.evaluate(()=>JSON.parse(localStorage.getItem('tihulu-pocket-instrument-v1')).tabletop.enabled),true);
  await frame.click('#mixer-open');
  await frame.click('#midi-connect');
  await frame.selectOption('#route-trackpad-mode','midi');
  await frame.selectOption('#route-trackpad-channel','1');
  await frame.selectOption('#route-trackpad-output','window-test');
  await frame.click('#mixer-close');
  await surface.scrollIntoViewIfNeeded();
  const b=await surface.boundingBox();
  await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{id:1,x:b.x+b.width/2,y:b.y+b.height/2}]});
  await frame.waitForFunction(()=>windowTestMIDI.held.size===1);
  await page.locator(dock('piano')).focus();
  await page.locator(dock('piano')).evaluate(button=>button.click());
  await tick(page);
  assert.equal(await frame.evaluate(()=>windowTestMIDI.held.size),1,'Focus keeps a captured Trackpad finger playing');
  await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await frame.waitForFunction(()=>windowTestMIDI.held.size===0);
  await page.click(dock('pocket'));
  await frame.click('button[data-tab="chords"]');
  await page.click(panel('pocket')+' [data-window-maximize]');
  assert.equal(await frame.locator('button[data-tab="chords"]').getAttribute('aria-pressed'),'true');
  assert.deepEqual(await readDocumentTokens(page),activations);
  await page.click(panel('pocket')+' [data-window-maximize]');
}

async function check(url) {
  assert.ok(url,'Supply the Performance Studio URL');
  const browser=await chromium.launch({executablePath:process.env.CHROME_BIN});
  try {
    const context=await browser.newContext({viewport:{width:1440,height:960},hasTouch:true});
    await context.addInitScript(installInstrumentProbe);
    const page=await context.newPage();
    const errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    page.setDefaultTimeout(12000);
    await page.goto(url);
    await page.waitForSelector('#studio-count[data-ready=true]');
    const docs=await readDocumentTokens(page);
    assert.equal(new Set(Object.values(docs)).size,4);
    const pocket=await latchPocket(page);
    await page.click('#layout-windows');
    await page.waitForSelector('#stage[data-layout=windows]');
    await page.click('#window-arrange');
    await tick(page);
    const original=await bounds(page,'pocket');
    await page.click(dock('pocket'));
    await drag(page,handle('pocket'),original.sw-original.x-original.w/2,0);
    const atEdge=await bounds(page,'pocket');
    assertInStage(atEdge,'dragging past the right edge');
    assert.ok(atEdge.x>original.x+10 && atEdge.x+atEdge.w>=atEdge.sw-16,'Drag should reach the workspace edge');
    await page.click('#window-arrange');
    await page.click(dock('pocket'));
    await tick(page);
    const dx=travel(original,'x',82), dy=travel(original,'y',52);
    await drag(page,handle('pocket'),dx,dy);
    const moved=await bounds(page,'pocket');
    assertRect(moved,{...original,x:original.x+dx,y:original.y+dy},'Pointer move');
    assert.ok(Math.abs(dx)+Math.abs(dy)>20,'Fixture must move the window');
    await drag(page,resize('pocket'),-70,-46);
    const sized=await bounds(page,'pocket');
    assert.ok(sized.w<moved.w-10 || sized.h<moved.h-10,'Resize grip must resize the window');
    assertInStage(sized,'pocket after resize');

    await page.locator(handle('pocket')).focus();
    const arrow=travel(sized,'x',16)>0 ? 'ArrowRight' : 'ArrowLeft';
    await page.keyboard.press(arrow);
    await tick(page);
    const keyed=await bounds(page,'pocket');
    assert.notEqual(keyed.x,sized.x,'Keyboard move');
    await page.locator(resize('pocket')).focus();
    await page.keyboard.press('ArrowRight');
    await tick(page);
    const resizedByKey=await bounds(page,'pocket');
    assert.ok(resizedByKey.w>keyed.w,'Keyboard resize');
    await page.locator(handle('pocket')).focus();
    await page.keyboard.press('Shift+ArrowDown');
    await tick(page);
    const normal=await bounds(page,'pocket');
    assert.ok(normal.h>resizedByKey.h,'Shift + arrow on the title resizes the window');
    await page.click(panel('pocket')+' [data-window-maximize]');
    await page.waitForSelector(panel('pocket')+'[data-maximized=true]');
    const full=await bounds(page,'pocket');
    assert.ok(full.w>=full.sw-5 && full.h>=full.sh-5,'Maximize must fill the workspace');
    await page.click(panel('pocket')+' [data-window-maximize]');
    await tick(page);
    assertRect(await bounds(page,'pocket'),normal,'Unmaximize');

    await page.click(panel('pocket')+' [data-window-minimize]');
    await page.locator(panel('pocket')+'[data-minimized=true]').waitFor({state:'attached'});
    assert.ok(await page.locator(panel('pocket')).evaluate(el=>{
      const title=el.querySelector('[data-window-handle]').getBoundingClientRect();
      return el.inert && !el.contains(document.elementFromPoint(title.x+15,title.y+title.height/2));
    }),'A minimized window must leave the visible, interactive workspace');
    const arps=await pocket.evaluate(()=>windowTestMIDI.arp);
    await pocket.waitForFunction(before=>windowTestMIDI.held.size>=3 && windowTestMIDI.arp>before,arps);
    assert.deepEqual(await readDocumentTokens(page),docs,'Minimized instruments must stay mounted');
    await page.click(dock('pocket'));
    await page.waitForSelector(panel('pocket')+'[data-front=true][data-minimized=false]');
    assertRect(await bounds(page,'pocket'),normal,'Restore from dock');

    await instrumentClick(page,'hand');
    await page.click(dock('pocket'));
    await page.click('#layout-grid');
    await page.click('#layout-focus');
    await page.click('#layout-windows');
    await tick(page);
    assertRect(await bounds(page,'pocket'),normal,'Switching layouts');
    assert.deepEqual(await readDocumentTokens(page),docs);
    assert.ok(await pocket.evaluate(()=>windowTestMIDI.held.size>=3));
    await page.click(dock('pocket'));
    await page.click(panel('pocket')+' [data-window-minimize]');
    await page.click('#stage-mode');
    await page.waitForSelector('#stage[data-layout=windows]');
    await page.locator(panel('pocket')+'[data-minimized=true]').waitFor({state:'attached'});
    assert.deepEqual(await readDocumentTokens(page),docs,'Stage mode must retain minimized engines');
    await page.click('#stage-mode');
    await page.click('#panic');
    await pocket.waitForFunction(()=>!windowTestMIDI.held.size);

    // A full page reload intentionally starts new engines, but should restore the desk.
    await page.reload();
    await page.waitForSelector('#studio-count[data-ready=true]');
    await page.locator(panel('pocket')+'[data-minimized=true]').waitFor({state:'attached'});
    await page.click(dock('pocket'));
    await tick(page);
    assertRect(await bounds(page,'pocket'),normal,'Saved desktop bounds');
    await page.click('#window-arrange');
    await tick(page);
    assertRect(await bounds(page,'pocket'),original,'Arrange windows');

    await page.setViewportSize({width:390,height:844});
    await tick(page);
    for (const key of studios) assertInStage(await bounds(page,key),key+' on phone');
    await page.click(dock('pocket'));
    const phone=await bounds(page,'pocket');
    const touch=await context.newCDPSession(page);
    const touchDy=travel(phone,'y',38);
    await drag(page,handle('pocket'),0,touchDy,touch);
    const afterTouch=await bounds(page,'pocket');
    assert.ok(Math.abs(afterTouch.y-phone.y)>5,'Touch dragging a title moves the window');
    assertInStage(afterTouch,'touch drag');
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'No mobile horizontal overflow');
    for (const key of studios) {
      await page.click(dock(key));
      await page.click(panel(key)+' [data-window-minimize]');
    }
    await page.waitForSelector('#windows-empty');
    await page.click(dock('piano'));
    await page.waitForSelector(panel('piano')+'[data-front=true][data-minimized=false]');
    assert.equal(await page.locator('#windows-empty').isVisible(),false);
    const tabletop=page.frameLocator('iframe[data-studio="pocket"]').locator('#table-toggle');
    await tabletop.evaluate(button=>button.click());
    assert.equal(await tabletop.getAttribute('aria-pressed'),'true');
    // The shared stage link and Windows alias open the live desk even over a saved Grid preference.
    for (const view of ['stage','windows']) {
      await page.click('#layout-grid');
      const direct=new URL(url);
      direct.searchParams.set('view',view);
      await page.goto(direct.href);
      await page.waitForSelector('body.stage-mode #stage[data-layout=windows]');
      await page.waitForSelector('#studio-count[data-ready=true]');
      if (view==='stage') await playStageTrackpad(page,touch);
      else {
        const pocket=page.frameLocator('iframe[data-studio="pocket"]');
        assert.equal(await pocket.locator('#table-toggle').getAttribute('aria-pressed'),'true','Ordinary window sessions retain Tabletop');
        await page.click(dock('pocket'));
        await page.click(panel('pocket')+' [data-window-maximize]');
        await page.waitForSelector(panel('pocket')+'[data-maximized=true]');
        await page.click(panel('pocket')+' [data-window-maximize]');
      }
    }
    assert.deepEqual(errors,[]);
    console.log('Window movement, resizing, stacking, maximize/restore, dock, persistent arrangement, touch, live MIDI while minimized, global stop, and the four-studio Trackpad Stage rehearsal passed.');
  } finally {
    await browser.close();
  }
}
check(process.argv[2]).catch(error=>{console.error(error);process.exitCode=1;});
