import {performanceTimers} from './performance-timers.e85cb240e5adbb5e7cef636b3401a967005843f5.mjs';
import {cameraLanguage,putCameraText} from "./camera-language.e85cb240e5adbb5e7cef636b3401a967005843f5.mjs";
import {createPenTracker, penReacquireGapMs, samplePenColor, samplePenOutline, validPenOutline, samplePenFocus, validPenFocus} from "./pen-tracker.e85cb240e5adbb5e7cef636b3401a967005843f5.mjs";
import {sampleShaftReference,validShaftReference} from "./pen-shaft-vision.e85cb240e5adbb5e7cef636b3401a967005843f5.mjs";
import {mountPenKit} from "./pen-kit.e85cb240e5adbb5e7cef636b3401a967005843f5.mjs";

const preference = "tihulu.handStudio.penCamera.v1";
const strings = {
  off:["Camera off","Kamera kapalı"], starting:["Opening camera…","Kamera açılıyor…"],
  active:["Camera on","Kamera açık"], interrupted:["Camera interrupted. Start it again when ready.","Kamera akışı kesildi. Hazır olduğunda yeniden başlat."],
  unavailable:["Camera requires a browser with camera access on HTTPS or localhost.","Kamera için HTTPS veya localhost üzerinden kamera erişimini destekleyen bir tarayıcı aç."],
  denied:["Camera access was denied. Allow camera access and try again.","Kamera izni verilmedi. Kamera erişimine izin verip tekrar dene."],
  noCamera:["No camera found. Connect a camera and try again.","Kamera bulunamadı. Kamerayı bağlayıp yeniden dene."],
  failed:["Could not read the camera. Check the selected camera and try again.","Kameradan görüntü alınamadı. Seçili kamerayı kontrol edip yeniden dene."],
  weak:["Tap the center of the barrel or cap.","Gövdenin veya kapağın ortasına dokun."],
  waiting:["No live tip yet. Hold the shafts in view, then choose Mark both pens.","Henüz canlı uç yok. Kalemlerin gövdesini görüntüde tutup İki kalemi işaretle’ye bas."], one:["Tracking one pen","Bir kalem izleniyor"], two:["Tracking two pens","İki kalem izleniyor"],
  autoOne:["One automatic tip. If the number follows the room, choose Mark both pens.","Otomatik takipte bir uç var. Numara arka plana kayıyorsa İki kalemi işaretle’ye bas."],
  autoTwo:["Two automatic tips. If either number follows the room, choose Mark both pens.","Otomatik takipte iki uç var. Bir numara arka plana kayıyorsa İki kalemi işaretle’ye bas."],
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
  mode.value=saved.detectorVersion===2 && ["shape","color","shaft"].includes(saved.mode) ? saved.mode : "shaft";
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
  const focusRefs={};
  for(const dir of ["user","environment"])focusRefs[dir]=[0,1].map(i=>{
    const ref=saved.focusRefs?.[dir]?.[i];return validPenFocus(ref) ? ref : null;
  });
  const shaftRefs={};
  for(const dir of ["user","environment"])shaftRefs[dir]=[0,1].map(i=>{
    const ref=saved.shaftRefs?.[dir]?.[i];return validShaftReference(ref) ? ref : null;
  });
  function persist() {
    try {localStorage.setItem(preference,JSON.stringify({detectorVersion:2,shaftRefs,mode:mode.value,sensitivity:sensitivity.value,facing:facing.value,colors:profiles,anchors,outlines,focusRefs,ends}));} catch {}
  }
  let run=null, cameraText="off", info="";
  let referencePoints=[null,null];
  const tracker=createPenTracker();
  const canvas=document.createElement("canvas");
  let context=null;
  const kit=mountPenKit({onStrike:(sound,velocity,gain=1)=>hit(sound,velocity,"kit",gain),onChange:resetTracking,onSample:sample,onMark:sampleShaftReference,onApplyMarks:applyMarks,frameAvailable:()=>Boolean(run && !run.stale)});
  function message(id,key) {
    const text=key ? strings[key][cameraLanguage==="tr"?1:0] : "";
    if(get(id).textContent!==text) get(id).textContent=text;
  }
  function tracking(key) {info=key;message("penTrackingStatus",key);}
  function showAcquisition(pens,estimates=[]){
    const estimatedIds=estimates.flatMap((point,i)=>point ? [i+1] : []);
    if(estimatedIds.length){
      const ids=estimatedIds.join(", ");
      const text=cameraLanguage==="tr" ? "Noktalı halka · kalem "+ids+" için kısa konum tahmini."
        : "Dotted ring · estimating pen "+ids+" briefly.";
      info="";if(get("penTrackingStatus").textContent!==text)get("penTrackingStatus").textContent=text;
      return;
    }
    const missing=[0,1].filter(i=>referencePoints[i] && !pens[i]);
    if(missing.length){
      const live=[0,1].filter(i=>pens[i]).map(i=>String(i+1)).join(", ");
      const wanted=missing.map(i=>String(i+1)).join(", ");
      const text=cameraLanguage==="tr"
        ? (live ? "Canlı uç "+live+" · " : "")+"Kalem "+wanted+" aranıyor. Gövdeyi görünür tut veya İki kalemi işaretle ile yerini göster."
        : (live ? "Live tip "+live+" · " : "")+"Searching for pen "+wanted+". Keep the shaft in view or choose Mark both pens.";
      info="";if(get("penTrackingStatus").textContent!==text)get("penTrackingStatus").textContent=text;
      return;
    }
    const count=pens.filter(Boolean).length;
    if(!kit.editing && mode.value==="shaft" && count && !referencePoints.some(Boolean)){
      tracking(count===2 ? "autoTwo" : "autoOne");return;
    }
    tracking(kit.editing ? (count===2?"editingTwo":count===1?"editingOne":"editing") : (count===2?"two":count===1?"one":"waiting"));
  }
  function resetTracking() {
    tracker.reset();
    referencePoints.forEach((point,i)=>tracker.anchor(i,point));
    // mountPenKit may make its first layout before returning its interface.
    if (run) {kit.clearTips();showAcquisition([]);}
  }
  function settings() {
    tracker.configure({mode:mode.value,tipEnd:tipEnd.value,sensitivity:sensitivity.value,shaftRefs:shaftRefs[facing.value],colors:profiles[facing.value],outlines:outlines[facing.value],focusRefs:focusRefs[facing.value]});
    [get("sampleLeft"),get("sampleRight")].forEach((el,i)=>{
      const dir=facing.value,isShaft=mode.value==="shaft",shaft=shaftRefs[dir][i];
      const color=isShaft ? shaft?.rgb : profiles[dir][i];
      const method=isShaft ? (shaft ? "shaft" : "") : focusRefs[dir][i] ? "closeup" : outlines[dir][i] ? "outline" : color ? "color" : "";
      el.dataset.sampled=String(Boolean(method));el.dataset.method=method;
      const label=get("penSampleMethod"+i);
      label.hidden=!method;
      putCameraText(label,{shaft:"Tip and shaft marked",closeup:"Close-up saved",outline:"Outline saved",color:"Color saved"}[method]??"");
      if(color)el.style.setProperty("--pen-swatch","rgb("+color.join(",")+")");else el.style.removeProperty("--pen-swatch");
    });
    get("penClearColors").hidden=!profiles[facing.value].some(Boolean) && !shaftRefs[facing.value].some(Boolean);
    referencePoints=[0,1].map(i=>mode.value==="shaft" ? shaftRefs[facing.value][i]?.tip ?? null : focusRefs[facing.value][i]?.tip ?? anchors[facing.value][i]);
    kit.setReferences(referencePoints);
    resetTracking();kit.setCameraActive(Boolean(run?.ratio));persist();
  }
  function sample(index,point,pixels,barrel=null,closeup=false) {
    if(!pixels || !run || (index!==0 && index!==1)) return false;
    let rgb=barrel || closeup ? null : samplePenColor(pixels,point.x,point.y);
    const outline=rgb || closeup ? null : samplePenOutline(pixels,point,barrel);
    const focus=rgb || outline ? null : samplePenFocus(pixels,point,barrel);
    rgb??=outline?.rgb ?? focus?.rgb;
    if(!rgb){tracking("weak");return false;}
    profiles[facing.value][index]=cleanRGB(rgb);anchors[facing.value][index]={x:point.x,y:point.y};mode.value="color";
    outlines[facing.value][index]=outline;focusRefs[facing.value][index]=focus;
    settings();return focus ? "closeup" : outline ? "outline" : "color";
  }
  function applyMarks(slots,models) {
    // The guide stages both marks against one raw frame before replacing the active calibration.
    const dir=facing.value;
    models.forEach((model,index)=>{shaftRefs[dir][slots[index]]=model;});
    // Choosing the striking end directly supersedes a saved upper/lower override.
    ends[dir]="auto";tipEnd.value="auto";mode.value="shaft";settings();
  }
  function show(key) {
    cameraText=key;message("penCameraStatus",key);
    get("penScene").dataset.streaming=String(Boolean(run?.stream));
    startButton.disabled=Boolean(run);stopButton.disabled=!run;
    kit.setCameraActive(Boolean(run?.ratio));
    onChange();
  }
  get("penClearColors").addEventListener("click",()=>{
    kit.cancelSampling();shaftRefs[facing.value]=[null,null];profiles[facing.value]=[null,null];outlines[facing.value]=[null,null];focusRefs[facing.value]=[null,null];anchors[facing.value]=[null,null];settings();
  });
  function stop(key="off") {
    const old=run;run=null;get("penFrameStatus").textContent="";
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
  const closeCanvas=document.createElement("canvas");
  // The two pens usually request differently sized close-ups. Reuse a single
  // backing store and read only the rectangle just drawn for that pen.
  const closeSize=256;
  closeCanvas.width=closeSize;closeCanvas.height=closeSize;
  let closeContext=null;
  function readArea(box){
    const sw=box.width*video.videoWidth,sh=box.height*video.videoHeight,scale=Math.min(1,closeSize/Math.max(sw,sh));
    const w=Math.max(1,Math.round(sw*scale)),h=Math.max(1,Math.round(sh*scale));
    closeContext??=closeCanvas.getContext("2d",{willReadFrequently:true});
    closeContext.drawImage(video,box.x*video.videoWidth,box.y*video.videoHeight,sw,sh,0,0,w,h);
    return closeContext.getImageData(0,0,w,h);
  }
  function decodedFrameCount() {
    const quality=video.getVideoPlaybackQuality?.().totalVideoFrames;
    if(Number.isFinite(quality) && quality>0)return quality;
    const count=video.webkitDecodedFrameCount;
    return Number.isFinite(count) && count>0 ? count : null;
  }
  function frame(s,now,mediaTime,presented=null,fromVideoCallback=false) {
    if(run!==s || s.stream?.getVideoTracks()[0]?.muted || video.readyState<2 || !video.videoWidth || !video.videoHeight) return;
    const decoded=decodedFrameCount();
    const clockMoved=Number.isFinite(mediaTime) && mediaTime!==s.mediaTime;
    const decodedMoved=decoded!==null && decoded!==s.lastDecoded;
    // requestVideoFrameCallback signals a presented frame even on cameras that
    // repeat mediaTime. Polling fallbacks must independently establish freshness.
    if(fromVideoCallback){
      if(Number.isFinite(presented) && presented===s.presented && !clockMoved && !decodedMoved)return;
      // The watchdog reads video.currentTime, while the callback reports the frame's
      // presentation time. Only the decoded counter reliably identifies that same frame.
      const alreadyPolled=s.polled && !decodedMoved && decoded!==null;
      s.polled=false;s.presented=presented;
      if(alreadyPolled)return;
    } else if(!(decoded!==null ? decodedMoved : clockMoved))return;
    const elapsed=now-s.lastDraw;
    const previousClock=fromVideoCallback ? s.callbackTime : s.pollTime;
    if(s.stale || elapsed>penReacquireGapMs || (Number.isFinite(previousClock) && mediaTime<previousClock))resetTracking();
    if(fromVideoCallback)s.callbackTime=mediaTime;
    else s.pollTime=mediaTime;
    if(elapsed>0 && elapsed<=penReacquireGapMs)s.staleAfter=Math.max(260,Math.min(penReacquireGapMs,elapsed*1.65));
    s.lastDraw=now;s.mediaTime=mediaTime;s.lastDecoded=decoded;s.polled=!fromVideoCallback;s.stale=false;
    const ratio=video.videoWidth/video.videoHeight,scale=Math.min(1,240/Math.max(video.videoWidth,video.videoHeight));
    const width=Math.max(1,Math.round(video.videoWidth*scale)),height=Math.max(1,Math.round(video.videoHeight*scale));
    if(canvas.width!==width || canvas.height!==height || s.ratio!==ratio){
      canvas.width=width;canvas.height=height;s.ratio=ratio;
      kit.setAspect(ratio);kit.cancelSampling();resetTracking();
      // Sampling coordinates and the frozen frame now share the preview geometry.
      kit.setCameraActive(true);
    }
    if(kit.sampling!==null){
      putCameraText(get("penFrameStatus"),"Checking the frozen frame");
      s.meterTime=0;s.frames=0;s.meterCount=-1;
      return;
    }
    const trackingStarted=performance.now();
    context??=canvas.getContext("2d",{willReadFrequently:true});
    context.drawImage(video,0,0,width,height);
    const pixels=context.getImageData(0,0,width,height);
    const playing=!kit.editing && kit.sampling==null;
    const result=tracker.update(pixels,now,playing ? kit.zones : [],readArea);
    const trackingMs=performance.now()-trackingStarted;
    s.trackingMs=s.trackingMs===undefined ? trackingMs : s.trackingMs*.8+trackingMs*.2;
    const sounded=[];
    if(playing)for(const event of result.hits) {
      const sound=kit.soundFor(event.zoneId);
      const gain=kit.gainFor?.(event.zoneId)??1;
      if(sound && gain>0 && hit(sound,event.velocity,"pen",gain))
        sounded.push({...event,velocity:Math.min(1,event.velocity*gain)});
    }
    const estimates=kit.renderTips(result.pens,now,tracker.regions,result.estimates);
    for(const event of sounded)kit.flash(event.zoneId,event.pen,event.velocity);
    const count=result.pens.filter(Boolean).length;
    s.frames++;
    const interval=!s.meterTime || now-s.meterTime>=650;
    if(interval){
      if(s.meterTime)s.fps=Math.round(s.frames*1000/(now-s.meterTime));
      s.meterTime=now;s.frames=0;
    }
    if(interval || s.meterCount!==count){
      const suffix=cameraLanguage==="tr" ? "uç" : "tips";
      const processing=cameraLanguage==="tr" ? "ms takip" : "ms tracking";
      const meter=get("penFrameStatus");
      meter.textContent=video.videoWidth+" × "+video.videoHeight+(s.fps ? " · "+s.fps+" fps" : "")+
        " · "+Math.round(s.trackingMs)+" "+processing+" · "+count+"/2 "+suffix;
      meter.dataset.trackingMs=s.trackingMs.toFixed(1);
      meter.dataset.fps=String(s.fps||0);
      meter.dataset.slow=String(Boolean(s.fps && s.fps<20));
      s.meterCount=count;
    }
    showAcquisition(result.pens,estimates);
  }
  function next(s) {
    if(run!==s)return;
    const callback=(_timestamp,meta)=>{
      if(run!==s)return;
      // Polls and callbacks can interleave. Use the same monotonic observation
      // clock for the velocity model regardless of how this frame arrived.
      s.lastCallbackAt=performance.now();
      try {frame(s,s.lastCallbackAt,meta?.mediaTime??video.currentTime,meta?.presentedFrames,s.videoCallback);next(s);}
      catch {stop("failed");}
    };
    s.frame=s.videoCallback?video.requestVideoFrameCallback(callback):requestAnimationFrame(callback);
  }
  async function start() {
    if(run || document.hidden)return;
    if(!window.isSecureContext || !navigator.mediaDevices?.getUserMedia){show("unavailable");return;}
    const session={stream:null,frame:null,watch:null,frames:0,meterTime:0,lastDraw:-Infinity,mediaTime:-1,stale:false,
      staleAfter:260,videoCallback:typeof video.requestVideoFrameCallback==="function"};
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
      video.srcObject=stream;
      // WebKit may defer decoding an invisible video. Expose the preview before
      // awaiting playback; marking still requires the first decoded frame.
      get("penScene").dataset.streaming="true";
      await video.play();
      if(run!==session)return;
      session.openedAt=performance.now();show("active");next(session);
      session.watch=performanceTimers.setInterval(()=>{
        const now=performance.now(),sinceDelivery=now-(Number.isFinite(session.lastDraw) ? session.lastDraw : session.openedAt);
        if(run!==session)return;
        // If presentation stalls, follow each fresh decoded frame until callbacks
        // resume. Polling a frame must not restart the wait for a callback.
        const sinceCallback=now-(session.lastCallbackAt??session.openedAt);
        const recover=Number.isFinite(session.lastDraw) && sinceCallback>=45;
        if(recover || document.hidden || sinceDelivery>350) {
          try {frame(session,now,video.currentTime);} catch {stop("failed");return;}
        }
        if(session.stale || now-(Number.isFinite(session.lastDraw) ? session.lastDraw : session.openedAt)<session.staleAfter)return;
        kit.clearTips();showAcquisition([]);session.stale=true;
        putCameraText(get("penFrameStatus"),"Waiting for a fresh camera frame");
      },16);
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
