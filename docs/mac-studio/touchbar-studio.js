// SPDX-License-Identifier: AGPL-3.0-or-later
import {WORLD_SCALES, degreePitch, getScale, scaleLabel} from '../shared/world-scales.js';
import {pitchName} from '../mobile-studio/pad-bank.js';

export const layouts = {
  piano:['keys','sustain'], helper:['sustain','pitch','vibrato','expression'], chords:['chords','sustain'],
  fretless:['fretless','expression','sustain'], hybrid:['keys','pitch','vibrato','sustain'],
};
const zones=['keys','chords','fretless','pitch','vibrato','expression','sustain','filter','wah'];
const ribbons=['fretless','pitch','vibrato','expression','filter','wah'];
const labels={keys:['Piano keys','Piyano tuşları'],chords:['Chord pads','Akor padleri'],fretless:['Fretless glide','Perdesiz şerit'],pitch:['Pitch bend','Perde bükme'],vibrato:['Vibrato','Vibrato'],expression:['Expression','İfade'],sustain:['Sustain','Sustain'],filter:['Filter cutoff','Filtre kesimi'],wah:['Wah · CC4','Wah · CC4']};
const clamp=(n,min=0,max=1)=>Math.max(min,Math.min(max,n));
const num=(v,d,min,max)=>Number.isFinite(v)?clamp(Math.round(v),min,max):d;
const text=(v,n=64)=>typeof v==='string'?v.trim().replace(/[\u0000-\u001f\u007f]/g,'').slice(0,n):'';
const initial=z=>z==='pitch'||z==='fretless'?.5:z==='expression'?1:0;
const bankKey='tihulu.mac-studio.touchbar.profiles.v1';
const reserved=new Set([0,1,4,6,11,32,38,64,65,66,67,68,69,74,96,97,98,99,100,101]);
export const synthCCAllowed=cc=>Number.isInteger(cc)&&cc>=0&&cc<=119&&!reserved.has(cc);
const presets=[[5,'Portamento time',0],[7,'Volume',127],[10,'Pan',64],[71,'Resonance',0],[72,'Release',0],[73,'Attack',0],[75,'Decay',0],[76,'Vibrato rate',0],[77,'Vibrato depth',0],[78,'Vibrato delay',0],[91,'Reverb send',0],[93,'Chorus send',0]];
function synthControl(raw) {
  if(!raw || !text(raw.name) || new TextEncoder().encode(text(raw.name)).length>64 || !synthCCAllowed(raw.cc))return null;
  const low=num(raw.low,0,0,127), high=num(raw.high,127,0,127);
  if(low>=high)return null;
  return {name:text(raw.name),cc:raw.cc,low,high,neutral:num(raw.neutral,0,0,127),channel:num(raw.channel,0,0,16),
    style:['knob','slider','toggle'].includes(raw.style)?raw.style:'knob',curve:['linear','fineLow','fineHigh'].includes(raw.curve)?raw.curve:'linear',invert:raw.invert===true};
}
export function synthValue(c,x){
  const f=c.invert?1-clamp(x):clamp(x);
  const y=c.style==='toggle'?(f>=.5?1:0):c.curve==='fineLow'?f*f:c.curve==='fineHigh'?1-(1-f)**2:f;
  return Math.round(c.low+(c.high-c.low)*y);
}
function synthNeutral(c) {
  const y=clamp((c.neutral-c.low)/(c.high-c.low));
  const x=c.style==='toggle'?(y>=.5?1:0):c.curve==='fineLow'?Math.sqrt(y):c.curve==='fineHigh'?1-Math.sqrt(1-y):y;
  return c.invert?1-x:x;
}
export function normalizeTouchBarProfile(raw={}) {
  raw=raw&&typeof raw==='object'?raw:{};
  const bank=[];
  for(const candidate of Array.isArray(raw.synths)?raw.synths.slice(0,8):[]){
    const c=synthControl(candidate);if(c&&!bank.some(b=>b.cc===c.cc))bank.push(c);
  }
  const active=[...new Set((Array.isArray(raw.zones)?raw.zones:layouts.hybrid).filter(z=>zones.includes(z)))];
  const chords=Array.from({length:8},(_,i)=>{
    const c=raw.chords?.[i];
    if(!Array.isArray(c?.notes)||!c.notes.length||c.notes.length>8||!c.notes.every(n=>Number.isFinite(n)&&n>=0&&n<=127))return null;
    return {label:text(c.label,24),notes:[...new Set(c.notes)]};
  });
  return {enabled:raw.enabled===true,output:['motor','both'].includes(raw.output)?raw.output:'mix',zones:active.length||bank.length?active:['keys'],base:num(raw.base,60,0,115),count:num(raw.count,8,2,13),
    velocity:num(raw.velocity,100,1,127),channel:num(raw.channel,0,0,16),scale:getScale(raw.scale)?.id||getScale('major').id,keyboard:raw.keyboard==='scale'?'scale':'chromatic',
    length:num(Number.isFinite(raw.length)?raw.length*4:NaN,4,4,16)/4,sustain:['hold','toggle','slide'].includes(raw.sustain)?raw.sustain:'slide',
    lift:Object.fromEntries(ribbons.map(z=>[z,['spring','keep'].includes(raw.lift?.[z])?raw.lift[z]:(['pitch','fretless'].includes(z)?'spring':'keep')])),synths:bank,chords};
}
export function profileNotes(p) {
  return Array.from({length:p.count},(_,i)=>p.keyboard==='scale'?degreePitch(getScale(p.scale),i,p.base):p.base+i).filter(n=>n!==null&&n<=127);
}
function chordAt(p,i){
  if(p.chords[i])return p.chords[i];
  const notes=[i,i+2,i+4].map(d=>degreePitch(getScale(p.scale),d,p.base)).filter(n=>n!==null);
  return {label:'',notes};
}
const isBlack=n=>[1,3,6,8,10].includes(Math.round(n)%12);
export function pianoGeometry(notes, chromatic=true){
  if(!chromatic || notes.every(isBlack))return notes.map((note,i)=>({note,x:i/notes.length,w:1/notes.length,black:false}));
  // Reserve space for adjacent partial white keys at either end of the range.
  const blackStart=isBlack(notes[0]),blackEnd=isBlack(notes.at(-1));
  const width=1/(notes.filter(n=>!isBlack(n)).length+(blackStart?.5:0)+(blackEnd?.5:0));
  let at=blackStart?.5:0;
  return notes.map(note=>{
    if(isBlack(note))return {note,x:(at-.3)*width,w:.6*width,black:true};
    return {note,x:at++*width,w:width,black:false};
  });
}
export function keyAt(geometry,x,y){
  const covers=k=>x>=k.x && x<=k.x+k.w;
  if(y<=.62){const raised=geometry.find(k=>k.black&&covers(k));if(raised)return raised.note;}
  return (geometry.find(k=>!k.black&&covers(k))||geometry.reduce((a,b)=>Math.abs(x-a.x-a.w/2)<Math.abs(x-b.x-b.w/2)?a:b)).note;
}
export function lockGesture(start,end,y,width){
  return width>=60 && y>=0 && y<=1 && start>=0 && start*width<width-36 && end*width>=width-36 && end<=1 && (end-start)*width>=24;
}

