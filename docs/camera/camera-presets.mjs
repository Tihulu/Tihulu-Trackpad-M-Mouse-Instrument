import {cameraLanguage, cameraText, putCameraText} from "./camera-language.32144ef6fd06c4d92f58ae4ece80de493d89ec60.mjs";
import {SONG_REPERTOIRE, songTempoLabel} from "./song-repertoire.32144ef6fd06c4d92f58ae4ece80de493d89ec60.mjs";
import {matchesSongSearch} from "./song-search.32144ef6fd06c4d92f58ae4ece80de493d89ec60.mjs";
import {songRhythm} from "./song-rhythm.32144ef6fd06c4d92f58ae4ece80de493d89ec60.mjs";
import {drumStyleLabel} from "./drum-pattern.32144ef6fd06c4d92f58ae4ece80de493d89ec60.mjs";
import {linkScoreClock} from "./linked-score.32144ef6fd06c4d92f58ae4ece80de493d89ec60.mjs";
import {mountSongImport, readImportedSongs} from "./song-import.32144ef6fd06c4d92f58ae4ece80de493d89ec60.mjs";
import {normalizeChordSlot} from "./music.32144ef6fd06c4d92f58ae4ece80de493d89ec60.mjs";
import {songPage, readOrder, mountSongSets} from "./song-sets.32144ef6fd06c4d92f58ae4ece80de493d89ec60.mjs";
import {adaptSongKey, normalizeSongKey} from './song-key.32144ef6fd06c4d92f58ae4ece80de493d89ec60.mjs';
import {mountSongKey, songKeyCaption} from './song-key-control.32144ef6fd06c4d92f58ae4ece80de493d89ec60.mjs';

const availableSongs=()=>[...SONG_REPERTOIRE,...readImportedSongs()];
export const findRepertoireSong=(id,key)=>{
  const song=availableSongs().find(song=>song.id===id);
  return song && key ? adaptSongKey(song,key) : song;
};
import {studioScales} from "./scale-catalog.32144ef6fd06c4d92f58ae4ece80de493d89ec60.mjs";

const prefix = "tihulu.handStudio.presets.v1.";
const viewKey = "tihulu.handStudio.view.v1";
const maximumBytes = 128 * 1024;
const maximumPresets = 64;

const handBank=chords=>chords.map(({label,notes})=>normalizeChordSlot({name:label,notes}));
const editKey=(page,index,slot)=>[page,index,slot.name].join(":");
function savedEdits(saved) {
  const edits=new Map();
  for (const entry of Array.isArray(saved?.edits) ? saved.edits : []) {
    if (!Array.isArray(entry) || typeof entry[0]!=="string") continue;
    try { edits.set(entry[0],normalizeChordSlot(entry[1])); } catch { /* Ignore obsolete edits. */ }
  }
  return edits;
}
const handLayout=saved=>({retainLayout:!!saved?.edits?.length && (saved.legacyLayout??true)});
export function initialFingerBank(song,saved) {
  const edits=savedEdits(saved),page=saved?.page ?? 0;
  return handBank(songPage(song,5,page,"hand",handLayout(saved))).map((slot,index)=>edits.get(editKey(page,index,slot)) ?? slot);
}
export function fingerSteps(song,page,saved) {
  const {rows}=readOrder(song,5,"hand",handLayout(saved));
  const start=Number.isSafeInteger(page) && page>=0 && page*5<rows.length ? page*5 : 0;
  return rows.slice(start,start+5);
}

