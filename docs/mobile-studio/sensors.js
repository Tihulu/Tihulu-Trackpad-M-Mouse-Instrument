import {performanceTimers} from './performance-timers.mjs';
// SPDX-License-Identifier: AGPL-3.0-or-later
// Each permission request belongs to one explicit performance session.
const unit = n => Math.max(0, Math.min(1, n));
const centered = () => ({x:0.5, y:0.5, z:0.5});
const radians = Math.PI / 180;

function product([a,b,c,d], [e,f,g,h]) {
  return [
    a*e-b*f-c*g-d*h, a*f+b*e+c*h-d*g,
    a*g-b*h+c*e+d*f, a*h+b*g-c*f+d*e,
  ];
}

export function orientationQuaternion({alpha, beta, gamma}) {
  if (!Number.isFinite(beta) || !Number.isFinite(gamma)) return null;
  const half = radians / 2;
  const a = (Number.isFinite(alpha) ? alpha : 0) * half;
  const b = beta * half, g = gamma * half;
  // DeviceOrientation uses intrinsic Z-X-Y rotations in degrees.
  return product(product([Math.cos(a),0,0,Math.sin(a)], [Math.cos(b),Math.sin(b),0,0]),
    [Math.cos(g),0,Math.sin(g),0]);
}

export function tiltAxes(reference, current, screenAngle = 0) {
  const [w,x,y,z] = reference;
  const [q,i,j,k] = product([w,-x,-y,-z],current);
  const norm = Math.hypot(i,j,k);
  if (norm < 1e-7) return centered();
  const scale = 2 * Math.atan2(norm, Math.abs(q)) / norm * (q < 0 ? -1 : 1);
  const angle = screenAngle * radians, cos = Math.cos(angle), sin = Math.sin(angle);
  const range = 90 * radians;
  return {
    x:unit(0.5 + scale * (j*cos - i*sin) / range),
    y:unit(0.5 + scale * (i*cos + j*sin) / range),
    z:unit(0.5 + scale*k / (150*radians)),
  };
}

export function cameraAxes(points, {mirror = true, aspect = 1} = {}) {
  if (!points || points.length !== 21) return null;
  const palm = [points[0],points[5],points[9],points[13],points[17]];
  if (palm.some(p => !Number.isFinite(p?.x) || !Number.isFinite(p?.y))) return null;
  const mean = key => palm.reduce((sum,p) => sum+p[key],0)/palm.length;
  const span = (a,b) => Math.hypot((a.x-b.x)*aspect, a.y-b.y);
  const size = Math.max(span(palm[0],palm[2]),span(palm[1],palm[4]));
  if (size < 0.008) return null;
  return {
    x:unit(mirror ? 1-mean('x') : mean('x')),
    y:unit(1-mean('y')),
    // Apparent palm span is an expressive relative control, not a measured distance.
    z:unit((size-0.055)/0.39),
  };
}

// Sample a single connected surface. Two hands at similar depths should not
// put the D-Beam cursor in the empty space between them.
export function depthAxes(depth) {
  if (!depth || typeof depth.getDepthInMeters !== 'function') return null;
  const side = 9, margin = 0.1, span = 1 - 2 * margin;
  const grid = Array.from({length:side}, () => Array(side));
  const hits = [];
  for (let row = 0; row < side; row++) {
    for (let col = 0; col < side; col++) {
      const u = margin + span * col / (side - 1), v = margin + span * row / (side - 1);
      const distance = depth.getDepthInMeters(u,v);
      if (Number.isFinite(distance) && distance >= 0.12 && distance <= 1.4) {
        const point = {distance,row,col};
        grid[row][col] = point;
        hits.push(point);
      }
    }
  }
  hits.sort((a,b) => a.distance - b.distance);
  for (const seed of hits) {
    const surface = new Set([seed]);
    for (const point of surface) {
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const neighbor = grid[point.row+dy]?.[point.col+dx];
          if (neighbor && Math.abs(neighbor.distance - seed.distance) <= .09) surface.add(neighbor);
        }
      }
    }
    if (surface.size < 2) continue;
    let rows = 0, cols = 0, sumMeters = 0;
    for (const point of surface) {
      rows += point.row; cols += point.col; sumMeters += point.distance;
    }
    const meters = sumMeters / surface.size;
    return {x:cols / (surface.size * (side-1)), y:1 - rows / (surface.size * (side-1)),
      z:unit((1.4-meters)/1.28), meters};
  }
  return null;
}

