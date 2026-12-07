import test from 'node:test';
import assert from 'node:assert/strict';
import {SensorInput, orientationQuaternion, tiltAxes, cameraAxes, depthAxes} from '../../docs/mobile-studio/sensors.js';

const zero = {x:.5,y:.5,z:.5};
const closeTo = (value,target,tol=1e-6) => assert.ok(Math.abs(value-target)<tol, value+' differs from '+target);
const event = (type,values={}) => Object.assign(new Event(type),values);
const later = () => { let resolve; const promise=new Promise(fn=>{resolve=fn;});return {promise,resolve}; };

function platform() {
  const env = new EventTarget(), frames=new Map(), timers=new Map();
  let now=0,id=0;
  const set=(callback,delay,repeat)=>{
    const key=++id;
    timers.set(key,{callback,due:now+delay,delay,repeat});return key;
  };
  Object.assign(env,{
    document:Object.assign(new EventTarget(),{hidden:false,body:{}}),
    isSecureContext:true,screen:{orientation:Object.assign(new EventTarget(),{angle:0})},
    performance:{now:()=>now},navigator:{},DeviceOrientationEvent:{},
    setTimeout:(fn,ms)=>set(fn,ms,false),clearTimeout:key=>timers.delete(key),
    setInterval:(fn,ms)=>set(fn,ms,true),clearInterval:key=>timers.delete(key),
    requestAnimationFrame:fn=>{const key=++id;frames.set(key,fn);return key;},cancelAnimationFrame:key=>frames.delete(key),
  });
  function advance(ms) {
    const until=now+ms;
    while (true) {
      const next=[...timers.entries()].filter(([,t])=>t.due<=until).sort((a,b)=>a[1].due-b[1].due)[0];
      if (!next) break;
      const [k,t]=next;now=t.due;
      if(t.repeat)t.due+=t.delay;else timers.delete(k);t.callback();
    }
    now=until;
  }
  async function frame(ms=60) {
    advance(ms);
    for(const [key,fn] of [...frames]) { frames.delete(key); await fn(now); }
  }
  return {env,advance,frame,get timerCount(){return timers.size;},get frameCount(){return frames.size;}};
}

function setup(p,extra={}) {
  const frames=[],statuses=[];
  const input=new SensorInput({env:p.env,onFrame:f=>frames.push(f),onStatus:s=>statuses.push(s),...extra});
  return {input,frames,statuses};
}

function hand(cx,cy,size) {
  const points=Array.from({length:21},()=>({x:cx,y:cy,z:0}));
  for (const [i,dx,dy] of [[0,0,.5],[5,-.5,-.25],[9,0,-.5],[13,.16,0],[17,.5,.25]]) {
    points[i]={x:cx+dx*size,y:cy+dy*size,z:0};
  }
  return points;
}

function webcam() {
  const track=Object.assign(new EventTarget(),{stopped:false,muted:false,stop(){this.stopped=true;},getSettings:()=>({facingMode:'user'})});
  const stream={getTracks:()=>[track],getVideoTracks:()=>[track]};
  const video={dataset:{},setAttribute(){},paused:false,play:async()=>{},pause(){this.paused=true;},currentTime:0,
    readyState:2,videoWidth:640,videoHeight:480};
  return {track,stream,video};
}

test('relative orientation calibration works from arbitrary tilt and across wrapped north',()=>{
  const ref=orientationQuaternion({alpha:359,beta:61,gamma:-24});
  assert.deepEqual(tiltAxes(ref,ref),zero);
  const next=orientationQuaternion({alpha:1,beta:61,gamma:-24});
  for(const v of Object.values(tiltAxes(ref,next))) assert.ok(v>.47 && v<.53);
  const level=orientationQuaternion({alpha:0,beta:0,gamma:0});
  const rotated=orientationQuaternion({alpha:0,beta:0,gamma:30});
  closeTo(tiltAxes(level,rotated).x,.5+1/3);
  closeTo(tiltAxes(level,rotated,90).y,.5+1/3);
  assert.equal(orientationQuaternion({alpha:0,beta:null,gamma:0}),null);
});

test('motion permission is requested in the calling gesture and no signal is fabricated',async()=>{
  const p=platform(),{input,frames,statuses}=setup(p);let called=0;
  p.env.DeviceOrientationEvent.requestPermission=()=>{called++;return Promise.resolve('granted');};
  const starting=input.start('motion');
  assert.equal(called,1);assert.equal(await starting,true);
  p.env.dispatchEvent(event('deviceorientation',{alpha:null,beta:null,gamma:null}));
  assert.equal(frames.length,0);
  p.advance(4300);
  assert.equal(statuses.at(-1).code,'no-sensor-data');assert.equal(p.timerCount,0);
  p.env.dispatchEvent(event('deviceorientation',{beta:0,gamma:0}));assert.equal(frames.length,0);
});

