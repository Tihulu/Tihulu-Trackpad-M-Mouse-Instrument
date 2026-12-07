// SPDX-License-Identifier: AGPL-3.0-or-later
// Run with the site's docs/ served over HTTP and pass the /mac-studio/ URL.
// The CI runner has no MIDI endpoints or Apple sensors. Only the hardware port
// boundaries are simulated. User interactions, audio output and routing run in Chromium.
const assert = require('node:assert/strict');
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

function installProbe() {
  const meters = [], packets = [];
  const connect = AudioNode.prototype.connect;
  AudioNode.prototype.connect = function(destination, ...rest) {
    if (destination instanceof AudioDestinationNode) {
      const analyser = this.context.createAnalyser();
      connect.call(this, analyser);
      meters.push(analyser);
    }
    return connect.call(this, destination, ...rest);
  };
  const makePort = id => ({id,name:id,type:'output',state:'connected',connection:'open',
    send(bytes) { packets.push({port:id,bytes:Array.from(bytes)}); }});
  const input = {id:'keys',name:'Stage keyboard',type:'input',state:'connected',connection:'open'};
  const access = {
    inputs:new Map([[input.id,input]]),
    outputs:new Map(['daw','monitor'].map(id=>[id,makePort(id)])),
  };
  Object.defineProperty(navigator, 'requestMIDIAccess', {value:async () => access});
  window.probe = {packets, input, peak() {
    let peak = 0;
    for (const meter of meters) {
      const samples = new Float32Array(meter.fftSize);
      meter.getFloatTimeDomainData(samples);
      for (const sample of samples) peak = Math.max(peak,Math.abs(sample));
    }
    return peak;
  }};
}

async function fieldNumber(page, selector, value) {
  const input = page.locator(selector);
  await input.fill(String(value));
  await input.press('Tab');
}

async function openSettings(page, selector) {
  const details = page.locator('details').filter({has:page.locator(selector)});
  if (!await details.evaluate(el=>el.open)) await details.locator('summary').click();
}

async function expectPacket(page, port, status, data1, data2) {
  await page.waitForFunction(query => probe.packets.some(p =>
    p.port === query.port && p.bytes[0] === query.status && p.bytes[1] === query.data1 &&
    (query.data2 === undefined || p.bytes[2] === query.data2)), {port,status,data1,data2});
}

async function clearPackets(page) { await page.evaluate(()=>{probe.packets.length=0;}); }

async function newContact(context, page) {
  const cdp = await context.newCDPSession(page), surface=page.locator('#surface');
  async function point(fraction, y) {
    const r = await surface.boundingBox();
    return {id:1,x:Math.round(r.x+r.width*fraction),y:Math.round(r.y+r.height*y)};
  }
  const send = (type,touchPoints) => cdp.send('Input.dispatchTouchEvent', {type,touchPoints});
  return {
    down:async (x=.05,y=.63) => {await surface.scrollIntoViewIfNeeded();await send('touchStart',[await point(x,y)]);},
    move:async (x,y) => send('touchMove',[await point(x,y)]),
    up:() => send('touchEnd',[]),
  };
}

