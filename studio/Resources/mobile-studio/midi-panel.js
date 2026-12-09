// SPDX-License-Identifier: AGPL-3.0-or-later
import {panelControls,assignableCCs} from './panel-controls.js';
import {instrumentFamilies} from './instrument-profiles.js';

const labels = {
  ...instrumentFamilies,
  follow:['Follow DAW instrument','DAW enstrümanını izle','DAW-Instrument folgen'],
  waiting:['Waiting for an instrument set. In Mixer, select a MIDI return input or choose the receiver’s set.',
    'Enstrüman seti bekleniyor. Mikserden MIDI dönüş girişini veya alıcının setini seç.',
    'Warte auf ein Instrument. Im Mixer den MIDI-Rückkanal oder das Empfänger-Set wählen.'],
  hostSource:['From host track name','DAW kanal adından','Aus dem DAW-Spurnamen'],
  programSource:['From MIDI program · General MIDI','MIDI programından · General MIDI','Aus MIDI-Programm · General MIDI'],
  manualSource:['Receiver’s selected set','Alıcının seçtiği set','Vom Empfänger gewähltes Set'],
  tapeGuide:['Built-in Mellotron controls create synthesized tape textures.','Dahili Mellotron kontrolleri sentezlenmiş bant dokuları üretir.','Die internen Mellotron-Regler erzeugen synthetische Bandklänge.'],
  title:['MIDI panel','MIDI paneli','MIDI-Panel'],
  target:['Instrument','Enstrüman','Instrument'], auto:['Follow instrument','Çalınan enstrümanı izle','Aktivem Instrument folgen'],
  group:['Controls','Kontroller','Regler'], play:['Performance','İcra','Spielhilfen'], tone:['Filter','Filtre','Filter'],
  mix:['Mixer','Mikser','Mixer'], envelope:['Envelope','Ses zarfı','Hüllkurve'], vibrato:['Vibrato','Vibrato','Vibrato'],
  strings:['Bowed strings','Yaylılar','Streicher'], winds:['Flute & winds','Flüt ve üflemeliler','Flöte & Bläser'],
  synth:['Synthesizer','Synthesizer','Synthesizer'], vibratoDepth:['Vibrato depth','Vibrato derinliği','Vibratotiefe'],
  effects:['Effects','Efektler','Effekte'], glide:['Portamento','Portamento','Portamento'], custom:['MIDI Learn / custom CC','MIDI Learn / özel CC','MIDI Learn / eigener CC'],
  amount:['Value','Değer','Wert'], pedal:['Sustain pedal','Sustain pedalı','Haltepedal'],
  lock:['Lock sustain','Sustain kilidi','Pedal einrasten'], unlock:['Unlock sustain','Sustain kilidini aç','Pedal lösen'],
  off:['Off','Kapalı','Aus'], on:['On','Açık','Ein'], held:['Held','Basılı','Gedrückt'], locked:['Locked','Kilitli','Eingerastet'],
  restore:['Reset','Başlangıca döndür','Zurücksetzen'], home:['Starting value','Başlangıç değeri','Ausgangswert'],
  dialGuide:['Drag a knob up or down. ↶ restores its starting value.',
    'Düğmeyi yukarı veya aşağı sürükle. ↶ ile o düğmeyi başlangıç değerine döndür.',
    'Regler nach oben oder unten ziehen. ↶ stellt den Ausgangswert dieses Reglers wieder her.'],
  learnGuide:['On an external instrument, use MIDI Learn to assign the marked CCs to its controls.',
    'Harici enstrümanda MIDI Learn ile işaretli CC’leri ilgili kontrollere ata.',
    'Am externen Instrument die markierten CCs per MIDI Learn den passenden Reglern zuweisen.'],
  guide:['Hold for sustain. Slide right or scroll on the pedal to lock. Tap again to release.',
    'Sustain için basılı tut. Kilitlemek için pedal üzerinde sağa kaydır veya kaydırma hareketi yap. Çözmek için tekrar bas.',
    'Zum Halten drücken. Nach rechts ziehen oder auf dem Pedal scrollen, um es einzurasten. Zum Lösen erneut drücken.'],
  wire:['External MIDI','Harici MIDI','Externes MIDI'], internal:['Built-in','Dahili ses','Interner Klang'],
  both:['Built-in + MIDI','Dahili ses + MIDI','Intern + MIDI'], missing:['Choose an output in Mixer','Mikserden bir çıkış seç','Ausgang im Mixer wählen'],
  channel:['Ch','Kan.','Kanal'], chords:['Chords','Akorlar','Akkorde'], drums:['Drums','Davul','Schlagzeug'], trackpad:['Trackpad','Trackpad','Trackpad'],
  air:['Air instrument','Hava enstrümanı','Luftinstrument'], helper:['MIDI helper','MIDI yardımcısı','MIDI-Helfer'],
  arp:['Arpeggiator','Arpejatör','Arpeggiator'], bass:['Bass','Bas','Bass'],
};
const groups = ['follow','play',...Object.keys(instrumentFamilies),'tone','mix','envelope','vibrato','effects','glide','custom'];
const instrumentGroups = new Set(Object.keys(instrumentFamilies));
const STORE = 'tihulu-pocket-panel-selection-v1';
const performanceExtras = new Set(['brightness','resonance','expression','vibratoDepth','reverb']);
const tonal = new Set(['pitch','modulation','attack','decay','release','vibratoRate','vibratoDepth','sustain']);

