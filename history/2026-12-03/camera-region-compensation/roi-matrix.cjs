// node roi-matrix.cjs /path/to/checkout
const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
const dir=path.resolve(process.argv[2],"studio/scripts");
const fixture=fs.readFileSync(path.join(dir,"test-remote-browser.cjs"),"utf8");
const init=fixture.slice(0,fixture.indexOf('test("permission denial'));
const camera=fixture.slice(fixture.indexOf("function mockCamera()"),fixture.indexOf('test("unpaired browser local camera'));
const {setup,mockCamera,fullManifest}=new Function("require","__dirname",init+camera+";return {setup,mockCamera,fullManifest}")(require,dir);
(async()=>{
 let cases=0;
 for(const region of ["full","left","right","center"])for(const sensitivity of ["fine","normal","low"])for(const light of [false,true])for(const invert of [false,true]){
  const c=mockCamera(),a=setup("granted",fullManifest,true,true,false,new Map(),false,{getUserMedia:async()=>c.stream});
  const e=a.elements;e.playMode.value="camera";e.playMode.emit("change");e.webCameraCalibration.value="direct";e.webCameraRegion.value=region;e.webCameraLight.checked=light;e.webCameraSensitivity.value=sensitivity;
  e.webCameraExtra1.value="1";e.webCameraExtra2.value="2";e.webCameraMetric.value="amount";
  e.webCameraExtraMetric1.value="x";e.webCameraExtraMetric2.value="y";
  for(const key of ["webCameraInvert","webCameraExtraInvert1","webCameraExtraInvert2"])e[key].checked=invert;
  await e.webCameraStart.emit("click");
  const samples=[],image=new Uint8Array(768);
  for(let y=0;y<12;y++)for(let x=0;x<16;x++){
   const v=(x*31+y*11+x*y*3)%149,idx=y*16+x;image.fill(v,idx*4,idx*4+3);
   if(region==="full"||(region==="left"&&x<8)||(region==="right"&&x>=8)||(region==="center"&&x>=4&&x<12&&y>=3&&y<9))samples.push({x,y,v});
  }
  const mean=light?samples.reduce((n,p)=>n+p.v,0)/samples.length:0;
  let total=0,xsum=0,ysum=0;
  for(const p of samples){const w=Math.abs(p.v-mean);total+=w;xsum+=w*(p.x+.5)/16;ysum+=w*(1-(p.y+.5)/12);}
  const [threshold,span]=({fine:[.012,.1],normal:[.025,.2],low:[.05,.35]})[sensitivity];
  const expected=[(total/(255*samples.length)-threshold)/span,xsum/total,ysum/total].map(n=>{const v=Math.round(100*Math.max(0,Math.min(1,n)));return (invert?100-v:v)/100;});
  a.video(0,1);a.step(25);a.video(image,2);
  const event=a.socket.frames.at(-1);assert.equal(event.mask,7);assert.deepEqual(event.levels.slice(0,3),expected);
  a.ack();a.step(25);e.webCameraStop.emit("click");assert.equal(a.socket.frames.at(-1).mask,0);cases++;
 }
 console.log({cases,verifiedLaneValues:3*cases});
})().catch(err=>{console.error(err);process.exitCode=1;});
