// SPDX-License-Identifier: AGPL-3.0-or-later
// node tests/pocket-studio/network-clock-browser.cjs http://localhost:8765/mobile-studio/
// Only the invitation transport and physical MIDI port are simulated. Observe
// the actual ordered WebRTC channel before the receiver buffers its packets.
const assert=require('node:assert/strict');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const {installTransport,readRenderedQR}=require('./one-scan-browser.cjs');

function observeDesktop(){
  window.framesIn=[];
  window.logicOut=[];
  const open=RTCPeerConnection.prototype.createDataChannel;
  RTCPeerConnection.prototype.createDataChannel=function(...args){
    const dc=open.apply(this,args);
    if(dc.label==='tihulu-mobile-midi')dc.addEventListener('message',({data})=>{
      if(data instanceof ArrayBuffer)framesIn.push({at:performance.now(),bytes:[...new Uint8Array(data)]});
    });
    return dc;
  };
  const port={id:'logic',name:'Logic Pro Virtual In',state:'connected',send(data){
    logicOut.push({at:performance.now(),bytes:[...data]});
  }};
  Object.defineProperty(navigator,'requestMIDIAccess',{value:async()=>({inputs:new Map(),outputs:new Map([[port.id,port]])})});
}

async function loadSong(phone){
  for(const [part,channel] of [['chords',1],['arp',2],['bass',3],['drums',10]]){
    const route='#route-'+part;
    await phone.selectOption(route+'-mode','midi');
    await phone.selectOption(route+'-output','peer-midi');
    await phone.selectOption(route+'-channel',String(channel));
  }
  await phone.click('#mixer-close');
  await phone.click('[data-tab=chords]');
  await phone.click('#open-pad-library');
  await phone.selectOption('#library-family','all');
  await phone.selectOption('#library-item','daft-punk-veridis-quo');
  await phone.click('#library-load');
  assert.equal(await phone.inputValue('#tempo'),'107');
  await phone.check('#smooth-changes');
  for(const [part,style] of [['arp','synthwave'],['bass','groove']]){
    await phone.selectOption('#'+part+'-rate','1/8');
    await phone.selectOption('#'+part+'-style',style);
    await phone.click('#'+part+'-enabled');
  }
  await phone.locator('#drum-pattern .groove-picker select').first().selectOption('house');
  await phone.check('#drum-pattern .drum-enable input');
}

const attacks=(notes,status)=>notes.filter(([s,,v])=>s===status&&v>0).map(([,n])=>n);
const expected=[[50,57,62,65],[43,55,59,62],[45,52,57,60]];

function check(frames,out){
  // Inspect the negotiated wire format independently of the application's decoder.
  const stamped=frames.filter(f=>f.bytes[0]===1).map(({at,bytes})=>{
    const stamp=new DataView(Uint8Array.from(bytes).buffer).getFloat64(2);
    assert.ok(Number.isFinite(stamp)&&stamp>=0);
    const notes=[];
    for(let i=10;i<bytes.length;){
      const size=(bytes[i]&0xe0)===0xc0?2:3;
      notes.push(bytes.slice(i,i+size));i+=size;
    }
    assert.equal(notes.length,bytes[1]);
    return {at,stamp,notes};
  });
  const chords=stamped.filter(f=>attacks(f.notes,0x90).length).slice(0,3);
  const eighth=30000/107;
  assert.equal(chords.length,3,'Missing timed chord frames');
  const start=chords[0].stamp;
  for(const [i,frame] of chords.entries()){
    assert.deepEqual(attacks(frame.notes,0x90),expected[i]);
    assert.deepEqual(attacks(frame.notes,0x91),[expected[i][0]],'Arp must already follow the new chord');
    assert.deepEqual(attacks(frame.notes,0x92),[[38,43,45][i]],'Bass must already follow the new chord');
    assert.deepEqual(attacks(frame.notes,0x99),[36],'House kick must share the chord frame');
    assert.ok(Math.abs(frame.stamp-start-i*8*eighth)<.01,'Each chord must span four beats at 107 BPM');
  }
  const pulses=stamped.filter(f=>attacks(f.notes,0x91).length).slice(0,17);
  assert.equal(pulses.length,17);
  pulses.forEach(({stamp},i)=>assert.ok(Math.abs(stamp-start-i*eighth)<.01,'Eighth-note grid changed at pulse '+i));
  for(const [status,gate] of [[0x81,.72*eighth],[0x82,.72*eighth],[0x89,85]]){
    const off=stamped.find(f=>f.notes.some(([s])=>s===status));
    assert.ok(off&&Math.abs(off.stamp-start-gate)<.01,'Missing timed gate on channel '+(1+(status&15)));
  }
  // Sender and receiver have different clocks. Only compare receiver arrival
  // and virtual port delivery times here, with ample OS scheduling headroom.
  checkDownbeats(out,chords[0].at);
  assert.deepEqual(heldNotes(out),[],'Stop left an active note on the DAW port');
}

