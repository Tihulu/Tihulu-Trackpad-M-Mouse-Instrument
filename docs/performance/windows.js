// SPDX-License-Identifier: AGPL-3.0-or-later
const storageKey = 'tihulu.performance.windows.v1';
const minWidth = 250;
const minHeight = 170;
const gap = 8;
const clamp = (n, low, high) => Math.max(low, Math.min(high, n));

function heightFloor(board) {
  // A short laptop or landscape display still has to fit both tiled rows.
  const available=board.w>=640 ? Math.max(1,(board.h-gap)/2) : board.h;
  return Math.min(minHeight,board.h,available);
}

export function fitWindow(rect, board) {
  const w = clamp(rect.w, Math.min(minWidth,board.w), board.w);
  const h = clamp(rect.h, heightFloor(board), board.h);
  return {x:clamp(rect.x,0,board.w-w), y:clamp(rect.y,0,board.h-h), w, h};
}

export function initialWindow(index, count, board) {
  if (board.w >= 640) {
    const rows = Math.ceil(count / 2);
    const w = (board.w-gap) / 2;
    const h = (board.h-gap*(rows-1)) / rows;
    return fitWindow({x:index%2*(w+gap), y:Math.floor(index/2)*(h+gap), w, h},board);
  }
  // Narrow screens give the front instrument room to play. Stagger the others
  // just enough to expose their frames; the dock always reaches every studio.
  const dx=Math.min(8, Math.max(0, (board.w-minWidth)/count));
  const dy=Math.min(20, Math.max(0, (board.h-minHeight)/count));
  return fitWindow({x:index*dx,y:index*dy,w:board.w-(count-1)*dx,h:board.h-(count-1)*dy},board);
}

export function changeWindow(rect, dx, dy, resize, board) {
  if (!resize) return fitWindow({...rect,x:rect.x+dx,y:rect.y+dy},board);
  // Keep the upper left corner anchored, even when a resize hits the stage edge.
  return {...rect,
    w:clamp(rect.w+dx,Math.min(minWidth,board.w),board.w-rect.x),
    h:clamp(rect.h+dy,heightFloor(board),board.h-rect.y),
  };
}

function validRelative(rect) {
  return rect && ['x','y','w','h'].every(prop => Number.isFinite(rect[prop]) && rect[prop]>=0 && rect[prop]<=1) &&
    rect.w>0 && rect.h>0;
}

export function restoreWindows(keys, saved) {
  const defaultOrder = [...keys.slice(1),keys[0]];
  const order = Array.isArray(saved?.order) ? [...new Set(saved.order.filter(key=>keys.includes(key)))] : defaultOrder;
  const minimized = new Set(Array.isArray(saved?.minimized) ? saved.minimized.filter(key=>keys.includes(key)) : []);
  const rects = {};
  for (const key of keys) {
    if (validRelative(saved?.rects?.[key])) rects[key] = saved.rects[key];
  }
  return {
    order:[...keys.filter(key=>!order.includes(key)),...order], minimized, rects,
    maximized:keys.includes(saved?.maximized) ? saved.maximized : null,
  };
}