test('motion recalibration, rotation, hiding and repeated stop do not leave a gate or subscriber',async()=>{
  const p=platform(),{input,frames,statuses}=setup(p);await input.start('motion');
  const sample=(beta,gamma)=>p.env.dispatchEvent(event('deviceorientation',{beta,gamma}));
  sample(40,4);assert.equal(frames.at(-1).active,true);
  sample(40,34);assert.ok(frames.at(-1).x>.59);
  assert.equal(input.calibrate(),true);closeTo(frames.at(-1).x,.5);
  p.env.screen.orientation.dispatchEvent(event('change'));assert.equal(frames.at(-1).active,false);
  sample(0,0);closeTo(frames.at(-1).x,.5);
  p.env.document.hidden=true;p.env.document.dispatchEvent(event('visibilitychange'));
  sample(3,10);assert.equal(frames.at(-1).active,true);p.advance(800);assert.equal(frames.at(-1).active,false);
  sample(3,20);assert.equal(frames.at(-1).active,true);p.env.document.dispatchEvent(event('freeze'));
  assert.equal(statuses.at(-1).code,'interrupted');assert.equal(frames.at(-1).active,false);
  const count=frames.length;input.stop();sample(10,-20);assert.equal(frames.length,count);
});

test('capability and denial errors leave the touch surface available to the caller',async()=>{
  const p=platform(),{input,frames,statuses}=setup(p);
  p.env.isSecureContext=false;assert.equal(await input.start('motion'),false);assert.equal(statuses.at(-1).code,'insecure');
  p.env.isSecureContext=true;assert.equal(input.capabilities().depth,false);
  assert.equal(await input.start('depth'),false);assert.equal(statuses.at(-1).code,'depth-unavailable');
  p.env.DeviceOrientationEvent.requestPermission=async()=>'denied';
  assert.equal(await input.start('motion'),false);assert.equal(statuses.at(-1).code,'denied');
  assert.equal(frames.length,0);
});

test('camera hand maps horizontal, vertical and optical-scale values without assigning meters',()=>{
  const near=hand(.2,.25,.3),far=hand(.2,.25,.08);
  const mirrored=cameraAxes(near),back=cameraAxes(near,{mirror:false});
  closeTo(mirrored.x,1-back.x);assert.ok(mirrored.x>.7&&mirrored.y>.7);
  assert.ok(mirrored.z>cameraAxes(far).z);
  assert.equal('meters' in mirrored,false);assert.equal(cameraAxes([]),null);
  near[0].y=NaN;assert.equal(cameraAxes(near),null);
});

test('camera stops late acquisitions after a source switch and closes a tracker after cancellation',async()=>{
  const p=platform(),cam=webcam(),pending=later(),detect=later();let closed=0;
  p.env.navigator.mediaDevices={getUserMedia:()=>pending.promise};
  const {input}=setup(p,{video:cam.video,loadTracker:()=>detect.promise});
  const first=input.start('camera');await input.start('motion');
  pending.resolve(cam.stream);assert.equal(await first,false);assert.equal(cam.track.stopped,true);input.stop();
  const second=input.start('camera');await Promise.resolve();await Promise.resolve();
  input.stop();detect.resolve({close(){closed++;}});assert.equal(await second,false);
  assert.equal(closed,1);assert.equal(cam.video.srcObject,null);
});

test('camera holds a short dropout, releases stale video and correctly rearms on a new hand',async()=>{
  const p=platform(),cam=webcam();let landmarks=[hand(.7,.5,.25)],closed=0;
  p.env.navigator.mediaDevices={getUserMedia:async options=>{assert.equal(options.audio,false);return cam.stream;}};
  const {input,frames}=setup(p,{video:cam.video,loadTracker:async()=>({detect:async()=>({landmarks}),close(){closed++;}})});
  await input.start('camera');await p.frame();
  assert.equal(frames.at(-1).active,true);assert.equal(cam.video.dataset.mirrored,'true');
  assert.ok(frames.at(-1).x<.5);assert.equal(input.calibrate(),true);closeTo(frames.at(-1).x,.5);
  landmarks=[];cam.video.currentTime+=.12;await p.frame(120);assert.equal(frames.at(-1).active,true);
  p.advance(250);assert.equal(frames.at(-1).active,false);
  landmarks=[hand(.4,.5,.14)];cam.video.currentTime+=.2;await p.frame();assert.equal(frames.at(-1).active,true);
  cam.track.dispatchEvent(event('ended'));assert.equal(frames.at(-1).active,false);
  assert.equal(closed,1);assert.equal(cam.track.stopped,true);assert.equal(p.frameCount,0);assert.equal(p.timerCount,0);
});

