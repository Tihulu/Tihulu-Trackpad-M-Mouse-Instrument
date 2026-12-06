import {SONG_REPERTOIRE} from "./song-repertoire.b4d492c8d63bc0fb323bed2b8649798171874889.mjs";

const prefix = "tihulu.handStudio.presets.v1.";
const viewKey = "tihulu.handStudio.view.v1";
const maximumBytes = 128 * 1024;
const maximumPresets = 64;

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
        if (item.version === 1 && ["instrument","song"].includes(item.setup?.kind))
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
  let options=[],loadedID=null,pending=false;

  function view(mode, persist) {
    document.body.dataset.view=mode;
    ui.basicView.setAttribute("aria-pressed",String(mode==="basic"));
    ui.proView.setAttribute("aria-pressed",String(mode==="pro"));
    if (persist) { try { localStorage.setItem(viewKey,mode); } catch { /* Session only. */ } }
  }
  try { view(localStorage.getItem(viewKey)==="pro"?"pro":"basic",false); } catch { view("basic",false); }
  ui.basicView.addEventListener("click",()=>view("basic",true));
  ui.proView.addEventListener("click",()=>view("pro",true));

  function notice(message,error=false) {
    ui.presetNotice.textContent=message;
    ui.presetNotice.dataset.error=String(error);
  }
  function requireStore() {
    if (!store) throw Error("Device storage is unavailable. This preset could not be saved.");
    return store;
  }
  function selected() { return options.find(item=>item.id===ui.presetChoice.value); }
  function describe() {
    const item=selected(), mine=ui.presetGroup.value==="mine";
    ui.presetChoiceBox.hidden=!options.length;
    ui.loadPreset.hidden=!item;
    ui.loadPreset.disabled=pending || locked();
    ui.deletePreset.hidden=!mine || !item;
    ui.confirmDeletePreset.hidden=true;
    ui.updatePreset.hidden=!loadedID || !store?.list().some(item=>item.id===loadedID);
    ui.updatePreset.disabled=ui.savePreset.disabled=locked() || pending;
    ui.presetDescription.textContent=!item ? "Your named song and instrument setups will appear here."
      : mine ? (item.setup.kind==="song" ? "Score performance with your tuning and accompaniment banks." : "Saved instrument and chord assignments.")
      : item.meter+" · "+item.description.en;
    const chords=item?.chords || item?.setup?.assignments || [];
    ui.presetVoices.replaceChildren(...chords.map((chord,index)=>{
      const li=document.createElement("li"); li.textContent=chord.label || chord.name || "Chord "+(index+1); return li;
    }));
    ui.presetSource.hidden=!item?.source;
    if(item?.source){ui.presetSource.href=item.source.url; ui.presetSource.textContent=item.source.label;}
    else {ui.presetSource.removeAttribute("href"); ui.presetSource.textContent="";}
  }
  function list(wanted) {
    const group=ui.presetGroup.value;
    options=group==="mine" ? store?.list() || [] : SONG_REPERTOIRE.filter(item=>item.category===group);
    ui.presetChoice.replaceChildren(...options.map(item=>new Option(item.title || item.name,item.id)));
    if (options.some(item=>item.id===wanted)) ui.presetChoice.value=wanted;
    describe();
  }
  function showError(problem) { notice(problem.message || "Device storage is unavailable.",true); }
  const loaded = (id,name)=>{
    loadedID=id;
    ui.activePreset.textContent="Loaded · "+name;
    ui.presetName.value=name;
  };
  ui.openPresets.addEventListener("click",()=>{
    notice("");
    try {
      const mine=store?.list() || [];
      ui.presetGroup.value=mine.length ? "mine" : "turkish";
      list(loadedID);
      if(locked()) notice("Stop & release to load or save a setup.");
    } catch(problem){store=null;ui.presetGroup.value="turkish";list();showError(problem);}
    ui.presetDialog.showModal();
  });
  ui.closePresets.addEventListener("click",()=>ui.presetDialog.close());
  ui.presetGroup.addEventListener("change",()=>{notice("");list();});
  ui.presetChoice.addEventListener("change",()=>{notice("");describe();});
  ui.loadPreset.addEventListener("click",async()=>{
    const item=selected();
    if(!item || pending || locked()) return;
    pending=true; describe();
    try {
      const mine=ui.presetGroup.value==="mine";
      await apply(mine ? item.setup : {kind:"factory",item});
      loaded(mine ? item.id : null,item.name || item.title);
      ui.presetDialog.close();
    } catch(problem){showError(problem);}
    finally {pending=false;describe();}
  });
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
    notice('Delete “'+selected().name+'” from My presets?');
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
}
