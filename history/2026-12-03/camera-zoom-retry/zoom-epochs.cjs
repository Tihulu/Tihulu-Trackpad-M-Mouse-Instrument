// node zoom-epochs.cjs /path/to/checkout
const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
const dir=path.resolve(process.argv[2],"studio/scripts");
const fixture=fs.readFileSync(path.join(dir,"test-remote-browser.cjs"),"utf8");
const init=fixture.slice(0,fixture.indexOf('test("permission denial'));
const camera=fixture.slice(fixture.indexOf("function mockCamera()"),fixture.indexOf('test("unpaired browser local camera'));
const {setup,mockCamera,fullManifest}=new Function("require","__dirname",init+camera+";return {setup,mockCamera,fullManifest}")(require,dir);
function delayed(){
  const c=mockCamera(),apply=c.track.applyConstraints;
  let entered,resolve,reject;
  c.entered=new Promise(r=>entered=r);
  c.track.applyConstraints=arg=>new Promise((yes,no)=>{
    resolve=()=>apply(arg).then(yes);reject=()=>no(Error("retired"));entered();
  });
  c.settle=kind=>kind==="resolve"?resolve():reject();
  return c;
}
(async()=>{
  let cases=0;
  for(let lane=0;lane<3;lane++)for(const firstExit of ["stop","timeout"])for(const stale of ["resolve","reject"]){
    const first=delayed(),next=delayed(),last=mockCamera(),tracks=[first,next,last];
    let captures=0;
    const a=setup("granted",fullManifest,true,true,false,new Map(),false,{getUserMedia:async()=>tracks[captures++].stream});
    const e=a.elements;e.playMode.value="camera";e.playMode.emit("change");
    e.webCameraTarget.value=String(lane);e.webCameraDesiredZoom.value="2";
    const expire=()=>{for(let i=0;i<120;i++){const n=a.socket.frames.length;a.step(25);if(a.socket.frames.length>n){assert.equal(a.socket.frames.at(-1).kind,"heartbeat");a.ack(0);}}};
    const initial=e.webCameraStart.emit("click");await first.entered;
    if(firstExit==="stop")e.webCameraStop.emit("click");else expire();
    assert.equal(first.track.stops,1);assert.equal(e.webCameraStart.disabled,false);
    const retry=e.webCameraStart.emit("click");await next.entered;
    first.settle(stale);await initial;
    assert.equal(e.webCameraVideo.srcObject,next.stream);assert.equal(next.track.stops,0);
    expire();assert.equal(next.track.stops,1);assert.equal(e.webCameraStart.disabled,false);
    next.settle("resolve");await retry;
    await e.webCameraStart.emit("click");a.video(0,1);a.step(25);a.video(200,2);
    assert.equal(a.socket.frames.at(-1).mask,1<<lane);a.ack();a.step(25);
    e.webCameraStop.emit("click");assert.equal(a.socket.frames.at(-1).mask,0);
    assert.equal(last.track.stops,1);assert.equal(captures,3);assert.equal(a.socket.closed,undefined);cases++;
  }
  console.log({cases,tracksStopped:3*cases});
})().catch(err=>{console.error(err);process.exitCode=1;});
