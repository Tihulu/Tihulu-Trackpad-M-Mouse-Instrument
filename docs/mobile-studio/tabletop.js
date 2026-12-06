// SPDX-License-Identifier: AGPL-3.0-or-later
const parts = ['chords','drums','air','helper','chords2','drums2'];
const padSeats = ['chords','drums','chords2','drums2'];
const basePart=part=>part.replace(/2$/,'');
const headings = {chords:'chordPads',drums:'drumPads',air:'airTitle',helper:'helperTitle'};
const startAngles = {chords:0,drums:180,air:90,helper:270,chords2:180,drums2:0};
const angles = [0,90,180,270];
const helperTargets = ['off','pitch','expression','filter','vibrato','sustain'];

export function tablePreferences(value) {
  const seats={};
  for (const part of parts) seats[part]={
    visible:typeof value?.seats?.[part]?.visible==='boolean'?value.seats[part].visible:!part.endsWith('2'),
    angle:angles.includes(value?.seats?.[part]?.angle) ? value.seats[part].angle : startAngles[part],
  };
  return {enabled:value?.enabled===true,editGroup:value?.editGroup===1?1:0,seats,helperAxes:Object.fromEntries(['x','y'].map((axis,index)=>
    [axis,helperTargets.includes(value?.helperAxes?.[axis]) ? value.helperAxes[axis] : ['pitch','expression'][index]]))};
}

// Input and result use screen-right / screen-up coordinates. Undo the CSS
// clockwise quarter-turn so the musician's own right is always positive X.
export function seatAxes(x,y,angle) {
  if (angle===90) return {x:1-y,y:x};
  if (angle===180) return {x:1-x,y:1-y};
  if (angle===270) return {x:y,y:1-x};
  return {x,y};
}

export function surfacePoint(event,surface,angle) {
  const box=surface.getBoundingClientRect(), unit=v=>Math.min(1,Math.max(0,v));
  return seatAxes(unit((event.clientX-box.left)/box.width),unit(1-(event.clientY-box.top)/box.height),angle);
}