async function loadSharedTracker(signal) {
  const directory = new URL('../camera/',import.meta.url);
  const response = await fetch(new URL('source.json',directory),{signal, credentials:'same-origin'});
  if (!response.ok) throw new Error('tracker-unavailable');
  const manifest = await response.json();
  const revision = manifest.sourceRevision;
  const name = manifest.versionedAssets?.['standalone-tracker.mjs'];
  if (!/^[a-f0-9]{40}$/.test(revision) || name !== 'standalone-tracker.' + revision + '.mjs') {
    throw new Error('tracker-unavailable');
  }
  const tracker = await import(new URL(name,directory).href);
  return tracker.loadPlayerTracker({numHands:1,signal});
}

export class SensorInput {
  constructor({onFrame=()=>{}, onStatus=()=>{}, video=null, overlayRoot=null,
    env=globalThis, loadTracker=loadSharedTracker} = {}) {
    this.env = env;
    this.video = video;
    this.overlayRoot = overlayRoot;
    this.loadTracker = loadTracker;
    this.onFrame = onFrame;
    this.onStatus = onStatus;
    this.run = null;
    this.closingDepth = null;
  }

  capabilities() {
    const env = this.env;
    const secure = env.isSecureContext !== false;
    return {secure, motion:secure && Boolean(env.DeviceOrientationEvent || 'ondeviceorientation' in env),
      camera:secure && Boolean(env.navigator?.mediaDevices?.getUserMedia),
      // Hardware/UA capability can only be confirmed when the immersive session is granted.
      depth:secure && Boolean(env.navigator?.xr?.requestSession && env.XRWebGLLayer)};
  }

  async start(source, {facingMode='user'} = {}) {
    this.stop();
    const run = {source, abort:new AbortController(), disposers:[], phase:'starting',
      raw:null, offset:{x:0,y:0,z:0}, smooth:null, reference:null, current:null, active:false};
    this.run = run;
    this.onStatus({source,state:'starting',code:'starting'});
    const caps = this.capabilities();
    if (!caps.secure || !['camera','motion','depth'].includes(source) || !caps[source]) {
      const unavailable = source === 'depth' ? 'depth-unavailable' : 'unsupported';
      this.finish(run,caps.secure ? unavailable : 'insecure');
      return false;
    }
    run.listen = (target, event, fn) => {
      target?.addEventListener?.(event,fn);
      run.disposers.push(() => target?.removeEventListener?.(event,fn));
    };
    run.listen(this.env,'pagehide',()=>this.finish(run,'interrupted'));
    run.listen(this.env.document,'freeze',()=>this.finish(run,'interrupted'));
    try {
      if (source === 'motion') await this.startMotion(run);
      if (source === 'camera') await this.startCamera(run,facingMode);
      if (source === 'depth') await this.startDepth(run);
      return this.run === run;
    } catch (error) {
      if (this.run !== run) return false;
      const denied = ['NotAllowedError','SecurityError'].includes(error?.name);
      const code = denied ? 'denied' : error?.message === 'tracker-unavailable' ? 'tracker-unavailable' :
        source === 'depth' ? 'depth-unavailable' : source === 'camera' ? 'camera-unavailable' : 'no-sensor-data';
      this.finish(run,code);
      return false;
    }
  }

  ready(run) {
    if (this.run !== run || run.phase === 'ready') return;
    run.phase = 'ready';
    this.onStatus({source:run.source,state:'ready',code:'ready'});
  }

  emit(run, raw, immediate=false) {
    if (this.run !== run) return;
    if (!raw) {
      if (run.active) this.onFrame({source:run.source,active:false,...centered()});
      run.raw = null;
      run.active = false;
      run.smooth = null;
      return;
    }
    run.raw = raw;
    const axes = {};
    for (const axis of ['x','y','z']) {
      const target = unit(raw[axis]+run.offset[axis]);
      axes[axis] = !run.smooth || immediate ? target : run.smooth[axis] + (target-run.smooth[axis])*0.52;
    }
    run.smooth = axes;
    run.active = true;
    const frame={source:run.source,active:true,...axes};
    if(run.source==='camera') frame.palm={x:raw.x,y:raw.y};
    if(Number.isFinite(raw.meters)) frame.meters=raw.meters;
    this.onFrame(frame);
  }

  calibrate() {
    const run = this.run;
    if (!run?.active || !run.raw) return false;
    if (run.source === 'motion') {
      run.reference = run.current;
      this.emit(run,centered(),true);
    } else {
      for (const axis of ['x','y','z']) run.offset[axis] = 0.5-run.raw[axis];
      this.emit(run,run.raw,true);
    }
    return true;
  }