async function webStudio(browser, url) {
  const context = await browser.newContext({hasTouch:true,viewport:{width:1250,height:930}});
  try {
    await context.addInitScript(installProbe);
    const page = await context.newPage(), errors=[];
    page.on('pageerror',e=>errors.push(String(e)));
    await page.goto(url);
    await page.waitForFunction(()=>document.querySelector('#scale')?.options.length>10);
    const contact=await newContact(context,page);
    // Actual nonzero PCM on first touch and a quiet device after lifting it.
    await contact.down();
    await page.waitForFunction(()=>probe.peak()>.001 && document.querySelector('#note-readout').textContent!=='—');
    await contact.move(.7,.5);
    await contact.up();
    await page.waitForFunction(()=>probe.peak()<.0001 && document.querySelector('#note-readout').textContent==='—');

    await page.click('#midi-connect');
    await page.selectOption('#output-mode','both');await page.selectOption('#midi-port','daw');
    await page.uncheck('#route-tuned');await fieldNumber(page,'#midi-channel',3);
    await clearPackets(page);await contact.down();await expectPacket(page,'daw',0x92,60);
    await contact.up();await expectPacket(page,'daw',0x82,60,0);
    // Change endpoints while playing. The old destination gets its note-off.
    await clearPackets(page);await contact.down();
    await expectPacket(page,'daw',0x92,60);
    await page.locator('#midi-port').selectOption('monitor');
    await expectPacket(page,'daw',0x82,60,0);
    await contact.up();await clearPackets(page);
    await contact.down();await expectPacket(page,'monitor',0x92,60);
    await contact.up();await expectPacket(page,'monitor',0x82,60,0);
    assert.ok(await page.evaluate(()=>probe.packets.every(p=>p.port==='monitor')));
    await page.selectOption('#midi-input','keys');
    await page.evaluate(()=>{probe.input.onmidimessage({data:[0x90,73,95]});probe.input.onmidimessage({data:[0x80,73,0]});});
    await expectPacket(page,'monitor',0x92,73,95);await expectPacket(page,'monitor',0x82,73,0);
    await page.click('button[data-mode=drums]');
    const pads=page.locator('#surface [data-pad]');assert.equal(await pads.count(),16);
    await pads.first().tap();
    await expectPacket(page,'monitor',0x99,36);await expectPacket(page,'monitor',0x89,36,0);

    await page.click('button[data-mode=fretless]');await page.selectOption('#root','7');
    await page.selectOption('#assignment-source','x');await page.selectOption('#assignment-target','cc');
    await fieldNumber(page,'#assignment-cc',21);await page.click('#assignment-add');
    await clearPackets(page);await contact.down(.5);
    await page.waitForFunction(()=>probe.packets.some(p=>p.port==='monitor' && p.bytes[0]===0xb2 && p.bytes[1]===21 && p.bytes[2]>55));
    await contact.up();await expectPacket(page,'monitor',0xb2,21,0);

    await openSettings(page,'#set-save');
    await page.fill('#set-name','Rehearsal in G');await page.click('#set-save');
    const [download]=await Promise.all([page.waitForEvent('download'),page.click('#set-export')]);
    assert.equal(download.suggestedFilename(),'tihulu-mac-studio.json');
    await page.locator('#set-import').setInputFiles(await download.path());
    await page.locator('#status').filter({hasText:'Setup imported'}).waitFor();

    await page.selectOption('#root','1');await page.click('button[data-mode=drums]');
    await page.selectOption('#midi-port','daw');
    await page.reload();
    await page.click('#midi-connect');
    await openSettings(page,'#set-select');
    await page.selectOption('#set-select',{label:'Rehearsal in G'});await page.click('#set-load');
    assert.equal(await page.inputValue('#root'),'7');
    assert.equal(await page.inputValue('#midi-port'),'monitor');assert.equal(await page.inputValue('#midi-channel'),'3');
    assert.equal(await page.locator('button[data-mode=fretless]').getAttribute('aria-pressed'),'true');
    await page.click('#lang');
    assert.equal(await page.locator('html').getAttribute('lang'),'tr');
    assert.match(await page.locator('button[data-mode=fretted]').innerText(),/Perdeli/i);
    await page.setViewportSize({width:360,height:780});
    for (const device of ['trackpad','mouse','helper','lid','touchbar']) {
      await page.click('[data-device='+device+']');
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1), 'Narrow layout: '+device);
    }
    assert.deepEqual(errors,[]);
  } finally {await context.close();}
}

