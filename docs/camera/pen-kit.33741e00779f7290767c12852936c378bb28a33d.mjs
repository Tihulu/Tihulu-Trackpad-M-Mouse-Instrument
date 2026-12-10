import {drumBanks, drumKit, drumVoices, drumName, populateDrumBanks, populateDrumVoices} from "./drums.33741e00779f7290767c12852936c378bb28a33d.mjs";
import {penStrikeTarget} from "./pen-tracker.33741e00779f7290767c12852936c378bb28a33d.mjs";
import {cameraLanguage,cameraText,putCameraText} from "./camera-language.33741e00779f7290767c12852936c378bb28a33d.mjs";

const storageKey="tihulu.airDrums.penKit.v1";
const libraryKey="tihulu.airDrums.savedKits.v1";
const maxPieces=32;
const sounds=new Set(Object.keys(drumVoices));
const kitSounds=Object.fromEntries(drumBanks.map(item=>[item.id,item.sounds]));
const soundName=id=>drumName(id,cameraLanguage);
const laneDefaults=["hat","snare","kick","lowTom"];
const dimensions=["x","y","width","height"];
const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));
const round=value=>Math.round(value*10000)/10000;

export function defaultPenLayout() {
  return [
    ["hat",.05,.36,.21,.14],["crash",.71,.17,.24,.15],["highTom",.32,.32,.16,.18],
    ["midTom",.50,.32,.17,.18],["snare",.20,.60,.25,.21],["lowTom",.66,.60,.24,.23],["kick",.43,.76,.19,.19]
  ].map(([sound,x,y,width,height])=>({id:sound,sound,x,y,width,height}));
}

// Layout changes move the pieces; sound assignments and stable piece IDs travel with them.
export function arrangePenLayout(zones,layout="standard") {
  const defaults=defaultPenLayout(),used=new Set();
  return zones.map((zone,index)=>{
    let slot=defaults.findIndex(item=>item.id===zone.id);
    if(slot<0 || used.has(slot))slot=defaults.findIndex((_item,i)=>!used.has(i));
    used.add(slot);
    let geometry;
    if(zones.length>defaults.length || layout==="grid") {
      const columns=Math.max(2,Math.ceil(Math.sqrt(zones.length*1.35))),rows=Math.ceil(zones.length/columns);
      geometry={x:.04+(index%columns)*.92/columns,y:.10+Math.floor(index/columns)*.84/rows,
        width:.92/columns-.025,height:.84/rows-.035};
    } else {
      const base=defaults[slot];
      geometry=Object.fromEntries(dimensions.map(key=>[key,base[key]]));
      if(layout==="compact")geometry={x:.17+geometry.x*.68,y:.18+geometry.y*.72,width:geometry.width*.82,height:geometry.height*.82};
      if(layout==="left")geometry.x=round(1-geometry.x-geometry.width);
    }
    return fitPenZone({...zone,...geometry});
  });
}

export function swapPenPositions(zones,first,second) {
  const a=zones.find(z=>z.id===first),b=zones.find(z=>z.id===second);
  if(!a || !b || a===b)return zones.map(zone=>({...zone}));
  return zones.map(zone=>{
    const source=zone===a?b:zone===b?a:null;
    return source?{...zone,...Object.fromEntries(dimensions.map(key=>[key,source[key]]))}:{...zone};
  });
}

// Imported files never carry tracking references, camera permissions or MIDI destinations.
export function validatePenPreset(value) {
  if(!value || value.format!=="tihulu-air-drums" || value.version!==1 || !value.kit ||
      value.kit.version!==1 || !Array.isArray(value.kit.zones) || value.kit.zones.length>maxPieces)
    throw new Error("Choose a Tihulu Air Drums kit file.");
  const ids=new Set();
  for(const zone of value.kit.zones) {
    if(!zone || typeof zone.id!=="string" || !zone.id.length || zone.id.length>100 || ids.has(zone.id) ||
      !sounds.has(zone.sound) || !dimensions.every(key=>Number.isFinite(zone[key])))
      throw new Error("This kit contains invalid pieces.");
    ids.add(zone.id);
  }
  const restored=restorePenLayout(value.kit);
  if(restored.zones.length!==value.kit.zones.length)throw new Error("This kit contains invalid pieces.");
  return {...value.kit,zones:restored.zones};
}

// Geometry lives in displayed, normalized coordinates. The detector always receives raw video coordinates.
export function fitPenZone(zone) {
  const width=round(clamp(zone.width,.04,1)),height=round(clamp(zone.height,.04,1));
  return {...zone,x:round(clamp(zone.x,0,1-width)),y:round(clamp(zone.y,0,1-height)),width,height};
}
export function rawPenZones(zones,mirror,aimAbove=false) {
  return zones.map(zone=>{
    const raw={...zone,x:mirror ? round(1-zone.x-zone.width) : zone.x};
    if(aimAbove)raw.aimAbove=clamp(zone.height*.70,.055,.14);
    return raw;
  });
}
export function restorePenLayout(record) {
  if (!record || record.version!==1 || !Array.isArray(record.zones)) return {zones:defaultPenLayout(),mirror:true};
  const ids=new Set(),zones=[];
  for (const zone of record.zones.slice(0,maxPieces)) {
    if (!zone || !sounds.has(zone.sound) || typeof zone.id!=="string" || !zone.id.length || ids.has(zone.id) ||
        !dimensions.every(key=>Number.isFinite(zone[key]))) continue;
    ids.add(zone.id);
    zones.push(fitPenZone({id:zone.id,sound:zone.sound,x:zone.x,y:zone.y,width:zone.width,height:zone.height}));
  }
  return {zones:zones.length || !record.zones.length ? zones : defaultPenLayout(),mirror:record.mirror!==false};
}

// A tentative move is a preview. Only a completed dwell returns a new layout position.
export function createPenMoveGesture() {
  const inside=(point,zone)=>point.x>=zone.x && point.x<=zone.x+zone.width &&
    point.y>=zone.y && point.y<=zone.y+zone.height;
  const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
  let grip=null, placedId=null, lastTime=null;
  function reset() {grip=null;placedId=null;lastTime=null;}
  function update(pens,time,zones) {
    const visible=pens.filter(p=>p && Number.isFinite(p.x) && Number.isFinite(p.y));
    const interrupted=lastTime!==null && (time<lastTime || time-lastTime>250);
    lastTime=time;
    if(interrupted || visible.length!==1 || (grip && grip.pen!==visible[0].id)) {
      const wasHolding=Boolean(grip);grip=null;
      return {state:visible.length>1 ? "ambiguous" : wasHolding ? "lost" : "ready"};
    }
    const tip=visible[0];
    if(placedId!==null) {
      const placed=zones.find(zone=>zone.id===placedId);
      if(placed && inside(tip,placed))return {state:"placed"};
      placedId=null;
    }
    if(grip?.holding) {
      const preview=fitPenZone({...grip.zone,x:tip.x-grip.offset.x,y:tip.y-grip.offset.y});
      if(!grip.moved && distance(preview,grip.zone)>.03) {
        grip.moved=true;grip.rest=tip;grip.since=time;
      }
      if(distance(tip,grip.rest)>.022) {grip.rest=tip;grip.since=time;}
      if(grip.moved && time-grip.since>=550) {
        placedId=grip.zone.id;grip=null;
        return {state:"placed",commit:preview};
      }
      return {state:"carry",id:grip.zone.id,preview};
    }
    // The end of the array is visually on top when pieces overlap.
    let zone;
    for(let i=zones.length-1;i>=0;i--) if(inside(tip,zones[i])) {zone=zones[i];break;}
    if(!zone) {grip=null;return {state:"ready"};}
    if(!grip || grip.zone.id!==zone.id || distance(tip,grip.rest)>.022) {
      grip={zone,pen:tip.id,rest:tip,since:time,holding:false,moved:false};
    }
    if(time-grip.since>=650) {
      grip.holding=true;grip.offset={x:tip.x-zone.x,y:tip.y-zone.y};
      grip.rest=tip;grip.since=time;
      return {state:"carry",id:zone.id,preview:zone};
    }
    return {state:"aim",id:zone.id};
  }
  return {update,reset};
}

