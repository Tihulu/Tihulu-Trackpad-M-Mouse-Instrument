// SPDX-License-Identifier: AGPL-3.0-or-later
import {normalizeMeter, barSteps, groupSteps, isCommonTime} from './meter.822067bf4232ca15c3ae8db55d08f075679520fe.mjs';

const signature = meter => meter.numerator + '/' + meter.denominator;

// Place each quarter-note figure inside a pulse of the new bar. A group of
// three eighths gets a dotted pulse, so an eighth-note hat keeps all three
// strokes. Longer groups contain ordinary quarter pulses plus their remainder.
// The style's pickup always falls on the last sixteenth of its pulse.
function grooveBeats(groove,meter) {
  if(groove.figure)return groove.figure(meter);
  if(isCommonTime(meter))return groove.beats;
  const result=groove.beats.map(()=>new Set());
  const starts=groupSteps(meter), length=barSteps(meter);
  let pulse=0;
  for(const [i,start] of starts.entries()){
    const end=starts[i+1]??length;
    for(let at=start;at<end;){
      const remaining=end-at,width=remaining>6?4:remaining;
      const source=4*(pulse++%4);
      groove.beats.forEach((beats,lane)=>{
        const row=result[lane];
        if(beats.includes(source))row.add(at);
        if(beats.includes(source+1))row.add(at+Math.min(1,width-1));
        if(beats.includes(source+2)){
          row.add(at+Math.min(2,width-1));
          if(width>=5 && beats.includes(source))row.add(at+4);
        }
        if(beats.includes(source+3))row.add(at+width-1);
      });
      at+=width;
    }
    // A short group can otherwise miss every attack in a syncopated preset.
    if(!result.some(row=>row.has(start)))result[0].add(start);
  }
  return result.map(row=>[...row]);
}

// Original practice patterns use the selected grouping, including its long
// and short pulses. The last pickup always belongs to the current bar.
function groupedFigure(kind) {
  return meter=>{
    const starts=groupSteps(meter), length=barSteps(meter), hits=[[],[],[],[]];
    const mark=(lane,at)=>hits[lane].push(at);
    for(const [i,at] of starts.entries()){
      const end=starts[i+1]??length;
      if(kind==='waltz'){
        mark(i%3===0?0:1,at);
        mark(2,at);
        if(i%3===2 && end-at>=4)mark(3,end-2);
      }else if(kind==='compound'){
        mark(i%2===0?0:1,at);
        for(let t=at;t<end;t+=2)mark(2,t);
        if(i===starts.length-1 && end-at>=4)mark(3,end-2);
      }else{
        // Bass and rim articulate the beginning of a group. In a five
        // beat jazz bar both 3+2 and 2+3 get a ride pickup before the split.
        const jazz=kind==='oddJazz';
        mark(jazz || i%2===0?0:1,at);
        for(let t=at;t<end;t+=jazz?4:2)mark(2,t);
        if(end-at>=4){
          if(jazz)mark(1,end-4);
          mark(3,end-2);
        }
      }
    }
    return hits;
  };
}

