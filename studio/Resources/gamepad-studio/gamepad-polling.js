// SPDX-License-Identifier: AGPL-3.0-or-later
// Gamepad reports must be read on a Window. The worker supplies wakeups, never input.
const INPUT_PERIOD_MS = 12;
const WORKER_WATCHDOG_MS = 175;
const GAP_MS = 350;

if (typeof DedicatedWorkerGlobalScope !== 'undefined' && globalThis instanceof DedicatedWorkerGlobalScope) {
  let alarm = null;
  globalThis.onmessage = ({data}) => {
    if (data !== 'start' && data !== 'ack') return;
    clearTimeout(alarm);
    // No queued backfill after a suspended window. One outstanding pulse requires one ACK.
    alarm = setTimeout(() => globalThis.postMessage('pulse'), data === 'start' ? 0 : INPUT_PERIOD_MS);
  };
}

function windowVisible(win) {
  try { return Boolean(win && !win.closed && !win.document.hidden); }
  catch { return false; }
}
function readPads(win) {
  try {
    if (typeof win?.navigator?.getGamepads !== 'function') return {error:'unsupported'};
    const reports = win.navigator.getGamepads();
    if (reports == null) return {error:'unavailable'};
    const pads = new Map();
    const detached = new Set();
    for (const [offset,pad] of Array.from(reports).entries()) {
      if (!pad) continue;
      const index = Number.isInteger(pad.index) ? pad.index : offset;
      if (index < 0) continue;
      if (pad.connected === false) detached.add(index); else pads.set(index,pad);
    }
    return {pads,detached};
  } catch (error) { return {error:error?.name === 'SecurityError' ? 'permission' : 'unavailable'}; }
}
// Browser Gamepad instances can mutate between polls. Retain only stable input data for
// an already-known controller temporarily omitted by a hidden or newly activated page.
function snapshot(pad, index) {
  return {index,id:String(pad.id || ''),mapping:String(pad.mapping || ''),connected:true,
    buttons:Array.from(pad.buttons || [], button => typeof button === 'number' ? button : Number.isFinite(button?.value) ? button.value : Number(Boolean(button?.pressed))),
    axes:Array.from(pad.axes || [], value => Number.isFinite(value) ? value : 0), timestamp:pad.timestamp};
}

function activeRawControl(_index, report) {
  return report.buttons.some(value=>value>.35) || report.axes.some(value=>Math.abs(value)>.2 && Math.abs(value)<=1);
}

function reportAdvanced(previous, next) {
  if (Number.isFinite(next.timestamp) && next.timestamp > (previous.timestamp || 0)) return true;
  const changed = (a,b,threshold) => a.length!==b.length || a.some((value,i)=>Math.abs(value-b[i])>=threshold);
  return changed(previous.buttons,next.buttons,.025) || changed(previous.axes,next.axes,.035);
}

