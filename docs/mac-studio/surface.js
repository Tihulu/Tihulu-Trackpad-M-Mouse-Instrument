// SPDX-License-Identifier: AGPL-3.0-or-later
import {chordAt, fretOffsets, isString, melodyLayout, padShape, stringRows} from './instrument-modes.js';
import {pitchName} from '../mobile-studio/pad-bank.js';
import {translator} from '../mobile-studio/language.js';
import {clamp} from './settings.js';
import {drumPads} from './performance.js';
import {bindForceClick} from './force-click.js';

const keys='asdfghjkzxcvbnm,';
export function noteLabel(pitch,lang) {
  const cents=Math.round((pitch-Math.round(pitch))*10000)/100;
  return pitchName(Math.round(pitch),lang,true)+(cents?' '+(cents>0?'+':'')+cents+'¢':'');
}
function bindScrollPlaying(play, performance, getDevice, settings, suppressPointer) {
  const toggle=document.querySelector('#scroll-play'), tip=document.querySelector('#scroll-play-tip');
  const triggerTip=document.querySelector('#scroll-trigger-tip');
  const owner='screen:instrument:scroll';
  let timer, ignoreTail=false;

  function resetIdleTimer() {
    clearTimeout(timer);
    timer=setTimeout(()=>{
      timer=undefined;
      ignoreTail=false;
      performance.release(owner);
    },140);
  }
  function stopScroll() {
    // Ignore any remaining wheel momentum until this stream ends.
    if (timer!==undefined) ignoreTail=true;
    performance.release(owner);
  }
  function syncScroll() {
    const needsContact=settings()[getDevice().source].trigger!=='touch';
    toggle.disabled=Boolean(suppressPointer()) || needsContact;
    triggerTip.hidden=!needsContact || Boolean(suppressPointer());
    tip.hidden=!toggle.checked || toggle.disabled;
    if (toggle.disabled || !toggle.checked) stopScroll();
  }
  toggle.addEventListener('change',()=>{
    syncScroll();
    // A wheel event alone may not unlock Web Audio. Use the opt-in gesture.
    if (toggle.checked && !toggle.disabled) performance.ready(()=>{});
  });
  play.addEventListener('pointerleave',stopScroll);
  play.addEventListener('pointerdown',stopScroll);
  play.addEventListener('wheel',e=>{
    const device=getDevice();
    if (e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || e.buttons ||
        document.hidden || !toggle.checked || toggle.disabled || suppressPointer() ||
        !device.visible || device.role!=='instrument') {
      stopScroll();
      if (ignoreTail) resetIdleTimer();
      return;
    }
    if (ignoreTail) {resetIdleTimer();return;}
    const rect=play.getBoundingClientRect();
    if (!(rect.width>0 && rect.height>0)) return;
    const cursorX=(e.clientX-rect.left)/rect.width, cursorY=(e.clientY-rect.top)/rect.height;
    if (!(cursorX>=0 && cursorX<=1 && cursorY>=0 && cursorY<=1)) {stopScroll();return;}
    // Reading deltaMode first also accounts for browsers exposing line or page units.
    const mode=e.deltaMode;
    const unitPixels=mode===1?16:1;
    const dx=mode===2?e.deltaX:e.deltaX*unitPixels/rect.width;
    const dy=mode===2?e.deltaY:e.deltaY*unitPixels/rect.height;
    if (!Number.isFinite(dx) || !Number.isFinite(dy) || (!dx && !dy)) return;
    const previous=performance.contacts.get(owner);
    if (timer!==undefined && !previous) {
      // Other inputs, such as a Touch Bar panic slot, can release this owner.
      ignoreTail=true;
      resetIdleTimer();
      return;
    }
    e.preventDefault();
    performance.contact(owner,device.source,'instrument',{
      x:clamp((previous?.rawX??cursorX)+dx), y:clamp((previous?.rawY??cursorY)+dy), oriented:true
    });
    resetIdleTimer();
  },{passive:false});
  return {stopScroll,syncScroll};
}
export function mountSurfaces({performance, getDevice, settings, language, suppressPointer, isCapturing=suppressPointer, save}) {
  const play=document.querySelector('#surface'),helper=document.querySelector('#helper-surface');
  const dots=new Map(), heldKeys=new Map();
  const readout=document.querySelector('#note-readout');
  const guides=document.createElement('div');guides.className='surface-guides';guides.ariaHidden='true';
  const grid=document.createElement('div');grid.className='drum-grid';
  play.append(guides,grid);
  const forceClick=bindForceClick({play,performance,getDevice,settings,isCapturing,save});
  const {stopScroll,syncScroll}=bindScrollPlaying(play,performance,getDevice,settings,suppressPointer);
  let keyPosition={x:0,y:.65};
  function visible(c) {
    const device=getDevice();
    return device.source===c.source && device.role===c.role && device.visible;
  }
  function padCenter(cfg,index){
    const {columns,rows,count}=padShape(cfg), i=Math.min(index,count-1);
    return {x:(i%columns+.5)/columns,y:(Math.floor(i/columns)+.5)/rows,oriented:true,pressed:true};
  }
  function draw(c,active) {
    let dot=dots.get(c.key);
    if(active && visible(c) && c.pad===undefined) {
      if(!dot){dot=document.createElement('i');dot.className='contact';dot.ariaHidden='true';
        (c.role==='helper'?helper:play).append(dot);dots.set(c.key,dot);}
      dot.style.left=c.x*100+'%';dot.style.top=c.y*100+'%';
    } else if(dot){dot.remove();dots.delete(c.key);}
    const notes=[...performance.contacts.values()].filter(k=>visible(k)&&k.role==='instrument'&&k.gate);
    if(c.pad!==undefined && visible(c))for(const el of grid.children)
      el.classList.toggle('active',notes.some(k=>k.pad===Number(el.dataset.pad)));
    readout.textContent=notes.map(k=>k.pad===undefined?noteLabel(k.pitch,language()):grid.children[k.pad]?.querySelector('strong')?.textContent).join(' · ') || '—';
  }
  function render() {
    forceClick.syncForceClick();
    syncScroll();
    const {source}=getDevice(),cfg=settings()[source];
    const layout=melodyLayout(cfg),isDrums=cfg.mode==='drums',isPads=isDrums||cfg.mode==='chords',t=translator(language());
    play.dataset.mode=cfg.mode;play.dataset.source=source;
    guides.hidden=isPads;grid.hidden=!isPads;
    guides.replaceChildren();grid.replaceChildren();
    if(isPads){
      const shape=padShape(cfg),bank=isDrums?drumPads(cfg):Array.from({length:8},(_,i)=>chordAt(cfg,i));
      grid.style.gridTemplateColumns='repeat('+shape.columns+',minmax(0,1fr))';
      grid.style.gridTemplateRows='repeat('+shape.rows+',minmax(0,1fr))';
      grid.classList.toggle('strip',shape.rows===1);
      bank.forEach((pad,i)=>{
        const b=document.createElement('button');b.type='button';b.className='drum-pad';b.dataset.pad=i;
        const label=document.createElement('strong'),note=document.createElement('small');
        label.textContent=pad.name||(isDrums?t(pad.voice):pad.notes.map(n=>pitchName(n,language())).join('·'))||'—';
        note.textContent=isDrums?'MIDI '+pad.note:'['+pad.notes.map(n=>+n.toFixed(2)).join(', ')+']';
        b.setAttribute('aria-label',label.textContent+' · '+note.textContent);b.disabled=!isDrums&&!pad.notes.length;
        b.append(label,note);grid.append(b);
      });
    } else if(isString(cfg.mode)){
      const rows=stringRows(cfg);
      rows.forEach((note,i)=>{
        const row=document.createElement('span');row.className='string-guide';
        row.style.top=(i+.5)/rows.length*100+'%';row.textContent=pitchName(note,language(),true);guides.append(row);
      });
      const offsets=fretOffsets(cfg);
      offsets.forEach((v,i)=>{
        if(i===0||cfg.mode==='strings'&&v%1!==0)return;
        const mark=document.createElement('i');mark.className='string-fret';
        mark.style.left=(cfg.mode==='strings'?v/cfg.frets:i/offsets.length)*100+'%';guides.append(mark);
      });
    } else {
      const width=play.clientWidth||500, count=layout.pitches.length;
      let last=-100;
      layout.pitches.forEach((pitch,i)=>{
        const mark=document.createElement('div');mark.className='fret';
        const x=cfg.mode!=='fretless' ? i/count : (pitch-layout.tonic)/(layout.top-layout.tonic||1);
        mark.style.left=x*100+'%';mark.style.width=(cfg.mode!=='fretless'?100/count:0)+'%';
        if(x*width-last>36 && (i===count-1 || (1-x)*width>32)){
          const name=document.createElement('span');name.textContent=pitchName(pitch,language(),i===0||i===count-1);
          mark.append(name);last=x*width;
        }
        guides.append(mark);
      });
    }
    for(const dot of dots.values())dot.remove();
    dots.clear();readout.textContent='—';
    for(const c of performance.contacts.values())draw(c,true);
  }
  for(const [surface,role] of [[play,'instrument'],[helper,'helper']]) {
    const prefix='screen:'+role+':';
    let mouseId=null, forcePressure;
    function releasePointer(id) {
      if (role==='instrument' && forceClick.tracks(id)) forceClick.stopForceClick();
      if (id===mouseId) { mouseId=null; forcePressure=undefined; }
      performance.release(prefix+id);
    }
    function sample(e) {
      const r=surface.getBoundingClientRect(),source=getDevice().source;
      let x=clamp((e.clientX-r.left)/r.width),y=clamp((e.clientY-r.top)/r.height);
      const pad=e.target.closest('[data-pad]');
      if(role==='instrument' && pad && e.type==='pointerdown')({x,y}=padCenter(settings()[source],Number(pad.dataset.pad)));
      const key=prefix+e.pointerId;
      // Pointer Events specifies 0.5 while pressed on hardware without pressure.
      // Admit that value only after this contact has produced a measured sample.
      const prior=performance.contacts.get(key);
      const measured=(e.pressure>0 && e.pressure!==.5) || prior?.pressure!==undefined;
      const pointerPressure=measured && Number.isFinite(e.pressure) && e.pressure>=0 && e.pressure<=1 ? e.pressure : undefined;
      const pressure=(e.pointerId===mouseId ? forcePressure : undefined) ?? pointerPressure;
      // Pointer width/height are CSS pixels, not the companion's normalized contact size.
      const point={x,y,pressure,oriented:true,pressed:e.pointerType==='mouse'&&!!(e.buttons&1)};
      if (role==='instrument' && forceClick.samplePointer(e,point,key)) return;
      performance.contact(key,source,role,point);
    }
    surface.addEventListener('pointerdown',e=>{
      if(e.button!==0 || (e.pointerType==='mouse' && suppressPointer()))return;
      if (e.pointerType==='mouse') { mouseId=e.pointerId; forcePressure=undefined; }
      e.preventDefault();surface.focus({preventScroll:true});
      try{surface.setPointerCapture(e.pointerId);}catch{}
      sample(e);
    });
    surface.addEventListener('pointermove',e=>{
      if (!performance.contacts.has(prefix+e.pointerId) && !(role==='instrument' && forceClick.tracks(e.pointerId))) return;
      if (e.pointerType==='mouse' && suppressPointer()) releasePointer(e.pointerId);
      else sample(e);
    });
    for(const type of ['pointerup','pointercancel','lostpointercapture'])surface.addEventListener(type,e=>releasePointer(e.pointerId));
    surface.addEventListener('webkitmouseforcewillbegin',e=>{
      if (!suppressPointer()) e.preventDefault(); // Reserve force click on this playing surface.
    });
    window.addEventListener('webkitmouseforcechanged',e=>{
      if (mouseId===null) return;
      if (role==='instrument' && forceClick.tracks(mouseId) && !e.isTrusted) return;
      const key=prefix+mouseId, c=performance.contacts.get(key);
      if (!c) return;
      if (suppressPointer()) { releasePointer(mouseId); return; }
      const start=MouseEvent.WEBKIT_FORCE_AT_MOUSE_DOWN, full=MouseEvent.WEBKIT_FORCE_AT_FORCE_MOUSE_DOWN;
      if (!Number.isFinite(e.webkitForce) || !(full>start)) return;
      // A normal click starts the range; the system's force-click threshold is full scale.
      forcePressure=clamp((e.webkitForce-start)/(full-start));
      performance.contact(key,c.source,role,{x:c.rawX,y:c.rawY,pressure:forcePressure,oriented:true,pressed:true});
    },true);
    surface.addEventListener('contextmenu',e=>e.preventDefault());
    surface.addEventListener('keydown',e=>{
      const {source}=getDevice(),drums=role==='instrument'&&['drums','chords'].includes(settings()[source].mode);
      const key=e.key.toLowerCase(),i=keys.indexOf(key);
      if(e.ctrlKey||e.metaKey||e.altKey)return;
      const pad=e.target.closest('[data-pad]');
      const keyOwner=prefix+'key:'+key;
      if(key.startsWith('arrow') && !drums) {
        e.preventDefault();
        keyPosition.x=clamp(keyPosition.x+(key==='arrowright'?.035:key==='arrowleft'?-.035:0));
        keyPosition.y=clamp(keyPosition.y+(key==='arrowdown'?.08:key==='arrowup'?-.08:0));
        for(const [id,p] of heldKeys)if(id.startsWith(prefix))performance.contact(id,p.source,role,{...keyPosition,oriented:true,pressed:true});
        return;
      }
      if(e.repeat || ![' ','enter'].includes(key) && i<0)return;
      e.preventDefault();
      let point=keyPosition;
      if(drums){const n=pad && (key===' '||key==='enter')?Number(pad.dataset.pad):Math.max(0,i);if(n>=padShape(settings()[source]).count)return;point=padCenter(settings()[source],n);}
      else if(i>=0){const count=melodyLayout(settings()[source]).pitches.length;point={x:clamp((i+.5)/count),y:.65};}
      heldKeys.set(keyOwner,{source});
      performance.contact(keyOwner,source,role,{...point,oriented:true,pressed:true});
    });
    surface.addEventListener('blur',()=>{for(const id of heldKeys.keys())if(id.startsWith(prefix)){performance.release(id);heldKeys.delete(id);}},true);
  }
  window.addEventListener('keyup',e=>{
    for(const id of heldKeys.keys())if(id.endsWith(':key:'+e.key.toLowerCase())){performance.release(id);heldKeys.delete(id);}
  });
  grid.addEventListener('click',e=>{
    const b=e.target.closest('[data-pad]');
    if(!b || e.detail!==0)return;
    const i=Number(b.dataset.pad),key='screen:accessible:drum';
    performance.contact(key,getDevice().source,'instrument',padCenter(settings()[getDevice().source],i));performance.release(key);
  });
  return {render,draw,stopScroll,syncScroll,stopForceClick:forceClick.stopForceClick,syncForceClick:forceClick.syncForceClick};
}
