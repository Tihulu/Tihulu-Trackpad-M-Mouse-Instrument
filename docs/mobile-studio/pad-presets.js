// SPDX-License-Identifier: AGPL-3.0-or-later
import {getScale, groupLabel, scaleLabel} from '../shared/world-scales.js';
import {DRUM_NOTES} from './music.js';
import {drumStyleLabel} from './drum-pattern.mjs';
import {songRhythm} from '../camera/song-rhythm.mjs';
import {mountSongKey, songKeyCaption} from '../camera/song-key-control.mjs';
import {isOriginalSongKey} from '../camera/song-key.mjs';
import {originalDrum, DRUM_KITS, SONG_REPERTOIRE, readPresets, songBank, songTempoLabel, validDrum, writePreset} from './pad-library.js';
import {matchesSongSearch} from '../shared/song-search.mjs';
import {mountSongImport, readImportedSongs} from '../shared/song-import.mjs';

const el = id => document.getElementById(id);
const options = (element, entries, preferred) => {
  element.replaceChildren(...entries.map(([id,label]) => new Option(label,id)));
  if (entries.some(([id])=>id===preferred)) element.value=preferred;
};
const asOptions = (values,label) => values.map(v=>[v,label(v)]);

export function makeDrumEditor({t, read, assign, getDrumLayout=()=>null}) {
  const dialog=el('drum-editor'), slot=el('drum-slot');
  function fields() {
    const index=Number(slot.value), drum=read()[index];
    el('drum-name').value=drum.name;el('drum-voice').value=drum.voice;el('drum-midi').value=drum.note;
  }
  function open(){
    el('drum-close').setAttribute('aria-label',t('close'));
    options(slot,read().map((d,i)=>[String(i),(i+1)+' · '+(d.name||t(d.voice))]));
    options(el('drum-voice'),asOptions(Object.keys(DRUM_NOTES),t));fields();dialog.showModal();
  }
  el('drum-edit').onclick=open;
  slot.onchange=fields;
  el('drum-form').onsubmit=event=>{
    event.preventDefault();
    const value=validDrum({voice:el('drum-voice').value,note:el('drum-midi').valueAsNumber,name:el('drum-name').value});
    if (value) {assign(Number(slot.value),{...value,custom:true});dialog.close();}
  };
  el('drum-reset').onclick=()=>{assign(Number(slot.value),originalDrum(getDrumLayout(),Number(slot.value)));dialog.close();};
  el('drum-close').onclick=()=>dialog.close();
  return open;
}