  stop() { if (this.run) this.finish(this.run); }

  finish(run, error) {
    if (this.run !== run) return;
    this.emit(run,null);
    this.run = null;
    run.abort.abort();
    for (const dispose of run.disposers.reverse()) {
      try { dispose(); } catch { /* Another track/session lifecycle event may have released this resource. */ }
    }
    this.onStatus({source:run.source,state:error?'error':'stopped',code:error||'stopped'});
  }

  async startMotion(run) {
    const env = this.env;
    if (typeof env.DeviceOrientationEvent?.requestPermission === 'function') {
      if (await env.DeviceOrientationEvent.requestPermission() !== 'granted') {
        throw new DOMException('Motion permission denied','NotAllowedError');
      }
    }
    if (this.run !== run) return;
    const timeout = env.setTimeout(()=>{ if (!run.reference) this.finish(run,'no-sensor-data'); },4200);
    run.disposers.push(()=>env.clearTimeout(timeout));
    let lastSample=-Infinity;
    const timers=env===globalThis ? performanceTimers : env;
    const monitor=timers.setInterval(()=>{
      if (env.document.hidden && run.active && env.performance.now()-lastSample>500) this.emit(run,null);
    },150);
    run.disposers.push(()=>timers.clearInterval(monitor));
    const reorient = () => { run.reference=null; this.emit(run,null); };
    if (env.screen?.orientation) run.listen(env.screen.orientation,'change',reorient);
    else run.listen(env,'orientationchange',reorient);
    run.listen(env,'deviceorientation',event=>{
      const q = orientationQuaternion(event);
      if (!q || this.run !== run) return;
      lastSample=env.performance.now();
      run.current = q;
      run.reference ||= q;
      this.ready(run);
      const angle = env.screen?.orientation?.angle ?? env.orientation ?? 0;
      this.emit(run,tiltAxes(run.reference,q,angle));
    });
  }

  async startCamera(run,facingMode) {
    const env = this.env;
    // Some phones reserve the camera until an immersive AR session has ended.
    if (this.closingDepth) {
      await this.closingDepth;
      if (this.run !== run) return;
    }
    const facing = facingMode === 'environment' ? 'environment' : 'user';
    const stream = await env.navigator.mediaDevices.getUserMedia({audio:false,video:{
      facingMode:{ideal:facing},width:{ideal:640},height:{ideal:480},frameRate:{ideal:20,max:30},
    }});
    const stopTracks = () => stream.getTracks().forEach(track=>track.stop());
    if (this.run !== run) { stopTracks(); return; }
    run.disposers.push(stopTracks);
    const video = this.video || env.document.createElement('video');
    for (const property of ['muted','playsInline','autoplay']) video[property]=true;
    video.setAttribute('playsinline','');
    video.srcObject=stream;
    run.disposers.push(()=>{
      video.pause();
      if (video.srcObject === stream) video.srcObject=null;
      delete video.dataset.mirrored;
    });
    const track = stream.getVideoTracks()[0];
    run.listen(track,'ended',()=>this.finish(run,'interrupted'));
    let cameraGeneration=0;
    run.listen(track,'mute',()=>{ cameraGeneration++; this.emit(run,null); });
    const mirrored = (track?.getSettings?.().facingMode || facing) === 'user';
    video.dataset.mirrored=String(mirrored);
    await video.play();
    if (this.run !== run) return;
    let tracker;
    try { tracker = await this.loadTracker(run.abort.signal); }
    catch { throw new Error('tracker-unavailable'); }
    if (this.run !== run) { tracker.close(); return; }
    run.disposers.push(()=>tracker.close());
    let raf=null, lastScan=-Infinity, videoTime=-1, lastGood=-Infinity;
    const now = () => env.performance.now();
    let decoded, busy=false;
    const timers=env===globalThis ? performanceTimers : env;
    const gateWatch = timers.setInterval(()=>{
      const count=video.getVideoPlaybackQuality?.().totalVideoFrames ?? video.webkitDecodedFrameCount;
      if (env.document.hidden && Number.isFinite(count) && count>decoded) void scan(now(),true);
      decoded=count;
      if (run.active && now()-lastGood>280) this.emit(run,null);
    },80);
    run.disposers.push(()=>{timers.clearInterval(gateWatch);if (raf!==null) env.cancelAnimationFrame(raf);});
    const scan = async (time, fromWatch=false) => {
      if (this.run !== run) return;
      if (!busy && !track?.muted && video.readyState >= 2 && video.videoWidth > 0 &&
          time-lastScan>=58 && video.currentTime!==videoTime) {
        lastScan=time; videoTime=video.currentTime; busy=true;
        try {
          const generation = cameraGeneration;
          const result = await tracker.detect(video, time);
          if (this.run !== run) return;
          const raw = generation === cameraGeneration && !track?.muted &&
            cameraAxes(result?.landmarks?.[0],{mirror:mirrored,aspect:video.videoWidth/video.videoHeight});
          // A stalled inference response must not sound a note using an old hand position.
          if (raw && now()-time<280) { lastGood=now(); this.emit(run,raw); }
        } catch { if(this.run === run) this.finish(run,'tracker-unavailable'); return; }
        finally {busy=false;}
      }
      if (!fromWatch && this.run === run) raf=env.requestAnimationFrame(scan);
    };
    this.ready(run);
    raf=env.requestAnimationFrame(scan);
  }

