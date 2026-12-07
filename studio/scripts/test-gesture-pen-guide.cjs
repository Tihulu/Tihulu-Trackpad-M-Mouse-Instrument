const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {localPage,launchChrome}=require('./test-gesture-pen-camera.cjs');

function cameraFixture(){
  const key='tihulu.handStudio.penCamera.v1';
  if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify({
    mode:'color',sensitivity:'firm',colors:{user:[[109,43,76],null]},ends:{user:'upper'}
  }));
  // Some capture pipelines present new frames with the same media timestamp.
  // With no alternative clock or decoded-frame counter, the watchdog cannot
  // mask a callback path which incorrectly drops every repeated timestamp.
  Object.defineProperty(HTMLVideoElement.prototype,'currentTime',{configurable:true,get(){return 0;}});
  HTMLVideoElement.prototype.getVideoPlaybackQuality=()=>({totalVideoFrames:0});
  Object.defineProperty(HTMLVideoElement.prototype,'webkitDecodedFrameCount',{configurable:true,get(){return 0;}});
  const play=HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play=function(){
    if(this.id==='penVideo')window.captureAtPlay={
      visible:getComputedStyle(this).visibility==='visible',
      hasStream:Boolean(this.srcObject),
      markingDisabled:document.getElementById('penGuide').disabled
    };
    return play.call(this);
  };
  const present=HTMLVideoElement.prototype.requestVideoFrameCallback;
  HTMLVideoElement.prototype.requestVideoFrameCallback=function(cb){
    return present.call(this,(now,meta)=>cb(now,{...meta,mediaTime:0,presentedFrames:meta.presentedFrames}));
  };
  navigator.mediaDevices.getUserMedia=async()=>{
    const c=document.createElement('canvas');c.width=320;c.height=240;
    const ctx=c.getContext('2d');let serial=0;
    const draw=()=>{
      ctx.fillStyle='#d9d1bf';ctx.fillRect(0,0,320,240);
      if(!window.hideShaftFixture){
        ctx.fillStyle='#3c3243';ctx.fillRect(76,60,8,112);
        ctx.fillStyle='#46454a';ctx.fillRect(234,65,10,100);
      }
      ctx.fillStyle=++serial%2?'#040404':'#080808';ctx.fillRect(0,0,2,2);
    };
    draw();
    const stream=c.captureStream(30),track=stream.getVideoTracks()[0],timer=setInterval(draw,32);
    const stop=track.stop.bind(track);
    track.stop=()=>{clearInterval(timer);stop();};return stream;
  };
}

