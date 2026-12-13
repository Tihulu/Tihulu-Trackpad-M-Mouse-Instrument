// SPDX-License-Identifier: AGPL-3.0-or-later
import {chordVoicing} from './song-import-core.140ffb0b616d2f1ca8baefa5931373cd1bf7abb2.mjs';
import {performanceTimers} from './performance-timers.140ffb0b616d2f1ca8baefa5931373cd1bf7abb2.mjs';

// A set stores the pitches as played, in bass-first order. Pad numbers are
// optional hints for the lights, never pointers into a mutable instrument bank.
const limit=2048;
const text=(s,n=48)=>typeof s==='string'?s.trim().slice(0,n):'';
const validBeats=n=>Number.isFinite(n)&&n>=1/16&&n<=32;
const validNote=n=>Number.isFinite(n)&&n>=0&&n<=127;
const fmt=n=>String(Number(n.toFixed(4)));
export function setChord(c) {
  if(!Array.isArray(c?.notes)||!c.notes.length||c.notes.length>16||!c.notes.every(validNote))return null;
  const notes=[...new Set(c.notes)];
  const chord={label:text(c.label,96)||notes.map(fmt).join(' '),notes};
  if(Number.isInteger(c.index)&&c.index>=0&&c.index<128)chord.index=c.index;
  if(text(c.sound,100))chord.sound=text(c.sound,100);
  return chord;
}
export function parseSetChord(value){return parseSetEntry(value,true);}
export function parseSetNotes(value){return parseSetEntry(value,false);}
function parseSetEntry(value,allowChordSymbols){
  const [raw,named]=text(value,256).split(/\s*=\s*/);
  const source=named??raw;
  if(!source||!raw||value.split('=').length>2)return null;
  const tokens=source.split(/[\s,]+/);
  // G7 denotes a dominant seventh in chord mode and MIDI 103 in note mode.
  if(allowChordSymbols&&tokens.length===1&&source.length<=64){
    const shape=chordVoicing(source.replace(/(^|\/)[a-g]/g,s=>s.toUpperCase()));
    if(shape)return setChord({label:named?raw:shape.label,notes:shape.notes.map(n=>n.midi+n.cents/100)});
  }
  const pitches=tokens.map(token=>{
    if(/^\d{1,3}(?:\.\d+)?$/.test(token))return Number(token);
    const note=/^([a-g])([#♯b♭]?)(-1|[0-9])([+-]\d+(?:\.\d+)?[c¢]?)?$/i.exec(token);
    if(!note)return NaN;
    const semitone={C:0,D:2,E:4,F:5,G:7,A:9,B:11}[note[1].toUpperCase()];
    return (Number(note[3])+1)*12+semitone+(['#','♯'].includes(note[2])?1:note[2]?-1:0)
      +parseFloat(note[4]||'0')/100;
  });
  return setChord({label:raw,notes:pitches});
}

function empty(){return {sets:[{name:'',steps:[]}],active:0,queue:[],chain:false,loop:false,bpm:100,open:false};}
export function readCustomSets(raw){
  if(!raw)return empty();
  const data=JSON.parse(raw);
  if(data?.version!==1||!Array.isArray(data.sets)||!data.sets.length||data.sets.length>limit)throw Error('sets');
  let count=0;
  const sets=data.sets.map(s=>{
    if(!Array.isArray(s?.steps)||(count+=s.steps.length)>limit)throw Error('steps');
    return {name:text(s.name),steps:s.steps.map(step=>{
      const chord=setChord(step);
      if(!chord||!validBeats(step.beats))throw Error('chord');
      return {...chord,beats:step.beats};
    })};
  });
  const valid=i=>Number.isInteger(i)&&!!sets[i];
  const queue=Array.isArray(data.queue)?data.queue.slice(0,limit).filter(valid):[];
  return {sets,active:valid(data.active)?data.active:0,queue,chain:!!queue.length&&data.chain===true,
    loop:data.loop===true,bpm:Number.isFinite(data.bpm)&&data.bpm>=40&&data.bpm<=240?data.bpm:100,open:data.open===true};
}

// A single deadline follows the same background-capable clock as the song
// transport. A delayed callback must not trigger a burst of missed chords.
export function customTransport({bpm,onPlay,onRelease,position,finish,loop,scoreClock,timer=performanceTimers,now=()=>performance.now()}) {
  let pending=null,epoch=0,running=false,sounding=false;
  function release(continuing) {
    if(sounding){sounding=false;onRelease(continuing);}
  }
  function stop(){
    epoch++;
    scoreClock?.cancel();
    if(pending!==null)timer.clearTimeout(pending);
    pending=null;running=false;
    release(false);finish();
  }
  function play(sets,order,singleStep=null) {
    const list=order.filter(i=>sets[i]?.steps.length);
    if(!list.length||running)return;
    let turn=0,index=singleStep??0,due=now(),readSingle=false;
    const token=++epoch;
    running=true;
    function next(){
      if(singleStep!==null && readSingle)return null;
      readSingle=true;
      if(index===sets[list[turn]].steps.length){
        index=0;
        if(++turn===list.length){
          if(!loop())return null;
          turn=0;
        }
      }
      const at=turn, i=index++, step=sets[list[at]].steps[i];
      return {beats:step.beats,play(){
        release(true);
        if(token!==epoch)return;
        position(list[at],i,at);
        sounding=true;
        try {
          const result=onPlay(step);
          if(result?.catch)result.catch(()=>{if(token===epoch)stop();});
        } catch(error){stop();throw error;}
      }};
    }
    if(scoreClock){
      scoreClock.play(next,stop,()=>({
        steps:singleStep===null?list.flatMap(i=>sets[i].steps):[sets[list[0]].steps[singleStep]],
        startAt:0,loop:singleStep===null && loop(),single:singleStep!==null,
      }));
      return;
    }
    function tick(){
      if(token!==epoch)return;
      pending=null;
      const step=next();
      if(!step){stop();return;}
      step.play();
      if(token!==epoch)return;
      const ms=step.beats*60000/Math.max(20,Math.min(400,Number(bpm())||100)),time=now();
      due=(time-due>Math.min(100,ms*.4)?time:due)+ms;
      pending=timer.setTimeout(tick,Math.max(4,due-time));
    }
    tick();
  }
  return {play,stop,get playing(){return running;}};
}

export function mountCustomSets(host,{scope,language=()=> 'en',pads=()=>[],padLabel=i=>i+1,bpm,onPlay,onRelease,scoreClock}){
  const key='tihulu.customSets.v1:'+scope;
  let data,storageFailed=false,readFailed=false;
  try{data=readCustomSets(globalThis.localStorage.getItem(key));}
  catch{data=empty();readFailed=true;}
  const t=(en,tr,de)=>language()==='tr'?tr:language()==='de'?de||en:en;
  const root=document.createElement('section');
  root.className='custom-sets';
  const $=name=>root.querySelector('.cs-'+name);
  const current=()=>data.sets[data.active];
  const name=i=>data.sets[i].name||t('Set ','Set ','Set ')+(i+1);
  const total=()=>data.sets.reduce((n,s)=>n+s.steps.length,0);
  const steps=()=>current().steps;
  let editing=!steps().length,armed=false,selected=-1,disposed=false;
  let visible=data.open,beats=4,source='',symbol='',choices=[],confirmDelete=false,notesOnly=false;
  let cursor=-1,playingSet=-1,queueTurn=-1;
  function warning(){
    $('warning').textContent=storageFailed||readFailed?t('Session only. Local saving unavailable.','Yalnızca bu oturumda geçerli. Cihaza kaydedilemiyor.','Nur für diese Sitzung. Lokales Speichern nicht möglich.'):'';
  }
  function save(){
    if(!readFailed)try{
      globalThis.localStorage.setItem(key,JSON.stringify({version:1,...data}));
      storageFailed=false;
    }catch{storageFailed=true;}
    warning();
  }
  const transport=customTransport({bpm:bpm||(()=>data.bpm),loop:()=>data.loop,scoreClock,
    onPlay:c=>onPlay(c,api),onRelease,
    position(set,index,turn){
      const changed=playingSet!==set;
      playingSet=set;cursor=index;queueTurn=turn;
      if(changed)drawSteps();
      paint();
    },
    finish(){cursor=playingSet=queueTurn=-1;drawSteps();paint();}
  });
  function stop(){
    armed=false;
    transport.stop();
  }
  function pickSet(i,edit=false){
    stop();data.active=i;selected=-1;source='';symbol='';confirmDelete=false;
    editing=edit||!steps().length;save();refresh();
  }
  function open(){
    if(disposed)return;
    visible=true;data.open=true;save();refresh();
  }
  function attach(el){if(!disposed&&root.parentNode!==el)el.replaceChildren(root);}
  function destroy(){if(!disposed){stop();disposed=true;root.remove();}}
  function capture(c){
    if(!armed||disposed)return false;
    const chord=setChord(c);
    if(!chord)return false;
    return append(chord,true);
  }
  const api={stop,refresh,destroy,attach,open,capture,
    get playing(){return transport.playing;},get recording(){return armed;},
    get microtonal(){return data.sets.some(set=>set.steps.some(c=>c.notes.some(n=>!Number.isInteger(n))));}};
  function error(message){$('error').textContent=message;}
  function full(){error(t('Set limit reached.','Set sınırına ulaşıldı.','Limit erreicht.'));return false;}
  function append(chord,record=false){
    const last=steps().at(-1);
    const join=record&&last&&last.sound===chord.sound&&last.beats+beats<=32&&
      last.notes.length===chord.notes.length&&last.notes.every((n,i)=>n===chord.notes[i]);
    if(!join&&total()>=limit)return full();
    if(!record)stop();
    if(join)last.beats+=beats;
    else steps().push({...chord,beats});
    selected=-1;save();
    if(record&&source!=='keep'){
      // Keep the user's live capture controls and the pad grid in place.
      drawSteps();paint();$('tools').hidden=true;$('queue').disabled=data.queue.length>=limit;
    }else refresh();
    $('steps').scrollLeft=$('steps').scrollWidth;
    return true;
  }
  function drawSteps(){
    const box=$('steps');
    if(!box)return;
    box.replaceChildren();
    const set=data.sets[playingSet<0?data.active:playingSet];
    set.steps.forEach((c,i)=>{
      const b=document.createElement('button');b.type='button';b.className='cs-step';
      const label=document.createElement('span'),duration=document.createElement('small');
      label.textContent=c.label;duration.textContent=fmt(c.beats)+' '+t(c.beats===1?'beat':'beats','vuruş','Schläge');
      b.title=c.notes.map(fmt).join(' · ');b.append(label,duration);
      b.setAttribute('aria-pressed',String(!transport.playing&&selected===i));
      b.onclick=()=>{
        const id=playingSet<0?data.active:playingSet;
        if(!editing&&!armed){
          const toggle=playingSet===id&&cursor===i;
          stop();
          if(!toggle){transport.play(data.sets,[id],i);paint();}
          return;
        }
        const deselect=!transport.playing&&selected===i;
        stop();data.active=id;selected=deselect?-1:i;editing=true;
        beats=c.beats;source=deselect?'':'keep';symbol='';save();refresh();
      };
      box.append(b);
    });
    if(!set.steps.length)box.textContent=t('Add a chord or start recording and play.','Akor ekle veya kaydı başlatıp çal.','Akkord hinzufügen oder Aufnahme starten und spielen.');
  }
  function paint(){
    if(disposed||!$('play'))return;
    const running=transport.playing;
    root.dataset.playing=String(running);
    root.dataset.step=String(cursor);
    $('play').disabled=running||!(data.chain?data.queue.some(i=>data.sets[i].steps.length):steps().length);
    $('stop').disabled=!running&&!armed;
    $('record').setAttribute('aria-pressed',String(armed));
    $('record').textContent=armed?t('● Finish','● Bitir','● Fertig'):'● '+$('record').dataset.caption;
    $('arrange').setAttribute('aria-expanded',String(editing&&!running));
    $('editor').hidden=!editing||running;
    // Unlock may still be pending. Keep Stop available during this interval.
    const sounding=running&&playingSet>=0;
    const n=sounding?playingSet:data.active,s=data.sets[n];
    $('counter').textContent=s.steps.length?(sounding?(cursor+1)+' / ':'')+s.steps.length+' · '+fmt(s.steps.reduce((v,c)=>v+c.beats,0))+' '+t('beats','vuruş','Schläge'):'';
    $('status').textContent=sounding?name(n)+' · '+s.steps[cursor].label:armed?t('Recording','Kaydediliyor','Aufnahme'):!visible&&s.steps.length?name(n):'';
    $('stop').hidden=!visible&&!running;
    $('cue').hidden=!data.chain;
    $('cue').textContent=t('Set order','Set sırası','Reihenfolge')+' · '+data.queue.length+' ×';
    $('manual').hidden=editing||armed||running||!s.steps.length;
    for(const [i,b] of Array.from($('tabs').children).entries())b.setAttribute('aria-pressed',String(i===n));
    const active=$('steps').querySelector('[aria-current=true]');
    if(active)active.removeAttribute('aria-current');
    const next=$('steps').children[cursor];
    if(next){next.setAttribute('aria-current','true');reveal(next);}
    if(running)reveal($('tabs').children[n]);
    if($('chain'))$('chain').disabled=running||!data.queue.length;
    if($('sequence'))$('sequence').textContent=data.queue.map((v,i)=>i===queueTurn&&data.chain?'['+name(v)+']':name(v)).join(' → ');
  }
  function reveal(item){
    if(!item)return;
    const box=item.parentNode;
    if(item.offsetLeft<box.scrollLeft||item.offsetLeft+item.offsetWidth>box.scrollLeft+box.clientWidth)
      box.scrollLeft=item.offsetLeft-(box.clientWidth-item.offsetWidth)/2;
  }
  function refresh(){
    if(disposed)return;
    const piano=scope==='scale-piano';
    const record=piano?t('Record keys','Tuşları kaydet','Tasten aufnehmen'):scope==='hand'?t('Capture gestures','Akorları kaydet','Gesten aufnehmen'):t('Record pads','Padleri kaydet','Pads aufnehmen');
    const queueOpen=$('order')?.open||false;
    const scroll=$('steps')?.scrollLeft||0;
    root.innerHTML=`
      <div class="cs-header"><button type="button" class="cs-toggle" aria-expanded="${visible}">${t('My sets','Setlerim','Meine Sets')} <span>${visible?'−':'＋'}</span></button>
        <strong class="cs-status"></strong><span class="cs-counter"></span>
      </div>
      <div class="cs-body" ${visible?'':'hidden'}>
        <div class="cs-row"><div class="cs-tabs"></div>
          <button type="button" class="cs-cue" hidden title="${t('Play the selected set only','Yalnız seçili seti çal','Nur das gewählte Set spielen')}"></button>
          <button type="button" class="cs-new">＋ ${t('Set','Set','Set')}</button></div>
        <div class="cs-steps"></div>
        <div class="cs-manual cs-help" hidden>${t('Tap a chord to play its step.','Tek adım çalmak için akora dokun.','Akkord antippen, um den Schritt zu spielen.')}</div>
        <div class="cs-row cs-transport">
          <button type="button" class="cs-play">▷ ${t('Play','Çal','Spielen')}</button>
          <button type="button" class="cs-stop" aria-label="${t('Stop','Durdur','Stopp')}">■</button>
          <label><input type="checkbox" class="cs-loop">${t('Loop','Döngü','Loop')}</label>
          <button type="button" class="cs-record" data-caption="${record}"></button>
          <button type="button" class="cs-arrange">${t('Arrange','Sırala','Abfolge')}</button>
        </div>
        <div class="cs-editor">
          <div class="cs-row">
            <input class="cs-name" type="text" maxlength="48" aria-label="${t('Set name','Set adı','Setname')}">
            ${bpm?'':'<label>BPM <input class="cs-bpm" type="number" min="40" max="240" required></label>'}
            <button type="button" class="cs-copy">${t('Copy','Kopyala','Kopieren')}</button>
            <button type="button" class="cs-remove">${t('Delete set','Seti sil','Set löschen')}</button>
          </div>
          <div class="cs-row cs-ask" hidden>
            <span>${t('Delete this set and its steps?','Bu set ve adımları silinsin mi?','Dieses Set mit allen Schritten löschen?')}</span>
            <button type="button" class="cs-yes">${t('Delete','Sil','Löschen')}</button><button type="button" class="cs-no">${t('Cancel','Vazgeç','Abbrechen')}</button>
          </div>
          <div class="cs-row">
            <select class="cs-pad" aria-label="${piano?t('Scale chords','Dizi akorları','Tonleiterakkorde'):t('Chord pad','Akor padi','Akkordpad')}"></select>
            <label>${t('Beats','Vuruş','Schläge')}<input type="number" class="cs-beats" min="0.0625" max="32" step="any" required></label>
            <button type="button" class="cs-add">＋ ${t('Add','Ekle','Hinzufügen')}</button>
          </div>
          <div class="cs-entry" hidden>
            ${scope==='hand'?`<label>${t('Enter as','Giriş türü','Eingabeart')}
              <select class="cs-entry-mode">
                <option value="chord">${t('Chord symbol','Akor simgesi','Akkordsymbol')}</option>
                <option value="notes">${t('Notes','Notalar','Noten')}</option>
              </select></label>`:''}
            <input type="text" class="cs-symbol" aria-label="${t('Custom chord','Özel akor','Eigener Akkord')}" maxlength="256" placeholder="Dm7   ·   Am/E   ·   Dm = D3 A3 D4 F4">
            <span>${t('Enter a chord symbol, note names with octaves, or MIDI pitches.','Akor simgesi, oktavlı nota adları veya MIDI değerleri gir.','Akkordsymbol, Notennamen mit Oktave oder MIDI-Werte eingeben.')}</span>
          </div>
          <div class="cs-row cs-tools" hidden>
            <button type="button" class="cs-apply">${t('Apply','Uygula','Anwenden')}</button>
            <button type="button" class="cs-earlier" aria-label="${t('Move earlier','Öne al','Früher')}">←</button>
            <button type="button" class="cs-later" aria-label="${t('Move later','Sona al','Später')}">→</button>
            <button type="button" class="cs-delete">${t('Delete step','Adımı sil','Schritt löschen')}</button>
          </div>
          <details class="cs-order"><summary>${t('Set order','Set sırası','Reihenfolge')}</summary>
            <div class="cs-row">
              <label><input class="cs-chain" type="checkbox">${t('Play in order','Sırayla çal','Der Reihe nach')}</label>
              <button type="button" class="cs-queue">＋ ${t('Queue set','Sıraya ekle','Einreihen')}</button>
              <button type="button" class="cs-undo">${t('Remove last','Sonuncuyu çıkar','Letztes entfernen')}</button>
            </div><div class="cs-sequence"></div>
          </details>
          <div class="cs-help">${t('Select a step to edit it. Sets save automatically on this device.','Düzenlemek için bir adıma dokun. Setler bu cihazda otomatik kaydedilir.','Schritt zum Bearbeiten auswählen. Sets werden auf diesem Gerät gespeichert.')}</div>
        </div>
      </div>
      <div role="alert" class="cs-error"></div><div role="status" class="cs-warning"></div>`;
    $('toggle').onclick=()=>{
      if(!visible)return open();
      if(armed)stop();
      visible=false;data.open=false;save();refresh();
    };
    // Leave the stop button accessible even if the user folds the editor.
    if(!visible&&transport.playing)$('header').append($('stop'));
    const tabs=$('tabs');
    data.sets.forEach((s,i)=>{
      const b=document.createElement('button');
      b.type='button';b.className='cs-tab';b.textContent=name(i);b.onclick=()=>pickSet(i);
      tabs.append(b);
    });
    const addSet=copy=>{
      if(data.sets.length>=limit||total()+(copy?steps().length:0)>limit)return full();
      const s={name:'',steps:copy?steps().map(c=>({...c,notes:c.notes.slice()})):[]};
      data.sets.push(s);pickSet(data.sets.length-1,true);
    };
    $('new').onclick=()=>addSet(false);
    $('copy').onclick=()=>addSet(true);
    $('remove').onclick=()=>{confirmDelete=true;$('ask').hidden=false;};
    $('ask').hidden=!confirmDelete;
    $('no').onclick=()=>{confirmDelete=false;$('ask').hidden=true;};
    $('yes').onclick=()=>{
      if(!confirmDelete)return;
      stop();
      data.queue=data.queue.filter(i=>i!==data.active).map(i=>i>data.active?i-1:i);
      if(!data.queue.length)data.chain=false;
      data.sets.splice(data.active,1);
      if(!data.sets.length)data.sets=empty().sets;
      data.active=Math.min(data.active,data.sets.length-1);
      pickSet(data.active);
    };
    $('name').value=current().name;
    $('name').placeholder=t('Set name','Set adı','Setname')+' · '+(data.active+1);
    $('name').oninput=e=>{current().name=text(e.target.value);tabs.children[data.active].textContent=name(data.active);save();paint();};
    if(!bpm){
      $('bpm').value=data.bpm;
      $('bpm').onchange=e=>{if(e.target.checkValidity()){data.bpm=e.target.valueAsNumber;save();}else e.target.value=data.bpm;};
    }
    $('loop').checked=data.loop;
    $('loop').onchange=e=>{data.loop=e.target.checked;scoreClock?.setLoop?.(data.loop);save();};
    $('cue').onclick=()=>{stop();data.chain=false;save();refresh();};
    $('stop').onclick=stop;
    $('play').onclick=()=>{
      armed=false;confirmDelete=false;$('ask').hidden=true;
      transport.play(data.sets,data.chain?data.queue:[data.active]);paint();
    };
    $('record').onclick=()=>{
      const start=!armed;stop();armed=start;paint();
    };
    $('arrange').onclick=()=>{
      if(transport.playing){stop();editing=true;}
      else editing=!editing;
      if(!editing){selected=-1;if(source==='keep')source='';}
      refresh();
    };
    $('order').open=queueOpen;
    $('chain').checked=data.chain;
    $('chain').onchange=e=>{data.chain=e.target.checked;save();paint();};
    $('queue').disabled=!steps().length||data.queue.length>=limit;
    $('queue').onclick=()=>{data.queue.push(data.active);data.chain=true;save();refresh();};
    $('undo').disabled=!data.queue.length;
    $('undo').onclick=()=>{data.queue.pop();if(!data.queue.length)data.chain=false;save();refresh();};
    $('beats').value=beats;
    $('beats').oninput=e=>{if(validBeats(e.target.valueAsNumber))beats=e.target.valueAsNumber;};
    const picker=$('pad');
    choices=pads().map((item,i)=>setChord({...item,index:item?.index??i})).filter(Boolean);
    for(const [i,chord] of choices.entries())picker.add(new Option(padLabel(chord.index)+' · '+chord.label,String(i)));
    picker.add(new Option(scope==='hand'?t('Custom note or chord…','Özel nota veya akor…','Eigene Note oder Akkord…'):t('Custom chord…','Özel akor…','Eigener Akkord…'),'custom'));
    const picked=steps()[selected];
    if(picked)picker.add(new Option(t('Keep','Koru','Behalten')+' · '+picked.label,'keep'));
    if(source==='keep'&&!picked)source='';
    if(source!=='custom'&&source!=='keep'&&!choices[source])source=choices.length?'0':'custom';
    picker.value=source;
    $('entry').hidden=source!=='custom';
    picker.onchange=()=>{source=picker.value;$('entry').hidden=source!=='custom';error('');if(source==='custom')$('symbol').focus();};
    $('symbol').value=symbol;
    $('symbol').oninput=e=>{symbol=e.target.value;error('');};
    if(scope==='hand'){
      const mode=$('entry-mode'),input=$('symbol'),help=$('entry').querySelector('span');
      function describeEntry(){
        mode.value=notesOnly?'notes':'chord';
        input.setAttribute('aria-label',notesOnly?t('Notes','Notalar','Noten'):t('Custom chord','Özel akor','Eigener Akkord'));
        input.placeholder=notesOnly?'C4   ·   F#4+12.5c   ·   D3 A3 F4':'Dm7   ·   Am/E   ·   Dm = D3 A3 D4 F4';
        help.textContent=notesOnly?
          t('Enter one or more notes with octaves or MIDI numbers. G7 plays a single high G.',
            'Oktavlı nota adları veya MIDI numaraları gir. G7 tek bir tiz Sol çalar.',
            'Eine oder mehrere Noten mit Oktave oder MIDI-Nummern eingeben. G7 spielt ein einzelnes hohes G.'):
          t('G7 plays a dominant seventh chord. Choose Notes for a single pitch.',
            'G7 dominant yedili akorunu çalar. Tek ses için Notalar seçeneğini kullan.',
            'G7 spielt einen Dominantseptakkord. Für einen Einzelton „Noten“ wählen.');
      }
      mode.onchange=()=>{notesOnly=mode.value==='notes';describeEntry();error('');input.focus();};
      describeEntry();
    }
    function read(){
      if(!$('beats').reportValidity())return;
      const parse=notesOnly?parseSetNotes:parseSetChord;
      const c=source==='keep'?setChord(picked):source==='custom'?parse(symbol):choices[source];
      if(!c){error(t('Check the chord or pitches.','Akoru veya nota değerlerini kontrol et.','Akkord oder Tonhöhen prüfen.'));return;}
      return c;
    }
    $('add').onclick=()=>{
      const chord=read();if(!chord)return;
      if(append(chord)&&source==='custom'){$('symbol').select();}
    };
    $('symbol').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();$('add').click();}};
    $('tools').hidden=!picked;
    $('apply').onclick=()=>{
      const chord=read();if(!chord||!picked)return;
      stop();steps()[selected]={...chord,beats};source='keep';save();refresh();
    };
    $('delete').onclick=()=>{
      if(!picked)return;
      stop();steps().splice(selected,1);selected=-1;source='';save();refresh();
    };
    function move(by){
      const dest=selected+by;if(!picked||!steps()[dest])return;
      stop();steps().splice(selected,1);steps().splice(dest,0,picked);selected=dest;save();refresh();
    }
    $('earlier').disabled=selected<=0;$('later').disabled=selected>=steps().length-1;
    $('earlier').onclick=()=>move(-1);$('later').onclick=()=>move(1);
    drawSteps();paint();warning();
    $('steps').scrollLeft=scroll;reveal(tabs.children[data.active]);
    if(selected>=0)reveal($('steps').children[selected]);
  }
  attach(host);refresh();
  return api;
}
