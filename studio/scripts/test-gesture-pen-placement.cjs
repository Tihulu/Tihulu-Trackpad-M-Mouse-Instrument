// Browser rehearsal of kit placement using only camera pixels and the public controls.
// Set PEN_STUDIO_URL to a published drums.html to exercise the same scenario there.
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {localPage, launchChrome, installMeasurements} = require('./test-gesture-pen-camera.cjs');

function installCameraScene() {
  const canvas = document.createElement('canvas');
  canvas.width = 320; canvas.height = 240;
  const context = canvas.getContext('2d');
  const rig = window.placementCamera = {tip:null};
  function paint() {
    context.fillStyle='#deded5'; context.fillRect(0,0,320,240);
    if(!rig.tip)return;
    const x=rig.tip.x*320, y=rig.tip.y*240;
    context.beginPath(); context.moveTo(x,y); context.lineTo(x-3,y-6);
    context.lineTo(x-8,y-78); context.lineTo(x-2,y-78); context.lineTo(x+3,y-6);
    context.fillStyle='#28272a'; context.fill();
  }
  rig.moveTo=async (x,y)=>{
    const origin={...rig.tip};
    for(let step=1;step<=12;step++){
      rig.tip={x:origin.x+(x-origin.x)*step/12,y:origin.y+(y-origin.y)*step/12};
      await new Promise(resolve=>setTimeout(resolve,40));
    }
  };
  navigator.mediaDevices.getUserMedia=async()=>{
    paint();
    const stream=canvas.captureStream(25), track=stream.getVideoTracks()[0];
    const interval=setInterval(paint,40), stop=track.stop.bind(track);
    track.stop=()=>{clearInterval(interval);stop();};
    return stream;
  };
}

test('camera pixels pick up, move and place one drum without sounding it', {timeout:30000}, async t=>{
  const directory=fs.mkdtempSync(path.join(os.tmpdir(),'tihulu-pen-placement-'));
  const local=process.env.PEN_STUDIO_URL ? null : await localPage();
  const url=process.env.PEN_STUDIO_URL||local.url;
  const {chrome,call}=launchChrome(directory);
  const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  try{
    const {targetId}=await call('Target.createTarget',{url:'about:blank'});
    const {sessionId}=await call('Target.attachToTarget',{targetId,flatten:true});
    const send=(method,params={})=>call(method,params,sessionId);
    await send('Page.enable');
    await send('Page.addScriptToEvaluateOnNewDocument',{source:'('+installCameraScene+')();('+installMeasurements+')()'});
    await send('Emulation.setDeviceMetricsOverride',{width:768,height:1024,deviceScaleFactor:1,mobile:true});
    await send('Page.navigate',{url});
    async function evaluate(expression){
      const result=await send('Runtime.evaluate',{expression,userGesture:true,awaitPromise:true,returnByValue:true});
      if(result.exceptionDetails)throw Error(result.exceptionDetails.exception?.description||result.exceptionDetails.text);
      return result.result.value;
    }
    const click=id=>evaluate('document.getElementById('+JSON.stringify(id)+').click()');
    async function until(condition,reason){
      for(let n=0;n<95;n++){if(await evaluate(condition))return;await pause(55);}
      const state=await evaluate("[document.querySelector('#penMoveStatus')?.dataset.state,document.querySelector('#penTrackingStatus')?.textContent,window.penEvidence?.errors]");
      throw Error(reason+' '+JSON.stringify(state));
    }
    const snare="document.querySelector('[data-zone][data-sound=snare]')";
    const itsPosition='[parseFloat('+snare+'.style.left),parseFloat('+snare+'.style.top)]';
    await until("Boolean(document.querySelector('#penMoveToggle') && "+snare+")",'Drum placement did not load');
    const before=await evaluate(itsPosition);
    await click('penEdit');
    assert.equal(await evaluate("document.getElementById('penMoveToggle').getAttribute('aria-pressed')"),'false');
    await evaluate("if(document.getElementById('penMirror').checked)document.getElementById('penMirror').click()");
    await click('startPenCamera');
    await until("document.getElementById('penVideo').readyState>=2",'Native video did not start');
    await evaluate("const route=document.getElementById('drumOutput');route.value='both';route.dispatchEvent(new Event('change'))");
    await click('scanDrumMIDI');
    await until("document.getElementById('drumPort').value==='verified-kit-out'",'MIDI receiver unavailable');
    // The camera-start sound can decay before measuring silence throughout the edit.
    await pause(900);
    await evaluate('penEvidence.loud=false;penEvidence.messages.length=0');
    await click('penMoveToggle');
    assert.equal(await evaluate("document.getElementById('penMoveToggle').getAttribute('aria-pressed')"),'true');
    await evaluate('placementCamera.tip={x:.32,y:.69};true');
    await until(snare+".dataset.penMove==='carry'",'The resting tip did not pick up the snare');
    await evaluate('placementCamera.moveTo(.47,.59)');
    await until("document.getElementById('penMoveStatus').dataset.state==='placed'",'A stationary tip did not place the snare');
    const placed=await evaluate(itsPosition);
    assert.ok(Math.abs(placed[0]-before[0]-15)<2.5 && Math.abs(placed[1]-before[1]+10)<2.5,
      'Snare did not follow the measured two-axis displacement '+JSON.stringify({before,placed}));
    assert.deepEqual(await evaluate('penEvidence.noteOns()'),[],'Moving the kit sent drum notes');
    assert.equal(await evaluate('penEvidence.loud'),false,'Moving the kit produced local audio');
    assert.deepEqual(await evaluate('penEvidence.errors'),[]);
    await click('stopPenCamera');
    await until('penEvidence.tracks.every(track=>track.readyState==="ended")','Stopping left the camera running');
    await send('Page.reload');
    await until("Boolean("+snare+" && !window.placementCamera.tip && !penEvidence.requests.length)",'Reload did not reopen the saved kit');
    assert.deepEqual(await evaluate(itsPosition),placed,'The saved position was lost on reload');
    t.diagnostic(JSON.stringify({url,originalPercent:before,placedPercent:placed,localAudio:'silent',midiNotes:0}));
  }finally{
    if(chrome.exitCode===null && !chrome.signalCode){
      const closed=new Promise(resolve=>chrome.once('exit',resolve));
      await call('Browser.close').catch(()=>chrome.kill());
      await Promise.race([closed,pause(1200)]);
    }
    if(local)await new Promise(resolve=>local.server.close(resolve));
    fs.rmSync(directory,{recursive:true,force:true,maxRetries:3,retryDelay:50});
  }
});
