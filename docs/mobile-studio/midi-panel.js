// SPDX-License-Identifier: AGPL-3.0-or-later
import {panelControls,assignableCCs} from './panel-controls.js';

const labels = {
  title:['MIDI panel','MIDI paneli','MIDI-Panel'],
  target:['Instrument','Enstrüman','Instrument'], auto:['Follow instrument','Çalınan enstrümanı izle','Aktivem Instrument folgen'],
  group:['Controls','Kontroller','Regler'], play:['Performance','İcra','Spielhilfen'], tone:['Filter','Filtre','Filter'],
  mix:['Mixer','Mikser','Mixer'], envelope:['Envelope','Ses zarfı','Hüllkurve'], vibrato:['Vibrato','Vibrato','Vibrato'],
  effects:['Effects','Efektler','Effekte'], glide:['Portamento','Portamento','Portamento'], custom:['MIDI Learn / custom CC','MIDI Learn / özel CC','MIDI Learn / eigener CC'],
  amount:['Value','Değer','Wert'], pedal:['Sustain pedal','Sustain pedalı','Haltepedal'],
  lock:['Lock sustain','Sustain kilidi','Pedal einrasten'], unlock:['Unlock sustain','Sustain kilidini aç','Pedal lösen'],
  off:['Off','Kapalı','Aus'], on:['On','Açık','Ein'], held:['Held','Basılı','Gedrückt'], locked:['Locked','Kilitli','Eingerastet'],
  guide:['Hold for sustain. Slide right or scroll on the pedal to lock. Tap again to release.',
    'Sustain için basılı tut. Kilitlemek için pedal üzerinde sağa kaydır veya kaydırma hareketi yap. Çözmek için tekrar bas.',
    'Zum Halten drücken. Nach rechts ziehen oder auf dem Pedal scrollen, um es einzurasten. Zum Lösen erneut drücken.'],
  wire:['External MIDI','Harici MIDI','Externes MIDI'], internal:['Built-in','Dahili ses','Interner Klang'],
  both:['Built-in + MIDI','Dahili ses + MIDI','Intern + MIDI'], missing:['Choose an output in Mixer','Mikserden bir çıkış seç','Ausgang im Mixer wählen'],
  channel:['Ch','Kan.','Kanal'], chords:['Chords','Akorlar','Akkorde'], drums:['Drums','Davul','Schlagzeug'], trackpad:['Trackpad','Trackpad','Trackpad'],
  air:['Air instrument','Hava enstrümanı','Luftinstrument'], helper:['MIDI helper','MIDI yardımcısı','MIDI-Helfer'],
  arp:['Arpeggiator','Arpejatör','Arpeggiator'], bass:['Bass','Bas','Bass'],
};
const groups = ['play','tone','mix','envelope','vibrato','effects','glide','custom'];
const tonal = new Set(['pitch','modulation','attack','decay','release','vibratoRate','vibratoDepth','sustain']);