test('camera model failure stops media and reports the appropriate recovery',async()=>{
  const p=platform(),cam=webcam();p.env.navigator.mediaDevices={getUserMedia:async()=>cam.stream};
  const {input,statuses}=setup(p,{video:cam.video,loadTracker:async()=>{throw Error('model unavailable');}});
  assert.equal(await input.start('camera'),false);assert.equal(statuses.at(-1).code,'tracker-unavailable');
  assert.equal(cam.track.stopped,true);assert.equal(cam.video.srcObject,null);
});

test('switching from failed XR to a rear camera produces relative XYZ and discards pre-mute detections',async()=>{
  const p=platform(), cam=webcam(), waiting=later();
  let cameraRequests=0;
  p.env.XRWebGLLayer=class {};
  p.env.navigator.xr={requestSession:async()=>{throw new DOMException('No depth','NotSupportedError');}};
  p.env.navigator.mediaDevices={getUserMedia:async options=>{
    assert.equal(options.video.facingMode.ideal,'environment');
    cameraRequests++;
    return cam.stream;
  }};
  cam.track.getSettings=()=>({facingMode:'environment'});
  let detection={landmarks:[hand(.25,.7,.12)]};
  const {input,frames,statuses}=setup(p,{video:cam.video,loadTracker:async()=>({detect:()=>detection,close(){}})});
  assert.equal(await input.start('depth'),false);
  assert.equal(statuses.at(-1).code,'depth-unavailable');
  assert.equal(cameraRequests,0);

  await input.start('camera',{facingMode:'environment'});
  await p.frame();
  const first=frames.at(-1);
  assert.equal(first.source,'camera');
  assert.equal(cam.video.dataset.mirrored,'false');
  assert.ok(first.x<.5 && first.y<.5 && first.z<.5);
  assert.equal('meters' in first,false);
  detection=waiting.promise;cam.video.currentTime+=.1;
  const scanning=p.frame();
  cam.track.muted=true;cam.track.dispatchEvent(event('mute'));
  cam.track.muted=false;cam.track.dispatchEvent(event('unmute'));
  waiting.resolve({landmarks:[hand(.8,.2,.3)]});
  await scanning;
  assert.equal(frames.at(-1).active,false);
  detection={landmarks:[hand(.8,.2,.3)]};cam.video.currentTime+=.1;
  await p.frame();
  const next=frames.at(-1);
  assert.ok(next.active && next.x>first.x && next.y>first.y && next.z>first.z);
  assert.deepEqual(next.palm,{x:next.x,y:next.y});
  assert.equal(input.calibrate(),true);
  for(const axis of ['x','y','z']) closeTo(frames.at(-1)[axis],.5);
  assert.deepEqual(frames.at(-1).palm,next.palm);
  assert.equal('meters' in frames.at(-1),false);
  input.stop();
});

test('a camera fallback waits for immersive XR to let go of the camera and can be cancelled',async()=>{
  const p=platform(), cam=webcam(), release=later();
  let cameraRequests=0;
  p.env.XRWebGLLayer=class {};
  const session=Object.assign(new EventTarget(),{depthUsage:'gpu-optimized',end:()=>release.promise});
  p.env.navigator.xr={requestSession:async()=>session};
  p.env.navigator.mediaDevices={getUserMedia:async()=>{cameraRequests++;return cam.stream;}};
  const {input,statuses}=setup(p,{video:cam.video,loadTracker:async()=>({close(){}})});

  assert.equal(await input.start('depth'),false);
  assert.equal(statuses.at(-1).code,'depth-unavailable');
  const cancelled=input.start('camera');
  input.stop();
  const current=input.start('camera');
  assert.equal(cameraRequests,0);
  release.resolve();
  assert.equal(await cancelled,false);
  assert.equal(await current,true);
  assert.equal(cameraRequests,1);
  input.stop();
});

test('XR beam requires clustered, valid in-range meter samples and rejects a lone depth speck',()=>{
  assert.equal(depthAxes({getDepthInMeters:()=>0}),null);
  assert.equal(depthAxes({getDepthInMeters:(u,v)=>u<.15&&v<.15?.2:4}),null);
  const measured=depthAxes({getDepthInMeters:(u,v)=>u>=.5&&v<=.5?.44:3});
  closeTo(measured.meters,.44);assert.ok(measured.x>.5&&measured.y>.5&&measured.z>.7);
});

