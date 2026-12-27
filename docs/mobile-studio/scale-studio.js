// SPDX-License-Identifier: AGPL-3.0-or-later
import {WORLD_SCALES,getScale,groupLabel,scaleLabel} from '../shared/world-scales.js';
import {warmRange} from '../shared/studio-bank.mjs';
import {songRhythm} from '../camera/song-rhythm.mjs';
import {songProfile,trackpadSongs,songTitle,songEditKey} from './trackpad-songs.js';
import {mountSongKey,songKeyCaption} from '../camera/song-key-control.mjs';
import {normalizeSongSearch,matchesSongSearch} from '../shared/song-search.mjs';
import {bankKey,pitchName} from './pad-bank.js';
import {scaleFamily} from './pad-library.js';
import {COMMA_CENTS,degreeCents,cleanTuning,tuningError} from './scale-tuning.js';
import {icon} from './icons.js';

const fractional=scale=>scale.steps.some(step=>!Number.isInteger(step));
const rounded=value=>Number(value.toFixed(2));
const signed=value=>(rounded(value)>0?'+':'')+rounded(value)+'¢';
const catalog=WORLD_SCALES.map(scale=>({
  scale,family:scaleFamily(scale),micro:fractional(scale),
  search:normalizeSongSearch([scale.id,scale.label,scale.group,scaleLabel(scale,'tr'),groupLabel(scale.group,'tr')].join(' ')),
}));

function markup(t,trackpad){
  const comma=t('comma','koma');
  return `
  <header>
    <div class="scale-switch">
      <button id="scale-browse" autofocus>${icon('globe')} ${t('Find scale','Dizi bul')}</button>
      <button id="scale-songs" ${trackpad?'':'hidden'}>${icon('song')} ${t('Songs','Şarkılar')}</button>
      <button id="scale-edit">${icon('sliders')} ${t('Tune notes','İnce ayar')}</button>
    </div>
    <button id="scale-close" aria-label="${t('Close','Kapat')}">${icon('close',22)}</button>
  </header>
  <section id="scale-library">
    <input id="scale-search" type="search" autocomplete="off" spellcheck="false" placeholder="Rast, Uşşak, Hicaz…" aria-label="${t('Search scales','Dizi ara')}">
    <div class="scale-filters">
      <select id="scale-collection" aria-label="${t('Collection','Koleksiyon')}">
        <option value="world">${t('World','Dünya')}</option>
        <option value="all">${t('All scales','Tüm diziler')}</option>
        <option value="classical">${t('Classical','Klasik')}</option>
        <option value="jazz">${t('Jazz','Caz')}</option>
        <option value="experimental">${t('Experimental','Deneysel')}</option>
      </select>
      <select id="scale-region" aria-label="${t('Tradition','Gelenek')}"></select>
    </div>
    <div class="scale-between">
      <label><input id="scale-micro-only" type="checkbox"> ${t('Microtonal only','Yalnızca mikrotonal')}</label>
      <output id="scale-count"></output>
    </div>
    <div id="scale-results"></div>
  </section>
  <section id="trackpad-song-picker" hidden>
    <div class="scale-between"><input type="search" id="trackpad-song-search" autocomplete="off" spellcheck="false" placeholder="${t('Song, artist or scale…','Şarkı, sanatçı veya makam…')}" aria-label="${t('Search song presets','Şarkı presetlerinde ara')}">
      <output id="trackpad-song-count"></output>
    </div>
    <div class="scale-filters">
      <select id="trackpad-song-collection" aria-label="${t('Collection','Koleksiyon')}">
        <option value="all">${t('All presets','Tüm presetler')}</option>
        <option value="popular">${t('Rock / electronic','Rock / elektronik')}</option>
        <option value="turkish">${t('Turkish','Türk müziği')}</option>
        <option value="world">${t('World','Dünya')}</option>
        <option value="jazz">${t('Jazz','Caz')}</option>
        <option value="experimental">${t('Experimental','Deneysel')}</option>
        <option value="imported">${t('Imported','İçe aktarılanlar')}</option>
      </select>
      <label><input id="trackpad-song-micro" type="checkbox"> ${t('Microtonal','Mikrotonal')}</label>
    </div>
    <small>${t('When stopped, applying a song also sets its tempo and rhythm. Playing accompaniment keeps its timing.','Eşlik durmuşsa şarkıyı uyguladığında tempo ve ritim de ayarlanır. Çalan eşliğin zamanlaması korunur.')}</small>
    <div id="trackpad-song-results"></div>
  </section>
  <section id="scale-tuner">
    <div class="scale-between">
      <div><small id="tune-group"></small><h2 id="tune-name"></h2></div>
      <label>${t('Root','Kök')} <select id="tune-root"></select></label>
    </div>
    <div id="trackpad-song-key"></div>
    <div class="scale-between tune-hint">
      <span>${t('Tap a note to hear and edit it.','Dinlemek ve ayarlamak için notaya dokun.')}</span>
      <button id="tune-play"></button>
    </div>
    <div id="tune-degrees"></div>
    <div class="tune-inspector">
      <div class="scale-between">
        <div><strong id="tune-note"></strong> <small id="tune-original"></small></div>
        <button id="tune-listen">${icon('play',14)} ${t('Listen','Dinle')}</button>
      </div>
      <div class="tune-pitch">
        <input type="range" id="tune-slider" step="0.01" aria-label="${t('Fine tuning in cents','Sent ayarı')}">
        <button id="tune-sign" aria-label="${t('Reverse sign','İşareti değiştir')}">±</button>
        <label><input id="tune-cents" type="text" autocomplete="off" inputmode="decimal" aria-label="${t('Cents','Sent')}" maxlength="9">¢</label>
      </div>
      <div class="tune-adjust">
        <button id="tune-minus-comma">−1 ${comma}</button>
        <button id="tune-down">−1¢</button>
        <button id="tune-zero">0¢</button>
        <button id="tune-up">+1¢</button>
        <button id="tune-plus-comma">+1 ${comma}</button>
      </div>
      <div class="scale-between">
        <small>1 ${comma} ≈ ${t('22.64','22,64')}¢ · 53-EDO</small>
        <button id="tune-reset">${t('Restore note','Notayı sıfırla')}</button>
      </div>
    </div>
    <p id="tune-error" role="alert" hidden></p>
    <p id="tune-context"></p>
    <p id="tune-midi" hidden>${t('MIDI rounds notes. For exact pitches, enable Per-note MIDI tuning in the mixer.','MIDI notaları yuvarlıyor. Sentleri iletmek için mikserde “Nota başına MIDI akordu” ayarını aç.')}</p>
  </section>
  <footer>
    <button id="tune-reset-all">${t('Restore scale','Diziyi sıfırla')}</button>
    <button id="tune-cancel">${t('Cancel','Vazgeç')}</button>
    <button id="tune-apply">${t('Apply','Uygula')}</button>
  </footer>`;
}

