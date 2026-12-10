// SPDX-License-Identifier: AGPL-3.0-or-later
import {DRUMS} from './drum-kits.js';
// Keep the original lane keys so previously saved pad banks and step edits reopen unchanged.
const lanes = ['kick', 'snare', 'hat', 'lowTom'];
// Keep legacy sequencer IDs and the mid-tom's original note 48. A live pad
// mapped to the catalog's tommid keeps its independently editable MIDI note.
const laneIds = {closedhat:'hat',openhat:'openHat',tomlow:'lowTom',tommid:'midTom',tomhigh:'highTom'};
const voices = Object.fromEntries(DRUMS.map(drum => [
  laneIds[drum.id] || drum.id,
  [drum.id === 'tommid' ? 48 : drum.note, drum.name, drum.tr]
]));
// Original, editable one-bar grooves. Indices are sixteenth notes starting at zero.
const eighths = [0,2,4,6,8,10,12,14];
const grooves = {
  rock:{name:['Rock backbeat','Rock'], voices:lanes, beats:[[0,8],[4,12],eighths,[]]},
  house:{name:['House','House'], voices:['kick','clap','openHat','hat'], beats:[[0,4,8,12],[4,12],[2,6,10,14],[3,11,15]]},
  hiphop:{name:['Half-time hip-hop','Yarı zamanlı hip-hop'], voices:['kick','snare','hat','rim'], beats:[[0,3,10,14],[8],[0,2,4,6,8,10,12,14,15],[7,13]]},
  funk:{name:['Funk','Funk'], voices:['kick','snare','hat','openHat'], beats:[[0,3,6,10],[4,7,12,15],[0,1,4,6,8,9,12,14],[2,11]]},
  reggae:{name:['Reggae one-drop','Reggae one-drop'], voices:['kick','rim','hat','highTom'], beats:[[8],[8,15],[2,6,10,14],[13]]},
  bossa:{name:['Bossa nova','Bossa nova'], voices:['kick','rim','hat','ride'], beats:[[0,6,8,14],[0,3,6,10,12],eighths,[2,10]]},
  jazzfunk:{name:['Jazz funk','Caz funk'], voices:['kick','snare','ride','openHat'], beats:[[0,5,10],[4,9,12],[0,2,5,6,8,10,13,14],[3,15]]},
  turkish:{name:['Darbuka · 4/4','Darbuka · 4/4'], voices:['darbukadum','darbukatek','darbukaka','tambourine'], beats:[[0,6,8],[4,10,12],[3,7,14,15],[0,4,8,12]]},
  hand:{name:['Hand percussion · 8/8','El perküsyonu · 8/8'], voices:['lowTom','rim','highTom','clap'], beats:[[0,6,12],[3,9,14],[5,10,15],[6,12]]},
  brushes:{name:['Jazz brushes','Caz fırçaları'], voices:['kick','brushtap','brushsweep','pedalhat'], beats:[[0,8],[4,7,12,15],[0,4,8,12],[4,12]]},
  deep808:{name:['808 · Sub & snaps','808 · Alt bas ve şıklatma'], voices:['subkick','snap','hat','openHat'], beats:[[0,7,10],[8],[0,2,4,5,6,8,10,12,13,14,15],[3,11]]},
  club909:{name:['909 · Club pulse','909 · Kulüp ritmi'], voices:['punchkick','clap','openHat','ridebell'], beats:[[0,4,8,12],[4,12],[2,6,10,14],[3,7,9,15]]},
  synthwave:{name:['Synthwave','Synthwave'], voices:['kick','gatesnare','hat','synthtom'], beats:[[0,4,8,12],[4,12],eighths,[7,13,15]]},
  metal:{name:['Metal · Double kick','Metal · Çift bas davul'], voices:['punchkick','snare','china','lowTom'], beats:[[0,1,2,3,6,7,8,9,10,11,14,15],[4,12],[0,4,8,12],[13,15]]},
  breakbeat:{name:['Breakbeat','Breakbeat'], voices:['kick','snare','hat','splash'], beats:[[0,2,7,10],[4,6,9,12,15],[0,2,3,5,6,8,10,11,13,14],[0,14]]},
  davul:{name:['Davul · 4/4','Davul · 4/4'], voices:['davuldum','davultak','fingerzils','clap'], beats:[[0,6,8,14],[3,4,7,11,12,15],[0,2,6,8,10,14],[4,12]]},
  frame:{name:['Bendir & kudüm · 3+3+2','Bendir ve kudüm · 3+3+2'], voices:['bendirdum','bendirtek','kudumlow','kudumhigh'], beats:[[0,6,12],[2,4,8,10,14],[0,12],[6,15]]},
  tabla:{name:['Tabla · 16 steps','Tabla · 16 adım'], voices:['tablabayan','tabladayan','fingerzils','triangle'], beats:[[0,3,4,6,12,15],[0,2,4,5,7,8,10,11,13,14],[0,4,12],[8]]},
  cajon:{name:['Cajón & shaker','Kahon ve shaker'], voices:['cajonbass','cajonslap','shaker','claves'], beats:[[0,6,8,11],[4,12,15],eighths,[3,10,14]]},
  samba:{name:['Samba','Samba'], voices:['surdo','pandeiro','agogo','timbale'], beats:[[0,4,8,12],[0,1,3,4,6,7,8,9,11,12,14,15],[0,3,6,10,12],[7,13,15]]},
  cinematic:{name:['Cinematic drums','Sinematik davullar'], voices:['taiko','lowTom','gong','ridebell'], beats:[[0,3,8,10],[4,7,12,13,14],[0],[6,15]]},
};
const validStyle = id => typeof id==='string' && Object.hasOwn(grooves,id);
const validVoice = id => typeof id==='string' && Object.hasOwn(voices,id);
function patternData(raw, groove) {
  const rows={}, sounds={};
  lanes.forEach((lane,index)=>{
    const row=raw?.rows?.[lane];
    rows[lane]=Array.from({length:16},(_,step)=>Array.isArray(row) ? row[step]===true : groove.beats[index].includes(step));
    sounds[lane]=validVoice(raw?.sounds?.[lane]) ? raw.sounds[lane] : groove.voices[index];
  });
  return {rows,sounds};
}
export function normalizeDrumPattern(raw, defaultTrigger='notes') {
  let style=validStyle(raw?.style) ? raw.style : 'rock';
  const data=patternData(raw,grooves[style]);
  // A legacy edited beat is its own groove, even if old data has no style field.
  if (raw?.style==='custom' || lanes.some((lane,i)=>
      data.rows[lane].some((v,step)=>v!==grooves[style].beats[i].includes(step)) || data.sounds[lane]!==grooves[style].voices[i])) style='custom';
  const custom=style==='custom' ? data : raw?.custom ? patternData(raw.custom,grooves.rock) : null;
  const trigger=['continuous','notes'].includes(raw?.trigger) ? raw.trigger : defaultTrigger;
  return {...data,style,custom,trigger,latch:raw?.latch===true,enabled:raw?.enabled===true,
    muted:Object.fromEntries(lanes.map(lane=>[lane,raw?.muted?.[lane]===true]))};
}
export function chooseDrumStyle(pattern,id) {
  const state=normalizeDrumPattern(pattern);
  if (id==='custom' && state.custom) return {...state,...state.custom,style:id};
  return validStyle(id) ? {...state,...patternData(null,grooves[id]),style:id} : state;
}
export function drumsAtStep(pattern, step) {
  if (!pattern?.enabled || !Number.isInteger(step) || step < 0 || step >= 16) return [];
  // Two lanes may share a sound. Articulate a shared GM note only once per step.
  const hits=new Map();
  for(const lane of lanes) if(!pattern.muted?.[lane] && pattern.rows?.[lane]?.[step]) {
    const id=validVoice(pattern.sounds?.[lane]) ? pattern.sounds[lane] : lane;
    hits.set(id,{id,note:voices[id][0],velocity:step%4===0 ? 112 : 88});
  }
  // Different local drums may use the same GM fallback (e.g. low conga and
  // darbuka düm). Retain both local sounds and send the shared MIDI hit once.
  const sentNotes = new Set();
  for (const hit of hits.values()) {
    if (sentNotes.has(hit.note)) hit.sendMidi = false;
    sentNotes.add(hit.note);
  }
  return [...hits.values()];
}

