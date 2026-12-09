// Rehearse saved classic tracking modes against a real canvas MediaStream.
// Frame codes pair decoded pixels with the DOM produced by the app's callback;
// elapsed capture time is not a substitute for observing fresh camera frames.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {localPage,launchChrome,installMeasurements}=require('./test-gesture-pen-camera.cjs');

function installRetentionCamera(mode) {
  const green=[58,115,79],pink=[139,56,79];
  localStorage.setItem('tihulu.handStudio.penCamera.v1',JSON.stringify({
    detectorVersion:2,mode,sensitivity:'normal',facing:'user',
    colors:{user:[green,pink]},ends:{user:'upper'},
    anchors:{user:[{x:53/239,y:45/179},{x:131/239,y:60/179}]}
  }));
  const evidence=window.retentionEvidence={samples:[],drawn:[],stage:'present'};
  const decoder=document.createElement('canvas');decoder.width=80;decoder.height=8;
  const decode=decoder.getContext('2d',{willReadFrequently:true});
  let lastSerial=-1;
  function record(video) {
    if(video.id!=='penVideo' || video.readyState<2 || !video.videoWidth)return;
    decode.drawImage(video,0,0,80,8,0,0,80,8);
    const row=decode.getImageData(0,4,80,1).data;
    let serial=0;
    for(let bit=0;bit<15;bit++)if(row[4*(4+5*bit)]>172)serial|=1<<bit;
    const frame=evidence.drawn[serial];
    if(!frame || serial===lastSerial)return;
    lastSerial=serial;
    const tip=i=>{
      const el=document.getElementById('penTip'+i);
      return {hidden:el.hidden,x:Number(el.dataset.x),y:Number(el.dataset.y)};
    };
    evidence.samples.push({...frame,serial,time:performance.now(),pens:[tip(0),tip(1)]});
  }
  const presented=HTMLVideoElement.prototype.requestVideoFrameCallback;
  HTMLVideoElement.prototype.requestVideoFrameCallback=function(callback) {
    return presented.call(this,(now,metadata)=>{
      callback(now,metadata);
      record(this);
    });
  };
  navigator.mediaDevices.getUserMedia=async()=>{
    if((await navigator.permissions.query({name:'camera'})).state!=='granted')
      throw new DOMException('Camera permission denied','NotAllowedError');
    const canvas=document.createElement('canvas');canvas.width=240;canvas.height=180;
    const context=canvas.getContext('2d');
    let serial=0,stageFrame=0;
    function draw() {
      const stage=evidence.stage;
      const greenX=stage==='missing'?null:stage==='returning'?75+Math.min(stageFrame++,6):53;
      const image=context.createImageData(240,180),data=image.data;
      for(let i=0;i<data.length;i+=4)data.set([176,169,157,255],i);
      // Exactly the colorRoom geometry used by the pure tracker regression.
      // The rightmost same-green shaft is static room decor, never a new pen.
      for(const [x,top,color] of [[greenX,45,green],[131,60,pink],[201,43,green]]) {
        if(x===null)continue;
        for(let dy=0;dy<=62;dy++)for(let side=-3;side<=3;side++) {
          if(dy<3 && Math.abs(side)>1)continue;
          const xx=x+Math.round(dy*.10)+side;
          data.set([...color,255],4*((top+dy)*240+xx));
        }
      }
      context.putImageData(image,0,0);
      serial=(serial+1)%32768;
      evidence.drawn[serial]={stage,greenX};
      for(let bit=0;bit<15;bit++) {
        context.fillStyle=serial&(1<<bit)?'#eaeaea':'#737373';
        context.fillRect(2+5*bit,2,5,5);
      }
    }
    draw();
    const stream=canvas.captureStream(30),track=stream.getVideoTracks()[0];
    const timer=setInterval(draw,33),stop=track.stop.bind(track);
    evidence.setStage=stage=>{evidence.stage=stage;stageFrame=0;draw();track.requestFrame?.();};
    track.stop=()=>{clearInterval(timer);stop();};
    return stream;
  };
}

const near=(pen,x)=>!pen.hidden && Number.isFinite(pen.x) && Math.abs(pen.x*239-x)<5;