export function mountMidiPanel(root,{engine,perform,language,currentPart}) {
  const find = id => root.querySelector('#panel-'+id);
  const pedal = find('sustain'), lock = find('lock'), parts = find('part'), sections = find('group');
  const controls = find('controls');
  let group = 'play', target = 'auto', part, route, signature, languageIndex;
  let pointer = null, originX = 0, wheelDistance = 0, keyboard = false, locked = false;
  let cc = 16;
  const values = new Map(), pending = new Map(), destinations = new Map();
  const key = (part,action)=>part+'/'+action;
  const tr = id=>labels[id][languageIndex];
  const wire = ()=>route.mode !== 'internal' && engine.ports().outputs.some(port=>port.id===route.output);
  const canPlay = spec=>wire() || (route.mode!=='midi' && !spec.wireOnly && !(part==='drums' && tonal.has(spec.action)));
  function send(action, value) {
    const destination = part, id = key(part,action), token = {};
    pending.set(id,token);
    perform(()=>{
      if(pending.get(id)!==token || engine.routes[destination]!==route || part!==destination) return;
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
    else { pointer=null; keyboard=false; release('sustain'); }
    updatePedal();
  }
  function releasePitch() {
    if(!part || !values.has(key(part,'pitch'))) return;
    release('pitch');
    if(part) values.delete(key(part,'pitch'));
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
  function options(select,ids,value) {
    select.replaceChildren(...ids.map(id=>new Option(tr(id),id)));
    select.value=value;
  }
  function addControl(spec) {
    const label=document.createElement('label'), name=document.createElement('span');
    const input=document.createElement('input'), output=document.createElement('output');
    const {action}=spec, pitch=action==='pitch';
    name.textContent=spec.name[languageIndex] + (spec.cc===undefined?'':' · CC'+spec.cc);
    input.id='panel-'+action.replace(':','-'); output.htmlFor=input.id;
    input.type=spec.binary?'checkbox':'range'; input.min=pitch?-8192:0; input.max=pitch?8191:127; input.step=1;
    const value=values.get(key(part,action)) ?? spec.initial;
    input.value=String(value); input.checked=value>=64;
    input.disabled=!canPlay(spec);
    output.value=spec.binary?tr(value>=64?'on':'off'):String(value);
    input.setAttribute('aria-label',name.textContent);
    input.oninput=()=>{
      const next=spec.binary?(input.checked?127:0):Number(input.value);
      values.set(key(part,action),next);
      output.value=spec.binary?tr(next?'on':'off'):String(next);
      send(action,pitch?next/(next<0?8192:8191):next/127);
    };
    if(pitch) {
      input.onpointerup=input.onpointercancel=input.onlostpointercapture=input.onblur=releasePitch;
      input.onkeyup=event=>{if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End','PageUp','PageDown'].includes(event.key))releasePitch();};
    }
    label.append(name,output,input); controls.append(label);
  }
  function drawControls() {
    controls.replaceChildren();
    if(group==='custom') {
      const field=document.createElement('label'), title=document.createElement('span'), select=document.createElement('select');
      title.textContent='CC'; select.id='panel-cc';
      select.replaceChildren(...assignableCCs.map(n=>new Option('CC '+n,String(n)))); select.value=String(cc);
      select.onchange=()=>{cc=Number(select.value); drawControls(); find('cc').focus();};
      field.append(title,select); controls.append(field);
      addControl({action:'cc:'+cc,cc,initial:0,name:labels.amount,wireOnly:true});
    } else {
      for(const spec of panelControls.filter(c=>c.group===group || (group==='play' && ['brightness','expression'].includes(c.action)))) addControl(spec);
    }
    const wireGroup=['glide','custom'].includes(group) || group==='vibrato';
    find('wire-note').hidden=!wireGroup;
    find('wire-note').textContent=tr('wire')+' · '+(group==='vibrato'?'CC78':group==='glide'?'CC5 / CC65':'MIDI Learn');
  }
  function refresh(force=false) {
    const selected=target==='auto'?currentPart():target;
    const nextRoute=engine.routes[selected];
    const lang=document.documentElement.dataset.desktopLanguage==='de'?'de':language();
    const nextLang=lang==='de'?2:lang==='tr'?1:0;
    const port=engine.ports().outputs.find(p=>p.id===nextRoute.output);
    const nextSignature=JSON.stringify([selected,nextRoute,port?.id,port?.name]);
    const redraw = force || signature!==nextSignature || languageIndex!==nextLang;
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
    part=selected; route=nextRoute; signature=nextSignature; languageIndex=nextLang;
    for(const element of root.querySelectorAll('[data-panel-label]')) element.textContent=tr(element.dataset.panelLabel);
    options(parts,['auto',...Object.keys(engine.routes)],target);
    options(sections,groups,group);
    const output=route.mode==='internal'?tr('internal'):(route.mode==='both'?tr('both'):'MIDI')+' · '+(port?port.name+' · '+tr('channel')+' '+route.channel:tr('missing'));
    find('route').textContent=tr(part)+' · '+output;
    pedal.disabled=lock.disabled=!canPlay({action:'sustain'});
    updatePedal(); drawControls();
  }
  parts.onchange=()=>{target=parts.value; refresh(true);};
  sections.onchange=()=>{releasePitch(); group=sections.value; drawControls();};
  root.addEventListener('toggle',()=>{ if(!root.open) releaseGestures(); });
  function reset() {releaseGestures(); pending.clear(); values.clear(); refresh(true);}
  const reveal=()=>{if(location.hash==='#midi-panel') root.open=true;};
  reveal(); window.addEventListener('hashchange',reveal);
  new MutationObserver(()=>refresh()).observe(document.documentElement,{attributes:true,attributeFilter:['data-desktop-language']});
  refresh();
  return {refresh,reset,releaseGestures};
}
