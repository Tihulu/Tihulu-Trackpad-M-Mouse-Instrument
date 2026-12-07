// SPDX-License-Identifier: AGPL-3.0-or-later

// Safari exposes these thresholds even when the current pointing device has no force sensor.
export function offersForceClick(nav, mouseEvent) {
  return /^Mac/.test(nav?.platform || '') && !/Mobile\//.test(nav.userAgent || '') &&
    Number.isFinite(mouseEvent?.WEBKIT_FORCE_AT_MOUSE_DOWN) &&
    Number.isFinite(mouseEvent.WEBKIT_FORCE_AT_FORCE_MOUSE_DOWN) &&
    mouseEvent.WEBKIT_FORCE_AT_FORCE_MOUSE_DOWN > mouseEvent.WEBKIT_FORCE_AT_MOUSE_DOWN;
}

export function bindForceClick({play, performance, getDevice, settings, isCapturing, save}) {
  const supported=offersForceClick(globalThis.navigator, globalThis.MouseEvent);
  const field=document.querySelector('#force-click-option'), toggle=document.querySelector('#force-click-play');
  const tip=document.querySelector('#force-click-guide'), basicGuide=document.querySelector('#performance-guide');
  const triggerTip=document.querySelector('#force-click-trigger-tip');
  let press=null;

  function available() {
    if (!supported || isCapturing()) return false;
    const device=getDevice();
    return device.visible && device.source==='trackpad' && device.role==='instrument';
  }
  function enabled() {
    return available() && settings().trackpad.forceClickToPlay && settings().trackpad.trigger!=='size';
  }
  function stopForceClick() {
    if (!press) return;
    const {key,id}=press;
    press=null;
    performance.release(key);
    if (play.hasPointerCapture(id)) play.releasePointerCapture(id);
  }
  function syncForceClick() {
    field.hidden=!available();
    toggle.checked=settings().trackpad.forceClickToPlay;
    toggle.disabled=field.hidden || settings().trackpad.trigger==='size';
    triggerTip.hidden=field.hidden || !toggle.disabled;
    const active=enabled();
    tip.hidden=!active;
    basicGuide.hidden=active;
    play.setAttribute('aria-describedby',(active?'force-click-guide':'performance-guide')+' keyboard-guide');
    if (!active) stopForceClick();
  }
  toggle.addEventListener('change',()=>{
    stopForceClick();
    settings().trackpad.forceClickToPlay=toggle.checked;
    save();
    syncForceClick();
  });

  function tracks(id) { return press!==null && id===press.id; }
  function samplePointer(e,point,key) {
    if (e.pointerType!=='mouse') return false;
    if (e.type==='pointerdown') {
      if (!enabled()) return false;
      stopForceClick();
      if (e.isTrusted) {
        press={id:e.pointerId,key,point,down:false};
        // Unlock audio during the pointer gesture, before the second pressure stage.
        performance.ready(()=>{});
      }
      return true;
    }
    if (!tracks(e.pointerId)) return false;
    if (e.isTrusted) {
      press.point=point;
      if (press.down) {
        const contact=performance.contacts.get(key);
        if (contact) performance.contact(key,'trackpad','instrument',{...point,pressure:contact.pressure});
        else stopForceClick();
      }
    }
    return true;
  }
  // Only a physical Force Click can open this gate. Pointer pressure alone often
  // defaults to 0.5. Neither pressure samples nor a synthesized DOM event open it.
  window.addEventListener('webkitmouseforcedown',e=>{
    if (!e.isTrusted || !press || press.down) return;
    if (!enabled()) { stopForceClick(); return; }
    press.down=true;
    performance.contact(press.key,'trackpad','instrument',{...press.point,pressure:1,pressed:true});
  },true);
  window.addEventListener('webkitmouseforceup',e=>{
    if (!e.isTrusted || !press?.down) return;
    press.down=false;
    performance.release(press.key);
  },true);
  return {samplePointer,tracks,stopForceClick,syncForceClick};
}