test('XR follows one contiguous object and rejects non-adjacent foreground specks',()=>{
  const sample=(u,v)=>{
    if ((u<.15 || u>.85) && v>.85) return .2; // Two separate near pixels.
    if (u<.35 && v<.35) return .49; // Closest real object, upper left.
    if (u>.65 && v>.55 && v<.85) return .50; // A separate object at a similar depth.
    return 3;
  };
  const position=depthAxes({getDepthInMeters:sample});
  closeTo(position.meters,.49);
  assert.ok(position.x<.3 && position.y>.7);
  closeTo(position.z,(1.4-.49)/1.28);
  const moved=depthAxes({getDepthInMeters:(u,v)=>u>.65&&v>.65?.31:NaN});
  assert.ok(moved.x>position.x && moved.y<position.y && moved.z>position.z);
});

test('XR startup uses a user-activated CPU-depth session, real depth values and cleanup on end',async()=>{
  const p=platform(),{input,frames,statuses}=setup(p);let asked=0, callback, ended=0,released=0;
  const session=Object.assign(new EventTarget(),{
    depthUsage:'cpu-optimized',visibilityState:'visible',updateRenderState({baseLayer}){assert.ok(baseLayer.framebuffer);},
    requestReferenceSpace:async()=>({}),requestAnimationFrame(fn){callback=fn;return 1;},cancelAnimationFrame(){callback=null;},
    async end(){ended++;},
  });
  p.env.XRWebGLLayer=class {constructor(){this.framebuffer={};}};
  p.env.navigator.xr={requestSession(type,params){
    asked++;assert.equal(type,'immersive-ar');assert.deepEqual(params.requiredFeatures,['depth-sensing']);
    assert.deepEqual(params.depthSensing.usagePreference,['cpu-optimized']);return Promise.resolve(session);
  }};
  p.env.document.createElement=()=>({getContext:()=>({makeXRCompatible:async()=>{},bindFramebuffer(){},clearColor(){},clear(){},
    getExtension:()=>({loseContext(){released++;}})})});
  const opening=input.start('depth');assert.equal(asked,1);assert.equal(await opening,true);
  const view={};callback(256,{getViewerPose:()=>({views:[view]}),getDepthInformation:v=>{
    assert.equal(v,view);return {getDepthInMeters:()=>.52};
  }});
  closeTo(frames.at(-1).meters,.52);assert.equal(statuses.at(-1).state,'ready');
  p.advance(501);assert.equal(frames.at(-1).active,false);
  callback(900,{getViewerPose:()=>({views:[view]}),getDepthInformation:()=>({getDepthInMeters:()=>.4})});
  assert.equal(frames.at(-1).active,true);
  callback(1120,{getViewerPose:()=>null});assert.equal(frames.at(-1).active,false);
  session.dispatchEvent(event('end'));assert.equal(statuses.at(-1).state,'stopped');assert.equal(ended,0);assert.equal(released,1);assert.equal(p.timerCount,0);
});

test('XR disallows GPU-only depth and closes a session that arrives after user stop',async()=>{
  const p=platform(),{input,statuses}=setup(p);let ended=0;const pending=later();
  p.env.XRWebGLLayer=class {};p.env.navigator.xr={requestSession:()=>pending.promise};
  const session=Object.assign(new EventTarget(),{depthUsage:'gpu-optimized',async end(){ended++;}});
  const first=input.start('depth');input.stop();pending.resolve(session);assert.equal(await first,false);assert.equal(ended,1);
  assert.equal(await input.start('depth'),false);assert.equal(statuses.at(-1).code,'depth-unavailable');assert.equal(ended,2);
});


test('immersive sessions without depth frames end with a depth-specific message',async()=>{
  const p=platform(),{input,statuses}=setup(p);let ended=0;
  const session=Object.assign(new EventTarget(),{
    depthUsage:'cpu-optimized',visibilityState:'visible',updateRenderState(){},
    requestReferenceSpace:async()=>({}),requestAnimationFrame(){return 1;},cancelAnimationFrame(){},
    async end(){ended++;}
  });
  p.env.XRWebGLLayer=class {};
  p.env.navigator.xr={requestSession:async()=>session};
  p.env.document.createElement=()=>({getContext:()=>({makeXRCompatible:async()=>{},getExtension:()=>null})});
  assert.equal(await input.start('depth'),true);
  session.visibilityState='hidden';session.dispatchEvent(event('visibilitychange'));
  p.advance(15000);assert.equal(ended,0);
  session.visibilityState='visible';session.dispatchEvent(event('visibilitychange'));
  p.advance(12500);assert.equal(ended,1);assert.equal(p.timerCount,0);
  assert.equal(statuses.at(-1).code,'depth-unavailable');
});