export function mountMidiPanel(root,{engine,perform,language,currentPart,getProfile=()=>null}) {
  const find = id => root.querySelector('#panel-'+id);
  const pedal = find('sustain'), lock = find('lock'), parts = find('part'), sections = find('group');
  const controls = find('controls'), pedalReset = find('reset-sustain');
  let selection = 'play', group = 'play', target = 'auto', part, route, signature, profileSignature, languageIndex;
  try { const saved=localStorage.getItem(STORE);if(groups.includes(saved))selection=saved; } catch {}
  let bankVersion=0;
  let pointer = null, originX = 0, wheelDistance = 0, keyboard = false, locked = false;
  let cc = assignableCCs[0];
  const values = new Map(), pending = new Map(), destinations = new Map();
  const key = (part,action)=>part+'/'+action;
  const tr = id=>labels[id][languageIndex];
  const wire = ()=>route.mode !== 'internal' && engine.ports().outputs.some(port=>port.id===route.output);
  const canPlay = spec=>wire() || (route.mode!=='midi' && !spec.wireOnly &&
    !(part==='drums' && (spec.pitchedOnly || tonal.has(spec.action))));
  function send(action, value) {
    const destination = part, intendedRoute = route, id = key(part,action), token = {}, version=bankVersion;
    pending.set(id,token);
    perform(()=>{
      if(pending.get(id)!==token || engine.routes[destination]!==intendedRoute || part!==destination || (action!=='sustain' && version!==bankVersion)) return;
      pending.delete(id);
      engine.control(destination,action,value,'panel-'+action);
    });
  }
  function release(action) {
    if(!part) return;
    pending.delete(key(part,action));
    engine.releaseControl(part,'panel-'+action);
  }
  function updatePedal() {
    const held = locked || pointer!==null || keyboard;
    pedal.setAttribute('aria-pressed',String(held));
    lock.setAttribute('aria-pressed',String(locked));
    lock.textContent = tr(locked?'unlock':'lock');
    find('state').textContent = tr(locked?'locked':held?'held':'off');
  }
  function setLocked(next) {
    locked=next;
    if(next) send('sustain',1);
    else { pointer=null; keyboard=false; wheelDistance=0; release('sustain'); }
    updatePedal();
  }
  function releasePitch() {
    if(!part || !values.has(key(part,'pitch'))) return;
    release('pitch');
    values.delete(key(part,'pitch'));
    const slider=find('pitch');
    if(slider) { slider.value='0'; slider.parentElement.querySelector('output').value='0'; }
  }
  function releaseGestures() {
    if(locked || keyboard || pointer!==null) setLocked(false);
    if(part && values.has(key(part,'pitch'))) releasePitch();
  }
  pedal.onpointerdown = event=>{
    if(event.button!==0 || pointer!==null) return;
    event.preventDefault();
    if(locked) { setLocked(false); return; }
    pointer=event.pointerId; originX=event.clientX; wheelDistance=0;
    pedal.setPointerCapture(pointer);
    send('sustain',1); updatePedal();
  };
  pedal.onpointermove = event=>{
    if(event.pointerId===pointer && !locked && event.clientX-originX>=36) setLocked(true);
  };
  function pointerEnd(event) {
    if(event.pointerId!==pointer) return;
    pointer=null;
    if(!locked && !keyboard) release('sustain');
    updatePedal();
  }
  pedal.onpointerup=pointerEnd;
  pedal.onpointercancel=event=>{ if(event.pointerId===pointer) setLocked(false); };
  pedal.onlostpointercapture=pointerEnd;
  pedal.addEventListener('wheel',event=>{
    if(pedal.disabled || event.ctrlKey) return;
    event.preventDefault();
    if(locked) return;
    wheelDistance += Math.max(Math.abs(event.deltaX),Math.abs(event.deltaY))*(event.deltaMode===0?1:16);
    if(wheelDistance>=24) { wheelDistance=0; setLocked(true); }
  },{passive:false});
  pedal.onkeydown=event=>{
    if(![' ','Enter','ArrowRight'].includes(event.key)) return;
    event.preventDefault();
    if(event.repeat) return;
    if(event.key==='ArrowRight') setLocked(true);
    else if(locked) setLocked(false);
    else { keyboard=true; send('sustain',1); updatePedal(); }
  };
  function keyEnd() {
    if(!keyboard) return;
    keyboard=false;
    if(!locked && pointer===null) release('sustain');
    updatePedal();
  }
  pedal.onkeyup=event=>{ if([' ','Enter'].includes(event.key)) keyEnd(); };
  pedal.onblur=keyEnd;
  // Assistive technology may activate a button without pointer/key events.
  pedal.onclick=event=>{ if(event.detail===0 && !keyboard && !pedal.disabled) setLocked(!locked); };
  lock.onclick=()=>setLocked(!locked);
  pedalReset.onclick=()=>setLocked(false);
  function labelReset(button,name,initial) {
    button.textContent='↶ '+initial;
    button.setAttribute('aria-label',name+' · '+tr('restore')+' ('+initial+')');
    button.title=tr('home')+' · '+initial;
  }
  function options(select,ids,value) {
    select.replaceChildren(...ids.map(id=>new Option(tr(id),id)));
    select.value=value;
  }
  function makeDial(input,apply) {
    const dial=document.createElement('span'), face=document.createElement('span');
    dial.className='panel-dial'; face.className='panel-dial-face'; dial.append(face,input);
    input.title=tr('dialGuide');
    let drag;
    input.onpointerdown=event=>{
      if(event.button!==0 || drag) return;
      event.preventDefault();
      input.focus({preventScroll:true});
      drag={id:event.pointerId,y:event.clientY,value:Number(input.value)};
      input.setPointerCapture(event.pointerId);
    };
    input.onpointermove=event=>{
      if(!drag || event.pointerId!==drag.id) return;
      const value=Math.max(0,Math.min(127,Math.round(drag.value+drag.y-event.clientY)));
      if(value!==Number(input.value)) apply(value);
    };
    input.onpointerup=input.onpointercancel=input.onlostpointercapture=event=>{
      if(event.pointerId===drag?.id) drag=null;
    };
    return dial;
  }
  function addControl(spec) {
    const row=document.createElement('div'), label=document.createElement('label'), reset=document.createElement('button');
    const input=document.createElement('input'), output=document.createElement('output');
    const {action}=spec, pitch=action==='pitch', rotary=instrumentGroups.has(group) && !spec.binary && !pitch;
    const name=group==='play' && action==='vibratoDepth'?tr('vibratoDepth'):spec.name[languageIndex];
    label.textContent=name;
    if(spec.cc!==undefined) {
      const assignment='CC'+spec.cc+(spec.learn?' · MIDI Learn':'');
      if(rotary) {
        const detail=document.createElement('small'); detail.textContent=assignment;
        label.append(' ',detail);
      } else label.append(' · '+assignment);
    }
    row.className='panel-control';
    input.id='panel-'+action.replace(':','-'); output.htmlFor=input.id;
    label.htmlFor=input.id;
    input.type=spec.binary?'checkbox':'range'; input.min=pitch?-8192:0; input.max=pitch?8191:127; input.step=1;
    const format=value=>spec.binary?tr(value>=64?'on':'off'):String(value);
    function show(value) {
      input.value=String(value);
      if(spec.binary) input.checked=value>=64;
      if(rotary) row.style.setProperty('--sweep',(value/127*270)+'deg');
      output.value=format(value);
    }
    function apply(value) {
      show(value);
      values.set(key(part,action),value);
      send(action,pitch?value/(value<0?8192:8191):value/127);
    }
    show(values.get(key(part,action)) ?? spec.initial);
    reset.id='panel-reset-'+action.replace(':','-'); reset.type='button'; reset.className='panel-reset';
    labelReset(reset,name,format(spec.initial));
    input.disabled=reset.disabled=!canPlay(spec);
    input.oninput=()=>apply(spec.binary?(input.checked?127:0):Number(input.value));
    reset.onclick=()=>{ if(pitch) releasePitch(); else apply(spec.initial); };
    if(pitch) {
      input.onpointerup=input.onpointercancel=input.onlostpointercapture=input.onblur=releasePitch;
      input.onkeyup=event=>{if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End','PageUp','PageDown'].includes(event.key))releasePitch();};
    }
    row.append(label,output,rotary?makeDial(input,apply):input,reset); controls.append(row);
  }
  function drawControls() {
    bankVersion++;
    controls.replaceChildren();
    if(group==='custom') {
      const field=document.createElement('label'), title=document.createElement('span'), select=document.createElement('select');
      field.className='panel-cc-field'; title.textContent='CC'; select.id='panel-cc';
      select.replaceChildren(...assignableCCs.map(n=>new Option('CC '+n,String(n)))); select.value=String(cc);
      select.onchange=()=>{cc=Number(select.value); drawControls(); find('cc').focus();};
      field.append(title,select); controls.append(field);
      addControl({action:'cc:'+cc,cc,initial:0,name:labels.amount,wireOnly:true});
    } else {
      for(const spec of panelControls.filter(c=>c.group===group || (group==='play' && performanceExtras.has(c.action)))) addControl(spec);
    }
    const learnGroup=panelControls.some(spec=>spec.group===group && spec.learn);
    const wireGroup=['glide','vibrato','custom'].includes(group);
    find('wire-note').hidden=!(wireGroup || learnGroup);
    find('wire-note').textContent=learnGroup?tr('dialGuide')+' '+(group==='mellotron' && route.mode!=='midi'?tr('tapeGuide')+' ':'')+tr('learnGuide'):tr('wire')+' · '+(group==='vibrato'?'CC78':group==='glide'?'CC5 / CC65':'MIDI Learn');
  }
  function refresh(force=false) {
    const selected=target==='auto'?currentPart():target;
    const nextRoute=engine.routes[selected];
    const lang=document.documentElement.dataset.desktopLanguage==='de'?'de':language();
    const nextLang=lang==='de'?2:lang==='tr'?1:0;
    const port=engine.ports().outputs.find(p=>p.id===nextRoute.output);
    const nextSignature=JSON.stringify([selected,nextRoute,port?.id,port?.name]);
    const profile=getProfile(nextRoute);
    const nextProfileSignature=JSON.stringify(selection==='follow'?profile:null);
    const redraw = force || signature!==nextSignature || languageIndex!==nextLang || profileSignature!==nextProfileSignature;
    if(part && (selected!==part || nextSignature!==signature)) {
      releaseGestures();
      for(const id of pending.keys()) if(id.startsWith(part+'/')) pending.delete(id);
    }
    // A Mixer edit or disconnect also invalidates a part that isn't on screen.
    for(const [name,old] of destinations) {
      const current = engine.routes[name];
      const available = engine.ports().outputs.some(p=>p.id===current.output);
      if(old.route===current && old.available===available) continue;
      for(const id of [...values.keys()]) if(id.startsWith(name+'/')) {
        engine.releaseControl(name,'panel-'+id.slice(name.length+1));
        values.delete(id); pending.delete(id);
      }
      destinations.delete(name);
    }
    destinations.set(selected,{route:nextRoute,available:Boolean(port)});
    if(!redraw) return;
    part=selected; route=nextRoute; signature=nextSignature; languageIndex=nextLang; profileSignature=nextProfileSignature;
    group=selection==='follow'?(profile?.family??'play'):selection;
    for(const element of root.querySelectorAll('[data-panel-label]')) element.textContent=tr(element.dataset.panelLabel);
    options(parts,['auto',...Object.keys(engine.routes)],target);
    options(sections,groups,selection);
    const profileStatus=find('profile-status');
    profileStatus.hidden=selection!=='follow';
    const source=({ 'host-track':'hostSource', 'midi-program':'programSource', manual:'manualSource' })[profile?.source];
    profileStatus.textContent=profile?tr(group)+(profile.source==='manual'?'':' · '+profile.name)+' · '+tr(source):tr('waiting');
    const output=route.mode==='internal'?tr('internal'):(route.mode==='both'?tr('both'):'MIDI')+' · '+(port?port.name+' · '+tr('channel')+' '+route.channel:tr('missing'));
    find('route').textContent=tr(part)+' · '+output;
    pedal.disabled=lock.disabled=pedalReset.disabled=!canPlay({action:'sustain'});
    labelReset(pedalReset,tr('pedal'),tr('off'));
    updatePedal(); drawControls();
  }
  parts.onchange=()=>{target=parts.value; refresh(true);};
  sections.onchange=()=>{
    releasePitch();selection=sections.value;
    try { localStorage.setItem(STORE,selection); } catch {}
    refresh(true);
  };
  root.addEventListener('toggle',()=>{ if(!root.open) releaseGestures(); });
  function reset() {releaseGestures(); pending.clear(); values.clear(); refresh(true);}
  const reveal=()=>{if(location.hash==='#midi-panel') root.open=true;};
  reveal(); window.addEventListener('hashchange',reveal);
  new MutationObserver(()=>refresh()).observe(document.documentElement,{attributes:true,attributeFilter:['data-desktop-language']});
  refresh();
  return {refresh,reset,releaseGestures};
}