async function advancedStudio(browser, url) {
  const context=await browser.newContext({hasTouch:true,viewport:{width:1240,height:960}});
  try {
    await context.addInitScript(installProbe);
    const page=await context.newPage(),errors=[];
    page.on('pageerror',e=>errors.push(String(e)));
    await page.goto(url);await page.waitForSelector('button[data-mode=chords]');
    await page.click('#start-audio');await page.click('#midi-connect');
    await page.selectOption('#output-mode','both');await page.selectOption('#midi-port','daw');await page.check('#route-tuned');
    const contact=await newContact(context,page);
    // Three explicit fractional notes hit independent channels as a single press.
    await page.click('button[data-mode=chords]');await openSettings(page,'#inst-chordNotes');
    await page.fill('#inst-chordNotes','60.25, 63.86, 67.02');await page.locator('#inst-chordNotes').press('Tab');
    assert.equal(await page.locator('#surface [data-pad]').count(),8);
    await clearPackets(page);await contact.down(.04,.16);
    await page.waitForFunction(()=>probe.peak()>.001 && probe.packets.filter(m=>(m.bytes[0]&0xf0)===0x90).length===3);
    const chord=await page.evaluate(()=>probe.packets.filter(m=>(m.bytes[0]&0xf0)===0x90).map(m=>m.bytes));
    assert.deepEqual(chord.map(b=>b[1]),[60,64,67]);assert.equal(new Set(chord.map(b=>b[0])).size,3);
    assert.equal(await page.evaluate(()=>probe.packets.filter(m=>(m.bytes[0]&0xf0)===0xe0 && (m.bytes[1]!==0 || m.bytes[2]!==64)).length),3);
    await contact.move(.78,.8);await contact.up();
    for(const [status,note] of chord)await expectPacket(page,'daw',status-16,note,0);
    // Real fret editing, tuning and rendering and a fractional note on an actual touch.
    await page.click('button[data-mode=guitar]');await page.selectOption('#inst-tuning','dropD');
    await page.selectOption('#inst-division','53');
    await clearPackets(page);await contact.down(1.5/54,.93);
    await page.waitForFunction(()=>probe.packets.some(m=>(m.bytes[0]&0xf0)===0x90 && m.bytes[1]===38));
    assert.ok(await page.evaluate(()=>probe.packets.some(m=>(m.bytes[0]&0xf0)===0xe0 && m.bytes[2]>64)));
    await contact.up();await page.click('button[data-mode=strings]');await page.check('#inst-stringBend');
    await page.check('#inst-stringGlide');await page.selectOption('#inst-response','sensitive');
    await clearPackets(page);await contact.down(.1,.58);await contact.move(.1,.49);await contact.up();
    assert.ok(await page.evaluate(()=>probe.packets.filter(m=>(m.bytes[0]&0xf0)===0xe0).length>=2));
    await page.click('button[data-mode=piano]');await fieldNumber(page,'#inst-span',24);
    await clearPackets(page);await contact.down(.98,.3);await contact.up();
    assert.ok(await page.evaluate(()=>probe.packets.some(m=>(m.bytes[0]&0xf0)===0x90 && m.bytes[1]>=82)));
    // Built-in percussion and outgoing sampler notes can be edited independently.
    await page.click('button[data-mode=drums]');await page.selectOption('#inst-padLayout','strip12');
    assert.equal(await page.locator('#surface [data-pad]').count(),12);
    await page.selectOption('#inst-drumVoice','snare');
    await page.fill('#inst-drumNote','108');await page.locator('#inst-drumNote').press('Tab');
    await clearPackets(page);await contact.down(.02,.2);await expectPacket(page,'daw',0x99,108);
    await contact.move(.29,.5);await contact.up();
    assert.ok(await page.evaluate(()=>probe.packets.filter(m=>m.bytes[0]===0x99).length>=2));
    // A reload includes per-pad overrides and selected instrument settings.
    await page.reload();await openSettings(page,'#inst-drumNote');
    assert.equal(await page.inputValue('#inst-drumNote'),'108');assert.equal(await page.inputValue('#inst-drumVoice'),'snare');
    assert.equal(await page.inputValue('#inst-padLayout'),'strip12');
    assert.deepEqual(errors,[]);
  } finally {await context.close();}
}