/** onFrame(pads, {rearmIndices:Set<number>}), onGap({reason,indices:number[],delayMs}), and onStatus({state,reason}). */
export function createGamepadPolling({onFrame, onGap=()=>{}, onStatus=()=>{}, isControlActive=activeRawControl, rootWindow=globalThis.window, gapMs=GAP_MS}={}) {
  if (!rootWindow || typeof onFrame !== 'function') throw new TypeError('A Window and onFrame callback are required.');
  const main = rootWindow;
  const mono = () => main.performance?.now?.() ?? Date.now();
  const wall = () => main.Date?.now?.() ?? Date.now();
  const after = (fn,ms) => main.setTimeout(fn,ms);
  const cancel = handle => {if(handle!=null)main.clearTimeout(handle);};
  const known = new Map(), missing = new Set(), needsRearm = new Set();
  const hiddenStreams = new Map();
  let running=false, enabled=false, frozen=false, alternate=null, mode='', clockOwner=null, serial=0;
  let mainFocused=Boolean(main.document.hasFocus?.() ?? true), raf=null, timer=null, watchdog=null, worker=null;
  let lastRead=null, lastWall=null, lastWorkerPulse=null, absenceGraceUntil=0, displayState='', displayReason='';
  const offMain=[], offAlt=[];
  function listen(target,type,fn,list) {
    target?.addEventListener?.(type,fn);
    list.push(()=>target?.removeEventListener?.(type,fn));
  }
  function status(state,reason='') {
    if (state===displayState && reason===displayReason) return;
    displayState=state;displayReason=reason;onStatus({state,reason});
  }
  function gap(reason,indices,delayMs=0) {
    const newlyAffected=indices.filter(index=>known.has(index) && !needsRearm.has(index));
    for (const index of newlyAffected) needsRearm.add(index);
    if (newlyAffected.length) onGap({reason,indices:newlyAffected,delayMs});
  }
  function eventDisconnected(event) {
    const pad=event?.gamepad;
    const index=pad?.index;
    if (!running || !known.has(index) || (pad.id && known.get(index).id !== pad.id)) return;
    known.delete(index); missing.delete(index); needsRearm.delete(index); hiddenStreams.delete(index);
    // The connection event is authoritative. Other pads retain their last safe frame.
    onFrame([...known.values()],{rearmIndices:new Set(needsRearm)});
  }
  function poll() {
    if (!running || frozen || mode==='paused') return;
    const now=mono(), realNow=wall();
    const elapsed=lastRead===null?0:Math.max(now-lastRead,realNow-lastWall);
    lastRead=now;lastWall=realNow;
    const stalled=elapsed>gapMs;
    if (stalled) gap('sampling-gap',[...known.keys()],elapsed);
    const aux=mode==='live-window' && windowVisible(alternate) ? readPads(alternate) : null;
    const rootRead=readPads(main);
    if (rootRead.error && (!aux || aux.error)) {
      gap('input-unavailable',[...known.keys()]);
      hiddenStreams.clear();
      status('unavailable',rootRead.error);
      return;
    }
    const reports=new Map(rootRead.pads || []);
    const detached=new Set(rootRead.detached || []);
    const fromVisibleWindow=new Set();
    if (aux?.pads) {
      for (const [index,pad] of aux.pads) {
        // Windows can enumerate identically named hardware independently. Prefer the
        // opener's established indices when two simultaneously exposed devices disagree.
        const primary=reports.get(index), previous=known.get(index);
        if ((primary && primary.id !== pad.id) || (!primary && previous && previous.id !== pad.id)) continue;
        if (!primary && !previous && [...known].some(([other,p])=>other!==index && p.id===pad.id && !aux.pads.has(other) && !reports.has(other))) continue;
        reports.set(index,pad);detached.delete(index);fromVisibleWindow.add(index);
      }
      for (const index of aux.detached) if (!reports.has(index)) detached.add(index);
    }
    const reliableAbsence=!main.document.hidden && mainFocused && mode==='foreground' && !rootRead.error && now>=absenceGraceUntil;
    const omitted=[];
    for (const [index] of known) if (!reports.has(index)) {
      hiddenStreams.delete(index);
      if (detached.has(index) || reliableAbsence) {
        known.delete(index);missing.delete(index);needsRearm.delete(index);
      } else {
        if (!missing.has(index)) omitted.push(index);
        missing.add(index);
      }
    }
    if (omitted.length) gap('report-hidden',omitted);
    const rearm=new Set();
    let cachedHeld=false;
    for (const [index,pad] of reports) {
      const sample=snapshot(pad,index);
      let stream=hiddenStreams.get(index);
      if (main.document.hidden && !fromVisibleWindow.has(index)) {
        // A Window can keep returning a nonempty cached Gamepad while focus is in a DAW.
        // Only a subsequent advancing timestamp or meaningful control change establishes
        // that this particular hidden device is supplying fresh reports in this episode.
        if (!stream || stream.initial.id!==sample.id || stream.initial.mapping!==sample.mapping) {
          stream={initial:sample, since:now, trusted:false, heldGap:false};
          hiddenStreams.set(index,stream);
        } else if (!stream.trusted && reportAdvanced(stream.initial,sample)) {
          stream.trusted=true;
          if (stream.heldGap) rearm.add(index);
          stream.heldGap=false;
        } else if (!stream.trusted && !stream.heldGap && now-stream.since>=gapMs && isControlActive(index,sample)) {
          gap('stale-held-report',[index],now-stream.since);
          stream.heldGap=true;
        }
        cachedHeld ||= stream.heldGap;
      } else {
        if (stream?.heldGap) rearm.add(index);
        hiddenStreams.delete(index);
      }
      if (needsRearm.has(index)) {rearm.add(index);needsRearm.delete(index);}
      missing.delete(index);
      known.set(index,sample);
    }
    // Omitted reports are kept quiescent, without manufacturing a disconnection.
    // Returning reports are processed with a fresh held-control baseline first.
    for (const index of omitted) rearm.add(index);
    const samples=[...reports.values(), ...[...missing].map(index=>known.get(index)).filter(Boolean)];
    onFrame(samples,{rearmIndices:rearm});
    if (missing.size) status('interrupted','report-hidden');
    else if (cachedHeld) status('interrupted','stale-held-report');
    else if (stalled) status('interrupted','sampling-gap');
    else status(mode);
  }
  function clearClocks() {
    serial++;
    if(raf!=null)clockOwner?.cancelAnimationFrame?.(raf);
    raf=null;cancel(timer);timer=null;cancel(watchdog);watchdog=null;
    if(worker){worker.onmessage=null;worker.onerror=null;worker.terminate();worker=null;}
    lastWorkerPulse=null;clockOwner=null;
  }
  function timerLoop(epoch) {
    if (epoch!==serial || timer!==null) return;
    timer=after(()=>{
      timer=null;
      if(epoch!==serial)return;
      poll(); timerLoop(epoch);
    },INPUT_PERIOD_MS);
  }
  function workerClock(epoch) {
    try {
      if(typeof main.Worker!=='function') {timerLoop(epoch);return;}
      worker=new main.Worker(new URL('./gamepad-polling.js',import.meta.url),{type:'module',name:'tihulu-gamepad-pulse'});
      lastWorkerPulse=mono();
      worker.onmessage=({data})=>{
        if(epoch!==serial || data!=='pulse')return;
        lastWorkerPulse=mono();cancel(timer);timer=null;
        try {poll();} finally {if(epoch===serial)worker?.postMessage('ack');}
      };
      worker.onerror=()=>{
        if(epoch!==serial)return;
        worker.terminate();worker=null;cancel(watchdog);watchdog=null;timerLoop(epoch);
      };
      worker.postMessage('start');
      const watch=()=>{
        if(epoch!==serial || !worker)return;
        if(mono()-lastWorkerPulse>=WORKER_WATCHDOG_MS)timerLoop(epoch);
        watchdog=after(watch,WORKER_WATCHDOG_MS);
      };
      watchdog=after(watch,WORKER_WATCHDOG_MS);
    } catch {
      worker?.terminate();worker=null;timerLoop(epoch);
    }
  }
  function drawOn(win,epoch) {
    if(typeof win?.requestAnimationFrame!=='function'){timerLoop(epoch);return;}
    clockOwner=win;
    const draw=()=>{
      if(epoch!==serial)return;
      // A closed or backgrounded live window can lose the visibility event on navigation.
      if(mode==='live-window' && !windowVisible(alternate)){reconcile();return;}
      try {poll();} finally {if(epoch===serial)raf=win.requestAnimationFrame(draw);}
    };
    raf=win.requestAnimationFrame(draw);
  }
  function reconcile() {
    if(!running)return;
    let next='foreground';
    if(frozen)next='paused';
    else if(windowVisible(alternate))next='live-window';
    else if(enabled && (main.document.hidden || !mainFocused))next='background';
    else if(main.document.hidden)next='paused';
    if(next===mode && (next!=='live-window' || clockOwner===alternate))return;
    const previous=mode;clearClocks();mode=next;
    if(mode==='foreground' && previous && previous!=='foreground')absenceGraceUntil=mono()+gapMs;
    if(mode==='paused'){
      gap('paused',[...known.keys()]);hiddenStreams.clear();lastRead=null;lastWall=null;status('paused');return;
    }
    const epoch=serial;
    poll();
    if(epoch!==serial)return;
    if(mode==='background')workerClock(epoch);
    else drawOn(mode==='live-window'?alternate:main,epoch);
  }
  function setSourceWindow(win) {
    for(const remove of offAlt.splice(0))remove();
    alternate=null;
    if(win && win!==main){
      try {
        void win.document.hidden; // Same-origin access check.
        alternate=win;
        listen(win.document,'visibilitychange',reconcile,offAlt);
        listen(win,'pagehide',()=>setSourceWindow(null),offAlt);
        listen(win,'gamepaddisconnected',eventDisconnected,offAlt);
        listen(win,'focus',reconcile,offAlt);
      } catch {alternate=null;}
    }
    reconcile();
  }
  function start() {
    if(running)return;
    running=true;frozen=false;mainFocused=Boolean(main.document.hasFocus?.() ?? true);
    listen(main,'tihulu-gamepad-frame',poll,offMain);
    listen(main.document,'visibilitychange',reconcile,offMain);
    listen(main,'focus',()=>{mainFocused=true;reconcile();},offMain);
    listen(main,'blur',()=>{mainFocused=false;reconcile();},offMain);
    const suspend=()=>{frozen=true;reconcile();};
    const resume=()=>{frozen=false;mainFocused=Boolean(main.document.hasFocus?.() ?? true);reconcile();};
    listen(main.document,'freeze',suspend,offMain);listen(main.document,'resume',resume,offMain);
    listen(main,'pagehide',suspend,offMain);listen(main,'pageshow',resume,offMain);
    listen(main,'gamepaddisconnected',eventDisconnected,offMain);
    reconcile();
  }
  function stop() {
    if(!running)return;
    running=false;gap('stopped',[...known.keys()]);clearClocks();
    for(const remove of [...offMain.splice(0),...offAlt.splice(0)])remove();
    alternate=null;mode='';hiddenStreams.clear();lastRead=null;lastWall=null;status('paused','stopped');
  }
  return {start,stop,setSourceWindow,setBackgroundEnabled(value){
    const next=Boolean(value);if(enabled===next)return;
    enabled=next;reconcile();
  }};
}
