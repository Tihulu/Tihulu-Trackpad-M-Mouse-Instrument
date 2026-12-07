// Runs with the other browser tests in NoSpeaker CI. To verify a published build,
// set PEN_STUDIO_URL to its drums.html URL. Uses native getUserMedia with Chromium's
// file-backed camera and a simulated MIDI receiver. For headless shells compiled
// without native video capture, PEN_CANVAS_CAMERA=1 supplies a real canvas stream.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const fs=require('node:fs');
const http=require('node:http');
const os=require('node:os');
const path=require('node:path');

const pause=ms=>new Promise(done=>setTimeout(done,ms));
const WIDTH=320,HEIGHT=240,PERIOD=104;
const LEFT=.32,RIGHT=.78;
function tip(phase,strokes) {
  for (const n of strokes){
    if (phase<n||phase>=n+18)continue;
    const dt=phase-n;
    if(dt<4)return .46+.055*(dt+1);
    if(dt<13)return .68;
    return .68-.044*(dt-12);
  }
  return .46;
}

// Two wood-dark shafts, tapered lead ends, and optional cyan/pink marker caps.
// Write actual I420 video. The binary frame number along the top border lets tests
// synchronize to decoded capture frames rather than assuming a media clock rate.
function writeCameraMovie(file) {
  const descriptor=fs.openSync(file,'w');
  try {
    fs.writeSync(descriptor,'YUV4MPEG2 W320 H240 F25:1 Ip A1:1 C420jpeg\n');
    for(let index=0;index<PERIOD*2;index++){
      const phase=index%PERIOD,coloured=index<PERIOD;
      const bytes=Buffer.alloc(WIDTH*HEIGHT*3/2);
      const tips=[tip(phase,[18,68]),tip(phase,[42,68])];
      const hidden=phase>=89 && phase<99;
      for(let y=0;y<HEIGHT;y++)for(let x=0;x<WIDTH;x++){
        let rgb=[221,221,211];
        if(!hidden)for(let hand=0;hand<2;hand++){
          const tx=(hand?RIGHT:LEFT)*WIDTH,ty=tips[hand]*HEIGHT,up=ty-y;
          const dist=Math.abs(x-tx-(hand?1:-1)*up*.075);
          if(up>=0&&up<=67&&dist<Math.min(3,up*.6+.4))rgb=[45,43,47];
          if(coloured && (x-tx)**2+(y-(ty-4))**2<7**2)rgb=hand?[225,40,146]:[5,184,186];
        }
        if(y>=2&&y<7&&x>=2&&x<42) rgb=(index&(1<<Math.floor((x-2)/5)))?[234,234,234]:[115,115,115];
        const [r,g,b]=rgb,pos=y*WIDTH+x;
        bytes[pos]=Math.round(16+.257*r+.504*g+.098*b);
        if(!(x%2)&&!(y%2)){
          const chroma=y/2*(WIDTH/2)+x/2, plane=WIDTH*HEIGHT;
          bytes[plane+chroma]=Math.round(128-.148*r-.291*g+.439*b);
          bytes[plane+plane/4+chroma]=Math.round(128+.439*r-.368*g-.071*b);
        }
      }
      fs.writeSync(descriptor,'FRAME\n');fs.writeSync(descriptor,bytes);
    }
  } finally {fs.closeSync(descriptor);}
}

