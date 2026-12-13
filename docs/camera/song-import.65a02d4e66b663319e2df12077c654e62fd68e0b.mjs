// SPDX-License-Identifier: AGPL-3.0-or-later
import {WORLD_SCALES,getScale,scaleLabel,groupLabel} from './world-scales.65a02d4e66b663319e2df12077c654e62fd68e0b.js';
import {IMPORT_LIMITS,IMPORT_TEMPO,IMPORT_STORAGE_PREFIX,IMPORT_GITHUB_REPO,IMPORT_RESULTS_BASE,importRequestKey,safeSourceURL,parseSongText,parseSongHTML,keyPitchClass,pitchName,makeImportedSong,validateImportedSong} from './song-import-core.65a02d4e66b663319e2df12077c654e62fd68e0b.mjs';

const words={
  en:{open:'Import song',title:'Import chords and rhythm',intro:'Paste a public Ultimate Guitar or Akorlar song link, or paste your chord text. Review the result before saving.',url:'Song link',fetch:'Read link',text:'Chord text / ChordPro',parse:'Read text',textHint:'Paste chord lines or ChordPro. Optional fields: {title: …} {key: Am} {tempo: 90} {time: 4/4} {rhythm: …}.',close:'Close',name:'Song title',artist:'Artist / composer',sequence:'Chord sequence (editable)',bank:'Five-pad bank',scale:'Scale / makam',root:'Tonic',bpm:'BPM',meter:'Meter',rhythm:'Rhythm / strumming',transpose:'Transpose (semitones)',capo:'Capo (semitones)',tune:'Apply the selected scale’s microtonal pitches to matching notes',tuneHint:'A chord page does not determine the makam. Select and check the scale yourself. Notes outside that scale keep their original pitch.',save:'Save this bank',saveAll:'Save all banks',preview:'Pad preview',reading:'Reading the source…',ready:'Review the imported data. Saving adds a preset; use Load in the library to play it.',sourceTempo:'BPM is reported by the source; verify the recording/version.',practiceTempo:'No verified source BPM. This is an editable practice tempo.',noRhythm:'The source did not provide a rhythm or meter. You can enter them below.',saved:'Saved. Select the preset and use Load.',empty:'No chord symbols were found. Paste chord-only lines or ChordPro and try again.',badUrl:'Use a public HTTPS song link from ultimate-guitar.com or akorlar.com.',failed:'This page could not be read. The site may block automated access. Paste the chord text below to import it.',limited:'This bank contains five playable slots. All source chords stay in the saved sequence; longer songs are split into selectable banks.',offline:'Link import needs an internet connection. Text import works offline.',storage:'Could not save this preset. Allow local storage or remove older imported songs.',limit:'The imported-song limit is 128 banks. Remove an older import before adding more.',missing:'Enter a title and a whole-number BPM between 40 and 240 (the range shared by all studios).',unsupported:'Some entries are not supported chord symbols. Use chord names such as Am, G7, Dsus4 or Cmaj9.',manage:'Saved imports',remove:'Delete selected import',removed:'Imported bank deleted.',none:'No imported banks yet.'},
  tr:{open:'Şarkı içe aktar',title:'Akor ve ritim içe aktar',intro:'Ultimate Guitar veya Akorlar’dan herkese açık bir şarkı bağlantısı ya da akor metni ekle. Kaydetmeden önce sonucu kontrol et.',url:'Şarkı bağlantısı',fetch:'Bağlantıyı oku',text:'Akor metni / ChordPro',parse:'Metni oku',textHint:'Akor satırlarını veya ChordPro metnini yapıştır. İsteğe bağlı: {title: …} {key: Am} {tempo: 90} {time: 4/4} {rhythm: …}.',close:'Kapat',name:'Şarkı adı',artist:'Sanatçı / besteci',sequence:'Akor sırası (düzenlenebilir)',bank:'Beş padlik bölüm',scale:'Dizi / makam',root:'Karar sesi',bpm:'BPM',meter:'Ölçü',rhythm:'Ritim / vuruş',transpose:'Transpoze (yarım ses)',capo:'Kapo (yarım ses)',tune:'Eşleşen notalara seçilen dizinin mikrotonal perdelerini uygula',tuneHint:'Akor sayfası makamı tek başına belirlemez. Diziyi seçip kontrol et. Dizi dışındaki notalar kendi perdesini korur.',save:'Bu bölümü kaydet',saveAll:'Tüm bölümleri kaydet',preview:'Pad önizlemesi',reading:'Kaynak okunuyor…',ready:'Bilgileri kontrol et. Kaydetmek preset ekler; çalmak için kütüphanedeki Yükle düğmesini kullan.',sourceTempo:'BPM kaynakta belirtilmiş; kayıt ve düzenleme sürümünü kontrol et.',practiceTempo:'Doğrulanmış kaynak BPM’i yok. Bu, düzenlenebilir çalışma temposudur.',noRhythm:'Kaynakta ritim veya ölçü bulunamadı. Aşağıdan ekleyebilirsin.',saved:'Kaydedildi. Preseti seçip Yükle düğmesini kullan.',empty:'Akor adı bulunamadı. Akor satırlarını veya ChordPro metnini yapıştırıp tekrar dene.',badUrl:'ultimate-guitar.com veya akorlar.com’dan herkese açık bir HTTPS şarkı bağlantısı kullan.',failed:'Bu sayfa okunamadı. Site otomatik erişimi engelliyor olabilir. Akor metnini aşağıya yapıştırarak içe aktarabilirsin.',limited:'Her bölüm beş çalınabilir pad içerir. Kaynaktaki akor sırası kayıtta korunur; uzun şarkılar seçilebilir bölümlere ayrılır.',offline:'Bağlantıdan içe aktarma için internet gerekir. Metinden içe aktarma çevrimdışı çalışır.',storage:'Preset kaydedilemedi. Yerel depolamaya izin ver veya eski içe aktarılan parçalardan birini sil.',limit:'En fazla 128 bölüm saklanabilir. Yeni bölüm için eski bir içe aktarımı sil.',missing:'Şarkı adı ve 40–240 arasında tam sayı BPM gir. Tüm uygulamalar bu aralığı ortak kullanır.',unsupported:'Bazı girdiler desteklenen akor adları değil. Am, G7, Dsus4 veya Cmaj9 gibi akor adları kullan.',manage:'İçe aktarılan kayıtlar',remove:'Seçili içe aktarımı sil',removed:'İçe aktarılan bölüm silindi.',none:'Henüz içe aktarılmış bölüm yok.'}
};
Object.assign(words.en,{githubHelp:'For a new link, submit the GitHub request, then return and check the result. A GitHub account is required; outside contributors need maintainer approval. Only the public source link is submitted.',githubRequest:'Open GitHub request',checkResult:'Check result',reading:'Checking the GitHub result…',waiting:'A result is not ready yet. Submit the request on GitHub, then check again after its action completes.',failed:'The GitHub result could not be read. Try again, or paste the chord text below.',blocked:'The source could not be read automatically or no chords were found. Paste chord text below to continue.'});
Object.assign(words.tr,{githubHelp:'Yeni bağlantı için GitHub isteğini gönder, işlem bitince buradan sonucu kontrol et. GitHub hesabı gerekir; dış katkılarda proje yöneticisinin onayı beklenir. İstek yalnızca herkese açık kaynak bağlantısını içerir.',githubRequest:'GitHub isteği aç',checkResult:'Sonucu kontrol et',reading:'GitHub sonucu kontrol ediliyor…',waiting:'Sonuç henüz hazır değil. GitHub isteğini gönderip işlem tamamlandığında tekrar kontrol et.',failed:'GitHub sonucu okunamadı. Tekrar dene veya akor metnini aşağıya yapıştır.',blocked:'Kaynak otomatik okunamadı veya akor bulunamadı. Akor metnini aşağıya yapıştırarak devam edebilirsin.'});
function localStore() { try{return globalThis.localStorage;}catch{return null;} }
export function readImportedSongs(storage=localStore()) {
  if(!storage) return [];
  const songs=[];
  try {
    for(let i=0;i<storage.length;i++) {
      const key=storage.key(i); if(!key?.startsWith(IMPORT_STORAGE_PREFIX)) continue;
      try {const raw=storage.getItem(key);if(!raw||raw.length>200000)continue;const song=JSON.parse(raw);if(validateImportedSong(song)&&getScale(song.scaleId))songs.push({...song,scaleId:getScale(song.scaleId).id});} catch {}
      if(songs.length>=IMPORT_LIMITS.songs) break;
    }
  } catch {}
  return songs.sort((a,b)=>a.title.localeCompare(b.title));
}
export function saveImportedSong(song,storage=localStore(),{notify=true}={}) {
  if(!storage || !validateImportedSong(song) || !getScale(song.scaleId)) throw new Error('STORAGE');
  song={...song,scaleId:getScale(song.scaleId).id};
  const key=IMPORT_STORAGE_PREFIX+song.id;
  if(!storage.getItem(key)&&readImportedSongs(storage).length>=IMPORT_LIMITS.songs) throw new Error('LIMIT');
  storage.setItem(key,JSON.stringify(song));
  if(notify)globalThis.dispatchEvent?.(new CustomEvent('tihulu-song-import-changed',{detail:{id:song.id}}));
  return song;
}