export function createWindowManager(stage, {onChange = () => {}} = {}) {
  const panels = Array.from(stage.querySelectorAll('[data-panel]'));
  const byKey = new Map(panels.map(panel=>[panel.dataset.panel,panel]));
  const keys = [...byKey.keys()];
  let saved;
  try { saved = JSON.parse(localStorage.getItem(storageKey)); } catch { /* Temporary storage is sufficient for playing. */ }
  let state = restoreWindows(keys,saved);
  let enabled = false;
  let gesture = null;

  function activeKey() {
    return state.order.findLast(key=>!state.minimized.has(key)) ?? null;
  }
  function snapshot() {
    return {active:activeKey(),order:[...state.order],maximized:state.maximized,minimized:[...state.minimized]};
  }
  function save() {
    try { localStorage.setItem(storageKey,JSON.stringify({...state,minimized:[...state.minimized]})); } catch { /* Session still works. */ }
  }
  function bounds() {
    return {w:stage.clientWidth,h:stage.clientHeight};
  }
  function rectFor(key,board) {
    const r = state.rects[key];
    if (r) return fitWindow({x:r.x*board.w,y:r.y*board.h,w:r.w*board.w,h:r.h*board.h},board);
    return initialWindow(keys.indexOf(key),keys.length,board);
  }
  function setRect(key,r) {
    const style = byKey.get(key).style;
    for (const prop of ['x','y','w','h']) style.setProperty('--win-'+prop,r[prop]+'px');
  }
  function storeRect(key,r,board) {
    state.rects[key] = {x:r.x/board.w,y:r.y/board.h,w:r.w/board.w,h:r.h/board.h};
  }
  function renderGeometry() {
    if (!enabled) return;
    const board = bounds();
    if (!board.w || !board.h) return;
    for (const key of keys) {
      setRect(key,state.maximized===key ? {x:0,y:0,...board} : rectFor(key,board));
    }
  }
  function render() {
    const front = activeKey();
    for (const [key,panel] of byKey) {
      panel.dataset.front = String(enabled && front===key);
      panel.dataset.maximized = String(enabled && state.maximized===key);
      panel.dataset.minimized = String(enabled && state.minimized.has(key));
      panel.inert = enabled && state.minimized.has(key);
      panel.style.setProperty('--win-z',String(state.order.indexOf(key)+1));
    }
    renderGeometry();
    onChange(snapshot());
  }
  function raise(key) {
    state.order = state.order.filter(k=>k!==key);
    state.order.push(key);
  }
  function activate(key) {
    if (!enabled || !byKey.has(key)) return;
    if (!state.minimized.has(key) && state.order.at(-1)===key) return;
    state.minimized.delete(key);
    raise(key);
    save();
    render();
  }
  function minimize(key) {
    if (!enabled || !byKey.has(key) || state.minimized.has(key)) return;
    finishGesture();
    state.minimized.add(key);
    save();
    render();
  }
  function toggleMaximize(key) {
    if (!enabled || !byKey.has(key)) return;
    finishGesture();
    state.minimized.delete(key);
    state.maximized = state.maximized===key ? null : key;
    raise(key);
    save();
    render();
  }
  function arrange() {
    if (!enabled) return;
    finishGesture();
    state = restoreWindows(keys,null);
    save();
    render();
  }
  function setEnabled(next) {
    if (enabled===next) return;
    finishGesture();
    enabled=next;
    render();
  }

  function finishGesture() {
    if (!gesture) return;
    const {target,id,dirty} = gesture;
    gesture = null;
    stage.classList.remove('window-dragging');
    if (target.hasPointerCapture(id)) target.releasePointerCapture(id);
    if (dirty) save();
  }
  function handleFor(target) {
    const handle = target.closest('[data-window-resize], [data-window-handle]');
    if (!handle) return null;
    const control = target.closest('button, a, input, select, textarea, [contenteditable=true]');
    if (control && control!==handle) return null;
    return handle;
  }
  stage.addEventListener('pointerdown',event=>{
    const panel = event.target.closest('[data-panel]');
    if (!enabled || !panel || !event.isPrimary || event.button!==0) return;
    const key=panel.dataset.panel;
    activate(key);
    const handle=handleFor(event.target);
    if (!handle || gesture || state.maximized===key) return;
    const board=bounds();
    if (!board.w || !board.h) return;
    handle.focus({preventScroll:true});
    handle.setPointerCapture(event.pointerId);
    gesture = {key,target:handle,id:event.pointerId,resize:handle.hasAttribute('data-window-resize'),
      board,rect:rectFor(key,board),clientX:event.clientX,clientY:event.clientY,dirty:false};
    stage.classList.add('window-dragging');
    event.preventDefault();
  });
  stage.addEventListener('pointermove',event=>{
    if (!gesture || gesture.id!==event.pointerId) return;
    const {key,rect,board,resize,clientX,clientY}=gesture;
    const next=changeWindow(rect,event.clientX-clientX,event.clientY-clientY,resize,board);
    storeRect(key,next,board);
    setRect(key,next);
    gesture.dirty=true;
  });
  for (const type of ['pointerup','pointercancel','lostpointercapture']) {
    stage.addEventListener(type,event=>{ if (gesture?.id===event.pointerId) finishGesture(); });
  }
  stage.addEventListener('dblclick',event=>{
    const handle=handleFor(event.target);
    if (handle?.hasAttribute('data-window-handle')) toggleMaximize(handle.closest('[data-panel]').dataset.panel);
  });
  const arrows = {ArrowLeft:[-16,0], ArrowRight:[16,0], ArrowUp:[0,-16], ArrowDown:[0,16]};
  stage.addEventListener('keydown',event=>{
    const delta=Object.hasOwn(arrows,event.key) && arrows[event.key];
    const handle=handleFor(event.target);
    if (!enabled || !delta || !handle || event.altKey || event.metaKey || event.ctrlKey) return;
    event.preventDefault();
    const key=handle.closest('[data-panel]').dataset.panel;
    if (state.maximized===key) return;
    activate(key);
    const board=bounds();
    if (!board.w || !board.h) return;
    const resize=event.shiftKey || handle.hasAttribute('data-window-resize');
    const next=changeWindow(rectFor(key,board),...delta,resize,board);
    storeRect(key,next,board);
    setRect(key,next);
    save();
  });
  stage.addEventListener('focusin',event=>{
    const panel=event.target.closest('[data-panel]');
    if (panel) activate(panel.dataset.panel);
  });

  for (const [key,panel] of byKey) {
    const frame=panel.querySelector('iframe');
    if (!frame) continue;
    let previous;
    function bindFrame() {
      const doc=frame.contentDocument;
      if (doc===previous) return;
      for (const type of ['pointerdown','focusin']) {
        previous?.removeEventListener(type,activateFrame,true);
        doc?.addEventListener(type,activateFrame,{capture:true,passive:true});
      }
      previous=doc;
    }
    // No focus() or preventDefault(): the original pad, key or finger receives its input.
    function activateFrame() { activate(key); }
    frame.addEventListener('load',bindFrame);
    bindFrame();
  }
  const observer = new ResizeObserver(()=>{
    if (gesture) {
      const current=bounds();
      if (gesture.board.w!==current.w || gesture.board.h!==current.h) finishGesture();
    }
    renderGeometry();
  });
  observer.observe(stage);
  window.addEventListener('blur',finishGesture);
  window.addEventListener('pagehide',finishGesture);
  return {setEnabled, activate, minimize, toggleMaximize, arrange, snapshot};
}
