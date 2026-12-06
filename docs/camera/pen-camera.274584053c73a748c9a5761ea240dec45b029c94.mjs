import {performanceTimers} from './performance-timers.274584053c73a748c9a5761ea240dec45b029c94.mjs';
import {cameraLanguage,putCameraText} from "./camera-language.274584053c73a748c9a5761ea240dec45b029c94.mjs";
import {createPenTracker, samplePenColor, samplePenOutline, validPenOutline} from "./pen-tracker.274584053c73a748c9a5761ea240dec45b029c94.mjs";
import {mountPenKit} from "./pen-kit.274584053c73a748c9a5761ea240dec45b029c94.mjs";

const preference = "tihulu.handStudio.penCamera.v1";
const strings = {
  off:["Camera off","Kamera kapalı"], starting:["Opening camera…","Kamera açılıyor…"],
  active:["Camera on","Kamera açık"], interrupted:["Camera interrupted. Start it again when ready.","Kamera akışı kesildi. Hazır olduğunda yeniden başlat."],
  unavailable:["Camera requires a browser with camera access on HTTPS or localhost.","Kamera için HTTPS veya localhost üzerinden kamera erişimini destekleyen bir tarayıcı aç."],
  denied:["Camera access was denied. Allow camera access and try again.","Kamera izni verilmedi. Kamera erişimine izin verip tekrar dene."],
  noCamera:["No camera found. Connect a camera and try again.","Kamera bulunamadı. Kamerayı bağlayıp yeniden dene."],
  failed:["Could not read the camera. Check the selected camera and try again.","Kameradan görüntü alınamadı. Seçili kamerayı kontrol edip yeniden dene."],
  weak:["Tap the center of the barrel or cap.","Gövdenin veya kapağın ortasına dokun."],
  waiting:["Move a pen into view. If no numbered cursor appears, choose Sample pen 1 or 2 and tap the shaft.","Kalemi görüntüde hareket ettir. Numaralı imleç çıkmazsa 1. veya 2. kalemi örneklemeyi seçip gövdeye dokun."], one:["Tracking one pen","Bir kalem izleniyor"], two:["Tracking two pens","İki kalem izleniyor"],
  editing:["Editing kit · waiting for a pen","Set düzenleniyor · kalem bekleniyor"],
  editingOne:["Tracking one pen · editing is silent","Bir kalem izleniyor · düzenleme sessiz"],
  editingTwo:["Tracking two pens · editing is silent","İki kalem izleniyor · düzenleme sessiz"],
};
const get = id => document.getElementById(id);
function cleanRGB(value) {
  return Array.isArray(value) && value.length===3 && value.every(n=>Number.isInteger(n) && n>=0 && n<=255) ? [...value] : null;
}
export function mountPenCamera({activateSound,hit,release,onChange}) {
  const video=get("penVideo"), mode=get("penTrackMode"), sensitivity=get("penSensitivity"), facing=get("penFacing");
  const tipEnd=get("penTipEnd");
  const startButton=get("startPenCamera"), stopButton=get("stopPenCamera");
  let saved={};
  try {saved=JSON.parse(localStorage.getItem(preference)) || {};} catch {}
  mode.value=saved.mode==="color" ? "color" : "shape";
  sensitivity.value=["soft","normal","firm"].includes(saved.sensitivity) ? saved.sensitivity : "normal";
  facing.value=saved.facing==="environment" ? "environment" : "user";
  const ends={};
  for(const dir of ["user","environment"])ends[dir]=["upper","lower"].includes(saved.ends?.[dir])?saved.ends[dir]:"auto";
  tipEnd.value=ends[facing.value];
  const anchors={};
  for(const dir of ["user","environment"]) anchors[dir]=[0,1].map(i=>{
    const p=saved.anchors?.[dir]?.[i];
    return p && [p.x,p.y].every(n=>Number.isFinite(n) && n>=0 && n<=1) ? {x:p.x,y:p.y} : null;
  });
  const profiles={};
  for(const dir of ["user","environment"]) profiles[dir]=[0,1].map(i=>cleanRGB(saved.colors?.[dir]?.[i]));
  const outlines={};
  for(const dir of ["user","environment"])outlines[dir]=[0,1].map(i=>{
    const model=saved.outlines?.[dir]?.[i];
    return validPenOutline(model) ? model : null;
  });
  function persist() {
    try {localStorage.setItem(preference,JSON.stringify({mode:mode.value,sensitivity:sensitivity.value,facing:facing.value,colors:profiles,anchors,outlines,ends}));} catch {}
  }
  let run=null, cameraText="off", info="";
  const tracker=createPenTracker();
  const canvas=document.createElement("canvas");
  let context=null;
  const kit=mountPenKit({onStrike:(sound,velocity)=>hit(sound,velocity,"kit"),onChange:resetTracking,onSample:sample});
  function message(id,key) {
    const text=key ? strings[key][cameraLanguage==="tr"?1:0] : "";
    if(get(id).textContent!==text) get(id).textContent=text;
  }
  function tracking(key) {info=key;message("penTrackingStatus",key);}
  function resetTracking() {
    tracker.reset();
    if(mode.value==="color")anchors[facing.value].forEach((p,i)=>tracker.anchor(i,p));
    // mountPenKit may make its first layout before returning its interface.
    if (run) {kit.clearTips();tracking(kit.editing?"editing":"waiting");}
  }
  function settings() {
    tracker.configure({mode:mode.value,tipEnd:tipEnd.value,sensitivity:sensitivity.value,colors:profiles[facing.value],outlines:outlines[facing.value]});
    [get("sampleLeft"),get("sampleRight")].forEach((el,i)=>{
      const color=profiles[facing.value][i];
      el.dataset.sampled=String(Boolean(color));
      el.dataset.method=color ? (outlines[facing.value][i] ? "outline" : "color") : "";
      const label=get("penSampleMethod"+i);
      label.hidden=!color;
      putCameraText(label,color ? (outlines[facing.value][i] ? "Outline saved" : "Color saved") : "");
      if(color)el.style.setProperty("--pen-swatch","rgb("+color.join(",")+")");else el.style.removeProperty("--pen-swatch");
    });
    get("penClearColors").hidden=!profiles[facing.value].some(Boolean);
    resetTracking();kit.setCameraActive(Boolean(run?.ratio));persist();
  }
  function sample(index,point,pixels,barrel=null) {
    if(!pixels || !run || (index!==0 && index!==1)) return false;
    let rgb=barrel ? null : samplePenColor(pixels,point.x,point.y);
    const outline=rgb ? null : samplePenOutline(pixels,point,barrel);
    rgb??=outline?.rgb;
    if(!rgb){tracking("weak");return false;}
    profiles[facing.value][index]=cleanRGB(rgb);anchors[facing.value][index]={x:point.x,y:point.y};mode.value="color";
    outlines[facing.value][index]=outline;
    settings();return outline ? "outline" : "color";
  }
  function show(key) {
    cameraText=key;message("penCameraStatus",key);
    startButton.disabled=Boolean(run);stopButton.disabled=!run;
    kit.setCameraActive(Boolean(run?.ratio));
    onChange();
  }
  get("penClearColors").addEventListener("click",()=>{
    kit.cancelSampling();profiles[facing.value]=[null,null];outlines[facing.value]=[null,null];anchors[facing.value]=[null,null];settings();
  });
  function stop(key="off") {
    const old=run;run=null;
    if(old){
      performanceTimers.clearInterval(old.watch);
      if(old.frame!==null){
        if(old.videoCallback) video.cancelVideoFrameCallback?.(old.frame); else cancelAnimationFrame(old.frame);
      }
      for(const track of old.stream?.getTracks() || []) track.stop();
      video.pause();video.srcObject=null;
    }
    tracker.reset();kit.clearTips();tracking("");release("pen");show(key);
  }
  function frame(s,now,mediaTime) {
    if(run!==s || s.stream?.getVideoTracks()[0]?.muted || video.readyState<2 || !video.videoWidth || !video.videoHeight) return;
    if(!Number.isFinite(mediaTime) || mediaTime===s.mediaTime)return;
    if(now-s.lastDraw>230 || mediaTime<s.mediaTime)resetTracking();
    s.lastDraw=now;s.mediaTime=mediaTime;s.stale=false;
    const ratio=video.videoWidth/video.videoHeight,scale=Math.min(1,240/Math.max(video.videoWidth,video.videoHeight));
    const width=Math.max(1,Math.round(video.videoWidth*scale)),height=Math.max(1,Math.round(video.videoHeight*scale));
    if(canvas.width!==width || canvas.height!==height || s.ratio!==ratio){
      canvas.width=width;canvas.height=height;s.ratio=ratio;
      kit.setAspect(ratio);kit.cancelSampling();resetTracking();
      // Sampling coordinates and the frozen frame now share the preview geometry.
      kit.setCameraActive(true);
    }
    if(kit.sampling!==null)return;
    context??=canvas.getContext("2d",{willReadFrequently:true});
    context.drawImage(video,0,0,width,height);
    const pixels=context.getImageData(0,0,width,height);
    const playing=!kit.editing && kit.sampling==null;
    const result=tracker.update(pixels,now,playing ? kit.zones : []);
    kit.renderTips(result.pens,now);
    const count=result.pens.filter(Boolean).length;
    if(kit.editing) tracking(count===2?"editingTwo":count===1?"editingOne":"editing"); else {
      tracking(count===2?"two":count===1?"one":"waiting");
      for(const event of playing ? result.hits : []) {
        const sound=kit.soundFor(event.zoneId);
        if(sound && hit(sound,event.velocity,"pen")) kit.flash(event.zoneId);
      }
    }
  }
  function next(s) {
    if(run!==s)return;
    const callback=(now,meta)=>{
      if(run!==s)return;
      try {frame(s,now,meta?.mediaTime??video.currentTime);next(s);}
      catch {stop("failed");}
    };
    s.frame=s.videoCallback?video.requestVideoFrameCallback(callback):requestAnimationFrame(callback);
  }
  async function start() {
    if(run || document.hidden)return;
    if(!window.isSecureContext || !navigator.mediaDevices?.getUserMedia){show("unavailable");return;}
    const session={stream:null,frame:null,watch:null,lastDraw:-Infinity,mediaTime:-1,stale:false,
      videoCallback:typeof video.requestVideoFrameCallback==="function"};
    run=session;show("starting");
    try {
      // Both permission-sensitive operations start in the original click.
      void activateSound();
      const stream=await navigator.mediaDevices.getUserMedia({audio:false,video:{
        facingMode:{ideal:facing.value},width:{ideal:640},height:{ideal:480},frameRate:{ideal:60,max:60}}});
      if(run!==session){for(const t of stream.getTracks())t.stop();return;}
      session.stream=stream;
      const track=stream.getVideoTracks()[0];
      if(!track)throw Error();
      track.addEventListener("ended",()=>{if(run===session)stop("interrupted");});
      track.addEventListener("mute",()=>{if(run===session){kit.cancelSampling();resetTracking();tracking("waiting");}});
      video.srcObject=stream;await video.play();
      if(run!==session)return;
      show("active");next(session);
      session.watch=performanceTimers.setInterval(()=>{
        const decoded=video.getVideoPlaybackQuality?.().totalVideoFrames ?? video.webkitDecodedFrameCount;
        if (document.hidden && Number.isFinite(decoded) && decoded>session.decoded && run===session) {
          try { frame(session,performance.now(),video.currentTime); } catch {stop("failed");return;}
        }
        session.decoded=decoded;
        if(run!==session || session.stale || performance.now()-session.lastDraw<260)return;
        tracker.reset();kit.clearTips();tracking("waiting");session.stale=true;
      },45);
    } catch(error) {
      if(run===session)stop(error.name==="NotAllowedError"?"denied":error.name==="NotFoundError"?"noCamera":"failed");
    }
  }
  mode.addEventListener("change",settings);sensitivity.addEventListener("change",settings);
  tipEnd.addEventListener("change",()=>{ends[facing.value]=tipEnd.value;settings();});
  facing.addEventListener("change",()=>{const restart=Boolean(run);stop();tipEnd.value=ends[facing.value];settings();if(restart)void start();});
  startButton.addEventListener("click",()=>void start());stopButton.addEventListener("click",()=>stop());
  window.addEventListener("orientationchange",()=>{kit.cancelSampling();resetTracking();});
  window.addEventListener("tihulu-camera-language",()=>{message("penCameraStatus",cameraText);message("penTrackingStatus",info);});
  settings();show("off");
  return {stop,get active(){return Boolean(run);}};
}