// Each transport has a distinct owner. Releasing it must leave any notes
// still held by a hand or another source sounding on the shared output.
export function setPlayback({source,pitches,beforePlay=()=>{},onSound=()=>{},rearticulate=()=>true,
  acquireOutput,releaseSetOutput,onAuditionNotes,stopAll,scoreClock,getSettings,resolveNotes}) {
  let output=null, generation=0;
  function release(continuing=false) {
    const token=++generation;
    // A direct replacement lets accompaniment keep its clock across steps.
    if (continuing) return;
    queueMicrotask(()=>{ if (token===generation) releaseSetOutput?.(); });
    const previous=output;output=null;
    if (!previous) return;
    onSound(-1,[]);
    try { onAuditionNotes(source,[]);previous.releaseSource(source); }
    catch (problem) { void stopAll(problem.message,true); }
  }
  async function prepare() {
    const token=++generation;
    try {
      beforePlay();
      const acquired=await acquireOutput({forSets:true});
      if (token!==generation) return;
      if (acquired.audioState && acquired.audioState!=="running") {
        const ready=await acquired.resumeAudio();
        if (token!==generation) return;
        if (!ready) { release();return; }
      }
      output=acquired;
      return true;
    } catch (problem) {
      if (token===generation) void stopAll(problem.message,true);
      return false;
    }
  }
  function attack(step) {
    if(!output)return;
    try {
      const notes=pitches(step);
      output.updateSource(source,onAuditionNotes(source,notes,output),{velocity:80,rearticulate:rearticulate()});
      onSound(step,notes);
    } catch (problem) {
      void stopAll(problem.message,true);
    }
  }
  if(!scoreClock)return {async onPlay(step){if(await prepare())attack(step);},onRelease:release};
  // Acquire and unlock once, before the first beat. A score replaces its
  // owned pitches synchronously on the same wake as the arp, bass and kit.
  // The clock cancels on Stop even when there hasn't been a first attack.
  const timer=scoreClock(prepare);
  let pending=false;
  const adapter={
    play(next,stop){pending=true;timer.play(next,stop);},
    cancel(){
      if(!pending)return;
      pending=false;timer.cancel();release();
    },
  };
  return {scoreClock:linkScoreClock(adapter,getSettings,resolveNotes),onPlay:attack,onRelease(){}};
}

// The five editable finger slots belong to the displayed set. Keep just the
// changed voicings, and never apply them to a different chord after a reorder.
export function mountFingerSets(element,{song,saved,read,apply,bpm,labels,slotPitches,...playback}) {
  const edits=savedEdits(saved);
  let page=Number.isSafeInteger(saved?.page) && saved.page>=0 ? saved.page : 0;
  let baseline=handBank(songPage(song,5,page,"hand",handLayout(saved)));
  function remember() {
    const bank=read();
    baseline.forEach((slot,index)=>{
      const current=normalizeChordSlot(bank[index]), id=editKey(page,index,slot);
      if (JSON.stringify(current)===JSON.stringify(slot)) edits.delete(id);
      else edits.set(id,current);
    });
  }
  const voice=setPlayback({...playback,source:"song:sets",
    beforePlay(){playback.beforePlay?.();remember();},
    resolveNotes({chord,index}){
      const base=handBank([chord])[0],finger=index%5;
      const edit=edits.get(editKey(Math.floor(index/5),finger,base));
      return edit ? slotPitches(edit,finger) : base.notes.map(note=>note.midi+note.cents/100);
    }});
  element.hidden=false;
  const control=mountSongSets(element,{song,size:5,scope:"hand",page,...handLayout(saved),language:()=>cameraLanguage,bpm,labels,
    onPage(chords,next) {
      remember();
      page=next;baseline=handBank(chords);
      apply(baseline.map((slot,index)=>edits.get(editKey(page,index,slot)) ?? slot));
    },
    ...voice});
  page=control.page;
  const keyLabel=document.createElement('p');keyLabel.className='song-key-active';
  keyLabel.textContent=songKeyCaption(song,cameraLanguage);element.prepend(keyLabel);
  return {
    hit:index=>control.hit(index), refresh:()=>{keyLabel.textContent=songKeyCaption(song,cameraLanguage);control.refresh();}, stop:()=>control.stop(),
    get steps() { return control.steps; },
    get microtonal() { return [...edits.values(),...song.chords].some(slot=>slot.notes?.some(note=>note.cents)); },
    capture() { remember();return {id:song.id,songKey:normalizeSongKey(song,song.songKey),page,legacyLayout:control.legacyLayout,edits:[...edits]}; },
    destroy() { control.destroy();voice.onRelease();element.replaceChildren();element.hidden=true; }
  };
}

