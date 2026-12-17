import {cameraLanguage,cameraText,putCameraText,translateControls} from "./camera-language.2d803ff178512544d0764586cab01a26db745f60.mjs";
import {SONG_REPERTOIRE,songTempoLabel} from "./song-repertoire.2d803ff178512544d0764586cab01a26db745f60.mjs";
import {studioScales} from "./scale-catalog.2d803ff178512544d0764586cab01a26db745f60.mjs";
import {adaptSongKey,normalizeSongKey,adaptSongPitch} from './song-key.2d803ff178512544d0764586cab01a26db745f60.mjs';
import {songKeyCaption} from './song-key-control.2d803ff178512544d0764586cab01a26db745f60.mjs';
import {createSongTransport} from "./song-player.2d803ff178512544d0764586cab01a26db745f60.mjs";
import {songRhythm} from "./song-rhythm.2d803ff178512544d0764586cab01a26db745f60.mjs";
import {drumStyleLabel} from "./drum-pattern.2d803ff178512544d0764586cab01a26db745f60.mjs";
import {initialFingerBank,fingerSteps,mountFingerSets} from "./camera-presets.2d803ff178512544d0764586cab01a26db745f60.mjs";
import {createChordNoteEditor,createChordOctavePicker} from "./chord-note-editor.2d803ff178512544d0764586cab01a26db745f60.mjs";
import {createSongDraft,normalizeSongDraft,compileSong,compileRepertoireBank,songID,songStyles,songTunings,songMeters,songNotes,
  tuningOffsets,songChordDefinition,songChordPitches,setSongChord} from "./song-library.2d803ff178512544d0764586cab01a26db745f60.mjs";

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

// The five fingers are already in playing order. Use each step once with
// its own duration, leaving the extra wraparound slots for manual playing.
function compileSet(item,assignments,tempo,steps) {
  const practicePhrase=steps.map(([,beats],index)=>[index+1,Math.round(beats*96)/96]);
  const grid=songRhythm(item)?.meter;
  const meter=grid ? grid.numerator+"/"+grid.denominator : item.meter;
  return compileRepertoireBank({...item,meter,practicePhrase},assignments,tempo);
}

