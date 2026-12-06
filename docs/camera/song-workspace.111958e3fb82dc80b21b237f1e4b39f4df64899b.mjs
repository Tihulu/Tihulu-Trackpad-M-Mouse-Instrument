import {putCameraText,translateControls} from "./camera-language.111958e3fb82dc80b21b237f1e4b39f4df64899b.mjs";
import {createSongTransport} from "./song-player.111958e3fb82dc80b21b237f1e4b39f4df64899b.mjs";
import {createChordNoteEditor,createChordOctavePicker} from "./chord-note-editor.111958e3fb82dc80b21b237f1e4b39f4df64899b.mjs";
import {createSongDraft,normalizeSongDraft,compileSong,songStyles,songTunings,songMeters,songNotes,
  tuningOffsets,songChordDefinition,songChordPitches,setSongChord} from "./song-library.111958e3fb82dc80b21b237f1e4b39f4df64899b.mjs";

const pitchNames = ["C","C♯","D","E♭","E","F","F♯","G","A♭","A","B♭","B"];
const rounded = value => Number(value.toFixed(2));
const signed = value => (value > 0 ? "+" : "") + rounded(value);
function pitchLabel(pitch) {
  const midi = Math.round(pitch);
  return pitchNames[midi % 12] + (Math.floor(midi / 12)-1) + " " + signed((pitch-midi)*100) + "¢";
}
function minutes(seconds) {
  const value = Math.max(0,Math.floor(seconds));
  return Math.floor(value/60) + ":" + String(value%60).padStart(2,"0");
}