function cleanName(value) {
  const name = typeof value === "string" && value.trim();
  if (!name || name.length > 80 || /[\u0000-\u001f\u007f]/u.test(name))
    throw Error("Enter a preset name of 1–80 characters.");
  return name;
}

export function cameraPresetStore(storage) {
  function list() {
    const items = [];
    for (let index=0; index<storage.length; index++) {
      const key = storage.key(index);
      if (!key?.startsWith(prefix)) continue;
      try {
        const raw = storage.getItem(key);
        if (!raw || raw.length > maximumBytes) continue;
        const item = JSON.parse(raw);
        if (item.version === 1 && ["instrument","song","repertoire"].includes(item.setup?.kind))
          items.push({id:key.slice(prefix.length),name:cleanName(item.name),setup:item.setup});
      } catch { /* An unreadable entry does not hide the rest of the collection. */ }
    }
    return items.sort((a,b)=>a.name.localeCompare(b.name));
  }
  function save(name, setup, updateID) {
    name = cleanName(name);
    const items = list();
    if (updateID && !items.some(item=>item.id===updateID)) throw Error("This preset was removed. Save a new copy.");
    if (items.some(item=>item.id!==updateID && item.name.toLocaleLowerCase()===name.toLocaleLowerCase()))
      throw Error("That name is already in My presets. Choose a new name or update the loaded preset.");
    if (!updateID && items.length >= maximumPresets) throw Error("My presets holds 64 setups. Delete a preset to make room.");
    const record = JSON.stringify({version:1,name,setup});
    if (new TextEncoder().encode(record).length > maximumBytes) throw Error("This preset exceeds 128 KiB.");
    const id = updateID || [...crypto.getRandomValues(new Uint8Array(16))].map(n=>n.toString(16).padStart(2,"0")).join("");
    storage.setItem(prefix+id,record);
    return id;
  }
  return {list,save,remove:id=>storage.removeItem(prefix+id)};
}

