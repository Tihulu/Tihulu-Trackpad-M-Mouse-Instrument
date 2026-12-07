// SPDX-License-Identifier: AGPL-3.0-or-later
import {MacStudioEngine, DRUM_KITS} from './engine.js';
import {Performance} from './performance.js';
import {setup, deviceNames} from './settings.js';
import {mountSurfaces, noteLabel} from './surface.js';
import {mountTouchBarStudio} from './touchbar-studio.js';
import {createWebHIDLid} from './web-hid-lid.js';
import {createTabBridge} from './tab-bridge.js';
import {SurfacePedals,lidNeutralAngle} from './device-controls.js';
import {mountInstrumentEditor} from './instrument-editor.js';
import {mountEditors} from './editors.js';
import {WORLD_SCALES,scaleLabel,groupLabel} from '../shared/world-scales.js';
import {translator} from '../mobile-studio/language.js';

const $=id=>document.getElementById(id);
const all=s=>[...document.querySelectorAll(s)];
const storageKey='tihulu.mac-studio.setup.v1',langKey='tihulu.mac-studio.lang.v1';
function load(key){try{return localStorage.getItem(key);}catch{return null;}}
let settings;
try{settings=setup(JSON.parse(load(storageKey)));}catch{settings=setup();}
const query=new URLSearchParams(location.search);
const initialDevice=all('[data-device]').find(button=>button.dataset.device===query.get('play'));
let lang=load(langKey)==='tr'?'tr':'en', view=initialDevice?.dataset.device??'trackpad',helperSource='trackpad';
const source=()=>view==='mouse'?'mouse':view==='helper'?helperSource:'trackpad';
const role=()=>view==='helper'?'helper':'instrument';
const txt=(en,tr)=>lang==='tr'?tr:en;
const notify=text=>{$('status').textContent=text;};
function save(){try{localStorage.setItem(storageKey,JSON.stringify(settings));}catch{notify(txt('Session storage is unavailable. Export to save this setup.','Oturum kaydedilemiyor. Seti dışa aktarabilirsin.'));}}
const set=(id,value)=>{$(id).value=String(value);};
const fieldVisible=(id,visible)=>{$(id).closest('label').hidden=!visible;};
const choose=(id,options,value)=>{
  $(id).replaceChildren(...options.map(([v,name])=>new Option(name,v)));
  set(id,value);
};
const translations=all('[data-tr]').map(el=>[el,el.textContent]);
const host=window.webkit?.messageHandlers?.macStudio;
const useTabLink=!host && query.get('hardware')==='link';
const hardwareMode=Boolean(host)||useTabLink;
const send=message=>host?.postMessage(message);
let capture=false,pointerLocked=false,caps={},lidFollowsHardware=true,shownAngle=90,ports={inputs:[],outputs:[]},lastHaptic=0;
let surfaces,editors,instrumentEditor,touchbarStudio,engine,perform,pedals,holdActive=false;
const tabBridge=useTabLink?createTabBridge({
  onState(state) {
    const wasCapturing=capture;
    capture=state==='connected';
    if (!capture) caps={};
    if (wasCapturing && !capture) panic();
    renderBridge();
  },
  onHardware(message) {
    if (message.type==='devices') {
      const next={};
      for (const key of ['trackpad','mouse','haptics','musicalHaptics']) next[key]=message[key]===true;
      for (const name of deviceNames) if (caps[name] && !next[name]) clearSource(name);
      caps=next;
      renderBridge();
    } else if (message.type==='inputReset') {
      panic();
    } else if (message.type==='status') {
      if (typeof message.message==='string') notify(message.message);
    } else if (capture && caps[message.source]) {
      receiveSurface(message);
    }
  }
}):null;
const sendMotor=message=>host?send(message):tabBridge?.send(message);
const motorVoice=hardwareMode?frame=>{if(capture && caps.musicalHaptics)sendMotor({type:"hapticTone",...frame});}:undefined;
const haptic=(cue,test=false)=>{
  const h=settings.haptic;
  if(!caps.haptics||!capture || (!test && (!h.enabled||!['all',cue].includes(h.trigger))))return;
  const now=performance.now();if(!test && now-lastHaptic<32)return;
  sendMotor({type:'haptic',pattern:h.pattern});lastHaptic=now;
};
function notifyEngine(code){
  const message=translator(lang)(code);
  notify(message===code?txt('Check the MIDI port and channel configuration.','MIDI portunu ve kanal ayarlarını kontrol et.'):message);
}
function audioState(){
  $('start-audio').querySelector('span').textContent=engine.running?txt('Audio ready','Ses hazır'):txt('Start audio','Sesi başlat');
  $('start-audio').setAttribute('aria-pressed',String(engine.running));
}
function clearSource(device) {
  if(device===source())surfaces?.stopScroll?.();
  if(device==='trackpad')surfaces?.stopForceClick?.();
  for(const [key,c] of perform.contacts)if(c.source===device)perform.release(key);
  pedals?.clear(device);
}
function stopScreen(){
  editors?.releaseSlotInputs();
  surfaces?.stopScroll?.();
  surfaces?.stopForceClick?.();
  for(const key of perform.contacts.keys())if(key.startsWith('screen:'))perform.release(key);
  if(holdActive){engine.releaseHelper('ui:hold');holdActive=false;}
}
function panic(){
  editors?.releaseSlotInputs();
  surfaces?.stopScroll?.();
  surfaces?.stopForceClick?.();
  holdActive=false;for(const src of deviceNames)pedals?.clear(src);touchbarStudio?.panic();perform.panic();sendMotor({type:'panic'});$('helper-hold').setAttribute('aria-pressed','false');
  $('helper-lock').setAttribute('aria-pressed','false');
  for(const b of all('.touchbar-key.active'))b.classList.remove('active');
}
function stopFromTransport() {
  tabBridge?.disconnect();
  if (browserLid && ['requesting','waiting','live','stale'].includes(browserLid.state)) {
    chooseLidInput('off');
    if (browserLid.state==='requesting') void browserLid.disconnect();
  }
  panic();
}
function sendLabels(){if(host)send({type:'touchbarLayout',labels:touchbarStudio?.labels()??settings.slots.map(s=>s.label),items:touchbarStudio?.items()??[]});}
function showAngle({degrees,source:origin}){
  shownAngle=degrees;
  $('lid-preview').value=String(degrees);
  const label=origin==='hardware'?txt('Sensor','Sensör'):origin==='neutral'?txt('Neutral','Nötr'):txt('Preview','Önizleme');
  $('lid-value').textContent=Number(degrees.toFixed(1))+'° · '+label;
  document.querySelector('.lid-diagram').style.setProperty('--lid-angle',degrees+'deg');
}
const browserLid = host ? null : createWebHIDLid({
  onState() { renderLidInput(); },
  onAngle(degrees) { perform.lid(degrees,'hardware'); }
});
function renderBrowserLid() {
  const group=$('browser-lid'), button=$('browser-lid-connect'), status=$('browser-lid-status');
  group.hidden=Boolean(host);
  if (!browserLid) return;
  const state=browserLid.state;
  const active=['waiting','live','stale'].includes(state);
  button.disabled=!browserLid.supported || state==='requesting';
  button.textContent=active ? txt('Disconnect lid sensor','Kapak sensörünü ayır') : txt('Connect lid sensor','Kapak sensörünü bağla');
  const messages={
    closed:txt('Choose the Mac lid angle sensor if your browser lists one.','Tarayıcının aygıt listesinde görünüyorsa Mac kapak açısı sensörünü seç.'),
    requesting:txt('Choose a lid angle sensor in the browser.','Tarayıcıda kapak açısı sensörünü seç.'),
    waiting:txt('Connected. Move the lid to send its first angle.','Bağlandı. İlk açı ölçümü için kapağı hareket ettir.'),
    live:txt('Receiving the physical lid angle through WebHID.','Fiziksel kapak açısı WebHID üzerinden geliyor.'),
    stale:txt('Angle data stopped or is invalid. The pedal has been released.','Geçerli açı verisi kesildi. Pedal bırakıldı.'),
    unsupported:txt('This browser does not expose WebHID. Use the on-screen pedal, or try Chrome on your Mac.','Bu tarayıcı WebHID sunmuyor. Ekrandaki pedalı kullanabilir veya Mac’te Chrome ile deneyebilirsin.'),
    unavailable:txt('No compatible angle sensor was selected. You can use the on-screen pedal.','Uyumlu bir açı sensörü seçilmedi. Ekrandaki pedalı kullanabilirsin.'),
    denied:txt('Sensor access was not granted. You can try again or use the on-screen pedal.','Sensör izni verilmedi. Yeniden deneyebilir veya ekrandaki pedalı kullanabilirsin.'),
    error:txt('The sensor could not be opened. Reconnect or use the on-screen pedal.','Sensör açılamadı. Yeniden bağlanabilir veya ekrandaki pedalı kullanabilirsin.')
  };
  status.textContent=messages[browserLid.supported?state:'unsupported'] || messages.error;
}
function renderLidInput() {
  renderBrowserLid();
  const available=host ? capture && Boolean(caps.lid) : browserLid?.state==='live';
  if (lidFollowsHardware && (host || available)) perform.selectLidInput(available?'hardware':'off');
  if (!available && perform.lidInput==='hardware') {
    perform.selectLidInput('off');
    if (browserLid) showAngle({degrees:lidNeutralAngle(settings.lid),source:'neutral'});
  }
  const select=$('lid-source');
  select.querySelector('[value="hardware"]').disabled=!available;
  select.value=perform.lidInput;
  $('lid-preview').disabled=perform.lidInput==='hardware';
}
function chooseLidInput(source) {
  lidFollowsHardware=false;
  perform.selectLidInput(source);
  renderLidInput();
}
function midiInput(event) {
  if(event.type==='note' && event.velocity>0)notify('MIDI '+event.channel+' · '+noteLabel(event.note,lang));
}
function portOptions(id,available,selected,emptyLabel) {
  const rows=[['',emptyLabel],...available.map(p=>[p.id,p.name])];
  if(selected&&!available.some(p=>p.id===selected))rows.push([selected,txt('Saved port · offline','Kayıtlı port · çevrimdışı')]);
  choose(id,rows,selected);
}
function displayPorts() {
  portOptions('midi-port',ports.outputs,settings.output.output,txt('Choose output','Çıkış seç'));
  portOptions('midi-input',ports.inputs,settings.output.input,txt('Input off','Giriş kapalı'));
  const msg=$('route-message');
  if(msg)msg.textContent=settings.output.mode==='internal'?'':!ports.outputs.some(p=>p.id===settings.output.output)?
    txt('Connect MIDI and choose an output port.','MIDI’yi bağla ve bir çıkış portu seç.'):
    (settings.output.tuned?txt('Per-note bends use member channels ','Nota başına bend kanalları ')+engine.routes.trackpad.members+' · ':'')+
    txt('Drums on channel 10','Davul kanal 10');
}
function receivePorts(next) {
  ports=next;
  if(!engine)return;
  if(!settings.output.output && ports.outputs.length){
    const selected=ports.outputs.find(p=>p.id==='tihulu-virtual-source')||ports.outputs[0];
    if(engine.setOutput({...settings.output,output:selected.id})){settings.output.output=selected.id;save();}
  }
  if(settings.output.input && engine.midi.selectedInput!==settings.output.input && ports.inputs.some(p=>p.id===settings.output.input)){
    void engine.setInput(settings.output.input).catch(()=>notifyEngine('midiError'));
  }
  displayPorts();
}
engine=new MacStudioEngine({getProfiles:()=>settings,nativeSend:host?send:undefined,onPorts:receivePorts,onInput:midiInput,onNotice:notifyEngine});
perform=new Performance({engine,onVoice:motorVoice,settings:()=>settings,onContact:(c,on)=>{surfaces?.draw(c,on);if(c.role==='helper'){const points=[...perform.contacts.values()].filter(p=>p.source===c.source&&p.role==='helper');pedals?.update(c.source,points,settings[c.source].pedal);}},onHaptic:cue=>haptic(cue),
  onLid:showAngle,onSlot:(i,active,locked)=>editors?.paintSlot(i,active,locked),
  onStart:audioState,onError:()=>notify(txt('Audio could not start. Press Start audio.','Ses başlatılamadı. Sesi başlat düğmesine bas.'))});