export function mountSongImport(host,{language=()=> 'en',onImported=()=>{}}={}) {
  if(!host || typeof document==='undefined') return {open(){},refresh(){},destroy(){}};
  const lang=()=>typeof language==='function'?language():language;
  const t=key=>(words[lang()]??words.en)[key]??words.en[key]??key;
  const el=(tag,text,className)=>{const node=document.createElement(tag);if(text!==undefined)node.textContent=text;if(className)node.className=className;return node;};
  if(!document.querySelector('link[data-tihulu-song-import]')) {const link=el('link');link.rel='stylesheet';link.href=new URL('./song-import.65a02d4e66b663319e2df12077c654e62fd68e0b.css',import.meta.url).href;link.dataset.tihuluSongImport='';document.head.append(link);}
  const trigger=el('button',t('open'));trigger.type='button';trigger.dataset.songImportOpen='';host.append(trigger);
  let modal=null,controller=null,returnFocus=null;
  function close() {controller?.abort();controller=null;if(modal){modal.close?.();modal.remove();modal=null;}returnFocus?.focus?.();}
  function open() {
    if(modal) return;
    returnFocus=document.activeElement;
    const dialog=el('dialog',undefined,'song-import-dialog');modal=dialog;
    dialog.setAttribute('aria-label',t('title'));
    const content=el('div',undefined,'song-import-content'),header=el('header'),heading=el('h2',t('title')),dismiss=el('button',t('close'));
    dismiss.type='button';dismiss.addEventListener('click',close);header.append(heading,dismiss);content.append(header,el('p',t('intro'),'song-import-hint'));
    const fields={};
    const field=(key,type='text',parent=content)=>{const label=el('label',t(key));const input=el(type==='textarea'?'textarea':type==='select'?'select':'input');if(type!=='textarea'&&type!=='select')input.type=type;input.name=key;input.dataset.songImport=key;label.append(input);parent.append(label);fields[key]=input;return input;};
    const sourceRow=el('div',undefined,'song-import-source');content.append(sourceRow);
    const url=field('url','url',sourceRow);url.placeholder='https://akorlar.com/…';url.autocomplete='off';
    const fetchButton=el('button',t('fetch'));fetchButton.type='button';sourceRow.append(fetchButton);
    const requestPanel=el('div',undefined,'song-import-request');requestPanel.hidden=true;content.append(requestPanel);
    const requestLink=el('a',t('githubRequest'));requestLink.target='_blank';requestLink.rel='noopener noreferrer';requestLink.dataset.songImport='github-request';
    const checkResult=el('button',t('checkResult'));checkResult.type='button';requestPanel.append(el('p',t('githubHelp'),'song-import-hint'),requestLink,checkResult);
    const text=field('text','textarea');text.rows=4;text.maxLength=IMPORT_LIMITS.text;text.placeholder=t('textHint');
    const parseButton=el('button',t('parse'));parseButton.type='button';content.append(parseButton,el('p',t('offline'),'song-import-hint'));
    const status=el('p','','song-import-status');status.setAttribute('role','status');status.setAttribute('aria-live','polite');content.append(status);
    const preview=el('section');preview.hidden=true;content.append(preview);
    const grid=el('div',undefined,'song-import-grid');preview.append(grid);
    field('name','text',grid).maxLength=160;field('artist','text',grid).maxLength=120;
    const scale=field('scale','select',grid);
    // Preset indices are stable, so new scales can follow other traditions.
    const scaleGroups=new Map();
    for(const preset of WORLD_SCALES.filter(s=>s.octavePeriodic)) {
      let group=scaleGroups.get(preset.group);
      if(!group) {
        group=el('optgroup');
        group.label=groupLabel(preset.group,lang());
        group.dataset.group=preset.group;
        scaleGroups.set(preset.group,group);
        scale.append(group);
      }
      const option=el('option',scaleLabel(preset,lang()));
      option.value=preset.id;
      group.append(option);
    }
    const root=field('root','select',grid);for(let n=48;n<60;n++){const option=el('option',pitchName(n));option.value=String(n);root.append(option);}
    const bpm=field('bpm','number',grid);bpm.min=String(IMPORT_TEMPO.min);bpm.max=String(IMPORT_TEMPO.max);bpm.step=String(IMPORT_TEMPO.step);
    field('meter','text',grid).placeholder='4/4, 6/8, 9/8…';field('rhythm','text',grid).maxLength=240;
    const transpose=field('transpose','number',grid);transpose.min='-24';transpose.max='24';transpose.step='1';transpose.value='0';
    const capo=field('capo','number',grid);capo.min='0';capo.max='12';capo.step='1';capo.value='0';
    const sequence=field('sequence','textarea',preview);sequence.rows=3;sequence.maxLength=20000;
    const bank=field('bank','select',preview);
    const tuneLabel=el('label',undefined,'song-import-check'),tune=el('input');tune.type='checkbox';tune.dataset.songImport='tune';tuneLabel.append(tune,document.createTextNode(t('tune')));preview.append(tuneLabel,el('p',t('tuneHint'),'song-import-hint'));
    const tempoNote=el('p','','song-import-hint'),rhythmNote=el('p','','song-import-hint');preview.append(tempoNote,rhythmNote,el('p',t('limited'),'song-import-hint'),el('h3',t('preview')));
    const pads=el('ol',undefined,'song-import-pads');preview.append(pads);
    const actions=el('div',undefined,'song-import-actions'),save=el('button',t('save')),saveAll=el('button',t('saveAll'));save.type=saveAll.type='button';actions.append(save,saveAll);preview.append(actions);
    const manage=el('details',undefined,'song-import-manage');manage.append(el('summary',t('manage')));content.append(manage);
    const stored=el('select');stored.setAttribute('aria-label',t('manage'));const remove=el('button',t('remove'));remove.type='button';manage.append(stored,remove);
    const refreshStored=()=>{stored.replaceChildren();const songs=readImportedSongs();if(!songs.length){const option=el('option',t('none'));option.value='';stored.append(option);}for(const song of songs){const option=el('option',song.title);option.value=song.id;stored.append(option);}remove.disabled=!songs.length;};refreshStored();
    remove.addEventListener('click',()=>{if(!stored.value)return;try{localStore()?.removeItem(IMPORT_STORAGE_PREFIX+stored.value);globalThis.dispatchEvent?.(new CustomEvent('tihulu-song-import-changed',{detail:{deleted:true,id:stored.value}}));refreshStored();status.textContent=t('removed');}catch{status.textContent=t('storage');}});
    dialog.append(content);document.body.append(dialog);dialog.addEventListener('cancel',event=>{event.preventDefault();close();});dialog.addEventListener('click',event=>{if(event.target===dialog)close();});
    if(dialog.showModal)dialog.showModal();else dialog.setAttribute('open','');url.focus();
    let parsed=null, sourceTonic=0, sourceCapo=0;
    function cancelRead(){const pending=controller;controller=null;pending?.abort();fetchButton.disabled=false;checkResult.disabled=false;}
    url.addEventListener('input',()=>{cancelRead();requestPanel.hidden=true;});
    const current=()=>{
      const updated=parseSongText(sequence.value,{url:parsed?.url??'',title:fields.name.value,artist:fields.artist.value});
      if(!updated.sequence.length)throw new Error('NO_CHORDS');
      // The editable sequence must consist solely of recognized symbols.
      const rawTokens=sequence.value.replace(/[|\n\r]/g,' ').trim().split(/\s+/).filter(Boolean);
      if(rawTokens.length!==updated.sequence.length)throw new Error('UNSUPPORTED');
      return {...parsed,sequence:updated.sequence,uniqueChords:updated.uniqueChords};
    };
    const options=(bankIndex=Number(bank.value))=>({title:fields.name.value.trim(),artist:fields.artist.value,scaleId:scale.value,scale:getScale(scale.value),tonicMidi:Number(root.value),bpm:Number(bpm.value),meter:fields.meter.value,rhythm:fields.rhythm.value,transpose:Number(transpose.value),capo:Number(capo.value),bank:bankIndex,tune:tune.checked});
    function render() {
      if(!parsed)return;
      try {
        const data=current(),old=Number(bank.value)||0,count=Math.ceil(data.uniqueChords.length/5);
        bank.replaceChildren();for(let i=0;i<count;i++){const option=el('option',`${i+1}/${count} · ${data.uniqueChords.slice(i*5,i*5+5).join(' · ')}`);option.value=String(i);bank.append(option);}bank.value=String(Math.min(old,count-1));
        const song=makeImportedSong(data,options());pads.replaceChildren();for(const chord of song.chords){const row=el('li');row.append(el('strong',chord.label),el('span',chord.notes.map(n=>`${pitchName(n.midi)}${Math.floor(n.midi/12)-1}${Math.abs(n.cents)>.01?` ${n.cents>0?'+':''}${n.cents.toFixed(1)}¢`:''}`).join(' · ')));pads.append(row);}
        tempoNote.textContent=song.tempoKind==='source'?t('sourceTempo'):t('practiceTempo');rhythmNote.textContent=!(parsed.rhythm||parsed.meter)?t('noRhythm'):'';
        save.disabled=false;saveAll.disabled=false;saveAll.hidden=count<2;status.textContent=t('ready');
      }catch(error){save.disabled=true;saveAll.disabled=true;status.textContent=t(error.message==='UNSUPPORTED'?'unsupported':error.message==='NO_CHORDS'?'empty':'missing');}
    }
    function receive(data) {
      if(!data.sequence?.length)throw new Error('NO_CHORDS');
      parsed=data;fields.name.value=data.title;fields.artist.value=data.artist??'';sequence.value=data.sequence.join(' ');bpm.value=String(data.bpm??90);fields.meter.value=data.meter??'';fields.rhythm.value=data.rhythm??'';capo.value=String(data.capo??0);transpose.value='0';
      sourceCapo=data.capo??0;sourceTonic=keyPitchClass(data.key)??((keyPitchClass(data.sequence[0])??0)+sourceCapo)%12;root.value=String(48+sourceTonic);
      const modeHint=/m(?:inor)?$|major$/i.test(data.key)?data.key:data.sequence[0];scale.value=/m(?:inor)?$/i.test(modeHint)?'classical.Natural Minor':'classical.Major';tune.checked=false;preview.hidden=false;render();
    }
    parseButton.addEventListener('click',()=>{cancelRead();requestPanel.hidden=true;try{receive(/^\s*<(?:!doctype|html|div|pre)\b/i.test(text.value)?parseSongHTML(text.value,{url:url.value}):parseSongText(text.value,{url:url.value}));}catch(error){status.textContent=t(error.message==='NO_CHORDS'?'empty':'unsupported');}});
    async function readLink(){
      const source=safeSourceURL(url.value,{supportedOnly:true});if(!source){status.textContent=t('badUrl');return;}
      cancelRead();const pending=new AbortController();controller=pending;const timeout=setTimeout(()=>pending.abort(),18000);fetchButton.disabled=true;checkResult.disabled=true;status.textContent=t('reading');
      try {
        const key=await importRequestKey(source);if(controller!==pending||modal!==dialog)return;
        const requestURL=new URL(`https://github.com/${IMPORT_GITHUB_REPO}/issues/new`);
        requestURL.searchParams.set('title','[Song import] '+key.slice(0,12));
        requestURL.searchParams.set('body',`Tihulu song import request\n\nURL: ${source}\nKey: ${key}\n`);
        requestLink.href=requestURL.href;
        const response=await fetch(`${IMPORT_RESULTS_BASE}/${key}.json?check=${Date.now()}`,{credentials:'omit',cache:'no-store',signal:pending.signal});
        if(controller!==pending||modal!==dialog)return;
        if(response.status===404){requestPanel.hidden=false;status.textContent=t('waiting');return;}
        if(!response.ok)throw new Error('FETCH');
        const raw=await response.text();if(raw.length>250000)throw new Error('FETCH');
        const value=JSON.parse(raw);if(controller!==pending||modal!==dialog)return;
        if(value.key!==key||value.url!==source)throw new Error('FETCH');
        if(value.status!=='ready'){requestPanel.hidden=false;status.textContent=t('blocked');return;}
        const data=value.song;
        const checked=parseSongText((Array.isArray(data?.sequence)?data.sequence:[]).slice(0,IMPORT_LIMITS.sequence).join(' '),{url:source,title:String(data?.title??'Imported song').slice(0,160),artist:String(data?.artist??'').slice(0,120)});
        checked.bpm=Number.isFinite(data.bpm)&&data.bpm>=20&&data.bpm<=300?data.bpm:null;checked.key=String(data.key??'').slice(0,40);checked.capo=Number.isInteger(data.capo)&&data.capo>=0&&data.capo<=12?data.capo:0;checked.meter=String(data.meter??'').slice(0,80);checked.rhythm=String(data.rhythm??'').slice(0,240);requestPanel.hidden=true;receive(checked);
      }catch(error){if(modal===dialog&&controller===pending){requestPanel.hidden=!requestLink.href;status.textContent=t(error.message==='NO_CHORDS'?'empty':'failed');}}
      finally{clearTimeout(timeout);if(controller===pending){fetchButton.disabled=false;checkResult.disabled=false;controller=null;}}
    }
    fetchButton.addEventListener('click',readLink);checkResult.addEventListener('click',readLink);
    for(const input of Object.values(fields))if(!['url','text'].includes(input.name))input.addEventListener(input.tagName==='SELECT'?'change':'input',()=>{
      cancelRead();
      if(parsed && (input===transpose||input===capo))root.value=String(48+((sourceTonic+Number(transpose.value)+Number(capo.value)-sourceCapo)%12+12)%12);
      if(parsed && input===root){const expected=((sourceTonic+Number(transpose.value)+Number(capo.value)-sourceCapo)%12+12)%12;const delta=((Number(root.value)-48-expected+18)%12)-6;let next=Number(transpose.value)+delta;if(next>24)next-=12;if(next< -24)next+=12;transpose.value=String(next);}
      render();
    });tune.addEventListener('change',()=>{cancelRead();render();});
    function commit(all) {
      try {
        if(!fields.name.value.trim())throw new Error('INVALID_SONG');
        const data=current(),count=all?Math.ceil(data.uniqueChords.length/5):1;
        if(readImportedSongs().length+count>IMPORT_LIMITS.songs)throw new Error('LIMIT');
        const result=[];
        for(let i=0;i<count;i++)result.push(makeImportedSong(data,options(all?i:Number(bank.value))));
        // Roll back only this operation if storage fills midway through a bank set.
        const written=[];try{for(const song of result){saveImportedSong(song,localStore(),{notify:false});written.push(song.id);}}catch(error){for(const id of written)localStore()?.removeItem(IMPORT_STORAGE_PREFIX+id);globalThis.dispatchEvent?.(new CustomEvent('tihulu-song-import-changed',{detail:{deleted:true,ids:written}}));throw error;}
        globalThis.dispatchEvent?.(new CustomEvent('tihulu-song-import-changed',{detail:{ids:written}}));
        status.textContent=t('saved');refreshStored();onImported(result[0]);close();
      }catch(error){status.textContent=t(error.message==='LIMIT'?'limit':error.message==='INVALID_SONG'?'missing':'storage');}
    }
    save.addEventListener('click',()=>commit(false));saveAll.addEventListener('click',()=>commit(true));
  }
  trigger.addEventListener('click',open);
  return {open,refresh(){trigger.textContent=t('open');},destroy(){close();trigger.remove();}};
}
