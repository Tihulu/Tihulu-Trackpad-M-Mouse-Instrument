// SPDX-License-Identifier: AGPL-3.0-or-later
// Only the opt-in workspace uses the loopback WebSocket; substitute Apple hardware and the MIDI receiver.
const assert=require('node:assert/strict');
const {once}=require('node:events');
const {setTimeout:wait}=require('node:timers/promises');
const playwright=require.resolve(process.env.PLAYWRIGHT_MODULE || 'playwright');
const {chromium}=require(playwright);
const {WebSocketServer}=require(require.resolve('ws',{paths:[playwright]}));
const {installProbe,openSettings,clearPackets}=require('./studio-browser.cjs');

async function until(fn,message) {
  const end=Date.now()+5500;
  while (Date.now()<end) {if(fn())return;await wait(20);}
  throw Error(message);
}

async function rehearse(url) {
  const server=new WebSocketServer({host:'127.0.0.1',port:47631,path:'/studio'});
  const commands=[],origins=[],errors=[];let peer,connections=0;
  server.on('connection',(socket,request)=>{
    assert.equal(socket.protocol,'tihulu-studio-v1');origins.push(request.headers.origin);
    connections++;peer=socket;
    socket.send(JSON.stringify({type:'hello',version:1}));
    socket.on('message',data=>{
      const m=JSON.parse(data); commands.push(m);
      if (m.type==='start')socket.send(JSON.stringify({type:'devices',trackpad:true,mouse:true,haptics:true,musicalHaptics:true}));
      if (m.type==='ping')socket.send(JSON.stringify({type:'pong'}));
    });
  });
  await once(server,'listening');
  const browser=await chromium.launch({executablePath:process.env.CHROME_BIN});
  try {
    const ctx=await browser.newContext({viewport:{width:1250,height:900}});
    await ctx.addInitScript(installProbe);
    const page=await ctx.newPage();
    page.on('pageerror',e=>errors.push(e.message));
    await page.goto(url);
    await page.waitForSelector('body[data-studio-ready=true]');
    assert.ok(await page.locator('#hardware-setup').isHidden());
    assert.ok(await page.locator('.hardware-shortcut').isHidden());
    assert.ok(await page.locator('#haptics-panel').isHidden());
    assert.equal(await page.locator('#inst-surfaceRoute').count(),0);
    // A preset saved for hardware-only output must still sound in a regular tab.
    await page.evaluate(()=>localStorage.setItem('tihulu.mac-studio.setup.v1',JSON.stringify({
      trackpad:{surfaceRoute:'motor'},touchbarProfile:{enabled:true,output:'motor',zones:['keys']}
    })));
    await page.reload();await page.click('#start-audio');
    for (const [device,key] of [['trackpad','#surface'],['touchbar','[data-zone=keys] .tb-note']]){
      await page.click('[data-device='+device+']');
      await page.locator(key).first().focus();
      await page.keyboard.down('Space');await page.waitForFunction(()=>probe.peak()>.001);
      await page.keyboard.up('Space');await page.waitForFunction(()=>probe.peak()<.0001);
    }
    assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('tihulu.mac-studio.setup.v1')).trackpad.surfaceRoute),'motor');
    assert.equal(connections,0,'Browser play must work without contacting Link');
    const optedIn=new URL(url);
    optedIn.searchParams.set('hardware','link');
    await page.goto(optedIn.href);await page.waitForSelector('#tab-connect');
    assert.equal(connections,0,'Opening the site should not start hardware capture');
    await page.click('#midi-connect');await page.selectOption('#output-mode','both');
    await page.selectOption('#midi-port','daw');await page.uncheck('#route-tuned');
    await openSettings(page,'#inst-surfaceRoute');await page.selectOption('#inst-surfaceRoute','both');
    await page.click('#tab-connect');
    await until(()=>commands.some(c=>c.type==='start'),'No hardware start after explicit connect');
    await openSettings(page,'#haptic-test');
    await page.click('#haptic-test');
    await until(()=>commands.some(c=>c.type==='haptic'),'No short actuator cue');
    const contacts=list=>peer.send(JSON.stringify({type:'contacts',source:'trackpad',contacts:list}));
    const a={id:19,x:.02,y:.6,size:.4},b={id:22,x:.6,y:.6,size:.55};
    await clearPackets(page);contacts([a,b]);
    await page.waitForFunction(()=>probe.packets.filter(p=>p.port==='daw' && (p.bytes[0]&240)===144 && p.bytes[2]>0).length===2);
    const notes=await page.evaluate(()=>probe.packets.filter(p=>(p.bytes[0]&240)===144 && p.bytes[2]>0).map(p=>p.bytes[1]));
    assert.notEqual(notes[0],notes[1]);
    const motorOns=()=>commands.filter(c=>c.type==='hapticTone' && c.notes?.length);
    await until(()=>motorOns().length===2,'Two fingers should start two motor voices');
    contacts([b]);
    await page.waitForFunction(n=>probe.packets.some(p=>(p.bytes[0]&240)===128 && p.bytes[1]===n),notes[0]);
    assert.equal(await page.evaluate(n=>probe.packets.some(p=>(p.bytes[0]&240)===128 && p.bytes[1]===n),notes[1]),false);
    await until(()=>commands.some(c=>c.type==='hapticTone' && c.notes?.length===0 && c.owner===motorOns()[0].owner),'First motor voice did not release');
    peer.close();
    await page.waitForFunction(n=>probe.packets.some(p=>(p.bytes[0]&240)===128 && p.bytes[1]===n),notes[1]);
    await page.waitForFunction(()=>probe.peak()<.0001);
    await page.click('#tab-connect');
    await until(()=>commands.filter(c=>c.type==='start').length===2,'Reconnect did not start a new session');
    await clearPackets(page);contacts([a]);
    await page.waitForFunction(()=>probe.packets.some(p=>(p.bytes[0]&240)===144 && p.bytes[2]>0));
    const closed=once(peer,'close');await page.evaluate(()=>window.dispatchEvent(new Event('blur')));await closed;
    await page.waitForFunction(n=>probe.packets.some(p=>(p.bytes[0]&240)===128 && p.bytes[1]===n),notes[0]);
    assert.equal(connections,2);assert.ok(origins.every(origin=>origin===new URL(url).origin));
    assert.deepEqual(errors,[]);
    await ctx.close();
    console.log('PASS installation-free default, opt-in loopback WebSocket, two independent contacts, motor start/release, Web MIDI, disconnect and focus loss.');
  }finally{
    await browser.close();
    for(const client of server.clients)client.terminate();
    await new Promise(resolve=>server.close(resolve));
  }
}
rehearse(process.argv[2] || 'http://127.0.0.1:8899/').catch(e=>{console.error(e);process.exitCode=1;});
