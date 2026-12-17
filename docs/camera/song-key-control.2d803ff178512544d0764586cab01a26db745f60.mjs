// SPDX-License-Identifier: AGPL-3.0-or-later
import {studioScales} from './scale-catalog.2d803ff178512544d0764586cab01a26db745f60.mjs';
import {adaptSongKey, normalizeSongKey, songKeySource} from './song-key.2d803ff178512544d0764586cab01a26db745f60.mjs';

const pitchNames=['C','C♯ / D♭','D','E♭ / D♯','E','F','F♯ / G♭','G','A♭ / G♯','A','B♭ / A♯','B'];
const shortNames=['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'];
const pc=value=>((value%12)+12)%12;
const trScales={'Major':'Majör','Natural Minor':'Doğal minör','Harmonic Minor':'Armonik minör',
  'Melodic Minor (ascending)':'Melodik minör (çıkıcı)','Major Pentatonic':'Majör pentatonik',
  'Minor Pentatonic':'Minör pentatonik','Dorian':'Doryen','Phrygian':'Frigyen','Lydian':'Lidyen',
  'Mixolydian':'Miksolidyen','Locrian':'Lokriyen'};
const deScales={'Major':'Dur','Natural Minor':'Natürliches Moll','Harmonic Minor':'Harmonisches Moll',
  'Major Pentatonic':'Dur-Pentatonik','Minor Pentatonic':'Moll-Pentatonik'};
const scaleName=(id,language)=>{
  const label=studioScales[id]?.label||id;
  return (language==='tr'?trScales:language==='de'?deScales:{})[label]||label;
};

export function songKeyCaption(song,language='en') {
  if(!song)return '';
  const original=songKeySource(song),key=normalizeSongKey(original,song.songKey),base=normalizeSongKey(original);
  const isOriginal=key.tonicMidi===base.tonicMidi&&key.scaleId===base.scaleId;
  return shortNames[pc(key.tonicMidi)]+' · '+scaleName(key.scaleId,language)+(isOriginal?' (OG)':'');
}

function installStyle() {
  if(document.getElementById('tihulu-song-key-style'))return;
  const style=document.createElement('style');style.id='tihulu-song-key-style';
  style.textContent=`.song-key-control{display:flex;flex-wrap:wrap;gap:.65rem;align-items:end;padding:.8rem;margin:.75rem 0;border:1px solid #8796ad55;border-radius:12px;min-width:0}.song-key-control[hidden]{display:none}.song-key-control label{display:flex;flex:1 1 9rem;flex-direction:column;gap:.35rem;min-width:0;font-size:.85rem}.song-key-control select{box-sizing:border-box;min-width:0;width:100%;max-width:100%;font:inherit;padding:.45rem}.song-key-control .song-key-scale{flex-basis:15rem}.song-key-control button{font:inherit;white-space:normal;min-height:2.4rem;padding:.45rem .65rem}.song-key-control output{display:block;flex-basis:100%;font-weight:650;font-size:.95rem;overflow-wrap:anywhere}.song-key-control p{flex-basis:100%;margin:0;font-size:.8rem;line-height:1.45;opacity:.8}`;
  document.head.append(style);
}

// Every new catalogue selection starts from its original arrangement. A host
// can explicitly restore a saved songKey without changing the catalogue data.
export function mountSongKey(element,{song=null,key,language=()=> 'en',onChange=()=>{}}={}) {
  installStyle();
  let canonical=null,selection=null,adapted=null,disposed=false;
  const root=document.createElement('section');root.className='song-key-control';
  const rootLabel=document.createElement('label'),rootText=document.createElement('span'),rootSelect=document.createElement('select');
  rootSelect.dataset.songKeyRoot='';rootLabel.append(rootText,rootSelect);
  const scaleLabel=document.createElement('label'),scaleText=document.createElement('span'),scaleSelect=document.createElement('select');
  scaleLabel.className='song-key-scale';scaleSelect.dataset.songKeyScale='';scaleLabel.append(scaleText,scaleSelect);
  const restore=document.createElement('button');restore.type='button';restore.dataset.songKeyOriginal='';
  const summary=document.createElement('output');summary.dataset.songKeyLabel='';summary.setAttribute('aria-live','polite');
  const hint=document.createElement('p');hint.dataset.songKeyHint='';
  root.append(summary,rootLabel,scaleLabel,restore,hint);element.append(root);
  const t=(en,tr,de)=>language()==='tr'?tr:language()==='de'?de:en;
  function render(){
    root.hidden=!canonical;
    if(!canonical)return;
    rootText.textContent=t('Root note','Kök nota','Grundton');
    scaleText.textContent=t('Scale','Gam','Tonleiter');
    rootSelect.setAttribute('aria-label',t('Song root note','Parçanın kök notası','Grundton des Stücks'));
    scaleSelect.setAttribute('aria-label',t('Song scale','Parçanın gamı','Tonleiter des Stücks'));
    rootSelect.replaceChildren(...pitchNames.map((name,index)=>new Option(name,String(index))));
    rootSelect.value=String(pc(selection.tonicMidi));
    const groups=new Map();
    for(const [id,scale] of Object.entries(studioScales)){
      if(!scale.steps?.length)continue;
      const group=scale.group||t('Scales','Gamlar','Tonleitern');
      if(!groups.has(group)){const optionGroup=document.createElement('optgroup');optionGroup.label=group;groups.set(group,optionGroup);}
      groups.get(group).append(new Option(scaleName(id,language()),id));
    }
    scaleSelect.replaceChildren(...groups.values());scaleSelect.value=selection.scaleId;
    summary.textContent=songKeyCaption(adapted,language());
    const base=normalizeSongKey(canonical);
    restore.textContent=t('Original','Orijinal','Original')+' · '+shortNames[pc(base.tonicMidi)]+' '+scaleName(base.scaleId,language())+' (OG)';
    restore.disabled=selection.tonicMidi===base.tonicMidi&&selection.scaleId===base.scaleId;
    hint.textContent=t('Changing the scale adapts the notes and chords to its degrees. Choose Original to restore the preset.',
      'Gam değişince notalar ve akorlar yeni gamın derecelerine uyarlanır. Orijinal seçeneği presetin ilk hâlini geri getirir.',
      'Ein Wechsel der Tonleiter passt Noten und Akkorde an ihre Stufen an. Original stellt das Preset wieder her.');
  }
  function choose(candidate){
    if(disposed||!canonical)return;
    selection=normalizeSongKey(canonical,candidate);adapted=adaptSongKey(canonical,selection);render();
    onChange({...selection},adapted);
  }
  rootSelect.addEventListener('change',()=>{
    const base=normalizeSongKey(canonical).tonicMidi;
    let delta=Number(rootSelect.value)-pc(base);
    if(delta>6)delta-=12;if(delta < -6)delta+=12;
    let tonicMidi=base+delta;
    if(tonicMidi<0)tonicMidi+=12;if(tonicMidi>127)tonicMidi-=12;
    choose({...selection,tonicMidi});
  });
  scaleSelect.addEventListener('change',()=>choose({...selection,scaleId:scaleSelect.value}));
  restore.addEventListener('click',()=>choose(undefined));
  function setSong(next,nextKey){
    canonical=next?songKeySource(next):null;
    selection=canonical?normalizeSongKey(canonical,nextKey??next.songKey):null;
    adapted=canonical?adaptSongKey(canonical,selection):null;render();
  }
  setSong(song,key);
  return {setSong,refresh:render,destroy(){disposed=true;root.remove();},
    get key(){return selection?{...selection}:null;},get song(){return adapted;}};
}