async function localPage() {
  const root=path.join(__dirname,'../Resources/gesture-player');
  const server=http.createServer((req,res)=>{
    const name=new URL(req.url,'http://localhost').pathname.slice(1);
    if (!/^[a-z0-9-]+\.(?:mjs|css|html|svg)$/.test(name)) {res.writeHead(404);res.end();return;}
    const file=path.join(root,name);
    if(!fs.existsSync(file)){res.writeHead(404);res.end();return;}
    const ext=path.extname(file);
    res.setHeader('Content-Type',({'.mjs':'text/javascript','.html':'text/html','.css':'text/css','.svg':'image/svg+xml'})[ext]);
    fs.createReadStream(file).pipe(res);
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  return {server,url:'http://127.0.0.1:'+server.address().port+'/drums.html'};
}

// DevTools' pipe keeps this suite independent from a downloaded driver/package.
function launchChrome(directory,movie) {
  const bin=[process.env.PEN_CHROME_BIN,process.env.CHROME_BIN,'/usr/bin/google-chrome','/usr/bin/chromium',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(candidate=>candidate&&fs.existsSync(candidate));
  assert.ok(bin,'Chromium is required for camera video integration');
  const args=['--headless','--disable-dev-shm-usage','--no-first-run','--disable-background-timer-throttling',
    '--autoplay-policy=no-user-gesture-required','--use-fake-device-for-media-stream',
    '--remote-debugging-pipe','--user-data-dir='+path.join(directory,'profile')];
  if(movie)args.push('--use-file-for-fake-video-capture='+movie);
  if(process.getuid?.()===0||process.env.CHROME_NO_SANDBOX==='1')args.push('--no-sandbox');
  if(process.env.PEN_STUDIO_PROXY)args.push('--proxy-server='+process.env.PEN_STUDIO_PROXY);
  if(process.env.PEN_STUDIO_IGNORE_CERT_ERRORS==='1')args.push('--ignore-certificate-errors');
  const chrome=spawn(bin,args,{stdio:['ignore','ignore','pipe','pipe','pipe']});
  let index=0,buffer=Buffer.alloc(0),diagnostic='';
  const waiting=new Map();
  chrome.stderr.on('data',chunk=>{diagnostic=(diagnostic+chunk.toString()).slice(-1000);});
  chrome.stdio[4].on('data',chunk=>{
    buffer=Buffer.concat([buffer,chunk]);
    let end;
    while((end=buffer.indexOf(0))!==-1){
      const message=JSON.parse(buffer.subarray(0,end));buffer=buffer.subarray(end+1);
      const pending=waiting.get(message.id);
      if(!pending)continue;
      waiting.delete(message.id);clearTimeout(pending.timer);
      if(message.error)pending.reject(Error(message.error.message));else pending.resolve(message.result);
    }
  });
  const disconnected=()=>{
    for(const pending of waiting.values()){
      clearTimeout(pending.timer);pending.reject(Error('Chromium disconnected. '+diagnostic));
    }
    waiting.clear();
  };
  chrome.stdio[3].on('error',disconnected);chrome.stdio[4].on('error',disconnected);
  chrome.on('error',disconnected);chrome.on('exit',disconnected);
  function call(method,params={},sessionId) {return new Promise((resolve,reject)=>{
    if(chrome.exitCode!==null || chrome.signalCode || chrome.stdio[3].destroyed){reject(Error('Chromium closed. '+diagnostic));return;}
    const id=++index,timer=setTimeout(()=>{waiting.delete(id);reject(Error('DevTools timed out on '+method));},30000);
    waiting.set(id,{resolve,reject,timer});
    chrome.stdio[3].write(JSON.stringify({id,method,params,...(sessionId?{sessionId}:{})})+'\0');
  });}
  return {chrome,call};
}

// Alternate image source for reduced headless Chromium distributions. The same
// visible pen motion, frame codes and real browser video tracks reach the app.
// Permission state is still driven by Chromium's permission controller.
function installCanvasCamera(fixtureTip) {
  Object.defineProperty(navigator.mediaDevices,'getUserMedia',{configurable:true,writable:true,value:async()=>{
    if((await navigator.permissions.query({name:'camera'})).state!=='granted')
      throw new DOMException('Camera permission denied','NotAllowedError');
    const canvas=document.createElement('canvas');canvas.width=320;canvas.height=240;
    const context=canvas.getContext('2d');
    let index=0;
    function draw() {
      const phase=index%104;
      context.fillStyle='#ddddD3';context.fillRect(0,0,320,240);
      if(phase<89 || phase>=99)for(const [hand,x,events] of [[0,102.4,[18,68]],[1,249.6,[42,68]]]){
        const y=fixtureTip(phase,events)*240,dx=hand?5:-5;
        context.fillStyle='#2d2b2f';context.beginPath();
        context.moveTo(x,y);context.lineTo(x-3,y-6);context.lineTo(x+dx-3,y-67);
        context.lineTo(x+dx+3,y-67);context.lineTo(x+3,y-6);context.fill();
        if(index<104){
          context.beginPath();context.fillStyle=hand?'#e12892':'#05b8ba';
          context.arc(x,y-4,7,0,2*Math.PI);context.fill();
        }
      }
      for(let bit=0;bit<8;bit++){
        context.fillStyle=index&(1<<bit)?'#eaeaea':'#737373';context.fillRect(2+5*bit,2,5,5);
      }
      index=(index+1)%208;
    }
    draw();
    const stream=canvas.captureStream(25),timer=setInterval(draw,40);
    const track=stream.getVideoTracks()[0],stop=track.stop.bind(track);
    track.stop=()=>{clearInterval(timer);stop();};
    return stream;
  }});
}

function installMeasurements() {
  const scores=window.penEvidence={requests:[],tracks:[],messages:[],errors:[],captureErrors:[],meters:[],peak:0,loud:false};
  window.addEventListener('error',e=>scores.errors.push(e.message));
  const original=navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
  navigator.mediaDevices.getUserMedia=async constraints=>{
    scores.requests.push(constraints);
    let stream;
    try {stream=await original(constraints);}
    catch(err){scores.captureErrors.push([err.name,err.message]);throw err;}
    scores.tracks.push(...stream.getVideoTracks());
    if(scores.delayNext) {
      scores.delayNext=false;
      await new Promise(done=>{scores.allowStream=done;});
      scores.allowStream=null;
    }
    return stream;
  };
  const canvas=document.createElement('canvas');canvas.width=320;canvas.height=240;
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  scores.frame=()=>{
    const video=document.getElementById('penVideo');
    if(!video?.videoWidth || video.readyState<2)return -1;
    ctx.drawImage(video,0,0,320,240);
    const row=ctx.getImageData(0,4,44,1).data;
    let n=0;
    for(let bit=0;bit<8;bit++)if(row[4*(4+5*bit)]>172)n|=1<<bit;
    return n;
  };
  scores.noteOns=()=>scores.messages.filter(row=>(row.bytes[0]&240)===144&&row.bytes[2]>0);
  const out=Object.assign(new EventTarget(),{id:'verified-kit-out',type:'output',name:'Kit test receiver',manufacturer:'Fixture',version:'1',state:'connected',connection:'open',
    open:async()=>out,close:async()=>out,send(bytes){scores.messages.push({bytes:Array.from(bytes),frame:scores.frame(),time:performance.now()});}});
  const access=Object.assign(new EventTarget(),{outputs:new Map([[out.id,out]]),inputs:new Map()});
  Object.defineProperty(navigator,'requestMIDIAccess',{configurable:true,value:async()=>access});
  const connect=AudioNode.prototype.connect;
  AudioNode.prototype.connect=function(destination,...args) {
    if(destination instanceof AudioDestinationNode) {
      const meter=this.context.createAnalyser();meter.fftSize=256;connect.call(this,meter);scores.meters.push(meter);
    }
    return connect.call(this,destination,...args);
  };
  const samples=new Float32Array(256);
  setInterval(()=>{
    for(const meter of scores.meters){
      meter.getFloatTimeDomainData(samples);
      for(const sample of samples)scores.peak=Math.max(scores.peak,Math.abs(sample));
      if(samples.some(sample=>Math.abs(sample)>.0001))scores.loud=true;
    }
  },12);
}

module.exports={localPage,launchChrome,installMeasurements};

if(require.main===module)test('camera pen pixels reach independently positioned kit zones, real local audio and balanced MIDI', {timeout:120000},async testContext=>{
  const directory=fs.mkdtempSync(path.join(os.tmpdir(),'tihulu-pen-camera-'));
  const local=process.env.PEN_STUDIO_URL?null:await localPage();
  const url=process.env.PEN_STUDIO_URL||local.url;
  const movie=path.join(directory,'two-pencils.y4m');
  let chrome,call;
  try {
    if(process.env.PEN_CANVAS_CAMERA!=='1') writeCameraMovie(movie);
    ({chrome,call}=launchChrome(directory,movie));
    const target=await call('Target.createTarget',{url:'about:blank'});
    const {sessionId}=await call('Target.attachToTarget',{targetId:target.targetId,flatten:true});
    const send=(method,params={})=>call(method,params,sessionId);
    await send('Page.enable');await send('Runtime.enable');
    const canvasSource=process.env.PEN_CANVAS_CAMERA==='1'?'('+installCanvasCamera.toString()+')('+tip.toString()+');':'';
    await send('Page.addScriptToEvaluateOnNewDocument',{source:canvasSource+'('+installMeasurements.toString()+')()'});
    await send('Page.navigate',{url});
    async function evaluate(expression) {
      const response=await send('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true,userGesture:true});
      if(response.exceptionDetails)throw Error(response.exceptionDetails.exception?.description||response.exceptionDetails.text);
      return response.result.value;
    }
    async function until(expr,description,timeout=6500) {
      const deadline=Date.now()+timeout;
      do{const value=await evaluate(expr);if(value)return value;await pause(50);}while(Date.now()<deadline);
      const status=await evaluate(`[document.querySelector('#penCameraStatus')?.textContent, document.querySelector('#penTrackingStatus')?.textContent, window.penEvidence?.frame(),window.penEvidence?.noteOns()?.slice(-8),window.penEvidence?.errors,window.penEvidence?.captureErrors,window.penEvidence?.tracks.map(t=>[t.readyState,t.getSettings()])]`);
      throw Error(description+' · '+JSON.stringify(status));
    }
    const click=id=>evaluate('document.getElementById('+JSON.stringify(id)+').click()');
    const select=(id,value)=>evaluate('(()=>{const el=document.getElementById('+JSON.stringify(id)+');el.value='+JSON.stringify(value)+';el.dispatchEvent(new Event("change",{bubbles:true}));return el.value;})()');
    const checkbox=(id,checked)=>evaluate('(()=>{const el=document.getElementById('+JSON.stringify(id)+');if(el.checked!=='+checked+')el.click();})()');
    const screen=(width,height)=>send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:true});
    const state=(name,setting)=>call('Browser.setPermission',{origin:new URL(url).origin,permission:{name},setting});
    const zoneRect=selector=>evaluate('(()=>{const b=document.querySelector('+JSON.stringify(selector)+').getBoundingClientRect();return {x:b.x,y:b.y,w:b.width,h:b.height}})()');
    async function pointer(from,to) {
      await send('Input.dispatchMouseEvent',{type:'mousePressed',button:'left',buttons:1,clickCount:1,...from});
      if(to){
        for(let step=1;step<=6;step++){
          const point={x:from.x+(to.x-from.x)*step/6,y:from.y+(to.y-from.y)*step/6};
          await send('Input.dispatchMouseEvent',{type:'mouseMoved',button:'left',buttons:1,...point});
          await evaluate('new Promise(done=>requestAnimationFrame(()=>done(true)))');
        }
      }
      await send('Input.dispatchMouseEvent',{type:'mouseReleased',button:'left',buttons:0,clickCount:1,...(to||from)});
    }
    await until("document.querySelector('#penZones [data-zone]') && window.penEvidence",'Two-pen controls unavailable');
    await select('penSurface','kit'); // This fixture exercises positioned pieces.
    assert.equal(await evaluate('penEvidence.requests.length'),0);
    for (const [w,h] of [[320,568],[390,844],[768,1024],[1024,768],[1250,820]]) {
      await screen(w,h);assert.ok(await evaluate('document.documentElement.scrollWidth<=innerWidth'),'Horizontal overflow '+w);
    }
    await state('camera','denied');await click('startPenCamera');
    await until("!document.getElementById('startPenCamera').disabled && penEvidence.requests.length===1",'Permission failure did not allow a retry');
    assert.equal(await evaluate('penEvidence.tracks.length'),0);
    assert.equal(await evaluate('penEvidence.captureErrors[0][0]'),'NotAllowedError');
    await state('camera','granted');
    await checkbox('penMirror',false);
    await click('startPenCamera');
    await until("penEvidence.frame()>=0 && document.getElementById('penVideo').srcObject?.active",'Native camera failed on retry');
    // Tests continue below with the same decoded native video and public controls.
    const chooseSetting=async id=>evaluate('(()=>{const el=document.getElementById('+JSON.stringify(id)+');for(let p=el.parentElement;p;p=p.parentElement)if(p.tagName==="DETAILS"&&!p.open)p.querySelector("summary").click();el.scrollIntoView({block:"center"});})()');
    const trackingBoth="!document.getElementById('penTip0').hidden && !document.getElementById('penTip1').hidden";
    await until(trackingBoth,'Two pen silhouettes did not reach the stage');
    await until("penEvidence.loud",'No device audio after starting the camera');

    await chooseSetting('drumOutput');await select('drumOutput','both');await click('scanDrumMIDI');
    await until("document.getElementById('drumPort').value==='verified-kit-out'",'MIDI receiver was not selectable');
    await select('penTrackMode','shape');
    // Capture one complete, uncoloured cycle. Its left and right isolated strokes
    // are followed by a simultaneous stroke and then an empty camera scene.
    await until('penEvidence.frame()>=104 && penEvidence.frame()<115','Dark pen video never decoded',12000);
    await evaluate('penEvidence.messages.length=0;penEvidence.loud=false;true');
    await until('penEvidence.frame()>=189 && penEvidence.frame()<201','Incomplete dark-pen cycle',7000);
    const dark=await evaluate('penEvidence.noteOns()');
    function struck(events,note,lo,hi){return events.filter(e=>e.bytes[0]===0x99&&e.bytes[1]===note&&e.bytes[2]>0&&e.frame>=lo&&e.frame<=hi);}
    for(const [note,lo,hi] of [[38,122,135],[45,146,159],[38,172,186],[45,172,186]]){
      assert.equal(struck(dark,note,lo,hi).length,1,'Missing or repeated dark-pen strike '+JSON.stringify({note,lo,hi,dark}));
    }
    assert.equal(dark.length,4,'Sustained or rising tips must not retrigger: '+JSON.stringify(dark));
    assert.ok(await evaluate('penEvidence.loud'),'Pen strikes did not reach device audio');
    await until("document.querySelector('#penTip0').hidden && document.querySelector('#penTip1').hidden",'Missing pens retained live cursors');
    await until(trackingBoth,'The tracker did not reacquire the returning pens');

    // Calibrate against the decoded cyan and pink pixels through two real
    // pointer presses. No tracker candidate, hand landmark or hit is injected.
    await chooseSetting('penTrackMode');await select('penTrackMode','color');
    await until('penEvidence.frame()>=1 && penEvidence.frame()<15 && '+trackingBoth,'Automatic colour mode did not detect two pens before sampling',12000);
    await select('penTrackMode','shape'); // Sampling is available from the default mode too.
    for(const [button,x] of [['sampleLeft',LEFT],['sampleRight',RIGHT]]){
      await chooseSetting(button);
      await until('penEvidence.frame()>=1 && penEvidence.frame()<15','Coloured tip calibration window',12000);
      await click(button);
      assert.equal(await evaluate('document.querySelector("#penSampleFrame").hidden'),false,'A sample must freeze the camera image');
      await evaluate("document.getElementById('penScene').scrollIntoView({block:'center'})");
      if(button==='sampleLeft'){
        const background=await zoneRect('#penScene');
        await pointer({x:background.x+.5*background.w,y:background.y+.5*background.h});
        assert.ok(await evaluate("document.getElementById('sampleLeft').getAttribute('aria-pressed')==='true' && document.getElementById('sampleLeft').dataset.sampled==='false'"),
          'An uncoloured background pixel must allow a retry in sample mode');
      }
      // Physical pens move while the player reaches for the preview. Sample
      // the original coloured cap even though the live input is now dark.
      await until('penEvidence.frame()>=106 && penEvidence.frame()<118','Input did not change behind the frozen picture',12000);
      const box=await zoneRect('#penScene');
      await pointer({x:box.x+x*box.w,y:box.y+(.46-4/240)*box.h});
      await until('document.getElementById('+JSON.stringify(button)+').dataset.sampled==="true"','Colour was not sampled from live video');
    }
    assert.equal(await evaluate('document.getElementById("penTrackMode").value'),"color");
    await until('penEvidence.frame()>=1 && penEvidence.frame()<15 && '+trackingBoth,'Calibrated tracks did not reacquire both colours',12000);
    const raw=await evaluate("[document.getElementById('penTip0'),document.getElementById('penTip1')].map(t=>Number(t.dataset.x))");
    assert.ok(Math.abs(raw[0]-LEFT)<.06 && Math.abs(raw[1]-RIGHT)<.06,'Calibrated stick identities '+JSON.stringify(raw));
    await evaluate('penEvidence.messages.length=0;true');
    await until('penEvidence.frame()>=79 && penEvidence.frame()<89','Incomplete coloured-tip cycle',6500);
    const coloured=await evaluate('penEvidence.noteOns()');
    assert.equal(struck(coloured,38,18,32).length,1,JSON.stringify(coloured));
    assert.equal(struck(coloured,45,42,56).length,1,JSON.stringify(coloured));
    const leftPair=struck(coloured,38,68,81),rightPair=struck(coloured,45,68,81);
    assert.equal(leftPair.length,1,JSON.stringify(coloured));assert.equal(rightPair.length,1,JSON.stringify(coloured));
    assert.ok(Math.abs(leftPair[0].time-rightPair[0].time)<125,'Two sticks in the same stroke must be independent');

    // Move only the snare out of the left stick's column using the UI. Keep
    // the same video, exit edit mode and verify that only the right tom sounds.
    await click('penEdit');
    const snare="[data-zone][data-sound='snare']";
    await evaluate("document.querySelector("+JSON.stringify(snare)+").scrollIntoView({block:'center',behavior:'instant'});new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(true))))");
    const stage=await zoneRect('#penScene'),before=await zoneRect(snare);
    const position={x:before.x+.45*before.w,y:before.y+.45*before.h};
    const pointerSound=await evaluate('document.elementFromPoint('+position.x+','+position.y+')?.closest("[data-zone]")?.dataset.sound');
    assert.equal(pointerSound,'snare','A different surface blocked the snare pointer');
    await pointer(position,{x:position.x-stage.w*.18,y:position.y});
    const moved=await zoneRect(snare);
    assert.ok(moved.x<before.x-stage.w*.15,'Dragging did not update the live region: '+JSON.stringify({before,moved,stage}));
    await select('penTrackMode','shape');
    await evaluate('penEvidence.messages.length=0;true');
    await until('penEvidence.frame()%104>=17 && penEvidence.frame()%104<21','No stroke in edit mode',6000);
    await pause(350);
    assert.deepEqual(await evaluate('penEvidence.noteOns()'),[],'Editing produced an accidental MIDI strike');
    await click('penPlay');
    await until('penEvidence.frame()%104<12','Next stroke cycle after moving the snare',6000);
    await evaluate('penEvidence.messages.length=0;true');
    await until('penEvidence.frame()%104>=76 && penEvidence.frame()%104<90','Edited kit did not complete a video cycle',6500);
    const shifted=await evaluate('penEvidence.noteOns().map(e=>e.bytes[1])');
    assert.deepEqual(shifted,[45,45],'The same left stroke should miss the moved snare; both right strokes remain');

    // Native MediaStreamTrack stop/reopen, resize and front/rear switches. A
    // stationary edit and a window orientation change must not create a hit.
    await click('stopPenCamera');
    await until("penEvidence.tracks.every(t=>t.readyState==='ended') && !document.getElementById('penVideo').srcObject",
      'Pressing Stop left a camera track open');
    await pause(150);
    const packets=await evaluate('penEvidence.messages.map(e=>e.bytes)');
    const gates=new Map();
    for(const [status,note,velocity] of packets) {
      if(status===0x99&&velocity>0)gates.set(note,(gates.get(note)||0)+1);
      else if(status===0x89||(status===0x99&&velocity===0))gates.set(note,(gates.get(note)||0)-1);
    }
    assert.ok([...gates.values()].every(n=>n===0),'Unbalanced channel 10 note gates');
    await checkbox('penMirror',true);await click('startPenCamera');await until(trackingBoth,'Mirror/restart lost both tracks');
    const mirrors=await evaluate(`[...document.querySelectorAll('#penTip0,#penTip1')].map(t=>({raw:Number(t.dataset.x),
      displayed:(t.getBoundingClientRect().left+t.getBoundingClientRect().width/2-document.getElementById('penScene').getBoundingClientRect().left)/document.getElementById('penScene').getBoundingClientRect().width}))`);
    assert.ok(mirrors.every(t=>Math.abs(t.displayed-(1-t.raw))<.065),'Mirror disagreed with physical pixels: '+JSON.stringify(mirrors));
    await screen(390,844);await evaluate("window.dispatchEvent(new Event('orientationchange'));true");await until(trackingBoth,'Phone orientation did not recover');
    assert.ok(await evaluate('document.documentElement.scrollWidth<=innerWidth'),'Phone kit is wider than the viewport');
    const count=await evaluate('penEvidence.tracks.length');
    await select('penFacing','environment');
    await until("penEvidence.tracks.length>"+count+" && penEvidence.tracks.slice(0,-1).every(t=>t.readyState==='ended') && penEvidence.frame()>=0",'Facing change left a stale track');
    await click('stopPenCamera');
    await until('penEvidence.tracks.every(t=>t.readyState==="ended")','Camera ownership persisted after final Stop');
    await evaluate('penEvidence.delayNext=true');await click('startPenCamera');
    await until('Boolean(penEvidence.allowStream)', 'No pending stream to cancel');
    await click('stopPenCamera');
    await evaluate('penEvidence.allowStream();true');
    await until('penEvidence.tracks.every(t=>t.readyState==="ended") && !document.getElementById("penVideo").srcObject',
      'A camera acquisition finishing after Stop leaked or reopened its stream');
    await click('startPenCamera');await until(trackingBoth,'A cancelled camera prevented an explicit restart');
    await click('stopPenCamera');await until('penEvidence.tracks.every(t=>t.readyState==="ended")','Last capture stayed open');
    const stored=await evaluate("document.querySelector(\"[data-zone][data-sound='snare']\").style.left");
    assert.deepEqual(await evaluate('penEvidence.errors'),[]);
    // Manual kit voicing is independent of a moved region and of the sequence.
    // Measure the actual local synth sources synchronously around each pad hit.
    const voices=await evaluate(`(()=>{
      const meter={osc:0,noise:0},evidence=[];
      const originalOsc=AudioContext.prototype.createOscillator,originalNoise=AudioContext.prototype.createBufferSource;
      AudioContext.prototype.createOscillator=function(...args){meter.osc++;return originalOsc.apply(this,args);};
      AudioContext.prototype.createBufferSource=function(...args){meter.noise++;return originalNoise.apply(this,args);};
      try{
        for(const style of ['studio','house','jazz','hand']){
          const select=document.getElementById('penKitSound');
          select.value=style;select.dispatchEvent(new Event('change'));
          const zone=document.querySelector('[data-zone="snare"]');
          penEvidence.messages.length=0;meter.osc=0;meter.noise=0;zone.click();
          evidence.push([style,zone.dataset.sound,penEvidence.noteOns()[0]?.bytes[1],meter.osc,meter.noise,zone.style.left]);
        }
      }finally{AudioContext.prototype.createOscillator=originalOsc;AudioContext.prototype.createBufferSource=originalNoise;}
      return evidence;
    })()`);
    assert.deepEqual(voices,[
      ['studio','snare',38,1,1,stored],['house','clap',39,0,2,stored],
      ['jazz','rim',37,1,1,stored],['hand','clap',39,0,2,stored]
    ]);
    await select('penKitSound','jazz');await click('penEdit');await select('zoneChoice','snare');await select('zoneSound','ride');
    await select('penKitSound','house');
    const peak=await evaluate('penEvidence.peak');
    testContext.diagnostic(JSON.stringify({
      camera:process.env.PEN_CANVAS_CAMERA==='1'?'canvas capture':'Chromium file-backed camera', url,
      dark:dark.map(e=>[e.frame,e.bytes[1],e.bytes[2]]), coloured:coloured.map(e=>[e.frame,e.bytes[1],e.bytes[2]]),
      pairedAttackDifferenceMs:Math.round(Math.abs(leftPair[0].time-rightPair[0].time)), webAudioPeak:peak,
      editedKitNotes:shifted
    }));
    await send('Page.reload');await until("document.querySelector('[data-zone]') && window.penEvidence",'Reload after editing');
    assert.equal(await evaluate("document.querySelector('#penKitSound').value"),'house');
    assert.equal(await evaluate("document.querySelector('[data-zone=snare]').dataset.sound"),'clap');
    await select('penKitSound','jazz');
    assert.equal(await evaluate("document.querySelector('[data-zone=snare]').dataset.sound"),'ride');
    await select('penKitSound','studio');
    assert.equal(await evaluate("document.querySelector('[data-zone=snare]').dataset.sound"),'snare');
    assert.equal(await evaluate("document.querySelector('[data-zone=snare]').style.left"),stored);
    assert.equal(await evaluate('penEvidence.requests.length'),0,'Reload started capture without a gesture');
    // Two grey pens and their background all fall in the same original
    // luminance band. Calibrate through mirrored preview taps on actual video.
    await checkbox('penMirror',true);await select('penFacing','user');
    await select('penTipEnd','auto');
    if(await evaluate("!document.querySelector('#penClearColors').hidden"))await click('penClearColors');
    await evaluate(`(()=>{
      const canvas=document.createElement('canvas');canvas.width=320;canvas.height=240;
      const ctx=canvas.getContext('2d');
      window.greyRig={tip:.46};
      // Video readiness precedes the first frame delivered to the tracker.
      // Hold that callback so a fast click cannot race first-frame setup.
      const video=document.querySelector('#penVideo'),schedule=video.requestVideoFrameCallback.bind(video);
      let first=true;
      video.requestVideoFrameCallback=callback=>schedule((now,meta)=>{
        if(first){first=false;greyRig.releaseFirst=()=>callback(performance.now(),meta);}
        else callback(now,meta);
      });
      const paint=()=>{
        ctx.fillStyle='rgb(178,180,177)';ctx.fillRect(0,0,320,240);
        for(const [x,ink] of [[.68,'rgb(166,168,164)'],[.22,'rgb(192,192,194)']]){
          ctx.fillStyle=ink;ctx.fillRect(Math.round(x*320)-3,Math.round(greyRig.tip*240)-49,6,50);
        }
      };
      navigator.mediaDevices.getUserMedia=async()=>{
        paint();const stream=canvas.captureStream(30),track=stream.getVideoTracks()[0],stop=track.stop.bind(track);
        const timer=setInterval(paint,32);track.stop=()=>{clearInterval(timer);stop();};return stream;
      };
    })()`);
    await click('startPenCamera');await until("typeof greyRig.releaseFirst==='function'",'Faint pen video was not decoded');
    assert.equal(await evaluate("document.getElementById('sampleLeft').disabled"),true,
      'Do not accept a calibration before the first tracking frame sets the preview geometry');
    await evaluate("greyRig.releaseFirst();true");
    await until("!document.getElementById('sampleLeft').disabled",'Camera never became ready for calibration');
    async function tapPreview(x,y){
      await evaluate("document.querySelector('#penScene').scrollIntoView({block:'center'})");
      const box=await zoneRect('#penScene');await pointer({x:box.x+x*box.w,y:box.y+y*box.h});
    }
    await select('penTrackMode','color'); // Exercise the optional classic outline calibration.
    await click('sampleLeft');await click('penMarkOutline');
    await tapPreview(.32,.46);await tapPreview(.32,.34);
    await until("document.querySelector('#sampleLeft').dataset.method==='outline'",'Two-point outline was not saved');
    await click('sampleRight');await tapPreview(.78,.35);
    await until("document.querySelector('#sampleRight').dataset.method==='outline'",'One-tap outline fallback was not saved');
    await until(trackingBoth,'Two distinct calibrated outlines were not visible');
    const greyTips=()=>evaluate("['penTip0','penTip1'].map(id=>[+document.getElementById(id).dataset.x,+document.getElementById(id).dataset.y])");
    const initialGrey=await greyTips();
    assert.ok(Math.abs(initialGrey[0][0]-.68)<.025 && Math.abs(initialGrey[1][0]-.22)<.025,JSON.stringify(initialGrey));
    assert.ok(initialGrey.every(([,y])=>Math.abs(y-.46)<.025),JSON.stringify(initialGrey));
    for(const y of [.49,.53,.57,.62,.65]){
      await evaluate('greyRig.tip='+y);await pause(43);
    }
    await until("Number(document.getElementById('penTip0').dataset.y)>.62 && Number(document.getElementById('penTip1').dataset.y)>.62",'Grey shafts lost their marked ends in motion');
    await click('stopPenCamera');await send('Page.reload');
    await until("document.querySelector('#sampleLeft')?.dataset.method==='outline' && document.querySelector('#sampleRight')?.dataset.method==='outline'",'Outline references were not restored after reload');
    assert.equal(await evaluate("document.getElementById('penSampleMethod0').textContent"),'Outline saved');
    await click('cameraLanguage');
    assert.equal(await evaluate("document.getElementById('penSampleMethod0').textContent"),'Şekil kaydedildi');
    await click('penClearColors');
    assert.deepEqual(await evaluate("['sampleLeft','sampleRight'].map(id=>document.getElementById(id).dataset.sampled)"),['false','false']);
    // Return the snare moved earlier in this session to the left player's column.
    await click('penEdit');await select('zoneChoice','snare');await select('zoneX','20');await click('penPlay');
    // Two two-pixel-wide pens on a 640px camera. The close-up samples source
    // video, so it can preserve features absent from the 240px full-room pass.
    await evaluate(`(()=>{
      const c=document.createElement('canvas');c.width=640;c.height=480;
      const ctx=c.getContext('2d');window.thinRig={strikeAt:null,show:[true,true],shift:[0,0]};
      const paint=()=>{
        // Drive the trajectory on the camera clock. Delays between test-driver
        // commands must not turn a normal strike into a sub-threshold movement.
        const elapsed=thinRig.strikeAt===null ? 0 : Math.max(0,performance.now()-thinRig.strikeAt);
        const y=230+Math.min(78,Math.round(elapsed*.60)); // 1.25 frame heights/s on a 480px camera
        ctx.fillStyle='rgb(196,197,194)';ctx.fillRect(0,0,640,480);
        for(const [i,x,ink] of [[0,448,'rgb(57,117,83)'],[1,141,'rgb(145,69,118)']]){
          if(thinRig.show[i]){ctx.fillStyle=ink;ctx.fillRect(x+thinRig.shift[i],y-42,2,43);}
        }
      };
      navigator.mediaDevices.getUserMedia=async()=>{
        paint();const stream=c.captureStream(30),track=stream.getVideoTracks()[0],stop=track.stop.bind(track);
        const timer=setInterval(paint,32);track.stop=()=>{clearInterval(timer);stop();};return stream;
      };
    })()`);
    await select('drumOutput','both');await click('scanDrumMIDI');
    await until("document.getElementById('drumPort').value==='verified-kit-out'",'No MIDI receiver after reload');
    await click('startPenCamera');await until("!document.querySelector('#penFind').disabled",'Find missing pen did not become available');
    async function locateThin(x,slot) {
      await click('penFind');
      if(await evaluate("document.querySelector('#"+slot+"').getAttribute('aria-pressed')!=='true'"))await click(slot);
      const screenX=1-(x+.5)/640,centerY=.444;
      await tapPreview(screenX,centerY);
      await tapPreview(.5,.5+3*(230/480-centerY));
      if(slot==='sampleLeft')await evaluate('thinRig.show[0]=false;true');
      await tapPreview(.5,.5+3*(202/480-centerY));
      await until("document.querySelector('#"+slot+"').dataset.method==='closeup'",'Magnified tip and shaft did not produce a close-up reference');
    }
    await locateThin(448,'sampleLeft');
    await select('penTrackMode','shape');
    await until("!document.getElementById('penPending0').hidden && document.getElementById('penTip0').hidden",
      'A saved pen with no live measurement needs its own dashed reference number');
    assert.match(await evaluate("document.getElementById('penPending0').textContent"),/1/);
    await evaluate("thinRig.shift[0]=-200;thinRig.show[0]=true;true");
    await until("!document.getElementById('penTip0').hidden && Math.abs(Number(document.getElementById('penTip0').dataset.x)-.389)<.03",
      'A stationary pen moved while marking could not be found elsewhere in the full camera');
    assert.equal(await evaluate("document.getElementById('penPending0').hidden"),true);
    assert.match(await evaluate("document.getElementById('penFrameStatus').textContent"),/1\/2/);
    await evaluate("thinRig.shift[0]=0;true");
    await until("!document.getElementById('penTip0').hidden && Math.abs(Number(document.getElementById('penTip0').dataset.x)-.70)<.03",
      'The relocated pen could not be tracked back to the left player’s drum');
    await locateThin(141,'sampleRight');
    await select('penTrackMode','shape');
    await until(trackingBoth,'Close-ups did not put live cursors on both thin tips');
    assert.match(await evaluate("document.getElementById('penFrameStatus').textContent"),/640 × 480/);
    await until("[0,1].every(i=>Math.abs(Number(document.getElementById('penTip'+i).dataset.y)-230/480)<.025)",'Both recovered tips must start above their drums');
    await evaluate("penEvidence.messages.length=0;thinRig.strikeAt=performance.now();true");
    await until("penEvidence.noteOns().some(e=>e.bytes[1]===38) && penEvidence.noteOns().some(e=>e.bytes[1]===45)",'The recovered cursors did not strike two actual drum outputs');
    assert.deepEqual((await evaluate('penEvidence.noteOns().map(e=>e.bytes[1])')).sort((a,b)=>a-b),[38,45]);
    await evaluate("thinRig.show=[false,false];true");
    await until("document.querySelectorAll('.penSearchWindow:not([hidden])').length===2",'Lost tips lack a visible return area');
    await evaluate("thinRig.show=[true,true];true");await until(trackingBoth,'Returning pens failed to reacquire');
    await click('stopPenCamera');await send('Page.reload');
    await until("document.querySelector('#sampleLeft')?.dataset.method==='closeup' && document.querySelector('#sampleRight')?.dataset.method==='closeup'",'Close-up references were not restored');
    assert.equal(await evaluate("document.getElementById('penTrackMode').value"),'shape');
    assert.deepEqual(await evaluate('penEvidence.errors'),[]);
  } finally {
    if(chrome && chrome.exitCode===null && !chrome.signalCode){
      const exited=new Promise(resolve=>chrome.once('exit',resolve));
      await call('Browser.close').catch(()=>chrome.kill()); await Promise.race([exited,pause(1200)]);
    }
    if(local)await new Promise(resolve=>local.server.close(resolve));
    fs.rmSync(directory,{recursive:true,force:true,maxRetries:3,retryDelay:50});
  }
});