test('tip-and-shaft guide commits one frozen frame, handles repeat media time, and isolates camera settings', {timeout:30000},async()=>{
  const work=fs.mkdtempSync(path.join(os.tmpdir(),'tihulu-pen-guide-'));
  const {server,url}=await localPage();
  const {chrome,call}=launchChrome(work);
  const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  try {
    const {targetId}=await call('Target.createTarget',{url:'about:blank'});
    const {sessionId}=await call('Target.attachToTarget',{targetId,flatten:true});
    const send=(method,params={})=>call(method,params,sessionId);
    await send('Page.enable');
    await send('Page.addScriptToEvaluateOnNewDocument',{source:'('+cameraFixture.toString()+')()'});
    await send('Page.navigate',{url});
    const read=async expression=>{
      const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true,userGesture:true});
      if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description??r.exceptionDetails.text);
      return r.result.value;
    };
    async function until(expression){
      const until=Date.now()+4500;
      while(Date.now()<until){if(await read(expression))return;await pause(45);}
      assert.fail(expression+' · '+await read("document.querySelector('#penSampleStatus')?.textContent"));
    }
    const q=id=>'document.getElementById('+JSON.stringify(id)+')';
    const click=id=>read(q(id)+'.click()');
    const settings=()=>read("JSON.parse(localStorage.getItem('tihulu.handStudio.penCamera.v1'))");
    function tap(x,y){
      return read(`(()=>{const s=document.getElementById('penScene'),b=s.getBoundingClientRect();
        s.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,button:0,clientX:b.left+(1-${x})*b.width,clientY:b.top+${y}*b.height}));})()`);
    }
    await until(q('penZones')+"?.children.length>0");
    assert.equal((await settings()).mode,'shaft');
    assert.equal((await settings()).sensitivity,'firm');
    assert.deepEqual((await settings()).colors.user[0],[109,43,76]);
    assert.equal(await read(q('sampleLeft')+'.dataset.sampled'),'false','Inactive classic swatches must not be presented as current calibrations');
    await click('startPenCamera');
    await until('!'+q('penGuide')+'.disabled');
    assert.deepEqual(await read('window.captureAtPlay'),{visible:true,hasStream:true,markingDisabled:true},
      'WebKit needs the attached video visible before play; marking waits for a decoded frame');
    await until(q('penFrameStatus')+".textContent.includes('fps')");
    await click('penGuide');
    await tap(80/320,60/240);await tap(80/320,130/240);
    assert.equal(await read(q('penFinishOne')+'.hidden'),false);
    assert.deepEqual((await settings()).shaftRefs.user,[null,null]);
    await click('penCancelSample');
    assert.equal(await read(q('penFinishOne')+'.hidden'),true);
    assert.deepEqual((await settings()).shaftRefs.user,[null,null]);
    await click('penGuide');
    await tap(80/320,60/240);await tap(80/320,130/240);
    await click('penRetake');
    assert.equal(await read(q('penFinishOne')+'.hidden'),true);
    await tap(80/320,60/240);await tap(80/320,130/240);
    await tap(239/320,65/240);await tap(239/320,135/240);
    assert.equal(await read(q('penSampleFrame')+'.hidden'),true);
    const saved=await settings();
    assert.deepEqual(saved.shaftRefs.environment,[null,null]);
    assert.equal(saved.ends.user,'auto','The newly tapped tip supersedes an old upper/lower preference');
    for(const [i,x,y] of [[0,80/320,60/240],[1,239/320,65/240]]){
      assert.ok(Math.abs(saved.shaftRefs.user[i].tip.x-x)<.004);
      assert.ok(Math.abs(saved.shaftRefs.user[i].tip.y-y)<.004);
    }
    await click('sampleRight');
    assert.match(await read(q('penSampleStatus')+'.textContent'),/Pen 2/);
    await tap(239/320,65/240);
    assert.equal(await read(q('penSampleFrame')+'.hidden'),false,'First tap sets a tip, never a color');
    await click('penRetake');
    assert.match(await read(q('penSampleStatus')+'.textContent'),/Pen 2.*free/);
    await tap(239/320,65/240);await tap(239/320,110/240);
    const updated=await settings();
    assert.equal(updated.mode,'shaft');
    assert.equal(await read(q('sampleRight')+'.dataset.method'),'shaft');
    assert.deepEqual(updated.shaftRefs.user[0],saved.shaftRefs.user[0]);
    assert.ok(Math.abs(updated.shaftRefs.user[1].barrel.y-110/240)<.004);
    await click('sampleLeft');await tap(80/320,60/240);await click('penCancelSample');
    assert.deepEqual((await settings()).shaftRefs,updated.shaftRefs);
    await read('window.hideShaftFixture=true');
    await until(q('penFrameStatus')+".textContent.includes('0/2')");
    assert.equal(await read("[0,1].every(i=>document.getElementById('penTip'+i).hidden && document.getElementById('penPending'+i).hidden)"),true,
      'A lost shaft must never leave a number pinned to the background');
    await click('stopPenCamera');
    assert.equal(await read("getComputedStyle(document.getElementById('penVideo')).visibility"),'hidden');
    assert.equal(await read(q('penVideo')+'.srcObject'),null);
    await send('Page.reload');
    await until(q('sampleRight')+"?.dataset.method==='shaft'");
    assert.deepEqual((await settings()).shaftRefs,updated.shaftRefs);
  } finally {
    const exit=new Promise(resolve=>chrome.once('exit',resolve));
    await call('Browser.close').catch(()=>chrome.kill());await Promise.race([exit,pause(1200)]);
    server.close();fs.rmSync(work,{recursive:true,force:true,maxRetries:3});
  }
});
