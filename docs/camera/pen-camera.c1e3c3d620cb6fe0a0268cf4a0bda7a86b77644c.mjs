import {cameraLanguage} from "./camera-language.c1e3c3d620cb6fe0a0268cf4a0bda7a86b77644c.mjs";
import {createPenTracker, samplePenColor} from "./pen-tracker.c1e3c3d620cb6fe0a0268cf4a0bda7a86b77644c.mjs";
import {mountPenKit} from "./pen-kit.c1e3c3d620cb6fe0a0268cf4a0bda7a86b77644c.mjs";

const preference = "tihulu.handStudio.penCamera.v1";
const strings = {
  off:["Camera off","Kamera kapalı"], starting:["Opening camera…","Kamera açılıyor…"],
  active:["Camera on","Kamera açık"], interrupted:["Camera interrupted. Start it again when ready.","Kamera akışı kesildi. Hazır olduğunda yeniden başlat."],
  unavailable:["Camera requires a browser with camera access on HTTPS or localhost.","Kamera için HTTPS veya localhost üzerinden kamera erişimini destekleyen bir tarayıcı aç."],
  denied:["Camera access was denied. Allow camera access and try again.","Kamera izni verilmedi. Kamera erişimine izin verip tekrar dene."],
  noCamera:["No camera found. Connect a camera and try again.","Kamera bulunamadı. Kamerayı bağlayıp yeniden dene."],
  failed:["Could not read the camera. Check the selected camera and try again.","Kameradan görüntü alınamadı. Seçili kamerayı kontrol edip yeniden dene."],
  colors:["Sample the coloured tip of each pen in the preview.","Önizlemede her kalemin renkli ucundan örnek al."],
  weak:["Choose the centre of a saturated colour patch on a pen tip.","Kalemin ucundaki belirgin renkli bölgenin ortasını seç."],
  waiting:["Waiting for pens","Kalemler bekleniyor"], one:["Tracking one pen","Bir kalem izleniyor"], two:["Tracking two pens","İki kalem izleniyor"],
  editing:["Editing kit · strikes paused","Set düzenleniyor · vuruşlar duraklatıldı"],
};
const get = id => document.getElementById(id);
function cleanRGB(value) {
  return Array.isArray(value) && value.length===3 && value.every(n=>Number.isInteger(n) && n>=0 && n<=255) ? [...value] : null;
}
export function mountPenCamera({activateSound,hit,release,onChange}) {
  const video=get("penVideo"), mode=get("penTrackMode"), sensitivity=get("penSensitivity"), facing=get("penFacing");
  const startButton=get("startPenCamera"), stopButton=get("stopPenCamera");
  let saved={};
  try {saved=JSON.parse(localStorage.getItem(preference)) || {};} catch {}
  mode.value=saved.mode==="color" ? "color" : "shape";
  sensitivity.value=["soft","normal","firm"].includes(saved.sensitivity) ? saved.sensitivity : "normal";
  facing.value=saved.facing==="environment" ? "environment" : "user";
  const profiles={};
  for(const dir of ["user","environment"]) profiles[dir]=[0,1].map(i=>cleanRGB(saved.colors?.[dir]?.[i]));
  function persist() {
    try {localStorage.setItem(preference,JSON.stringify({mode:mode.value,sensitivity:sensitivity.value,facing:facing.value,colors:profiles}));} catch {}
  }
  let run=null, cameraText="off", info="", lastPixels=null;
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
    // Keep the latest frame for the sample click which also resets strike history.
    // mountPenKit may make its first layout before returning its interface.
    if (run) {kit.clearTips();tracking(kit.editing?"editing":"waiting");}
  }
  function settings() {
    tracker.configure({mode:mode.value,sensitivity:sensitivity.value,colors:profiles[facing.value]});
    [get("sampleLeft"),get("sampleRight")].forEach((el,i)=>{
      const color=profiles[facing.value][i];
      el.dataset.sampled=String(Boolean(color));
      if(color)el.style.setProperty("--pen-swatch","rgb("+color.join(",")+")");else el.style.removeProperty("--pen-swatch");
    });
    resetTracking();kit.setCameraActive(Boolean(run?.stream));persist();
  }
  function sample(index,point) {
    if(!lastPixels || !run || (index!==0 && index!==1)) return false;
    const rgb=samplePenColor(lastPixels,point.x,point.y);
    if(!rgb){tracking("weak");return false;}
    profiles[facing.value][index]=cleanRGB(rgb);
    settings();return true;
  }
  function show(key) {
    cameraText=key;message("penCameraStatus",key);
    startButton.disabled=Boolean(run);stopButton.disabled=!run;
    kit.setCameraActive(Boolean(run?.stream));
    onChange();
  }
  function stop(key="off") {
    const old=run;run=null;
    if(old){
      clearInterval(old.watch);
      if(old.frame!==null){
        if(old.videoCallback) video.cancelVideoFrameCallback?.(old.frame); else cancelAnimationFrame(old.frame);
      }
      for(const track of old.stream?.getTracks() || []) track.stop();
      video.pause();video.srcObject=null;
    }
    lastPixels=null;tracker.reset();kit.clearTips();tracking("");release("pen");show(key);
  }
  function frame(s,now,mediaTime) {
    if(run!==s || document.hidden || s.stream?.getVideoTracks()[0]?.muted || video.readyState<2 || !video.videoWidth || !video.videoHeight) return;
    if(!Number.isFinite(mediaTime) || mediaTime===s.mediaTime || now-s.lastDraw<25)return;
    if(now-s.lastDraw>230 || mediaTime<s.mediaTime){tracker.reset();kit.clearTips();}
    s.lastDraw=now;s.mediaTime=mediaTime;s.stale=false;
    const ratio=video.videoWidth/video.videoHeight,scale=Math.min(1,240/Math.max(video.videoWidth,video.videoHeight));
    const width=Math.max(1,Math.round(video.videoWidth*scale)),height=Math.max(1,Math.round(video.videoHeight*scale));
    if(canvas.width!==width || canvas.height!==height || s.ratio!==ratio){
      canvas.width=width;canvas.height=height;s.ratio=ratio;kit.setAspect(ratio);tracker.reset();
    }
    context??=canvas.getContext("2d",{willReadFrequently:true});
    context.drawImage(video,0,0,width,height);
    lastPixels=context.getImageData(0,0,width,height);
    if(mode.value==="color" && profiles[facing.value].every(c=>!c)) {tracking("colors");return;}
    const playing=!kit.editing && kit.sampling==null;
    const result=tracker.update(lastPixels,now,playing ? kit.zones : []);
    kit.renderTips(result.pens,now);
    if(kit.editing) tracking("editing"); else {
      const count=result.pens.filter(Boolean).length;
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
        facingMode:{ideal:facing.value},width:{ideal:640},height:{ideal:480},frameRate:{ideal:30,max:60}}});
      if(run!==session || document.hidden){for(const t of stream.getTracks())t.stop();if(run===session)stop();return;}
      session.stream=stream;
      const track=stream.getVideoTracks()[0];
      if(!track)throw Error();
      track.addEventListener("ended",()=>{if(run===session)stop("interrupted");});
      track.addEventListener("mute",()=>{if(run===session){tracker.reset();lastPixels=null;kit.clearTips();tracking("waiting");}});
      video.srcObject=stream;await video.play();
      if(run!==session)return;
      show("active");next(session);
      session.watch=setInterval(()=>{
        if(run!==session || session.stale || performance.now()-session.lastDraw<260)return;
        tracker.reset();kit.clearTips();lastPixels=null;tracking("waiting");session.stale=true;
      },160);
    } catch(error) {
      if(run===session)stop(error.name==="NotAllowedError"?"denied":error.name==="NotFoundError"?"noCamera":"failed");
    }
  }
  mode.addEventListener("change",settings);sensitivity.addEventListener("change",settings);
  facing.addEventListener("change",()=>{const restart=Boolean(run);stop();settings();if(restart)void start();});
  startButton.addEventListener("click",()=>void start());stopButton.addEventListener("click",()=>stop());
  window.addEventListener("orientationchange",resetTracking);
  window.addEventListener("tihulu-camera-language",()=>{message("penCameraStatus",cameraText);message("penTrackingStatus",info);});
  settings();show("off");
  return {stop,get active(){return Boolean(run);}};
}
