// SPDX-License-Identifier: AGPL-3.0-or-later
import {panelControls,assignableCCs} from './panel-controls.7dbe2071dd3bbdc057786f08867303088d54d0d3.js';
import {instrumentFamilies} from './instrument-profiles.7dbe2071dd3bbdc057786f08867303088d54d0d3.js';
import {midiPanelMarkup} from './panel-template.7dbe2071dd3bbdc057786f08867303088d54d0d3.js';
import {panelGroups,MAX_PANEL_PRESETS,MAX_PRESET_FILE_BYTES,normalizePanelRange,normalizePanelPreset,
  parsePanelPresetFile,panelPresetFile,newPanelPresetID,mergePanelPresets} from './panel-presets.7dbe2071dd3bbdc057786f08867303088d54d0d3.js';
export {createMidiPanel} from './panel-template.7dbe2071dd3bbdc057786f08867303088d54d0d3.js';

const labels = {
  ...instrumentFamilies,
  follow:['Follow DAW instrument','DAW enstrümanını izle','DAW-Instrument folgen'],
  waiting:['Waiting for an instrument set. In Mixer, select a MIDI return input or choose the receiver’s set.',
    'Enstrüman seti bekleniyor. Mikserden MIDI dönüş girişini veya alıcının setini seç.',
    'Warte auf ein Instrument. Im Mixer den MIDI-Rückkanal oder das Empfänger-Set wählen.'],
  hostSource:['From host track name','DAW kanal adından','Aus dem DAW-Spurnamen'],
  programSource:['From MIDI program · General MIDI','MIDI programından · General MIDI','Aus MIDI-Programm · General MIDI'],
  manualSource:['Receiver’s selected set','Alıcının seçtiği set','Vom Empfänger gewähltes Set'],
  tapeGuide:['Built-in Mellotron controls create synthesized tape textures.','Dahili Mellotron kontrolleri sentezlenmiş bant dokuları üretir.','Die internen Mellotron-Regler erzeugen synthetische Bandklänge.'],
  pitchMode:['Pitch bend behaviour','Pitch bend davranışı','Pitchbend-Verhalten'],
  spring:['Spring · return to centre','Yaylı · merkeze dön','Feder · zur Mitte zurück'],
  keep:['Keep · stay on release','Bırakınca konumu koru','Position beim Loslassen halten'],
  lowest:['Lowest note','En düşük nota','Tiefste Note'],
  highest:['Highest note','En yüksek nota','Höchste Note'],
  resetRange:['Reset note range','Nota aralığını sıfırla','Notenbereich zurücksetzen'],
  automaticRange:['Default range','Varsayılan aralık','Standardbereich'],
  applyAll:['Apply to all instruments','Tüm enstrümanlara uygula','Auf alle Instrumente anwenden'],
  applyGuide:['Copy this panel’s controls, pitch behaviour and note range to every instrument.',
    'Bu panelin kontrollerini, pitch bend davranışını ve nota aralığını tüm enstrümanlara kopyala.',
    'Regler, Pitchbend-Verhalten und Notenbereich dieses Panels auf alle Instrumente übertragen.'],
  applyingAll:['Applying panel settings…','Panel ayarları uygulanıyor…','Panel-Einstellungen werden angewendet…'],
  appliedAll:['Panel settings applied','Panel ayarları uygulandı','Panel-Einstellungen angewendet'],
  applySkipped:['Unavailable controls or note ranges were skipped.','Kullanılamayan kontroller ve nota aralıkları atlandı.','Nicht verfügbare Regler oder Notenbereiche wurden übersprungen.'],
  applyCancelled:['Application cancelled after a routing change.','Yönlendirme değiştiği için uygulama iptal edildi.','Anwendung nach einer Routing-Änderung abgebrochen.'],
  invalidRange:['Lowest note must not exceed highest note.','En düşük nota, en yüksek notadan büyük olamaz.','Die tiefste Note darf nicht über der höchsten liegen.'],
  presets:['Panel presets','Panel presetleri','Panel-Presets'],
  preset:['Preset','Preset','Preset'],presetName:['Name','Ad','Name'],
  choosePreset:['Choose a preset','Preset seç','Preset wählen'],
  saveNew:['Save new','Yeni kaydet','Neu speichern'],loadPreset:['Load','Yükle','Laden'],
  updatePreset:['Update','Güncelle','Aktualisieren'],renamePreset:['Rename','Yeniden adlandır','Umbenennen'],
  deletePreset:['Delete','Sil','Löschen'],exportPresets:['Export','Dışa aktar','Exportieren'],
  importPresets:['Import','İçe aktar','Importieren'],
  presetGuide:['Save the selected instrument’s panel controls, pitch behaviour and note range. Loading applies them to the selected instrument; sustain is always released.',
    'Seçili enstrümanın panel kontrollerini, pitch bend davranışını ve nota aralığını kaydet. Yükleme seçili enstrümana uygulanır; sustain her zaman bırakılır.',
    'Regler, Pitchbend-Verhalten und Notenbereich des gewählten Instruments speichern. Laden wendet sie auf dieses Instrument an; Sustain wird stets gelöst.'],
  saved:['Preset saved','Preset kaydedildi','Preset gespeichert'],
  loaded:['Preset loaded','Preset yüklendi','Preset geladen'],
  updated:['Preset updated','Preset güncellendi','Preset aktualisiert'],
  renamed:['Preset renamed','Preset yeniden adlandırıldı','Preset umbenannt'],
  deleted:['Preset deleted','Preset silindi','Preset gelöscht'],
  imported:['Presets imported','Presetler içe aktarıldı','Presets importiert'],
  exported:['Preset export started','Preset dışa aktarımı başlatıldı','Preset-Export gestartet'],
  exportError:['Could not export the presets.','Presetler dışa aktarılamadı.','Die Presets konnten nicht exportiert werden.'],
  invalidName:['Enter a name of 1–64 characters.','1–64 karakterlik bir ad gir.','Einen Namen mit 1–64 Zeichen eingeben.'],
  duplicateName:['That name is already in use. Choose another name or update the selected preset.',
    'Bu ad kullanılıyor. Başka bir ad seç veya seçili preseti güncelle.',
    'Dieser Name ist bereits vergeben. Einen anderen Namen wählen oder das gewählte Preset aktualisieren.'],
  presetLimit:['The bank can hold 50 presets. Export or delete a preset first.',
    'Bankada en fazla 50 preset olabilir. Önce bir preseti dışa aktar veya sil.',
    'Die Bank kann 50 Presets speichern. Zuerst ein Preset exportieren oder löschen.'],
  invalidFile:['This is not a valid MIDI panel preset file.','Bu dosya geçerli bir MIDI panel preseti değil.','Dies ist keine gültige MIDI-Panel-Preset-Datei.'],
  storageError:['The browser could not save this preset. Export the bank to keep a copy.',
    'Tarayıcı bu preseti kaydedemedi. Bir kopyasını korumak için bankayı dışa aktar.',
    'Der Browser konnte dieses Preset nicht speichern. Die Bank exportieren, um eine Kopie zu behalten.'],
  unavailableControls:['Some controls are unavailable on this instrument.','Bazı kontroller bu enstrümanda kullanılamıyor.','Einige Regler sind für dieses Instrument nicht verfügbar.'],
  title:['MIDI panel','MIDI paneli','MIDI-Panel'],
  target:['Instrument','Enstrüman','Instrument'], auto:['Follow instrument','Çalınan enstrümanı izle','Aktivem Instrument folgen'],
  group:['Controls','Kontroller','Regler'], play:['Performance','İcra','Spielhilfen'], tone:['Filter','Filtre','Filter'],
  mix:['Mixer','Mikser','Mixer'], envelope:['Envelope','Ses zarfı','Hüllkurve'], vibrato:['Vibrato','Vibrato','Vibrato'],
  strings:['Bowed strings','Yaylılar','Streicher'], winds:['Flute & winds','Flüt ve üflemeliler','Flöte & Bläser'],
  synth:['Synthesizer','Synthesizer','Synthesizer'], vibratoDepth:['Vibrato depth','Vibrato derinliği','Vibratotiefe'],
  effects:['Effects','Efektler','Effekte'], glide:['Portamento','Portamento','Portamento'], custom:['MIDI Learn / custom CC','MIDI Learn / özel CC','MIDI Learn / eigener CC'],
  amount:['Value','Değer','Wert'], pedal:['Sustain pedal','Sustain pedalı','Haltepedal'],
  lock:['Lock sustain','Sustain kilidi','Pedal einrasten'], unlock:['Unlock sustain','Sustain kilidini aç','Pedal lösen'],
  off:['Off','Kapalı','Aus'], on:['On','Açık','Ein'], held:['Held','Basılı','Gedrückt'], locked:['Locked','Kilitli','Eingerastet'],
  restore:['Reset','Başlangıca döndür','Zurücksetzen'], home:['Starting value','Başlangıç değeri','Ausgangswert'],
  dialGuide:['Drag a knob up or down. ↶ restores its starting value.',
    'Düğmeyi yukarı veya aşağı sürükle. ↶ ile o düğmeyi başlangıç değerine döndür.',
    'Regler nach oben oder unten ziehen. ↶ stellt den Ausgangswert dieses Reglers wieder her.'],
  learnGuide:['On an external instrument, use MIDI Learn to assign the marked CCs to its controls.',
    'Harici enstrümanda MIDI Learn ile işaretli CC’leri ilgili kontrollere ata.',
    'Am externen Instrument die markierten CCs per MIDI Learn den passenden Reglern zuweisen.'],
  guide:['Hold for sustain. Slide right or scroll on the pedal to lock. Tap again to release.',
    'Sustain için basılı tut. Kilitlemek için pedal üzerinde sağa kaydır veya kaydırma hareketi yap. Çözmek için tekrar bas.',
    'Zum Halten drücken. Nach rechts ziehen oder auf dem Pedal scrollen, um es einzurasten. Zum Lösen erneut drücken.'],
  wire:['External MIDI','Harici MIDI','Externes MIDI'], internal:['Built-in','Dahili ses','Interner Klang'],
  both:['Built-in + MIDI','Dahili ses + MIDI','Intern + MIDI'], missing:['Choose an output in Mixer','Mikserden bir çıkış seç','Ausgang im Mixer wählen'],
  channel:['Ch','Kan.','Kanal'], chords:['Chords','Akorlar','Akkorde'], drums:['Drums','Davul','Schlagzeug'], trackpad:['Trackpad','Trackpad','Trackpad'],
  air:['Air instrument','Hava enstrümanı','Luftinstrument'], helper:['MIDI helper','MIDI yardımcısı','MIDI-Helfer'],
  arp:['Arpeggiator','Arpejatör','Arpeggiator'], bass:['Bass','Bas','Bass'],
};
const groups = panelGroups;
const instrumentGroups = new Set(Object.keys(instrumentFamilies));
const STORE = 'tihulu-pocket-panel';
const performanceExtras = new Set(['brightness','resonance','expression','vibratoDepth','reverb']);
const tonal = new Set(['pitch','modulation','attack','decay','release','vibratoRate','vibratoDepth','sustain']);