function installNativeHost() {
  const commands=[];
  const ports={type:'ports',inputs:[{id:'native-keys',name:'Native Keys'}],outputs:[{id:'native-daw',name:'Native DAW'}]};
  const devices={type:'devices',trackpad:true,mouse:true,lid:true,touchBar:true,haptics:true,musicalHaptics:true,setupFiles:true};
  let active=false, input='';
  const emit=detail=>{
    if(detail.type==='midiIn' && (!active || !input))return;
    window.dispatchEvent(new CustomEvent('macstudio-native',{detail}));
  };
  function report() {emit(ports);emit(devices);emit({type:'capture',active});}
  const postMessage=cmd=>{
    commands.push(cmd);
    if (active && cmd.type==='midiInput') input=cmd.port;
    if (active && cmd.type==='midi') window.probe.packets.push({port:cmd.port,bytes:cmd.bytes});
    if (cmd.type==='start') active=true;
    if (cmd.type==='stop') {active=false;input='';queueMicrotask(()=>emit({type:'inputReset'}));}
    if (['start','stop','status'].includes(cmd.type)) queueMicrotask(report);
  };
  Object.defineProperty(window,'webkit',{configurable:true,value:{messageHandlers:{macStudio:{postMessage}}}});
  window.host={emit,commands,report};
}