function checkDownbeats(out,arrival){
  const ons=out.filter(({bytes:[s,,v]})=>(s&240)===0x90&&v);
  if(arrival!=null)assert.ok(ons[0].at-arrival>=85,'100 ms buffer did not hold the first attack');
  const direct=ons.filter(({bytes:[s]})=>s===0x90);
  assert.deepEqual(direct.slice(0,12).map(e=>e.bytes[1]),expected.flat());
  for(const [i,notes] of expected.entries()){
    const at=direct[i*4].at;
    const downbeat=ons.filter(e=>Math.abs(e.at-at)<40).map(e=>e.bytes);
    assert.deepEqual(attacks(downbeat,0x91),[notes[0]],'Arp reached the port separately from the chord');
    assert.deepEqual(attacks(downbeat,0x92),[[38,43,45][i]],'Bass missed the shared downbeat');
    assert.deepEqual(attacks(downbeat,0x99),[36],'Kick missed the shared downbeat');
  }
}

function heldNotes(out){
  const held=new Set();
  for(const {bytes:[s,n,v]} of out){
    const key=[s&15,n].join('/');
    if((s&240)===0x90&&v)held.add(key);
    if((s&240)===0x80||((s&240)===0x90&&!v))held.delete(key);
  }
  return [...held];
}

async function withPairedSong(url,delay,test){
  const browser=await chromium.launch({executablePath:process.env.CHROME_BIN,args:[
    '--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream',
    '--allow-loopback-in-peer-connection','--disable-features=WebRtcHideLocalIpsWithMdns',
  ]});
  const relay={messages:[]},errors=[];
  try{
    const [desktop,mobile]=await Promise.all([
      browser.newContext({permissions:['microphone'],viewport:{width:1100,height:960}}),
      browser.newContext({permissions:['microphone'],viewport:{width:390,height:844},isMobile:true,hasTouch:true}),
    ]);
    await Promise.all([installTransport(desktop,relay),installTransport(mobile,relay),desktop.addInitScript(observeDesktop),
      mobile.addInitScript(()=>Object.defineProperty(navigator,'requestMIDIAccess',{value:undefined}))]);
    const [computer,phone]=await Promise.all([desktop.newPage(),mobile.newPage()]);
    relay.receiver=computer;
    for(const page of [computer,phone]){
      page.setDefaultTimeout(12000);
      page.on('pageerror',e=>errors.push(e.message));
    }
    await computer.goto(url+'#pairing');
    await computer.click('#midi-connect');
    await computer.selectOption('#receiver-output','logic');
    await computer.selectOption('#receiver-delay',delay);
    await computer.click('#peer-quick');
    const invitation=await readRenderedQR(computer);
    await phone.goto(url+invitation.hash);
    await Promise.all([
      computer.waitForFunction(()=>document.querySelector('#peer-status').textContent==='Receiving MIDI'),
      phone.waitForFunction(()=>document.querySelector('#peer-status').textContent.startsWith('Paired.')),
    ]);
    await test(computer,phone);
    assert.deepEqual(errors,[]);
  }finally{await browser.close();}
}

async function run(url){
  await withPairedSong(url,'100',async(computer,phone)=>{
    await loadSong(phone);
    await phone.click('#pocket-sets-0 .ss-play');
    await computer.waitForFunction(()=>logicOut.some(({bytes:[s,n,v]})=>s===0x90&&n===45&&v>0));
    await computer.waitForSelector('#peer-midi-stats');
    await computer.waitForFunction(()=>document.querySelector('#peer-midi-stats').textContent.includes('Buffer 100 ms'));
    assert.match(await computer.textContent('#peer-midi-stats'),/WebRTC.*Buffer 100 ms/);
    await phone.click('#pocket-sets-0 .ss-stop');
    await computer.waitForFunction(()=>logicOut.some(({bytes:[s,n]})=>s===0x80&&n===45));
    // Let any already-buffered messages settle. No follower may keep ticking.
    await computer.waitForTimeout(200);
    const count=await computer.evaluate(()=>logicOut.length);
    await computer.waitForTimeout(400);
    const {frames,out}=await computer.evaluate(()=>({frames:framesIn,out:logicOut}));
    assert.equal(out.length,count,'MIDI continued after stopping the score');
    check(frames,out);
  });
  console.log('PASS WebRTC QR to Logic virtual port, Veridis Quo at 107 BPM, aligned chord/arp/bass/House timestamps, buffered playout and stop.');
}
module.exports={withPairedSong,loadSong,checkDownbeats,heldNotes};
if(require.main===module)run(process.argv[2]).catch(e=>{console.error(e);process.exitCode=1;});