// These locations are for the numbered overlays. Only the camera's measured
// tips are passed to hit testing, kit editing, calibration and aiming.
export function createPenTagEstimates() {
  const trails=[[],[]];
  const maxBlankMs=140,maxShaftMs=210;
  const inFrame=p=>p && Number.isFinite(p.x) && Number.isFinite(p.y) && p.x>=0 && p.x<=1 && p.y>=0 && p.y<=1;
  const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
  function clear() { for(const trail of trails)trail.length=0; }
  function update(pens,time,shaftEstimates=[]) {
    const estimates=trails.map((trail,i)=>{
      const pen=pens[i],last=trail.at(-1);
      if(inFrame(pen)) {
        if(last && (time<=last.time || time-last.time>=maxShaftMs || distance(last,pen)>.18))trail.length=0;
        trail.push({x:pen.x,y:pen.y,time});
        if(trail.length>3)trail.shift();
        return null;
      }
      if(trail.length<2)return null;
      const age=time-last.time;
      if(age<0 || age>=maxShaftMs){trail.length=0;return null;}
      const first=trail[0],dt=last.time-first.time;
      // Stop a projected tip within 3.5% of the frame, even on a fast swing.
      const ahead=dt>0 && dt<120 ? Math.min(age,50)/dt : 0;
      const dx=(last.x-first.x)*ahead,dy=(last.y-first.y)*ahead;
      const scale=Math.min(1,.035/(Math.hypot(dx,dy)||1));
      let point={x:last.x+dx*scale,y:last.y+dy*scale};
      if(!inFrame(point))return null;
      let lifetime=maxBlankMs;
      const shaft=shaftEstimates[i];
      // Partial shafts can suggest a different endpoint after an occlusion.
      // They may extend a nearby display estimate, never move its number past
      // the same 3.5% bound used for the measured-travel projection above.
      if(inFrame(shaft) && distance(shaft,last)<=.035+1e-9 && distance(shaft,point)<=.035+.0004*age) {
        point=shaft;lifetime=maxShaftMs;
      }
      if(age>=lifetime || (inFrame(pens[1-i]) && distance(pens[1-i],point)<.045))return null;
      return {x:point.x,y:point.y,expires:last.time+lifetime};
    });
    if(estimates[0] && estimates[1] && distance(estimates[0],estimates[1])<.045)return [null,null];
    return estimates;
  }
  return {clear,update};
}