export function mountCameraPresets({ui,capture,apply,locked}) {
  let store;
  try { store=cameraPresetStore(localStorage); } catch { /* Built-in presets can still play. */ }
  let options=[],loadedID=null,pending=false,freePreset=null;
  const keyHost=document.createElement('div');ui.presetChoiceBox.after(keyHost);
  let keySongId=null;
  const keyControl=mountSongKey(keyHost,{language:()=>cameraLanguage,onChange:()=>describe()});

  function view(mode, persist) {
    document.body.dataset.view=mode;
    ui.basicView.setAttribute("aria-pressed",String(mode==="basic"));
    ui.proView.setAttribute("aria-pressed",String(mode==="pro"));
    if (persist) { try { localStorage.setItem(viewKey,mode); } catch { /* Session only. */ } }
  }
  try { view(localStorage.getItem(viewKey)==="pro"?"pro":"basic",false); } catch { view("basic",false); }
  ui.basicView.addEventListener("click",()=>view("basic",true));
  ui.proView.addEventListener("click",()=>view("pro",true));

  const lockMessage="Stop & release to load or save a setup.";
  let showingLockMessage=false;
  function notice(message,error=false) {
    showingLockMessage=message===lockMessage;
    putCameraText(ui.presetNotice,message);
    ui.presetNotice.dataset.error=String(error);
  }
  function requireStore() {
    if (!store) throw Error("Device storage is unavailable. This preset could not be saved.");
    return store;
  }
  function selected() { return options.find(item=>item.id===ui.presetChoice.value); }
  const songTitle = item => cameraLanguage==="tr" && item.titleTR ? item.titleTR : item.title;
  function setActionState(isLocked) {
    const disabled=pending || isLocked;
    for (const button of [ui.loadPreset,ui.songWorkspace,ui.updatePreset,ui.savePreset]) button.disabled=disabled;
  }
  function describe() {
    const original=selected(), mine=ui.presetGroup.value==="mine";
    const id=!mine&&original?.id||null;
    if(id!==keySongId){keySongId=id;keyControl.setSong(id?original:null);}else keyControl.refresh();
    const item=mine?original:keyControl.song;
    ui.presetChoiceBox.hidden=!options.length;
    ui.loadPreset.hidden=!item;
    setActionState(locked());
    putCameraText(ui.loadPreset,mine ? "Load preset" : "Load finger assignments");
    ui.songWorkspace.hidden=mine || !item;
    putCameraText(ui.songWorkspace,item?.id==="kimseye-etmem-sikayet" ? "Open full score" : "Open on stage");
    ui.deletePreset.hidden=!mine || !item;
    ui.confirmDeletePreset.hidden=true;
    ui.updatePreset.hidden=!loadedID || !store?.list().some(item=>item.id===loadedID);
    ui.presetDescription.textContent=!item ? (mine ? cameraText("Your named song and instrument setups will appear here.") : "")
      : mine ? cameraText(item.setup.kind==="repertoire" ? cameraText("Saved repertoire bank and performance settings.") : item.setup.kind==="song" ? "Score performance with your tuning and accompaniment banks." : "Saved instrument and chord assignments.")
      : [songKeyCaption(item,cameraLanguage),item.meter,songTempoLabel(item,cameraLanguage),
        drumStyleLabel(songRhythm(item)?.style,cameraLanguage),
        JSON.stringify(normalizeSongKey(original))===JSON.stringify(item.songKey) ? item.description?.[cameraLanguage] || item.description?.en : ''].filter(Boolean).join(" · ");
    const chords=item?.chords ? initialFingerBank(item) : item?.setup?.assignments || [];
    ui.presetVoices.replaceChildren(...chords.map((chord,index)=>{
      const li=document.createElement("li"); li.textContent=chord.label || chord.name || "Chord "+(index+1); return li;
    }));
    const source=mine ? findRepertoireSong(item?.setup?.pieceId || item?.setup?.handSets?.id || item?.setup?.draft?.songId)?.source : item?.source;
    ui.presetSource.hidden=!source?.url;
    if(source?.url){ui.presetSource.href=source.url; ui.presetSource.textContent=source.label;}
    else {ui.presetSource.removeAttribute("href"); ui.presetSource.textContent="";}
    ui.presetTempoSource.hidden=!item?.tempoSource?.url;
    if(item?.tempoSource?.url){ui.presetTempoSource.href=item.tempoSource.url;ui.presetTempoSource.textContent=cameraText("Tempo source")+" · "+item.tempoSource.label;}
    else {ui.presetTempoSource.removeAttribute("href");ui.presetTempoSource.textContent="";}
  }
  function worldSongs() {
    return availableSongs().filter(item=>item.category==="turkish" || item.category==="world" || item.style==="microtonal-jazz");
  }
  function traditions() {
    const previous=ui.presetTradition.value;
    const groups=[...new Set(worldSongs().map(item=>item.country || item.tradition))].filter(Boolean);
    ui.presetTradition.replaceChildren(new Option(cameraText("Choose a tradition"),""),
      ...groups.map(group=>new Option(cameraText(group),group)));
    if (groups.includes(previous)) ui.presetTradition.value=previous;
  }
  function list(wanted) {
    const group=ui.presetGroup.value,query=ui.presetSearch.value.trim();
    ui.presetTraditionBox.hidden=group!=="world";
    options=group==="mine" ? store?.list() || [] : group==="world"
      ? worldSongs().filter(item=>ui.presetTradition.value ? (item.country || item.tradition)===ui.presetTradition.value : Boolean(query))
      : availableSongs().filter(item=>group==="all" || (!group && query) || (group==="imported"?item.origin==="imported":item.category===group));
    const scaleIds=group==="mine" ? [] : [...new Set(options.map(item=>item.scaleId))];
    const selectedScale=scaleIds.includes(ui.presetScaleFilter.value) ? ui.presetScaleFilter.value : "";
    ui.presetScaleFilterBox.hidden=scaleIds.length<2;
    ui.presetScaleFilter.replaceChildren(new Option(cameraText("All scales"),""),
      ...scaleIds.map(id=>new Option(cameraText(studioScales[id].label),id)));
    ui.presetScaleFilter.value=selectedScale;
    if (selectedScale) options=options.filter(item=>item.scaleId===selectedScale);
    options=options.filter(item=>matchesSongSearch(item,query));
    ui.presetResults.textContent=options.length?options.length+" "+cameraText("results"):
      !query && (!group || (group==="world"&&!ui.presetTradition.value)) ? "" : cameraText("No matching presets.");
    ui.presetChoice.replaceChildren();
    if (group==="mine") {
      for (const item of options) ui.presetChoice.add(new Option(item.name,item.id));
    } else {
      for (const [kind,label] of [["song","Songs"],["arrangement","Song arrangements"],["study","Scale studies"]]) {
        const entries=options.filter(item=>(item.kind || "song")===kind);
        if (!entries.length) continue;
        const optgroup=document.createElement("optgroup");
        optgroup.label=cameraText(label);
        optgroup.append(...entries.map(item=>new Option(songTitle(item),item.id)));
        ui.presetChoice.append(optgroup);
      }
    }
    if (options.some(item=>item.id===wanted)) ui.presetChoice.value=wanted;
    describe();
  }
  function showError(problem) { notice(problem.message || "Device storage is unavailable.",true); }
  const loaded = (id,name)=>{
    loadedID=id;
    ui.activePreset.dataset.personal=String(Boolean(id));
    ui.activePreset.textContent=(cameraLanguage==="tr"?"Yüklü · ":"Loaded · ")+name;
    ui.presetName.value=name;
  };
  window.addEventListener("tihulu-camera-language",()=>{
    importer.refresh();
    traditions(); list(ui.presetChoice.value);
    if(ui.activePreset.textContent) ui.activePreset.textContent=ui.activePreset.textContent.replace(/^(Loaded|Yüklü) · /,cameraLanguage==="tr"?"Yüklü · ":"Loaded · ");
  });
  traditions();
  ui.openPresets.addEventListener("click",()=>{
    notice("");
    try {
      const mine=store?.list() || [];
      if (loadedID || (!ui.presetGroup.value && mine.length)) ui.presetGroup.value="mine";
      list(loadedID);
      if(locked()) notice(lockMessage);
    } catch(problem){store=null;ui.presetGroup.value="";list();showError(problem);}
    ui.presetDialog.showModal();
  });
  ui.closePresets.addEventListener("click",()=>ui.presetDialog.close());
  for (const field of [ui.presetGroup,ui.presetTradition]) field.addEventListener("change",()=>{
    ui.presetScaleFilter.value="";notice("");list();
  });
  ui.presetScaleFilter.addEventListener("change",()=>{notice("");list();});
  ui.presetSearch.addEventListener("input",()=>{notice("");list();});
  window.addEventListener("tihulu-song-import-changed",()=>{
    if(ui.presetDialog.open)list(ui.presetChoice.value);
  });
  const importer=mountSongImport(ui.presetImport,{language:()=>cameraLanguage,onImported(song){
    ui.presetGroup.value="imported";ui.presetSearch.value="";ui.presetScaleFilter.value="";
    traditions();list(song.id);
  }});
  ui.presetChoice.addEventListener("change",()=>{notice("");describe();});
  async function load(score=false) {
    const item=ui.presetGroup.value==='mine'?selected():keyControl.song;
    if(!item || pending || locked()) return;
    pending=true; describe();
    try {
      const mine=ui.presetGroup.value==="mine";
      await apply(score ? {kind:"perform",item} : mine ? item.setup : {kind:"factory",item});
      loaded(mine ? item.id : null,item.name || songTitle(item)+' · '+songKeyCaption(item,cameraLanguage));
      ui.presetDialog.close();
    } catch(problem){showError(problem);}
    finally {pending=false;describe();}
  }
  ui.loadPreset.addEventListener("click",()=>load());
  ui.songWorkspace.addEventListener("click",()=>load(true));
  function save(update) {
    if (pending || locked()) return;
    try {
      const name=cleanName(ui.presetName.value);
      const id=requireStore().save(name,capture(),update ? loadedID : undefined);
      loaded(id,name);ui.presetGroup.value="mine";list(id);
      notice("Saved to My presets on this device.");
    } catch(problem){showError(problem);}
  }
  ui.savePreset.addEventListener("click",()=>save(false));
  ui.updatePreset.addEventListener("click",()=>save(true));
  ui.deletePreset.addEventListener("click",()=>{
    ui.deletePreset.hidden=true; ui.confirmDeletePreset.hidden=false;
    notice(cameraLanguage==="tr" ? "“"+selected().name+"” Presetlerim’den silinsin mi?" : 'Delete “'+selected().name+'” from My presets?');
  });
  ui.confirmDeletePreset.addEventListener("click",()=>{
    const id=selected()?.id;
    if(!id || ui.presetGroup.value!=="mine") return;
    try {
      requireStore().remove(id);
      if(loadedID===id) {loadedID=null; ui.activePreset.textContent="";ui.presetName.value="";}
      list();notice("Preset deleted.");
    } catch(problem){showError(problem);}
  });
  window.addEventListener("storage",event=>{
    if(event.key!==null && !event.key.startsWith(prefix)) return;
    if(ui.presetDialog.open && ui.presetGroup.value==="mine") list(ui.presetChoice.value);
  });
  return {
    formLockChanged(isLocked) {
      if (!ui.presetDialog.open) return;
      setActionState(isLocked);
      if (isLocked) notice(lockMessage);
      else if (showingLockMessage) notice("");
    },
    workspaceChanged(active) {
      if (active) {
        freePreset={id:loadedID,label:ui.activePreset.textContent,name:ui.presetName.value};
        loadedID=null;
        ui.activePreset.textContent="";
        ui.presetName.value="";
      } else if (freePreset) {
        loadedID=freePreset.id;
        ui.activePreset.dataset.personal=String(Boolean(loadedID));
        ui.activePreset.textContent=freePreset.label;
        ui.presetName.value=freePreset.name;
        freePreset=null;
      }
    }
  };
}

