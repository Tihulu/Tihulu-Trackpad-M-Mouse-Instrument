// SPDX-License-Identifier: AGPL-3.0-or-later
import {parseFreePitches} from "./free-pitches.140ffb0b616d2f1ca8baefa5931373cd1bf7abb2.mjs";

// The editable draft never replaces a sounding assignment until Apply.
export function createFreeAssignments({after,language,noteName,onAssign}) {
  function node(tag,parent,id) {
    const el=document.createElement(tag);
    if(id)el.id="free"+id;
    if(tag==="button")el.type="button";
    parent?.append(el);
    return el;
  }
  const box=node("details",null,"Assignments");
  box.className="freeAssignments";
  after.after(box);
  const summary=node("summary",box);
  const panel=node("fieldset",box);
  const field=(tag,id,parent=panel)=>{
    const label=node("label",parent);
    const caption=node("span",label);
    const input=node(tag,label,id);
    return {label,caption,input};
  };
  const destination=field("select","Target");
  const current=node("p",panel,"Current");
  const pair=node("div",panel);pair.className="freePair";
  const kind=field("select","Kind",pair),octave=field("select","Octave",pair);
  octave.input.replaceChildren(...Array.from({length:11},(_,i)=>new Option(String(i-1),String(i-1))));
  octave.input.value="4";
  const value=field("input","Value");
  value.input.type="text";value.input.maxLength=240;value.input.spellcheck=false;
  value.input.autocomplete="off";value.input.autocapitalize="off";
  const keys=node("div",panel,"Keys");
  const notes=["C","C#","D","Eb","E","F","F#","G","Ab","A","Bb","B"];
  const quality=field("select","Quality");
  const preview=node("p",panel,"Preview");preview.setAttribute("role","status");
  const actions=node("div",panel);actions.className="freeActions";
  const apply=node("button",actions,"Apply"),reset=node("button",actions,"Reset");
  const help=node("p",panel,"Help");
  let destinations=[],selected=null,locked=true,lang="",lastKey="",previous="",previousLayout="";
  const t=(en,tr,de)=>lang==="tr"?tr:lang==="de"?de:en;
  const melody=()=>selected?.role==="note";
  const isChord=()=>kind.input.value==="chord";
  const pitchList=notes=>notes.map(n=>noteName(n.midi+n.cents/100)).join(" · ");
  function parse() {
    const slot=parseFreePitches(kind.input.value,value.input.value.trim(),Number(octave.input.value));
    if(melody() && slot.notes.length!==1)throw Object.assign(Error(),{code:"single"});
    return slot;
  }
  function renderDraft() {
    quality.label.hidden=!isChord();
    value.caption.textContent=isChord()?t("Chord symbol","Akor adı","Akkordsymbol"):t("Notes or MIDI numbers","Notalar veya MIDI numaraları","Noten oder MIDI-Nummern");
    value.input.placeholder=isChord()?"F#m7   ·   Bb   ·   D/F#":melody()?"C#4   ·   61   ·   Eb4-15":"C4 E4 G4   ·   60 64 67";
    help.textContent=melody()
      ?t("One note per lane. Choose Chords in Play with for multiple notes.","Her şeride bir nota ata. Birden çok nota için çalma modundan Akorlar’ı seç.","Eine Note pro Spur. Für mehrere Noten den Akkordmodus wählen.")
      :t("Fixed pitches stay the same when the scale or root changes. Enter up to 12 notes, e.g. C4 E4-12 G4.","Dizi veya kök ses değişse de atadığın sesler aynı kalır. En çok 12 nota yazabilirsin. Örnek C4 E4-12 G4.","Feste Tonhöhen bleiben bei Tonleiterwechsel erhalten. Bis zu 12 Noten eingeben, etwa C4 E4-12 G4.");
    const raw=value.input.value.trim();
    preview.dataset.error="false";preview.textContent="";
    apply.disabled=true;
    if(!raw)return;
    try {
      const result=parse();
      preview.textContent=pitchList(result.notes);
      apply.disabled=locked||!selected;
    } catch(error) {
      preview.dataset.error="true";
      preview.textContent=error.code==="single"?t("Choose a single note.","Tek bir nota seç.","Eine Note auswählen."):
        error.code==="range"?t("Keep all pitches within MIDI 0–127.","Sesler MIDI 0–127 aralığında olmalı.","MIDI-Bereich 0–127 beachten."):
        error.code==="limit"?t("Use up to 12 notes.","En fazla 12 nota kullan.","Maximal 12 Noten verwenden."):
        isChord()?t("Enter a chord such as F#m7.","F#m7 gibi bir akor yaz.","Einen Akkord wie F#m7 eingeben."):
        t("Enter notes such as C4 or C4 Eb4 G4.","C4 veya C4 Eb4 G4 gibi notalar yaz.","Noten wie C4 oder C4 Eb4 G4 eingeben.");
    }
  }
  function changeTarget(clear) {
    selected=destinations.find(d=>d.key===destination.input.value);
    if(!selected)return;
    if(clear)value.input.value="";
    const fixed=t("Fixed","Sabit","Fest"),relative=t("From scale","Diziden","Tonleiter");
    current.textContent=(selected.fixed?fixed:relative)+" · "+(selected.pitches.map(noteName).join(" · ")||"—");
    reset.disabled=locked||!selected.fixed;
    kind.input.disabled=melody();
    if(melody())kind.input.value="notes";
    renderDraft();
  }
  function useRoot(name) {
    value.input.value=name+quality.input.value;
    renderDraft();
  }
  for(const name of notes) {
    const key=node("button",keys);
    key.textContent=name.replace("#","♯").replace("b","♭");
    key.addEventListener("click",()=>{
      if(locked)return;
      if(isChord()){useRoot(name);return;}
      const token=name+octave.input.value;
      const parts=melody()?[]:value.input.value.trim().split(/[\s,]+/).filter(Boolean);
      const index=parts.indexOf(token);
      if(index<0)parts.push(token);else parts.splice(index,1);
      value.input.value=parts.join(" ");
      renderDraft();
    });
  }
  quality.input.addEventListener("change",()=>{
    const match=/^[a-gA-G][#♯b♭]?/.exec(value.input.value.trim());
    if(match)useRoot(match[0]);
  });
  destination.input.addEventListener("change",()=>changeTarget(true));
  kind.input.addEventListener("change",()=>{value.input.value="";renderDraft();});
  octave.input.addEventListener("change",renderDraft);
  value.input.addEventListener("input",renderDraft);
  function commit(clear) {
    if(locked||!selected||(clear?reset.disabled:apply.disabled))return;
    try {
      const slot=clear?null:parse();
      onAssign(selected,slot);
      value.input.value="";
      renderDraft();
      preview.textContent=clear?t("Scale restored.","Diziye dönüldü.","Tonleiter wieder aktiv."):t("Assigned","Atandı","Zugewiesen")+" · "+pitchList(slot.notes);
    } catch(error) {
      preview.dataset.error="true";
      preview.textContent=error.message;
    }
  }
  apply.addEventListener("click",()=>commit(false));
  reset.addEventListener("click",()=>commit(true));
  value.input.addEventListener("keydown",event=>{
    if(event.key==="Enter"&&!event.isComposing){event.preventDefault();commit(false);}
  });
  function localize(){
    summary.textContent=t("Assign any note or chord","Serbest nota veya akor ata","Noten oder Akkorde frei zuweisen");
    destination.caption.textContent=t("Assign to","Atanacak yer","Ziel");
    kind.caption.textContent=t("Input","Giriş","Eingabe");
    octave.caption.textContent=t("Octave","Oktav","Oktave");
    quality.caption.textContent=t("Chord type","Akor türü","Akkordtyp");
    apply.textContent=t("Assign","Ata","Zuweisen");
    reset.textContent=t("Use scale","Diziye dön","Tonleiter");
    const mode=kind.input.value,q=quality.input.value;
    kind.input.replaceChildren(new Option(t("Notes","Notalar","Noten"),"notes"),new Option(t("Chord","Akor","Akkord"),"chord"));
    kind.input.value=mode||"notes";
    quality.input.replaceChildren(...["","m","7","maj7","m7","sus2","sus4","5","dim","aug","6","m6","9","maj9","m9","add9"].map(s=>new Option(s||t("Major","Majör","Dur"),s)));
    quality.input.value=q;
  }
  function refresh({items,disabled,layout}) {
    locked=disabled;
    panel.disabled=locked;
    box.hidden=!items.length;
    if(box.hidden){selected=null;previous="";previousLayout="";return;}
    const locale=language(),updated=locale!==lang;
    if(updated){lang=locale;localize();}
    destinations=items;
    const signature=JSON.stringify(items);
    if(!updated && previous===signature && previousLayout===layout){
      if(selected){apply.disabled=locked||!value.input.value.trim()||preview.dataset.error==="true";reset.disabled=locked||!selected.fixed;}
      return;
    }
    const old=destination.input.value;
    const options=items.map(item=>{
      const group=item.role==="finger"?t("Finger","Parmak","Finger"):t("Lane","Şerit","Spur");
      return new Option(group+" "+(item.index+1)+" · "+(item.fixed?"✓ ":"")+(item.label||"—"),item.key);
    });
    destination.input.replaceChildren(...options);
    if(items.some(d=>d.key===old))destination.input.value=old;
    lastKey=destination.input.value;
    changeTarget(previousLayout!==layout||lastKey!==old);
    previous=signature;previousLayout=layout;
  }
  function focus(key){
    if(locked||box.hidden||!destinations.some(i=>i.key===key))return;
    box.open=true;
    const changed=destination.input.value!==key;
    destination.input.value=key;
    changeTarget(changed);value.input.focus();
  }
  return {refresh,focus};
}