export function createTabletop({settings,translate,save,enter,exit,renderBank,bankSignature,openBank,
                                releasePart,engine,perform,bindHold,active}) {
  const t=translate, state=settings.tabletop;
  const el=id=>document.getElementById(id);
  const stage=el('table-stage'), layout=el('table-layout');
  const seats=new Map(), previousBanks=new Map();
  const originals=[], testOwners=new Set();
  let helperPointer=null, helperPoint=null, helperVersion=0;

  const seatName=part=>t(headings[basePart(part)])+(part.endsWith('2')?' 2':(padSeats.includes(part)?' 1':''));
  function relocate(node,destination) {
    const marker=document.createComment(node.id);
    node.replaceWith(marker);destination.append(node);originals.push([node,marker]);
  }
  function enable(enabled) {
    state.enabled=enabled;
    if (enabled) {
      enter();
      relocate(el('surface'),el('table-air-body'));
      relocate(el('note-readout'),el('table-air-meter'));
    } else {
      clearHelper();
      for(const [node,marker] of originals) marker.replaceWith(node);
      originals.length=0; previousBanks.clear();
      exit();
    }
    document.body.classList.toggle('table-playing',enabled);
    stage.hidden=!enabled;
    el('table-toggle').setAttribute('aria-pressed',String(enabled));
    el('table-toggle').textContent=t(enabled?'tableLeave':'tableEnter');
    document.body.classList.remove('table-setup-open');
    el('table-setup').setAttribute('aria-expanded','false');
    if (enabled) refresh();
    save();
  }
  function clearPoint() {
    helperVersion++;helperPointer=null;helperPoint=null;
    for (const axis of ['x','y']) engine.releaseControl('helper','table-'+axis);
    const surface=el('table-helper-surface');
    surface.classList.remove('active');
    el('table-helper-dot').style.cssText='';
  }
  function clearHelper() {
    clearPoint();
    for (const owner of testOwners) engine.helperTestOff(owner);
    testOwners.clear();
    el('table-helper-note').setAttribute('aria-pressed','false');
  }
  function release(part,reason) {
    if(part==='helper') clearHelper();
    else releasePart(part,reason);
  }
  function paintSeat(part) {
    const pref=state.seats[part], {card,checkbox,orientation,rotate}=seats.get(part);
    card.hidden=!pref.visible;
    card.dataset.angle=String(pref.angle);
    card.style.setProperty('--seat-angle',pref.angle+'deg');
    card.style.setProperty('--camera-angle',-pref.angle+'deg');
    checkbox.checked=pref.visible;orientation.value=String(pref.angle);
    rotate.textContent='↻ '+pref.angle+'°';
    rotate.setAttribute('aria-label',seatName(part)+' · '+t('tableRotate')+' · '+pref.angle+'°');
    stage.querySelector('.table-grid').dataset.count=String(parts.filter(p=>state.seats[p].visible).length);
    el('table-empty').hidden=parts.some(p=>state.seats[p].visible);
  }
  function rotateSeat(part,angle) {
    release(part,"rotate");
    state.seats[part].angle=angle;paintSeat(part);save();
  }
  function text() {
    el('table-toggle').textContent=t(state.enabled?'tableLeave':'tableEnter');
    for (const part of parts) {
      const {name,orientation,heading}=seats.get(part);
      name.textContent=seatName(part);
      orientation.setAttribute('aria-label',seatName(part)+' · '+t('tableAngle'));
      heading.textContent=seatName(part);
      paintSeat(part);
    }
    for (const axis of ['x','y']) {
      const menu=el('table-helper-'+axis);
      menu.replaceChildren(...helperTargets.map(value=>new Option(t(value),value)));
      menu.value=state.helperAxes[axis];
      el('table-helper-mirror-'+axis).checked=settings.helperMirrors[axis];
    }
  }
  function refresh() {
    if(!state.enabled)return;
    for(const part of padSeats) {
      const key=bankSignature(part);
      if(previousBanks.get(part)===key)continue;
      releasePart(part);
      renderBank(el('table-'+part+'-pads'),part);previousBanks.set(part,key);
    }
  }
  for(const part of parts) {
    const card=document.createElement('section');
    card.className='table-seat instrument';card.dataset.mode=basePart(part);card.dataset.seat=part;
    card.setAttribute('aria-labelledby','table-heading-'+part);
    const face=document.createElement('div');face.className='table-face';
    const header=document.createElement('div');header.className='table-seat-heading';
    const heading=document.createElement('h2');heading.id='table-heading-'+part;
    const meter=document.createElement('div');meter.id='table-'+part+'-meter';
    const rotate=document.createElement('button');rotate.type='button';rotate.dataset.rotate=part;
    rotate.onclick=()=>rotateSeat(part,(state.seats[part].angle+90)%360);
    header.append(heading,meter,rotate);
    const body=document.createElement('div');body.id='table-'+part+'-body';body.className='table-face-body';
    if(padSeats.includes(part)) {
      const pads=document.createElement('div');pads.id='table-'+part+'-pads';pads.className='pad-grid';
      body.append(pads);
    }
    face.append(header,body);card.append(face);stage.querySelector('.table-grid').append(card);
    const option=document.createElement('div');option.className='table-layout-row';
    const label=document.createElement('label'),name=document.createElement('span');
    const checkbox=document.createElement('input');checkbox.type='checkbox';checkbox.dataset.tableVisible=part;
    label.append(checkbox,name);
    checkbox.onchange=()=>{
      if(!checkbox.checked) release(part);
      state.seats[part].visible=checkbox.checked;paintSeat(part);save();
    };
    const orientation=document.createElement('select');
    orientation.dataset.tableAngle=part;orientation.replaceChildren(...angles.map(n=>new Option(n+'°',String(n))));
    orientation.onchange=()=>rotateSeat(part,Number(orientation.value));
    option.append(label,orientation);layout.append(option);
    if(padSeats.includes(part)) {
      const library=document.createElement('button');library.type='button';library.className='table-bank';
      library.dataset.t='padPresets';library.onclick=()=>openBank(part);option.append(library);
    }
    seats.set(part,{card,orientation,checkbox,rotate,name,heading});
  }
  const helper=el('table-helper-controls');el('table-helper-body').append(helper);
  const surface=el('table-helper-surface');
  function send(point) {
    helperPoint=point;
    const version=helperVersion;
    const apply=()=>{
      if(!active() || helperVersion!==version || helperPoint!==point)return;
      for(const axis of ['x','y']) {
        const target=state.helperAxes[axis], value=settings.helperMirrors[axis]?1-point[axis]:point[axis];
        if(target!=='off')engine.control('helper',target,target==='pitch'?2*value-1:value,'table-'+axis);
      }
    };
    perform(apply);
    el('table-helper-dot').style.left=100*point.x+'%';
    el('table-helper-dot').style.top=100*(1-point.y)+'%';
    surface.classList.add('active');
  }
  surface.onpointerdown=e=>{
    if(e.button!==0||helperPointer!==null)return;
    e.preventDefault();helperPointer=e.pointerId;try{surface.setPointerCapture(e.pointerId);}catch{}
    send(surfacePoint(e,surface,state.seats.helper.angle));
  };
  surface.onpointermove=e=>{if(helperPointer===e.pointerId)send(surfacePoint(e,surface,state.seats.helper.angle));};
  for(const ev of ['pointerup','pointercancel'])
    document.addEventListener(ev,e=>{if(e.pointerId===helperPointer)clearPoint();},true);
  surface.addEventListener('lostpointercapture',e=>{if(e.pointerType==='mouse' && e.buttons===0 && e.pointerId===helperPointer)clearPoint();});
  surface.onkeydown=e=>{
    if(!['Enter',' ','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.key))return;
    e.preventDefault();const p=helperPoint||{x:.5,y:.5};
    send({x:Math.max(0,Math.min(1,p.x+(e.key==='ArrowRight'?.05:e.key==='ArrowLeft'?-.05:0))),
      y:Math.max(0,Math.min(1,p.y+(e.key==='ArrowUp'?.05:e.key==='ArrowDown'?-.05:0)))});
  };
  surface.onkeyup=e=>{if(helperPointer===null && ['Enter',' ','ArrowUp','ArrowDown','ArrowRight','ArrowLeft'].includes(e.key))clearPoint();};
  surface.onblur=()=>{if(helperPointer===null)clearPoint();};
  for(const axis of ['x','y']) el('table-helper-'+axis).onchange=e=>{
    const target=e.target.value,other=axis==='x'?'y':'x';
    clearPoint();
    if(target!=='off' && state.helperAxes[other]===target){
      state.helperAxes[other]=state.helperAxes[axis];el('table-helper-'+other).value=state.helperAxes[other];
    }
    state.helperAxes[axis]=target;save();
  };
  for(const axis of ['x','y']) el('table-helper-mirror-'+axis).onchange=e=>{
    settings.helperMirrors[axis]=e.target.checked;save();if(helperPoint)send(helperPoint);
  };
  const sound=el('table-helper-note');
  bindHold(sound,id=>{
    const owner='table-note-'+id;testOwners.add(owner);sound.setAttribute('aria-pressed','true');
    perform(()=>{if(testOwners.has(owner))engine.helperTestOn(owner,60+settings.root);});
  },id=>{
    const owner='table-note-'+id;engine.helperTestOff(owner);testOwners.delete(owner);
    sound.setAttribute('aria-pressed',String(testOwners.size>0));
  });
  el('table-toggle').onclick=()=>enable(!state.enabled);
  el('table-setup').onclick=()=>{
    const show=document.body.classList.toggle('table-setup-open');
    el('table-setup').setAttribute('aria-expanded',String(show));
    if(show) document.querySelector('.workspace').scrollIntoView({block:'start'});
  };
  return {start:()=>{if(state.enabled)enable(true);else text();},text,refresh,clearHelper};
}
