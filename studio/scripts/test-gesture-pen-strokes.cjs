const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {localPage,launchChrome,installMeasurements}=require('./test-gesture-pen-camera.cjs');

// Only camera pixels and the physical MIDI receiver are simulated. The page
// receives a real MediaStream and runs its own tracking, stroke and sound code.
function wristCamera() {
  const rig=window.wristCamera={x:.625,y:.24,started:null,count:4,period:360,distance:.095,block:false,blocked:0,delivered:0,maxTips:0};
  const request=HTMLVideoElement.prototype.requestVideoFrameCallback;
  HTMLVideoElement.prototype.requestVideoFrameCallback=function(callback){
    return request.call(this,(now,metadata)=>{
      if(rig.block){rig.blocked++;return;}
      rig.delivered++;callback(now,metadata);
    });
  };
  navigator.mediaDevices.getUserMedia=async()=>{
    const canvas=document.createElement('canvas');canvas.width=320;canvas.height=240;
    const ctx=canvas.getContext('2d');
    let serial=0;
    const draw=()=>{
      const elapsed=performance.now()-rig.started,phase=(elapsed%rig.period)/rig.period;
      let travel=0;
      if(rig.started!==null && elapsed<rig.count*rig.period){
        rig.maxTips=Math.max(rig.maxTips,document.querySelectorAll('.penTip:not([hidden])').length);
        if(phase<.28)travel=phase/.28;
        else if(phase<.5)travel=1;
        else if(phase<.78)travel=1-(phase-.5)/.28;
      }
      const x=canvas.width*rig.x,y=canvas.height*(rig.y+rig.distance*travel);
      ctx.fillStyle='#ddddd3';ctx.fillRect(0,0,320,240);
      ctx.fillStyle='#302f31';ctx.fillRect(x-3,y-43,6,41);
      ctx.beginPath();ctx.fillStyle='#05b8ba';ctx.arc(x,y,6,0,Math.PI*2);ctx.fill();
      ctx.fillStyle=++serial%2?'#666':'#333';ctx.fillRect(0,0,2,2);
    };
    draw();
    const stream=canvas.captureStream(40),timer=setInterval(draw,25);
    const track=stream.getVideoTracks()[0],stop=track.stop.bind(track);
    track.stop=()=>{clearInterval(timer);stop();};
    return stream;
  };
}