// Each sound owner retains its captured output. Mixer mode keeps the common member
// allocator; a profile-channel override still uses that allocator for tuned notes.
function profileVoices(engine,getSetup){
  const voices=new Set(),controllers=new Map();
  function off(key){if(voices.delete(key))engine.trackpadOff(key);}
  function on(key,pitch,velocity,channel){
    off(key);
    engine.surfaceNoteOn(key,pitch,velocity,0,'touchbar',{...getSetup(),touchbar:{surfaceChannel:channel}});
    voices.add(key);
  }
  function control(key,action,value,cc,channel,neutral){
    const r=engine.routes.trackpad;
    const follow=!channel||channel===r.channel;
    if(!follow&&r.mode!=='internal'&&r.output&&[...engine.tuned.voices.values()].some(v=>v.output===r.output&&v.channel===channel)){
      engine.notice('memberConflict');return;
    }
    const target=action==='wah'?'cc':action;cc=action==='wah'?4:cc;
    if(action==='cc' && Number.isFinite(neutral)){
      if(r.mode!=='internal'&&r.output){
        const wireAction=({7:'volume',10:'pan',91:'reverb',93:'chorus'})[cc]||'cc:'+cc;
        engine.midi.control(r.output,channel||r.channel,wireAction,value,key,neutral);
        controllers.set(key,false);
      }
      return;
    }
    if(follow){engine.setHelper(target,value,key,cc);controllers.set(key,true);return;}
    // On a fixed channel send only to that destination. Scope local controls to the playing bus.
    if(r.mode!=='internal'&&r.output)engine.midi.control(r.output,channel,({pitch:'pitch',vibrato:'modulation',expression:'expression',filter:'brightness',sustain:'sustain'})[target]||'cc:'+cc,value,key);
    if(r.mode!=='midi'&&['pitch','vibrato','expression','filter'].includes(target)){
      const local=({pitch:'pitch',vibrato:'modulation',expression:'expression',filter:'brightness'})[target];
      engine.audio.setControl(5,local,value);
      controllers.set(key,{local,neutral:target==='expression'?1:target==='filter'?.82:0});
    }else controllers.set(key,false);
  }
  function clearControl(key){if(!controllers.has(key))return;const c=controllers.get(key);controllers.delete(key);
    if(c===true)engine.releaseHelper(key);else{engine.midi.releaseOwner(key);if(c)engine.audio.setControl(5,c.local,c.neutral);}
  }
  return {on,off,control,clearControl,clear(){for(const key of voices.keys())off(key);for(const key of controllers.keys())clearControl(key);}};
}

export function touchbarItems(profile,lang='en') {
  const p=profile, words=z=>labels[z][lang==='tr'?1:0];
  const notes=profileNotes(p);
  const items=p.zones.map(zone=>{
    if(zone==='keys')return {kind:'keys',zone,label:words(zone),labels:notes.map(n=>pitchName(n,lang,true)),black:notes.map(n=>p.keyboard==='chromatic'&&isBlack(n)),weight:Math.max(2,notes.length*.4)};
    if(zone==='chords')return {kind:'chords',zone,label:words(zone),weight:3.2,labels:Array.from({length:8},(_,i)=>{
      const c=chordAt(p,i);return c.label||(c.notes.length?pitchName(c.notes[0],lang,true):'—');
    })};
    return {kind:zone==='sustain'?'sustain':zone==='fretless'?'ribbon':'control',zone,label:words(zone),weight:zone==='fretless'?p.length:zone==='sustain'&&p.sustain==='slide'?1.35:1};
  });
  return [...items,...p.synths.map(c=>({kind:'synth',zone:'cc'+c.cc,label:c.name,style:c.style,weight:1}))];
}