for(const mode of ['color','shape'])test('saved '+mode+' tracking keeps a missing pen number away from same-green room decor', {timeout:40000},async t=>{
  const work=fs.mkdtempSync(path.join(os.tmpdir(),'tihulu-pen-retention-'));
  const local=process.env.PEN_STUDIO_URL?null:await localPage();
  const url=process.env.PEN_STUDIO_URL||local.url;
  const {chrome,call}=launchChrome(work);
  const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  try {
    const {targetId}=await call('Target.createTarget',{url:'about:blank'});
    const {sessionId}=await call('Target.attachToTarget',{targetId,flatten:true});
    const send=(method,params={})=>call(method,params,sessionId);
    await send('Page.enable');
    await send('Page.addScriptToEvaluateOnNewDocument',{
      source:'('+installRetentionCamera.toString()+')('+JSON.stringify(mode)+');('+installMeasurements.toString()+')()'
    });
    await send('Page.navigate',{url});
    const read=async expression=>{
      const response=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true,userGesture:true});
      if(response.exceptionDetails)throw Error(response.exceptionDetails.exception?.description??response.exceptionDetails.text);
      return response.result.value;
    };
    async function until(expression,message,timeout=8000) {
      const deadline=Date.now()+timeout;
      do {const value=await read(expression);if(value)return value;await pause(40);} while(Date.now()<deadline);
      assert.fail(message+' · '+JSON.stringify(await read(`({camera:document.getElementById('penCameraStatus')?.textContent,
        tracking:document.getElementById('penTrackingStatus')?.textContent,samples:window.retentionEvidence?.samples.slice(-6),
        errors:window.penEvidence?.errors,captureErrors:window.penEvidence?.captureErrors})`)));
    }
    const samples=stage=>read('retentionEvidence.samples.filter(frame=>frame.stage==='+JSON.stringify(stage)+')');
    await until("document.querySelector('#penZones [data-zone]') && window.penEvidence",'Camera controls unavailable');
    assert.equal(await read("document.getElementById('penTrackMode').value"),mode,'The saved detectorVersion 2 choice must actually be exercised');
    await read("drumOutput.value='both';drumOutput.dispatchEvent(new Event('change',{bubbles:true}));scanDrumMIDI.click()");
    await until("drumPort.value==='verified-kit-out'",'The MIDI receiver did not connect');
    await call('Browser.setPermission',{origin:new URL(url).origin,permission:{name:'camera'},setting:'granted'});
    await read('startPenCamera.click()');
    await until(`retentionEvidence.samples.filter(frame=>frame.stage==='present' &&
      !frame.pens[0].hidden && Math.abs(frame.pens[0].x*239-53)<5 &&
      !frame.pens[1].hidden && Math.abs(frame.pens[1].x*239-131)<5).length>=8`,
      'Saved anchors did not acquire the two physical pens');
    for(const frame of (await samples('present')).slice(-8)) {
      assert.ok(near(frame.pens[0],53),'Pen 1 starts on the green pen');
      assert.ok(near(frame.pens[1],131),'Pen 2 starts on the pink pen');
    }

    await read("retentionEvidence.setStage('missing')");
    await until(`(()=>{const frames=retentionEvidence.samples.filter(frame=>frame.stage==='missing');
      return frames.length>=24 && frames.at(-1).time-frames[0].time>400;})()`,
      'The pen-loss interval did not receive enough distinct decoded frames');
    const missing=await samples('missing');
    for(const frame of missing) {
      assert.equal(frame.pens[0].hidden,true,'Same-green room decor took pen 1 on decoded frame '+frame.serial+' at x='+frame.pens[0].x);
      assert.ok(near(frame.pens[1],131),'The continuously visible pink pen must keep number 2: '+JSON.stringify(frame));
    }

    await read("retentionEvidence.setStage('returning')");
    await until("retentionEvidence.samples.filter(frame=>frame.stage==='returning').length>=20",'The returning pen did not receive enough decoded frames');
    const returned=await samples('returning');
    if(returned.some(frame=>!near(frame.pens[1],131)))t.diagnostic('Return boundary: '+JSON.stringify([...missing.slice(-3),...returned.slice(0,6)]));
    for(const frame of returned) {
      assert.ok(frame.pens[0].hidden || near(frame.pens[0],frame.greenX),'A returning number must follow its physical pen: '+JSON.stringify(frame));
      assert.ok(near(frame.pens[1],131),'Returning pen 1 must not displace pen 2: '+JSON.stringify(frame));
    }
    for(const frame of returned.slice(-8))assert.ok(near(frame.pens[0],frame.greenX),'The returning pen must recover and keep its own number: '+JSON.stringify(frame));
    assert.deepEqual(await read('penEvidence.noteOns()'),[],'Pen loss, reacquisition and sideways movement must not send MIDI hits');
    assert.equal(await read('Number(drumHitCount.textContent)'),0,'The active kit must remain silent');
    assert.deepEqual(await read('penEvidence.errors'),[]);
    assert.deepEqual(await read('penEvidence.captureErrors'),[]);
    t.diagnostic(mode+': '+missing.length+' missing decoded frames across '+Math.round(missing.at(-1).time-missing[0].time)+' ms; '+returned.length+' returning frames; zero hits');
    await read('stopPenCamera.click()');
    assert.equal(await read('penEvidence.tracks.every(track=>track.readyState==="ended")'),true);
  } finally {
    const exit=new Promise(resolve=>chrome.once('exit',resolve));
    await call('Browser.close').catch(()=>chrome.kill());await Promise.race([exit,pause(1200)]);
    local?.server.close();fs.rmSync(work,{recursive:true,force:true,maxRetries:3});
  }
});
