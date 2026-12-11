// SPDX-License-Identifier: AGPL-3.0-or-later

// The existing surface, readout and transport controls retain their listeners
// and owners. Opening and closing this view must never restart accompaniment.
export function mountTrackpadFullscreen({language,release}) {
  const byId=id=>document.getElementById(id);
  const pane=byId('trackpad-pane'),surface=byId('trackpad-surface');
  const readout=byId('note-readout'),backing=byId('backing-stop'),panic=byId('panic');
  const button=(id,path)=>{
    const el=document.createElement('button');
    el.type='button';el.id=id;
    el.innerHTML='<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="'+path+'"/></svg><span></span>';
    return el;
  };
  const enter=button('trackpad-fullscreen','M9 4H4v5m11-5h5v5M4 15v5h5m11-5v5h-5');
  const exit=button('trackpad-exit-fullscreen','M4 9h5V4m6 0v5h5M4 15h5v5m6 0v-5h5');
  const rotate=button('trackpad-rotate','M4 7a9 9 0 0 1 15-1l2 3m0-6v6h-6M20 17a9 9 0 0 1-15 1l-2-3m0 6v-6h6');
  enter.setAttribute('aria-haspopup','dialog');
  readout.after(enter);
  const stage=document.createElement('div');
  stage.id='trackpad-screen';stage.className='instrument';
  stage.setAttribute('role','dialog');stage.setAttribute('aria-modal','true');
  stage.innerHTML='<div class="tp-bounds"><div class="tp-player"><div class="tp-toolbar"><strong></strong></div></div></div>';
  const player=stage.querySelector('.tp-player'),toolbar=player.firstElementChild;
  const title=toolbar.firstElementChild;
  toolbar.append(rotate,exit);
  const portrait=matchMedia('(orientation: portrait)');
  const nativeElement=()=>document.fullscreenElement||document.webkitFullscreenElement;
  let session=null;

  function label(el,text) {
    el.lastElementChild.textContent=text;
    el.title=text;el.setAttribute('aria-label',text);
  }
  function translate() {
    const tr=language()==='tr';
    label(enter,tr?'Tam ekran':'Full screen');
    label(exit,tr?'Çık':'Exit');
    const turned=surface.hasAttribute('data-sideways');
    label(rotate,turned?(tr?'Dikey':'Portrait'):(tr?'Yatay':'Landscape'));
    stage.setAttribute('aria-label',tr?'Tam ekran Trackpad':'Full screen Trackpad');
    const field=byId(surface.dataset.mode==='drums'?'trackpad-tone':'trackpad-sound');
    title.textContent=field.selectedOptions[0]?.textContent||'Trackpad';
  }
  function setTurn(turned) {
    // Rotate only when the OS has kept a portrait viewport. Touch mapping
    // and layout must change together, never halfway through a held gesture.
    release();
    rotate.hidden=!portrait.matches;
    player.classList.toggle('tp-turned',turned);
    surface.toggleAttribute('data-sideways',turned);
    translate();
  }
  rotate.onclick=()=>setTurn(!surface.hasAttribute('data-sideways'));
  portrait.addEventListener('change',()=>{if(session)setTurn(false);});

  async function lockLandscape(owner) {
    try {
      await screen.orientation.lock('landscape');
      if(session===owner)owner.locked=true;
      else if(!session)screen.orientation.unlock();
    } catch {
      // Portrait-only browsers keep the accessible manual turn control.
    }
  }
  function fullscreenChanged() {
    if(!session)return;
    if(nativeElement()===stage) {
      if(!session.native) {
        session.native=true;
        if(screen.orientation?.lock)void lockLandscape(session);
      }
    } else if(session.native)close();
  }
  function open() {
    if(session||pane.hidden)return;
    const positions=new Map(),behind=document.querySelectorAll('body > main:not([inert]),body > header:not([inert])');
    session={positions,behind,x:window.scrollX,y:window.scrollY};
    setTurn(false);
    for(const node of [surface,readout,backing,panic]) {
      const place=document.createComment('trackpad');
      node.replaceWith(place);positions.set(node,place);
    }
    toolbar.insertBefore(backing,rotate);
    toolbar.insertBefore(readout,rotate);
    toolbar.insertBefore(panic,exit);
    player.append(surface);
    document.body.append(stage);
    document.documentElement.classList.add('tp-screen-open');
    for(const el of behind)el.inert=true;
    exit.focus({preventScroll:true});

    // Enter the usable in-tab layout immediately, even when fullscreen is
    // blocked by the browser or the host frame's permissions policy.
    const request=stage.requestFullscreen||stage.webkitRequestFullscreen;
    if(request && document.fullscreenEnabled!==false) {
      try {
        Promise.resolve(request.call(stage,{navigationUI:'hide'})).then(fullscreenChanged,()=>{});
      } catch { /* Keep the in-tab view. */ }
    }
  }
  function close() {
    if(!session)return;
    const {positions,behind,x,y,locked}=session;
    session=null;
    setTurn(false);
    if(locked)try{screen.orientation.unlock();}catch{}
    if(nativeElement()===stage) {
      const leave=document.exitFullscreen||document.webkitExitFullscreen;
      try{Promise.resolve(leave.call(document)).catch(()=>{});}catch{}
    }
    for(const el of behind)el.inert=false;
    for(const [node,place] of positions)place.replaceWith(node);
    stage.remove();
    document.documentElement.classList.remove('tp-screen-open');
    window.scrollTo(x,y);
    if(!pane.hidden)enter.focus({preventScroll:true});
  }
  enter.onclick=open;
  exit.onclick=close;
  for(const event of ['fullscreenchange','webkitfullscreenchange'])
    document.addEventListener(event,fullscreenChanged);
  window.addEventListener('keydown',event=>{
    if(!session||event.key!=='Escape')return;
    event.preventDefault();event.stopImmediatePropagation();
    close();
  },true);
  window.addEventListener('pagehide',close);
  new MutationObserver(()=>{if(pane.hidden)close();}).observe(pane,{attributes:true,attributeFilter:['hidden']});
  new MutationObserver(translate).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
  translate();
}