async function nativeStudio(browser, url) {
  const context=await browser.newContext({viewport:{width:1180,height:900}});
  try {
    await context.addInitScript(installProbe);await context.addInitScript(installNativeHost);
    const page=await context.newPage(), errors=[];
    page.on('pageerror',e=>errors.push(String(e)));
    await page.goto(url);
    await page.waitForFunction(()=>document.querySelector('#scale')?.options.length>10);
    await page.click('#bridge-connect');
    await page.waitForFunction(()=>host.commands.some(m=>m.type==='start'));
    await page.click('#start-audio');
    await page.selectOption('#output-mode','both');
    await page.selectOption('#midi-port','native-daw');await page.check('#route-tuned');
    await clearPackets(page);
    const send=detail=>page.evaluate(frame=>host.emit(frame),detail);
    const emitContacts=(source,contacts)=>send({type:'contacts',source,contacts});
    const a={id:3,x:.05,y:.7,pressure:.75},b={id:4,x:.48,y:.54,pressure:.8};
    await emitContacts('trackpad',[a,b]);
    await page.waitForFunction(()=>probe.packets.filter(p=>(p.bytes[0]&0xf0)===0x90).length===2);
    const attacks=await page.evaluate(()=>probe.packets.filter(p=>(p.bytes[0]&0xf0)===0x90).map(p=>p.bytes));
    const ch=attacks.map(bytes=>bytes[0]&15);
    assert.notEqual(ch[0],ch[1]);
    await emitContacts('trackpad',[{...a,y:.31},b]);
    await page.waitForFunction(channel=>probe.packets.some(p=>p.bytes[0]===(0xb0|channel) && p.bytes[1]===1 && p.bytes[2]>64),ch[0]);
    await emitContacts('trackpad',[b]);await expectPacket(page,'native-daw',0x80|ch[0],attacks[0][1],0);
    await emitContacts('trackpad',[]);await expectPacket(page,'native-daw',0x80|ch[1],attacks[1][1],0);
    await page.waitForFunction(()=>probe.peak()<.0001);
    assert.ok(await page.evaluate(()=>host.commands.some(c=>c.type==='haptic')));

    // A physical click edge is attributed to one raw mouse contact. The musical
    // actuator emits a pitched voice; with motor-only output the local/MIDI route stays quiet.
    await page.click('[data-device=mouse]');await openSettings(page,'#inst-trigger');
    await page.selectOption('#inst-trigger','click');await page.selectOption('#inst-surfaceRoute','motor');
    await fieldNumber(page,'#inst-motorGain',.4);
    await clearPackets(page);await emitContacts('mouse',[{...a,size:.88}]);
    assert.equal(await page.evaluate(()=>host.commands.filter(c=>c.type==='hapticTone' && c.notes?.length).length),0);
    await send({type:'button',source:'mouse',id:a.id,down:true,pressure:.8});
    await page.waitForFunction(()=>host.commands.some(c=>c.type==='hapticTone' && c.source==='mouse' && c.gain===.4 && c.notes?.length===1));
    await send({type:'button',source:'mouse',id:a.id,down:false});await emitContacts('mouse',[]);
    await page.waitForFunction(()=>host.commands.some(c=>c.type==='hapticTone' && c.source==='mouse' && c.notes?.length===0));
    assert.ok(await page.evaluate(()=>probe.packets.every(p=>(p.bytes[0]&0xf0)!==0x90)));
    await page.selectOption('#inst-surfaceRoute','sound');await page.selectOption('#inst-trigger','touch');
    await page.selectOption('#inst-surfaceChannel','5');await page.check('#inst-separateSustain');await page.check('#inst-sizeSustain');
    await clearPackets(page);
    await emitContacts('mouse',[{...a,size:.85}]);await expectPacket(page,'native-daw',0xb4,64,127);
    await emitContacts('trackpad',[b]);
    const channels=await page.evaluate(()=>probe.packets.filter(p=>(p.bytes[0]&0xf0)===0x90).map(p=>p.bytes[0]&15));
    assert.equal(channels[0],4);assert.notEqual(channels[0],channels[1]);assert.equal(channels.length,2);
    await emitContacts('mouse',[]);await expectPacket(page,'native-daw',0xb4,64,0);
    assert.ok(await page.evaluate(ch=>probe.packets.every(p=>p.bytes[0]!==0x80+ch),channels[1]));
    await emitContacts('trackpad',[]);
    // Hardware MIDI input, switch pedal, and independently configured strip slot.
    await page.selectOption('#midi-input','native-keys');await clearPackets(page);
    await send({type:'midiIn',bytes:[0x90,76,99]});await expectPacket(page,'native-daw',0x90,76,99);
    await send({type:'midiIn',bytes:[0x80,76,0]});await expectPacket(page,'native-daw',0x80,76,0);
    await send({type:'lid',degrees:65});await send({type:'lid',degrees:125});
    await expectPacket(page,'native-daw',0xb0,64,127);
    await send({type:'lid',degrees:65});await expectPacket(page,'native-daw',0xb0,64,0);
    await page.click('[data-device=lid]');
    assert.equal(await page.locator('#lid-source').inputValue(),'hardware');
    assert.ok(await page.locator('#lid-preview').isDisabled());
    await send({type:'lid',degrees:130});await expectPacket(page,'native-daw',0xb0,64,127);
    await clearPackets(page);await page.click('#lid-neutral');
    await expectPacket(page,'native-daw',0xb0,64,0);
    const captureStillOn=await page.locator('#bridge-connect').getAttribute('aria-pressed');
    assert.equal(captureStillOn,'true');
    const preview=deg=>page.locator('#lid-preview').evaluate((el,value)=>{el.value=value;el.dispatchEvent(new Event('input'));},deg);
    await clearPackets(page);
    await send({type:'lid',degrees:130});await send({type:'lid',degrees:131});
    assert.match(await page.locator('#lid-value').innerText(),/50° · Neutral/);
    await preview(150);
    assert.match(await page.locator('#lid-value').innerText(),/150° · Preview/);
    assert.equal(await page.evaluate(()=>probe.packets.length),0);
    await page.selectOption('#lid-source','preview');await preview(150);
    await expectPacket(page,'native-daw',0xb0,64,127);
    await clearPackets(page);await send({type:'lid',degrees:65});
    assert.equal(await page.evaluate(()=>probe.packets.length),0);
    await page.selectOption('#lid-source','hardware');
    await expectPacket(page,'native-daw',0xb0,64,0);
    await page.selectOption('#lid-target','filter');await page.selectOption('#lid-mode','continuous');
    await send({type:'lid',degrees:150});await expectPacket(page,'native-daw',0xb0,74,127);
    await clearPackets(page);await page.click('#lid-neutral');
    await expectPacket(page,'native-daw',0xb0,74,0);
    assert.equal(await page.evaluate(()=>probe.packets.some(p=>p.bytes[1]===74 && p.bytes[2]===104)),false);
    await page.click('[data-device=touchbar]');
    const noteSlot=page.locator('[data-slot="0"]');
    const noteMessages=()=>page.evaluate(()=>probe.packets.filter(({bytes})=>
      bytes[1]===60 && [0x80,0x90].includes(bytes[0]&0xf0)).map(({bytes})=>bytes[0]&0xf0));
    for (const origin of ['hardware','screen']) {
      await clearPackets(page);
      const touch=(id,down)=>origin==='hardware'
        ? send({type:'touchbar',index:0,down,value:.4,owner:'finger-'+id})
        : noteSlot.dispatchEvent(down?'pointerdown':'pointerup',{pointerId:id,button:0,clientX:10});
      await touch(1,true);await touch(2,true);await touch(1,false);
      assert.deepEqual(await noteMessages(),[0x90],origin+' released a note that another finger still holds');
      assert.equal(await noteSlot.evaluate(el=>el.classList.contains('active')),true);
      await touch(2,false);
      assert.deepEqual(await noteMessages(),[0x90,0x80],origin+' final lift must release exactly once');
      assert.equal(await noteSlot.evaluate(el=>el.classList.contains('active')),false);
    }
    await clearPackets(page);
    await send({type:'touchbar',index:0,down:true,value:.5,owner:'switch-layout'});
    await page.click('[data-tb-page=profiles]');
    assert.deepEqual(await noteMessages(),[0x90,0x80]);
    await page.click('[data-tb-page=slots]');
    await page.selectOption('#touchbar-slot','0');
    await page.selectOption('#touchbar-action','cc');await fieldNumber(page,'#touchbar-value',22);
    await page.selectOption('#touchbar-release','spring');await page.click('#touchbar-apply');
    await clearPackets(page);
    await send({type:'touchbar',index:0,down:true,value:.75});await expectPacket(page,'native-daw',0xb0,22,95);
    await send({type:'touchbar',index:0,down:false,value:0});await expectPacket(page,'native-daw',0xb0,22,0);
    await page.click('#bridge-connect');await page.waitForFunction(()=>host.commands.some(c=>c.type==='stop'));
    await clearPackets(page);await emitContacts('trackpad',[a]);
    assert.equal(await page.evaluate(()=>probe.packets.filter(p=>(p.bytes[0]&0xf0)===0x90).length),0);
    await page.click('#bridge-connect');
    await page.waitForFunction(()=>host.commands.filter(c=>c.type==='midiInput' && c.port==='native-keys').length>=2);
    await send({type:'midiIn',bytes:[0x90,79,88]});await expectPacket(page,'native-daw',0x90,79,88);
    await send({type:'midiIn',bytes:[0x80,79,0]});await expectPacket(page,'native-daw',0x80,79,0);
    // The WKWebView uses an AppKit sheet. Only a recognized setup from the selected file changes the instrument.
    await openSettings(page,'#set-export');
    await page.fill('#set-name','Mac preset ç');
    await page.click('#set-export');
    const exported=await page.evaluate(()=>JSON.parse(host.commands.findLast(c=>c.type==='saveSetupFile').json));
    assert.equal(exported.application,'Tihulu Mac Studio');
    assert.equal(exported.name,'Mac preset ç');
    assert.equal(exported.setup.slots[0].value,22);
    await page.click('#set-import');
    assert.ok(await page.evaluate(()=>host.commands.some(c=>c.type==='openSetupFile')));
    await send({type:'setupFile',result:'imported',json:'{"application":"Other","version":1}'});
    assert.match(await page.locator('#status').innerText(),/Choose an exported/);
    assert.equal(await page.inputValue('#set-name'),'Mac preset ç');
    exported.setup.slots[0].label='Imported slot';exported.name='Restored';
    await send({type:'setupFile',result:'imported',json:JSON.stringify(exported)});
    assert.equal(await page.inputValue('#set-name'),'Restored');
    assert.equal(await page.locator('[data-slot="0"]').textContent(),'Imported slot');
    assert.deepEqual(errors,[]);
  }finally{await context.close();}
}

