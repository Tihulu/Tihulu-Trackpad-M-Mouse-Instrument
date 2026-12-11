// SPDX-License-Identifier: AGPL-3.0-or-later
import {performanceTimers} from './performance-timers.99b13c45041cd18f1176ae1427871b983fe142b2.mjs';
import {safeSourceURL} from './song-import-core.99b13c45041cd18f1176ae1427871b983fe142b2.mjs';
import {readOrder,pageChords,padSteps,stepLimit,arrangement} from './song-order.99b13c45041cd18f1176ae1427871b983fe142b2.mjs';
export {songPage, readOrder, legacyArrangement} from './song-order.99b13c45041cd18f1176ae1427871b983fe142b2.mjs';

// The host owns all sound, note-off and MIDI routing. This component owns only
// the ordered turns of the score and a single cancellable playback deadline.
export function mountSongSets(element, options) {
  const {song,size=5,scope,language=()=> 'en',bpm=()=>song.bpm,labels,scoreClock,
    onPage=()=>{},onRelease=()=>{},onPlay=()=>{}}=options;
  let plan=readOrder(song,size,scope,{retainLayout:options.retainLayout});
  let {rows,order,loop,follow}=plan;
  const pages=()=>Math.ceil(rows.length/size);
  const length=()=>Math.min(size,rows.length-page*size);
  const chords=()=>pageChords({...plan,rows},size,page);
  let page=Number.isInteger(options.page) && options.page>=0 && options.page<pages()?options.page:0;
  let turn=order.indexOf(page), cursor=-1, playing=false, sounding=false, timer=null, disposed=false;
  let deadline=0,epoch=0, editOpen=false, storageFull=false, activeEdit=0;
  const root=document.createElement('section');
  root.className='song-sets';
  const find=s=>root.querySelector(s);
  const t=(en,tr,de)=>language()==='tr'?tr:language()==='de'?de||en:en;
  const setName=i=>t('Set ','Set ','Set ')+(i+1);
  const allPages=()=>Array.from({length:pages()},(_,i)=>i);
  function keep() {
    try {
      if(plan.key) globalThis.localStorage?.setItem(plan.key,JSON.stringify({revision:3,legacyLayout:plan.legacyLayout,steps:rows,order,loop,follow}));
      storageFull=false;
    } catch {storageFull=true;}
  }
  function cancel() {
    epoch++;
    scoreClock?.cancel();
    if(timer!==null) performanceTimers.clearTimeout(timer);
    timer=null;
  }
  function release(){
    if(sounding){sounding=false;onRelease();}
  }
  function stop() {
    cancel();playing=false;cursor=-1;release();paint();
  }
  function jump(next,at=order.indexOf(next),force=false) {
    if(disposed || !Number.isInteger(next) || next<0 || next>=pages()) return;
    const changed=next!==page;
    turn=at;page=next;cursor=-1;activeEdit=0;
    if(changed||force) onPage(chords(),page);
    refresh();
  }
  function go(next,at) {
    if(disposed||!Number.isInteger(next)||next<0||next>=pages())return;
    const resume=playing;
    stop();jump(next,at);
    if(resume) play();
  }
  function advance() {
    const i=turn+1;
    if(i>=order.length&&!loop) return false;
    const next=i%order.length;
    jump(order[next],next);
    return true;
  }
  function duration(i) {
    const tempo=Math.max(20,Math.min(400,Number(bpm())||song.bpm||90));
    return 60000*rows[page*size+i][1]/tempo;
  }
  function attack(){
    const token=epoch;
    sounding=true;
    try { onPlay(cursor,chords()[cursor]); }
    catch(error){stop();throw error;}
    if(token===epoch && playing)paint();
  }
  function tick() {
    if(!playing||disposed)return;
    release();
    if(!playing)return;
    if(cursor+1>=length() && !advance()) {stop();return;}
    if(!playing)return;
    cursor++;
    const token=epoch;
    attack();
    if(token!==epoch || !playing)return;
    const ms=duration(cursor), now=performance.now();
    // Re-anchor after a suspended tab. Do not emit a burst of missed notes.
    deadline=(now-deadline>Math.min(ms*.4,100)?now:deadline)+ms;
    timer=performanceTimers.setTimeout(()=>{timer=null;if(token===epoch)tick();},Math.max(4,deadline-performance.now()));
  }
  function play(){
    if(disposed||playing)return;
    if(turn<0)jump(order[0],0);
    cancel();cursor=-1;playing=true;
    if (!scoreClock) {deadline=performance.now();tick();return;}
    // Reading the next duration has no visible or audible effect. A clock
    // waking late can skip old events without replaying them on the wire.
    let slot=turn, visibleTurn=turn, target=page, index=0;
    paint();
    scoreClock.play(()=>{
      // The current set can be moved in the queue while it is playing.
      if(turn!==visibleTurn)slot=visibleTurn=turn;
      if(index>=Math.min(size,rows.length-target*size)){
        if(++slot>=order.length){
          if(!loop)return null;
          slot=0;
        }
        target=order[slot];index=0;
      }
      const p=target, at=slot, i=index++;
      return {beats:rows[p*size+i][1],play(){
        release();
        if(!playing)return;
        if(page!==p || turn!==at)jump(p,at);
        if(!playing)return;
        visibleTurn=turn;
        cursor=i;attack();
      }};
    },stop,()=>{
      // Only a paired score transport requests this snapshot. Use the actual
      // queue, including repeated pages, without its filler pads. Starting
      // halfway through a song still loops back to the first queued page.
      const steps=[];
      let startAt=0;
      for(const [at,p] of order.entries()){
        if(at===turn)startAt=steps.length;
        for(let n=p*size;n<Math.min(rows.length,(p+1)*size);n++){
          if(steps.length>=stepLimit)return null;
          const [index,beats]=rows[n];
          steps.push({chord:plan.palette[index],index:n,beats});
        }
      }
      return {steps,startAt,loop};
    });
  }
  function hit(index) {
    if(disposed || !Number.isInteger(index)||index<0||index>=size)return;
    if(playing)stop();
    cancel();cursor=index;paint();
    if(follow && index===length()-1) {
      const token=epoch;
      timer=performanceTimers.setTimeout(()=>{
        timer=null;
        if(token===epoch && !disposed && !playing && follow && !advance()) {cursor=-1;paint();}
      },duration(index));
    }
  }
  function paint() {
    if(disposed||!find('.ss-position'))return;
    find('.ss-play').disabled=playing;
    find('.ss-stop').disabled=!playing && timer===null && cursor<0;
    root.dataset.page=String(page);
    root.dataset.playing=String(playing);
    root.dataset.step=String(cursor);
    const name=cursor<0?'':labels?.()?.[cursor] || chords()[cursor]?.label;
    const count=cursor>=0 && cursor<length()? (page*size+cursor+1)+' / '+rows.length:'';
    const single=cursor>=0 && chords()[cursor]?.notes.length===1;
    const cue=single && name?t('Note ','Nota ','Ton ')+name:name;
    find('.ss-position').textContent=[setName(page)+' / '+pages(),cue,count].filter(Boolean).join(' · ');
    const next=turn+1<order.length?order[turn+1]:loop?order[0]:undefined;
    find('.ss-upcoming').textContent=next===undefined?'':'→ '+setName(next);
    root.querySelectorAll('.ss-queue-item').forEach(button=>button.setAttribute('aria-current',String(+button.dataset.turn===turn)));
    const active=find('.ss-queue-item[aria-current=true]');
    if(active && editOpen) find('.ss-order').scrollLeft=active.offsetLeft-(find('.ss-order').clientWidth-active.offsetWidth)/2;
    root.querySelectorAll('.ss-chord').forEach(button=>button.setAttribute('aria-current',String(+button.dataset.step===cursor)));
  }
  function changeOrder(next,selected) {
    const same=order[turn]===next[selected];
    order=next;keep();
    // Adding repetitions or moving the current occurrence must not cut a chord.
    if(same){turn=selected;scoreClock?.orderChanged?.();refresh();return;}
    go(order[selected],selected);
  }
  function changedSteps(offset) {
    stop();
    const before=pages();
    rows=rows.slice();
    offset();
    order=order.filter(i=>i<pages());
    for(let i=before;i<pages() && order.length<stepLimit;i++)order.push(i);
    if(!order.length)order=allPages();
    keep();
    const pos=Math.min(page,pages()-1);
    jump(pos,order[turn]===pos?turn:order.indexOf(pos),true);
  }
  function button(text,cls,click,hint) {
    const b=document.createElement('button');b.type='button';b.className=cls;b.textContent=text;b.onclick=click;
    if(hint){b.title=hint;b.setAttribute('aria-label',hint);}
    return b;
  }
  function renderEditor() {
    const queue=find('.ss-order'), current=find('.ss-steps');
    const plus=find('.ss-enqueue'), add=find('.ss-add');
    const preview=chords();
    const names=labels?.()??[];
    // A click selects a particular occurrence, so A–B–A can resume from the second A.
    order.forEach((n,i)=>{
      const b=button(String(n+1),'ss-queue-item',()=>go(n,i),(i+1)+' · '+setName(n));
      b.dataset.turn=i;queue.append(b);
    });
    find('.ss-queue').onclick=()=>{
      if(order.length>=stepLimit)return;
      const n=+plus.value;
      const start=turn;
      changeOrder([...order,n],start<0?0:start);
      find('.ss-enqueue').value=String(n);
    };
    allPages().forEach(n=>plus.add(new Option(setName(n),n)));
    plus.value=page;
    function move(delta) {
      const next=order.slice(), to=turn+delta;
      if(turn<0||to<0||to>=order.length)return;
      [next[to],next[turn]]=[next[turn],next[to]];
      changeOrder(next,to);
    }
    find('.ss-back').onclick=()=>move(-1);find('.ss-forward').onclick=()=>move(1);
    find('.ss-back').disabled=turn<=0;find('.ss-forward').disabled=turn<0||turn===order.length-1;
    find('.ss-remove').disabled=order.length===1||turn<0;
    find('.ss-remove').onclick=()=>changeOrder(order.filter((_,i)=>i!==turn),Math.min(turn,order.length-2));
    find('.ss-queue').disabled=order.length>=stepLimit;
    find('.ss-full').onclick=()=>changeOrder(allPages(),page);
    find('.ss-only').onclick=()=>changeOrder([page],0);
    find('.ss-copy').disabled=pages()*size+length()>stepLimit || order.length===stepLimit;
    find('.ss-copy').onclick=()=>{
      const target=pages();
      const copy=rows.slice(page*size,page*size+length());
      changedSteps(()=>{
        const missing=target*size-rows.length;
        for(let i=0;i<missing;i++) rows.push(rows[i]);
        rows.push(...copy);
      });
      go(target);
    };
    const choices=find('.ss-symbol'), beats=find('.ss-beats');
    const noteName=c=>c.notes.length===1?t('Note ','Nota ','Ton ')+c.label:c.label;
    plan.palette.forEach((c,i)=>choices.add(new Option(noteName(c),i)));
    const selectStep=i=>{
      activeEdit=i;
      const pair=rows[page*size+i];
      choices.value=String(pair[0]);beats.value=String(pair[1]);
      current.querySelectorAll('button').forEach((b,k)=>b.setAttribute('aria-pressed',String(k===i)));
    };
    preview.slice(0,length()).forEach((chord,i)=>{
      const b=button((i+1)+' '+(names[i]||chord.label),'ss-chord',()=>selectStep(i));
      b.dataset.step=i;
      const beats=Number(rows[page*size+i][1].toFixed(3));
      b.title=noteName(chord)+' · '+beats+' '+t('beats','vuruş','Schläge');
      b.setAttribute('aria-label',(i+1)+' '+b.title);
      current.append(b);
    });
    selectStep(Math.min(activeEdit,length()-1));
    const readStep=()=>{
      if(!beats.reportValidity())return null;
      return [+choices.value,beats.valueAsNumber];
    };
    find('.ss-replace').onclick=()=>{
      const pair=readStep();if(pair)changedSteps(()=>{rows[page*size+activeEdit]=pair;});
    };
    add.onclick=()=>{
      const pair=readStep();if(!pair)return;
      const index=page*size+activeEdit+1;
      changedSteps(()=>rows.splice(index,0,pair));
      if(index>=page*size+size)go(page+1);
      else selectStep(index%size);
    };
    add.disabled=rows.length>=stepLimit;
    find('.ss-delete').disabled=rows.length<2;
    find('.ss-delete').onclick=()=>changedSteps(()=>rows.splice(page*size+activeEdit,1));
    find('.ss-reset').onclick=()=>{
      stop();
      if(plan.legacyLayout)plan={...arrangement(song),key:plan.key,legacyLayout:false};
      rows=plan.steps;order=allPages();loop=follow=false;keep();jump(0,0,true);
    };
  }
  function refresh() {
    if(disposed)return;
    // Only constant translations go into markup. Chords, titles, imports and
    // links always go through textContent, Option and validated https URLs.
    root.innerHTML=`
      <div class="ss-top"><strong class="ss-position" aria-live="off"></strong><span class="ss-upcoming"></span>
        <span class="ss-kind"></span>
        <a class="ss-source" target="_blank" rel="noopener noreferrer" hidden></a>
        <a class="ss-reference" target="_blank" rel="noopener noreferrer" hidden></a></div>
      <div class="ss-nav">
        <button type="button" class="ss-prev" aria-label="${t('Previous set','Önceki set','Vorheriges Set')}">‹</button>
        <div class="ss-sets"></div>
        <button type="button" class="ss-next" aria-label="${t('Next set','Sonraki set','Nächstes Set')}">›</button>
      </div>
      <div class="ss-transport">
        <button type="button" class="ss-play">▷ ${t('Play','Çal','Abspielen')}</button>
        <button type="button" class="ss-stop" aria-label="${t('Stop','Durdur','Stopp')}">■</button>
        <label><input type="checkbox" class="ss-loop"> ${t('Loop','Döngü','Loop')}</label>
        <details class="ss-edit"><summary>${t('Arrange','Sırala','Abfolge')}</summary></details>
      </div>
      <div class="ss-editor" hidden>
        <label><input type="checkbox" class="ss-follow"> ${t('Next set after playing the last pad','Son pad’i çalınca sonraki sete geç','Nach dem letzten Pad weiterschalten')}</label>
        <div class="ss-caption">${t('Set order','Set sırası','Reihenfolge')}</div>
        <div class="ss-order"></div>
        <div class="ss-bar"><select aria-label="${t('Set to queue','Sıraya eklenecek set','Set hinzufügen')}" class="ss-enqueue"></select>
          <button type="button" class="ss-queue">＋ ${t('Queue','Sıraya ekle','Einreihen')}</button>
          <button type="button" class="ss-back" aria-label="${t('Earlier','Öne al','Früher')}">←</button>
          <button type="button" class="ss-forward" aria-label="${t('Later','Sona al','Später')}">→</button>
          <button type="button" class="ss-remove">${t('Remove','Çıkar','Entfernen')}</button>
          <button type="button" class="ss-only">${t('This set only','Yalnız bu set','Nur dieses Set')}</button>
          <button type="button" class="ss-copy">${t('Copy set','Seti kopyala','Set kopieren')}</button>
          <button type="button" class="ss-full">${t('All sets','Tüm setler','Alle Sets')}</button>
        </div>
        <div class="ss-caption">${t('Edit a step','Adım düzenle','Schritt bearbeiten')}</div>
        <div class="ss-steps"></div>
        <div class="ss-bar">
          <select aria-label="${t('Chord','Akor','Akkord')}" class="ss-symbol"></select>
          <label class="ss-duration">${t('Beats','Vuruş','Schläge')} <input class="ss-beats" type="number" min="0.0625" max="32" step="any" required></label>
          <button type="button" class="ss-replace">${t('Apply','Uygula','Anwenden')}</button>
          <button type="button" class="ss-add">＋ ${t('Insert after','Ardına ekle','Danach einfügen')}</button>
          <button type="button" class="ss-delete">${t('Delete step','Adımı sil','Schritt löschen')}</button>
          <button type="button" class="ss-reset">${t('Reset order & steps','Sırayı ve adımları sıfırla','Abfolge zurücksetzen')}</button>
        </div>
        <p class="ss-note"></p>
      </div>`;
    const url=safeSourceURL(song.source?.url);
    if(url) {
      const a=find('.ss-source');
      a.hidden=false;a.href=song.origin==='imported'?url:song.source.url;
      a.title=song.source.label||new URL(url).hostname;
      a.textContent=(song.category==='popular'||song.origin==='imported'?t('Chords','Akorlar','Akkorde'):t('Source','Kaynak','Quelle'))+' ↗';
    }
    const reference=safeSourceURL(plan.reference);
    if(reference && plan.reference!==song.source?.url) {
      const a=find('.ss-reference');
      a.href=plan.reference;a.hidden=false;
      a.textContent=t('Changes ↗','Geçişler ↗','Wechsel ↗');
      a.title=new URL(reference).hostname;
    }
    find('.ss-kind').textContent=plan.kind!=='import' && !plan.timed
      ?t('Practice bank','Çalışma bankası','Übungsbank'):({
      import:t('Imported','İçe aktarılan','Import'),
      excerpt:t('Excerpt','Kesit','Ausschnitt'),
      phrase:t('Phrase','Cümle','Phrase'),
      cycle:t('Cycle','Döngü','Zyklus'),
      study:t('Study','Çalışma','Übung')
    })[plan.kind];
    const sets=find('.ss-sets');
    allPages().forEach(n=>{
      const b=button(setName(n),'ss-set',()=>go(n));
      b.dataset.page=n;b.setAttribute('aria-pressed',String(n===page));
      sets.append(b);
    });
    const selected=sets.children[page];
    if(selected)sets.scrollLeft=selected.offsetLeft-(sets.clientWidth-selected.offsetWidth)/2;
    find('.ss-prev').onclick=()=>go((page+pages()-1)%pages());
    find('.ss-next').onclick=()=>go((page+1)%pages());
    find('.ss-prev').disabled=find('.ss-next').disabled=pages()===1;
    find('.ss-loop').checked=loop;
    find('.ss-loop').onchange=e=>{loop=e.target.checked;scoreClock?.setLoop?.(loop);keep();paint();};
    find('.ss-follow').checked=follow;
    find('.ss-follow').onchange=e=>{follow=e.target.checked;if(!playing)cancel();keep();paint();};
    find('.ss-play').onclick=play;find('.ss-stop').onclick=stop;
    find('.ss-edit').open=editOpen;
    find('.ss-editor').hidden=!editOpen;
    find('.ss-edit').ontoggle=e=>{
      if(!root.contains(e.target))return;
      editOpen=e.target.open;find('.ss-editor').hidden=!editOpen;
    };
    find('.ss-note').textContent=[
      plan.kind==='import'?t('Imported chord order.','İçe aktarılan akor sırası.','Importierte Akkordfolge.'):
      !plan.timed?t('Five reference sounds. The source does not establish a timed performance sequence.','Beş referans sesi. Eserin zamanlaması ve geçiş sırası doğrulanamadı.','Fünf Referenztöne. Der zeitliche Ablauf ist nicht belegt.'):
      plan.legacyLayout?t('Saved arrangement. Reset the order to use the new factory version.','Kayıtlı düzenleme. Yeni hazır sürüme geçmek için sırayı sıfırla.','Gespeicherte Fassung. Setze die Abfolge für die neue Version zurück.'):
      song.id==='daft-punk-veridis-quo'?t('Play F and Am/E for two beats each.','F ve Am/E akorlarını ikişer vuruş çal.','Spiele F und Am/E je zwei Schläge.'):
      song.id==='radiohead-creep'?t('Each chord lasts two bars.','Her akor iki ölçü sürer.','Jeder Akkord dauert zwei Takte.'):
      plan.kind==='cycle'?t('Accompaniment cycle.','Eşlik döngüsü.','Begleitzyklus.'):
      plan.kind==='excerpt'?t('Short excerpt in the preset tuning.','Preset akorduyla kısa kesit.','Kurzer Ausschnitt in der gewählten Stimmung.'):
      t('Editable practice arrangement.','Düzenlenebilir çalışma eşliği.','Editierbare Übungsbegleitung.'),
      length()<size?t('Extra pads repeat the start and are skipped by Play.','Artan pad’ler baştan tekrar eder. Otomatik çalım bu pad’leri atlar.','Übrige Pads wiederholen den Anfang und werden übersprungen.'):'',
      storageFull?t('Session only. Storage full.','Depolama dolu. Bu oturumda geçerli.','Speicher voll. Nur für diese Sitzung.'):''
    ].filter(Boolean).join(' ');
    if(!plan.legacyLayout && plan.evidence && language()==='en')find('.ss-note').textContent+=' '+plan.evidence;
    renderEditor();paint();
  }
  function attach(host) {if(!disposed && root.parentNode!==host)host.replaceChildren(root);}
  function destroy(){if(disposed)return;stop();disposed=true;root.remove();}
  attach(element);refresh();
  return {go,hit,stop,play,destroy,refresh,attach,persist:keep,get legacyLayout(){return plan.legacyLayout;},get page(){return page;},get chords(){return chords();},
    get playing(){return playing;},get length(){return length();},get padSteps(){return padSteps({...plan,rows},size,page);},get steps(){return rows.slice(page*size,(page+1)*size);},get count(){return pages();}};
}