export function createSongWorkspace({element,acquireOutput,stopAll,startCamera,onConfiguration,onBank,onActive,isBusy,
  canStartCamera=()=>true,hasReleaseDebt=()=>false}) {
  const ui = Object.fromEntries([...element.querySelectorAll("[id]")].map(node => [node.id,node]));
  const freeButton = document.getElementById("freeWorkspace");
  const songButton = document.getElementById("songWorkspace");
  let active = false, draft = createSongDraft(), song = compileSong(draft);
  let transport = null, output = null, starting = false, error = "", cameraPitches = [], generation=0;
  let position = 0, currentBank = "main", lastEvent = null, lastBeat = -1;
  let sectionButtons = [], progressionButtons = [], bankButtons = [];
  let bankReleases=[];
  const auditionNotes = new Map();
  const selectedNotes = new Set([55]);
  let chordError="",notice="",switching=false,loadSequence=0;
  const tuningErrors=new Map();
  const blockingError=()=>error || chordError || [...tuningErrors.values()][0] || "";
  const tuningFields = new Map();
  const noteEditor = createChordNoteEditor({id:"song-chord",onChange:definition => {
    updateDraft(setSongChord(draft,ui.songEditBank.value,Number(ui.songEditFinger.value),
      {...definition,name:ui.songChordName.value}));
  },onError:message => { chordError=message; refresh(); }});
  const register=createChordOctavePicker({id:"song-chord-octave",onChange(offset) {
    try {
      noteEditor.setOctaveOffset(offset);
      noteEditor.setName(ui.songChordName.value);
      const next=noteEditor.read();
      chordError="";
      updateDraft(setSongChord(draft,ui.songEditBank.value,Number(ui.songEditFinger.value),next));
    } catch (problem) { chordError=problem.message; refresh(); }
  }});
  ui.songChordEditor.append(register.element,noteEditor.element);

  function choices(select,values) {
    select.replaceChildren(...Object.entries(values).map(([id,label]) => new Option(label,id)));
    translateControls(select);
  }
  choices(ui.songStyle,songStyles);
  choices(ui.songTuning,songTunings);
  choices(ui.songMeter,Object.fromEntries(Object.entries(songMeters).map(([id,value]) => [id,value.label])));
  ui.songEditFinger.replaceChildren(...Array.from({length:5},(_,index) => new Option((index+1)+" fingers",String(index+1))));
  ui.songEditFinger.options[0].textContent = "1 finger";
  ui.songLoop.append(...song.sections.map(section => new Option(section.label,section.id)));

  for (const note of songNotes) {
    const label = document.createElement("label");
    label.textContent = note.label;
    const input = document.createElement("input");
    input.id = "song-tuning-" + note.pitchClass;
    input.type = "number"; input.min="-200"; input.max="200"; input.step=".01";
    input.setAttribute("aria-label",note.label + " cents from equal temperament");
    label.append(input);
    ui.songTuningNotes.append(label);
    tuningFields.set(note.pitchClass,input);
    input.addEventListener("change",() => {
      const copy = structuredClone(draft);
      try {
        if (input.value.trim() === "") throw new RangeError("Enter a cent value for every tuning note.");
        copy.centAdjustments[note.pitchClass] = Number(input.value)-tuningOffsets(draft.tuning)[note.pitchClass];
        const checked=normalizeSongDraft(copy);
        tuningErrors.delete(note.pitchClass); input.removeAttribute("aria-invalid");
        updateDraft(checked);
      } catch (problem) {
        tuningErrors.set(note.pitchClass,problem.message); input.setAttribute("aria-invalid","true"); refresh();
      }
    });
  }

  function cameraLayout() {
    if (ui.songMode.value === "both" || (ui.songMode.value === "chords" && ui.songOtherHand.value === "melody"))
      return "fingerChordMelody";
    if (ui.songMode.value === "chords") return ui.songOtherHand.value === "helper" ? "fingerChordHelper" : "expressiveChords";
    return "note";
  }

  function configureCamera() {
    if (!active || isBusy() || transport || starting) return;
    onConfiguration({layout:cameraLayout(),song,bank:song.banks[currentBank],
      cameraEnabled:!["listen","melodyOnly"].includes(ui.songMode.value)});
  }

  function modeSettings() {
    const mode = ui.songMode.value;
    return {playMelody:["listen","melodyOnly"].includes(mode) || (mode === "chords" && ui.songOtherHand.value !== "melody"),
      playAccompaniment:["listen","melody"].includes(mode)};
  }

  function loopSettings() {
    const section = song.sections.find(entry => entry.id === ui.songLoop.value);
    return section ? {startTick:section.startTick,endTick:section.endTick} : null;
  }

  function refresh() {
    const locked = Boolean(transport || starting || isBusy());
    for (const input of [ui.songStyle,ui.songTuning,ui.songMeter,ui.songDoubling,ui.songMode,ui.songOtherHand,
      ui.songEditBank,ui.songEditFinger,ui.songChordName,ui.songLoad,ui.songReset,...tuningFields.values()]) input.disabled=locked;
    noteEditor.setDisabled(locked);
    register.select.disabled=locked;
    ui.songPlay.disabled = starting || hasReleaseDebt() || Boolean(blockingError()) || Boolean(transport?.snapshot.playing || transport?.snapshot.pending);
    putCameraText(ui.songStop,hasReleaseDebt() ? "Retry MIDI release" : "Stop & release");
    ui.songPause.disabled = !transport?.snapshot.playing;
    ui.songSave.disabled = Boolean(blockingError());
    ui.songOtherHandBox.hidden = ui.songMode.value !== "chords";
    ui.songCamera.hidden = ["listen","melodyOnly"].includes(ui.songMode.value);
    ui.songCamera.disabled = starting || Boolean(blockingError()) || !canStartCamera();
    ui.songDoublingBox.hidden = draft.style !== "traditional";
    putCameraText(ui.songEditStatus,blockingError() || notice || (locked ? "Stop & release to edit tuning and voicings." : ""));
    const hints = {
      listen:"Play the full score with the selected accompaniment through this device.",
      melody:"The accompaniment plays automatically. Start the camera and pinch to play the melody.",
      chords:"Start the camera and show 1–5 fingers for the displayed assignments. The section bank follows the score.",
      both:"The left-side hand chooses chords with 1–5 fingers. The right-side hand pinches melody notes. Swap hands in camera settings.",
      melodyOnly:"Listen to the score melody and follow the sounding notes. Choose a phrase loop to practise it."
    };
    putCameraText(ui.songModeHint,hints[ui.songMode.value]);
  }

  function renderEditor() {
    const definition = songChordDefinition(draft,ui.songEditBank.value,Number(ui.songEditFinger.value));
    ui.songChordName.value = definition.name;
    noteEditor.setValue(definition);
    register.update(definition,{},false);
    ui.songChordPreview.textContent = songChordPitches(definition).map(pitchLabel).join(" · ");
  }

  function updateDraft(candidate) {
    try {
      const normalized = normalizeSongDraft(candidate);
      const compiled = compileSong(normalized);
      draft=normalized; song=compiled; error="";
      renderDraft();
      configureCamera();
    } catch (problem) { error=problem.message; refresh(); }
  }

  function renderDraft() {
    ui.songStyle.value=draft.style; ui.songTuning.value=draft.tuning; ui.songMeter.value=draft.meter;
    ui.songTempo.value=String(draft.tempo); ui.songDoubling.checked=draft.melodicDoubling;
    ui.songSeek.max=String(song.lengthTicks-1);
    const offsets = tuningOffsets(draft.tuning);
    for (const [pitchClass,input] of tuningFields)
      if (!tuningErrors.has(pitchClass)) input.value = String(rounded(offsets[pitchClass]+draft.centAdjustments[pitchClass]));
    putCameraText(ui.songTuningHint,draft.tuning === "score53"
      ? "Score coordinates use 53 equal divisions. F♯ is −13.21 cents. The meyan E is one comma flat. Each voice adds its own adjustment."
      : draft.tuning === "aeu" ? "Published Arel–Ezgi–Uzdilek ratios define this theoretical reference. The score spellings select the corresponding notes."
      : draft.tuning === "proposal53" ? "This comparison uses the initial F♯ proposal at +9.43 cents. The score reference uses −13.21 cents."
      : "Every pitch class starts at equal temperament. The individual cent fields remain editable.");
    bankButtons=[];
    renderEditor(); renderProgression(); renderBeats(); renderAudition();
    renderState({tick:position,playing:false}); refresh();
  }

  function renderProgression() {
    const barTicks=song.ticksPerQuarter*song.meter.numerator*4/song.meter.denominator;
    ui.songSections.replaceChildren(); sectionButtons=[];
    ui.songProgression.replaceChildren(); progressionButtons=[];
    for (const section of song.sections) {
      const button = document.createElement("button");
      button.type="button"; button.textContent=section.label;
      button.addEventListener("click",() => seek(section.startTick));
      ui.songSections.append(button); sectionButtons.push({section,button});
      const group = document.createElement("section");
      const heading = document.createElement("h3");
      heading.textContent=section.label + " · bars " + section.firstBar + "–" + section.lastBar;
      group.append(heading);
      for (const event of song.accompaniment.filter(event => event.tick>=section.startTick && event.tick<section.endTick)) {
        // Melodic doubling subdivides an accompaniment without changing the displayed assignment.
        const previous=progressionButtons.at(-1)?.event;
        if (previous?.bankId===event.bankId && previous.finger===event.finger &&
            Math.floor(previous.tick/barTicks)===Math.floor(event.tick/barTicks)) continue;
        const chordButton=document.createElement("button");
        chordButton.type="button";
        const title=document.createElement("strong"),detail=document.createElement("small");
        title.textContent=event.label;
        detail.textContent="Bar "+(Math.floor(event.tick/barTicks)+1)+" · "+event.finger+(event.finger===1?" finger":" fingers");
        chordButton.append(title,detail);
        chordButton.addEventListener("click",()=>seek(event.tick));
        group.append(chordButton); progressionButtons.push({event,button:chordButton});
      }
      ui.songProgression.append(group);
    }
  }

  function renderBeats() {
    ui.songBeats.replaceChildren(...song.meter.pattern.map(stroke => {
      const element=document.createElement("span");
      element.textContent=stroke.label;
      element.dataset.tick=String(stroke.tick);
      return element;
    }));
  }

  function addAuditionNote(midi) {
    const key=auditionNotes.get(midi);
    if (key) return key.button;
    const pitchClass=midi%12, cents=tuningOffsets(draft.tuning)[pitchClass]+draft.centAdjustments[pitchClass];
    const label=pitchNames[pitchClass]+(Math.floor(midi/12)-1)+" · "+signed(cents)+"¢";
    const button=document.createElement("button");
    button.type="button";
    button.dataset.note=String(midi);
    button.textContent=label;
    button.setAttribute("aria-label",label+". Hold to audition.");
    const release=holdToPlay(button,()=>[midi+cents/100],"tuning-"+midi);
    ui.auditionNotes.append(button);
    auditionNotes.set(midi,{button,release});
    return button;
  }
  function renderAudition() {
    for (const note of auditionNotes.values()) note.release();
    auditionNotes.clear(); ui.auditionNotes.replaceChildren();
    const notes=Array.from({length:48},(_,index)=>index+36);
    ui.auditionNote.replaceChildren(new Option("Choose a note…",""),
      ...notes.map(midi=>new Option(pitchNames[midi%12]+(Math.floor(midi/12)-1),String(midi))));
    for (const midi of selectedNotes) addAuditionNote(midi);
    ui.clearAuditionNotes.hidden=selectedNotes.size===0;
  }
  ui.auditionNote.addEventListener("change",()=>{
    if (!ui.auditionNote.value) return;
    const midi=Number(ui.auditionNote.value);
    selectedNotes.add(midi);
    ui.auditionNote.value="";
    addAuditionNote(midi).focus();
    ui.clearAuditionNotes.hidden=false;
  });
  ui.clearAuditionNotes.addEventListener("click",()=>{
    selectedNotes.clear(); renderAudition();
  });
  ui.songAudition.addEventListener("toggle",()=>{
    if (!ui.songAudition.open) for (const note of auditionNotes.values()) note.release();
  });

  function holdToPlay(button,pitches,source) {
    let pressed=false, generation=0;
    async function down(event) {
      if (event.type === "keydown" && ![" ","Enter"].includes(event.key)) return;
      if (pressed || blockingError()) return;
      event.preventDefault(); pressed=true; const token=++generation;
      if (Number.isFinite(event.pointerId)) button.setPointerCapture?.(event.pointerId);
      try {
        const acquired=await acquireOutput();
        if (!pressed || generation!==token) return;
        output=acquired;
        output.updateSource("audition:"+source,pitches(),{velocity:80,rearticulate:true});
        button.dataset.pressed="true";
      } catch (problem) {
        if (token!==generation || !pressed) return;
        putCameraText(ui.songStatus,problem.message); pressed=false;
        void stopAll(problem.message,true);
      }
    }
    function up(event={type:"release"}) {
      if (event.type === "keyup" && ![" ","Enter"].includes(event.key)) return;
      pressed=false; generation++; delete button.dataset.pressed;
      try { output?.releaseSource("audition:"+source); }
      catch (problem) { putCameraText(ui.songStatus,problem.message); void stopAll(problem.message,true); }
    }
    button.addEventListener("pointerdown",down); button.addEventListener("keydown",down);
    for (const name of ["pointerup","pointercancel","lostpointercapture","keyup","blur"]) button.addEventListener(name,up);
    return up;
  }

  function renderBank(bankId) {
    bankReleases.forEach(release => release()); bankReleases=[];
    ui.songFingerBank.replaceChildren(); bankButtons=[];
    for (const [index,chord] of song.banks[bankId].entries()) {
      const button=document.createElement("button"); button.type="button";
      const count=document.createElement("span"),label=document.createElement("strong");
      count.textContent=(index+1)+(index===0?" finger":" fingers"); label.textContent=chord.name;
      button.append(count,label);
      button.setAttribute("aria-label",count.textContent+" · "+chord.name+". Hold to audition.");
      bankReleases.push(holdToPlay(button,()=>songChordPitches(chord),"chord-"+index));
      ui.songFingerBank.append(button); bankButtons.push(button);
    }
    if (active) onBank(song.banks[bankId]);
  }

  function renderState(state) {
    const barTicks=song.ticksPerQuarter*song.meter.numerator*4/song.meter.denominator;
    position=Math.max(0,Math.min(song.lengthTicks,state.tick));
    const section=song.sections.find(section => position>=section.startTick && position<section.endTick) || song.sections.at(-1);
    const current=song.accompaniment.find(event => position>=event.tick && position<event.tick+event.duration);
    const next=song.accompaniment.find(event => event.tick>position &&
      (!current || event.finger!==current.finger || event.bankId!==current.bankId));
    ui.songSeek.value=String(position);
    ui.songTime.textContent=minutes(position/song.ticksPerQuarter*60/draft.tempo)+" / "+minutes(song.lengthTicks/song.ticksPerQuarter*60/draft.tempo);
    ui.songCurrentChord.textContent=current?.label || "Complete";
    putCameraText(ui.songCurrentFinger,current ? current.finger+(current.finger===1?" finger":" fingers") : "");
    ui.songNextChord.textContent=next?.label || "Final karar";
    putCameraText(ui.songNextFinger,next ? next.finger+(next.finger===1?" finger":" fingers") : "");
    ui.songPhrase.textContent=section.label; ui.songCue.textContent=section.cue;
    for (const {section:entry,button} of sectionButtons) {
      if (entry.id===section.id) button.setAttribute("aria-current","step");
      else button.removeAttribute("aria-current");
    }
    if (currentBank!==section.bankId || !bankButtons.length) { currentBank=section.bankId; renderBank(currentBank); }
    for (const [index,button] of bankButtons.entries()) button.dataset.current=String(current?.finger===index+1);
    const visibleEvent=[...progressionButtons].reverse().find(({event}) => event.tick<=position);
    if (visibleEvent !== lastEvent) {
      for (const {button} of progressionButtons) button.removeAttribute("aria-current");
      visibleEvent?.button.setAttribute("aria-current","step");
      if (state.playing && visibleEvent) {
        const container=ui.songProgression,box=visibleEvent.button.getBoundingClientRect(),area=container.getBoundingClientRect();
        if (box.top<area.top || box.bottom>area.bottom) container.scrollTop+=box.top-area.top-12;
      }
      lastEvent=visibleEvent;
    }
    const withinBar=position%barTicks;
    const beat=song.meter.pattern.findLastIndex(stroke => stroke.tick<=withinBar);
    if (beat!==lastBeat) {
      [...ui.songBeats.children].forEach((element,index) => { element.dataset.current=String(index===beat); });
      lastBeat=beat;
    }
    const settings=modeSettings();
    const melody=state.playing && settings.playMelody
      ? song.melody.filter(event => position>=event.tick && position<event.tick+event.duration).map(event => event.pitch) : [];
    const pitches=[...new Set([...cameraPitches,...melody,...(state.playing && settings.playAccompaniment ? current?.pitches || [] : [])])];
    putCameraText(ui.songPitches,pitches.length ? pitches.map(pitchLabel).join(" · ") : "Ready");
    if (state.playing) putCameraText(ui.songStatus,"Playing · bar "+(Math.floor(position/barTicks)+1)+" of "+Math.ceil(song.lengthTicks/barTicks));
    else if (position>=song.lengthTicks) putCameraText(ui.songStatus,"Complete · final Rast cadence released");
    refresh();
  }

  function seek(tick) {
    position=Math.max(0,Math.min(song.lengthTicks-1,tick));
    try {
      if (transport) transport.seek(position);
      else renderState({tick:position,playing:false});
    } catch (problem) {
      putCameraText(ui.songStatus,problem.message);
      void stopAll(problem.message,true);
    }
  }

  async function play() {
    if (ui.songPlay.disabled) return;
    const token=++generation;
    starting=true; refresh();
    try {
      const acquired=await acquireOutput();
      if (token!==generation || !active) return;
      output=acquired;
      if (!transport) transport=createSongTransport({song,output,onState:renderState,onError:problem => {
        putCameraText(ui.songStatus,problem?.message || String(problem));
        void stopAll("Song playback stopped. Check the output.",true);
      }});
      transport.configure({...modeSettings(),tempo:draft.tempo,loop:loopSettings(),metronome:ui.songMetronome.checked,legato:true});
      if (position>=song.lengthTicks) position=0;
      transport.seek(position);
      await transport.start();
    } catch (problem) {
      if (token===generation) {
        putCameraText(ui.songStatus,problem.message);
        await stopAll(problem.message,true);
      }
    }
    finally { if (token===generation) { starting=false; refresh(); } }
  }

  async function selectWorkspace(value) {
    if (active===value || switching) return;
    switching=true; freeButton.disabled=true; songButton.disabled=true;
    try {
      await stopAll("Stopped.");
      if (active===value) return;
      active=value; element.hidden=!value;
      freeButton.setAttribute("aria-pressed",String(!value));
      document.body.dataset.workspace=value?"song":"free";
      onActive(value); configureCamera(); refresh();
    } finally { switching=false; freeButton.disabled=false; songButton.disabled=false; }
  }
  freeButton.addEventListener("click",()=>void selectWorkspace(false));
  ui.songPlay.addEventListener("click",()=>void play());
  ui.songPause.addEventListener("click",()=>{
    try { transport?.pause(); putCameraText(ui.songStatus,"Paused · press Play song to continue"); }
    catch (problem) { void stopAll(problem.message,true); }
    refresh();
  });
  ui.songStop.addEventListener("click",()=>void stopAll("Song stopped."));
  ui.songPanic.addEventListener("click",()=>void stopAll("Panic · all owned notes and controls released."));
  ui.songCamera.addEventListener("click",()=>{ if (!ui.songCamera.disabled) void startCamera(); });
  ui.songSeek.addEventListener("input",()=>seek(Number(ui.songSeek.value)));
  for (const [element,key] of [[ui.songStyle,"style"],[ui.songTuning,"tuning"],[ui.songMeter,"meter"]])
    element.addEventListener("change",()=>updateDraft({...draft,[key]:element.value}));
  ui.songDoubling.addEventListener("change",()=>updateDraft({...draft,melodicDoubling:ui.songDoubling.checked}));
  for (const element of [ui.songMode,ui.songOtherHand]) element.addEventListener("change",()=>{ configureCamera(); refresh(); });
  ui.songTempo.addEventListener("change",()=>{
    const value=Number(ui.songTempo.value);
    if (!Number.isFinite(value) || value<30 || value>180) { ui.songTempo.value=String(draft.tempo); return; }
    draft.tempo=value; song.tempo=value; transport?.configure({tempo:value});
    renderState(transport?.snapshot || {tick:position,playing:false});
  });
  ui.songLoop.addEventListener("change",()=>{
    const loop=loopSettings(); transport?.configure({loop});
    if (loop) seek(loop.startTick);
  });
  ui.songMetronome.addEventListener("change",()=>transport?.configure({metronome:ui.songMetronome.checked}));
  for (const element of [ui.songEditBank,ui.songEditFinger]) element.addEventListener("change",()=>{
    if (chordError) notice="Unapplied note edits were discarded when changing the assignment.";
    chordError=""; renderEditor(); refresh();
  });
  ui.songChordName.addEventListener("change",()=>{
    noteEditor.setName(ui.songChordName.value);
    try { updateDraft(setSongChord(draft,ui.songEditBank.value,Number(ui.songEditFinger.value),noteEditor.read())); }
    catch (problem) { error=problem.message; refresh(); }
  });
  ui.songReset.addEventListener("click",()=>{
    position=0; ui.songLoop.value=""; tuningErrors.clear(); chordError=""; notice="";
    updateDraft(createSongDraft());
  });
  ui.songSave.addEventListener("click",()=>{
    try {
      const data=normalizeSongDraft(draft);
      const blob=new Blob([JSON.stringify(data,null,2)+"\n"],{type:"application/json"});
      const link=document.createElement("a"),url=URL.createObjectURL(blob);
      link.href=url; link.download="Tihulu-"+song.id+".json"; link.click();
      setTimeout(()=>URL.revokeObjectURL(url),1000);
      putCameraText(ui.songEditStatus,"Song preset downloaded. Load it to restore these settings.");
    } catch (problem) { error=problem.message; refresh(); }
  });
  ui.songLoad.addEventListener("change",async()=>{
    const sequence=++loadSequence;
    const file=ui.songLoad.files[0]; ui.songLoad.value="";
    if (!file || ui.songLoad.disabled) return;
    try {
      if (file.size>128*1024) throw new RangeError("Choose a song preset up to 128 KiB.");
      const content=await file.text();
      if (sequence!==loadSequence) return;
      if (isBusy() || transport || starting) throw new RangeError("Stop playback, then load the preset again.");
      const imported=normalizeSongDraft(JSON.parse(content));
      tuningErrors.clear(); chordError=""; notice=""; updateDraft(imported);
    } catch (problem) { if (sequence===loadSequence) { notice=problem.message; refresh(); } }
  });
  renderDraft();
  return {
    editFinger(count) {
      if (!active || isBusy()) return;
      ui.songEditBank.value=currentBank;
      ui.songEditFinger.value=String(count);
      ui.songEditFinger.dispatchEvent(new Event("change"));
      ui.songEditFinger.closest("details").open=true;
      ui.songEditFinger.closest(".songEdit").open=true;
      ui.songChordName.focus();
    },
    capturePreset() {
      if (blockingError()) throw Error(blockingError());
      return {kind:"song",draft:normalizeSongDraft(draft),mode:ui.songMode.value,otherHand:ui.songOtherHand.value,
        loop:ui.songLoop.value,metronome:ui.songMetronome.checked};
    },
    async loadPreset(setup) {
      const next=normalizeSongDraft(setup.draft);
      const hasOption=(element,value)=>[...element.options].some(option=>option.value===value);
      if (!hasOption(ui.songMode,setup.mode) || !hasOption(ui.songOtherHand,setup.otherHand) ||
          !hasOption(ui.songLoop,setup.loop) || typeof setup.metronome!=="boolean") throw Error("Invalid song performance settings.");
      if (isBusy() || transport || starting) throw Error("Stop & release to load a song.");
      await selectWorkspace(true);
      if (!active || isBusy()) throw Error("Finish the workspace change and try again.");
      position=0; currentBank="main"; tuningErrors.clear(); chordError=""; notice="";
      ui.songMode.value=setup.mode;ui.songOtherHand.value=setup.otherHand;
      ui.songMetronome.checked=setup.metronome;ui.songLoop.value=setup.loop;
      updateDraft(next);
      const loop=loopSettings(); if (loop) seek(loop.startTick);
    },
    get active() { return active; },
    get snapshot() { return transport?.snapshot || {tick:position,playing:false}; },
    get hasTransport() { return Boolean(transport); },
    refresh,
    selectWorkspace,
    configureCamera,
    updateCameraPitches(pitches) { cameraPitches=[...pitches]; if (active) renderState(transport?.snapshot || {tick:position,playing:false}); },
    async stop(message="Stopped · press Play song to continue") {
      generation++;
      for (const note of auditionNotes.values()) note.release();
      bankReleases.forEach(release => release());
      const previous=transport; transport=null; starting=false; output=null; cameraPitches=[];
      try { await previous?.dispose(); }
      finally {
        renderState({tick:position,playing:false});
        putCameraText(ui.songStatus,message);
      }
    }
  };
}