async function browserLidPedal(browser,url) {
  const page=await browser.newPage();
  try {
    await page.addInitScript(installProbe);
    await page.addInitScript(()=>{
      const hid=new EventTarget(), device=new EventTarget();
      Object.assign(device,{
        vendorId:0x05ac,productId:0x8104,opened:false,
        collections:[{usagePage:0x20,usage:0x8a,inputReports:[{reportId:1,items:[
          {usages:[0x20047f],reportSize:9,reportCount:1,logicalMaximum:360,isAbsolute:true}
        ]}]}],
        async open(){this.opened=true;},async close(){this.opened=false;}
      });
      hid.requestDevice=async()=>[device];
      Object.defineProperty(navigator,'hid',{value:hid});
      window.moveLid=degrees=>{
        const data=new DataView(new ArrayBuffer(2));
        data.setUint16(0,degrees,true);
        device.dispatchEvent(Object.assign(new Event('inputreport'),{device,reportId:1,data}));
      };
    });
    await page.goto(url);
    await page.click('#start-audio');await page.click('#midi-connect');
    await page.selectOption('#output-mode','both');await page.selectOption('#midi-port','daw');
    await page.click('[data-device=lid]');
    assert.ok(await page.locator('#bridge-connect').isHidden());
    await page.click('#browser-lid-connect');
    await page.waitForFunction(()=>document.querySelector('#browser-lid-status').textContent.includes('first angle'));
    assert.notEqual(await page.locator('#lid-source').inputValue(),'hardware');
    await clearPackets(page);
    await page.evaluate(()=>moveLid(120));
    assert.equal(await page.locator('#lid-source').inputValue(),'hardware');
    assert.match(await page.locator('#lid-value').textContent(),/120°/);
    await expectPacket(page,'daw',0xb0,64,127);
    await page.click('#lid-neutral');
    await expectPacket(page,'daw',0xb0,64,0);
    await clearPackets(page);
    await page.evaluate(()=>moveLid(125));
    assert.equal(await page.locator('#lid-source').inputValue(),'off');
    assert.equal(await page.evaluate(()=>probe.packets.length),0);
    await page.selectOption('#lid-source','hardware');
    await page.evaluate(()=>moveLid(130));
    await expectPacket(page,'daw',0xb0,64,127);
    await page.click('#panic');
    await clearPackets(page);await page.evaluate(()=>moveLid(135));
    assert.equal(await page.locator('#lid-source').inputValue(),'off');
    assert.equal(await page.evaluate(()=>probe.packets.length),0);
    await page.selectOption('#lid-source','hardware');await page.evaluate(()=>moveLid(140));
    await expectPacket(page,'daw',0xb0,64,127);
    await page.click('#browser-lid-connect');
    await expectPacket(page,'daw',0xb0,64,0);
    assert.equal(await page.locator('#lid-source').inputValue(),'off');
  } finally { await page.close(); }
}

async function main(url) {
  const browser=await chromium.launch({executablePath:process.env.CHROME_BIN});
  try {
    await browserLidPedal(browser,url);console.log('PASS browser-only WebHID pedal with controlled readings, MIDI sustain, neutral and disconnect.');
    await webStudio(browser,url);console.log('PASS browser touch PCM, note release, routing, drum kit, gesture CC, setup recall, Turkish and responsive device views.');
    await advancedStudio(browser,url);console.log('PASS edited microtonal chords, 53-EDO frets, string bends, scale keyboard, reassigned drum strips and persistence.');
    await nativeStudio(browser,url);console.log('PASS click-owned pitched haptic events, separate mouse sustain, simulated companion capture, two contacts, independent vibrato and releases, CoreMIDI, lid pedal, strip programming and hardware stop.');
  }finally{await browser.close();}
}
module.exports={installProbe,openSettings,clearPackets};
if (require.main===module) main(process.argv[2] || 'http://localhost:8000/mac-studio/').catch(error=>{console.error(error);process.exitCode=1;});