const make=(tag,cls,content)=>{
  const e=document.createElement(tag);if(cls)e.className=cls;if(content!=null)e.textContent=content;return e;
};
function button(caption,handler,cls=''){
  const b=make('button',cls,caption);b.type='button';b.onclick=handler;return b;
}
function select(options,selected,change){
  const e=make('select');
  options.forEach(([key,caption])=>e.add(new Option(caption,String(key))));
  e.value=String(selected);if(change)e.onchange=()=>change(e.value);return e;
}
function input(value,opts={}){
  const e=make('input');Object.assign(e,opts);e.value=String(value);return e;
}
function field(caption,control){
  const l=make('label','tb-field');control.setAttribute('aria-label',caption);l.append(make('span','',caption),control);return l;
}
function details(caption){
  const d=make('details','tb-details');d.append(make('summary','',caption));return d;
}
function readBank(){
  try{
    const data=JSON.parse(localStorage.getItem(bankKey)||'[]');
    return Array.isArray(data)?data.filter(e=>e&&text(e.name)&&e.profile&&typeof e.profile==='object').slice(0,32):[];
  }catch{return [];}
}
export function mountTouchBarStudio({engine,perform,getSetup,lang=()=>'en',notify=()=>{},sendLayout=()=>{},save=()=>{},onVoice,applyLid,sendState}){
  const root=document.getElementById('tb-studio'),custom=document.getElementById('tb-custom-slots');
  const voices=profileVoices(engine,getSetup),holds=new Map(),positions=new Map(),sounding=new Map(),deferred=new Set();
  let p,descriptors=[],pads=[],feedback,seq=0,locked=false,pedal=false,profileName='',editSynth=-1,editChord=0,motorBend=0,motorGain=1;
  let lastProfile,lastLang,stateFrame=0,keyboardSession=false;
  const words=(en,tr)=>lang()==='tr'?tr:en;
  const output=()=>onVoice?p.output:'mix';
  const getZone=z=>labels[z]?.[lang()==='tr'?1:0]||z;
  const descriptor=z=>descriptors.find(d=>d.zone===z);
  const synth=z=>p.synths.find(c=>'cc'+c.cc===z);
  const position=z=>positions.get(z)??(synth(z)?synthNeutral(synth(z)):initial(z));
  const announce=v=>{if(feedback)feedback.textContent=v;};
  const write=()=>{getSetup().touchbarProfile=p;save();};
  const commit=()=>{panic();p=normalizeTouchBarProfile(p);write();draw();sendLayout();};
  function motorFrame(key,info){
    onVoice?.({owner:key,source:'touchbar',kind:'note',notes:[clamp(info.pitch+motorBend,0,127)],velocity:p.velocity,gain:motorGain});
  }
  function voiceOff(key){
    const info=sounding.get(key);
    if(!info)return;
    if(info.mix)voices.off(key);
    if(info.motor)onVoice?.({owner:key,source:'touchbar',kind:'note',notes:[],velocity:0});
    sounding.delete(key);deferred.delete(key);
  }
  function liftKeys(h,cancelled=false){
    h.serial++;
    for(const key of h.notes){
      const info=sounding.get(key);if(!info||--info.refs>0)continue;
      if(pedal&&!cancelled)deferred.add(key);else voiceOff(key);
    }
    h.notes=[];
  }
  function gate(h,notes){
    if(h.pitches?.length===notes.length&&notes.every((n,i)=>n===h.pitches[i]))return;
    liftKeys(h);h.pitches=notes;
    const serial=h.serial;
    if(!notes.length)return;
    perform.ready(()=>{
      if(holds.get(h.id)!==h||h.serial!==serial)return;
      h.notes=notes.map(n=>{
        const prior=[...sounding].find(([,info])=>info.pitch===n);
        if(prior){prior[1].refs++;deferred.delete(prior[0]);return prior[0];}
        const key='tb:voice:'+(++seq),mix=output()!=='motor',motor=output()!=='mix';
        sounding.set(key,{mix,motor,pitch:n,refs:1});
        if(mix)voices.on(key,n,p.velocity,p.channel);
        if(motor)motorFrame(key,sounding.get(key));
        return key;
      });
    });
  }
  function syncPedal(){
    const next=locked||[...holds.values()].some(h=>h.zone==='sustain'&&h.holdPedal);
    if(next===pedal)return;
    pedal=next;
    if(next && output()!=='motor')perform.ready(()=>{if(pedal)voices.control('tb:sustain','sustain',1,64,p.channel);});
    else {voices.clearControl('tb:sustain');for(const key of [...deferred])voiceOff(key);}
  }
  function control(z,x){
    const c=synth(z);
    positions.set(z,x);
    const target=z==='fretless'?'pitch':z;
    if((target==='pitch'||target==='expression')&&output()!=='mix'){
      if(target==='pitch')motorBend=(x-.5)*24;else motorGain=x;
      for(const [key,info] of sounding)if(info.motor)motorFrame(key,info);
    }
    if(output()==='motor')return;
    if(c)voices.control('tb:'+z,'cc',synthValue(c,x)/127,c.cc,c.channel||p.channel,c.neutral/127);
    else voices.control('tb:'+z,target,target==='pitch'?x*2-1:x,z==='wah'?4:0,p.channel);
  }
  function sample(h,x,y,first=false){
    h.x=clamp(x);h.y=clamp(y);
    const z=h.zone,c=synth(z);
    if(z==='keys'){
      const g=pianoGeometry(profileNotes(p),p.keyboard==='chromatic');
      const n=keyAt(g,h.x,h.y);gate(h,[n]);announce(pitchName(n,lang(),true));
    }else if(z==='chords'){
      h.cell=Math.min(7,Math.floor(h.x*8));const chord=chordAt(p,h.cell);
      gate(h,chord.notes);announce(chord.label||chord.notes.map(n=>pitchName(n,lang(),true)).join(' · '));
    }else if(z==='fretless'){
      const x=h.x;
      perform.ready(()=>{if(holds.get(h.id)===h&&h.x===x)control(z,x);});
      gate(h,[p.base]);announce(pitchName(p.base,lang(),true)+' · '+Math.round((x-.5)*200)+'%');
    }else if(z==='sustain'){
      if(first){
        if(p.sustain==='toggle')locked=!locked;
        else if(locked){locked=false;h.unlocked=true;}
        h.holdPedal=p.sustain!=='toggle'&&!h.unlocked;
        syncPedal();
      }
    }else{
      const level=c?.style==='toggle'?(first?(position(z)>=.5?0:1):position(z)):h.x;
      h.level=level;
      perform.ready(()=>{if(holds.get(h.id)===h && h.level===level)control(z,level);});
      announce((c?.name||getZone(z))+' · '+(c?synthValue(c,level):Math.round(level*100)+'%'));
    }
    paint();
  }
  function down(id,index,x,y,width){
    const d=descriptors[index];if(!p.enabled||!d)return;
    if(d.kind==='synth'){
      const r=engine.routes.trackpad;
      if(output()!=='mix'||r.mode==='internal'||!r.output){
        announce(words('Choose a MIDI output and Studio output to play synth controls.','Synth denetimleri için bir MIDI çıkışı ve Stüdyo çıkışı seç.'));return;
      }
    }
    let h=holds.get(id);
    if(h)return sample(h,x,y);
    h={id,index,zone:d.zone,start:x,x,y,width,notes:[],serial:0};holds.set(id,h);sample(h,x,y,true);
  }
  function up(id,x,y,cancelled=false){
    const h=holds.get(id);if(!h)return;
    const z=h.zone,c=synth(z);
    // Release samples belong to the pointer that started this region.
    const last=[...holds.values()].filter(i=>i.zone===z).at(-1)===h;
    const action=z==='fretless'?'pitch':z;
    const lid=getSetup().lid;
    const sameLid=ribbons.includes(z)&&lid?.target===action && (!p.channel||p.channel===engine.routes.trackpad.channel);
    const live=sameLid&&perform.lidSwitch?.get('lid:hardware');
    if(sameLid&&!live&&perform.lidSwitch?.has('lid:preview'))perform.releaseLid('preview');
    if(!live && !cancelled && last && Number.isFinite(x) && Number.isFinite(y) && (ribbons.includes(z)&&p.lift[z]==='keep'||c&&c.style!=='toggle')){
      const level=clamp(x);positions.set(z,level);control(z,level);
    }
    holds.delete(id);
    const remaining=[...holds.values()].filter(other=>other.zone===z);
    if(live&&last&&!remaining.length&&ribbons.includes(z)){
      // Releasing the Touch Bar claim lets the live lid owner resume without
      // interpolating through a spring midpoint or a stale last sample.
      voices.clearControl('tb:'+z);positions.set(z,live.pos);
      if(action==='pitch')motorBend=(live.pos-.5)*24;
      if(action==='expression')motorGain=live.pos;
      for(const [key,info] of sounding)if(info.motor)motorFrame(key,info);
    }else if(z==='sustain'){
      if(!cancelled&&!h.unlocked&&p.sustain==='slide'&&lockGesture(h.start,x,y,h.width))locked=true;
      syncPedal();
    }else if(remaining.length&&last&&(ribbons.includes(z)||c)){
      const owner=remaining.at(-1);
      control(z,owner.level??owner.x);
    }else if(!remaining.length&&(p.lift[z]==='spring'||cancelled)){
      if(ribbons.includes(z)||c){const neutral=c?synthNeutral(c):initial(z);control(z,neutral);if(cancelled||z!=='filter')voices.clearControl('tb:'+z);}
    }
    liftKeys(h,cancelled);paint();
  }
  function panic(){
    holds.clear();locked=false;pedal=false;motorBend=0;motorGain=1;
    for(const key of [...sounding.keys()])voiceOff(key);
    deferred.clear();voices.clear();positions.clear();
    if(p)paint();
  }
  function nativeEvent(e){
    if(!p?.enabled)return false;
    const index=e.index,id='native:'+(e.owner??index);
    if(!Number.isInteger(index)||index<0||index>=descriptors.length)return true;
    const x=Number.isFinite(e.value)?e.value:.5,y=Number.isFinite(e.y)?e.y:.8;
    if(e.down===true)down(id,index,x,y,Number.isFinite(e.width)?e.width:120);
    else up(id,x,e.inside===false?-1:y,e.cancelled===true);
    return true;
  }
  function paint(){
    if(!p?.enabled)return;
    if(sendState&&!stateFrame)stateFrame=requestAnimationFrame(()=>{
      stateFrame=0;if(!p.enabled)return;
      const activeKeys=[];
      for(const h of holds.values()){
        const cell=h.zone==='keys'?profileNotes(p).indexOf(h.pitches?.[0]):h.zone==='chords'?h.cell:-1;
        if(Number.isInteger(cell)&&cell>=0)activeKeys.push({index:h.index,cell});
      }
      sendState({positions:descriptors.map(d=>['keys','chords','sustain'].includes(d.zone)?null:position(d.zone)),pedal,activeKeys});
    });
    pads.forEach(({el,d})=>{
      const z=d.zone,active=[...holds.values()].filter(h=>h.zone===z);
      const on=z==='sustain'?pedal:active.length>0;
      el.classList.toggle('sounding',on);
      if(z==='sustain'){
        el.setAttribute('aria-pressed',String(pedal));el.classList.toggle('locked',locked);
        el.querySelector('output').textContent=locked?words('Locked','Kilitli'):pedal?words('Held','Basılı'):p.sustain==='slide'?words('Slide to lock →','Kilitlemek için kaydır →'):p.sustain==='toggle'?words('Tap to latch','Kilitlemek için dokun'):words('Hold','Basılı tut');
      }else if(z==='keys'||z==='chords'){
        for(const k of el.querySelectorAll('[data-cell]')){
          const i=Number(k.dataset.cell);
          k.classList.toggle('sounding',active.some(h=>z==='chords'?h.cell===i:h.pitches?.[0]===profileNotes(p)[i]));
        }
      }else{
        const x=position(z),c=synth(z);el.style.setProperty('--position',x*100+'%');
        const v=c?synthValue(c,x):z==='fretless'?Math.round((x-.5)*200)+'%':Math.round(x*100)+'%';
        el.querySelector('output').textContent=v;
        el.setAttribute('aria-valuenow',String(Math.round(x*100)));el.setAttribute('aria-valuetext',String(v));
      }
    });
  }
  function performanceZone(d,index){
    const z=d.zone,c=synth(z);
    const el=make('div','tb-zone tb-'+d.kind);el.dataset.zone=z;
    if(c)el.dataset.style=c.style;
    if(z==='fretless')el.style.flexGrow=p.length;
    const header=make('div','tb-zone-header');header.append(make('strong','',d.label));el.append(header);
    const face=make('div','tb-zone-face');
    if(z==='fretless'&&p.length>1){
      const viewport=make('div','tb-glide-window');viewport.append(face);
      face.style.width=p.length*100+'%';el.append(viewport);
      const pan=input(0,{type:'range',min:'0',max:'100',step:'1'});
      pan.className='tb-glide-position';
      pan.setAttribute('aria-label',words('Scroll extended ribbon','Uzun şeridi kaydır'));
      pan.oninput=()=>{viewport.scrollLeft=(viewport.scrollWidth-viewport.clientWidth)*Number(pan.value)/100;};
      viewport.onscroll=()=>{pan.value=String(100*viewport.scrollLeft/Math.max(1,viewport.scrollWidth-viewport.clientWidth));};
      el.append(pan);
    }else el.append(face);
    if(z==='keys'||z==='chords'){
      const geometry=z==='keys'?pianoGeometry(profileNotes(p),p.keyboard==='chromatic'):d.labels.map((_,i)=>({x:i/8,w:1/8,black:false}));
      const strip=make('div','tb-keys');face.append(strip);
      geometry.forEach((g,i)=>{
        const key=button(d.labels[i],null,'tb-note'+(g.black?' accidental':''));key.dataset.cell=i;
        key.style.left=100*g.x+'%';key.style.width=100*g.w+'%';
        const mark='key:'+index+':'+i,press=()=>down(mark,index,g.x+g.w*.5,g.black?.15:.92,100);
        key.onkeydown=e=>{if(['Enter',' '].includes(e.key)){e.preventDefault();if(!e.repeat)press();}};
        key.onkeyup=e=>{if(['Enter',' '].includes(e.key)){e.preventDefault();up(mark);}};
        key.onblur=()=>up(mark,0,0,true);
        key.onclick=e=>{if(!e.detail && !holds.has(mark)){press();setTimeout(()=>up(mark),120);}};
        strip.append(key);
      });
    }else{
      const track=make('div','tb-track');track.setAttribute('aria-hidden','true');face.append(track,make('output'));
      el.tabIndex=0;el.setAttribute('role',z==='sustain'?'button':'slider');el.setAttribute('aria-label',d.label);el.title=z==='sustain'?words('Space to hold · L to lock or unlock in slide mode','Basılı tutmak için Boşluk · Kaydırma modunda kilit için L'):words('Arrow keys adjust · Shift for larger steps','Ok tuşlarıyla ayarla · Daha büyük adımlar için Shift');
      if(z!=='sustain'){el.setAttribute('aria-valuemin','0');el.setAttribute('aria-valuemax','100');}
      const mark='key:'+index;let keyHeld=false;
      el.onkeydown=e=>{
        if(e.target!==el)return;
        if(e.key===' '||e.key==='Enter'){e.preventDefault();keyHeld=true;if(!e.repeat)down(mark,index,position(z),.8,el.clientWidth);}
        else if(z==='sustain'&&e.key.toLowerCase()==='l'&&p.sustain==='slide'){e.preventDefault();if(!e.repeat){locked=!locked;syncPedal();paint();}}
        else if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End'].includes(e.key)&&z!=='sustain'){
          e.preventDefault();const x=clamp(e.key==='Home'?0:e.key==='End'?1:position(z)+(['ArrowUp','ArrowRight'].includes(e.key)?1:-1)*(e.shiftKey?.1:.02));
          down(mark,index,x,.8,el.clientWidth);
        }
      };
      el.onkeyup=e=>{
        if(e.target!==el)return;
        if([' ','Enter','ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End'].includes(e.key)){
          e.preventDefault();if(e.key===' '||e.key==='Enter')keyHeld=false;if(!keyHeld)up(mark,position(z),.8);
        }
      };
      el.onblur=()=>{keyHeld=false;up(mark,0,0,true);};
    }
    const point=e=>{const r=face.getBoundingClientRect();return [(e.clientX-r.left)/Math.max(r.width,1),(e.clientY-r.top)/Math.max(r.height,1),r.width];};
    el.addEventListener('pointerdown',e=>{if(e.button!==0||e.target.matches('input'))return;e.preventDefault();el.setPointerCapture(e.pointerId);down('web:'+e.pointerId,index,...point(e));});
    el.addEventListener('pointermove',e=>{const h=holds.get('web:'+e.pointerId);if(h){const [x,y]=point(e);sample(h,x,y);}});
    for(const type of ['pointerup','pointercancel','lostpointercapture'])el.addEventListener(type,e=>{const [x,y]=point(e);up('web:'+e.pointerId,x,y,type!=='pointerup');});
    return {el,d};
  }
  const layoutNames={piano:['Piano','Piyano'],helper:['MIDI helper','MIDI yardımcısı'],chords:['Chords','Akorlar'],fretless:['Fretless','Perdesiz'],hybrid:['Hybrid','Karma']};
  function choices(key,options){
    return select(options,p[key],value=>{p[key]=typeof p[key]==='number'?Number(value):value;commit();});
  }
  function numbers(key,min,max,step=1){
    const e=input(p[key],{type:'number',min:String(min),max:String(max),step:String(step)});
    e.onchange=()=>{if(e.reportValidity()&&Number.isFinite(e.valueAsNumber)){p[key]=e.valueAsNumber;commit();}};
    return e;
  }
  function zoneEditor(){
    const box=details(words('Zones & playing settings','Bölgeler ve çalma ayarları'));
    const form=make('div','tb-fields'),chans=[[0,words('Follow output','Çıkışı izle')],...Array.from({length:16},(_,i)=>[i+1,String(i+1)])];
    form.append(field(words('First MIDI note','İlk MIDI notası'),numbers('base',0,115)),field(words('Visible keys','Tuş sayısı'),numbers('count',2,13)),
      field(words('Note velocity','Nota vuruş şiddeti'),numbers('velocity',1,127)),field(words('Profile channel','Profil kanalı'),choices('channel',chans)),
      field(words('Key layout','Tuş dizilimi'),choices('keyboard',[['chromatic',words('Chromatic piano','Kromatik piyano')],['scale',words('Scale degrees','Dizi dereceleri')]])),
      field(words('Scale for keys & chords','Tuş ve akor dizisi'),choices('scale',WORLD_SCALES.map(s=>[s.id,scaleLabel(s,lang())]))),
      field(words('Fretless width ×','Perdesiz genişlik ×'),numbers('length',1,4,.25)),
      field(words('Sustain pedal','Sustain pedalı'),choices('sustain',[['hold',words('Hold','Basılı tut')],['toggle',words('Tap to latch','Dokun ve kilitle')],['slide',words('Slide to lock','Kaydır ve kilitle')]])));
    if(onVoice)form.append(field(words('Musical output','Müzikal çıkış'),choices('output',[['mix',words('Studio output','Stüdyo çıkışı')],['motor',words('Trackpad motor','Trackpad motoru')],['both',words('Output + motor','Çıkış + motor')]])));
    box.append(form);
    if(applyLid){
      const wah=button(words('Guitar wah · lid 70–120°','Gitar wah · kapak 70–120°'),()=>{
        applyLid({...getSetup().lid,target:'wah',cc:4,mode:'continuous',low:70,high:120,invert:false,curve:'linear',smoothing:0});
        p.output='mix';commit();announce(words('Guitar wah assigned to lid tilt.','Kapak eğimi gitar wah denetimine atandı.'));
      });const actions=make('div','tb-actions');actions.append(wah);box.append(actions);
    }
    if(output()!=='mix')box.append(make('p','tb-hint',words('Motor notes require active capture in the companion and a compatible haptic trackpad.','Motor notaları için yardımcı uygulamada etkin yakalama ve uyumlu bir haptik trackpad gerekir.')));
    const rows=make('div','tb-zone-list');
    p.zones.forEach((z,i)=>{
      const row=make('div','tb-row');row.append(make('strong','',getZone(z)));
      if(ribbons.includes(z))row.append(select([['spring',words('Spring to neutral','Ortaya dön')],['keep',words('Keep on lift','Değeri koru')]],p.lift[z],v=>{p.lift[z]=v;commit();}));
      const reorder=(delta)=>{const swap=i+delta;[p.zones[i],p.zones[swap]]=[p.zones[swap],p.zones[i]];commit();};
      const upButton=button('↑',()=>reorder(-1)),downButton=button('↓',()=>reorder(1));
      upButton.disabled=i===0;downButton.disabled=i===p.zones.length-1;
      upButton.setAttribute('aria-label',getZone(z)+' · '+words('Move up','Yukarı taşı'));downButton.setAttribute('aria-label',getZone(z)+' · '+words('Move down','Aşağı taşı'));
      const remove=button('×',()=>{p.zones.splice(i,1);commit();});remove.setAttribute('aria-label',getZone(z)+' · '+words('Remove','Kaldır'));remove.disabled=p.zones.length+p.synths.length<2;
      row.append(upButton,downButton,remove);rows.append(row);
    });box.append(rows);
    const missing=zones.filter(z=>!p.zones.includes(z));
    if(missing.length){
      const add=select(missing.map(z=>[z,getZone(z)]),missing[0]);add.setAttribute('aria-label',words('Available zone','Eklenebilir bölge'));
      const r=make('div','tb-actions');r.append(add,button(words('Add zone','Bölge ekle'),()=>{p.zones.push(add.value);commit();}));box.append(r);
    }
    return box;
  }
  function libraryEditor(){
    const d=details(words('Saved Touch Bar profiles','Kayıtlı Touch Bar profilleri')),bank=readBank();
    const name=input(profileName,{type:'text',maxLength:64}),grid=make('div','tb-fields');
    const lookup=s=>s.trim().toLocaleLowerCase();
    const saved=select([['',words('Choose profile','Profil seç')],...bank.map(({name:n})=>[n,n])],profileName,v=>{profileName=v;name.value=v;});
    grid.append(field(words('Profile name','Profil adı'),name),field(words('Stored profiles','Kayıtlı profiller'),saved));
    const persist=bank=>{
      try{localStorage.setItem(bankKey,JSON.stringify(bank));return true;}catch{notify(words('Profile storage is unavailable.','Profil kaydı kullanılamıyor.'));return false;}
    };
    const buttons=make('div','tb-actions');
    buttons.append(button(words('Save profile','Profili kaydet'),()=>{
      const n=text(name.value),i=bank.findIndex(e=>lookup(e.name)===lookup(n));
      if(!n||new TextEncoder().encode(n).length>64){notify(words('Enter a name up to 64 UTF-8 bytes.','En fazla 64 UTF-8 baytlık bir ad gir.'));return;}
      if(i>=0){notify(words('That name exists. Choose Update selected to replace it.','Bu ad kullanılıyor. Değiştirmek için Seçileni güncelle düğmesini kullan.'));return;}
      if(bank.length>=32){notify(words('The profile library holds 32 sets.','Profil kitaplığı 32 set alır.'));return;}
      const item={name:n,profile:normalizeTouchBarProfile(p),lid:{...getSetup().lid}};
      bank.push(item);
      if(persist(bank)){profileName=n;draw();announce(words('Saved ','Kaydedildi · ')+n);}
    }),button(words('Update selected','Seçileni güncelle'),()=>{
      const item=bank.find(e=>e.name===saved.value);if(!item)return;
      item.profile=normalizeTouchBarProfile(p);item.lid={...getSetup().lid};if(persist(bank))announce(words('Updated ','Güncellendi · ')+item.name);
    }),button(words('Load','Yükle'),()=>{
      const item=bank.find(e=>e.name===saved.value);if(!item)return;
      profileName=item.name;panic();if(item.lid)applyLid?.(item.lid);p=normalizeTouchBarProfile({...item.profile,enabled:true});write();draw();sendLayout();
    }),button(words('Delete','Sil'),()=>{
      const item=bank.find(e=>e.name===saved.value);if(!item)return;
      if(persist(bank.filter(e=>e!==item))){profileName='';draw();announce(words('Deleted ','Silindi · ')+item.name);}
    }));
    d.append(grid,buttons);return d;
  }
  function chordEditor(){
    const d=details(words('Chord pad voicings','Akor padlerinin sesleri'));
    const menu=select(Array.from({length:8},(_,i)=>[i,String(i+1)]),editChord,v=>{editChord=Number(v);draw();});
    const c=chordAt(p,editChord),name=input(c.label,{type:'text',maxLength:24}),notes=input(c.notes.join(', '),{type:'text'});
    const grid=make('div','tb-fields');grid.append(field(words('Chord pad','Akor pedi'),menu),field(words('Pad label','Pad etiketi'),name),field(words('MIDI pitches, comma separated','Virgülle ayrılmış MIDI perdeleri'),notes));
    const actions=make('div','tb-actions');actions.append(button(words('Save voicing','Akoru kaydet'),()=>{
      const parts=notes.value.split(',').map(s=>s.trim()),ns=parts.map(Number);
      if(parts.some(s=>!s)||ns.length>8||ns.some(n=>!Number.isFinite(n)||n<0||n>127)){notify(words('Enter 1–8 MIDI pitches between 0 and 127.','0–127 aralığında 1–8 MIDI perdesi gir.'));return;}
      p.chords[editChord]={label:name.value,notes:ns};commit();
    }),button(words('Restore scale triad','Dizi üçlüsünü yükle'),()=>{p.chords[editChord]=null;commit();}));
    d.append(grid,actions);return d;
  }
  function synthEditor(){
    const d=details(words('Synth controls','Synth denetimleri')+' · '+p.synths.length+'/8');
    const bank=make('div','tb-zone-list');
    p.synths.forEach((c,i)=>{
      const row=make('div','tb-row');row.append(make('strong','',c.name+' · CC'+c.cc));
      const edit=button(words('Edit','Düzenle'),()=>{editSynth=i;draw();});
      const reorder=delta=>{const swap=i+delta;[p.synths[i],p.synths[swap]]=[p.synths[swap],p.synths[i]];editSynth=swap;commit();};
      const earlier=button('↑',()=>reorder(-1)),later=button('↓',()=>reorder(1));earlier.disabled=!i;later.disabled=i===p.synths.length-1;
      earlier.setAttribute('aria-label',words('Move up','Yukarı taşı')+' '+c.name);later.setAttribute('aria-label',words('Move down','Aşağı taşı')+' '+c.name);
      const remove=button('×',()=>{p.synths.splice(i,1);editSynth=-1;commit();});remove.setAttribute('aria-label',words('Remove','Kaldır')+' '+c.name);row.append(edit,earlier,later,remove);bank.append(row);
    });d.append(bank);
    const c=p.synths[editSynth]||{name:'',cc:5,low:0,high:127,neutral:0,style:'knob',curve:'linear',channel:0,invert:false};
    const grid=make('div','tb-fields'),form={};
    const number=(key,title,min,max)=>{form[key]=input(c[key],{type:'number',min:String(min),max:String(max),step:'1'});grid.append(field(title,form[key]));};
    form.name=input(c.name,{type:'text',maxLength:64});grid.append(field(words('Control name','Denetim adı'),form.name));number('cc','MIDI CC',0,119);
    number('low',words('Minimum','En düşük'),0,127);number('high',words('Maximum','En yüksek'),0,127);number('neutral',words('Neutral','Nötr'),0,127);
    form.channel=select([[0,words('Profile channel','Profil kanalı')],...Array.from({length:16},(_,i)=>[i+1,String(i+1)])],c.channel);
    form.style=select([['knob',words('Knob','Döner düğme')],['slider',words('Fader','Sürgü')],['toggle',words('Toggle','Anahtar')]],c.style);
    form.curve=select([['linear',words('Linear','Doğrusal')],['fineLow',words('Fine low','Altta hassas')],['fineHigh',words('Fine high','Üstte hassas')]],c.curve);
    form.invert=select([['false',words('Forward','İleri')],['true',words('Reversed','Ters')]],String(c.invert));
    grid.append(field(words('MIDI channel','MIDI kanalı'),form.channel),field(words('Style','Biçim'),form.style),field(words('Response','Tepki'),form.curve),field(words('Direction','Yön'),form.invert));
    const preset=select([['',words('Choose MIDI preset','MIDI hazır ayarı seç')],...presets.map(([n,name])=>[n,'CC'+n+' · '+name])],'',v=>{
      const item=presets.find(x=>x[0]===Number(v));if(item){form.name.value=item[1];form.cc.value=item[0];form.neutral.value=item[2];}
    });
    const row=make('div','tb-actions');
    row.append(button(editSynth>=0?words('Update control','Denetimi güncelle'):words('Add control','Denetim ekle'),()=>{
      const obj=Object.fromEntries(Object.entries(form).map(([key,e])=>[key,['cc','low','high','neutral','channel'].includes(key)?Number(e.value):key==='invert'?e.value==='true':e.value]));
      if(!synthControl(obj)||new TextEncoder().encode(obj.name).length>64||Object.values(form).some(e=>!e.reportValidity())||p.synths.some((v,i)=>i!==editSynth&&obj.cc===v.cc)){
        notify(words('Use a unique, unreserved CC, a name and an increasing range.','Farklı, ayrılmamış bir CC, bir ad ve artan bir aralık gir.'));return;
      }
      if(editSynth<0&&p.synths.length>=8){notify(words('Eight synth controls are already assigned.','Sekiz synth denetimi zaten atanmış.'));return;}
      if(editSynth<0)p.synths.push(obj);else p.synths[editSynth]=obj;editSynth=-1;commit();
    }));
    if(editSynth>=0)row.append(button(words('New control','Yeni denetim'),()=>{editSynth=-1;draw();}));
    d.append(field(words('Preset','Hazır ayar'),preset),grid,row);return d;
  }
  function draw(){
    const open=[...root.querySelectorAll('details')].map(d=>d.open);
    root.replaceChildren();custom.hidden=p.enabled;pads=[];feedback=null;
    const nav=make('div','tb-pages');nav.setAttribute('role','group');nav.setAttribute('aria-label',words('Touch Bar mode','Touch Bar modu'));
    [[false,words('Custom slots','Özel yuvalar')],[true,words('Piano & controls','Piyano ve denetimler')]].forEach(([enabled,label])=>{
      const b=button(label,()=>{if(p.enabled!==enabled){
        if(keyboardSession){panic();keyboardSession=false;p=normalizeTouchBarProfile(getSetup().touchbarProfile);}
        if (enabled) getSetup().slots.forEach((_,index)=>perform.clearSlot(index));
        p.enabled=enabled;commit();
      }});b.dataset.tbPage=enabled?'profiles':'slots';b.setAttribute('aria-pressed',String(enabled===p.enabled));nav.append(b);
    });root.append(nav);
    descriptors=touchbarItems(p,lang());
    if(p.enabled){
      const unit=make('div','tb-console'),head=make('div','tb-console-top');
      head.append(make('h3','',words('Performance strip','Performans şeridi')));
      const activePreset=keyboardSession?'keyboard':Object.keys(layouts).find(k=>JSON.stringify(layouts[k])===JSON.stringify(p.zones))||'custom';
      const presets=select([['custom',words('Custom layout','Özel düzen')],...Object.entries(layoutNames).map(([k,n])=>[k,words(...n)]),['keyboard',words('Keyboard helper','Klavye yardımcısı')]],activePreset,v=>{
        if(v==='custom')return;
        if(v==='keyboard'){panic();keyboardSession=true;p=keyboardProfile(p);draw();sendLayout();return;}
        if(keyboardSession){keyboardSession=false;p=normalizeTouchBarProfile(getSetup().touchbarProfile);}
        p.zones=[...layouts[v]];commit();
      });presets.id='tb-layout';presets.setAttribute('aria-label',words('Layout','Düzen'));head.append(presets);unit.append(head);
      const rack=make('div','tb-rack');
      pads=descriptors.map(performanceZone);for(const {el} of pads)rack.append(el);
      feedback=make('output','tb-feedback',words('Touch a key or strip to play.','Çalmak için bir tuşa veya şeride dokun.'));feedback.id='tb-readout';feedback.setAttribute('aria-live','polite');
      unit.append(rack,feedback);root.append(unit);
      const editors=make('div','tb-editors');
      if(keyboardSession)editors.append(button(words('Return to saved playing layout','Kayıtlı çalma düzenine dön'),()=>{
        panic();keyboardSession=false;p=normalizeTouchBarProfile(getSetup().touchbarProfile);draw();sendLayout();
      }));
      else editors.append(zoneEditor(),chordEditor(),synthEditor(),libraryEditor());
      [...editors.children].forEach((d,i)=>{d.open=open[i]||false;});root.append(editors);paint();
    }
    lastProfile=JSON.stringify(normalizeTouchBarProfile(getSetup().touchbarProfile));lastLang=lang();
  }
  function keyboardProfile(actual){
    return {...actual,zones:['sustain','pitch','vibrato','expression','filter','wah'],synths:[],output:'mix'};
  }
  function render(){
    const incoming=normalizeTouchBarProfile(getSetup().touchbarProfile);
    if(JSON.stringify(incoming)===lastProfile&&lang()===lastLang)return;
    panic();if(lastProfile!==JSON.stringify(incoming))keyboardSession=false;
    p=keyboardSession?keyboardProfile(incoming):incoming;draw();
  }
  render();
  return {render,nativeEvent,panic,release:panic,items:()=>p.enabled?descriptors:null,labels:()=>p.enabled?descriptors.map(d=>d.label):null};
}
