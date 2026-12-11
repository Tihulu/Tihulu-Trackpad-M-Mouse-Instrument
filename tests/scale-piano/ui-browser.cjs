// SPDX-License-Identifier: AGPL-3.0-or-later
// node tests/scale-piano/ui-browser.cjs http://localhost:8000/scale-piano/
const assert = require('node:assert/strict');
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

function devices(denied) {
  window.wire = [];
  window.requests = 0;
  const input = {id:'keys', name:'Virtual stage keyboard', type:'input', state:'connected', open:async()=>input};
  const output = {id:'out',name:'Recording MIDI destination',type:'output',state:'connected',send:bytes=>wire.push([...bytes])};
  const access = {inputs:new Map([[input.id,input]]),outputs:new Map([[output.id,output]])};
  Object.defineProperty(navigator,'requestMIDIAccess',{value:async options=>{
    window.requests++;
    if (options?.sysex) throw Error('Unexpected system-exclusive permission');
    if (denied) throw new DOMException('Not allowed','NotAllowedError');
    return access;
  }});
  window.playInput = (...bytes)=>input.onmidimessage?.({data:Uint8Array.from(bytes)});
  window.disconnectInput = ()=>{input.state='disconnected';access.onstatechange?.({port:input});};
  const connect = AudioNode.prototype.connect, meters=[];
  AudioNode.prototype.connect = function(target,...rest){
    if(target instanceof AudioDestinationNode){
      const meter=this.context.createAnalyser();meter.fftSize=512;
      connect.call(this,meter);meters.push(meter);
    }
    return connect.call(this,target,...rest);
  };
  window.audible = ()=>meters.some(m=>{
    const samples=new Float32Array(m.fftSize);m.getFloatTimeDomainData(samples);
    return samples.some(v=>Math.abs(v)>.0001);
  });
}