  async closeDepth(session) {
    const closing = session.end().catch(()=>{});
    this.closingDepth = closing;
    await closing;
    if (this.closingDepth === closing) this.closingDepth = null;
  }

  async startDepth(run) {
    const env=this.env;
    const overlay=this.overlayRoot || env.document.body;
    // Request directly from the user's tap; permission can expire across an awaited probe.
    const session=await env.navigator.xr.requestSession('immersive-ar',{
      requiredFeatures:['depth-sensing'],optionalFeatures:['dom-overlay'],
      depthSensing:{usagePreference:['cpu-optimized'],dataFormatPreference:['luminance-alpha','float32']},
      domOverlay:{root:overlay},
    });
    if (this.run !== run) { await this.closeDepth(session); return; }
    let sessionEnded=false;
    run.disposers.push(()=>{
      if (!sessionEnded) void this.closeDepth(session);
    });
    run.listen(session,'end',()=>{
      sessionEnded=true;
      this.finish(run);
    });
    const now=()=>env.performance.now();
    let lastDepth=now(), lastFrame=now();
    run.listen(session,'visibilitychange',()=>{
      lastDepth=lastFrame=now();
      if (session.visibilityState!=='visible') this.emit(run,null);
    });
    if (session.depthUsage !== 'cpu-optimized') throw new Error('depth-unavailable');
    const canvas=env.document.createElement('canvas');
    const gl=canvas.getContext('webgl',{alpha:true,antialias:false,xrCompatible:true});
    if (!gl) throw new Error('depth-unavailable');
    run.listen(canvas,'webglcontextlost',()=>this.finish(run,'depth-unavailable'));
    run.disposers.push(()=>gl.getExtension('WEBGL_lose_context')?.loseContext());
    await gl.makeXRCompatible();
    if (this.run !== run) return;
    const layer=new env.XRWebGLLayer(session,gl);
    session.updateRenderState({baseLayer:layer});
    const space=await session.requestReferenceSpace('viewer');
    if (this.run !== run) return;
    let id=null, lastGood=-Infinity, lastRead=-Infinity;
    // An interrupted XR compositor can stop frame delivery while the session still
    // reports visible. Release any note first, then end a persistently stalled session.
    const watch=env.setInterval(()=>{
      if (session.visibilityState!=='visible') return;
      if (now()-lastFrame>360) this.emit(run,null);
      if (now()-lastDepth>12000) this.finish(run,'depth-unavailable');
    },160);
    run.disposers.push(()=>env.clearInterval(watch));
    const render=(time,frame)=>{
      if (this.run!==run) return;
      lastFrame=now();
      try {
        gl.bindFramebuffer(gl.FRAMEBUFFER,layer.framebuffer);
        gl.clearColor(0,0,0,0);
        gl.clear(gl.COLOR_BUFFER_BIT);
        if (session.visibilityState==='visible' && time-lastRead>30) {
          lastRead=time;
          const view=frame.getViewerPose(space)?.views[0];
          const info=view && frame.getDepthInformation(view);
          if (info) { lastDepth=now(); this.ready(run); }
          const raw=depthAxes(info);
          if (raw) { lastGood=time; this.emit(run,raw); }
          else if (time-lastGood>180) this.emit(run,null);
        }
      } catch { this.finish(run,'depth-unavailable'); return; }
      id=session.requestAnimationFrame(render);
    };
    run.disposers.push(()=>{ if (id!==null) session.cancelAnimationFrame(id); });
    id=session.requestAnimationFrame(render);
  }
}