export function createSongWorkspace({element,acquireOutput,releaseSetOutput,stopAll,startCamera,onConfiguration,onBank,onActive,isBusy,scoreClock,onTempo,getSettings,
  findPiece=id=>SONG_REPERTOIRE.find(item=>item.id===id),
  onAuditionNotes=(source,notes)=>notes,onPiece=()=>{},canStartCamera=()=>true,hasReleaseDebt=()=>false}) {
  const ui = Object.fromEntries([...element.querySelectorAll("[id]")].map(node => [node.id,node]));
  const freeButton = document.getElementById("freeWorkspace");
  const songButton = document.getElementById("songWorkspace");
  let active = false, draft = createSongDraft(), song = compileSong(draft);
  const scoreItem=SONG_REPERTOIRE.find(item=>item.id===songID);
  let piece=scoreItem, loadingPiece=false, sets=null;
  const isScore=()=>piece.id===songID;
  const heldPitches=new Map();
  let sequencePitches=[];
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
    changeChord({...definition,name:ui.songChordName.value});
  },onError:message => { chordError=message; refresh(); }});
  const register=createChordOctavePicker({id:"song-chord-octave",onChange(offset) {
    try {
      noteEditor.setOctaveOffset(offset);
      noteEditor.setName(ui.songChordName.value);
      const next=noteEditor.read();
      chordError="";
      changeChord(next);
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
    const text=document.createElement('span');text.textContent=note.label;label.append(text);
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
    if (!isScore() && ui.songMode.value==="melody" && ui.songOtherHand.value==="helper") return "noteHelper";
    return "note";
  }

  function configureCamera() {
    if (!active || isBusy() || transport || starting) return;
    onConfiguration({layout:cameraLayout(),song,bank:song.banks[currentBank],
      cameraEnabled:!["listen","melodyOnly"].includes(ui.songMode.value)});
  }

  function modeSettings() {
    const mode = ui.songMode.value;
    if (!isScore()) return {playMelody:false,playAccompaniment:true};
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
    ui.songOtherHandBox.hidden = ui.songMode.value !== "chords" && (isScore() || ui.songMode.value!=="melody");
    ui.songOtherHand.querySelector('option[value="melody"]').disabled=!isScore() && ui.songMode.value==="melody";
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
    putCameraText(ui.songModeHint,isScore() ? hints[ui.songMode.value] : "Play the five pads by hand, or start the practice pattern and join with the camera.");
  }

  function changeChord(definition) {
    const index=Number(ui.songEditFinger.value)-1;
    if (isScore()) return updateDraft(setSongChord(draft,ui.songEditBank.value,index+1,definition));
    const bank=[...song.banks.main];bank[index]=definition;
    song=compileSet(piece,bank,song.tempo,sets.steps);
    chordError="";renderDraft();configureCamera();sets?.refresh();
  }
  function renderEditor() {
    const index=Number(ui.songEditFinger.value)-1;
    const definition = isScore() ? songChordDefinition(draft,ui.songEditBank.value,index+1) : song.banks.main[index];
    ui.songChordName.value = definition.name;
    noteEditor.setValue(definition);
    register.update(definition,{},false);
    ui.songChordPreview.textContent = songChordPitches(definition).map(pitchLabel).join(" · ");
  }

  function updateDraft(candidate) {
    try {
      const normalized = normalizeSongDraft(candidate);
      const compiled = compileSong(normalized);
      const previousKey=JSON.stringify(normalizeSongKey(piece,piece.songKey));
      draft=normalized; song=compiled; piece=adaptSongKey(scoreItem,draft.songKey);error="";
      describePiece();
      renderDraft();
      configureCamera();
      if(active&&previousKey!==JSON.stringify(normalizeSongKey(piece,piece.songKey)))onPiece(piece);
    } catch (problem) { error=problem.message; refresh(); }
  }

  function renderDraft() {
    ui.songStyle.value=draft.style; ui.songTuning.value=draft.tuning; ui.songMeter.value=draft.meter;
    ui.songTempo.value=String(song.tempo); ui.songDoubling.checked=draft.melodicDoubling;
    ui.songSeek.max=String(song.lengthTicks-1);
    const offsets = tuningOffsets(draft.tuning);
    for (const [pitchClass,input] of tuningFields)
      if (!tuningErrors.has(pitchClass)) input.value = String(rounded(offsets[pitchClass]+draft.centAdjustments[pitchClass]));
    putCameraText(ui.songTuningHint,draft.tuning === "score53"
      ? "Score coordinates use 53 equal divisions. F♯ is −13.21 cents. The meyan E is one comma flat. Each voice adds its own adjustment."
      : draft.tuning === "aeu" ? "Published Arel–Ezgi–Uzdilek ratios define this theoretical reference. The score spellings select the corresponding notes."
      : draft.tuning === "proposal53" ? "This comparison uses the initial F♯ proposal at +9.43 cents. The score reference uses −13.21 cents."
      : "Every pitch class starts at equal temperament. The individual cent fields remain editable.");
    const key=normalizeSongKey(scoreItem,draft.songKey),converted=key.scaleId!==scoreItem.scaleId;
    ui.songTuningNotes.hidden=!isScore()||converted;
    ui.songTuning.closest('label').hidden=converted;
    if(converted)ui.songTuningHint.textContent=cameraLanguage==='tr'
      ? 'Nota ve akorlar seçilen gama uyarlanır. Akorların nota ve cent değerleri aşağıdan ayrı ayrı düzenlenebilir.'
      : 'Notes and chords follow the selected scale. Edit individual chord notes and cents below.';
    else for(const note of songNotes){
      const input=tuningFields.get(note.pitchClass),label=input?.parentElement.querySelector('span');
      if(label){
        const pitch=adaptSongPitch(60+note.pitchClass,scoreItem,key),name=pitchNames[((Math.round(pitch)%12)+12)%12];
        label.textContent=key.tonicMidi===scoreItem.tonicMidi?note.label:name;
        input.setAttribute('aria-label',name+' cents from equal temperament');
      }
    }
    bankButtons=[];
    renderEditor(); renderProgression(); renderBeats(); if (isScore()) renderAudition();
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
        if (isScore() && previous?.bankId===event.bankId && previous.finger===event.finger &&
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
    const pitch=adaptSongPitch(midi+cents/100,scoreItem,draft.songKey);
    const label=pitchLabel(pitch);
    const button=document.createElement("button");
    button.type="button";
    button.dataset.note=String(midi);
    button.textContent=label;
    button.setAttribute("aria-label",label+". Hold to audition.");
    const release=holdToPlay(button,()=>[pitch],"tuning-"+midi);
    ui.auditionNotes.append(button);
    auditionNotes.set(midi,{button,release});
    return button;
  }
  function renderAudition() {
    for (const note of auditionNotes.values()) note.release();
    auditionNotes.clear(); ui.auditionNotes.replaceChildren();
    const notes=Array.from({length:48},(_,index)=>index+36);
    ui.auditionNote.replaceChildren(new Option("Choose a note…",""),
      ...notes.map(midi=>new Option(pitchLabel(adaptSongPitch(midi+(tuningOffsets(draft.tuning)[midi%12]+draft.centAdjustments[midi%12])/100,scoreItem,draft.songKey)),String(midi))));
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

  function holdToPlay(button,pitches,source,onPress) {
    let pressed=false, generation=0;
    async function down(event) {
      if (event.type === "keydown" && ![" ","Enter"].includes(event.key)) return;
      if (pressed || blockingError()) return;
      event.preventDefault(); pressed=true; const token=++generation;
      if (Number.isFinite(event.pointerId)) button.setPointerCapture?.(event.pointerId);
      try {
        const acquired=await acquireOutput();
        if (!pressed || generation!==token) return;
        if (acquired.audioState && acquired.audioState!=="running") {
          const ready=await acquired.resumeAudio();
          if (!ready || !pressed || generation!==token) return;
        }
        output=acquired;
        const sounding=pitches();
        output.updateSource("audition:"+source,onAuditionNotes(source,sounding,acquired),{velocity:80,rearticulate:true});
        heldPitches.set(source,sounding);renderSounding();
        button.dataset.pressed="true";
        onPress?.();
      } catch (problem) {
        if (token!==generation || !pressed) return;
        putCameraText(ui.songStatus,problem.message); pressed=false;
        void stopAll(problem.message,true);
      }
    }
    function up(event={type:"release"}) {
      if (event.type === "keyup" && ![" ","Enter"].includes(event.key)) return;
      pressed=false; generation++; delete button.dataset.pressed;
      if (heldPitches.delete(source)) {onAuditionNotes(source,[]);renderSounding();}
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
      const notes=document.createElement("small");
      notes.textContent=songChordPitches(chord).map(pitchLabel).join(" · ");
      button.append(count,label,notes);
      button.setAttribute("aria-label",count.textContent+" · "+chord.name+". Hold to audition.");
      bankReleases.push(holdToPlay(button,()=>songChordPitches(chord),"chord-"+index,()=>sets?.hit(index)));
      ui.songFingerBank.append(button); bankButtons.push(button);
    }
    if (active) onBank(song.banks[bankId]);
  }

  function renderSounding() {
    const pitches=[...new Set([...cameraPitches,...sequencePitches,...[...heldPitches.values()].flat()])];
    putCameraText(ui.songPitches,pitches.length ? pitches.map(pitchLabel).join(" · ") : "Ready");
  }

  function renderState(state) {
    const barTicks=song.ticksPerQuarter*song.meter.numerator*4/song.meter.denominator;
    position=Math.max(0,Math.min(song.lengthTicks,state.tick));
    const section=song.sections.find(section => position>=section.startTick && position<section.endTick) || song.sections.at(-1);
    const current=song.accompaniment.find(event => position>=event.tick && position<event.tick+event.duration);
    const next=song.accompaniment.find(event => event.tick>position &&
      (!current || event.finger!==current.finger || event.bankId!==current.bankId));
    ui.songSeek.value=String(position);
    ui.songTime.textContent=minutes(position/song.ticksPerQuarter*60/song.tempo)+" / "+minutes(song.lengthTicks/song.ticksPerQuarter*60/song.tempo);
    ui.songCurrentChord.textContent=current?.label || "Complete";
    putCameraText(ui.songCurrentFinger,current ? current.finger+(current.finger===1?" finger":" fingers") : "");
    putCameraText(ui.songNextChord,next?.label || (isScore() ? "Final karar" : "End of pattern"));
    putCameraText(ui.songNextFinger,next ? next.finger+(next.finger===1?" finger":" fingers") : "");
    putCameraText(ui.songPhrase,section.label);putCameraText(ui.songCue,section.cue);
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
    sequencePitches=[...melody,...(state.playing && settings.playAccompaniment ? current?.pitches || [] : [])];
    renderSounding();
    if (state.playing) putCameraText(ui.songStatus,"Playing · bar "+(Math.floor(position/barTicks)+1)+" of "+Math.ceil(song.lengthTicks/barTicks));
    else if (position>=song.lengthTicks) putCameraText(ui.songStatus,isScore() ? "Complete · final Rast cadence released" : "Practice pattern complete");
    refresh();
  }

  function seek(tick) {
    sets?.stop();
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
    sets?.stop();
    const token=++generation;
    starting=true; refresh();
    try {
      const acquired=await acquireOutput();
      if (token!==generation || !active) return;
      output=acquired;
      onTempo?.(song.tempo);
      if (!transport) transport=createSongTransport({song,output,scoreClock,
        onHarmony:notes=>onAuditionNotes("song:practice",notes,output),
        onState:renderState,onError:problem => {
        putCameraText(ui.songStatus,problem?.message || String(problem));
        void stopAll("Song playback stopped. Check the output.",true);
      }});
      transport.configure({...modeSettings(),tempo:song.tempo,loop:loopSettings(),metronome:ui.songMetronome.checked,legato:true});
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
    if (active===value || switching || (loadingPiece && !value)) return;
    switching=true; freeButton.disabled=true; songButton.disabled=true;
    try {
      await stopAll("Stopped.");
      if (active===value || hasReleaseDebt()) return;
      active=value; element.hidden=!value;
      if (!active) { sets?.destroy();sets=null; }
      freeButton.setAttribute("aria-pressed",String(!value));
      document.body.dataset.workspace=value?"song":"free";
      onActive(value); if (value) onPiece(piece); configureCamera(); refresh();
    } finally { switching=false; freeButton.disabled=false; songButton.disabled=false; }
  }
  freeButton.addEventListener("click",()=>void selectWorkspace(false));
  ui.songPlay.addEventListener("click",()=>void play());
  ui.songPause.addEventListener("click",()=>{
    try { transport?.pause(); putCameraText(ui.songStatus,isScore() ? "Paused · press Play song to continue" : "Practice paused"); }
    catch (problem) { void stopAll(problem.message,true); }
    refresh();
  });
  ui.songStop.addEventListener("click",()=>void stopAll(isScore() ? "Song stopped." : "Practice stopped."));
  ui.songPanic.addEventListener("click",()=>void stopAll("Panic · all owned notes and controls released."));
  ui.songCamera.addEventListener("click",()=>{ if (!ui.songCamera.disabled) void startCamera(); });
  ui.songSeek.addEventListener("input",()=>seek(Number(ui.songSeek.value)));
  for (const [element,key] of [[ui.songStyle,"style"],[ui.songTuning,"tuning"],[ui.songMeter,"meter"]])
    element.addEventListener("change",()=>updateDraft({...draft,[key]:element.value}));
  ui.songDoubling.addEventListener("change",()=>updateDraft({...draft,melodicDoubling:ui.songDoubling.checked}));
  for (const element of [ui.songMode,ui.songOtherHand]) element.addEventListener("change",()=>{ configureCamera(); refresh(); });
  ui.songTempo.addEventListener("change",()=>{
    const value=Number(ui.songTempo.value);
    if (!Number.isFinite(value) || value<30 || value>240) { ui.songTempo.value=String(song.tempo); return; }
    if (isScore()) draft.tempo=value;
    song.tempo=value; onTempo?.(value); transport?.configure({tempo:value});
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
    try { changeChord(noteEditor.read()); }
    catch (problem) { error=problem.message; refresh(); }
  });
  ui.songReset.addEventListener("click",()=>{
    position=0; ui.songLoop.value=""; tuningErrors.clear(); chordError=""; notice="";
    updateDraft({...createSongDraft(),...(draft.songKey?{songKey:draft.songKey}:{})});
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
  function describePiece() {
    const score=isScore();
    ui.songPieceTitle.textContent=cameraLanguage==="tr" && piece.titleTR ? piece.titleTR : piece.title;
    const details=score ? [songKeyCaption(piece,cameraLanguage),piece.meter].join(' · ')
      : [songKeyCaption(piece,cameraLanguage),cameraText(piece.country || piece.tradition),piece.meter,
        cameraText("Practice phrase")].filter(Boolean).join(" · ");
    ui.songPieceDetails.textContent=[details,songTempoLabel(piece,cameraLanguage),
      drumStyleLabel(songRhythm(piece)?.style,cameraLanguage)].filter(Boolean).join(" · ");
    const originalKey=normalizeSongKey(piece),sourceKey=normalizeSongKey(findPiece(piece.id)||piece);
    ui.stageTips.hidden=score||originalKey.tonicMidi!==sourceKey.tonicMidi||originalKey.scaleId!==sourceKey.scaleId;
    ui.stageTips.textContent=score ? "" : piece.description[cameraLanguage] || piece.description.en;
    const source=score ? {url:"./SONG_DATA_LICENSE.md",label:"Score & credits"} : piece.source;
    ui.songSource.hidden=!source?.url;
    if(source?.url){ui.songSource.href=source.url;putCameraText(ui.songSource,source.label);}
    else {ui.songSource.removeAttribute("href");ui.songSource.textContent="";}
    ui.songTempoSource.hidden=!piece.tempoSource?.url;
    if(piece.tempoSource?.url){ui.songTempoSource.href=piece.tempoSource.url;ui.songTempoSource.textContent=cameraText("Tempo source")+" · "+piece.tempoSource.label;}
    else {ui.songTempoSource.removeAttribute("href");ui.songTempoSource.textContent="";}
    for (const field of element.querySelectorAll("[data-score-control]")) field.hidden=!score;
    const converted=normalizeSongKey(scoreItem,draft.songKey).scaleId!==scoreItem.scaleId;
    ui.songTuningNotes.hidden=!score||converted;
    ui.songTuning.closest('label').hidden=converted;
    putCameraText(ui.songPlay,score ? "Play song" : "Practice this set");
    putCameraText(ui.songEditTitle,score ? "Tuning & accompaniment" : "Edit accompaniment");
    const labels=score ? {
      listen:"Listen · melody & accompaniment",melody:"Play melody · automatic accompaniment",
      chords:"Play finger chords · automatic melody",both:"Play melody & chords · two hands",melodyOnly:"Melody only"
    } : {listen:"Pads and practice pattern",melody:"Camera melody",chords:"Camera finger chords",both:"Camera melody and chords"};
    const mode=ui.songMode.value;
    choices(ui.songMode,labels);
    ui.songMode.value=Object.hasOwn(labels,mode) ? mode : score ? "listen" : "chords";
  }

  // The practice transport has a compiled copy of one bank. Stop just that
  // transport on a bank change and leave the live camera and other hand intact.
  function stopPractice() {
    if (!transport && !starting) return;
    generation++;starting=false;
    const previous=transport;transport=null;
    try { previous?.dispose(); }
    catch (problem) { void stopAll(problem.message,true); }
    putCameraText(ui.songStatus,"Ready");
  }
  function mountSets(setup) {
    sets?.destroy();sets=null;
    if (isScore()) return;
    sets=mountFingerSets(ui.stageSongSets,{song:piece,saved:setup?.handSets,
      acquireOutput,releaseSetOutput,onAuditionNotes,stopAll,scoreClock,getSettings,slotPitches:songChordPitches,bpm:()=>song.tempo,
      read:()=>song.banks.main,labels:()=>song.banks.main.map(chord=>chord.name),
      pitches:index=>songChordPitches(song.banks.main[index]),beforePlay(){stopPractice();onTempo?.(song.tempo);},
      apply(bank) {
        stopPractice();
        song=compileSet(piece,bank,song.tempo,sets.steps);
        position=0;lastEvent=null;lastBeat=-1;chordError="";error="";
        renderDraft();
      },
      onSound(index,notes) {
        if (index<0) {
          heldPitches.delete("sets");renderSounding();
          putCameraText(ui.songStatus,"Ready");
          return;
        }
        heldPitches.set("sets",notes);
        renderState({tick:song.accompaniment[index].tick,playing:false});
        putCameraText(ui.songStatus,"Playing chord sets");
      }});
  }
  async function openPiece(item,setup) {
    if (!item || switching || loadingPiece) throw Error("Finish the workspace change and try again.");
    loadingPiece=true;
    try {
      const score=item.id===songID;
      const scoreDraft=score && !setup ? {...createSongDraft(),tempo:item.bpm,songKey:normalizeSongKey(item,item.songKey)} : draft;
      const next=score ? compileSong(scoreDraft) : compileSet(item,
        setup && !setup.handSets ? setup.assignments : initialFingerBank(item,setup?.handSets),
        setup?.tempo,fingerSteps(item,setup?.handSets?.page,setup?.handSets));
      const changed=piece.id!==item.id||JSON.stringify(normalizeSongKey(piece,piece.songKey))!==JSON.stringify(normalizeSongKey(item,item.songKey));
      if (active || isBusy()) {
        await stopAll("Stopped.");
        if (isBusy() || hasReleaseDebt()) throw Error("Stop & release before loading a preset.");
      }
      draft=scoreDraft;piece=item;song=next;position=0;currentBank="main";lastEvent=null;lastBeat=-1;loadSequence++;
      if (changed || setup) { chordError="";error="";tuningErrors.clear();notice="";ui.songEditBank.value="main"; }
      describePiece();
      if (changed || setup) {
        ui.songOtherHand.value=setup?.otherHand??"unused";ui.songMode.value=setup?.mode??(score?"listen":"chords");
        ui.songMetronome.checked=setup?.metronome??false;
      }
      const loop=setup?.loop??(changed ? "" : ui.songLoop.value);
      ui.songLoop.replaceChildren(new Option(cameraText(score ? "Whole song" : "Play once"),""),
        ...song.sections.map(section=>new Option(cameraText(section.label),section.id)));
      ui.songLoop.value=loop || "";
      mountSets(setup);
      renderDraft();
      if (!active) await selectWorkspace(true);
      else { onPiece(piece);configureCamera(); }
      if (!active) throw Error("Finish the workspace change and try again.");
    } finally { loadingPiece=false; }
  }
  window.addEventListener("tihulu-camera-language",()=>{
    describePiece();
    sets?.refresh();
    if (active) { renderProgression();renderState(transport?.snapshot || {tick:position,playing:false}); }
  });
  renderDraft();
  return {
    openPiece,
    hit(index) { sets?.hit(index); },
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
      if (!isScore()) return {kind:"repertoire",pieceId:piece.id,songKey:normalizeSongKey(piece,piece.songKey),assignments:structuredClone(song.banks.main),handSets:sets?.capture(),
        tempo:song.tempo,mode:ui.songMode.value,otherHand:ui.songOtherHand.value,loop:ui.songLoop.value,metronome:ui.songMetronome.checked};
      return {kind:"song",draft:normalizeSongDraft(draft),mode:ui.songMode.value,otherHand:ui.songOtherHand.value,
        loop:ui.songLoop.value,metronome:ui.songMetronome.checked};
    },
    async loadPreset(setup) {
      if (setup.kind==="repertoire") {
        const item=findPiece(setup.pieceId,setup.songKey??setup.handSets?.songKey);
        if (!item || item.id===songID || !Array.isArray(setup.assignments) || !["listen","chords","melody","both"].includes(setup.mode) ||
          !["unused","helper","melody"].includes(setup.otherHand) || !["","five-pads"].includes(setup.loop) ||
          typeof setup.metronome!=="boolean") throw Error("Invalid song performance settings.");
        return openPiece(item,setup);
      }
      const next=normalizeSongDraft(setup.draft);
      if (!isScore()) await openPiece(adaptSongKey(scoreItem,next.songKey),setup);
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
    updateCameraPitches(pitches) {
      if (pitches.length===cameraPitches.length && pitches.every((pitch,i)=>pitch===cameraPitches[i])) return;
      cameraPitches=[...pitches];
      if (active) renderSounding();
    },
    async stop(message="Stopped · press Play song to continue") {
      generation++;
      sets?.stop();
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