// Host adapters provide stable routes and owner-scoped control/release methods.
// Explicit capabilities may enable controls their built-in engine implements;
// without them the Pocket catalog's capability rules are retained.
export function mountMidiPanel(root,{engine,perform,language,currentPart,getProfile=()=>null,
  targetLabels={},storageKey=STORE,getNoteRange=engine.getNoteRange?.bind(engine),
  setNoteRange=engine.setNoteRange?.bind(engine),getDefaultNoteRange=engine.defaultNoteRange?.bind(engine),
  canControl,canSetNoteRange,exportFile=globalThis.tihuluNativeExportFile}={}) {
  root.classList.add('pocket-midi-panel');
  root.innerHTML=midiPanelMarkup();
  const find = id => root.querySelector('#panel-'+id);
  const pedal = find('sustain'), lock = find('lock'), parts = find('part'), sections = find('group');
  const controls = find('controls'), pedalReset = find('reset-sustain'), pitchModeSelect=find('pitch-mode');
  const selectionKey=storageKey+'-selection-v1',settingsKey=storageKey+'-settings-v1',presetsKey=storageKey+'-presets-v1';
  let selection = 'play', group = 'play', target = 'auto', part, route, signature, profileSignature, languageIndex=0;
  let bankVersion=0, destroyed=false, pitchWheelTimer=0, rangeSignature, rangeInvalid=false;
  let pitchPointer=null;
  const pitchKeys=new Set(),pitchKeyNames=new Set(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End','PageUp','PageDown']);
  let applyVersion=0, applyingAll=false;
  let pointer = null, originX = 0, wheelDistance = 0, keyboard = false, locked = false;
  let cc = assignableCCs[0], presets=[], storedPresets=null;
  const pitchModes=new Map(),values = new Map(), pending = new Map(), destinations = new Map();
  try {
    const saved=localStorage.getItem(selectionKey);if(groups.includes(saved))selection=saved;
  } catch {}
  try {
    const settings=JSON.parse(localStorage.getItem(settingsKey)||'null');
    if(settings?.version===1 && settings.pitchModes && typeof settings.pitchModes==='object') {
      for(const [id,mode] of Object.entries(settings.pitchModes).slice(0,64))
        if(id.length<=80 && ['spring','keep'].includes(mode)) pitchModes.set(id,mode);
    }
  } catch {}
  try {storedPresets=localStorage.getItem(presetsKey);presets=parsePanelPresetFile(storedPresets)?.presets??[];} catch {}
  const key = (part,action)=>part+'/'+action;
  const tr = id=>labels[id]?.[languageIndex]??id;
  const targetName=id=>{
    const value=typeof targetLabels==='function'?targetLabels(id,['en','tr','de'][languageIndex]):targetLabels[id];
    return Array.isArray(value)?value[languageIndex]??value[0]:value??tr(id);
  };
  const wireAt = destinationRoute=>destinationRoute?.mode !== 'internal' && engine.ports().outputs.some(port=>port.id===destinationRoute?.output);
  const canPlayAt = (destination,spec,destinationRoute=engine.routes[destination])=>{
    if(!destinationRoute)return false;
    if(canControl)return (wireAt(destinationRoute) || destinationRoute.mode!=='midi') && Boolean(canControl(destination,spec,destinationRoute));
    return wireAt(destinationRoute) || (destinationRoute.mode!=='midi' && !spec.wireOnly &&
      !(destination==='drums' && (spec.pitchedOnly || tonal.has(spec.action))));
  };
  const canPlay = spec=>canPlayAt(part,spec,route);
  const canRangeAt=(destination,destinationRoute=engine.routes[destination])=>typeof getNoteRange==='function' &&
    typeof setNoteRange==='function' && (canSetNoteRange?.(destination,destinationRoute)??destination!=='drums');
  const pitchMode=()=>pitchModes.get(part)??'spring';
  const saveSettings=()=>{
    try {localStorage.setItem(settingsKey,JSON.stringify({version:1,pitchModes:Object.fromEntries(pitchModes)}));} catch {}
  };
  function presetStatus(id,error=false,suffix='') {
    find('preset-status').textContent=tr(id)+(suffix?' · '+suffix:'');
    find('preset-status').dataset.error=String(error);
  }
  function persistPresets() {
    try {const text=JSON.stringify(panelPresetFile(presets));localStorage.setItem(presetsKey,text);storedPresets=text;return true;}
    catch {presetStatus('storageError',true);return false;}
  }
  function syncPresets() {
    try {
      const text=localStorage.getItem(presetsKey);
      if(text===storedPresets)return;
      const file=text===null?{presets:[]}:parsePanelPresetFile(text);
      if(!file)return;
      storedPresets=text;presets=file.presets;drawPresets();
    } catch {}
  }
  function onStorage(event) {
    if(event.key===presetsKey || event.key===null)syncPresets();
  }
  function storedRange() {return normalizePanelRange(getNoteRange?.(part)??null)??null;}
  function defaultRange() {return normalizePanelRange(getDefaultNoteRange?.(part)??null)??{low:0,high:127};}
  function noteName(note) {return ['C','C♯','D','D♯','E','F','F♯','G','G♯','A','A♯','B'][note%12]+(Math.floor(note/12)-1);}
  function drawRange(force=false) {
    const available=canRangeAt(part,route);
    find('range').hidden=!available;
    if(!available) return;
    const explicit=storedRange(),effective=explicit??defaultRange();
    const next=JSON.stringify([part,explicit,effective,languageIndex]);
    if(!force && next===rangeSignature) return;
    rangeSignature=next;rangeInvalid=false;
    for(const [id,value] of [['lowest',effective.low],['highest',effective.high]]) {
      const field=find(id);
      if(!field.options.length)field.replaceChildren(...Array.from({length:128},(_,n)=>new Option(noteName(n)+' · '+n,String(n))));
      field.value=String(value);field.removeAttribute('aria-invalid');
    }
    find('range-status').textContent=explicit?'':tr('automaticRange');
    find('range-status').dataset.error='false';
  }
  function applyRange() {
    cancelApply();
    const range={low:Number(find('lowest').value),high:Number(find('highest').value)};
    if(normalizePanelRange(range)===undefined || setNoteRange(part,range)===false) {
      rangeInvalid=true;
      for(const id of ['lowest','highest'])find(id).setAttribute('aria-invalid','true');
      find('range-status').textContent=tr('invalidRange');find('range-status').dataset.error='true';
      return;
    }
    drawRange(true);
  }
  find('lowest').onchange=find('highest').onchange=applyRange;
  find('reset-range').onclick=()=>{cancelApply();setNoteRange?.(part,null);drawRange(true);};
  function drawPresets(selected=find('presets').value) {
    const menu=find('presets');
    menu.replaceChildren(new Option(tr('choosePreset'),''),...presets.map(preset=>new Option(preset.name,preset.id)));
    menu.value=presets.some(preset=>preset.id===selected)?selected:'';
    const picked=Boolean(menu.value);
    for(const id of ['load','update','rename','delete'])find('preset-'+id).disabled=!picked;
    find('preset-export').disabled=presets.length===0;
    find('preset-save').disabled=presets.length>=MAX_PANEL_PRESETS;
  }
  const pickedPreset=()=>presets.find(preset=>preset.id===find('presets').value);
  function presetName(excludeID) {
    const name=find('preset-name').value.trim();
    if(!name || name.length>64 || /[\u0000-\u001f\u007f]/.test(name)) {presetStatus('invalidName',true);return null;}
    if(presets.some(preset=>preset.id!==excludeID && preset.name.toLocaleLowerCase()===name.toLocaleLowerCase())) {
      presetStatus('duplicateName',true);return null;
    }
    return name;
  }
  function snapshot(id,name) {
    const amounts={};
    for(const [entry,value] of values)if(entry.startsWith(part+'/'))amounts[entry.slice(part.length+1)]=value;
    return normalizePanelPreset({id,name,group:selection,cc,pitchMode:pitchMode(),range:storedRange(),values:amounts});
  }
  function cancelApply(routeChanged=false) {
    applyVersion++;
    if(applyingAll) {
      applyingAll=false;
      find('apply-status').textContent=routeChanged?tr('applyCancelled'):'';
    }
  }
  find('apply-all').onclick=()=>{
    if(rangeInvalid){find('apply-status').textContent=tr('invalidRange');return;}
    const settings=snapshot('apply-all','Panel settings');if(!settings)return;
    const copyRange=canRangeAt(part,route);
    cancelApply();setLocked(false);
    if(pitchMode()==='spring')releasePitch();
    pending.clear();
    const version=applyVersion,plans=Object.entries(engine.routes).map(([destination,destinationRoute])=>({
      destination,route:destinationRoute,signature:JSON.stringify(destinationRoute),wire:wireAt(destinationRoute)
    }));
    let remaining=plans.length,applied=0,unavailable=false;
    applyingAll=true;find('apply-status').textContent=tr('applyingAll');
    // Sustain is a live gesture, never part of a copied setting. Withdraw only
    // this panel's claim; hardware pedals and other performance owners survive.
    for(const {destination} of plans)engine.releaseControl(destination,'panel-sustain');
    const complete=()=>{
      if(version!==applyVersion || destroyed)return;
      if(--remaining>0)return;
      applyingAll=false;
      find('apply-status').textContent=tr('appliedAll')+' · '+applied+'/'+plans.length+
        (unavailable?' · '+tr('applySkipped'):'');
    };
    for(const plan of plans)perform(()=>{
      if(destroyed || version!==applyVersion)return;
      const {destination}=plan,live=engine.routes[destination];
      if(plans.some(saved=>engine.routes[saved.destination]!==saved.route ||
        JSON.stringify(engine.routes[saved.destination])!==saved.signature || wireAt(engine.routes[saved.destination])!==saved.wire)) {
        cancelApply(true);return;
      }
      if(live.mode==='midi' && !plan.wire){unavailable=true;complete();return;}
      const supported=new Map();
      for(const [action,value] of Object.entries(settings.values)) {
        const spec=panelControls.find(control=>control.action===action)??{action,wireOnly:true};
        if(canPlayAt(destination,spec,live))supported.set(action,value);else unavailable=true;
      }
      for(const [id] of [...values])if(id.startsWith(destination+'/')) {
        const action=id.slice(destination.length+1);
        if(!supported.has(action))engine.releaseControl(destination,'panel-'+action);
        values.delete(id);pending.delete(id);
      }
      pitchModes.set(destination,settings.pitchMode);
      if(copyRange) {
        if(canRangeAt(destination,live)) {
          if(setNoteRange(destination,settings.range)===false)unavailable=true;
        } else if(settings.range!==null)unavailable=true;
      }
      // Route callbacks may synchronously refresh the panel. Keep checking the
      // intended destination, rather than whichever target is now on screen.
      if(destroyed || version!==applyVersion)return;
      if(engine.routes[destination]!==live || JSON.stringify(live)!==plan.signature){cancelApply(true);return;}
      destinations.set(destination,{signature:plan.signature,available:engine.ports().outputs.some(port=>port.id===live.output)});
      for(const [action,value] of supported) {
        values.set(key(destination,action),value);
        engine.control(destination,action,action==='pitch'?value/(value<0?8192:8191):value/127,'panel-'+action);
      }
      saveSettings();applied++;
      if(destination===part)refresh(true);
      complete();
    });
  };
  find('presets').onchange=()=>{
    const preset=pickedPreset();if(preset)find('preset-name').value=preset.name;
    find('preset-status').textContent='';drawPresets();
  };
  find('preset-save').onclick=()=>{
    syncPresets();
    if(rangeInvalid){presetStatus('invalidRange',true);return;}
    if(presets.length>=MAX_PANEL_PRESETS){presetStatus('presetLimit',true);return;}
    const name=presetName();if(!name)return;
    const preset=snapshot(newPanelPresetID(),name);if(!preset)return;
    presets.push(preset);drawPresets(preset.id);
    if(persistPresets())presetStatus('saved',false,name);
  };
  find('preset-update').onclick=()=>{
    syncPresets();
    const picked=pickedPreset();if(!picked)return;
    if(rangeInvalid){presetStatus('invalidRange',true);return;}
    const name=presetName(picked.id);if(!name)return;
    const next=snapshot(picked.id,name);if(!next)return;
    presets=presets.map(preset=>preset.id===picked.id?next:preset);drawPresets(picked.id);
    if(persistPresets())presetStatus('updated',false,name);
  };
  find('preset-rename').onclick=()=>{
    syncPresets();
    const picked=pickedPreset();if(!picked)return;
    const name=presetName(picked.id);if(!name)return;
    picked.name=name;drawPresets(picked.id);
    if(persistPresets())presetStatus('renamed',false,name);
  };
  find('preset-delete').onclick=()=>{
    syncPresets();
    const picked=pickedPreset();if(!picked)return;
    presets=presets.filter(preset=>preset.id!==picked.id);find('preset-name').value='';drawPresets('');
    if(persistPresets())presetStatus('deleted',false,picked.name);
  };
  find('preset-load').onclick=()=>{
    syncPresets();
    const preset=pickedPreset();if(!preset)return;
    cancelApply();releaseGestures();bankVersion++;
    for(const [id] of [...values])if(id.startsWith(part+'/')) {
      const action=id.slice(part.length+1);
      if(!Object.hasOwn(preset.values,action))release(action);
      values.delete(id);pending.delete(id);
    }
    pitchModes.set(part,preset.pitchMode);saveSettings();
    selection=preset.group;cc=preset.cc;
    try{localStorage.setItem(selectionKey,selection);}catch{}
    const rangeApplied=setNoteRange?.(part,preset.range);
    let unavailable=preset.range!==null && (typeof setNoteRange!=='function' || rangeApplied===false);
    const active=[];
    for(const [action,value] of Object.entries(preset.values)) {
      const spec=panelControls.find(control=>control.action===action)??{action,wireOnly:true};
      if(!canPlay(spec)){release(action);unavailable=true;continue;}
      values.set(key(part,action),value);active.push([action,value]);
    }
    refresh(true);
    for(const [action,value] of active)send(action,action==='pitch'?value/(value<0?8192:8191):value/127,false);
    presetStatus('loaded',false,preset.name+(unavailable?' · '+tr('unavailableControls'):''));
  };
  find('preset-export').onclick=async()=>{
    syncPresets();
    if(!presets.length)return;
    const text=JSON.stringify(panelPresetFile(presets),null,2),filename='tihulu-midi-panel-presets.json';
    try {
      if(exportFile) {
        // Sandboxed native hosts present their own Save dialog; false means cancellation.
        if(await exportFile(filename,text)===false || destroyed)return;
      } else {
        const blob=new Blob([text],{type:'application/json'});
        const url=URL.createObjectURL(blob),link=document.createElement('a');
        link.href=url;link.download=filename;link.click();
        setTimeout(()=>URL.revokeObjectURL(url),1000);
      }
      presetStatus('exported');
    } catch {if(!destroyed)presetStatus('exportError',true);}
  };
  find('preset-import').onclick=()=>find('preset-file').click();
  find('preset-file').onchange=async()=>{
    const file=find('preset-file').files?.[0];find('preset-file').value='';
    if(!file)return;
    if(file.size>MAX_PRESET_FILE_BYTES){presetStatus('invalidFile',true);return;}
    try {
      const data=parsePanelPresetFile(await file.text());
      if(destroyed)return;
      if(!data){presetStatus('invalidFile',true);return;}
      syncPresets();
      const merged=mergePanelPresets(presets,data.presets);
      if(!merged){presetStatus('presetLimit',true);return;}
      presets=merged;drawPresets();
      if(persistPresets())presetStatus('imported',false,String(data.presets.length));
    } catch {presetStatus('invalidFile',true);}
  };
  pitchModeSelect.onchange=()=>{
    cancelApply();
    clearTimeout(pitchWheelTimer);pitchWheelTimer=0;
    pitchModes.set(part,pitchModeSelect.value==='keep'?'keep':'spring');
    if(pitchMode()==='spring')releasePitch();
    saveSettings();
  };
  function send(action, value, guardBank=true) {
    cancelApply();
    const destination = part, intendedRoute = route, id = key(part,action), token = {}, version=bankVersion;
    pending.set(id,token);
    perform(()=>{
      if(destroyed || pending.get(id)!==token || engine.routes[destination]!==intendedRoute || part!==destination || (guardBank && action!=='sustain' && version!==bankVersion)) return;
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
    else { pointer=null; keyboard=false; wheelDistance=0; release('sustain'); }
    updatePedal();
  }
  function stopPitchPointer() {
    const active=pitchPointer;pitchPointer=null;
    if(active?.input.hasPointerCapture(active.id))active.input.releasePointerCapture(active.id);
  }
  function releasePitch() {
    clearTimeout(pitchWheelTimer);pitchWheelTimer=0;
    pitchKeys.clear();stopPitchPointer();
    if(part) {
      const id=key(part,'pitch');
      if(values.has(id)||pending.has(id))release('pitch');
      values.delete(id);
    }
    const slider=find('pitch');
    if(slider) { slider.value='0';slider.style.setProperty('--pitch-position','50%');slider.parentElement.querySelector('output').value='0'; }
  }
  function endPitchPointer(event,cancelled=false) {
    if(event.pointerId!==pitchPointer?.id)return;
    stopPitchPointer();
    if(cancelled || pitchMode()==='spring')releasePitch();
  }
  const pitchPointerUp=event=>endPitchPointer(event);
  const pitchPointerCancel=event=>endPitchPointer(event,true);
  function releaseGestures() {
    if(locked || keyboard || pointer!==null) setLocked(false);
    releasePitch();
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
  pedalReset.onclick=()=>setLocked(false);
  function labelReset(button,name,initial) {
    button.textContent='↶ '+initial;
    button.setAttribute('aria-label',name+' · '+tr('restore')+' ('+initial+')');
    button.title=tr('home')+' · '+initial;
  }
  function options(select,ids,value) {
    select.replaceChildren(...ids.map(id=>new Option(select===parts?targetName(id):tr(id),id)));
    select.value=value;
  }
  function makeDial(input,apply) {
    const dial=document.createElement('span'), face=document.createElement('span');
    dial.className='panel-dial'; face.className='panel-dial-face'; dial.append(face,input);
    input.title=tr('dialGuide');
    let drag;
    input.onpointerdown=event=>{
      if(event.button!==0 || drag) return;
      event.preventDefault();
      input.focus({preventScroll:true});
      drag={id:event.pointerId,y:event.clientY,value:Number(input.value)};
      input.setPointerCapture(event.pointerId);
    };
    input.onpointermove=event=>{
      if(!drag || event.pointerId!==drag.id) return;
      const value=Math.max(0,Math.min(127,Math.round(drag.value+drag.y-event.clientY)));
      if(value!==Number(input.value)) apply(value);
    };
    input.onpointerup=input.onpointercancel=input.onlostpointercapture=event=>{
      if(event.pointerId===drag?.id) drag=null;
    };
    return dial;
  }
  function addControl(spec) {
    const row=document.createElement('div'), label=document.createElement('label'), reset=document.createElement('button');
    const input=document.createElement('input'), output=document.createElement('output');
    const {action}=spec, pitch=action==='pitch', rotary=instrumentGroups.has(group) && !spec.binary && !pitch;
    const name=group==='play' && action==='vibratoDepth'?tr('vibratoDepth'):spec.name[languageIndex];
    label.textContent=name;
    if(spec.cc!==undefined) {
      const assignment='CC'+spec.cc+(spec.learn?' · MIDI Learn':'');
      if(rotary) {
        const detail=document.createElement('small'); detail.textContent=assignment;
        label.append(' ',detail);
      } else label.append(' · '+assignment);
    }
    row.className='panel-control';
    input.id='panel-'+action.replace(':','-'); output.htmlFor=input.id;
    label.htmlFor=input.id;
    input.type=spec.binary?'checkbox':'range'; input.min=pitch?-8192:0; input.max=pitch?8191:127; input.step=1;
    const format=value=>spec.binary?tr(value>=64?'on':'off'):String(value);
    function show(value) {
      input.value=String(value);
      if(pitch)input.style.setProperty('--pitch-position',((value+8192)/16383*100)+'%');
      if(spec.binary) input.checked=value>=64;
      if(rotary) row.style.setProperty('--sweep',(value/127*270)+'deg');
      output.value=format(value);
    }
    function apply(value) {
      show(value);
      values.set(key(part,action),value);
      send(action,pitch?value/(value<0?8192:8191):value/127);
    }
    show(values.get(key(part,action)) ?? spec.initial);
    reset.id='panel-reset-'+action.replace(':','-'); reset.type='button'; reset.className='panel-reset';
    labelReset(reset,name,format(spec.initial));
    input.disabled=reset.disabled=!canPlay(spec);
    input.oninput=()=>{
      if(pitch && input!==find('pitch'))return;
      apply(spec.binary?(input.checked?127:0):Number(input.value));
    };
    reset.onclick=()=>{ cancelApply();if(pitch) releasePitch(); else apply(spec.initial); };
    if(pitch) {
      const thumbSize=18;
      input.style.setProperty('--pitch-thumb-size',thumbSize+'px');
      const position=value=>{
        const box=input.getBoundingClientRect();
        return box.left+thumbSize/2+(value+8192)/16383*Math.max(1,box.width-thumbSize);
      };
      const valueAt=x=>{
        const box=input.getBoundingClientRect();
        const fraction=(x-box.left-thumbSize/2)/Math.max(1,box.width-thumbSize);
        return Math.round(-8192+Math.max(0,Math.min(1,fraction))*16383);
      };
      input.onpointerdown=event=>{
        if(event.button!==0 || input.disabled)return;
        // Own the drag. Firefox applies its native range mouseup *after*
        // pointerup; WebKit can also retain the native thumb drag after capture.
        // Either default action can overwrite the spring's centre value.
        event.preventDefault();
        if(pitchPointer)return;
        clearTimeout(pitchWheelTimer);pitchWheelTimer=0;
        input.focus({preventScroll:true});
        const offset=event.clientX-position(Number(input.value));
        pitchPointer={id:event.pointerId,input,offset:Math.abs(offset)<=thumbSize/2?offset:0};
        input.setPointerCapture(event.pointerId);
        apply(valueAt(event.clientX-pitchPointer.offset));
      };
      input.onpointermove=event=>{
        if(event.pointerId!==pitchPointer?.id || pitchPointer.input!==input)return;
        if(event.pointerType!=='touch' && event.buttons===0){endPitchPointer(event);return;}
        const value=valueAt(event.clientX-pitchPointer.offset);
        if(value!==Number(input.value))apply(value);
      };
      input.onpointerup=pitchPointerUp;
      input.onpointercancel=input.onlostpointercapture=pitchPointerCancel;
      // Firefox's range widget also handles Touch Events independently of
      // cancelled Pointer Events. Keep those native touch defaults from
      // replaying the old value after our pointer release has centred it.
      for(const type of ['touchstart','touchmove','touchend'])
        input.addEventListener(type,event=>event.preventDefault(),{passive:false});
      input.onblur=()=>{
        if(pitchMode()==='spring')releasePitch();
        else {stopPitchPointer();pitchKeys.clear();}
      };
      input.onkeydown=event=>{
        if(!pitchKeyNames.has(event.key))return;
        clearTimeout(pitchWheelTimer);pitchWheelTimer=0;
        pitchKeys.add(event.key);
      };
      input.onkeyup=event=>{
        if(!pitchKeys.delete(event.key))return;
        if(pitchMode()==='spring' && !pitchKeys.size && !pitchPointer)releasePitch();
      };
      input.addEventListener('wheel',event=>{
        if(input.disabled || event.ctrlKey)return;
        const delta=event.deltaY||event.deltaX;if(!delta)return;
        event.preventDefault();
        if(pitchPointer || pitchKeys.size)return;
        apply(Math.max(-8192,Math.min(8191,Number(input.value)-Math.sign(delta)*(event.shiftKey?16:256))));
        clearTimeout(pitchWheelTimer);
        if(pitchMode()==='spring')pitchWheelTimer=setTimeout(releasePitch,180);
      },{passive:false});
    }
    row.append(label,output,rotary?makeDial(input,apply):input,reset); controls.append(row);
  }
  function drawControls() {
    // A profile/language refresh can remove the captured input before release.
    // Retire that gesture before replacing its DOM, including pending sends.
    if(pitchMode()==='spring')releasePitch();
    else {stopPitchPointer();pitchKeys.clear();clearTimeout(pitchWheelTimer);pitchWheelTimer=0;}
    bankVersion++;
    controls.replaceChildren();
    if(group==='custom') {
      const field=document.createElement('label'), title=document.createElement('span'), select=document.createElement('select');
      field.className='panel-cc-field'; title.textContent='CC'; select.id='panel-cc';
      select.replaceChildren(...assignableCCs.map(n=>new Option('CC '+n,String(n)))); select.value=String(cc);
      select.onchange=()=>{cc=Number(select.value); drawControls(); find('cc').focus();};
      field.append(title,select); controls.append(field);
      addControl({action:'cc:'+cc,cc,initial:0,name:labels.amount,wireOnly:true});
    } else {
      for(const spec of panelControls.filter(c=>c.group===group || (group==='play' && performanceExtras.has(c.action)))) addControl(spec);
    }
    const learnGroup=panelControls.some(spec=>spec.group===group && spec.learn);
    const wireGroup=['glide','vibrato','custom'].includes(group);
    find('wire-note').hidden=!(wireGroup || learnGroup);
    find('wire-note').textContent=learnGroup?tr('dialGuide')+' '+(group==='mellotron' && route.mode!=='midi'?tr('tapeGuide')+' ':'')+tr('learnGuide'):tr('wire')+' · '+(group==='vibrato'?'CC78':group==='glide'?'CC5 / CC65':'MIDI Learn');
  }
  function refresh(force=false) {
    if(destroyed)return;
    const selected=String(target==='auto'?currentPart():target);
    const nextRoute=engine.routes[selected];
    if(!nextRoute)return;
    const lang=document.documentElement.dataset.desktopLanguage==='de'?'de':language();
    const nextLang=lang==='de'?2:lang==='tr'?1:0;
    const port=engine.ports().outputs.find(p=>p.id===nextRoute.output);
    const nextSignature=JSON.stringify([selected,nextRoute,port?.id,port?.name]);
    const profile=getProfile(nextRoute,selected);
    const nextProfileSignature=JSON.stringify(selection==='follow'?profile:null);
    const redraw = force || signature!==nextSignature || languageIndex!==nextLang || profileSignature!==nextProfileSignature;
    if(part && (selected!==part || nextSignature!==signature)) {
      if(selected===part && nextSignature!==signature)cancelApply(true);
      releaseGestures();
      for(const id of pending.keys()) if(id.startsWith(part+'/')) pending.delete(id);
    }
    // A Mixer edit or disconnect also invalidates a part that isn't on screen.
    for(const [name,old] of destinations) {
      const current = engine.routes[name];
      const available = current && engine.ports().outputs.some(p=>p.id===current.output);
      if(current && old.signature===JSON.stringify(current) && old.available===available) continue;
      cancelApply(true);
      for(const id of [...values.keys()]) if(id.startsWith(name+'/')) {
        engine.releaseControl(name,'panel-'+id.slice(name.length+1));
        values.delete(id); pending.delete(id);
      }
      destinations.delete(name);
    }
    destinations.set(selected,{signature:JSON.stringify(nextRoute),available:Boolean(port)});
    if(!redraw) {drawRange();return;}
    part=selected; route=nextRoute; signature=nextSignature; languageIndex=nextLang; profileSignature=nextProfileSignature;
    group=selection==='follow'?(profile?.family??'play'):selection;
    for(const element of root.querySelectorAll('[data-panel-label]')) element.textContent=tr(element.dataset.panelLabel);
    options(parts,['auto',...Object.keys(engine.routes)],target);
    options(sections,groups,selection);
    options(pitchModeSelect,['spring','keep'],pitchMode());
    find('apply').hidden=Object.keys(engine.routes).length<2;
    find('apply-all').title=tr('applyGuide');
    drawRange(true);drawPresets();
    const profileStatus=find('profile-status');
    profileStatus.hidden=selection!=='follow';
    const source=({ 'host-track':'hostSource', 'midi-program':'programSource', manual:'manualSource' })[profile?.source];
    profileStatus.textContent=profile?tr(group)+(profile.source==='manual'?'':' · '+profile.name)+' · '+tr(source):tr('waiting');
    const output=route.mode==='internal'?tr('internal'):(route.mode==='both'?tr('both'):'MIDI')+' · '+(port?port.name+' · '+tr('channel')+' '+route.channel:tr('missing'));
    find('route').textContent=targetName(part)+' · '+output;
    pedal.disabled=lock.disabled=pedalReset.disabled=!canPlay({action:'sustain'});
    labelReset(pedalReset,tr('pedal'),tr('off'));
    updatePedal(); drawControls();
  }
  parts.onchange=()=>{target=parts.value; refresh(true);};
  sections.onchange=()=>{
    if(pitchMode()==='spring')releasePitch();selection=sections.value;
    try { localStorage.setItem(selectionKey,selection); } catch {}
    refresh(true);
  };
  const onToggle=event=>{if(event.target===root && !root.open){cancelApply();releaseGestures();}};
  root.addEventListener('toggle',onToggle);
  function clearOwners() {
    cancelApply();
    for(const [id] of values) {
      const split=id.indexOf('/'),name=id.slice(0,split),action=id.slice(split+1);
      engine.releaseControl(name,'panel-'+action);
    }
    pending.clear();values.clear();
  }
  function reset() {releaseGestures();clearOwners();refresh(true);}
  const reveal=()=>{if(location.hash==='#midi-panel') root.open=true;};
  const loseFocus=()=>{cancelApply();releaseGestures();};
  const onVisibility=()=>{if(document.hidden)loseFocus();};
  reveal(); window.addEventListener('hashchange',reveal);
  window.addEventListener('blur',loseFocus);
  window.addEventListener('pointerup',pitchPointerUp,true);
  window.addEventListener('pointercancel',pitchPointerCancel,true);
  window.addEventListener('storage',onStorage);
  document.addEventListener('visibilitychange',onVisibility);
  const observer=new MutationObserver(()=>refresh());
  observer.observe(document.documentElement,{attributes:true,attributeFilter:['data-desktop-language']});
  function destroy() {
    if(destroyed)return;
    releaseGestures();clearOwners();destroyed=true;
    observer.disconnect();root.removeEventListener('toggle',onToggle);
    window.removeEventListener('hashchange',reveal);
    window.removeEventListener('blur',loseFocus);
    window.removeEventListener('pointerup',pitchPointerUp,true);
    window.removeEventListener('pointercancel',pitchPointerCancel,true);
    window.removeEventListener('storage',onStorage);
    document.removeEventListener('visibilitychange',onVisibility);
  }
  refresh();
  return {refresh,reset,releaseGestures,destroy};
}