export function makePadLibrary({t, language, getGroup=()=>0, getGridSize=()=>4, getPart, getBank, getDrumTone, getDrumLayout=()=>null, loadBank, loaded, setLoaded}) {
  const dialog=el('pad-presets'), family=el('library-family'), tradition=el('library-tradition'), scale=el('library-scale'), item=el('library-item'), style=el('library-style');
  let part='chords', personal=[], factory=[];
  const songKey=mountSongKey(el('library-song-key'),{language,onChange:describeSelection});
  const songs=()=>[...SONG_REPERTOIRE,...readImportedSongs()];
  const traditionName = group => t(group)!==group ? t(group) : groupLabel(group,language());
  function current() {
    return (family.value==='mine'?personal:factory).find(r=>r.id===item.value);
  }
  function describe() {
    songKey.setSong(part==='chords' && family.value!=='mine'?current():null);
    describeSelection();
  }
  function describeSelection() {
    const row=songKey.song ?? current(), source=el('library-source');
    const rhythm=part==='chords' && family.value!=='mine' ? songRhythm(row) : null;
    el('library-load').disabled=!row;
    el('library-description').textContent=[row?.scaleId && songKeyCaption(row,language()),row?.meter,
      rhythm?.meter && !row?.meter?.includes('/') && rhythm.meter.numerator+'/'+rhythm.meter.denominator,
      row?.bpm && songTempoLabel(row,language()),drumStyleLabel(rhythm?.style,language()),
      row && (!songKey.song || isOriginalSongKey(row)) && (row.description?.[language()] || row.description?.en)].filter(Boolean).join(' · ');
    source.hidden=!row?.source?.url;
    if (row?.source?.url) {source.href=row.source.url;source.textContent=row.source.label;} else source.removeAttribute('href');
    const tempoSource=el('library-tempo-source');tempoSource.hidden=!row?.tempoSource?.url;
    if(row?.tempoSource?.url){tempoSource.href=row.tempoSource.url;tempoSource.textContent=t('tempoSource')+' · '+row.tempoSource.label;}
    else {tempoSource.removeAttribute('href');tempoSource.textContent='';}
  }
  function fillItems(preferred) {
    const personalView=family.value==='mine';
    const rows=(personalView?personal:factory.filter(song=>!scale.value || song.scaleId===scale.value))
      .filter(row=>matchesSongSearch(row,el('library-search').value));
    const pairs=rows.map(row=>[row.id,personalView?row.name:language()==='tr'?(row.titleTR||row.title):row.title]);
    options(item,[['',t(personalView&&!rows.length?'noPresets':'choosePreset')],...pairs],preferred);
    el('library-results').textContent=rows.length?rows.length+' '+t('results'):t('noMatches');
    describe();
  }
  function fillScales() {
    factory = family.value==='kits' ? DRUM_KITS : songs().filter(song=>family.value==='all' || (family.value==='imported'
      ? song.origin==='imported' : family.value==='world'
        ? ['turkish','world'].includes(song.category) && (!tradition.value || (song.country||song.tradition)===tradition.value)
        : song.category===family.value));
    if (family.value==='jazz' && style.value) {
      factory=factory.filter(song=>(song.style==='microtonal-jazz')===(style.value==='microJazz'));
    }
    const ids=[...new Set(factory.map(song=>song.scaleId).filter(Boolean))];
    el('library-scale-row').hidden=family.value==='mine'||ids.length<2;
    options(scale,[['',t('allScales')],...asOptions(ids,id=>scaleLabel(getScale(id),language()))]);
    fillItems();
  }
  function groupChanged() {
    const hasMicroJazz=family.value==='jazz' && SONG_REPERTOIRE.some(song=>song.category==='jazz' && song.style==='microtonal-jazz');
    el('library-style-row').hidden=!hasMicroJazz;
    options(style,[['',t('allJazz')],...asOptions(['jazzStandards','microJazz'],t)]);
    el('library-tradition-row').hidden=family.value!=='world';
    if (family.value==='world') {
      const groups=[...new Set(songs().filter(song=>['turkish','world'].includes(song.category)).map(song=>song.country||song.tradition))];
      options(tradition,[['',t('allTraditions')],...asOptions(groups,traditionName)]);
    }
    fillScales();
  }
  function open(partToOpen=getPart(),familyToOpen) {
    importer.refresh();
    el('library-close').setAttribute('aria-label',t('close'));
    part=partToOpen;
    if (part!=='chords' && part!=='drums') return;
    try {personal=readPresets(localStorage,part);} catch {personal=[];}
    options(family,asOptions(part==='drums'?['mine','kits']:['all','mine','imported','world','jazz','popular','experimental'],t),
      familyToOpen ?? (personal.length?'mine':part==='drums'?'kits':'all'));
    el('library-search').value='';el('library-import').hidden=part!=='chords';
    el('library-family-row').hidden=false;
    groupChanged();
    const active=loaded(part);
    if (family.value==='mine' && active?.id && personal.some(r=>r.id===active.id)) fillItems(active.id);
    el('library-name').value=active?.name ?? '';
    el('library-update').hidden=!personal.some(r=>r.id===active?.id);
    el('library-status').textContent='';
    dialog.showModal();
  }
  el('open-pad-library').onclick=()=>open();
  el('library-search').oninput=()=>fillItems();
  const importer=mountSongImport(el('library-import'),{language,onImported(song){
    part='chords';family.value='imported';el('library-search').value='';groupChanged();fillItems(song.id);
  }});
  window.addEventListener('tihulu-song-import-changed',()=>{
    if(!dialog.open || part!=='chords')return;
    const selected=item.value,selectedScale=scale.value;fillScales();scale.value=selectedScale;fillItems(selected);
  });
  family.onchange=groupChanged;tradition.onchange=style.onchange=fillScales;scale.onchange=()=>fillItems();item.onchange=describe;
  el('library-load').onclick=()=>{
    const row=songKey.song ?? current();if(!row)return;
    const mine=family.value==='mine';
    const song=!mine && part==='chords';
    loadBank(part,song?songBank(row,getGroup(),getGridSize()):row.bank,{id:mine?row.id:'',name:mine?row.name:language()==='tr'?(row.titleTR||row.title):row.title},song?row.bpm:undefined,row.kit,mine?row.drumLayout:row.id);
    dialog.close();
  };
  function saveBank(id) {
    const name=el('library-name').value.trim();
    if(!name){el('library-name').focus();return;}
    try {
      const activeId=writePreset(localStorage,part,name,getBank(part),id,getDrumTone(),getDrumLayout());
      setLoaded(part,{id:activeId,name});
      personal=readPresets(localStorage,part);
      family.value='mine';groupChanged();fillItems(activeId);
      el('library-update').hidden=false;el('library-status').textContent=t('savedBank');
    } catch {el('library-status').textContent=t('storageError');}
  }
  el('library-save-form').onsubmit=e=>{e.preventDefault();saveBank();};
  el('library-update').onclick=()=>{if(loaded(part)?.id)saveBank(loaded(part).id);};
  el('library-close').onclick=()=>dialog.close();
  return open;
}