// Hand has its own voice catalog. Pocket and Gamepad share a larger catalog,
// where two distinct local hits can share a single GM fallback.
export function drumPatternTools({lanes,grooves,voices,sharedMidi=false}) {
  grooves={...grooves,
    aksak:{name:['Grouped percussion','Aksak vurmalılar'],voices:['lowTom','rim','hat','highTom'],figure:groupedFigure('aksak')},
    waltz:{name:['Waltz','Vals'],voices:['kick','rim','hat','ride'],figure:groupedFigure('waltz')},
    compound:{name:['Compound ballad','Bileşik balad'],voices:['kick','snare','hat','openHat'],figure:groupedFigure('compound')},
    oddJazz:{name:['Jazz in groups','Gruplu caz'],voices:['kick','snare','ride','hat'],figure:groupedFigure('oddJazz')},
  };
  const validStyle=id=>typeof id==='string' && Object.hasOwn(grooves,id);
  const validVoice=id=>typeof id==='string' && Object.hasOwn(voices,id);
  function patternData(raw,groove,meter,beats=grooveBeats(groove,meter)){
    const rows={},sounds={};
    const length=barSteps(meter);
    lanes.forEach((lane,index)=>{
      const row=raw?.rows?.[lane];
      rows[lane]=Array.from({length},(_,step)=>Array.isArray(row)?row[step]===true:beats[index].includes(step));
      sounds[lane]=validVoice(raw?.sounds?.[lane])?raw.sounds[lane]:groove.voices[index];
    });
    return {rows,sounds};
  }

  // Each time signature remembers its own edits. Changing accent groups
  // within one signature keeps the player's custom hits in place.
  function storedGrooves(raw,meter){
    const out={};
    for(const [key,value] of Object.entries(raw??{})){
      const other=normalizeMeter(key);
      if(key===signature(meter)||signature(other)!==key)continue;
      const custom=value?.custom?patternData(value.custom,grooves.rock,other):null;
      if(validStyle(value?.style)||(value?.style==='custom'&&custom))out[key]={style:value.style,custom};
    }
    return out;
  }
  function normalizeDrumPattern(raw,defaultTrigger='notes'){
    const meter=normalizeMeter(raw?.meter);
    let style=validStyle(raw?.style)?raw.style:'rock';
    const groove=grooves[style];
    const beats=grooveBeats(groove,meter);
    const data=patternData(raw,groove,meter,beats);
    if(raw?.style==='custom'||lanes.some((lane,i)=>
        data.rows[lane].some((v,step)=>v!==beats[i].includes(step))||data.sounds[lane]!==groove.voices[i]))style='custom';
    const custom=style==='custom'?data:raw?.custom?patternData(raw.custom,grooves.rock,meter):null;
    const trigger=['continuous','notes'].includes(raw?.trigger)?raw.trigger:defaultTrigger;
    const saved=storedGrooves(raw?.meterGrooves,meter);
    return {...data,style,custom,trigger,latch:raw?.latch===true,enabled:raw?.enabled===true,
      ...(!isCommonTime(meter)?{meter}:{}),...(Object.keys(saved).length?{meterGrooves:saved}:{}),
      muted:Object.fromEntries(lanes.map(lane=>[lane,raw?.muted?.[lane]===true]))};
  }

  function withMeter(pattern,next){
    const state=normalizeDrumPattern(pattern);
    const from=normalizeMeter(state.meter),meter=normalizeMeter(next);
    const oldKey=signature(from),key=signature(meter);
    const saved=state.meterGrooves??{};
    if(oldKey!==key)saved[oldKey]={style:state.style,custom:state.custom};
    const {style,custom}=saved[key]??state;
    // A first visit with a custom groove preserves existing step numbers.
    // Long rows are archived before truncation. New steps stay silent.
    return normalizeDrumPattern({
      ...state,style,custom,meter,meterGrooves:saved,
      rows:style==='custom'?custom.rows:undefined,
      sounds:style==='custom'?custom.sounds:undefined,
    });
  }
  function chooseDrumStyle(pattern,id){
    const state=normalizeDrumPattern(pattern);
    if(id==='custom' && state.custom)return {...state,...state.custom,style:id};
    return validStyle(id)?{...state,...patternData(null,grooves[id],normalizeMeter(state.meter)),style:id}:state;
  }
  function drumsAtStep(pattern,step){
    if(!pattern?.enabled || !Number.isInteger(step) || step<0 || step>=barSteps(pattern.meter))return [];
    const velocity=groupSteps(pattern.meter).includes(step)?112:88;
    const hits=new Map();
    for(const lane of lanes)if(!pattern.muted?.[lane] && pattern.rows?.[lane]?.[step]){
      const id=validVoice(pattern.sounds?.[lane])?pattern.sounds[lane]:lane;
      hits.set(id,{id,note:voices[id][0],velocity});
    }
    if(sharedMidi){
      const sentNotes=new Set();
      for(const hit of hits.values()){
        if(sentNotes.has(hit.note))hit.sendMidi=false;
        sentNotes.add(hit.note);
      }
    }
    return [...hits.values()];
  }

  function mountDrumPattern(element, {pattern,lang='en',onChange=()=>{},soundLabel=(_,name)=>name}={}) {
    let state=normalizeDrumPattern(pattern), language=lang, current=-1;
    const el=tag=>document.createElement(tag);
    const enable=el('input'), caption=el('span'), label=el('label');
    enable.type='checkbox';label.className='drum-enable';label.append(enable,caption);
    const styleLabel=el('label'), styleTitle=el('span'), styles=el('select');
    styleLabel.className='groove-picker';styleLabel.append(styleTitle,styles);
    const grid=el('div');grid.className='drum-pattern-grid';
    grid.setAttribute('role','group');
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
      grid.append(tools,row);
      return {lane,index,voice,mute,muteTitle,cells:[],row};
    });
    function resizeGrid(){
      const length=barSteps(state.meter);
      if(rows[0].cells.length===length)return;
      grid.dataset.steps=String(length);
      current=-1;
      for(const track of rows){
        track.cells=Array.from({length},(_,step)=>{
          const cell=el('button');cell.type='button';cell.textContent=String(step+1);
          cell.addEventListener('click',()=>{
            const beats=state.rows[track.lane];
            beats[step]=!beats[step];commit(true);
          });
          return cell;
        });
        track.row.replaceChildren(...track.cells);
      }
    }
    function paint(){
      resizeGrid();
      const accents=groupSteps(state.meter);
      const tr=language==='tr', ix=tr?2:1;
      grid.setAttribute('aria-label',signature(normalizeMeter(state.meter))+' · '+grid.dataset.steps+(tr?' adım':' steps'));
      styleTitle.textContent=tr?'Davul tarzı':'Drum style';
      styles.replaceChildren(...Object.entries(grooves).map(([id,g])=>{
        const name=g.name[ix-1];
        return new Option(state.meter?name.replace(/ · (?:4\/4|8\/8|3\+3\+2|16 steps|16 adım)$/,' · '+signature(state.meter)):name,id);
      }));
      if(state.custom)styles.append(new Option(tr?'Özel desen':'Custom groove','custom'));
      styles.value=state.style;
      triggerTitle.textContent=tr?'Ritmi başlat':'Drum trigger';
      triggerSelect.replaceChildren(new Option(tr?'Nota veya akorla':'On note or chord','notes'),new Option(tr?'Sürekli çal':'Run continuously','continuous'));
      triggerSelect.value=state.trigger;
      latchLabel.hidden=state.trigger==='continuous';latch.checked=state.latch;
      latchTitle.textContent=tr?'Kilitle · son notayı bırakınca sürdür':'Latch · keep drums after release';
      caption.textContent=tr?'Davul sekansörü':'Drum sequencer';enable.checked=state.enabled;
      for(const {lane,index,voice,mute,muteTitle,cells,row} of rows){
        voice.replaceChildren(...Object.entries(voices).map(([id,v])=>new Option(soundLabel(id,v[ix]),id)));
        voice.value=state.sounds[lane];
        voice.setAttribute('aria-label',tr?'Davul sesi '+(index+1):'Drum voice '+(index+1));
        const name=voice.selectedOptions[0].textContent;mute.checked=state.muted[lane];muteTitle.textContent=tr?'Sustur':'Mute';
        mute.setAttribute('aria-label',muteTitle.textContent+' · '+name+' · '+(index+1));
        row.classList.toggle('drum-muted',mute.checked);
        cells.forEach((button,i)=>{
          button.setAttribute('aria-label',name+(tr?', adım ':', step ')+(i+1));
          button.setAttribute('aria-pressed',String(state.rows[lane][i]));
          button.classList.toggle('drum-accent',accents.includes(i));
          if(accents.includes(i))button.setAttribute('aria-description',tr?'Grup vurgusu':'Group accent');
          else button.removeAttribute('aria-description');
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
  function normalizeParts(raw, patterns, slot=0, defaultTrigger='notes') {
    return {
      source:Number.isInteger(raw?.source) && raw.source>=0 && raw.source<4 ? raw.source : slot,
      dry:raw?.dry !== false,
      arp:patterns.synth.includes(raw?.arp) ? raw.arp : 'off',
      bass:patterns.bass.includes(raw?.bass) ? raw.bass : 'off',
      drums:normalizeDrumPattern(raw?.drums,defaultTrigger),
    };
  }
  function mountPartControls(element,{value,patterns,lang,players,onChange,soundLabel}) {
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
    const editor=mountDrumPattern(drums,{lang,pattern:config.drums,soundLabel,onChange:drums=>save({drums})});
    return {
      step:editor.step,
      set(next,nextLang){
        config={...config,drums:normalizeDrumPattern(next)};
        editor.set(config.drums,nextLang);
      },
    };
  }

  const drumStyleLabel=(id,lang='en')=>validStyle(id)?grooves[id].name[lang==='tr'?1:0]:'';
  return {normalizeDrumPattern,withMeter,chooseDrumStyle,drumStyleLabel,drumsAtStep,mountDrumPattern,normalizeParts,mountPartControls};
}
