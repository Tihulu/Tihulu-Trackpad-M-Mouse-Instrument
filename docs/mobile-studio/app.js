// SPDX-License-Identifier: AGPL-3.0-or-later
import {WORLD_SCALES,getScale,scaleLabel,groupLabel} from '../shared/world-scales.js';
import {bankKey,pitchName,resolvePad,voicings,validPad} from './pad-bank.js';
import {makePadEditor} from './pad-editor.js';
import {MusicEngine, PATTERNS, DRUM_NOTES} from './music.js';
import {SensorInput} from './sensors.js';
import {AIR_TARGETS,airMapping,assignAirAxis,mapAirFrame,normalizeAirProfiles} from './air-mapping.js';
import {makeMixer} from './mixer.js';
import {translator} from './language.js';
import {icon} from './icons.js';

const $ = selector => document.querySelector(selector);
const all = selector => [...document.querySelectorAll(selector)];
const clamp = (n, lo=0, hi=1) => Math.max(lo,Math.min(hi,n));
const choices = (v, values, fallback) => values.includes(v) ? v : fallback;
const storageKey = 'tihulu-pocket-instrument-v1';
let saved;
try { saved = JSON.parse(localStorage.getItem(storageKey)) || {}; } catch { saved = {}; }
const targets = ['off','pitch','expression','filter','vibrato','sustain'];
const axes = ['x','y','z'];
const sequenceParts = ['arp','bass'];
const settings = {
  lang: saved.lang === 'tr' ? 'tr' : 'en', root: choices(saved.root,[...Array(12).keys()],0),
  scale: (getScale(saved.scale)?.id||getScale('major').id),
  voicing:choices(saved.voicing,voicings,'stack'), customBanks: {}, latch: saved.latch === true,
  tempo: clamp(Number(saved.tempo)||110,40,240), source: 'touch',
  sensitivity: clamp(Number(saved.sensitivity)||1,.25,2), airMode: choices(saved.airMode,['thereminMode','beam'],'thereminMode'),
  facing: choices(saved.facing,['user','environment'],'user'), axes: {}, sequences: {},
  airProfiles: normalizeAirProfiles(saved.airProfiles),
};
if(saved.customBanks && typeof saved.customBanks==='object') {
  for(const [key,bank] of Object.entries(saved.customBanks)) {
    if(!bank || typeof bank!=='object' || !key.includes('@'))continue;
    const clean={};for(let i=0;i<8;i++){const pad=validPad(bank[i]);if(pad)clean[i]=pad;}
    if(Object.keys(clean).length)settings.customBanks[key]=clean;
  }
}
for (const [i,axis] of axes.entries()) settings.axes[axis] = choices(saved.axes?.[axis],targets,['pitch','expression','filter'][i]);
for (const part of sequenceParts) {
  const old = saved.sequences?.[part];
  settings.sequences[part] = {enabled:old?.enabled===true, rate:choices(old?.rate,['1/4','1/8','1/16'],'1/8'),
    pattern:choices(old?.pattern,PATTERNS[part],part==='arp'?'up':'groove')};
}
function save() { try { localStorage.setItem(storageKey,JSON.stringify(settings)); } catch {} }
const t = key => translator(settings.lang)(key);
const engine = new MusicEngine({
  onNotice:key=>{if(signalKey!==key)signal(key);},
  onStep(part,step,notes) {
    const indicators = all('#'+part+'-steps b');
    for (const [index,el] of indicators.entries()) el.classList.toggle('current',notes.length>0 && index===step%16);
  },
  onPorts:ports=>mixer?.portsChanged(ports),onInput:event=>mixer?.inputEvent(event),
});
let mixer;
let mode = 'chords', latched = null, signalKey = 'ready', sensorState = 'stopped', sensorMessage = '';
let epoch = 0, pendingStart = null, surfacePointer = null, lastFrame = null;
const held = new Map();
const drums = ['kick','snare','closedhat','openhat','clap','tomlow','crash','ride'];
const shortcuts = ['a','s','d','f','g','h','j','k'];
const noteNames = {en:['C','D♭','D','E♭','E','F','F♯','G','A♭','A','B♭','B'],tr:['Do','Re♭','Re','Mi♭','Mi','Fa','Fa♯','Sol','La♭','La','Si♭','Si']};
function currentBank(){return bankKey(getScale(settings.scale),settings.root);}
function chord(index) {
  const overrides=settings.customBanks[currentBank()];
  const pad=resolvePad(getScale(settings.scale),settings.root,index,settings.voicing,overrides,settings.lang);
  return {...pad,customName:overrides?.[index]?.name};
}
function fillScales() {
  const groups=new Map();
  for(const preset of WORLD_SCALES){
    if(!groups.has(preset.group)) {
      const optgroup=document.createElement('optgroup');optgroup.label=groupLabel(preset.group,settings.lang);
      groups.set(preset.group,optgroup);
    }
    groups.get(preset.group).append(new Option(scaleLabel(preset,settings.lang),preset.id));
  }
  $('#scale').replaceChildren(...groups.values());$('#scale').value=settings.scale;
}
function selectOptions(el,values,selected,label=t) {
  el.replaceChildren(...values.map(v=>new Option(label(v),v)));
  el.value=String(selected);
}
function signal(key) { signalKey=key; $('#signal-value').textContent=t(key); }
let observedAudioContext;
function audioUI() {
  const button=$('#audio-start'), context=engine.audio.context;
  if(context!==observedAudioContext) {
    observedAudioContext?.removeEventListener('statechange',audioUI);
    context?.addEventListener('statechange',audioUI);
    observedAudioContext=context;
  }
  button.classList.toggle('playing',engine.audio.ready);
  button.querySelector('span').textContent=t(engine.audio.ready?'playing':'start');
}
function performanceReady() {
  return engine.running && (!engine.audio.context || engine.audio.ready);
}
function unlock() {
  if (performanceReady()) return Promise.resolve(true);
  if (!pendingStart) {
    const current=epoch;
    const task=engine.start().catch(()=>false).then(ok=>{
      if(current===epoch) {audioUI(); signal(ok?'audioReady':'audioFail');}
      return ok && current===epoch;
    }).finally(()=>{if(pendingStart===task) pendingStart=null;});
    pendingStart=task;
  }
  return pendingStart;
}
function perform(callback) {
  if(performanceReady()) {callback();return;}
  const current=epoch;
  unlock().then(ok=>{if(ok && current===epoch) callback();});
}
function lightPads() {
  for(const el of all('.pad')) {
    const idx=Number(el.dataset.index);
    const on=(mode==='chords' && latched===idx) || [...held.values()].some(h=>h.mode===mode && h.i===idx);
    el.classList.toggle('active',on);el.setAttribute('aria-pressed',String(on));
  }
  if(mode==='chords'||mode==='drums') {
    const last=[...held.values()].filter(h=>h.mode===mode).at(-1);
    const index=last?.i??(mode==='chords'?latched:null);
    $('#note-readout').textContent=index==null?'—':mode==='chords'?chord(index).name:t(drums[index]);
  }
  $('.signal').classList.toggle('hot',held.size>0||latched!=null||lastFrame?.active===true);
}
function lift(owner) {
  if(!held.has(owner)) return;
  if(held.get(owner).mode==='test')engine.helperTestOff(owner);
  else engine.chordOff(owner);
  held.delete(owner);lightPads();
}
function unlatch() {engine.chordOff('latch');latched=null;lightPads();}
function playPad(owner,i) {
  if(held.has(owner)||!['drums','chords'].includes(mode))return;
  const part=mode, item={mode:part,i};if(part==='chords'&&!chord(i).notes.length)return;held.set(owner,item);
  if(part==='drums') perform(()=>engine.drum(drums[i]));
  else if(settings.latch) {
    if(latched===i) unlatch();
    else {
      latched=i;
      perform(()=>{if(latched===i)engine.chordOn('latch',chord(i).notes);});
    }
  } else perform(()=>{if(held.get(owner)===item)engine.chordOn(owner,chord(i).notes);});
  lightPads();
}
function bindHold(el,down,up) {
  el.addEventListener('pointerdown',e=>{
    if(e.button!==0)return;
    e.preventDefault();el.setPointerCapture(e.pointerId);down('p'+e.pointerId);
  });
  for(const type of ['pointerup','pointercancel','lostpointercapture'])el.addEventListener(type,e=>up('p'+e.pointerId));
  el.addEventListener('keydown',e=>{
    if(e.key!==' '&&e.key!=='Enter')return;
    e.preventDefault();if(!e.repeat) down('focus');
  });
  el.addEventListener('keyup',e=>{if(e.key===' '||e.key==='Enter'){e.preventDefault();up('focus');}});
  el.addEventListener('blur',()=>up('focus'));
  el.addEventListener('click',e=>{
    if(e.detail!==0 || e.defaultPrevented)return;
    down('assist');setTimeout(()=>up('assist'),190);
  });
}
function makePads() {
  const grid=$('#pads');grid.replaceChildren();
  for(let i=0;i<8;i++) {
    const el=document.createElement('button'), isChord=mode==='chords', c=chord(i), d=drums[i];
    el.type='button';el.className='pad';el.disabled=isChord&&!c.notes.length;el.dataset.index=i;el.dataset[isChord?'chord':'drum']=isChord?i:d;
    el.innerHTML='<span class="pad-degree"><span></span><i></i></span><strong></strong><small></small>';
    el.querySelector('.pad-degree span').textContent=isChord?c.degree:'MIDI '+DRUM_NOTES[d];
    el.querySelector('strong').textContent=isChord?c.name:t(d);
    el.querySelector('small').textContent=isChord?t(c.quality):shortcuts[i].toUpperCase();
    el.setAttribute('aria-keyshortcuts',shortcuts[i].toUpperCase());bindHold(el,owner=>playPad(owner,i),lift);
    grid.append(el);
  }
  lightPads();
}
const patternLabel=id=>t(({root:'rootPattern',octave:'octavePattern',arp:'arpPattern'})[id]||id);
function renderLanes() {
  const host=$('#lanes');host.replaceChildren();
  for(const part of sequenceParts) {
    const lane=document.createElement('section'),state=settings.sequences[part];lane.className='lane '+part;
    lane.innerHTML='<div class="lane-top"><span class="lane-icon">'+icon(part==='arp'?'steps':'bass')+'</span><h3></h3><button class="switch" type="button" role="switch"><i></i></button></div><div class="steps" aria-hidden="true"></div><div class="lane-settings"><label><span></span><select></select></label><label><span></span><select></select></label></div>';
    lane.querySelector('h3').textContent=t(part);
    const btn=lane.querySelector('.switch');btn.id=part+'-enabled';btn.setAttribute('aria-checked',String(state.enabled));btn.setAttribute('aria-label',t(part));
    btn.onclick=()=>{state.enabled=!state.enabled;engine.setSequence(part,state);btn.setAttribute('aria-checked',String(state.enabled));
      if(!state.enabled) lane.querySelectorAll('.current').forEach(el=>el.classList.remove('current'));else void unlock();save();};
    const steps=lane.querySelector('.steps');steps.id=part+'-steps';
    for(let i=0;i<16;i++){const b=document.createElement('b');if(i%4===0)b.className='beat';steps.append(b);}
    for(const [index,key] of ['pattern','rate'].entries()) {
      const label=lane.querySelectorAll('label')[index];const sel=label.querySelector('select');
      sel.id=part+'-'+(key==='rate'?'rate':'style');label.querySelector('span').textContent=t(key==='rate'?'rate':'style');
      selectOptions(sel,key==='rate'?['1/4','1/8','1/16']:PATTERNS[part],state[key],key==='rate'?v=>v:patternLabel);
      sel.onchange=()=>{state[key]=sel.value;engine.setSequence(part,state);save();};
    }
    host.append(lane);
  }
}
let currentAirMapping = {};
const axisMeters = new Map();
function airMode() { return settings.source === 'depth' ? 'beam' : settings.airMode; }
function clearCoordinates() {
  for (const meter of axisMeters.values()) meter.textContent = '—';
  $('#depth-distance').hidden = true;
  $('#xr-readout').textContent = '';
}
function releaseFrame() {
  engine.airOff();for(const axis of axes) engine.releaseControl('helper','axis-'+axis);
  lastFrame=null;clearCoordinates();$('#surface').classList.remove('active');$('#surface-dot').style.cssText='';
  if(mode==='air'||mode==='helper')$('#note-readout').textContent='—';lightPads();
}
function handleFrame(frame) {
  if(!['air','helper'].includes(mode)||frame.source!==settings.source)return;
  if(!frame.active){releaseFrame();return;}
  lastFrame=frame;
  const x=clamp(frame.x),y=clamp(frame.y);
  for (const [axis,meter] of axisMeters) {
    const value = Number.isFinite(frame[axis]) ? Math.round(clamp(frame[axis])*100)+'%' : '—';
    if (meter.textContent !== value) meter.textContent = value;
  }
  let readout;
  if(mode==='air') {
    const mapped=mapAirFrame(frame,currentAirMapping,settings.root,settings.sensitivity);
    if(engine.running) engine.air(mapped.pitch,mapped.level,mapped.controls);
    const note=Math.round(mapped.pitch);
    readout=noteNames[settings.lang][note%12]+(Math.floor(note/12)-1);
  } else {
    if(engine.running) for(const axis of axes) {
      if(!Number.isFinite(frame[axis]))continue;
      const target=settings.axes[axis],v=clamp(.5+(frame[axis]-.5)*settings.sensitivity);
      if(target!=='off')engine.control('helper',target,target==='pitch'?2*v-1:v,'axis-'+axis);
    }
    readout=Math.round(x*100)+' / '+Math.round(y*100);
  }
  $('#note-readout').textContent=readout;
  if(frame.source==='depth' && Number.isFinite(frame.meters)) {
    const distance=frame.meters.toFixed(2)+' m';
    $('#depth-distance').hidden=false;$('#depth-distance').textContent=distance;
    $('#xr-readout').textContent=[...axisMeters].map(([axis,meter])=>axis.toUpperCase()+' '+meter.textContent).join(' · ')+' · '+distance;
  }
  let dotX=x, dotY=1-y;
  const video=$('#camera');
  if(frame.source==='camera' && video.videoWidth && video.clientWidth && video.clientHeight) {
    const scale=Math.min(video.clientWidth/video.videoWidth,video.clientHeight/video.videoHeight);
    dotX=.5+(dotX-.5)*video.videoWidth*scale/video.clientWidth;
    dotY=.5+(dotY-.5)*video.videoHeight*scale/video.clientHeight;
  }
  const dot=$('#surface-dot');dot.style.left=(100*dotX)+'%';dot.style.top=(100*dotY)+'%';
  $('#surface').classList.add('active');$('.signal').classList.add('hot');
}
const sensors = new SensorInput({
  video:$('#camera'),overlayRoot:$('#depth-overlay'),onFrame:handleFrame,
  onStatus({source,state,code}) {
    if(source!==settings.source)return;
    sensorState=state;sensorMessage=(source==='depth' && code==='unsupported')?'depth-unavailable':({ready:'sensorReady',stopped:'sensorStopped'})[code]||code;
    if(state==='error'||state==='stopped')releaseFrame();
    updateSensorUI();
  },
});
function stopSensor(){sensors.stop();surfacePointer=null;releaseFrame();sensorState='stopped';sensorMessage='';}
function updateSensorUI() {
  const source=settings.source,active=['starting','ready'].includes(sensorState);
  const caps = sensors.capabilities();
  const depthUnavailable = source === 'depth' && !caps.depth;
  $('#sensor-start').hidden=source==='touch'||depthUnavailable;
  $('#sensor-start').textContent=t(active?'stopSensor':'startSensor');
  $('#sensor-calibrate').hidden=source==='touch'||depthUnavailable;
  $('#sensor-calibrate').disabled=sensorState!=='ready';
  const offerCamera=source==='depth'||(mode==='air'&&airMode()==='beam'&&source==='touch');
  $('#camera-fallback').hidden=!caps.camera||!offerCamera;
  $('#xr-camera-fallback').hidden=source!=='depth'||!caps.camera;
  $('#camera').hidden=source!=='camera'||!active;
  const hint=depthUnavailable ? 'depth-unavailable' : ({touch:'touchNow',camera:'cameraInfo',motion:'motionInfo',depth:'depthInfo'})[source];
  $('#sensor-status').textContent=[...new Set([hint,sensorMessage].filter(Boolean))].map(t).join(' ');
  $('#surface-mode').textContent=t(source);$('#surface').setAttribute('aria-label',t('surface'));
  $('#surface').setAttribute('role',source==='touch'?'button':'img');
  $('#surface').tabIndex=source==='touch'?0:-1;
  if(mode==='air')$('#play-title').textContent=t(airMode()==='beam'?'beam':'theremin');
  if(mode==='air'||mode==='helper')$('#play-guide').textContent=t(mode==='helper'?'helperGuide':({camera:'cameraPlay',depth:'depthPlay',motion:'tiltPlay',touch:'touchPlay'})[source]);
}
function mapField(host,labelText,el) {
  const box=document.createElement('div'),label=document.createElement('label'),span=document.createElement('span');
  box.className='map-row';span.textContent=labelText;label.append(span,el);box.append(label);host.append(box);
}
function renderAxes() {
  const host=$('#axis-fields');
  host.replaceChildren();axisMeters.clear();
  currentAirMapping=airMapping(settings.airProfiles,airMode(),settings.source);
  const mapping=mode==='air'?currentAirMapping:settings.axes;
  const available=Object.keys(mapping).filter(axis=>axis!=='z'||settings.source!=='touch');
  const labels=settings.source==='motion'?{x:'tiltX',y:'tiltY',z:'tiltZ'}:
    {x:'horizontal',y:'vertical',z:settings.source==='depth'?'distance':'handSize'};
  const selects = new Map();
  for (const axis of available) {
    const field=document.createElement('div'),label=document.createElement('label');
    const meter=document.createElement('span'),sel=document.createElement('select');
    sel.id=(mode==='air'?'air-axis-':'axis-')+axis;
    label.htmlFor=sel.id;label.textContent=axis.toUpperCase()+' · '+t(labels[axis]);
    meter.id='axis-value-'+axis;meter.className='axis-value';meter.textContent='—';
    selectOptions(sel,mode==='air'?AIR_TARGETS:targets,mapping[axis],key=>t(mode==='air'?({note:'airNote',expression:'airLevel'})[key]||key:key));
    sel.onchange=()=>{
      if(mode==='air'){
        releaseFrame();
        settings.airProfiles=assignAirAxis(settings.airProfiles,airMode(),settings.source,axis,sel.value);
        currentAirMapping=airMapping(settings.airProfiles,airMode(),settings.source);
        for (const [name,select] of selects) select.value=currentAirMapping[name];
      } else {
        engine.releaseControl('helper','axis-'+axis);
        settings.axes[axis]=sel.value;
      }
      save();
    };
    selects.set(axis,sel);axisMeters.set(axis,meter);
    field.append(label,meter,sel);host.append(field);
  }
}
function renderMapping() {
  const host=$('#mapping-fields');host.hidden=false;host.replaceChildren();
  $('#air-mode-row').hidden=mode!=='air';
  if(mode==='air')selectOptions($('#air-mode'),['thereminMode','beam'],airMode());
  renderAxes();
  if(settings.source==='camera'){
    const sel=document.createElement('select');sel.id='camera-facing';selectOptions(sel,['user','environment'],settings.facing,v=>t(v==='user'?'front':'rear'));
    sel.onchange=()=>{stopSensor();settings.facing=sel.value;save();updateSensorUI();};mapField(host,t('lens'),sel);
  }
  const slider=document.createElement('input');slider.type='range';slider.id='sensitivity';slider.min='.25';slider.max='2';slider.step='.05';slider.value=settings.sensitivity;
  slider.oninput=()=>{settings.sensitivity=Number(slider.value);save();};mapField(host,t('sensitivity'),slider);
  if(mode==='helper'){
    const btn=document.createElement('button');btn.id='helper-test';btn.textContent=t('testNote');btn.type='button';host.append(btn);
    bindHold(btn,id=>{
      const owner='test-'+id;const item={mode:'test'};held.set(owner,item);btn.classList.add('active');
      perform(()=>{if(held.get(owner)===item)engine.helperTestOn(owner,60+settings.root);});
    },id=>{lift('test-'+id);btn.classList.toggle('active',[...held.values()].some(h=>h.mode==='test'));});
  }
}
function updateOutput() {
  const route=engine.routes[mode];
  if (route.mode==='internal') $('#deck-right').textContent=t('builtInSound');
  else $('#deck-right').textContent=(route.mode==='both'?t('builtInAndMidi'):'MIDI')+' · CH '+String(route.channel).padStart(2,'0');
  $('#air-speaker').hidden=mode!=='air'||route.mode!=='midi';
}
function renderInstrument() {
  const isKeys=mode==='chords'||mode==='drums';
  $('#instrument').dataset.mode=mode;
  for(const btn of all('[data-tab]'))btn.setAttribute('aria-pressed',String(btn.dataset.tab===mode));
  $('#keys-pane').hidden=!isKeys;$('#sensor-pane').hidden=isKeys;$('#key-controls').hidden=mode!=='chords';$('#bank-options').hidden=mode!=='chords';
  const title={chords:'chordBank',drums:'drumBank',air:'theremin',helper:'expressionPad'};
  $('#play-title').textContent=t(title[mode]);$('#deck-label').textContent=t(({chords:'poly',drums:'perc',air:'continuous',helper:'controller'})[mode]);
  updateOutput();
  $('#note-readout').textContent='—';$('#latch').setAttribute('aria-pressed',String(settings.latch));
  if(isKeys) {
    selectOptions($('#root'),[...Array(12).keys()],settings.root,v=>noteNames[settings.lang][v]);fillScales();selectOptions($('#voicing'),voicings,settings.voicing);
    $('#play-guide').textContent=t(mode==='drums'?'drumGuide':settings.latch?'latchGuide':'chordGuide');makePads();
  } else {selectOptions($('#source'),['touch','motion','camera','depth'],settings.source);renderMapping();updateSensorUI();}
}
function releaseHands() {for(const owner of [...held.keys()])lift(owner);surfacePointer=null;releaseFrame();}
function panic() {
  epoch++;pendingStart=null;stopSensor();releaseHands();unlatch();engine.panic();
  all('.steps .current').forEach(el=>el.classList.remove('current'));updateSensorUI();signal('released');
}
function renderText(){
  document.documentElement.lang=settings.lang;
  all('[data-t]').forEach(el=>el.textContent=t(el.dataset.t));
  $('#lang').innerHTML='<span class="'+(settings.lang==='tr'?'dim':'')+'">EN</span> / <span class="'+(settings.lang==='en'?'dim':'')+'">TR</span>';
  $('#lang').setAttribute('aria-label',settings.lang==='en'?'Türkçeye geç':'Switch to English');
  $('.tabs').setAttribute('aria-label',t('instruments'));$('#panic').title=t('panic');$('#panic').setAttribute('aria-label',t('panic'));
  $('#mixer-close').setAttribute('aria-label',t('close'));audioUI();signal(signalKey);renderInstrument();renderLanes();mixer?.render();
}
for(const el of all('[data-icon]'))el.innerHTML=icon(el.dataset.icon);
for(const part of sequenceParts)engine.setSequence(part,settings.sequences[part]);
$('#tempo').value=settings.tempo;engine.setTempo(settings.tempo);
$('#tempo').onchange=()=>{settings.tempo=clamp(Math.round(Number($('#tempo').value)||110),40,240);$('#tempo').value=settings.tempo;engine.setTempo(settings.tempo);save();};
$('#lang').onclick=()=>{releaseHands();settings.lang=settings.lang==='en'?'tr':'en';save();renderText();};
$('#audio-start').onclick=()=>{void unlock();};$('#panic').onclick=panic;
for(const btn of all('[data-tab]'))btn.onclick=()=>{
  if(mode===btn.dataset.tab)return;
  stopSensor();releaseHands();mode=btn.dataset.tab;renderInstrument();
};
makePadEditor({settings,t,getPad:chord,
  onSave(i,pad){releaseHands();unlatch();const key=currentBank();settings.customBanks[key]??={};settings.customBanks[key][i]=pad;save();renderInstrument();},
  onReset(i){releaseHands();unlatch();const bank=settings.customBanks[currentBank()];if(bank)delete bank[i];save();renderInstrument();},
});
$('#voicing').onchange=()=>{releaseHands();unlatch();settings.voicing=$('#voicing').value;save();renderInstrument();};
$('#root').onchange=$('#scale').onchange=()=>{releaseHands();unlatch();settings.root=Number($('#root').value);settings.scale=$('#scale').value;save();renderInstrument();};
$('#latch').onclick=()=>{releaseHands();unlatch();settings.latch=!settings.latch;save();renderInstrument();};
function selectSource(source) {
  stopSensor();releaseHands();settings.source=source;renderInstrument();
}
$('#source').onchange=()=>selectSource($('#source').value);
$('#air-mode').onchange=()=>{
  const desired=$('#air-mode').value;
  releaseFrame();settings.airMode=desired;
  if(settings.source==='depth'&&desired!=='beam')selectSource('touch');
  else renderInstrument();
  save();
};
function startSensor() {
  const started=sensors.start(settings.source,{facingMode:settings.facing});
  void unlock().then(ok=>{if(ok && lastFrame)handleFrame(lastFrame);});
  void started.catch(()=>{sensorState='error';sensorMessage='interrupted';updateSensorUI();});
}
$('#sensor-start').onclick=()=>{
  if(sensorState==='starting'||sensorState==='ready'){stopSensor();updateSensorUI();return;}
  startSensor();
};
function useHandCamera() {
  if(mode==='air')settings.airMode='beam';
  selectSource('camera');save();startSensor();
}
$('#camera-fallback').onclick=useHandCamera;
$('#xr-camera-fallback').onclick=useHandCamera;
$('#air-speaker').onclick=()=>{
  mixer.setRouteMode('air',engine.routes.air.output?'both':'internal');
  void unlock();
};
$('#xr-stop').onclick=()=>{stopSensor();updateSensorUI();};
$('#sensor-calibrate').onclick=()=>{sensorMessage=sensors.calibrate()?'neutralSet':'needSample';updateSensorUI();};
const surface=$('#surface');
function touchFrame(e) {
  const rect=surface.getBoundingClientRect();
  return {source:'touch',active:true,x:clamp((e.clientX-rect.left)/rect.width),y:clamp(1-(e.clientY-rect.top)/rect.height)};
}
surface.onpointerdown=e=>{
  if(settings.source!=='touch'||surfacePointer!==null||e.button!==0)return;
  e.preventDefault();surfacePointer=e.pointerId;surface.setPointerCapture(e.pointerId);
  const frame=touchFrame(e);handleFrame(frame);if(!performanceReady())perform(()=>{if(lastFrame?.source==='touch')handleFrame(lastFrame);});
};
surface.onpointermove=e=>{if(surfacePointer===e.pointerId)handleFrame(touchFrame(e));};
function endTouch(e){if(surfacePointer===e.pointerId){surfacePointer=null;releaseFrame();}}
for(const type of ['pointerup','pointercancel','lostpointercapture'])surface.addEventListener(type,endTouch);
surface.onkeydown=e=>{
  if(settings.source!=='touch'||![' ','Enter','ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))return;
  e.preventDefault();const f=lastFrame||{source:'touch',active:true,x:.5,y:.5};const next={...f,x:clamp(f.x+(e.key==='ArrowRight'?.05:e.key==='ArrowLeft'?-.05:0)),y:clamp(f.y+(e.key==='ArrowUp'?.05:e.key==='ArrowDown'?-.05:0))};
  handleFrame(next);if(!performanceReady())perform(()=>{if(lastFrame)handleFrame(lastFrame);});
};
surface.onkeyup=e=>{if(!surfacePointer && [' ','Enter','ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))releaseFrame();};
surface.onblur=()=>{if(settings.source==='touch')releaseFrame();};
document.addEventListener('keydown',e=>{
  if(e.altKey||e.ctrlKey||e.metaKey||e.repeat||e.target.closest('dialog,input,select,textarea')||$('#mixer').open)return;
  const i=shortcuts.indexOf(e.key.toLowerCase());
  if(i!==-1 && ['chords','drums'].includes(mode)){e.preventDefault();playPad('key-'+i,i);}
});
document.addEventListener('keyup',e=>{const i=shortcuts.indexOf(e.key.toLowerCase());if(i!==-1)lift('key-'+i);});
document.addEventListener('visibilitychange',()=>{if(document.hidden && !(settings.source==='depth' && ['starting','ready'].includes(sensorState)))panic();});
window.addEventListener('blur',releaseHands);
window.addEventListener('pagehide',()=>{panic();mixer.closeReceiver();});
mixer=makeMixer({engine,t,getLanguage:()=>settings.lang,onSignal:signal,onChange:updateOutput});
renderText();