pedals=new SurfacePedals((src,down)=>{
  const owner='device-pedal:'+src;
  if(down)perform.ready(()=>{if(pedals.state.get(src)?.active)engine.setSurfacePedal(src,owner,true,settings);});
  else engine.releaseHelper(owner);
});
surfaces=mountSurfaces({performance:perform,getDevice:()=>({source:source(),role:role(),visible:['trackpad','mouse','helper'].includes(view)}),
  settings:()=>settings,language:()=>lang,isCapturing:()=>capture,save,suppressPointer:()=>capture && (caps.trackpad||caps.mouse)});
editors=mountEditors({allowFunctionKeys:!hardwareMode,getSetup:()=>settings,requestSetupFile:host?cmd=>{
  if(caps.setupFiles)send(cmd);
  else notify(txt('Download the current Mac companion to open or save setup files.','Set dosyalarını açmak ve kaydetmek için güncel Mac yardımcısını indir.'));
}:undefined,replaceSetup:next=>{
  panic();settings=next;applyAudioSettings();
  if(engine.midi.ready)void engine.setInput(ports.inputs.some(p=>p.id===settings.output.input)?settings.output.input:'');
  save();render();
},source,role,lang:()=>lang,save,perform,stopSource:clearSource,panic,notify,sendLabels,latestAngle:()=>shownAngle,neutralizeLid:()=>{chooseLidInput('off');showAngle({degrees:lidNeutralAngle(settings.lid),source:'neutral'});}});
instrumentEditor=mountInstrumentEditor({settings:()=>settings,source,hardwareMode,lang:()=>lang,change:patch=>{clearSource(source());Object.assign(settings[source()],patch);save();renderView();}});
touchbarStudio=mountTouchBarStudio({engine,perform,getSetup:()=>settings,lang:()=>lang,notify,sendLayout:()=>{editors.syncFunctionKeys();sendLabels();},sendState:state=>send({type:'touchbarState',...state}),save,onVoice:motorVoice,applyLid:lid=>{perform.releaseLid('hardware');perform.releaseLid('preview');settings.lid=setup({lid}).lid;save();editors.renderLid();}});
const nativeEditor=document.createElement('button');nativeEditor.type='button';nativeEditor.className='secondary';nativeEditor.id='native-device-editor';
nativeEditor.onclick=()=>{panic();send({type:'openNativeEditor',section:view});};
$('bridge-download').before(nativeEditor);
$('tab-download').href='https://tihulu.github.io/Tihulu-Web-Studio/mac-studio/Tihulu-Trackpad-Link.zip';
const routeMessage=document.createElement('p');routeMessage.id='route-message';routeMessage.setAttribute('role','status');
$('midi-input').closest('.detail-body').append(routeMessage);
function applyAudioSettings(){engine.setVolume(settings.volume);engine.setOutput(settings.output);}
function renderTabLink() {
  const state=tabBridge.state;
  const pending=['connecting','focus','starting'].includes(state);
  const connected=state==='connected';
  const button=$('tab-connect');
  button.textContent=connected?txt('Disconnect trackpad','Trackpad bağlantısını kes'):
    pending?txt('Cancel connection','Bağlantıyı iptal et'):txt('Connect trackpad to this tab','Trackpad’i bu sekmeye bağla');
  button.setAttribute('aria-pressed',String(connected));
  button.setAttribute('aria-busy',String(pending));
  $('bridge-status').textContent=connected?txt('Trackpad Link connected','Trackpad Link bağlı'):
    pending?txt('Connecting…','Bağlanıyor…'):txt('Browser','Tarayıcı');
  let hint;
  if (connected) {
    const detected=[caps.trackpad?'Trackpad':'',caps.mouse?'Magic Mouse':'',
      caps.haptics?txt('haptic feedback','dokunsal geri bildirim'):'',
      caps.musicalHaptics?txt('musical haptics','müzikal titreşim'):''].filter(Boolean);
    hint=detected.length?txt('Detected · ','Algılanan · ')+detected.join(', '):
      txt('Trackpad Link is running. No supported surface or haptic motor has been detected.',
          'Trackpad Link çalışıyor. Uyumlu temas yüzeyi veya haptik motor algılanmadı.');
  } else if (state==='focus') {
    hint=txt('Return to this tab to start playing.','Çalmaya başlamak için bu sekmeye dön.');
  } else if (pending) {
    hint=txt('Connecting to Trackpad Link on this Mac. Allow local network access if asked.',
      'Bu Mac’teki Trackpad Link’e bağlanılıyor. Tarayıcı sorarsa yerel ağ erişimine izin ver.');
  } else if (state==='incompatible') {
    hint=txt('Download and open the current Trackpad Link, then reconnect.',
      'Güncel Trackpad Link’i indirip aç, ardından yeniden bağlan.');
  } else if (state==='unavailable') {
    hint=txt('Open Trackpad Link on your Mac, allow local network access in your browser, then reconnect. If the browser blocks the link, try Chrome.',
      'Mac’te Trackpad Link’i aç, tarayıcıda yerel ağ erişimine izin ver ve yeniden bağlan. Tarayıcı bağlantıyı engelliyorsa Chrome’u dene.');
  } else if (state==='lost') {
    hint=txt('Connection lost. Notes and haptics stopped. Connect again to play.',
      'Bağlantı kesildi. Notalar ve titreşim durdu. Çalmak için yeniden bağlan.');
  } else if (state==='paused') {
    hint=txt('Trackpad Link stopped when this tab lost focus. Connect again to play.',
      'Sekme odağını kaybedince Trackpad Link durdu. Çalmak için yeniden bağlan.');
  } else {
    hint=txt('Connect to the Trackpad Link running on this Mac.','Bu Mac’te çalışan Trackpad Link’e bağlan.');
  }
  $('bridge-hint').textContent=hint;
}
function renderBridge() {
  renderLidInput();
  surfaces?.syncScroll?.();
  surfaces?.syncForceClick?.();
  $('hardware-setup').hidden=!hardwareMode;
  document.querySelector('.hardware-shortcut').hidden=!hardwareMode;
  $('haptics-panel').hidden=!hardwareMode;
  fieldVisible('hardware-role',hardwareMode);
  $('bridge-connect').hidden=!host;
  $('tab-connect').hidden=!useTabLink;
  $('tab-download').hidden=!useTabLink;
  $('pointer-lock').closest('label').hidden=!host;
  $('bridge-connect').disabled=!host;
  $('bridge-connect').textContent=capture?txt('Stop hardware','Donanımı durdur'):txt('Enable hardware','Donanımı etkinleştir');
  $('bridge-connect').setAttribute('aria-pressed',String(capture));
  if (host) {
    $('bridge-status').textContent=capture?txt('Capture on','Yakalama açık'):txt('Companion ready','Yardımcı hazır');
    const detected=['trackpad','mouse','lid','touchBar','haptics'].filter(k=>caps[k]).map(k=>({trackpad:'Trackpad',mouse:'Magic Mouse',lid:txt('lid angle','kapak açısı'),touchBar:'Touch Bar',haptics:txt('haptics','haptik')})[k]);
    $('bridge-hint').textContent=detected.length?txt('Detected · ','Algılanan · ')+detected.join(', '):
      txt('Enable hardware, then touch the device you want to play.','Donanımı etkinleştir, sonra çalmak istediğin aygıta dokun.');
  } else if (tabBridge) {
    renderTabLink();
  }
  $('pointer-lock').disabled=!host||!capture;$('pointer-lock').checked=pointerLocked;
  nativeEditor.hidden=!host||!caps.nativeEditor;nativeEditor.textContent=txt('Open original Mac editor','Özgün Mac editörünü aç');
  $('haptic-test').disabled=!capture||!caps.haptics;
  $('haptic-link-setup').hidden=!useTabLink||capture;
}
function renderView(){
  const cfg=settings[source()];
  const panels={performance:['mouse','trackpad'],helper:['helper'],lid:['lid'],touchbar:['touchbar']};
  for(const [name,views] of Object.entries(panels))$('panel-'+name).hidden=!views.includes(view);
  for(const b of all('[data-device]'))b.setAttribute('aria-pressed',String(b.dataset.device===view));
  const names={trackpad:'Trackpad',mouse:'Magic Mouse',helper:txt('MIDI Helper','MIDI Yardımcısı'),lid:txt('Lid pedal','Kapak pedalı'),touchbar:'Touch Bar'};
  $('device-title').textContent=names[view];
  const hints={trackpad:txt('Hold a note and slide sideways to change its pitch.','Bir notayı tut ve perdesini değiştirmek için yatay kaydır.'),
    mouse:hardwareMode?txt('Play the surface with a pointer or a connected Magic Mouse.','Yüzeyi imleçle veya bağlı Magic Mouse ile çal.'):
      txt('Move across the surface to change pitch. The browser follows the mouse pointer.','Perdeyi değiştirmek için yüzeyde yatay hareket et. Tarayıcı fare imlecinin konumunu izler.'),
    helper:hardwareMode?txt('Set Hardware role to MIDI Helper to use the physical device.','Fiziksel aygıt için Donanımın görevi bölümünden MIDI Yardımcısı’nı seç.'):
      txt('Use the XY pad to control expression, pitch or a MIDI assignment.','İfadeyi, perdeyi veya atadığın MIDI denetimini XY yüzeyinden kontrol et.'),
    lid:txt('Capture two comfortable lid angles, then choose what the pedal controls.','Kapağı rahat kullanabileceğin iki açıda kalibre et, ardından pedalın görevini seç.'),
    touchbar:txt('Play piano, chords and controller strips, or assign eight custom slots.','Piyano, akor ve denetim şeritlerini çal ya da sekiz özel yuva ata.')};
  $('device-hint').textContent=hints[view];
  $('mapping-editor').hidden=!['trackpad','mouse','helper'].includes(view);
  set('helper-device',helperSource);
  const pedal=cfg.pedal;
  set('helper-gesture',pedal.gesture);set('helper-threshold',Math.round(pedal.threshold*100));$('helper-share').checked=pedal.share;
  fieldVisible('helper-threshold',['size','pressure','toggle'].includes(pedal.gesture));
  fieldVisible('helper-share',pedal.gesture!=='off');
  for(const b of all('button[data-mode]'))b.setAttribute('aria-pressed',String(b.dataset.mode===cfg.mode));
  set('scale',cfg.scale);set('root',cfg.root);set('octave',cfg.octave);set('drum-kit',cfg.kit);
  $('vibrato').checked=cfg.vibrato;
  for(const id of ['root','scale','octave','vibrato'])fieldVisible(id,cfg.mode!=='drums');
  fieldVisible('drum-kit',cfg.mode==='drums');
  const lock=perform.locked.has('ui:lock');$('helper-lock').setAttribute('aria-pressed',String(lock));
  editors.renderProfile();instrumentEditor.render();surfaces.render();
}
function render() {
  document.documentElement.lang=lang;
  $('device-guide').href=new URL('./guide.html?lang='+lang, import.meta.url).href;
  for(const [el,en] of translations)el.textContent=lang==='tr'?el.dataset.tr:en;
  $('lang').ariaLabel=lang==='en'?'Türkçeye geç':'Switch to English';
  $('lang').textContent=lang==='en'?'EN / TR':'TR / EN';
  choose('root',(lang==='en'?['C','D♭','D','E♭','E','F','G♭','G','A♭','A','B♭','B']:['Do','Re♭','Re','Mi♭','Mi','Fa','Sol♭','Sol','La♭','La','Si♭','Si']).map((n,i)=>[i,n]),0);
  choose('octave',Array.from({length:9},(_,i)=>[i,String(i)]),4);
  const groups=new Map();
  for(const scale of WORLD_SCALES){if(!groups.has(scale.group)){const g=document.createElement('optgroup');g.label=groupLabel(scale.group,lang);groups.set(scale.group,g);}
    groups.get(scale.group).append(new Option(scaleLabel(scale,lang),scale.id));}
  $('scale').replaceChildren(...groups.values());
  choose('drum-kit',DRUM_KITS.map(k=>[k.id,lang==='tr'?k.titleTR:k.title]),settings[source()].kit);
  set('volume',Math.round(settings.volume*100));set('output-mode',settings.output.mode);set('midi-channel',settings.output.channel);
  $('route-tuned').checked=settings.output.tuned;
  $('haptic-enabled').checked=settings.haptic.enabled;set('haptic-pattern',settings.haptic.pattern);set('haptic-trigger',settings.haptic.trigger);
  renderView();editors.renderBar();touchbarStudio?.render();editors.renderLid();editors.renderSets();displayPorts();renderBridge();audioState();
}
for(const button of all('[data-device]'))button.onclick=()=>{
  stopScreen();view=button.dataset.device;renderView();
};
$('helper-device').onchange=e=>{stopScreen();helperSource=e.target.value;renderView();};
$('panel-performance').addEventListener('click',e=>{
  const b=e.target.closest('button[data-mode]');if(!b)return;
  clearSource(source());settings[source()].mode=b.dataset.mode;save();renderView();
});
for(const key of ['root','scale','octave','drum-kit','vibrato']){
  $(key).onchange=e=>{
    clearSource(source());
    const cfg=settings[source()];
    cfg[key==='drum-kit'?'kit':key]=key==='vibrato'?e.target.checked:['root','octave'].includes(key)?Number(e.target.value):e.target.value;
    save();renderView();
  };
}
for(const id of ['helper-gesture','helper-threshold','helper-share'])$(id).onchange=()=>{
  clearSource(source());Object.assign(settings[source()].pedal,{gesture:$('helper-gesture').value,
    threshold:Math.max(0,Math.min(1,($('helper-threshold').valueAsNumber||0)/100)),share:$('helper-share').checked});
  save();renderView();
};
for(const id of ['hybrid','sustain','wah'])$('helper-preset-'+id).onclick=()=>{
  clearSource(source());const cfg=settings[source()];
  cfg.role='helper';cfg.pedal.gesture=id==='sustain'?'hold':'off';cfg.pedal.share=id==='hybrid';
  const lanes=id==='sustain'?[]:id==='wah'?[{source:'y',target:'cc',cc:4}]:
    [{source:'x',target:'pitch'},{source:'y',target:'vibrato'},{source:'size',target:'expression'}];
  cfg.helperMappings=setup({trackpad:{helperMappings:lanes}}).trackpad.helperMappings;save();renderView();
};
$('lang').onclick=()=>{lang=lang==='en'?'tr':'en';try{localStorage.setItem(langKey,lang);}catch{}render();};
$('start-audio').onclick=()=>perform.ready(audioState);
$('panic').onclick=()=>{stopFromTransport();notify(txt('All notes and controls released.','Tüm notalar ve kontroller bırakıldı.'));};
$('volume').oninput=e=>{settings.volume=e.target.valueAsNumber/100;engine.setVolume(settings.volume);save();};
for(const id of ['output-mode','midi-port','midi-channel','route-tuned'])$(id).onchange=()=>{
  const next={...settings.output,mode:$('output-mode').value,output:$('midi-port').value,
    channel:$('midi-channel').valueAsNumber,tuned:$('route-tuned').checked};
  if(!Number.isInteger(next.channel)||next.channel<1||next.channel>16){set('midi-channel',settings.output.channel);return;}
  panic();
  if(engine.setOutput(next)){settings.output=next;save();displayPorts();}else render();
};
$('midi-connect').onclick=async()=>{
  try{const p=await engine.connectMIDI();receivePorts(p);notify(p.outputs.length?txt('MIDI connected.','MIDI bağlandı.'):txt('MIDI is enabled. Connect an output device.','MIDI açık. Bir çıkış aygıtı bağla.'));}
  catch(e){notify(e.code==='unsupported'?txt('This browser does not provide Web MIDI. For Logic, open this page in Chrome and choose an enabled IAC bus.','Bu tarayıcı Web MIDI sunmuyor. Logic için sayfayı Chrome’da aç ve etkin bir IAC portunu seç.'):txt('MIDI could not connect. Check the browser permission and try again.','MIDI bağlanamadı. Tarayıcı iznini kontrol edip tekrar dene.'));}
};
$('midi-input').onchange=async e=>{
  const id=e.target.value;
  perform.ready(audioState);
  try{const okay=await engine.setInput(id);if(id && !okay){displayPorts();return;}
    settings.output.input=id;save();}
  catch{displayPorts();notifyEngine('midiError');}
};
function holdSustain(down) {
  holdActive=down;$('helper-hold').setAttribute('aria-pressed',String(down));
  if(down)perform.ready(()=>{if(holdActive)engine.setHelper('sustain',1,'ui:hold');});
  else engine.releaseHelper('ui:hold');
}
const hold=$('helper-hold');
hold.onpointerdown=e=>{if(e.button!==0)return;e.preventDefault();try{hold.setPointerCapture(e.pointerId);}catch{}holdSustain(true);};
for(const type of ['pointerup','pointercancel','lostpointercapture','blur'])hold.addEventListener(type,()=>{if(holdActive)holdSustain(false);});
hold.onkeydown=e=>{if([' ','Enter'].includes(e.key)&&!e.repeat){e.preventDefault();holdSustain(true);}};
hold.onkeyup=e=>{if([' ','Enter'].includes(e.key)){e.preventDefault();holdSustain(false);}};
$('helper-lock').onclick=()=>{$('helper-lock').setAttribute('aria-pressed',String(perform.toggle('ui:lock')));};
for(const k of ['enabled','pattern','trigger'])$('haptic-'+k).onchange=e=>{
  settings.haptic[k]=k==='enabled'?e.target.checked:e.target.value;save();
};
$('haptic-test').onclick=()=>haptic('test',true);
$('lid-source').onchange=e=>chooseLidInput(e.target.value);
$('browser-lid-connect').onclick=()=>{
  if (!browserLid?.supported) return;
  if (['waiting','live','stale'].includes(browserLid.state)) {
    void browserLid.disconnect();
  } else {
    lidFollowsHardware=true;
    const connection=browserLid.connect();
    perform.ready(audioState);
    void connection;
  }
};
$('bridge-connect').onclick=()=>{if(capture){send({type:'stop'});panic();}else{perform.ready(audioState);send({type:'start'});}};
$('tab-connect').onclick=()=>{
  if (!tabBridge) return;
  if (tabBridge.pendingOrActive) { tabBridge.disconnect(); return; }
  perform.ready(audioState);
  tabBridge.connect();
};
$('pointer-lock').onchange=e=>send({type:'pointerLock',enabled:e.target.checked});
window.addEventListener('macstudio-native',event=>{
  const m=event.detail;
  if(!host||!m||typeof m!=='object')return;
  if(m.type==='setupFile'){editors.nativeFileResult(m);return;}
  if(engine.nativeMessage(m))return;
  if(m.type==='devices'){caps={...m};renderBridge();return;}
  if(m.type==='capture'){
    const starting=!capture && m.active===true;
    capture=m.active===true;
    if(!capture){panic();pointerLocked=false;}
    if(starting){
      sendLabels();const id=settings.output.input;
      if(id&&ports.inputs.some(p=>p.id===id))void engine.setInput(id);
    }
    renderBridge();return;
  }
  if(m.type==='inputReset'){panic();return;}
  if(m.type==='pointerLock'){pointerLocked=m.enabled===true;renderBridge();return;}
  if(m.type==='status'){if(typeof m.message==='string')notify(m.message);return;}
  if(!capture)return;
  if(m.type==='lid'){perform.lid(m.degrees,'hardware',Number.isFinite(m.timestamp)?m.timestamp*1000:performance.now());return;}
  if(m.type==='touchbar'){
    if(!touchbarStudio?.nativeEvent(m)){
      const point=[m.value,m.y,m.width].every(Number.isFinite)?{x:m.value,y:m.inside===false?-1:m.y,width:m.width}:undefined;
      perform.slot(m.index,m.down===true,m.value,'hardware',m.owner,m.cancelled===true,point);
    }
    return;
  }
  receiveSurface(m);
});
function receiveSurface(m) {
  if(m.type==='button' && deviceNames.includes(m.source)){
    const key='hw:'+m.source+':'+m.id,c=perform.contacts.get(key);
    if(c)perform.contact(key,m.source,c.role,{x:c.rawX,y:c.rawY,size:c.size,pressure:m.pressure,pressed:m.down===true});
    return;
  }
  if(m.type==='contacts'&&deviceNames.includes(m.source)&&Array.isArray(m.contacts)){
    const prefix='hw:'+m.source+':', active=new Set();
    for(const c of m.contacts.slice(0,24)){
      if(!c||!['number','string'].includes(typeof c.id)||!Number.isFinite(c.x)||!Number.isFinite(c.y))continue;
      const owner=prefix+c.id;active.add(owner);
      perform.contact(owner,m.source,settings[m.source].role,c);
    }
    for(const key of perform.contacts.keys())if(key.startsWith(prefix)&&!active.has(key))perform.release(key);
  }
}
window.addEventListener('keydown',e=>{if(e.key==='Escape'){stopFromTransport();if(pointerLocked)send({type:'pointerLock',enabled:false});}});
function leavePerformancePage() {
  // The browser's local-network permission dialog can temporarily take focus.
  // Raw input is armed only once the tab regains focus after the handshake.
  if (tabBridge && !['connecting','focus'].includes(tabBridge.state)) tabBridge.disconnect('paused');
  if (browserLid && ['waiting','live','stale'].includes(browserLid.state)) void browserLid.disconnect();
  panic();
}
window.addEventListener('blur',leavePerformancePage);
window.addEventListener('pagehide',()=>{tabBridge?.disconnect('paused');void browserLid?.disconnect();panic();if(host&&capture)send({type:'stop'});});
document.addEventListener('visibilitychange',()=>{if(document.hidden){tabBridge?.disconnect('paused');void browserLid?.disconnect();panic();}});
applyAudioSettings();render();
if(host)send({type:'status'});
document.body.dataset.studioReady='true';
