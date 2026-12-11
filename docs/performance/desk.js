// SPDX-License-Identifier: AGPL-3.0-or-later
import {mountPerformanceStudio} from '../shared/performance-embed.js?v=b3f0cbdbde0c';
import {createWindowManager} from './windows.js';

const studios = [
  {key:'pocket', name:'Pocket Studio', path:'mobile-studio/', kind:['Pads & loops','Padler ve loop'], ready:'body[data-pocket-ready="true"]', tempo:'tempo',
    devices:'bluetooth; camera; accelerometer; gyroscope; magnetometer; xr-spatial-tracking; clipboard-write'},
  {key:'hand', name:'Hand Studio', path:'camera/', kind:['Camera & gestures','Kamera ve el hareketleri'], ready:'#accompanimentFields select', tempo:'accompanimentBpm', devices:'camera'},
  {key:'gamepad', name:'Gamepad Studio', path:'gamepad-studio/', kind:['Xbox controllers','Xbox kolları'], ready:'#transport #bpm', tempo:'bpm', devices:'gamepad'},
  {key:'piano', name:'Scale Piano', path:'scale-piano/', kind:['Keys & tuning','Klavye ve akort'], ready:'#keys .key', devices:''},
];
const $ = selector => document.querySelector(selector);
const stage = $('#stage');
const dialog = $('#settings-dialog');
const frames = new Map();
const langKey = 'tihulu.studios.language.v1';
const layoutKey = 'tihulu.performance.layout.v1';
const icons = {
  grid:'<rect x="3" y="3" width="7" height="7" rx="1.3"/><rect x="14" y="3" width="7" height="7" rx="1.3"/><rect x="3" y="14" width="7" height="7" rx="1.3"/><rect x="14" y="14" width="7" height="7" rx="1.3"/>',
  focus:'<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M16 4v16"/>',
  windows:'<path d="M4 15H2V3h14v2"/><rect x="6" y="7" width="16" height="14" rx="2"/><path d="M6 11h16"/>',
  minimize:'<path d="M5 17h14"/>',
  maximize:'<rect x="4" y="4" width="16" height="16" rx="1.6"/>',
  restore:'<path d="M8 7V3h13v13h-4"/><rect x="3" y="8" width="13" height="13" rx="1.5"/>',
  resize:'<path d="m5 20 15-15m-8 15 8-8"/>',
  expand:'<path d="M14 4h6v6m0-6-7 7M10 20H4v-6m0 6 7-7"/>',
  collapse:'<path d="M20 4l-6 6m0-5v5h5M4 20l6-6m-5 0h5v5"/>',
  settings:'<path d="M3 6h10m4 0h4M3 18h4m4 0h10"/><circle cx="15" cy="6" r="2"/><circle cx="9" cy="18" r="2"/>',
  stage:'<path d="M3 9V4h6m6 0h6v5m0 6v5h-6m-6 0H3v-5"/>',
  stop:'<rect x="5" y="5" width="14" height="14" rx="2" fill="currentColor" stroke="none"/>',
  external:'<path d="M6 18 18 6M7 6h11v11"/>',
  close:'<path d="m6 6 12 12M18 6 6 18"/>',
  pocket:'<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M7 8h3m4 0h3M7 12h3m4 0h3M7 16h3m4 0h3"/>',
  hand:'<path d="M7.5 13V6.5a1.5 1.5 0 0 1 3 0V12 4.5a1.5 1.5 0 0 1 3 0V12 6a1.5 1.5 0 0 1 3 0v6-3a1.5 1.5 0 0 1 3 0v5c0 4-2.5 7-6.5 7-2.5 0-4-1.2-5.4-3L4 13a1.4 1.4 0 0 1 2.2-1.7z"/>',
  gamepad:'<path d="M7 7h10c2 0 3 1.4 3.6 4.3l.9 4.2c.7 3-1.5 4-3.6 2.2l-2.4-2H8.4l-2.3 2C4 19.5 1.7 18.5 2.5 15.5l.9-4.2C4 8.5 5 7 7 7Z"/><path d="M6 11.5h4m-2-2v4m7.5-2h.1m2.4 1.8h.1"/>',
  piano:'<rect x="2.5" y="4" width="19" height="16" rx="1.8"/><path d="M7 13v7m5-7v7m5-7v7M6 4v8h2V4m7 0v8h2V4"/>',
};
function paintIcon(el, name) {
  el.dataset.icon=name;
  el.setAttribute('aria-hidden','true');
  el.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">' + icons[name] + '</svg>';
}
document.querySelectorAll('[data-icon]').forEach(el => paintIcon(el,el.dataset.icon));
function stored(key) { try {return localStorage.getItem(key);} catch {return null;} }
function save(key,value) { try {localStorage.setItem(key,value);} catch { /* Private browsing still works. */ } }
let lang = stored(langKey) === 'tr' ? 'tr' : 'en';
let layout = 'grid', featured = 'pocket', stageMode = false;
try {
  const pref = JSON.parse(stored(layoutKey));
  stageMode = pref?.stageMode === true;
  if (pref?.layout === 'focus' || pref?.layout === 'windows') layout = pref.layout;
  if (studios.some(s => s.key === pref?.featured)) featured = pref.featured;
} catch { /* Unknown older settings. */ }
const view = new URLSearchParams(location.search).get('view');
if (view === 'stage' || view === 'windows') {
  layout='windows';
  stageMode=true;
}
const tr = (en,turkish) => lang === 'tr' ? turkish : en;
const texts = Array.from(document.querySelectorAll('[data-tr]'),el => [el,el.textContent]);
const labels = Array.from(document.querySelectorAll('[data-tr-label]'),el => [el,el.getAttribute('aria-label')]);
let toastTimer;
function notify(message) {
  const toast = $('#toast');
  clearTimeout(toastTimer);
  toast.textContent = message;
  toast.hidden = false;
  toastTimer = setTimeout(() => {toast.hidden=true;},2800);
}
function panic() {
  let stopped = 0;
  for (const item of frames.values()) {
    if (item.adapter?.panic()) stopped++;
  }
  notify(tr('Stop sent to ' + stopped + ' instruments.', stopped + ' enstrümana durdurma gönderildi.'));
}
function updateStatus() {
  const loaded = Array.from(frames.values()).filter(item => item.adapter).length;
  const count = $('#studio-count');
  count.dataset.ready = String(loaded === studios.length);
  count.textContent = tr(loaded + ' / 4 loaded',loaded + ' / 4 yüklendi');
  $('#panic').disabled = loaded === 0;
  $('#apply-tempo').disabled = !studios.filter(s => s.tempo).every(s => frames.get(s.key)?.adapter);
}
function setStudioTempo(studio,bpm,meter) {
  const item=frames.get(studio.key);
  if (!item.adapter) {
    item.pendingTempo=bpm;
    if(meter)item.pendingMeter=meter;
    return;
  }
  const doc=item.frame.contentDocument;
  // The time signature is shared. Each instrument keeps its own drum sound,
  // rhythm and mute state while following the song selected in another pane.
  if(meter)doc.defaultView.dispatchEvent(new doc.defaultView.CustomEvent('tihulu-session-meter',{detail:{meter}}));
  const inputs=[doc.getElementById(studio.tempo)];
  if (studio.key==='hand') inputs.push(doc.querySelector('#songPanel:not([hidden]) #songTempo'));
  for (const input of inputs.filter(Boolean)) {
    input.value=String(bpm);
    input.dispatchEvent(new doc.defaultView.Event('change',{bubbles:true}));
  }
}
function setSessionTempo(bpm,sourceKey,meter) {
  if (!Number.isInteger(bpm) || bpm<40 || bpm>240) return;
  $('#session-bpm').value=String(bpm);
  for (const studio of studios) {
    if (studio.tempo && studio.key!==sourceKey) setStudioTempo(studio,bpm,meter);
  }
}
function labelControl(button,label) {
  button.title=label;
  button.setAttribute('aria-label',label);
}
function paintWindows({active,minimized}) {
  $('#windows-empty').hidden = layout!=='windows' || minimized.length!==studios.length;
  for (const {key,name} of studios) {
    const item=frames.get(key);
    const maximized=item.panel.dataset.maximized==='true';
    const tucked=minimized.includes(key);
    item.dock.dataset.minimized=String(tucked);
    item.dock.setAttribute('aria-pressed',String(active===key && !tucked));
    labelControl(item.dock, tucked ? tr('Restore '+name,name+' penceresini geri getir') : tr('Bring '+name+' to front',name+' penceresini öne getir'));
    labelControl(item.minimize,tr('Minimize '+name,name+' penceresini küçült'));
    labelControl(item.maximize,maximized ? tr('Restore window size','Önceki boyuta dön') : tr('Maximize '+name,name+' penceresini büyüt'));
    item.maximize.setAttribute('aria-pressed',String(maximized));
    const icon=maximized?'restore':'maximize';
    if (item.maximize.firstElementChild.dataset.icon!==icon) paintIcon(item.maximize.firstElementChild,icon);
    item.resize.hidden=layout!=='windows' || maximized;
    const resizeHint=tr('Resize '+name+' · drag or use arrow keys',name+' boyutunu değiştir · sürükle veya yön tuşlarını kullan');
    labelControl(item.resize,resizeHint);
    const dragHint=tr('Drag to move. Arrow keys move, Shift + arrows resize.','Taşımak için sürükle. Yön tuşları taşır, Shift + yön tuşları boyutlandırır.');
    if (layout==='windows') item.handle.title=dragHint;
    else item.handle.removeAttribute('title');
  }
}
function applyLayout() {
  stage.dataset.layout = layout;
  document.body.classList.toggle('stage-mode',stageMode);
  document.body.dataset.layout=layout;
  $('#stage-mode').setAttribute('aria-pressed',String(stageMode));
  $('#stage-mode').title = stageMode ? tr('Exit stage view','Sahne görünümünden çık') : tr('Fit the workspace to this window','Çalım alanını pencereye sığdır');
  $('#layout-grid').setAttribute('aria-pressed',String(layout==='grid'));
  $('#layout-focus').setAttribute('aria-pressed',String(layout==='focus'));
  const windowed=layout==='windows';
  $('#layout-windows').setAttribute('aria-pressed',String(windowed));
  $('#window-dock').hidden=!windowed;
  labelControl($('#window-arrange'),tr('Arrange all four windows','Dört pencereyi yeniden düzenle'));
  $('#focus-bar').hidden = layout!=='focus';
  $('#focus-instrument').value = featured;
  for (const s of studios) {
    const item = frames.get(s.key);
    item.expand.hidden=windowed;
    item.minimize.hidden=!windowed;
    item.maximize.hidden=!windowed;
    item.handle.tabIndex=windowed?0:-1;
    const selected = layout==='focus' && featured===s.key;
    item.panel.dataset.featured = String(selected);
    const label = selected ? tr('Return to grid','Izgaraya dön') : tr('Expand ','Büyüt · ')+s.name;
    item.expand.title = label;
    item.expand.setAttribute('aria-label',label);
    item.expand.setAttribute('aria-pressed',String(selected));
    paintIcon(item.expand.firstElementChild,selected?'collapse':'expand');
  }
  wm.setEnabled(windowed);
  paintWindows(wm.snapshot());
}
function choose(nextLayout,studio=featured) {
  layout=nextLayout; featured=studio;
  applyLayout();
  save(layoutKey,JSON.stringify({layout,featured,stageMode}));
}
function applyInstrumentLanguage(item) {
  if (!item.adapter) return;
  const child=item.frame.contentWindow;
  child.dispatchEvent(new child.CustomEvent('tihulu-performance-language',{detail:lang}));
}
function paintLanguage() {
  document.documentElement.lang = lang;
  for (const [el,en] of texts) el.textContent = tr(en,el.dataset.tr);
  for (const [el,en] of labels) el.setAttribute('aria-label',tr(en,el.dataset.trLabel));
  document.querySelector('.language').setAttribute('aria-label',tr('Workspace language','Çalım alanının dili'));
  document.querySelector('.layout-switch').setAttribute('aria-label',tr('Workspace layout','Çalım alanı düzeni'));
  document.querySelectorAll('[data-lang]').forEach(el => el.setAttribute('aria-pressed',String(el.dataset.lang===lang)));
  for (const s of studios) {
    const item=frames.get(s.key);
    applyInstrumentLanguage(item);
    item.panel.querySelector('.panel-type').textContent = tr(...s.kind);
    item.error.querySelector('strong').textContent = tr('This studio could not load.','Bu stüdyo yüklenemedi.');
    item.retry.textContent = tr('Reload this panel','Bu paneli yeniden yükle');
  }
  applyLayout();
  updateStatus();
}
function makePanel(s) {
  const panel = document.createElement('article');
  panel.className = 'studio-panel';
  panel.dataset.panel = s.key;
  panel.setAttribute('aria-labelledby','title-'+s.key);
  panel.innerHTML = `<header class="panel-top" data-window-handle>
    <div class="panel-title"><i></i><h3></h3><span class="panel-type"></span></div>
    <div class="window-actions">
      <button class="icon-button" type="button" data-window-minimize hidden><i></i></button>
      <button class="icon-button" type="button" data-window-maximize hidden><i></i></button>
      <button class="icon-button" type="button" data-focus-studio><i></i></button>
    </div>
  </header>
  <button type="button" class="resize-window" data-window-resize hidden><i></i></button>
  <div class="panel-error" hidden><strong></strong><button type="button" class="redo"></button></div>`;
  panel.querySelector('h3').id = 'title-'+s.key;
  panel.querySelector('h3').textContent = s.name;
  paintIcon(panel.querySelector('.panel-title i'),s.key);
  const expand=panel.querySelector('[data-focus-studio]'), error=panel.querySelector('.panel-error'), retry=error.querySelector('button');
  const handle=panel.querySelector('[data-window-handle]');
  handle.setAttribute('aria-labelledby','title-'+s.key);
  const minimize=panel.querySelector('[data-window-minimize]'), maximize=panel.querySelector('[data-window-maximize]');
  const resize=panel.querySelector('[data-window-resize]');
  paintIcon(minimize.firstElementChild,'minimize');
  paintIcon(resize.firstElementChild,'resize');
  const dock=document.createElement('button');
  dock.type='button';
  dock.dataset.windowActivate=s.key;
  dock.innerHTML='<i></i><span></span>';
  dock.querySelector('span').textContent=s.name;
  paintIcon(dock.firstElementChild,s.key);
  panel.id='window-'+s.key;
  dock.setAttribute('aria-controls',panel.id);
  $('#window-list').append(dock);
  dock.onclick=()=>{
    wm.activate(s.key);
    handle.focus({preventScroll:true});
  };
  minimize.onclick=()=>{
    wm.minimize(s.key);
    dock.focus({preventScroll:true});
  };
  maximize.onclick=()=>wm.toggleMaximize(s.key);
  expand.dataset.focusStudio = s.key;
  expand.onclick = () => {
    const next = layout==='focus' && featured===s.key ? 'grid' : 'focus';
    choose(next,s.key);
    if (next==='focus') $('#workspace').scrollIntoView({block:'start'});
    else panel.scrollIntoView({block:'nearest'});
  };
  const option = new Option(s.name,s.key);
  $('#focus-instrument').add(option);
  const frame = document.createElement('iframe');
  frame.title = s.name;
  frame.dataset.studio = s.key;
  frame.allow = ['autoplay','midi','fullscreen',...s.devices.split(';').map(v=>v.trim()).filter(Boolean)].join('; ');
  const item = {panel,frame,expand,error,retry,dock,handle,minimize,maximize,resize,adapter:null};
  frames.set(s.key,item);
  const studioUrl = new URL(s.path+'?performance=1',location.href);
  studioUrl.searchParams.set('v','song-rhythm-2');
  if (s.key === 'pocket' && view === 'stage') studioUrl.hash='trackpad';
  function load() {
    item.adapter?.dispose();
    item.adapter=null;
    error.hidden=true;
    frame.src=studioUrl.href;
    updateStatus();
  }
  frame.addEventListener('load',() => {
    item.adapter?.dispose();
    item.adapter=null;
    try {
      const doc = frame.contentDocument;
      if (doc?.querySelector(s.ready)) {
        item.adapter=mountPerformanceStudio(frame,s.key,{onPanic:panic,onSongTempo:(bpm,meter)=>setSessionTempo(bpm,s.key,meter)});
        if (item.adapter) {
          doc.body.dataset.performanceStudio=s.key;
          applyInstrumentLanguage(item);
          if (item.pendingTempo!=null) {
            setStudioTempo(s,item.pendingTempo,item.pendingMeter);
            delete item.pendingTempo;
            delete item.pendingMeter;
          }
          const css=doc.createElement('link');
          css.rel='stylesheet';
          css.href=new URL('./embed.css?v=be245f2cab87',import.meta.url).href;
          doc.head.append(css);
        }
      }
    } catch { /* A browser error page can have a different origin. */ }
    error.hidden=Boolean(item.adapter);
    updateStatus();
  });
  retry.onclick=load;
  load();
  panel.append(frame);
  stage.append(panel);
}
for (const s of studios) makePanel(s);
const wm=createWindowManager(stage,{onChange:paintWindows});
paintLanguage();
$('#layout-grid').onclick=()=>choose('grid');
$('#layout-focus').onclick=()=>choose('focus');
$('#layout-windows').onclick=()=>{
  choose('windows');
  $('#workspace').scrollIntoView({block:'start'});
};
$('#window-arrange').onclick=()=>{
  wm.arrange();
  notify(tr('Four windows arranged.','Dört pencere düzenlendi.'));
};
$('#focus-instrument').onchange=event=>choose('focus',event.target.value);
$('#stage-mode').onclick=()=>{
  stageMode=!stageMode;
  choose(stageMode ? 'windows' : layout);
  if (stageMode) window.scrollTo(0,0);
  else $('#workspace').scrollIntoView({block:'start'});
};
$('#panic').onclick=panic;
window.addEventListener('keydown',event=>{
  if (event.key==='Escape' && !event.repeat && !dialog.open && !event.isComposing) {
    event.preventDefault();
    panic();
  }
});
for (const button of document.querySelectorAll('[data-lang]')) {
  button.onclick=()=>{
    lang=button.dataset.lang;
    save(langKey,lang);
    $('#tempo-status').textContent='';
    paintLanguage();
  };
}
$('#session-settings').onclick=()=>{
  const pocketTempo=frames.get('pocket').frame.contentDocument?.getElementById('tempo');
  if (pocketTempo) $('#session-bpm').value=pocketTempo.value;
  $('#tempo-status').textContent='';
  dialog.showModal();
};
$('#close-settings').onclick=()=>dialog.close();
$('#tempo-form').onsubmit=event=>{
  event.preventDefault();
  const bpm=$('#session-bpm').valueAsNumber;
  if (!Number.isInteger(bpm) || bpm<40 || bpm>240) return;
  if (!studios.filter(s=>s.tempo).every(s=>frames.get(s.key)?.adapter)) {
    $('#tempo-status').textContent=tr('Wait for the three instruments to load.','Üç enstrümanın yüklenmesini bekle.');
    return;
  }
  setSessionTempo(bpm);
  $('#tempo-status').textContent=tr('Applied '+bpm+' BPM to all three.','Üç enstrümana '+bpm+' BPM uygulandı.');
};