export function mountDrumPattern(element, {pattern,lang='en',onChange=()=>{}}={}) {
  let state=normalizeDrumPattern(pattern), language=lang, current=-1;
  const el=tag=>document.createElement(tag);
  const enable=el('input'), caption=el('span'), label=el('label');
  enable.type='checkbox';label.className='drum-enable';label.append(enable,caption);
  const styleLabel=el('label'), styleTitle=el('span'), styles=el('select');
  styleLabel.className='groove-picker';styleLabel.append(styleTitle,styles);
  const grid=el('div');grid.className='drum-pattern-grid';
  const triggerLabel=el('label'), triggerTitle=el('span'), triggerSelect=el('select');
  triggerLabel.className='groove-picker';triggerLabel.append(triggerTitle,triggerSelect);
  const latchLabel=el('label'), latchTitle=el('span'), latch=el('input');
  latch.type='checkbox';latchLabel.className='drum-gate-lock';latchLabel.append(latch,latchTitle);
  element.replaceChildren(styleLabel,triggerLabel,latchLabel,label,grid);

  function commit(edited=false) {
    if (edited) state.style='custom';
    state=normalizeDrumPattern(state);paint();onChange(normalizeDrumPattern(state));
  }
  triggerSelect.addEventListener('change',()=>{state.trigger=triggerSelect.value;commit();});
  latch.addEventListener('change',()=>{state.latch=latch.checked;commit();});
  styles.addEventListener('change',()=>{state=chooseDrumStyle(state,styles.value);commit();});
  enable.addEventListener('change',()=>{state.enabled=enable.checked;commit();});
  const rows=lanes.map((lane,index)=>{
    const tools=el('div'), voice=el('select'), mute=el('input'), muteTitle=el('span'), muteLabel=el('label'), row=el('div');
    tools.className='drum-lane-tools';row.className='drum-pattern-row';mute.type='checkbox';
    muteLabel.append(mute,muteTitle);tools.append(voice,muteLabel);
    voice.addEventListener('change',()=>{state.sounds[lane]=voice.value;commit(true);});
    mute.addEventListener('change',()=>{state.muted[lane]=mute.checked;commit();});
    const cells=Array.from({length:16},(_,step)=>{
      const cell=el('button');cell.type='button';cell.textContent=String(step+1);
      cell.addEventListener('click',()=>{state.rows[lane][step]=!state.rows[lane][step];commit(true);});
      row.append(cell);return cell;
    });
    grid.append(tools,row);
    return {lane,index,voice,mute,muteTitle,cells,row};
  });
  function paint(){
    const tr=language==='tr', ix=tr?2:1;
    styleTitle.textContent=tr?'Davul tarzı':'Drum style';
    styles.replaceChildren(...Object.entries(grooves).map(([id,g])=>new Option(g.name[ix-1],id)));
    if(state.custom)styles.append(new Option(tr?'Özel desen':'Custom groove','custom'));
    styles.value=state.style;
    triggerTitle.textContent=tr?'Ritmi başlat':'Drum trigger';
    triggerSelect.replaceChildren(new Option(tr?'Nota veya akorla':'On note or chord','notes'),new Option(tr?'Sürekli çal':'Run continuously','continuous'));
    triggerSelect.value=state.trigger;
    latchLabel.hidden=state.trigger==='continuous';latch.checked=state.latch;
    latchTitle.textContent=tr?'Kilitle · son notayı bırakınca sürdür':'Latch · keep drums after release';
    caption.textContent=tr?'Davul sekansörü':'Drum sequencer';enable.checked=state.enabled;
    for(const {lane,index,voice,mute,muteTitle,cells,row} of rows){
      voice.replaceChildren(...Object.entries(voices).map(([id,v])=>new Option(v[ix],id)));
      voice.value=state.sounds[lane];
      voice.setAttribute('aria-label',tr?'Davul sesi '+(index+1):'Drum voice '+(index+1));
      const name=voices[voice.value][ix];mute.checked=state.muted[lane];muteTitle.textContent=tr?'Sustur':'Mute';
      mute.setAttribute('aria-label',muteTitle.textContent+' · '+name+' · '+(index+1));
      row.classList.toggle('drum-muted',mute.checked);
      cells.forEach((button,i)=>{
        button.setAttribute('aria-label',name+(tr?', adım ':', step ')+(i+1));
        button.setAttribute('aria-pressed',String(state.rows[lane][i]));
        button.classList.toggle('drum-current',state.enabled && i===current);
      });
    }
  }
  paint();
  return {
    set(next,nextLang=language){state=normalizeDrumPattern(next);language=nextLang;paint();},
    step(index){
      if(index===current)return;
      for(const {cells} of rows){cells[current]?.classList.remove('drum-current');if(state.enabled)cells[index]?.classList.add('drum-current');}
      current=index;
    },
  };
}

