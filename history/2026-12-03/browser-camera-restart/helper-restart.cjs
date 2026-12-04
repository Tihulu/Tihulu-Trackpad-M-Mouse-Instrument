// node helper-restart.cjs /path/to/checkout
const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
const dir=path.resolve(process.argv[2],"studio/scripts");
const fixture=fs.readFileSync(path.join(dir,"test-remote-browser.cjs"),"utf8");
const init=fixture.slice(0,fixture.indexOf('test("permission denial'));
const camera=fixture.slice(fixture.indexOf("function mockCamera()"),fixture.indexOf('test("unpaired browser local camera'));
const {setup,mockCamera,fullManifest}=new Function("require","__dirname",init+camera+";return {setup,mockCamera,fullManifest}")(require,dir);
(async()=>{
  let cases=0;
  for(let lane=0;lane<3;lane++)for(const loss of ["stop","mute","ended"]){
    let current;const requests=[];
    const a=setup("granted",fullManifest,true,true,false,new Map(),false,{
      async getUserMedia(opts){requests.push(opts);current=mockCamera();return current.stream;},
      async enumerateDevices(){return [{kind:"videoinput",deviceId:"one"},{kind:"videoinput",deviceId:"two"}];}
    });
    const e=a.elements;e.playMode.value="camera";e.playMode.emit("change");
    e.webCameraTarget.value=String(lane);e.webCameraCalibration.value="direct";
    async function start(){await e.webCameraStart.emit("click");await Promise.resolve();await Promise.resolve();}
    await start();e.webCameraStop.emit("click");if(e.releaseAll.disabled===false&&a.socket.frames.at(-1)?.mask===0)a.ack();
    e.webCameraDevice.value="two";await start();
    a.video(0,1);a.step(25);a.video(200,2);a.ack();a.step(25);
    assert.ok(a.socket.frames.some(f=>f.kind==="pedalboard"&&f.mask===(1<<lane)));
    assert.equal(requests.at(-1).video.deviceId.exact,"two");
    assert.equal(e.webCameraDevice.value,"two");
    if(loss==="stop"){
      e.webCameraStop.emit("click");assert.equal(a.socket.frames.at(-1).mask,0);a.ack();
    }else{
      current.track.events.get(loss)();assert.equal(a.socket.closed,true);
    }
    assert.equal(current.track.stops,1);
    const count=a.socket.frames.length;a.video(220,3);assert.equal(a.socket.frames.length,count);
    cases++;
  }
  console.log({cases});
})().catch(err=>{console.error(err);process.exitCode=1;});