export function mountPenKit({onStrike=()=>{},onChange=()=>{},onSample=()=>{},onMark=()=>null,onApplyMarks=()=>{},frameAvailable=()=>true}={}) {
  const get=id=>document.getElementById(id);
  const scene=get("penScene"), rack=get("penZones"),editor=get("zoneEditor"),choice=get("zoneChoice"),sound=get("zoneSound");
  const video=get("penVideo"),mirror=get("penMirror"),trackMode=get("penTrackMode");
  const sampleButtons=[get("sampleLeft"),get("sampleRight")],tips=[get("penTip0"),get("penTip1")];
  const inputs={x:get("zoneX"),y:get("zoneY"),width:get("zoneWidth"),height:get("zoneHeight")};
  let record;
  try { record=JSON.parse(localStorage.getItem(storageKey)); } catch { /* The session can still play and edit. */ }
  const restored=restorePenLayout(record);
  let pieces=restored.zones,selected=pieces[0]?.id??null,editing=false,active=false,sampling=null,drag=null;
  const stageView = get("penStageView"), stageToggle = get("penStageToggle");
  const backgroundControls = [];
  let originalScroll = null, escapedStage = false;
  function setStageExpanded(expanded) {
    if (expanded === Boolean(originalScroll)) return;
    if (expanded) {
      originalScroll = {left:window.scrollX, top:window.scrollY};
      // Keep the live video attached while the controls outside the stage leave the tab order.
      for (let branch = stageView; branch !== document.body; branch = branch.parentElement) {
        for (const sibling of branch.parentElement.children) {
          if (sibling === branch || sibling.inert) continue;
          sibling.inert = true;
          backgroundControls.push(sibling);
        }
      }
      stageView.setAttribute("role","dialog");
      stageView.setAttribute("aria-modal","true");
    } else {
      for (const sibling of backgroundControls) sibling.inert = false;
      backgroundControls.length = 0;
      stageView.removeAttribute("aria-modal");
      stageView.setAttribute("role","group");
    }
    document.documentElement.classList.toggle("penStageExpanded",expanded);
    stageToggle.setAttribute("aria-expanded",String(expanded));
    putCameraText(stageToggle,expanded ? "Exit large stage" : "Expand stage");
    if (!expanded) {
      window.scrollTo(originalScroll);
      originalScroll = null;
    }
    stageToggle.focus({preventScroll:true});
  }
  stageToggle.addEventListener("click",() => setStageExpanded(!originalScroll));
  window.addEventListener("keydown",event => {
    if (event.key === "Escape") {
      // A held Escape must not repeat into the regular screen's Stop all shortcut.
      if (!event.repeat) escapedStage = Boolean(originalScroll);
      if (escapedStage) {
        event.preventDefault();
        event.stopPropagation();
        setStageExpanded(false);
      }
    }
    if (event.key !== "Tab" || !originalScroll) return;
    const controls = Array.from(stageView.querySelectorAll("button:enabled, input:enabled, [tabindex]"))
      .filter(node => node.tabIndex >= 0 && node.getClientRects().length);
    const first = controls[0], last = controls.at(-1);
    if (event.shiftKey ? document.activeElement === first : document.activeElement === last) {
      event.preventDefault();
      (event.shiftKey ? last : first).focus();
    }
  },true);
  function updateStageToggle() {
    stageToggle.hidden = editing || sampling !== null;
    if (stageToggle.hidden && originalScroll) setStageExpanded(false);
  }
  const kitSound=get("penKitSound");
  populateDrumBanks(kitSound,cameraLanguage,record?.voicing);
  let renderedBank=kitSound.value;
  const overrides=Object.create(null);
  for(const style of Object.keys(kitSounds)){
    const edits=Object.create(null);
    for(const {id} of pieces){
      const value=record?.voicingEdits?.[style]?.[id];
      if(style!=="studio" && sounds.has(value))edits[id]=value;
    }
    overrides[style]=edits;
  }
  function voice(piece){
    if(!piece)return null;
    const style=kitSound.value;
    return overrides[style][piece.id] ?? kitSounds[style][piece.sound] ?? piece.sound;
  }
  const surface=get("penSurface"),laneEditor=get("laneEditor"),laneAssignments=get("laneAssignments");
  // Existing sessions reopen their hand-positioned kit. New sessions start with full-height lanes.
  surface.value=record?.surface==="kit" || (record?.surface!=="lanes" && Array.isArray(record?.zones)) ? "kit" : "lanes";
  const laneSounds={};
  for(const [style,voicing] of Object.entries(kitSounds)) {
    laneSounds[style]=laneDefaults.map((sound,index)=>{
      const saved=record?.laneSounds?.[style]?.[index];
      return sounds.has(saved)?saved:(voicing[sound]??sound);
    });
  }
  const lanes=()=>surface.value==="lanes";
  const pickSound=piece=>lanes()?piece?.sound:voice(piece);
  const mixer=Object.create(null),undo=[],redo=[];
  let savedKits=[],presetName="";
  const validMixer=value=>({gain:Number.isFinite(value?.gain)?clamp(value.gain,0,1.5):1,muted:value?.muted===true});
  function restoreMixer(value) {
    for(const id of Object.keys(mixer))delete mixer[id];
    for(const id of [...pieces.map(piece=>piece.id),...laneDefaults.map((_sound,i)=>"lane-"+i)])mixer[id]=validMixer(value?.[id]);
  }
  restoreMixer(record?.mixer);
  try {
    const saved=JSON.parse(localStorage.getItem(libraryKey));
    if(Array.isArray(saved))savedKits=saved.slice(0,24).filter(item=>{
      try{return typeof item.name==="string" && item.name.length<=80 && Boolean(validatePenPreset(item));}catch{return false;}
    });
  } catch { /* Named kits remain available in this session. */ }
  const kitSnapshot=()=>JSON.stringify({version:1,zones:pieces,mirror:mirror.checked,voicing:kitSound.value,
    voicingEdits:overrides,surface:surface.value,laneSounds,mixer});
  function paintHistory() {
    if(get("undoKit"))get("undoKit").disabled=!undo.length;
    if(get("redoKit"))get("redoKit").disabled=!redo.length;
  }
  function remember(before=kitSnapshot()) {
    if(undo.at(-1)!==before)undo.push(before);
    if(undo.length>40)undo.shift();
    redo.length=0;paintHistory();
  }
  let activePieces=[],detectorZones,lastTips=[],samplePoint={x:.5,y:.5};
  const nodes=new Map(),timers=new Map();
  const moveButton=get("penMoveToggle"),moveStatus=get("penMoveStatus"),penMove=createPenMoveGesture();
  let moveEnabled=false,moveZone=null;
  mirror.checked=restored.mirror;
  const selectedPiece=()=>pieces.find(piece=>piece.id===selected);
  const mapPoint=point=>({...point,x:mirror.checked?1-point.x:point.x});
  const displayed=event=>{
    const box=scene.getBoundingClientRect();
    return {x:clamp((event.clientX-box.left)/box.width,0,1),y:clamp((event.clientY-box.top)/box.height,0,1)};
  };
  function updateGeometry() {
    activePieces=lanes()?laneSounds[kitSound.value].map((sound,i)=>({
      id:"lane-"+i,sound,x:i/laneDefaults.length,y:0,width:1/laneDefaults.length,height:1
    })):pieces;
    detectorZones=rawPenZones(activePieces,mirror.checked,!lanes());
  }
  let committedSnapshot=kitSnapshot();
  function save() {
    committedSnapshot=kitSnapshot();
    try {
      localStorage.setItem(storageKey,kitSnapshot());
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
    if(piece) sound.value=voice(piece);
    if(get("resetZone"))get("resetZone").disabled=!piece;
    if(get("swapZone")) {
      const target=get("swapZone"),prior=target.value;
      target.replaceChildren(new Option(cameraText("Choose another piece"),""));
      for(const other of pieces)if(other.id!==selected)target.add(new Option(soundName(voice(other)),other.id));
      if(pieces.some(other=>other.id===prior && other.id!==selected))target.value=prior;
      target.disabled=!piece || pieces.length<2;
      get("swapPositions").disabled=target.disabled;
    }
    if(get("zoneLevel")) {
      get("zoneLevel").disabled=!piece;get("zoneMute").disabled=!piece;
      const mix=mixer[piece?.id]??validMixer();
      get("zoneLevel").value=String(Math.round(mix.gain*100));get("zoneMute").checked=mix.muted;
      get("zoneLevelValue").textContent=Math.round(mix.gain*100)+"%";
    }
    get("addZone").disabled=pieces.length>=maxPieces;
  }
  function select(id) {
    selected=id;
    for(const [key,node] of nodes) {
      const chosen=editing && !lanes() && key===id;
      node.dataset.selected=String(chosen);
      const handle=node.querySelector(".sizeHandle");
      if(handle)handle.hidden=!chosen;
      if(editing && !lanes()) node.setAttribute("aria-pressed",String(chosen));
      else node.removeAttribute("aria-pressed");
    }
    paintFields();
  }
  function paintLaneFields() {
    laneAssignments.replaceChildren();
    for(const [i,id] of laneSounds[kitSound.value].entries()) {
      const label=document.createElement("label"),select=document.createElement("select");
      select.dataset.lane=String(i);
      label.append(cameraText("Lane")+" "+(i+1),select);
      populateDrumVoices(select,cameraLanguage,id);laneAssignments.append(label);
    }
  }
  function rebuild() {
    clearAim();nodes.clear();
    for(const timer of timers.values())clearTimeout(timer);
    timers.clear();updateGeometry();scene.dataset.surface=surface.value;
    rack.replaceChildren();choice.replaceChildren();
    for (const [i,piece] of activePieces.entries()) {
      const node=document.createElement("button");
      node.type="button";node.className="penZone";node.dataset.zone=piece.id;node.dataset.sound=pickSound(piece);
      node.dataset.family=drumVoices[node.dataset.sound].family;
      node.dataset.muted=String(mixer[piece.id]?.muted===true || mixer[piece.id]?.gain===0);
      const label=document.createElement("span");label.className="partName";label.textContent=soundName(pickSound(piece));
      const handle=document.createElement("span");handle.className="sizeHandle";handle.setAttribute("aria-hidden","true");
      node.append(label);
      if(!lanes())node.append(handle);
      node.setAttribute("aria-label",(i+1)+" · "+label.textContent);
      position(node,piece);nodes.set(piece.id,node);rack.append(node);
      choice.add(new Option((i+1)+" · "+label.textContent,piece.id));
    }
    select(selected);
    if(lanes())paintLaneFields();
    // Preset loading, file import and undo/redo also change the kit without
    // dispatching a DOM change event. Update pads without firing a test note.
    if(renderedBank!==kitSound.value) {
      renderedBank=kitSound.value;
      window.dispatchEvent(new Event("tihulu-drum-bank"));
    }
  }
  function editZone(id,patch,persist=true) {
    const index=pieces.findIndex(piece=>piece.id===id);
    if (index<0) return;
    if(persist)remember();
    const next=fitPenZone({...pieces[index],...patch});
    pieces[index]=next;position(nodes.get(id),next);paintFields();updateGeometry();
    if (persist) save();
    onChange();
  }
  function applyKitRecord(next) {
    finishDrag();cancelSampling();cancelPenMove();clearTips();
    const restored=restorePenLayout(next);
    pieces=restored.zones;mirror.checked=restored.mirror;scene.dataset.mirror=String(mirror.checked);
    kitSound.value=Object.hasOwn(kitSounds,next.voicing)?next.voicing:"studio";
    surface.value=next.surface==="lanes"?"lanes":"kit";
    for(const [style,voicing] of Object.entries(kitSounds)) {
      for(const id of Object.keys(overrides[style]))delete overrides[style][id];
      for(const piece of pieces) {
        const sound=next.voicingEdits?.[style]?.[piece.id];
        if(style!=="studio" && sounds.has(sound))overrides[style][piece.id]=sound;
      }
      laneSounds[style]=laneDefaults.map((sound,index)=>sounds.has(next.laneSounds?.[style]?.[index])?
        next.laneSounds[style][index]:(voicing[sound]??sound));
    }
    restoreMixer(next.mixer);
    selected=pieces.some(piece=>piece.id===selected)?selected:pieces[0]?.id??null;
    rebuild();describeMode();updateMoveButton();syncSampling();paintHistory();save();onChange();
  }
  function paintSavedKits() {
    const choice=get("savedPenKit");if(!choice)return;
    choice.replaceChildren(new Option(cameraText("Choose a saved kit"),""));
    for(const [index,item] of savedKits.entries())choice.add(new Option(item.name,String(index)));
    const index=savedKits.findIndex(item=>item.name===presetName);choice.value=index<0?"":String(index);
    get("loadPenKit").disabled=!savedKits.length;get("deletePenKit").disabled=!savedKits.length;
  }
  function persistSavedKits() {
    try {localStorage.setItem(libraryKey,JSON.stringify(savedKits));return true;}
    catch {putCameraText(get("penPresetStatus"),"Device storage is unavailable. Your kit will last for this session.");return false;}
  }
  function editLayout(action) {
    finishDrag();cancelPenMove();setEditing(true);remember();action();
    rebuild();updateMoveButton();save();onChange();
  }
  get("undoKit")?.addEventListener("click",()=>{
    if(!undo.length)return;
    finishDrag();setEditing(true);redo.push(kitSnapshot());applyKitRecord(JSON.parse(undo.pop()));
  });
  get("redoKit")?.addEventListener("click",()=>{
    if(!redo.length)return;
    finishDrag();setEditing(true);undo.push(kitSnapshot());applyKitRecord(JSON.parse(redo.pop()));
  });
  get("applyPenLayout")?.addEventListener("click",()=>editLayout(()=>{
    pieces=arrangePenLayout(pieces.length?pieces:defaultPenLayout(),get("penLayoutPreset").value);surface.value="kit";describeMode();
  }));
  get("resetZone")?.addEventListener("click",()=>{
    const piece=selectedPiece();if(!piece)return;
    const original=defaultPenLayout().find(zone=>zone.id===piece.id)??{x:.39,y:.40,width:.22,height:.18};
    editLayout(()=>{pieces=pieces.map(zone=>zone.id===piece.id?{...zone,...Object.fromEntries(dimensions.map(key=>[key,original[key]]))}:zone);});
  });
  get("swapPositions")?.addEventListener("click",()=>{
    const target=get("swapZone").value;if(!target || target===selected)return;
    editLayout(()=>{pieces=swapPenPositions(pieces,selected,target);});
  });
  get("zoneLevel")?.addEventListener("input",()=>{
    get("zoneLevelValue").textContent=get("zoneLevel").value+"%";
  });
  for(const id of ["zoneLevel","zoneMute"])get(id)?.addEventListener("change",()=>{
    if(!editing || !selected)return;remember();
    mixer[selected]={gain:clamp(Number(get("zoneLevel").value)/100,0,1.5),muted:get("zoneMute").checked};
    rebuild();save();onChange();
  });
  get("savePenKit")?.addEventListener("click",()=>{
    const name=get("penKitName").value.trim();
    if(!name || name.length>80){putCameraText(get("penPresetStatus"),"Enter a preset name of 1–80 characters.");return;}
    const item={format:"tihulu-air-drums",version:1,name,kit:JSON.parse(kitSnapshot())};
    const index=savedKits.findIndex(value=>value.name===name);
    if(index>=0)savedKits[index]=item;
    else if(savedKits.length<24)savedKits.push(item);
    else {putCameraText(get("penPresetStatus"),"You have 24 saved kits. Delete one to save another.");return;}
    presetName=name;paintSavedKits();
    if(persistSavedKits())putCameraText(get("penPresetStatus"),"Kit saved. Use the same name to update it.");
  });
  get("loadPenKit")?.addEventListener("click",()=>{
    const value=get("savedPenKit").value,item=value!==""?savedKits[Number(value)]:null;if(!item)return;
    setEditing(true);remember();applyKitRecord(validatePenPreset(item));presetName=item.name;get("penKitName").value=item.name;
    putCameraText(get("penPresetStatus"),"Kit loaded in silent edit mode. Choose Play kit when ready.");
  });
  get("deletePenKit")?.addEventListener("click",()=>{
    const value=get("savedPenKit").value;if(value==="")return;
    savedKits.splice(Number(value),1);presetName="";paintSavedKits();
    if(persistSavedKits())putCameraText(get("penPresetStatus"),"Saved kit removed. The current playing kit is unchanged.");
  });
  get("exportPenKit")?.addEventListener("click",()=>{
    const name=get("penKitName").value.trim()||"Air Drums";
    const blob=new Blob([JSON.stringify({format:"tihulu-air-drums",version:1,name,kit:JSON.parse(kitSnapshot())},null,2)],{type:"application/json"});
    const url=URL.createObjectURL(blob),link=document.createElement("a");link.href=url;link.download="Tihulu-Air-Drums.json";
    document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
  });
  get("importPenKit")?.addEventListener("change",async event=>{
    const file=event.target.files?.[0];event.target.value="";if(!file)return;
    try {
      if(file.size>524288)throw new Error(cameraLanguage==="tr"?"Set dosyası 512 KiB sınırını aşıyor.":"Kit files must be at most 512 KiB.");
      const value=JSON.parse(await file.text()),kit=validatePenPreset(value);
      setEditing(true);remember();applyKitRecord(kit);
      get("penKitName").value=typeof value.name==="string"?value.name.slice(0,80):"";
      putCameraText(get("penPresetStatus"),"Kit imported. Save it with a name to keep a separate copy.");
    } catch(error) {putCameraText(get("penPresetStatus"),error instanceof SyntaxError?"Choose a Tihulu Air Drums kit file.":error.message);}
  });
  const moveMessages={
    ready:"Hold one pen tip still over a piece to pick it up.",
    aim:"Keep the pen still to pick up this piece.",
    carry:"Move the pen, then hold still to place the piece.",
    placed:"Piece placed. Move the tip off the piece to pick up another.",
    ambiguous:"Show only one pen to move a piece.",
    lost:"Move cancelled. Hold one pen over a piece to try again."
  };
  function moveFeedback(state) {
    if(moveStatus.dataset.state===state)return;
    moveStatus.dataset.state=state;
    putCameraText(moveStatus,moveMessages[state] ?? "");
  }
  function restoreMovePreview() {
    if(!moveZone)return;
    const piece=pieces.find(p=>p.id===moveZone),node=nodes.get(moveZone);
    if(piece && node){position(node,piece);delete node.dataset.penMove;}
    moveZone=null;
  }
  function cancelPenMove() {
    const interrupted=moveZone!==null;
    restoreMovePreview();penMove.reset();
    if(moveEnabled)moveFeedback(interrupted ? "lost" : "ready");
  }
  function updateMoveButton() {
    get("penMoveControls").hidden=!editing || lanes();
    moveButton.disabled=!active || !editing || lanes() || sampling!==null || !pieces.length;
    if(moveButton.disabled && moveEnabled){cancelPenMove();moveEnabled=false;}
    moveButton.setAttribute("aria-pressed",String(moveEnabled));
    moveStatus.hidden=!moveEnabled;
  }
  moveButton.addEventListener("click",()=>{
    if(moveButton.disabled)return;
    cancelPenMove();moveEnabled=!moveEnabled;updateMoveButton();
    if(moveEnabled)moveFeedback("ready");
  });
  function handlePenMove(pens,time) {
    if(!moveEnabled || drag || sampling!==null)return;
    const candidates=selectedPiece() ? [...pieces.filter(p=>p.id!==selected),selectedPiece()] : pieces;
    const next=penMove.update(pens.map((p,i)=>p && {...mapPoint(p),id:p.id??i}),time,candidates);
    if(next.id!==moveZone)restoreMovePreview();
    if(next.commit) {
      const index=pieces.findIndex(p=>p.id===next.commit.id);
      if(index>=0){remember();pieces[index]=next.commit;position(nodes.get(next.commit.id),next.commit);paintFields();updateGeometry();save();onChange();}
    } else if(next.id) {
      moveZone=next.id;
      const node=nodes.get(moveZone);node.dataset.penMove=next.state;
      if(next.preview) {
        if(selected!==moveZone)select(moveZone);
        position(node,next.preview);
      }
    }
    moveFeedback(next.state);
  }
  let references=[null,null],lastMeasured=[null,null];
  const pendingTips=[0,1].map(i=>{
    const marker=document.createElement("span");marker.id="penPending"+i;marker.className="penPendingTip";
    marker.setAttribute("aria-hidden","true");marker.hidden=true;scene.append(marker);return marker;
  });
  const tagEstimates=createPenTagEstimates();
  const hitCounts=[0,0];
  function paintPenStatus(index,state,target="") {
    const node=get("penLive"+index);if(!node)return;
    node.dataset.state=state;
    const label=state==="live"?"Tracked":state==="estimated"?"Brief gap":active?"Searching":"Camera off";
    const text=(index+1)+" · "+cameraText(label)+(target?" · "+target:"")+" · "+hitCounts[index]+" "+cameraText("hits");
    if(node.textContent!==text)node.textContent=text;
  }
  const estimateNodes=tips.map((tip,i)=>{
    const node=tip.cloneNode(false);
    node.id="penEstimate"+i;node.classList.remove("penTip");node.classList.add("penEstimate");
    node.dataset.state="estimated";node.textContent=String(i+1);scene.append(node);return node;
  });
  const expiryTimers=[null,null];
  function hideEstimate(i) {
    clearTimeout(expiryTimers[i]);expiryTimers[i]=null;estimateNodes[i].hidden=true;
  }
  function clearEstimates() {
    tagEstimates.clear();estimateNodes.forEach((_node,i)=>hideEstimate(i));
  }
  function paintEstimate(i,estimate) {
    const node=estimateNodes[i];
    if(!estimate || performance.now()>=estimate.expires){if(!node.hidden)hideEstimate(i);return;}
    const point=mapPoint(estimate);
    node.style.left=point.x*100+"%";node.style.top=point.y*100+"%";node.hidden=false;
    if(Number(node.dataset.expires)===estimate.expires && expiryTimers[i]!==null)return;
    node.dataset.expires=String(estimate.expires);
    clearTimeout(expiryTimers[i]);
    expiryTimers[i]=setTimeout(()=>{
      hideEstimate(i);paintPending();
    },Math.max(0,estimate.expires-performance.now()));
  }
  function paintPending(){
    pendingTips.forEach((marker,i)=>{
      const ref=references[i],last=lastMeasured[i];
      // An old location in the live shaft view can look like a pen stuck to the room.
      // Classic close-up tracking still offers its dashed return marker.
      marker.hidden=trackMode.value==="shaft" || !active || !ref || Boolean(lastTips[i]) || !estimateNodes[i].hidden || sampling!==null;
      if(marker.hidden)return;
      const p=mapPoint(last || ref);marker.style.left=p.x*100+"%";marker.style.top=p.y*100+"%";
      marker.textContent=cameraText((i+1)+" · searching");
    });
  }
  function setReferences(next){
    next=[next?.[0]??null,next?.[1]??null];
    for(let i=0;i<2;i++)if(references[i]!==next[i])lastMeasured[i]=null;
    references=next;paintPending();
  }
  let aimed=[null,null];
  function clearAim() {
    for(const id of aimed)if(id)nodes.get(id)?.removeAttribute("data-aimed");
    for(const tip of tips)delete tip.dataset.targetLabel;
    aimed=[null,null];
  }
  function aimAt(i,id) {
    if(aimed[i]===id)return;
    const old=aimed[i];aimed[i]=id;
    if(old && !aimed.includes(old))nodes.get(old)?.removeAttribute("data-aimed");
    const node=nodes.get(id);
    if(node) {
      node.dataset.aimed="true";
      tips[i].dataset.targetLabel=node.querySelector(".partName").textContent;
    } else delete tips[i].dataset.targetLabel;
  }
  const impacts=tips.map(()=>{
    const ring=document.createElement("i");ring.className="penImpact";ring.hidden=true;
    ring.setAttribute("aria-hidden","true");scene.append(ring);return ring;
  });
  function clearTips() {
    clearEstimates();
    clearAim();
    for(const ring of impacts){ring.getAnimations?.().forEach(a=>a.cancel());ring.hidden=true;}
    for(const el of searchWindows)el.hidden=true;
    cancelPenMove();
    lastTips=[];for(const node of tips){node.hidden=true;node.dataset.state="missing";delete node.dataset.x;delete node.dataset.y;}
    for(let i=0;i<2;i++)paintPenStatus(i,"missing");
    paintPending();
  }
  const searchWindows=[0,1].map(i=>{
    const el=document.createElement("span");el.className="penSearchWindow";el.textContent=String(i+1);
    el.hidden=true;el.setAttribute("aria-hidden","true");scene.append(el);return el;
  });
  function renderTips(pens,time=performance.now(),regions=[],shaftEstimates=[]) {
    lastTips=pens??[];
    const canEstimate=active && !editing && sampling===null && !document.hidden;
    if(!canEstimate)tagEstimates.clear();
    const estimates=canEstimate ? tagEstimates.update(lastTips,time,shaftEstimates) : [];
    for(let i=0;i<tips.length;i++) {
      const node=tips[i],pen=lastTips[i];
      paintEstimate(i,estimates[i]);
      aimAt(i,active && !editing && sampling===null && pen ? penStrikeTarget(pen,detectorZones) : null);
      if (!active || !pen || !Number.isFinite(pen.x) || !Number.isFinite(pen.y)) {
        node.hidden=true;node.dataset.state=references[i] ? "searching" : "missing";delete node.dataset.x;delete node.dataset.y;
        paintPenStatus(i,estimates[i]?"estimated":"missing");continue;
      }
      if(references[i])lastMeasured[i]=pen;
      node.dataset.state="live";const point=mapPoint(pen);
      node.style.left=point.x*100+"%";node.style.top=point.y*100+"%";
      node.dataset.nearRight=String(point.x>.73);
      node.dataset.x=String(pen.x);node.dataset.y=String(pen.y);node.hidden=false;
      paintPenStatus(i,"live",node.dataset.targetLabel??"");
    }
    paintPending();
    searchWindows.forEach((el,i)=>{
      const box=regions[i];el.hidden=!active || Boolean(pens[i]) || !estimateNodes[i].hidden || !box || sampling!==null;
      if(!el.hidden){el.style.left=(mirror.checked ? 1-box.x-box.width : box.x)*100+"%";
        el.style.top=box.y*100+"%";el.style.width=box.width*100+"%";el.style.height=box.height*100+"%";}
    });
    if(active)handlePenMove(lastTips,time);
    return estimates;
  }
  function flash(id,penId,velocity) {
    const node=nodes.get(id);
    if (!node) return;
    if(Number.isInteger(penId) && penId>=0 && penId<2) {
      hitCounts[penId]++;paintPenStatus(penId,"live",soundName(pickSound(activePieces.find(piece=>piece.id===id))));
    }
    if(Number.isFinite(velocity))node.dataset.velocity=String(Math.round(clamp(velocity,0,1)*127));
    const ring=impacts[penId],pen=lastTips[penId];
    if(ring && pen && ring.animate) {
      const point=mapPoint(pen);ring.getAnimations().forEach(a=>a.cancel());ring.hidden=false;
      ring.style.left=point.x*100+"%";ring.style.top=point.y*100+"%";
      const pulse=ring.animate([{opacity:1,transform:"translate(-50%,-50%) scale(.55)"},{opacity:0,transform:"translate(-50%,-50%) scale(1.6)"}],180);
      pulse.onfinish=()=>{ring.hidden=true;};
    }
    clearTimeout(timers.get(id));node.dataset.hit="true";
    timers.set(id,setTimeout(()=>{node.dataset.hit="false";timers.delete(id);},60));
  }
  const snapshot=get("penSampleFrame");
  const snapshotContext=snapshot.getContext("2d",{willReadFrequently:true});
  let frozenPixels=null,markOutline=false,markedTip=null,locating=false,zoom=null;
  let guide=null;
  const savedMarker=document.createElement("span");
  savedMarker.className="penSavedMark";savedMarker.hidden=true;savedMarker.setAttribute("aria-hidden","true");
  scene.append(savedMarker);
  const fullFrame=document.createElement("canvas");
  function sampledPoint(display){
    const raw=mapPoint(display);
    return zoom ? {x:zoom.x+raw.x*zoom.width,y:zoom.y+raw.y*zoom.height} : raw;
  }
  const markButton=get("penMarkOutline");
  const tipMarker=document.createElement("span");
  tipMarker.className="sampleCursor markedTip";tipMarker.hidden=true;tipMarker.setAttribute("aria-hidden","true");scene.append(tipMarker);
  const cursor=document.createElement("span");
  cursor.className="sampleCursor";cursor.setAttribute("aria-hidden","true");cursor.hidden=true;scene.append(cursor);
  function paintSample() {
    cursor.hidden=sampling===null;snapshot.hidden=sampling===null;
    get("penRetake").hidden=sampling===null;
    get("penGuide").hidden=sampling!==null;
    get("penCancelSample").hidden=sampling===null;
    get("penFinishOne").hidden=sampling===null || !guide || guide.slots.length!==2 || guide.refs.length!==1;
    markButton.hidden=sampling===null || locating || guide!==null;
    savedMarker.hidden=!guide?.refs.length;
    if(!savedMarker.hidden){
      putCameraText(savedMarker,"1 · marked");
      const first=mapPoint(guide.refs[0].tip);
      savedMarker.style.left=first.x*100+"%";savedMarker.style.top=first.y*100+"%";
    }
    markButton.setAttribute("aria-pressed",String(markOutline));
    tipMarker.hidden=sampling===null || !markedTip;
    if(markedTip){tipMarker.style.left=markedTip.x*100+"%";tipMarker.style.top=markedTip.y*100+"%";}
    if(sampling===null){
      if(frozenPixels){fullFrame.width=1;snapshot.width=1;}
      guide=null;savedMarker.hidden=true;frozenPixels=null;markOutline=false;markedTip=null;locating=false;zoom=null;tipMarker.hidden=true;
    }
    if (!cursor.hidden) {cursor.style.left=samplePoint.x*100+"%";cursor.style.top=samplePoint.y*100+"%";}
    scene.dataset.sampling=String(sampling!==null);updateStageToggle();updateMoveButton();paintPending();
    sampleButtons.forEach((button,index)=>button.setAttribute("aria-pressed",String(sampling===index)));
  }
  function cancelSampling() {
    if (sampling===null) return;
    sampling=null;paintSample();syncSampling();onChange();
  }
  const guideSteps=[
    ["Pen 1 · tap its free striking tip.","Pen 1 · tap farther along the same shaft, toward your hand."],
    ["Pen 2 · tap its free striking tip.","Pen 2 · tap farther along the same shaft, toward your hand."]
  ];
  function guideStep(){
    putCameraText(get("penSampleStatus"),guideSteps[sampling][markedTip ? 1 : 0]);
  }
  function finishGuide(){
    const completed=guide;
    if(!completed?.refs.length)return;
    sampling=null;paintSample();onApplyMarks(completed.slots,completed.refs);
    putCameraText(get("penSampleStatus"),"Watch for a solid number at each live tip. Tap down, then lift slightly for the next hit.");
  }
  function markGuidePoint(point){
    samplePoint=point;
    if(!markedTip){
      markedTip=point;paintSample();guideStep();return;
    }
    const ref=onMark(frozenPixels,sampledPoint(markedTip),sampledPoint(point));
    markedTip=null;
    if(!ref){
      paintSample();
      putCameraText(get("penSampleStatus"),"Could not see a shaft between those points. Tap the free tip and a point farther down the same pen, or retake the frame.");
      return;
    }
    const first=guide.refs[0];
    if(first && Math.hypot(first.tip.x-ref.tip.x,first.tip.y-ref.tip.y)<.03 &&
       Math.hypot(first.barrel.x-ref.barrel.x,first.barrel.y-ref.barrel.y)<.05){
      paintSample();putCameraText(get("penSampleStatus"),"Both marks are on the same pen. Tap the free tip of the other pen.");return;
    }
    guide.refs.push(ref);
    if(guide.refs.length===guide.slots.length){finishGuide();return;}
    // The visible guide line belongs to the frozen preview. Samples continue
    // reading frozenPixels so the annotation cannot become part of pen 2.
    snapshotContext.save();
    snapshotContext.strokeStyle="#a8f5d5";snapshotContext.lineWidth=Math.max(2,snapshot.width/240);
    snapshotContext.setLineDash([snapshotContext.lineWidth*2,snapshotContext.lineWidth]);
    snapshotContext.beginPath();snapshotContext.moveTo(ref.tip.x*snapshot.width,ref.tip.y*snapshot.height);
    snapshotContext.lineTo(ref.barrel.x*snapshot.width,ref.barrel.y*snapshot.height);
    snapshotContext.stroke();snapshotContext.restore();
    sampling=guide.slots[guide.refs.length];samplePoint={x:.5,y:.5};paintSample();guideStep();
  }
  function sample(point) {
    if (sampling===null || !active) return;
    const index=sampling;
    if(guide!==null){markGuidePoint(point);return;}
    if(locating && !zoom){
      // The displayed zoom and subsequent pointer coordinates refer to the same
      // frozen, unmirrored source image, including on a mirrored front camera.
      const raw=mapPoint(point),size=1/3;
      zoom={x:clamp(raw.x-size/2,0,1-size),y:clamp(raw.y-size/2,0,1-size),width:size,height:size};
      fullFrame.width=snapshot.width;fullFrame.height=snapshot.height;
      fullFrame.getContext("2d").putImageData(frozenPixels,0,0);
      snapshotContext.drawImage(fullFrame,zoom.x*fullFrame.width,zoom.y*fullFrame.height,
        size*fullFrame.width,size*fullFrame.height,0,0,snapshot.width,snapshot.height);
      samplePoint={x:.5,y:.5};paintSample();
      putCameraText(get("penSampleStatus"),"Close-up: tap the free striking tip, then the middle of the same pen.");
      return;
    }
    if(markOutline && !markedTip){
      markedTip=point;samplePoint=point;paintSample();
      putCameraText(get("penSampleStatus"),"Tip marked. Tap the middle of the same visible shaft.");
      return;
    }
    const method=onSample(index,sampledPoint(markedTip || point),frozenPixels,markOutline ? sampledPoint(point) : null,locating);
    if (method===false) {
      samplePoint=point;
      if(markOutline)markedTip=null;
      paintSample();
      putCameraText(get("penSampleStatus"),markOutline
        ? "The two points need to follow a visible shaft. Mark its free tip again, then its middle."
        : "Tap the barrel, or choose Mark tip and shaft for a faint pen.");
      return;
    }
    sampling=null;paintSample();
    putCameraText(get("penSampleStatus"),method==="closeup" ? "Close-up saved. The dashed number marks the reference. A solid number follows the live tip."
      : method==="outline" ? "Shaft outline saved. Move the pen to check its numbered cursor."
      : "Color saved. Select a pen to sample it again.");
  }
  function syncSampling() {
    if(!active)cancelSampling();
    get("penFind").disabled=!active || guide!==null;
    get("penGuide").disabled=!active;
    sampleButtons.forEach(button=>button.disabled=!active || guide!==null);
    putCameraText(get("penModeHint"),"Show the full visible shaft. If the cursor follows your grip, choose Upper end or Lower end.");
    if(sampling===null){
      const saved=references.some(Boolean);
      const tipHelp=saved && trackMode.value==="shaft" ? "A number follows each visible pen tip. If a number drifts, mark the tip and shaft again."
        : saved ? "A dashed number marks a saved location. A solid number follows a live pen."
        : "Choose Mark both pens to mark their tips and shafts on one still frame.";
      putCameraText(get("penSampleStatus"),active ? tipHelp : saved ? "Start the camera to use your saved pen references."
        : "Start the camera with both pens in view.");
    }
  }
  function freezeForSample(index,find=false,slots=null) {
    if(!active || !frameAvailable() || video.readyState<2 || !video.videoWidth || !video.videoHeight || video.srcObject?.getVideoTracks()[0]?.muted) {
      putCameraText(get("penSampleStatus"),"Waiting for a camera frame. Try again when you see the pen.");
      return;
    }
    // Save the very image shown to the player. Tapping a moving live feed can
    // otherwise sample a different place in a later, downscaled tracking frame.
    const scale=Math.min(1,960/Math.max(video.videoWidth,video.videoHeight));
    snapshot.width=Math.max(1,Math.round(video.videoWidth*scale));
    snapshot.height=Math.max(1,Math.round(video.videoHeight*scale));
    try {
      snapshotContext.drawImage(video,0,0,snapshot.width,snapshot.height);
      frozenPixels=snapshotContext.getImageData(0,0,snapshot.width,snapshot.height);
    } catch {
      cancelSampling();
      putCameraText(get("penSampleStatus"),"Waiting for a camera frame. Try again when you see the pen.");
      return;
    }
    guide=slots ? {slots,refs:[]} : null;sampling=index;markOutline=find;markedTip=null;locating=find;zoom=null;samplePoint=lastTips[index] ? mapPoint(lastTips[index]) : {x:.5,y:.5};
    finishDrag();paintSample();syncSampling();onChange();scene.focus({preventScroll:true});
    if(guide){guideStep();return;}
    putCameraText(get("penSampleStatus"),find ? "Tap where you see the missing pen to enlarge that part of the picture." : "Frame paused. Tap this pen in the picture, or use arrow keys and Enter.");
  }
  get("penGuide").addEventListener("click",()=>freezeForSample(0,false,[0,1]));
  get("penFinishOne").addEventListener("click",finishGuide);
  get("penCancelSample").addEventListener("click",cancelSampling);
  get("penFind").addEventListener("click",()=>{
    const index=lastTips[0] ? 1 : 0;freezeForSample(index,true);
  });
  markButton.addEventListener("click",()=>{
    if(sampling===null)return;
    markOutline=!markOutline;markedTip=null;paintSample();scene.focus();
    putCameraText(get("penSampleStatus"),markOutline ? "Tap the free tip of this pen in the paused picture."
      : "Frame paused. Tap this pen in the picture, or use arrow keys and Enter.");
  });
  get("penRetake").addEventListener("click",()=>{if(sampling!==null)freezeForSample(guide ? guide.slots[0] : sampling,locating,guide?.slots);});
  sampleButtons.forEach((button,index)=>button.addEventListener("click",()=>{
    if(sampling===index){cancelSampling();syncSampling();return;}
    freezeForSample(index,locating,!locating && trackMode.value==="shaft" ? [index] : null);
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
    if(old.moved) {
      if(event && event.type!=="pointerup") {
        const index=pieces.findIndex(piece=>piece.id===old.id);
        if(index>=0){pieces[index]=old.piece;position(node,old.piece);paintFields();updateGeometry();onChange();}
      } else {remember(old.before);save();}
    }
  }
  function describeMode() {
    let hint;
    if(lanes())hint=editing?"Choose the four sounds from left to right, then return to Play kit.":"Aim left or right to choose a lane. Tap down at any height and lift slightly to play again.";
    else hint=editing?"Editing is silent. Move or resize the pieces, then choose Play kit to strike.":"Tap down at the highlighted drum or just above it. Lift slightly to repeat, or move sideways on the lift to change drums.";
    putCameraText(get("penInstructions"),hint);
    editor.hidden=!editing || lanes();laneEditor.hidden=!editing || !lanes();
    if(get("kitEditTools"))get("kitEditTools").hidden=!editing;
  }
  function setEditing(value) {
    if (editing===value) return;
    finishDrag();cancelSampling();cancelPenMove();editing=value;updateStageToggle();updateMoveButton();editor.hidden=!value;scene.dataset.editing=String(value);
    get("penPlay").setAttribute("aria-pressed",String(!value));get("penEdit").setAttribute("aria-pressed",String(value));
    describeMode();select(selected);syncSampling();onChange();
  }
  get("penPlay").addEventListener("click",()=>setEditing(false));
  get("penEdit").addEventListener("click",()=>setEditing(true));
  const gainFor=id=>{const mix=mixer[id]??validMixer();return mix.muted?0:mix.gain;};
  const velocityFor=(id,velocity)=>{
    return clamp(velocity*gainFor(id),0,1);
  };
  function playPiece(piece) {
    const gain=gainFor(piece.id);
    if(gain>0 && onStrike(pickSound(piece),.85,gain)!==false)flash(piece.id);
  }
  rack.addEventListener("pointerdown",event=>{
    const node=event.target.closest("[data-zone]");if (!node || event.button!==0) return;
    const piece=activePieces.find(item=>item.id===node.dataset.zone);
    if (!piece) return;
    event.preventDefault();
    if (!editing) {playPiece(piece);return;}
    if(lanes()){laneAssignments.querySelector('[data-lane="'+piece.id.slice(5)+'"]')?.focus();return;}
    if(drag) return;
    cancelPenMove();select(piece.id);node.focus({preventScroll:true});
    drag={id:piece.id,pointerId:event.pointerId,origin:displayed(event),piece:{...piece},before:kitSnapshot(),resize:event.target.classList.contains("sizeHandle"),moved:false};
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
    if(editing && lanes())laneAssignments.querySelector('[data-lane="'+node.dataset.zone.slice(5)+'"]')?.focus();
    else if(editing){cancelPenMove();select(node.dataset.zone);}
    else {const piece=activePieces.find(piece=>piece.id===node.dataset.zone);if(piece)playPiece(piece);}
  });
  function direction(key,amount) {
    return {ArrowLeft:{x:-amount,y:0},ArrowRight:{x:amount,y:0},ArrowUp:{x:0,y:-amount},ArrowDown:{x:0,y:amount}}[key];
  }
  rack.addEventListener("keydown",event=>{
    if (!editing || lanes() || sampling!==null) return;
    const node=event.target.closest("[data-zone]"),delta=direction(event.key,event.shiftKey ? .05 : .01);
    if(!node || !delta) return;
    event.preventDefault();event.stopPropagation();cancelPenMove();select(node.dataset.zone);
    const piece=selectedPiece();
    editZone(piece.id,event.altKey ? {width:clamp(piece.width+delta.x,.04,1-piece.x),height:clamp(piece.height+delta.y,.04,1-piece.y)} :
      {x:piece.x+delta.x,y:piece.y+delta.y});
  });
  get("penKit").addEventListener("keydown",event=>{
    if((editing || sampling!==null) && drumKit.some(drum=>drum.key===event.key.toLowerCase()))event.stopPropagation();
  });
  choice.addEventListener("change",()=>{finishDrag();cancelPenMove();select(choice.value);});
  for(const [key,input] of Object.entries(inputs)) input.addEventListener("change",()=>{
    if(!editing || !selected) return;
    const value=input.valueAsNumber;
    if(!Number.isFinite(value)){paintFields();return;}
    cancelPenMove();editZone(selected,{[key]:value/100});
  });
  sound.addEventListener("change",()=>{
    if(!editing || !selected || !sounds.has(sound.value))return;
    cancelPenMove();remember();
    const piece=selectedPiece(),style=kitSound.value;
    if(style==="studio")piece.sound=sound.value;
    else overrides[style][piece.id]=sound.value;
    rebuild();save();onChange();
  });
  get("addZone").addEventListener("click",()=>{
    if (!editing || pieces.length>=maxPieces) return;
    cancelPenMove();remember();
    const nextSound=drumKit.find(drum=>!pieces.some(piece=>piece.sound===drum.id))?.id ?? sound.value ?? "snare";
    const id=crypto.randomUUID?.()??"piece-"+Date.now().toString(36)+"-"+Math.random().toString(36).slice(2);
    pieces.push({id,sound:nextSound,x:.39,y:.40,width:.22,height:.18});selected=id;
    rebuild();updateMoveButton();save();onChange();nodes.get(id).focus({preventScroll:true});
  });
  get("removeZone").addEventListener("click",()=>{
    const index=pieces.findIndex(piece=>piece.id===selected);if(!editing || index<0)return;
    cancelPenMove();finishDrag();remember();clearTimeout(timers.get(selected));timers.delete(selected);
    for(const edits of Object.values(overrides))delete edits[selected];
    delete mixer[selected];pieces.splice(index,1);selected=pieces[Math.min(index,pieces.length-1)]?.id??null;
    rebuild();updateMoveButton();save();onChange();
  });
  mirror.addEventListener("change",()=>{
    finishDrag();remember(committedSnapshot);cancelSampling();cancelPenMove();scene.dataset.mirror=String(mirror.checked);
    updateGeometry();clearTips();save();onChange();
  });
  surface.addEventListener("change",()=>{
    finishDrag();remember(committedSnapshot);cancelSampling();cancelPenMove();moveEnabled=false;clearTips();
    rebuild();describeMode();updateMoveButton();syncSampling();save();onChange();
  });
  laneAssignments.addEventListener("change",event=>{
    const select=event.target.closest("select[data-lane]");
    if(!editing || !lanes() || !select || !sounds.has(select.value))return;
    const index=Number(select.dataset.lane);
    if(!Number.isInteger(index) || index<0 || index>=laneDefaults.length)return;
    remember();
    laneSounds[kitSound.value][index]=select.value;
    rebuild();save();onChange();
    laneAssignments.querySelector('[data-lane="'+index+'"]')?.focus({preventScroll:true});
  });
  kitSound.addEventListener("change",()=>{
    if(!Object.hasOwn(kitSounds,kitSound.value))kitSound.value="studio";
    finishDrag();remember(committedSnapshot);cancelPenMove();rebuild();save();onChange();
  });
  trackMode.addEventListener("change",()=>{cancelSampling();cancelPenMove();syncSampling();describeMode();});
  function setCameraActive(value) {
    active=Boolean(value);scene.dataset.live=String(active);
    if(!active){cancelSampling();clearTips();}
    updateMoveButton();syncSampling();paintPending();
  }
  function setAspect(ratio) {
    if (Number.isFinite(ratio) && ratio>0) scene.style.setProperty("--pen-aspect",String(ratio));
  }
  function fitVideo(){if(video.videoWidth && video.videoHeight)setAspect(video.videoWidth/video.videoHeight);}
  video.addEventListener("loadedmetadata",fitVideo);video.addEventListener("resize",fitVideo);
  function translate() {
    finishDrag();cancelPenMove();
    populateDrumBanks(kitSound,cameraLanguage,kitSound.value);
    populateDrumVoices(sound,cameraLanguage,sound.value);
    rebuild();syncSampling();describeMode();paintSavedKits();paintHistory();
  }
  scene.dataset.mirror=String(mirror.checked);translate();setCameraActive(false);
  window.addEventListener("tihulu-camera-language",translate);
  document.addEventListener("visibilitychange",()=>{if(document.hidden)clearEstimates();});
  window.addEventListener("pagehide",()=>{finishDrag();cancelSampling();clearTips();});
  window.addEventListener("tihulu-drum-reset-stats",()=>{
    hitCounts.fill(0);for(let i=0;i<2;i++)paintPenStatus(i,lastTips[i]?"live":"missing",tips[i].dataset.targetLabel??"");
  });
  return {get zones(){return detectorZones;},get editing(){return editing;},get mirror(){return mirror.checked;},
    get sampling(){return sampling;},toStage:mapPoint,toSource:mapPoint,soundFor:id=>pickSound(activePieces.find(piece=>piece.id===id)),
    renderTips,clearTips,flash,velocityFor,gainFor,setCameraActive,setAspect,setReferences,cancelSampling};
}