export function mountRepertoireStage(ui,perform) {
  let current=null, pending=false;
  const keyHost=document.createElement('div');ui.stagePieceBox.after(keyHost);
  let keySongId=null;
  const keyIdentity=item=>item.id+':'+JSON.stringify(normalizeSongKey(item,item.songKey));
  const keyControl=mountSongKey(keyHost,{language:()=>cameraLanguage,onChange:()=>render()});
  const title=item=>cameraLanguage==="tr" && item.titleTR ? item.titleTR : item.title;
  function selectOptions(field,entries,wanted) {
    field.replaceChildren(...entries.map(([id,label])=>new Option(label,id)));
    if (entries.some(([id])=>id===wanted)) field.value=wanted;
  }
  function render(wanted) {
    const collection=ui.stageCollection.value,query=ui.stageSearch.value.trim();
    const catalog=availableSongs();
    const world=catalog.filter(item=>["turkish","world"].includes(item.category) || item.style==="microtonal-jazz");
    const traditions=[...new Set(world.map(item=>item.country || item.tradition))];
    selectOptions(ui.stageTradition,[["",cameraText("Choose a tradition")],...traditions.map(id=>[id,cameraText(id)])],ui.stageTradition.value);
    ui.stageTraditionBox.hidden=collection!=="world";
    ui.stageJazzBox.hidden=collection!=="jazz";
    let items=collection==="world" ? world.filter(item=>ui.stageTradition.value ? (item.country || item.tradition)===ui.stageTradition.value : Boolean(query))
      : catalog.filter(item=>(collection==="all" || (!collection && query) || (collection==="imported"?item.origin==="imported":item.category===collection))
        && (collection!=="jazz" || !ui.stageJazzStyle.value || item.style===ui.stageJazzStyle.value));
    const ids=[...new Set(items.map(item=>item.scaleId))];
    selectOptions(ui.stageScale,[["",cameraText("All scales")],...ids.map(id=>[id,cameraText(studioScales[id].label)])],ui.stageScale.value);
    ui.stageScaleBox.hidden=ids.length<2;
    if (ui.stageScale.value) items=items.filter(item=>item.scaleId===ui.stageScale.value);
    items=items.filter(item=>matchesSongSearch(item,query));
    ui.stageResults.textContent=items.length?items.length+" "+cameraText("results"):
      !query && (!collection || (collection==="world"&&!ui.stageTradition.value)) ? "" : cameraText("No matching presets.");
    const piece=wanted??ui.stagePiece.value;
    ui.stagePiece.replaceChildren();
    for (const [kind,label] of [["song","Songs"],["arrangement","Song arrangements"],["study","Scale studies"]]) {
      const entries=items.filter(item=>(item.kind || "song")===kind);
      if (!entries.length) continue;
      const group=document.createElement("optgroup");group.label=cameraText(label);
      group.append(...entries.map(item=>new Option(title(item),item.id)));ui.stagePiece.append(group);
    }
    if (items.some(item=>item.id===piece)) ui.stagePiece.value=piece;
    const selected=items.find(item=>item.id===ui.stagePiece.value);
    if((selected?.id||null)!==keySongId){keySongId=selected?.id||null;keyControl.setSong(selected);}else keyControl.refresh();
    ui.stagePieceBox.hidden=!items.length;ui.performPiece.hidden=!items.length;
    ui.performPiece.disabled=pending || (!ui.songPanel.hidden && keyControl.song && current===keyIdentity(keyControl.song));
  }
  function show() {
    ui.repertoireStage.hidden=false;
    ui.openStage.setAttribute("aria-expanded","true");
    render();
  }
  ui.openStage.addEventListener("click",()=>{
    show();ui.stageBrowser.open=true;
    ui.stageCollection.focus();
  });
  ui.freeWorkspace.addEventListener("click",()=>{
    if (ui.songPanel.hidden) hide();
  });
  function hide() {
    ui.repertoireStage.hidden=true;ui.openStage.setAttribute("aria-expanded","false");
  }
  for (const field of [ui.stageCollection,ui.stageTradition,ui.stageJazzStyle,ui.stageScale,ui.stagePiece]) field.addEventListener("change",()=>{
    if ([ui.stageCollection,ui.stageTradition,ui.stageJazzStyle].includes(field)) ui.stageScale.value="";
    ui.stageNotice.hidden=true;render();
  });
  ui.stageSearch.addEventListener("input",()=>{ui.stageNotice.hidden=true;render();});
  ui.performPiece.addEventListener("click",async()=>{
    const item=keyControl.song;
    if (!item || pending) return;
    pending=true;render();ui.stageNotice.hidden=true;
    try { await perform(item); }
    catch(problem) { putCameraText(ui.stageNotice,problem.message);ui.stageNotice.hidden=false; }
    finally { pending=false;render(); }
  });
  window.addEventListener("tihulu-camera-language",()=>render());
  window.addEventListener("tihulu-song-import-changed",()=>{
    if(!ui.repertoireStage.hidden)render();
  });
  return { hide,selected(item) {
    current=keyIdentity(item);
    keySongId=item.id;keyControl.setSong(item,item.songKey);
    if (ui.stagePiece.value===item.id) { show();ui.stageBrowser.open=false;return; }
    ui.stageSearch.value="";
    ui.stageCollection.value=item.origin==="imported"?"imported":item.category==="turkish" ? "world" : item.category;
    ui.stageJazzStyle.value=item.style==="microtonal-jazz" ? item.style : "";
    render();
    if (ui.stageCollection.value==="world") ui.stageTradition.value=item.country || item.tradition;
    ui.stageScale.value="";render(item.id);
    keySongId=item.id;keyControl.setSong(item,item.songKey);
    show();ui.stageBrowser.open=false;
  }};
}