const patternLabels = {
  off:['Off','Kapalı'], up:['Ascending','Çıkıcı'], down:['Descending','İnici'], updown:['Up and down','Çıkıcı ve inici'],
  pulse:['Chord pulses','Akor vuruşları'],house:['House','House'],synthwave:['Synthwave','Synthwave'],
  root:['Root','Kök'],octave:['Octaves','Oktavlar'],groove:['Groove','Groove'],arp:['Arpeggio','Arpej'],disco:['Disco','Disko'],dub:['Dub','Dub'],
};
export function normalizeParts(raw, patterns, slot=0, defaultTrigger='notes') {
  return {
    source:Number.isInteger(raw?.source) && raw.source>=0 && raw.source<4 ? raw.source : slot,
    dry:raw?.dry !== false,
    arp:patterns.synth.includes(raw?.arp) ? raw.arp : 'off',
    bass:patterns.bass.includes(raw?.bass) ? raw.bass : 'off',
    drums:normalizeDrumPattern(raw?.drums,defaultTrigger),
  };
}
export function mountPartControls(element,{value,patterns,lang,players,onChange}) {
  let config = normalizeParts(value,patterns);
  const ix = lang === 'tr' ? 1 : 0;
  const form = document.createElement('div');
  form.className='accomp-fields'; element.replaceChildren(form);
  const save = patch => { config = {...config,...patch}; onChange(config); };
  function select(key,title,options) {
    const label=document.createElement('label'), input=document.createElement('select');
    label.textContent=title[ix]; input.setAttribute('aria-label',title[ix]);
    for (const [value,text] of options) input.append(new Option(text,value));
    input.value=String(config[key]);
    input.addEventListener('change',()=>save({[key]:key==='source' ? Number(input.value) : input.value}));
    label.append(input); form.append(label);
  }
  if(players) select('source',['Chord source','Akor kaynağı'],players.map(p=>[p.id,(ix?'Oyuncu ':'Player ')+(p.id+1)+' · '+p.name]));
  for (const [key,part,title] of [['arp','synth',['Arpeggiator','Arpejatör']],['bass','bass',['Bass','Bas']]])
    select(key,title,['off',...patterns[part]].map(id=>[id,patternLabels[id][ix]]));
  const label=document.createElement('label'), dry=document.createElement('input');
  dry.type='checkbox'; dry.checked=config.dry; label.className='drum-enable';
  dry.addEventListener('change',()=>save({dry:dry.checked}));
  label.append(dry,ix?'Akoru da seslendir':'Sound the played chord'); element.append(label);
  const drums=document.createElement('div'); element.append(drums);
  return mountDrumPattern(drums,{lang,pattern:config.drums,onChange:drums=>save({drums})});
}
