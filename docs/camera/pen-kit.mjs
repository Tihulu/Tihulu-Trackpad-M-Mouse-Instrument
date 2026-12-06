import {drumKit} from "./drums.2dd677ff2d9e2da537de740ca2448cb8d688c367.mjs";
import {cameraText,putCameraText} from "./camera-language.2dd677ff2d9e2da537de740ca2448cb8d688c367.mjs";

const storageKey="tihulu.airDrums.penKit.v1";
const sounds=new Map(drumKit.map(drum=>[drum.id,drum.name]));
const dimensions=["x","y","width","height"];
const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));
const round=value=>Math.round(value*10000)/10000;

export function defaultPenLayout() {
  return [
    ["hat",.05,.36,.21,.14],["crash",.71,.17,.24,.15],["highTom",.32,.32,.16,.18],
    ["midTom",.50,.32,.17,.18],["snare",.20,.60,.25,.21],["lowTom",.66,.60,.24,.23],["kick",.43,.76,.19,.19]
  ].map(([sound,x,y,width,height])=>({id:sound,sound,x,y,width,height}));
}

// Geometry lives in displayed, normalized coordinates. The detector always receives raw video coordinates.
export function fitPenZone(zone) {
  const width=round(clamp(zone.width,.04,1)),height=round(clamp(zone.height,.04,1));
  return {...zone,x:round(clamp(zone.x,0,1-width)),y:round(clamp(zone.y,0,1-height)),width,height};
}
export function rawPenZones(zones,mirror) {
  return zones.map(zone=>({...zone,x:mirror ? round(1-zone.x-zone.width) : zone.x}));
}
export function restorePenLayout(record) {
  if (!record || record.version!==1 || !Array.isArray(record.zones)) return {zones:defaultPenLayout(),mirror:true};
  const ids=new Set(),zones=[];
  for (const zone of record.zones) {
    if (!zone || !sounds.has(zone.sound) || typeof zone.id!=="string" || !zone.id.length || ids.has(zone.id) ||
        !dimensions.every(key=>Number.isFinite(zone[key]))) continue;
    ids.add(zone.id);
    zones.push(fitPenZone({id:zone.id,sound:zone.sound,x:zone.x,y:zone.y,width:zone.width,height:zone.height}));
  }
  return {zones:zones.length || !record.zones.length ? zones : defaultPenLayout(),mirror:record.mirror!==false};
}