async function run(url) {
  const browser=await chromium.launch({executablePath:process.env.CHROME_BIN});
  const errors=[];
  try {
    const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:3});
    await context.addInitScript(devices,false);
    const page=await context.newPage();page.setDefaultTimeout(6000);
    page.on('pageerror',err=>errors.push(err.message));
    await page.goto(url);await page.waitForSelector('.key.white');await page.evaluate(()=>document.fonts.ready);
    const key=n=>page.locator('.key[data-note="'+n+'"]');
    const expectPressed=(n,pressed)=>page.waitForFunction(({n,pressed})=>
      document.querySelector('.key[data-note="'+n+'"]')?.getAttribute('aria-pressed')===String(pressed),{n,pressed},{timeout:1900});
    const editKey=n=>page.selectOption('#editKey',String(n));
    const cents=async()=>Number(await page.inputValue('#cents'));
    const click=id=>page.locator('#'+id).click();
    const messages=()=>page.evaluate(()=>wire.slice());
    const ons=bytes=>bytes.filter(([s,,v])=>(s&240)===144 && v>0);
    for(const width of [320,375,390,430,480,768]){
      await page.setViewportSize({width,height:844});await page.waitForFunction(expected=>document.querySelectorAll('.key').length===expected,width<=480?13:25);
      const size=await page.evaluate(()=>{
        const rect=s=>document.querySelector(s).getBoundingClientRect();
        return [innerWidth,document.documentElement.scrollWidth,rect('.white').width,rect('.black').width,rect('.white').height];
      });
      assert.ok(size[1]<=size[0]+1,'no horizontal page overflow at '+width);
      assert.ok(size[2]>27 && size[3]>17 && size[4]>=100,'touch geometry at '+width+' '+size);
    }
    await page.setViewportSize({width:390,height:844});
    await click('lang');assert.equal(await page.locator('html').getAttribute('lang'),'tr');
    assert.equal(await page.locator('#connect').textContent(),'MIDI bağla');
    await page.locator('[data-family=classical]').click();await page.selectOption('#scale','classical.Major');await page.selectOption('#tonic','48');
    assert.equal(await key(49).getAttribute('aria-disabled'),'true');
    await click('editMode');await key(49).tap();assert.equal(await page.inputValue('#editKey'),'49');
    await page.check('#allowed');await page.fill('#cents','-15.375123');await click('applyCents');
    await editKey(61);assert.equal(await cents(),0);assert.equal(await page.isChecked('#allowed'),false);
    await editKey(48);await page.selectOption('#scope','repeat');await page.fill('#cents','23.125');
    await page.locator('#cents').press('Enter');await editKey(60);assert.equal(await cents(),23.125);
    await click('editMode');await page.reload();await page.waitForSelector('.key');
    assert.equal(await page.locator('html').getAttribute('lang'),'tr');assert.equal(await page.inputValue('#tonic'),'48');
    await click('editMode');await editKey(49);assert.equal(await cents(),-15.375123);assert.equal(await page.isChecked('#allowed'),true);
    await editKey(61);assert.equal(await page.isChecked('#allowed'),false);
    await editKey(60);assert.equal(await cents(),23.125);
    await page.selectOption('#tonic','50');await editKey(60);assert.equal(await cents(),0,'new tonic has its own profile');
    await page.selectOption('#tonic','48');await click('editMode');await click('lang');
    assert.equal(await page.locator('#connect').textContent(),'Connect MIDI');assert.equal(await page.evaluate(()=>requests),0);
    await click('connect');await page.selectOption('#output','out');await page.selectOption('#mode','midi');await page.selectOption('#input','keys');
    await page.evaluate(()=>{wire.length=0;playInput(0x92,48,91);playInput(0x92,49,110);playInput(0x92,61,80);});
    const incoming=await messages(), attacks=ons(incoming);
    assert.deepEqual(attacks.map(m=>m.slice(1)),[[48,91],[49,110]],'only enabled physical notes pass');
    assert.notEqual(attacks[0][0],attacks[1][0],'independent member channels');
    for(const [status,n] of attacks){
      const bend=incoming.findLast(([s])=>s===0xe0+(status&15));
      const value=bend[1]+128*bend[2]-8192, measured=value/(value<0?8192:8191)*1200;
      assert.ok(Math.abs(measured-(n===48?23.125:-15.375123))<.08,'per-key MIDI cents '+n+' '+measured);
    }
    await page.evaluate(()=>{playInput(0xe2,127,127);playInput(0xb2,11,72);playInput(0xb2,1,54);playInput(0xb2,64,127);});
    assert.equal(await page.inputValue('#pitch'),'1');assert.equal(await page.inputValue('#expression'),'72');
    assert.equal(await page.inputValue('#modulation'),'54');assert.equal(await page.isChecked('#sustain'),true);
    const beforeBlur=await messages();
    await page.evaluate(()=>{const slider=document.querySelector('#pitch');slider.focus();slider.blur();});
    assert.deepEqual(await messages(),beforeBlur,'focus alone cannot center the USB wheel');
    await page.evaluate(()=>{
      const slider=document.querySelector('#pitch');
      slider.value='-0.5';slider.dispatchEvent(new Event('input'));
    });
    assert.equal(await page.inputValue('#pitch'),'-0.5');
    await page.dispatchEvent('#pitch','pointerup');
    assert.equal(await page.inputValue('#pitch'),'1','the USB wheel resumes after a screen gesture');
    assert.equal(await page.isChecked('#sustain'),true);
    await page.evaluate(()=>playInput(0xb2,121,0));
    assert.equal(await page.inputValue('#pitch'),'0');
    assert.equal(await page.inputValue('#expression'),'127');
    assert.equal(await page.isChecked('#sustain'),false);
    await expectPressed(48,true);await expectPressed(49,true);
    await page.evaluate(()=>{playInput(0x82,48,0);playInput(0x92,49,0);playInput(0xb2,64,0);playInput(0xe2,0,64);});
    await expectPressed(48,false);await expectPressed(49,false);
    // Keep a tuned bass key down across more attacks than both the MPE pool and the voice cap.
    const phrase=Array.from({length:120},(_,i)=>[49,50,60][i%3]);
    for(const route of ['midi','both']){
      await page.selectOption('#mode',route);
      await page.evaluate(notes=>{
        wire.length=0;playInput(0x92,48,89);playInput(0xb2,64,127);
        for(const note of notes){playInput(0x92,note,95);playInput(0x82,note,0);}
      },phrase);
      const sustained=await messages(), phraseOns=ons(sustained);
      assert.equal(phraseOns.length,phrase.length+1,'no missing attacks under sustain');
      assert.deepEqual(phraseOns.map(m=>m[1]),[48,...phrase]);
      const bass=phraseOns[0], bassMember=bass[0]&15;
      const pedal=bytes=>bytes.filter(([s,cc])=>s>>4===11 && cc===64);
      // A newly connected route initializes CC64 before the first Note On.
      assert.deepEqual(pedal(sustained.slice(sustained.indexOf(bass))),[[0xb0,64,127]]);
      assert.ok(!sustained.some(([s,cc])=>s>>4===11 && [120,123].includes(cc)),'no channel panic to make room');
      await page.evaluate(()=>playInput(0xb2,64,0));await expectPressed(48,true);
      const lifted=await messages();
      assert.deepEqual(pedal(lifted.slice(sustained.length)),[[0xb0,64,0]]);
      assert.ok(!lifted.slice(sustained.indexOf(bass)+1).some(([s])=>(s&15)===bassMember),
        'the held bass member is neither reused nor retuned through pedal lift');
      await page.evaluate(()=>playInput(0x82,48,0));await expectPressed(48,false);
      assert.deepEqual((await messages()).slice(lifted.length),[[0x80+bassMember,48,0]]);
    }
    await page.selectOption('#mode','midi');
    await click('editMode');const preEdit=ons(await messages()).length;
    await page.evaluate(()=>playInput(0x92,72,90));assert.equal(await page.inputValue('#editKey'),'72');
    assert.equal(ons(await messages()).length,preEdit,'physical edit selection is silent');
    await click('editMode');await page.locator('#keys').scrollIntoViewIfNeeded();
    const cdp=await context.newCDPSession(page);
    async function point(n,id) {
      const box=await key(n).boundingBox();
      const p={id,x:Math.round(box.x+box.width/2),y:Math.round(box.y+box.height*.84)};
      assert.equal(await page.evaluate(({x,y})=>document.elementFromPoint(x,y).closest('.key')?.dataset.note,p),String(n));
      return p;
    }
    const touch=(type,touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
    const c=await point(48,1),cs=await point(49,1),d=await point(50,1),g=await point(55,2);
    assert.equal(await page.inputValue('#keyGlide'),'auto');
    await page.evaluate(()=>{wire.length=0;});await touch('touchStart',[c,g]);
    await touch('touchMove',[cs,g]);await expectPressed(49,true);
    await page.waitForFunction(()=>wire.filter(([s])=>(s>>4)===14 && (s&15)!==0).length>=4);
    await page.waitForTimeout(85);
    await touch('touchEnd',[]);
    const slide=await messages(), held=ons(slide);
    assert.deepEqual(held.map(m=>m[1]),[48,55]);
    const bends=slide.filter(([s])=>s===held[0][0]+0x50).map(([,lo,hi])=>lo+128*hi);
    assert.ok(Math.abs((bends.at(-1)-8192)*1200/8191-84.624877)<.08);
    assert.equal(slide.filter(([s])=>s===held[1][0]+0x50).length,1,'the other held key stays in tune');
    await page.selectOption('#keyGlide','0');
    await page.locator('#keys').scrollIntoViewIfNeeded();
    await page.evaluate(()=>{wire.length=0;});await touch('touchStart',[c,g]);
    await expectPressed(48,true);await expectPressed(55,true);
    await touch('touchMove',[cs,g]);await expectPressed(48,false);await expectPressed(49,true);await expectPressed(55,true);
    await touch('touchMove',[d,g]);await expectPressed(49,false);await expectPressed(50,true);
    await touch('touchEnd',[]);await expectPressed(50,false);await expectPressed(55,false);
    const played=await messages();
    assert.deepEqual(ons(played).map(m=>m[1]),[48,55,49,50]);
    const noteOffs=played.filter(([s])=>(s&240)===128);
    assert.deepEqual(noteOffs.map(([s,n])=>(s&15)+':'+n).sort(),ons(played).map(([s,n])=>(s&15)+':'+n).sort());
    await page.selectOption('#midiTuning','melody');
    assert.match(await page.innerText('#routeHint'),/channel 1.*±2/i);
    await page.evaluate(()=>{wire.length=0;playInput(0x92,48,78);playInput(0x92,49,70);playInput(0x82,49,0);playInput(0x82,48,0);});
    const melody=await messages();
    assert.deepEqual(ons(melody),[[0x90,48,78],[0x90,49,70],[0x90,48,78]]);
    assert.ok(melody.every(([status])=>(status&15)===0));
    assert.ok(melody.some(([s,cc,v])=>s===0xb0 && cc===6 && v===2));
    assert.deepEqual(melody.at(-1),[0xe0,0,64]);
    await page.evaluate(()=>playInput(0x92,55,78));await expectPressed(55,true);
    await page.evaluate(()=>disconnectInput());await expectPressed(55,false);
    await context.close();
    const noMidi=await browser.newContext({viewport:{width:375,height:812},hasTouch:true,isMobile:true});
    await noMidi.addInitScript(devices,true);
    const denied=await noMidi.newPage();await denied.goto(url);await denied.click('#connect');
    assert.match(await denied.textContent('#status'),/not granted/i);
    assert.equal(await denied.inputValue('#mode'),'internal');
    const allowed=denied.locator('.key[aria-disabled=false]').first();await allowed.focus();await denied.keyboard.down('Enter');
    await denied.waitForFunction(()=>audible());await denied.keyboard.up('Enter');assert.equal(await allowed.getAttribute('aria-pressed'),'false');
    assert.deepEqual(errors,[]);
    console.log('Scale Piano UI passed: 320–768 px, two-finger touch glissando, input keyboard/multichannel output, two tuning scopes and reload, TR/EN, long MPE pedal phrases (MIDI and Both), CC controls, disconnect, and audible internal sound after MIDI permission denial.');
  } finally {await browser.close();}
}
run(process.argv[2]).catch(err=>{console.error(err);process.exitCode=1;});