test('short camera wrist strokes reach local audio and channel 10 MIDI in lanes and a kit with stalled presentation callbacks', {timeout:35000},async t=>{
  const work=fs.mkdtempSync(path.join(os.tmpdir(),'tihulu-wrist-strokes-'));
  const local=process.env.PEN_STUDIO_URL?null:await localPage();
  const url=process.env.PEN_STUDIO_URL||local.url;
  const {chrome,call}=launchChrome(work);
  const pause=ms=>new Promise(done=>setTimeout(done,ms));
  try{
    const {targetId}=await call('Target.createTarget',{url:'about:blank'});
    const {sessionId}=await call('Target.attachToTarget',{targetId,flatten:true});
    const send=(method,params={})=>call(method,params,sessionId);
    await send('Page.enable');
    await send('Page.addScriptToEvaluateOnNewDocument',{source:'('+wristCamera.toString()+')();('+installMeasurements.toString()+')()'});
    await send('Page.navigate',{url});
    async function read(expression){
      const r=await send('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true,userGesture:true});
      if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);
      return r.result.value;
    }
    async function until(expr){
      const end=Date.now()+5000;
      do{if(await read(expr))return;await pause(40);}while(Date.now()<end);
      assert.fail(expr+' '+await read("document.querySelector('#penTrackingStatus')?.textContent"));
    }
    const select=(id,value)=>read(`(()=>{const el=document.getElementById('${id}');el.value='${value}';el.dispatchEvent(new Event('change',{bubbles:true}));return el.value})()`);
    await until("document.querySelector('#penZones [data-zone]') && window.penEvidence");
    assert.equal(await read("document.getElementById('penSurface').value"),'lanes');
    await select('penTrackMode','color');
    await select('penTipEnd','lower');
    await read("if(document.getElementById('penMirror').checked)document.getElementById('penMirror').click()");
    await select('drumOutput','both');
    await read("document.getElementById('scanDrumMIDI').click()");
    await until("document.getElementById('drumPort').value==='verified-kit-out'");
    await read("document.getElementById('startPenCamera').click()");
    const decoded="document.getElementById('penVideo').getVideoPlaybackQuality().totalVideoFrames";
    await until(decoded+'>8');
    for(const {surface,x,y,note,stall,style='studio',period=360,distance=.095,count=4} of [
      {surface:'lanes',x:.625,y:.24,note:36,stall:false},
      // This snare roll starts above its drawn head. A six-pixel wrist stroke
      // on this 240-line camera must emit each attack while staying above the rim.
      {surface:'kit',x:.29,y:.54,note:38,period:200,distance:.025,count:8,stall:false},
      {surface:'kit',style:'house',x:.29,y:.54,note:39,period:200,distance:.025,count:8,stall:false},
      {surface:'kit',x:.32,y:.64,note:38,stall:true}
    ]){
      await select('penSurface',surface);
      await select('penKitSound',style);
      // Reposition above the intended part, then wait for acquisition to settle.
      await read(`Object.assign(wristCamera,{x:${x},y:${y},period:${period},distance:${distance},count:${count},started:null})`);
      await until(`(()=>{const tips=document.querySelectorAll('.penTip:not([hidden])');
        return tips.length===1 && Math.abs(Number(tips[0].dataset.x)-${x})<.018 && Math.abs(Number(tips[0].dataset.y)-${y})<.018})()`);
      await pause(450);
      await read(`wristCamera.block=${stall}`);
      if(stall)await until('wristCamera.blocked>0');
      const before=await read('['+decoded+',wristCamera.delivered]');
      await read('penEvidence.messages.length=0;penEvidence.peak=0;penEvidence.loud=false;wristCamera.maxTips=0;wristCamera.started=performance.now()');
      await until('performance.now()-wristCamera.started > wristCamera.count*wristCamera.period+250');
      const {ons,offs,peak,errors,frames,callbacks,maxTips}=await read(`({
        ons:penEvidence.noteOns().map(m=>m.bytes),offs:penEvidence.messages.filter(m=>(m.bytes[0]&240)===128).map(m=>m.bytes),
        maxTips:wristCamera.maxTips,peak:penEvidence.peak,errors:penEvidence.errors,frames:${decoded},callbacks:wristCamera.delivered})`);
      const diagnostic=JSON.stringify({ons,frames:frames-before[0],callbacks:callbacks-before[1],maxTips});
      assert.equal(maxTips,1,surface+' same pen counted twice: '+diagnostic);
      assert.deepEqual(ons.map(b=>b.slice(0,2)),Array.from({length:count},()=>[0x99,note]),surface+' downstrokes: '+diagnostic);
      assert.deepEqual(offs.map(b=>b.slice(0,2)),Array.from({length:count},()=>[0x89,note]),surface+' releases');
      assert.ok(peak>.001,surface+' local waveform');
      assert.deepEqual(errors,[]);
      assert.ok(frames-before[0]>20,'Camera must decode fresh pixels during the strokes');
      if(stall)assert.equal(callbacks,before[1],'Presentation callbacks unexpectedly resumed');
      else assert.ok(callbacks>before[1]);
      t.diagnostic(JSON.stringify({surface,style,notes:ons.length,channel:10,note,peak,decoded:frames-before[0],presentationCallbacks:callbacks-before[1]}));
    }
    await read("document.getElementById('stopPenCamera').click()");
    assert.ok(await read("penEvidence.tracks.every(t=>t.readyState==='ended')"));
  } finally{
    const closed=new Promise(resolve=>chrome.once('exit',resolve));
    await call('Browser.close').catch(()=>chrome.kill());await Promise.race([closed,pause(1000)]);
    local?.server.close();fs.rmSync(work,{recursive:true,force:true,maxRetries:3});
  }
});