export function mountPenKit({onStrike=()=>{},onChange=()=>{},onSample=()=>{}}={}) {
  const get=id=>document.getElementById(id);
  const scene=get("penScene"), rack=get("penZones"),editor=get("zoneEditor"),choice=get("zoneChoice"),sound=get("zoneSound");
  const video=get("penVideo"),mirror=get("penMirror"),trackMode=get("penTrackMode");
  const sampleButtons=[get("sampleLeft"),get("sampleRight")],tips=[get("penTip0"),get("penTip1")];
  const inputs={x:get("zoneX"),y:get("zoneY"),width:get("zoneWidth"),height:get("zoneHeight")};
  let record;
  try { record=JSON.parse(localStorage.getItem(storageKey)); } catch { /* The session can still play and edit. */ }
  const restored=restorePenLayout(record);
  let pieces=restored.zones,selected=pieces[0]?.id??null,editing=false,active=false,sampling=null,drag=null;
  let detectorZones,lastTips=[],samplePoint={x:.5,y:.5};
  const nodes=new Map(),timers=new Map();
  mirror.checked=restored.mirror;
  const selectedPiece=()=>pieces.find(piece=>piece.id===selected);
  const mapPoint=point=>({...point,x:mirror.checked?1-point.x:point.x});
  const displayed=event=>{
    const box=scene.getBoundingClientRect();
    return {x:clamp((event.clientX-box.left)/box.width,0,1),y:clamp((event.clientY-box.top)/box.height,0,1)};
  };
  function updateGeometry() {
    detectorZones=rawPenZones(pieces,mirror.checked);
  }
  function save() {
    try {
      localStorage.setItem(storageKey,JSON.stringify({version:1,zones:pieces,mirror:mirror.checked}));
      putCameraText(get("penSaveStatus"),"Your kit layout is saved in this browser.");
    } catch { putCameraText(get("penSaveStatus"),"Device storage is unavailable. Your kit will last for this session."); }
  }
  function position(node,piece) {
    node.style.left=piece.x*100+"%";node.style.top=piece.y*100+"%";
    node.style.width=piece.width*100+"%";node.style.height=piece.height*100+"%";
  }
  function paintFields() {
    const piece=selectedPiece();
    for (const [key,input] of Object.entries(inputs)) {
      input.disabled=!piece;input.value=piece ? String(Number((piece[key]*100).toFixed(2))) : "";
    }
    choice.disabled=!pieces.length;get("removeZone").disabled=!piece;
    choice.value=selected??"";
    if(piece) sound.value=piece.sound;
  }
  function select(id) {
    selected=id;
    for(const [key,node] of nodes) {
      const chosen=editing && key===id;
      node.dataset.selected=String(chosen);
      node.lastElementChild.hidden=!chosen;
      if(editing) node.setAttribute("aria-pressed",String(chosen));
      else node.removeAttribute("aria-pressed");
    }
    paintFields();
  }
  function rebuild() {
    nodes.clear();
    rack.replaceChildren();choice.replaceChildren();
    for (const [i,piece] of pieces.entries()) {
      const node=document.createElement("button");
      node.type="button";node.className="penZone";node.dataset.zone=piece.id;node.dataset.sound=piece.sound;
      const label=document.createElement("span");label.className="partName";label.textContent=cameraText(sounds.get(piece.sound));
      const handle=document.createElement("span");handle.className="sizeHandle";handle.setAttribute("aria-hidden","true");
      node.append(label,handle);node.setAttribute("aria-label",(i+1)+" · "+label.textContent);
      position(node,piece);nodes.set(piece.id,node);rack.append(node);
      choice.add(new Option((i+1)+" · "+label.textContent,piece.id));
    }
    select(selected);updateGeometry();
  }
  function editZone(id,patch,persist=true) {
    const index=pieces.findIndex(piece=>piece.id===id);
    if (index<0) return;
    const next=fitPenZone({...pieces[index],...patch});
    pieces[index]=next;position(nodes.get(id),next);paintFields();updateGeometry();
    if (persist) save();
    onChange();
  }
  function clearTips() {
    lastTips=[];for(const node of tips){node.hidden=true;delete node.dataset.x;delete node.dataset.y;}
  }
  function renderTips(pens) {
    lastTips=pens??[];
    for(let i=0;i<tips.length;i++) {
      const node=tips[i],pen=lastTips[i];
      if (!active || !pen || !Number.isFinite(pen.x) || !Number.isFinite(pen.y)) {
        node.hidden=true;delete node.dataset.x;delete node.dataset.y;continue;
      }
      const point=mapPoint(pen);
      node.style.left=point.x*100+"%";node.style.top=point.y*100+"%";
      node.dataset.x=String(pen.x);node.dataset.y=String(pen.y);node.hidden=false;
    }
  }
  function flash(id) {
    const node=nodes.get(id);
    if (!node) return;
    clearTimeout(timers.get(id));node.dataset.hit="true";
    timers.set(id,setTimeout(()=>{node.dataset.hit="false";timers.delete(id);},140));
  }
  const cursor=document.createElement("span");
  cursor.className="sampleCursor";cursor.setAttribute("aria-hidden","true");cursor.hidden=true;scene.append(cursor);
  function paintSample() {
    cursor.hidden=sampling===null;
    if (!cursor.hidden) {cursor.style.left=samplePoint.x*100+"%";cursor.style.top=samplePoint.y*100+"%";}
    scene.dataset.sampling=String(sampling!==null);
    sampleButtons.forEach((button,index)=>button.setAttribute("aria-pressed",String(sampling===index)));
  }
  function cancelSampling() {
    if (sampling===null) return;
    sampling=null;paintSample();onChange();
  }
  function sample(point) {
    if (sampling===null || !active) return;
    const index=sampling;
    if (onSample(index,mapPoint(point))===false) {
      samplePoint=point;paintSample();
      putCameraText(get("penSampleStatus"),"Color not captured. Tap a saturated part of the same pen, or cancel its sample button.");
      return;
    }
    sampling=null;paintSample();
    putCameraText(get("penSampleStatus"),"Color saved. Select a pen to sample it again.");
  }
  function syncSampling() {
    const color=trackMode.value==="color";
    if(!active || !color) cancelSampling();
    get("penSamples").hidden=!color;
    sampleButtons.forEach(button=>button.disabled=!active || !color);
    putCameraText(get("penModeHint"),color
      ? "Use contrasting colored tips or tape; sample each pen in the preview."
      : "Use two dark pens against a lighter, plain background.");
    if (sampling===null) putCameraText(get("penSampleStatus"),active
      ? "Choose a pen, then tap its colored tip in the preview."
      : "Start the camera and sample each pen in the preview.");
  }
  sampleButtons.forEach((button,index)=>button.addEventListener("click",()=>{
    if(!active || trackMode.value!=="color") return;
    if(sampling===index){cancelSampling();syncSampling();return;}
    sampling=index;samplePoint=lastTips[index] ? mapPoint(lastTips[index]) : {x:.5,y:.5};
    scene.focus();paintSample();
    putCameraText(get("penSampleStatus"),"Tap the colored tip. With a keyboard, move the crosshair with arrows and press Enter.");
  }));
  scene.tabIndex=-1;
  scene.addEventListener("pointerdown",event=>{
    if(sampling===null || event.button!==0) return;
    event.preventDefault();event.stopImmediatePropagation();sample(displayed(event));
  },true);
  scene.addEventListener("keydown",event=>{
    if(sampling===null) return;
    if(event.key==="Enter" || event.key===" "){event.preventDefault();event.stopPropagation();sample(samplePoint);return;}
    if(event.key==="Escape"){event.preventDefault();event.stopPropagation();cancelSampling();syncSampling();return;}
    const delta=direction(event.key,event.shiftKey ? .05 : .005);if(!delta)return;
    event.preventDefault();event.stopPropagation();
    samplePoint={x:clamp(samplePoint.x+delta.x,0,1),y:clamp(samplePoint.y+delta.y,0,1)};paintSample();
  });
  function finishDrag(event) {
    if(!drag || (event && event.pointerId!==drag.pointerId)) return;
    const old=drag;drag=null;
    const node=nodes.get(old.id);
    if(node?.hasPointerCapture?.(old.pointerId))node.releasePointerCapture(old.pointerId);
    if(old.moved)save();
  }
  function describeMode() {
    putCameraText(get("penInstructions"),editing
      ? "Drag a piece to move it, or drag its corner to resize. Arrow keys move; Alt and arrows resize."
      : trackMode.value==="color" ? "Point both pen tips down. Lift above a drum, then cross its upper edge to strike."
      : "Use two dark pens against a light background. Point the tips down and strike through a drum’s upper edge.");
  }
  function setEditing(value) {
    if (editing===value) return;
    finishDrag();cancelSampling();editing=value;editor.hidden=!value;scene.dataset.editing=String(value);
    get("penPlay").setAttribute("aria-pressed",String(!value));get("penEdit").setAttribute("aria-pressed",String(value));
    describeMode();select(selected);syncSampling();onChange();
  }
  get("penPlay").addEventListener("click",()=>setEditing(false));
  get("penEdit").addEventListener("click",()=>setEditing(true));
  rack.addEventListener("pointerdown",event=>{
    const node=event.target.closest("[data-zone]");if (!node || event.button!==0) return;
    const piece=pieces.find(item=>item.id===node.dataset.zone);
    if (!piece) return;
    event.preventDefault();
    if (!editing) {onStrike(piece.sound,.85);flash(piece.id);return;}
    if(drag) return;
    select(piece.id);node.focus({preventScroll:true});
    drag={id:piece.id,pointerId:event.pointerId,origin:displayed(event),piece:{...piece},resize:event.target.classList.contains("sizeHandle"),moved:false};
    node.setPointerCapture(event.pointerId);
  });
  rack.addEventListener("pointermove",event=>{
    if (!drag || event.pointerId!==drag.pointerId) return;
    const point=displayed(event),dx=point.x-drag.origin.x,dy=point.y-drag.origin.y;
    const p=drag.piece;
    if(!drag.moved && Math.abs(dx)+Math.abs(dy)<.002) return;
    drag.moved=true;
    editZone(p.id,drag.resize ? {width:clamp(p.width+dx,.04,1-p.x),height:clamp(p.height+dy,.04,1-p.y)} :
      {x:p.x+dx,y:p.y+dy},false);
  });
  for(const event of ["pointerup","pointercancel","lostpointercapture"])rack.addEventListener(event,finishDrag);
  rack.addEventListener("click",event=>{
    if(event.detail!==0 || sampling!==null) return; // Native keyboard / assistive activation.
    const node=event.target.closest("[data-zone]");if(!node)return;
    if(editing)select(node.dataset.zone);
    else {onStrike(node.dataset.sound,.85);flash(node.dataset.zone);}
  });
  function direction(key,amount) {
    return {ArrowLeft:{x:-amount,y:0},ArrowRight:{x:amount,y:0},ArrowUp:{x:0,y:-amount},ArrowDown:{x:0,y:amount}}[key];
  }
  rack.addEventListener("keydown",event=>{
    if (!editing || sampling!==null) return;
    const node=event.target.closest("[data-zone]"),delta=direction(event.key,event.shiftKey ? .05 : .01);
    if(!node || !delta) return;
    event.preventDefault();event.stopPropagation();select(node.dataset.zone);
    const piece=selectedPiece();
    editZone(piece.id,event.altKey ? {width:clamp(piece.width+delta.x,.04,1-piece.x),height:clamp(piece.height+delta.y,.04,1-piece.y)} :
      {x:piece.x+delta.x,y:piece.y+delta.y});
  });
  get("penKit").addEventListener("keydown",event=>{
    if((editing || sampling!==null) && drumKit.some(drum=>drum.key===event.key.toLowerCase()))event.stopPropagation();
  });
  choice.addEventListener("change",()=>{finishDrag();select(choice.value);});
  for(const [key,input] of Object.entries(inputs)) input.addEventListener("change",()=>{
    if(!editing || !selected) return;
    const value=input.valueAsNumber;
    if(!Number.isFinite(value)){paintFields();return;}
    editZone(selected,{[key]:value/100});
  });
  sound.addEventListener("change",()=>{
    if(!editing || !selected || !sounds.has(sound.value))return;
    selectedPiece().sound=sound.value;rebuild();save();onChange();
  });
  get("addZone").addEventListener("click",()=>{
    if (!editing) return;
    const nextSound=drumKit.find(drum=>!pieces.some(piece=>piece.sound===drum.id))?.id ?? sound.value ?? "snare";
    const id=crypto.randomUUID?.()??"piece-"+Date.now().toString(36)+"-"+Math.random().toString(36).slice(2);
    pieces.push({id,sound:nextSound,x:.39,y:.40,width:.22,height:.18});selected=id;
    rebuild();save();onChange();nodes.get(id).focus({preventScroll:true});
  });
  get("removeZone").addEventListener("click",()=>{
    const index=pieces.findIndex(piece=>piece.id===selected);if(!editing || index<0)return;
    finishDrag();clearTimeout(timers.get(selected));timers.delete(selected);
    pieces.splice(index,1);selected=pieces[Math.min(index,pieces.length-1)]?.id??null;
    rebuild();save();onChange();
  });
  mirror.addEventListener("change",()=>{
    cancelSampling();finishDrag();scene.dataset.mirror=String(mirror.checked);
    updateGeometry();renderTips(lastTips);save();onChange();
  });
  trackMode.addEventListener("change",()=>{syncSampling();describeMode();});
  function setCameraActive(value) {
    active=Boolean(value);scene.dataset.live=String(active);
    if(!active){cancelSampling();clearTips();}
    syncSampling();
  }
  function setAspect(ratio) {
    if (Number.isFinite(ratio) && ratio>0) scene.style.setProperty("--pen-aspect",String(ratio));
  }
  function fitVideo(){if(video.videoWidth && video.videoHeight)setAspect(video.videoWidth/video.videoHeight);}
  video.addEventListener("loadedmetadata",fitVideo);video.addEventListener("resize",fitVideo);
  function translate() {
    finishDrag();
    const current=sound.value;
    sound.replaceChildren(...drumKit.map(drum=>new Option(cameraText(drum.name),drum.id)));
    if (sounds.has(current))sound.value=current;
    rebuild();syncSampling();describeMode();
  }
  scene.dataset.mirror=String(mirror.checked);translate();setCameraActive(false);
  window.addEventListener("tihulu-camera-language",translate);
  window.addEventListener("pagehide",()=>{finishDrag();cancelSampling();clearTips();});
  return {get zones(){return detectorZones;},get editing(){return editing;},get mirror(){return mirror.checked;},
    get sampling(){return sampling;},toStage:mapPoint,toSource:mapPoint,soundFor:id=>pieces.find(piece=>piece.id===id)?.sound,
    renderTips,clearTips,flash,setCameraActive,setAspect,cancelSampling};
}
