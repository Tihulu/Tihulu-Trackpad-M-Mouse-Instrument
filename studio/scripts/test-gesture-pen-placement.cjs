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
  rig.setResolution=(w,h)=>{canvas.width=w;canvas.height=h;paint();};
  function paint() {
    context.setTransform(canvas.width/320,0,0,canvas.height/240,0,0);
    context.fillStyle='#deded5'; context.fillRect(0,0,320,240);
    for(const tip of [rig.tip,rig.secondTip]) {
      if(!tip)continue;
      const x=tip.x*320, y=tip.y*240;
      context.beginPath(); context.moveTo(x,y); context.lineTo(x-3,y-6);
      context.lineTo(x-8,y-78); context.lineTo(x-2,y-78); context.lineTo(x+3,y-6);
      context.fillStyle='#28272a'; context.fill();
    }
  }
  rig.moveTo=async (x,y,steps=12)=>{
    const origin={...rig.tip};
    for(let step=1;step<=steps;step++){
      rig.tip={x:origin.x+(x-origin.x)*step/steps,y:origin.y+(y-origin.y)*step/steps};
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

test('camera pixels play full-height lanes and move a saved drum silently in the editable kit', {timeout:30000}, async t=>{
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
    const select=(id,value)=>evaluate(`{const el=document.getElementById(${JSON.stringify(id)});el.value=${JSON.stringify(value)};el.dispatchEvent(new Event('change',{bubbles:true}));}`);
    const click=id=>evaluate('document.getElementById('+JSON.stringify(id)+').click()');
    async function until(condition,reason){
      for(let n=0;n<95;n++){if(await evaluate(condition))return;await pause(55);}
      const state=await evaluate("[document.querySelector('#penMoveStatus')?.dataset.state,document.querySelector('#penTrackingStatus')?.textContent,window.penEvidence?.errors]");
      throw Error(reason+' '+JSON.stringify(state));
    }
    const snare="document.querySelector('[data-zone][data-sound=snare]')";
    const itsPosition='[parseFloat('+snare+'.style.left),parseFloat('+snare+'.style.top)]';
    await until("Boolean(document.querySelector('#penMoveToggle') && "+snare+")",'Drum placement did not load');
    assert.equal(await evaluate("penSurface.value"),'lanes','A new session should open the forgiving surface');
    assert.equal(await evaluate("penStageToggle.getAttribute('aria-expanded')"),'false');
    await select('penSurface','kit');
    const before=await evaluate(itsPosition);
    await click('penEdit');
    assert.ok(await evaluate("penStageToggle.hidden"),'Editing needs access to all placement controls');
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
    // Records predating lanes only stored the kit. A reload must retain the player's edited layout.
    await evaluate("const record=JSON.parse(localStorage.getItem('tihulu.airDrums.penKit.v1'));delete record.surface;delete record.laneSounds;localStorage.setItem('tihulu.airDrums.penKit.v1',JSON.stringify(record))");
    await send('Page.reload');
    await until("Boolean("+snare+" && penSurface.value==='kit')",'The legacy kit record was not restored');
    assert.deepEqual(await evaluate(itsPosition),placed);
    await select('penSurface','lanes');
    assert.deepEqual(await evaluate("Array.from(penZones.children,z=>[z.dataset.sound,z.style.top,z.style.height])"),
      ['hat','snare','kick','lowTom'].map(sound=>[sound,'0%','100%']));
    await click('penEdit');
    assert.equal(await evaluate("laneEditor.hidden || !zoneEditor.hidden"),false);
    await evaluate("const lane=laneAssignments.querySelectorAll('select')[1];lane.value='cowbell';lane.dispatchEvent(new Event('change',{bubbles:true}))");
    await click('penPlay');
    await click('startPenCamera');
    await select('drumOutput','both');await click('scanDrumMIDI');
    await until("drumPort.value==='verified-kit-out' && penVideo.readyState>=2",'Lane rehearsal input/output missing');
    await select('penTipEnd','lower');
    const aim="document.querySelector('#penZones [data-aimed=true]')?.dataset.zone";
    const down=async (x,y)=>{
      await evaluate(`placementCamera.moveTo(${x},${y},3)`);
      await pause(140);
    };
    const videoIdentity=await evaluate("window.liveStageStream=penVideo.srcObject;penVideo.srcObject.id");
    await until("!penGuide.disabled && penScene.dataset.live==='true'",'The pen marking camera frame was not ready');
    await click('penGuide');
    assert.ok(await evaluate("penScene.dataset.sampling==='true' && penStageToggle.hidden && !penCancelSample.hidden"));
    await click('penCancelSample');
    await until("!penStageToggle.hidden && penVideo.readyState>=2",'Leaving sampling did not restore the stage control');
    await evaluate("placementCamera.tip={x:.38,y:.43};placementCamera.secondTip={x:.78,y:.58};true");
    await until("!penTip0.hidden && !penTip1.hidden",'The two camera tips did not lock before expanding');
    await click('penStageToggle');
    assert.equal(await evaluate("penStageView.getAttribute('role')"),'dialog');
    assert.ok(await evaluate("!penTip0.hidden && !penTip1.hidden"),'Entering focus cleared the camera cursors');
    await evaluate("penZones.lastElementChild.focus()");
    await send('Input.dispatchKeyEvent',{type:'keyDown',key:'Tab',code:'Tab',windowsVirtualKeyCode:9});
    assert.ok(await evaluate("document.activeElement===stopPenCamera"),'Tab did not wrap within the stage');
    await send('Input.dispatchKeyEvent',{type:'keyDown',key:'Tab',code:'Tab',windowsVirtualKeyCode:9,modifiers:8});
    assert.ok(await evaluate("document.activeElement===penZones.lastElementChild"),'Shift+Tab did not wrap');
    await send('Input.dispatchKeyEvent',{type:'keyUp',key:'Tab',code:'Tab',windowsVirtualKeyCode:9});
    assert.ok(await evaluate("document.querySelector('header').inert && !penStageToggle.closest('[inert]')"));
    for(const [width,height,mobile,frameWidth,frameHeight] of [
      [390,844,true,320,480],[844,390,true,640,320],[1280,768,false,320,240]
    ]) {
      await evaluate(`placementCamera.setResolution(${frameWidth},${frameHeight})`);
      await until(`penVideo.videoWidth===${frameWidth} && penVideo.videoHeight===${frameHeight}
        && Math.abs(parseFloat(penScene.style.getPropertyValue('--pen-aspect'))-${frameWidth/frameHeight})<.001`,
        'The stage did not adopt the camera frame ratio');
      await send('Emulation.setDeviceMetricsOverride',{width,height,mobile,deviceScaleFactor:1});
      const bounds=await evaluate(`(()=>{
        const scene=penScene.getBoundingClientRect(),available=penScene.parentElement.getBoundingClientRect();
        const exit=penStageToggle.getBoundingClientRect();
        return {ratio:scene.width/scene.height,ideal:Math.min(available.width,available.height*penVideo.videoWidth/penVideo.videoHeight),
          width:scene.width,exitVisible:exit.left>=0 && exit.right<=innerWidth+1 && exit.top>=0 && exit.bottom<=innerHeight};
      })()`);
      assert.ok(Math.abs(bounds.ratio-frameWidth/frameHeight)<.003 && Math.abs(bounds.width-bounds.ideal)<1 && bounds.exitVisible,
        'The expanded stage should fit the video at its native ratio, with the exit in reach '+JSON.stringify(bounds));
      const pointer=await evaluate(`(()=>{const box=penScene.getBoundingClientRect();return {x:box.x+box.width*.38,y:box.y+box.height*.2};})()`);
      await evaluate('penEvidence.messages.length=0');
      for(const [type,buttons] of [['mousePressed',1],['mouseReleased',0]]) {
        await send('Input.dispatchMouseEvent',{type,...pointer,button:'left',buttons,clickCount:1});
      }
      assert.deepEqual(await evaluate("penEvidence.noteOns().map(e=>e.bytes[1])"),[56],'Focused pointer hit a different lane');
    }
    await evaluate('placementCamera.tip={x:.38,y:.43};true');
    await until(aim+"==='lane-1'",'The upper end of the second lane never highlighted');
    await pause(250);
    await evaluate('penEvidence.loud=false;penEvidence.messages.length=0');
    await down(.38,.53);await down(.38,.43);await down(.38,.53);
    await pause(250);
    const wristNotes=await evaluate("penEvidence.noteOns()");
    assert.deepEqual(wristNotes.map(event=>event.bytes.slice(0,2)),[[153,56],[153,56]],
      'Two wrist taps at the top of the same lane should send two cowbell notes to channel 10. Captured notes '+JSON.stringify(wristNotes));
    assert.equal(await evaluate('penEvidence.loud'),true);
    // Escape releases only the enlarged view. The next take must keep the same stream and output.
    await send('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});
    await send('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape',windowsVirtualKeyCode:27,autoRepeat:true});
    await send('Input.dispatchKeyEvent',{type:'keyUp',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});
    assert.ok(await evaluate("!penStageView.hasAttribute('aria-modal') && !document.querySelector('header').inert && document.activeElement===penStageToggle"));
    assert.ok(await evaluate("!penTip0.hidden && !penTip1.hidden"),'Leaving focus cleared the camera cursors');
    assert.equal(await evaluate("penVideo.srcObject.id"),videoIdentity);
    assert.ok(await evaluate("penVideo.srcObject===liveStageStream && liveStageStream.getVideoTracks()[0].readyState==='live' && penEvidence.requests.length===1"));
    // Flip the mirror. The same raw x now selects the third visible lane at a lower height.
    await click('penStageToggle');
    await click('penMirror');
    await evaluate('placementCamera.tip={x:.38,y:.73};true');
    await until("document.querySelector('[data-zone=lane-2]').dataset.aimed==='true'",'The mirrored pen did not highlight the opposite lane');
    await pause(250);await evaluate('penEvidence.messages.length=0');
    await down(.38,.83);
    await click('penStageToggle');
    assert.ok(await evaluate("penVideo.srcObject===liveStageStream && penScene.dataset.mirror==='true' && penEvidence.requests.length===1"));
    assert.deepEqual(await evaluate("penEvidence.noteOns().map(e=>e.bytes[1])"),[36]);
    await click('stopPenCamera');
    await click('cameraLanguage');
    await send('Emulation.setDeviceMetricsOverride',{width:320,height:780,deviceScaleFactor:1,mobile:true});
    assert.equal(await evaluate("document.documentElement.lang"),'tr');
    assert.ok((await evaluate("penSurface.selectedOptions[0].textContent")).includes('şerit'));
    assert.equal(await evaluate("penStageToggle.textContent"),'Sahneyi büyüt');
    await click('penStageToggle');assert.equal(await evaluate("penStageToggle.textContent"),'Büyük sahneden çık');
    await click('penStageToggle');
    assert.ok(await evaluate("document.documentElement.scrollWidth<=window.innerWidth"),'The mobile kit scrolls horizontally');
    await send('Page.reload');
    await until("document.querySelector('#penSurface')?.value==='lanes' && document.querySelector('[data-zone=lane-1]')?.dataset.sound==='cowbell'",'Lane voicing lost on reload');
    await select('penSurface','kit');
    assert.deepEqual(await evaluate(itsPosition),placed,'Switching surfaces discarded the custom kit');
    assert.deepEqual(await evaluate('penEvidence.errors'),[]);
    t.diagnostic(JSON.stringify({url,originalPercent:before,placedPercent:placed,placementNotes:0,laneNotes:[56,56,36]}));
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