export function mountScaleStudio({language,profile,preview,stopPreview,roundedMidi,apply}){
  const dialog=document.createElement('dialog');
  dialog.id='scale-studio';
  document.body.append(dialog);
  const el=id=>dialog.querySelector('#'+id);
  const t=(en,tr)=>language()==='tr'?tr:en;
  let part,prefs,scale,root,draft,rows,selected,timer,score,songs,songKeyControl;
  const drafts=new Map();
  const sameBank=()=>prefs.activeBank && !prefs.activeBank.songId && scale.id===prefs.scale && root===prefs.root;

  function refresh(target,visible){
    const host=document.getElementById(target+'-scale-tools');
    host.hidden=!visible;
    if(!visible)return;
    const source=profile(target),key=bankKey(getScale(source.scale),source.root);
    const edited=source.score?source.score.edited:Object.keys(source.activeBank?source.activeBank.tuning??{}:source.tunings[key]??{}).length ||
      Object.keys(source.extraCentsByScale?.[key]??{}).length;
    if(!host.children.length){
      for(const action of target==='trackpad'?['find','songs','tune']:['find','tune']){
        const button=document.createElement('button');
        button.type='button';
        button.id=action==='songs'?'trackpad-songs':target+'-'+action+'-scale';
        button.setAttribute('aria-haspopup','dialog');
        button.onclick=()=>open(target,action);
        host.append(button);
      }
    }
    host.firstElementChild.innerHTML=icon('globe')+(target==='trackpad'?t('World','Dünya'):t('World / scales','Dünya / Diziler'));
    if(target==='trackpad'){
      const picker=host.querySelector('#trackpad-songs');
      picker.innerHTML=icon('song')+t('Songs','Şarkılar');
      picker.classList.toggle('selected',!!source.score);
    }
    host.lastElementChild.innerHTML=icon('sliders')+t('Tune notes','İnce ayar')+(edited?' <b>¢</b>':'');
  }

  function reference(item){
    let base=60+root;
    if(part==='trackpad')base=12*(prefs.octave+1)+root;
    else if(item===scale && sameBank())base=prefs.activeBank.tonic;
    // Keep the entire audition within MIDI range even for multi-octave fragments.
    if(base<1)base+=12;
    const span=Math.max(12,Math.round(item.steps.at(-1)))+1;
    while(base+span>127)base-=12;
    return base;
  }
  function results(){
    stop();
    const family=el('scale-collection').value,group=el('scale-region');
    group.hidden=family!=='world';
    const words=normalizeSongSearch(el('scale-search').value).split(' ');
    const micro=el('scale-micro-only').checked;
    const filtered=catalog.filter(row=>(family==='all'||row.family===family) &&
      (group.hidden||!group.value||row.scale.group===group.value) &&
      (!micro||row.micro) && words.every(word=>row.search.includes(word)));
    el('scale-count').textContent=filtered.length+t(' scales',' dizi');
    const list=el('scale-results');
    list.replaceChildren(...filtered.map(({scale:item,micro})=>{
      const button=document.createElement('button'),label=document.createElement('span');
      const sub=document.createElement('small'),badge=document.createElement('b');
      label.textContent=scaleLabel(item,language());
      sub.textContent=groupLabel(item.group,language());
      badge.textContent=item.equalDivisions?item.equalDivisions+'-EDO':micro?t('Micro','Mikro'):'12-TET';
      badge.classList.toggle('micro',micro);
      label.append(sub);button.append(label,badge);
      button.dataset.scale=item.id;
      button.setAttribute('aria-pressed',String(item===scale));
      button.onclick=()=>{score=null;scale=item;view('tune');};
      const row=document.createElement('div'),audition=document.createElement('button');
      audition.className='scale-audition';
      audition.innerHTML=icon('play',16);
      audition.setAttribute('aria-label',t('Listen to ','Dinle · ')+scaleLabel(item,language()));
      audition.setAttribute('aria-pressed','false');
      audition.onclick=()=>{
        const wasPlaying=audition.getAttribute('aria-pressed')==='true';
        stop();
        if(wasPlaying)return;
        // The list always previews the unedited reference, at the selected root.
        const base=reference(item);
        const notes=item.steps.map(step=>({pitch:base+step}));
        if(item.octavePeriodic)notes.push({pitch:base+12});
        audition.setAttribute('aria-pressed','true');
        audition.innerHTML='■';
        run(notes);
      };
      row.append(button,audition);
      return row;
    }));
    if(!filtered.length)list.textContent=t('No matches. Try All scales or clear a filter.','Sonuç yok. Tüm dizileri seç veya bir filtreyi kaldır.');
    list.scrollTop=0;
  }

  function showSongs(){
    songs??=trackpadSongs();
    const term=el('trackpad-song-search').value,category=el('trackpad-song-collection').value;
    const micro=el('trackpad-song-micro').checked;
    const matches=songs.filter(song=>{
      const group=song.origin==='imported'?'imported':song.category;
      if((category!=='all'&&group!==category)||!matchesSongSearch(song,term))return false;
      if(!micro)return true;
      const info=songProfile(prefs,song);
      return fractional(info.scale)||Object.keys(info.originalCents).length>0;
    });
    const list=el('trackpad-song-results');
    el('trackpad-song-count').textContent=matches.length+t(' presets',' preset');
    list.replaceChildren(...matches.map(song=>{
      const button=document.createElement('button'),text=document.createElement('span');
      const detail=document.createElement('small'),badge=document.createElement('b');
      button.dataset.song=song.id;
      button.setAttribute('aria-pressed',String(score?.song.id===song.id));
      const info=songProfile(prefs,song);
      text.textContent=songTitle(song,language());
      const rhythm=songRhythm(song.trackpadBacking??song),meter=rhythm?.meter;
      detail.textContent=[songKeyCaption(song,language()),
        rhythm && rhythm.bpm+' BPM',meter && meter.numerator+'/'+meter.denominator].filter(Boolean).join(' · ');
      const extras=info.extraNotes.map(pc=>{
        const offset=info.extraCents[pc]??info.originalCents[pc]??0;
        return pitchName(pc,language())+(offset<0?'↓':offset>0?'↑':'');
      });
      badge.textContent=extras.length?'＋ '+extras.join(' '):'›';
      badge.classList.toggle('has-notes',!!extras.length);
      text.append(detail);button.append(text,badge);
      button.onclick=()=>{score=info;scale=info.scale;root=info.root;view('tune');};
      return button;
    }));
    if(!matches.length)list.textContent=category==='imported'&&!term
      ?t('Import songs in Chord pads → Pad presets.','Akor padleri → Pad presetleri bölümünden şarkı aktarabilirsin.')
      :t('No matching songs.','Eşleşen şarkı bulunamadı.');
    list.scrollTop=0;
  }

  function stop(){
    clearTimeout(timer);timer=null;
    stopPreview();
    if(!el('tune-play'))return;
    el('tune-play').innerHTML=icon('play',14)+t('Play scale','Diziyi çal');
    dialog.querySelector('.sounding')?.classList.remove('sounding');
    const playing=dialog.querySelector('.scale-audition[aria-pressed=true]');
    if(playing){
      playing.setAttribute('aria-pressed','false');
      playing.innerHTML=icon('play',16);
    }
  }
  function play(){
    if(timer){stop();return;}
    const tonic=rows.find(row=>row.kind==='degree' && row.index===0);
    const sequence=rows.map(row=>{
      let value=pitch(row);
      if(scale.octavePeriodic && row.kind==='extra'){
        if(value<pitch(tonic))value+=12;
        else if(value>=pitch(tonic)+12)value-=12;
      }
      return {pitch:value,button:row.button};
    });
    if(scale.octavePeriodic)sequence.push({pitch:pitch(tonic)+12,button:tonic.button});
    sequence.sort((a,b)=>a.pitch-b.pitch);
    el('tune-play').textContent=t('■ Stop','■ Durdur');
    run(sequence.filter((row,i)=>!i || row.pitch-sequence[i-1].pitch>1e-10));
  }
  function run(sequence){
    let next=0;
    function step(){
      if(!dialog.open || next>=sequence.length){stop();return;}
      dialog.querySelector('.sounding')?.classList.remove('sounding');
      const row=sequence[next++];
      row.button?.classList.add('sounding');
      preview(row.pitch,score?.sound??prefs.sound);
      timer=setTimeout(step,sequence.length>24?170:390);
    }
    step();
  }
  const cents=row=>draft[row.kind][row.index]??row.original;
  const pitch=row=>row.base+cents(row)/100;
  function listen(){
    stop();
    if(!el('tune-listen').disabled)preview(pitch(selected),score?.sound??prefs.sound);
  }

  function update(typing=false){
    const current=cents(selected),limit=selected.limit;
    el('tune-sign').disabled=!Number.isFinite(current)||!current;
    const error=tuningError(scale,draft.degree);
    const invalid=rows.find(row=>!Number.isFinite(cents(row))||Math.abs(cents(row))>row.limit);
    const warning=invalid?invalid.name+t(' · Enter a value within ±',' · İzin verilen aralık ±')+invalid.limit+'¢.':
      error?t('Keep the degrees in ascending order.','Dizi sesleri birbirini geçemez veya çakışamaz.'):'';
    el('tune-error').textContent=warning;
    el('tune-error').hidden=!warning;
    el('tune-apply').disabled=el('tune-play').disabled=!!warning;
    el('tune-listen').disabled=invalid===selected;
    el('tune-cents').setAttribute('aria-invalid',String(invalid?invalid===selected:!!warning));
    const slider=el('tune-slider');
    slider.min=-limit;slider.max=limit;
    slider.value=Number.isFinite(current)?rounded(current):0;
    if(!typing)el('tune-cents').value=Number.isFinite(current)?rounded(current):'';
    let changed=false;
    for(const row of rows){
      const value=cents(row);
      const edited=Object.hasOwn(draft[row.kind],row.index);
      changed ||= edited;
      row.button.setAttribute('aria-pressed',String(selected===row));
      row.button.classList.toggle('changed',edited);
      row.detail.textContent=Number.isFinite(value)?signed(value):'—';
      if(selected===row)el('tune-reset').disabled=!edited;
    }
    el('tune-reset-all').disabled=!changed;
    el('tune-note').textContent=selected.name;
    el('tune-original').textContent=t('Original ','Özgün ')+signed(selected.original);
  }
  function setCents(value,typing=false){
    stop();
    const edits=draft[selected.kind];
    if(value===selected.original || value===rounded(selected.original))delete edits[selected.index];
    else edits[selected.index]=value;
    update(typing);
  }

  function tune(){
    const key=score?'song:'+songEditKey(score.song):bankKey(scale,root);
    // Keep each audition separate. Apply saves only the displayed root and scale.
    if(!drafts.has(key))drafts.set(key,{
      degree:{...(score?.tuning??(sameBank()?prefs.activeBank.tuning:prefs.tunings[key]))},
      extra:{...(score?.extraCents??prefs.extraCentsByScale?.[key])},
    });
    draft=drafts.get(key);
    el('tune-name').textContent=score?songTitle(score.song,language()):scaleLabel(scale,language());
    el('tune-group').textContent=score?scaleLabel(scale,language()):groupLabel(scale.group,language());
    el('tune-apply').textContent=score?.sound?t('Use notes and voice','Notaları ve sesi aç')
      :score?t('Use notes','Notaları aç'):t('Apply','Uygula');
    el('tune-root').disabled=!!score;
    el('tune-root').closest('label').hidden=!!score;
    el('tune-root').value=root;
    songKeyControl.setSong(score?.song??null,score?.song.songKey);
    const grid=el('tune-degrees');
    grid.replaceChildren();
    const base=reference(scale);
    if(score?.sound)warmRange(null,score.sound,base);
    rows=scale.steps.map((step,index)=>({kind:'degree',index,base:base+Math.round(step),original:degreeCents(scale,index),limit:100}));
    for(const pc of score?.extraNotes??prefs.extrasByScale?.[key]??[]){
      rows.push({kind:'extra',index:pc,base:base+((pc-root+12)%12),original:score?.originalCents[pc]??0,limit:50});
    }
    rows.sort((a,b)=>a.base+a.original/100-b.base-b.original/100);
    for(const row of rows){
      const button=row.button=document.createElement('button');
      button.dataset[row.kind]=row.index;
      const extra=row.kind==='extra';
      row.name=pitchName(row.base,language(),row.base>=base+12);
      button.textContent=(extra?'+ ':'')+row.name;
      row.detail=document.createElement('small');
      button.append(row.detail);grid.append(button);
      button.onclick=()=>{selected=row;update();listen();};
    }
    selected=rows.find(row=>Object.hasOwn(draft[row.kind],row.index)) ??
      rows.find(row=>Math.abs(row.original)>.01) ?? rows[0];
    el('tune-context').textContent=score?.sound
      ? t('This preset is a Tihulu interpretation. Free play restores your previous notes and sound.','Bu preset bir Tihulu yorumudur. Serbest çalımda önceki notaların ve sesin geri gelir.')
      : score
      ? t('Tuning is saved for this song only. Free play keeps your previous notes.','İnce ayar bu şarkı için kaydedilir. Serbest çalımda önceki notaların korunur.')
      : part==='trackpad'
      ? t('Saved for this root and scale on Trackpad.','Trackpad’de bu kök ve dizi için kaydedilir.')
      : prefs.activeBank && !sameBank()
        ? t('Apply switches to scale pads. To edit a song chord, use Edit pads.','Uygula ile dizi padlerine geçersin. Şarkı akorunu Padleri düzenle ile değiştirebilirsin.')
        : t('Applies to scale pads. Custom notes keep their tuning.','Dizi padlerine uygulanır. Özel notalar akordunu korur.');
    el('tune-midi').hidden=!roundedMidi(part);
    update();
  }

  function view(tab){
    stop();
    const pick=tab==='songs',browse=tab==='find',edit=tab==='tune';
    el('scale-library').hidden=!browse;
    el('trackpad-song-picker').hidden=!pick;
    el('scale-tuner').hidden=el('tune-apply').hidden=el('tune-reset-all').hidden=!edit;
    el('scale-browse').setAttribute('aria-pressed',String(browse));
    el('scale-songs').setAttribute('aria-pressed',String(pick));
    el('scale-edit').setAttribute('aria-pressed',String(edit));
    if(pick)showSongs();
    else if(browse)results();
    else tune();
    el('scale-tuner').scrollTop=0;
    el('tune-degrees').scrollTop=0;
    if(dialog.open)el(pick?'scale-songs':browse?'scale-browse':'scale-edit').focus({preventScroll:true});
  }
  function open(target,tab){
    part=target;prefs=profile(part);
    scale=getScale(prefs.scale);root=prefs.root;score=prefs.score;songs=null;
    drafts.clear();
    dialog.setAttribute('aria-label',t('Scales and tuning','Diziler ve akort'));
    songKeyControl?.destroy();
    dialog.innerHTML=markup(t,part==='trackpad');
    songKeyControl=mountSongKey(el('trackpad-song-key'),{language,onChange(key,song){
      stop();score=songProfile(prefs,song);scale=score.scale;root=score.root;tune();
    }});
    el('trackpad-song-search').oninput=el('trackpad-song-collection').onchange=el('trackpad-song-micro').onchange=showSongs;
    el('tune-root').replaceChildren(...Array.from({length:12},(_,n)=>new Option(pitchName(n,language()),n)));
    const groups=new Set(catalog.filter(row=>row.family==='world').map(row=>row.scale.group));
    el('scale-region').replaceChildren(new Option(t('All traditions','Tüm gelenekler'),''),
      ...Array.from(groups,group=>new Option(groupLabel(group,language()),group)));
    el('scale-browse').onclick=()=>view('find');
    el('scale-songs').onclick=()=>view('songs');
    el('scale-edit').onclick=()=>view('tune');
    el('scale-search').oninput=results;
    el('scale-region').onchange=el('scale-collection').onchange=el('scale-micro-only').onchange=results;
    el('tune-root').onchange=event=>{stop();root=Number(event.target.value);tune();};
    el('tune-play').onclick=play;
    el('tune-listen').onclick=listen;
    el('tune-slider').oninput=event=>setCents(event.target.valueAsNumber);
    el('tune-slider').onchange=listen;
    el('tune-cents').oninput=event=>{
      const value=event.target.value.trim().replace(',','.').replace('−','-');
      setCents(/^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(value)?Number(value):NaN,true);
    };
    el('tune-cents').onkeydown=event=>{
      if(event.key==='Enter'){event.preventDefault();event.target.blur();listen();}
    };
    for(const [id,delta] of [['minus-comma',-COMMA_CENTS],['down',-1],['up',1],['plus-comma',COMMA_CENTS]]){
      el('tune-'+id).onclick=()=>{
        const value=cents(selected);
        setCents(Math.max(-selected.limit,Math.min(selected.limit,(Number.isFinite(value)?value:selected.original)+delta)));
        listen();
      };
    }
    el('tune-sign').onclick=()=>{setCents(-cents(selected));listen();};
    el('tune-zero').onclick=()=>{setCents(0);listen();};
    el('tune-reset').onclick=()=>{setCents(selected.original);listen();};
    el('tune-reset-all').onclick=()=>{stop();draft.degree={};draft.extra={};update();};
    el('tune-cancel').onclick=el('scale-close').onclick=()=>dialog.close();
    el('tune-apply').onclick=()=>{
      stop();
      dialog.close();
      apply(part,scale,root,cleanTuning(scale,draft.degree),draft.extra,score);
    };
    view(tab);
    dialog.showModal();
    if(tab!=='find')el(tab==='songs'?'scale-songs':'scale-edit').focus({preventScroll:true});
  }
  dialog.addEventListener('close',()=>{
    if(dialog.open)return;
    stop();drafts.clear();songs=null;
    el('trackpad-song-results')?.replaceChildren();
  });
  return {refresh,stop};
}
