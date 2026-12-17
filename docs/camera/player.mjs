import {installStudioSwitch,warmRange} from '../shared/studio-bank.mjs';
import {createFreeAssignments} from "./free-assign.c058611285ea96603ebe72e82848943062c80216.mjs";
import {createMidiPanel,mountMidiPanel} from './midi-panel.c058611285ea96603ebe72e82848943062c80216.js';
import {normalizeNoteRange,noteInRange} from './note-range.c058611285ea96603ebe72e82848943062c80216.js';
import {profilesFromHost,selectInstrumentProfile} from './instrument-profiles.c058611285ea96603ebe72e82848943062c80216.js';
import {mountCameraAccompaniment} from './camera-accompaniment.c058611285ea96603ebe72e82848943062c80216.mjs';
import {songRhythm} from './song-rhythm.c058611285ea96603ebe72e82848943062c80216.mjs';
import {performanceTimers} from './performance-timers.c058611285ea96603ebe72e82848943062c80216.mjs';
import {cameraLanguage, mountCameraLanguage, translateControls, putCameraText} from "./camera-language.c058611285ea96603ebe72e82848943062c80216.mjs";
import {loadPlayerTracker} from "./standalone-tracker.c058611285ea96603ebe72e82848943062c80216.mjs";
import {createGestureMapper, normalizeLaneAssignments, layouts, scales, chords, getGestureLegend, laneChordOctaves, getFingerChordChoices, normalizeChordSlot, convertChordSlot, replacePersonalScales, defaultFingerSlots, jazzFingerSlots} from "./music.c058611285ea96603ebe72e82848943062c80216.mjs";
import {parsePracticeScales, parseTuningFragment, personalGroup, practiceFileLimit} from "./practice-scales.c058611285ea96603ebe72e82848943062c80216.mjs";
import {createGestureOutput, setTwoSemitoneRange, defaultSynthSettings, normalizeSynthSettings, handTones, handToneGroups, isHandTone} from "./output.c058611285ea96603ebe72e82848943062c80216.mjs";
import {createChordNoteEditor,createChordOctavePicker} from "./chord-note-editor.c058611285ea96603ebe72e82848943062c80216.mjs";
import {mountCameraPresets,mountRepertoireStage,findRepertoireSong,initialFingerBank,mountFingerSets,setPlayback} from "./camera-presets.c058611285ea96603ebe72e82848943062c80216.mjs";
import {mountCustomSets} from "./custom-sets.c058611285ea96603ebe72e82848943062c80216.mjs";
import {createSongWorkspace} from "./song-workspace.c058611285ea96603ebe72e82848943062c80216.mjs";

const ui = Object.fromEntries(Array.from(document.querySelectorAll("[id]"), el => [el.id,el]));
import {createStageLegend, effectGesture, effectNames, effectReadout} from "./legend.c058611285ea96603ebe72e82848943062c80216.mjs";
import {createExpressiveHelperBank, defaultExpressiveControllers, defaultHelperGesture, helperGestureLabels,
  helperGestureOptions} from "./expressive-helpers.c058611285ea96603ebe72e82848943062c80216.mjs";

const guide = createStageLegend(ui);
const fingerSelectors = Array.from({length:5}, (_,i)=>ui["fingerSlot"+(i+1)]);
const isFinger = () => roles().includes("fingerChord");
const helperConfigurations = new Map();
const helperPreferenceKey = layout => "tihulu.handStudio.helpers.v1." + layout;

// Keep settings with the playing role when the player swaps hands.
function helperSlots(layout,swapped=ui.swap.checked) {
  const definition = layouts[layout].roles;
  const swap = swapped && definition.length === 2 && definition[0] !== definition[1];
  return definition.flatMap((role,index) => {
    if (role === "helper" || role === "multiHelper" || (role === "fingerChord" && layout !== "fingerChords"))
      return [{mode:role === "fingerChord" ? "chord" : "keyboard",slot:swap ? 1-index : index}];
    return [];
  });
}
function initialHelperControllers(layout, mode, index) {
  if (mode === "chord" || layout === "multiHelper") return defaultExpressiveControllers[mode];
  if (layout === "twoHelpers" && index === 1) return ["sustain"];
  return ["modulation"];
}
function readHelperPreferences(layout, slots) {
  if (!slots.length) return null;
  try {
    const raw = localStorage.getItem(helperPreferenceKey(layout));
    if (!raw || raw.length > 8192) return null;
    const saved = JSON.parse(raw);
    if (!Array.isArray(saved) || saved.length !== slots.length) return null;
    const restored = saved.map(({controllers,gestures,sustainMode,releasePolicy,sensitivity,smoothing}) =>
      ({controllers,gestures,sustainMode,releasePolicy,sensitivity,smoothing}));
    if (!restored.every(entry => Array.isArray(entry.controllers) && entry.gestures &&
        typeof entry.gestures === "object" && !Array.isArray(entry.gestures) &&
        ["hold","latch"].includes(entry.sustainMode) && ["return","keep"].includes(entry.releasePolicy) &&
        Number.isFinite(entry.sensitivity) && Number.isFinite(entry.smoothing))) return null;
    // Validate the whole layout, including gesture compatibility and exclusive controller ownership.
    createExpressiveHelperBank({assignments:restored.map((entry,i) => ({...entry,...slots[i]}))});
    return restored;
  } catch { return null; }
}
function currentHelperConfigurations() {
  const layout = ui.layout.value;
  if (!helperConfigurations.has(layout)) {
    const slots = helperSlots(layout);
    const entries = readHelperPreferences(layout,slots) ?? slots.map(({mode},index) => ({
      controllers:initialHelperControllers(layout,mode,index), gestures:{},
      sustainMode:"hold", releasePolicy:"return", sensitivity:1, smoothing:0
    }));
    helperConfigurations.set(layout,entries.map(entry => ({...entry,controllers:new Set(entry.controllers)})));
  }
  return helperConfigurations.get(layout);
}
function saveHelperConfigurations() {
  try {
    const saved = currentHelperConfigurations().map(entry => ({...entry,controllers:[...entry.controllers]}));
    localStorage.setItem(helperPreferenceKey(ui.layout.value),JSON.stringify(saved));
    ui.helperSaveStatus.hidden = true;
  } catch {
    ui.helperSaveStatus.hidden = false;
  }
}
function helperAssignments() {
  const slots = helperSlots(ui.layout.value);
  return currentHelperConfigurations().map((entry,index) => ({...entry,...slots[index],controllers:[...entry.controllers]}));
}
function selectedControllers() {
  const assignments = helperAssignments();
  return assignments.length ? [...new Set(assignments.flatMap(assignment => assignment.controllers))] : undefined;
}
const helperGroups = [
  {box:ui.helperGroupA, heading:ui.helperHandA, choices:ui.effectChoices,
    latch:ui.sustainLatch, latchBox:ui.latchBox, release:ui.helperRelease, releaseBox:ui.helperReleaseBox},
  {box:ui.helperGroupB, heading:ui.helperHandB, choices:ui.effectChoicesB,
    latch:ui.sustainLatchB, latchBox:ui.latchBoxB, release:ui.helperReleaseB, releaseBox:ui.helperReleaseBoxB}
];
for (const [index, group] of helperGroups.entries()) {
  for (const [key,labelText,minimum,maximum,step] of [
    ["sensitivity","Gesture sensitivity",.25,4,.05],["smoothing","Smoothing",0,.95,.05]
  ]) {
    const label = document.createElement("label");
    const output = document.createElement("output");
    const input = document.createElement("input");
    input.type = "range";
    input.min = String(minimum); input.max = String(maximum); input.step = String(step);
    input.id = "helper-" + index + "-" + key;
    output.htmlFor = input.id;
    label.append(labelText," ",output,input);
    group.box.append(label);
    group[key] = {input,output};
    input.addEventListener("input", event => {
      if (input.disabled) return;
      currentHelperConfigurations()[index][key] = Number(input.value);
      changeSettings(event);
    });
    input.addEventListener("change", () => { if (!input.disabled) saveHelperConfigurations(); });
  }
  group.effects = Object.entries(effectNames).map(([id, name]) => {
    const row = document.createElement("div");
    row.className = "effectRow";
    const label = document.createElement("label");
    label.className = "check effectChoice";
    const input = document.createElement("input");
    input.type = "checkbox";
    input.value = id;
    const text = document.createElement("span");
    const gesture = document.createElement("small");
    text.append(name, gesture);
    label.append(input, text);
    const mapping = document.createElement("div");
    mapping.className = "gestureAssignment";
    const select = document.createElement("select");
    select.id = "helper-" + index + "-gesture-" + id;
    mapping.append("Movement",select);
    row.append(label,mapping);
    group.choices.append(row);
    input.addEventListener("change", event => {
      const configuration = currentHelperConfigurations()[index];
      if (!configuration || input.disabled) return;
      if (input.checked) configuration.controllers.add(id);
      else configuration.controllers.delete(id);
      saveHelperConfigurations();
      changeSettings(event);
    });
    select.addEventListener("change", event => {
      if (select.disabled) return;
      const configuration = currentHelperConfigurations()[index];
      if (select.value === "auto") delete configuration.gestures[id];
      else if (helperGestureOptions(helperSlots(ui.layout.value)[index].mode,id).includes(select.value))
        configuration.gestures[id] = select.value;
      saveHelperConfigurations();
      changeSettings(event);
    });
    return {id,label,input,gesture,mapping,select};
  });
  group.latch.addEventListener("change", event => {
    if (group.latch.disabled) return;
    currentHelperConfigurations()[index].sustainMode = group.latch.checked ? "latch" : "hold";
    saveHelperConfigurations();
    changeSettings(event);
  });
  group.release.addEventListener("change", event => {
    if (group.release.disabled) return;
    currentHelperConfigurations()[index].releasePolicy = group.release.value;
    saveHelperConfigurations();
    changeSettings(event);
  });
}
function refreshEffects(locked) {
  const assignments = helperAssignments(), selected = selectedControllers() || [];
  ui.cameraEffects.hidden = assignments.length === 0;
  if (!assignments.length) return;
  ui.effectsHint.textContent = locked ? "Stop & release to change effects and movements." :
    "Check an effect, then choose its movement. One movement can control several effects.";
  for (const [index, group] of helperGroups.entries()) {
    const assignment = assignments[index];
    group.box.hidden = !assignment;
    if (!assignment) continue;
    const {mode,controllers,gestures,sustainMode,releasePolicy,slot} = assignment;
    const handName = mode === "chord" ? "Chord hand" : "Helper hand";
    const handLabel = roles().length === 1 ? handName : (slot === 0 ? "Starts left · " : "Starts right · ") + handName;
    group.heading.hidden = roles().length === 1;
    group.heading.textContent = handLabel;
    const otherControllers = assignments.filter((_, other) => other !== index).flatMap(other => other.controllers);
    for (const {id,label,input,gesture,mapping,select} of group.effects) {
      input.checked = controllers.includes(id);
      input.disabled = locked || (!input.checked && otherControllers.includes(id));
      label.dataset.selected = String(input.checked);
      gesture.textContent = effectGesture(mode,id,controllers,sustainMode === "latch",gestures);
      mapping.hidden = !input.checked;
      select.disabled = locked || !input.checked;
      select.setAttribute("aria-label",handLabel + " · " + effectNames[id] + " movement");
      if (select.dataset.mode !== mode) {
        optionList(select,[["auto","Automatic"],...helperGestureOptions(mode,id).map(key => [key,helperGestureLabels[key]])]);
        select.dataset.mode = mode;
      }
      select.options[0].textContent = "Automatic · " + helperGestureLabels[defaultHelperGesture(mode,id,controllers)];
      select.value = gestures[id] ?? "auto";
    }
    group.latchBox.hidden = !controllers.includes("sustain");
    group.latch.checked = sustainMode === "latch";
    group.latch.disabled = locked;
    group.release.value = releasePolicy;
    group.release.disabled = locked;
    group.releaseBox.hidden = !controllers.some(id => id !== "sustain");
    for (const key of ["sensitivity","smoothing"]) {
      group[key].input.disabled = locked;
      group[key].input.value = String(assignment[key]);
      group[key].output.textContent = key === "sensitivity" ? Number(assignment[key].toFixed(2)) + "×"
        : Math.round(assignment[key]*100) + "%";
    }
  }
  ui.vibratoHint.hidden = !selected.some(id => ["modulation","vibrato"].includes(id));
  ui.vibratoHint.textContent = ui.output.value === "midi"
    ? "Vibrato sends CC76/77 for rate and depth. Modulation sends CC1. The receiving instrument determines its response."
    : "Vibrato adds up to 40 cents of depth and 4 Hz to the sound settings. Modulation adds up to 42 cents of depth independently. Each note keeps its makam tuning.";
}
let synthSettings = {...defaultSynthSettings};
const soundInputs = new Map();
const soundSections = [
  {title:"Envelope", fields:[
    {key:"attack",label:"Attack",min:0,max:4,step:.001,unit:"seconds"},
    {key:"decay",label:"Decay",min:0,max:4,step:.001,unit:"seconds"},
    {key:"sustain",label:"Sustain level",min:0,max:1,step:.01,unit:"percent"},
    {key:"release",label:"Release",min:0,max:4,step:.001,unit:"seconds"}
  ]},
  {title:"Filter & vibrato", fields:[
    {key:"filterType",label:"Filter",options:[["lowpass","Low-pass"],["bandpass","Band-pass"]]},
    {key:"cutoff",label:"Cutoff",min:20,max:16000,step:1,unit:"Hz",logarithmic:true},
    {key:"resonance",label:"Resonance",min:.1,max:12,step:.1,unit:"Q"},
    {key:"vibratoRate",label:"Vibrato rate",min:.1,max:12,step:.1,unit:"Hz"},
    {key:"vibratoDepth",label:"Vibrato depth",min:0,max:100,step:1,unit:"cents"}
  ]},
  {title:"Delay", fields:[
    {key:"delayTime",label:"Time",min:.01,max:1,step:.001,unit:"seconds"},
    {key:"delayFeedback",label:"Feedback",min:0,max:.85,step:.01,unit:"percent"},
    {key:"delayMix",label:"Mix",min:0,max:1,step:.01,unit:"percent"}
  ]},
  {title:"Compressor", fields:[
    {key:"compressorThreshold",label:"Threshold",min:-60,max:0,step:1,unit:"dB"},
    {key:"compressorRatio",label:"Ratio",min:1,max:20,step:.1,unit:"ratio"},
    {key:"compressorAttack",label:"Attack",min:0,max:1,step:.001,unit:"seconds"},
    {key:"compressorRelease",label:"Release",min:.01,max:1,step:.001,unit:"seconds"}
  ]},
  {title:"Arpeggiator", fields:[
    {key:"arpMode",label:"Pattern",options:[["off","Off"],["up","Up"],["down","Down"],["upDown","Up & down"],["asPlayed","As played"]]},
    {key:"arpRate",label:"Rate",min:.5,max:12,step:.1,unit:"notes/s"}
  ]}
];
function soundValue(value, unit) {
  if (unit === "seconds") return value >= 1 ? value.toFixed(2) + " s" : Math.round(value * 1000) + " ms";
  if (unit === "percent") return Math.round(value * 100) + "%";
  if (unit === "ratio") return Number(value.toFixed(1)) + "∶1";
  return Number(value.toFixed(1)) + " " + unit;
}
function showSoundSettings() {
  for (const {field,input,value} of soundInputs.values()) {
    const setting = synthSettings[field.key];
    input.value = field.logarithmic ? String(Math.log(setting / field.min) / Math.log(field.max / field.min)) : String(setting);
    if (value) {
      value.textContent = soundValue(setting, field.unit);
      input.setAttribute("aria-valuetext",value.textContent);
    }
  }
}
function applySoundSettings(patch) {
  const next = normalizeSynthSettings(patch,synthSettings);
  const output = (session || testRun || songRun)?.output;
  if (output && ui.output.value === "synth") output.configureSynth(next);
  synthSettings = next;
  showSoundSettings();
}
for (const section of soundSections) {
  const fieldset = document.createElement("fieldset");
  fieldset.className = "soundSection";
  const legend = document.createElement("legend");
  legend.textContent = section.title;
  fieldset.append(legend);
  for (const field of section.fields) {
    const label = document.createElement("label");
    label.className = "soundControl";
    const heading = document.createElement("span");
    heading.className = "soundControlHeading";
    heading.append(document.createTextNode(field.label));
    const input = document.createElement(field.options ? "select" : "input");
    input.id = "sound-" + field.key;
    label.htmlFor = input.id;
    let value;
    if (field.options) {
      input.replaceChildren(...field.options.map(([id,name]) => new Option(name,id)));
    } else {
      input.type = "range";
      input.min = field.logarithmic ? "0" : String(field.min);
      input.max = field.logarithmic ? "1" : String(field.max);
      input.step = field.logarithmic ? ".001" : String(field.step);
      value = document.createElement("output");
      value.htmlFor = input.id;
      value.setAttribute("aria-live","off");
      heading.append(value);
    }
    input.addEventListener("input", () => {
      if (input.disabled) return;
      const setting = field.options ? input.value : field.logarithmic
        ? field.min * (field.max / field.min) ** Number(input.value) : Number(input.value);
      try {
        applySoundSettings({[field.key]:setting});
        putCameraText(ui.soundSettingsStatus,"");
      } catch (error) {
        showSoundSettings();
        putCameraText(ui.soundSettingsStatus,error.message);
      }
    });
    label.append(heading,input);
    fieldset.append(label);
    soundInputs.set(field.key,{field,input,value});
  }
  ui.synthSections.append(fieldset);
}
showSoundSettings();
ui.resetSound.addEventListener("click", () => {
  if (ui.resetSound.disabled) return;
  applySoundSettings(defaultSynthSettings);
  putCameraText(ui.soundSettingsStatus,"Sound settings reset.");
});
const customChordDefinitions = defaultFingerSlots.map(normalizeChordSlot);
const factoryRegisters = Array(5).fill(0); // preset choices inside My five chords
const fingerBankKey = "tihulu.handStudio.fingerBank.v1";
const laneRegisterKey="tihulu.handStudio.chordRegister.v1";
let laneOffset=0;
try {
  const stored=Number(localStorage.getItem(laneRegisterKey));
  if(Number.isInteger(stored) && Math.abs(stored)<=10) laneOffset=stored;
} catch { /* Storage is optional. */ }
const laneRegister=createChordOctavePicker({id:"laneChordOctave",onChange(offset) {
  laneOffset=offset;
  try { localStorage.setItem(laneRegisterKey,String(offset)); } catch {}
  changeSettings({target:laneRegister.select});
}});
ui.laneChordRegisterBox.prepend(laneRegister.element);
let chordEditError = "";
const chordEditors = fingerSelectors.map((selector,index) => {
  const row = document.createElement("details");
  row.className = "chordSlot";
  const summary = document.createElement("summary");
  row.append(summary);
  const choiceLabel = selector.closest("label");
  choiceLabel.before(row);
  row.append(choiceLabel);
  const edit = document.createElement("button");
  edit.type = "button";
  edit.textContent = "Edit notes";
  edit.id = "editFinger" + (index + 1);
  const editor = document.createElement("div");
  editor.className = "chordNotesEditor";
  editor.hidden = true;
  const fields = {};
  for (const [key,title] of [["name","Chord name"],["degree","Root degree in this range"],["mode","Choose notes by"],["notes","Notes"]]) {
    const label = document.createElement("label");
    label.textContent = title;
    const input = document.createElement(key === "mode" ? "select" : "input");
    input.id = "finger" + (index + 1) + "-" + key;
    if (key === "mode") {
      input.replaceChildren(new Option("Scale degrees","degrees"),new Option("Semitone intervals","intervals"),
        new Option("Individual notes & cents","notes"));
    } else if (key === "degree") {
      input.type = "number"; input.min = "1"; input.max = "129"; input.step = "1";
    } else {
      input.type = "text";
      input.maxLength = key === "name" ? 80 : 160;
      if (key === "name") input.placeholder = "Automatic";
      else input.spellcheck = false;
    }
    label.append(input);
    editor.append(label);
    fields[key] = input;
  }
  const hint = document.createElement("p");
  const individual = createChordNoteEditor({id:"finger" + (index + 1),
    onChange(value) {
      customChordDefinitions[index] = {...value,name:fields.name.value};
      changeSettings({target:fields.mode});
    },
    onError(message) { if (message) changeSettings({target:fields.mode}); }
  });
  const preview = document.createElement("p");
  preview.id = "finger" + (index + 1) + "-preview";
  preview.className = "chordPreview";
  const register=createChordOctavePicker({id:"finger"+(index+1)+"-octave",onChange(offset) {
    if (selector.value==="custom") {
      customChordDefinitions[index]=normalizeChordSlot({...customChordDefinitions[index],octaveOffset:offset});
      individual.setOctaveOffset(offset);
    } else factoryRegisters[index]=offset;
    changeSettings({target:register.select});
  }});
  editor.append(individual.element,hint);
  const absolute=document.createElement("button");
  absolute.type="button";
  absolute.id="freeFinger"+(index+1);
  absolute.textContent="Assign any note or chord";
  absolute.addEventListener("click",()=>freeEditor.focus("finger-"+index));
  row.append(absolute,register.element,edit,editor,preview);
  function showDefinition() {
    const definition = customChordDefinitions[index];
    fields.name.value = definition.name;
    fields.degree.value = String((definition.degree ?? 0) + 1);
    fields.mode.value = definition.notes ? "notes" : definition.degreeOffsets ? "degrees" : "intervals";
    fields.notes.value = (definition.degreeOffsets?.map(value => value + 1) || definition.intervals || []).join(", ");
    individual.element.hidden = !definition.notes;
    fields.degree.closest("label").hidden = Boolean(definition.notes);
    fields.notes.closest("label").hidden = Boolean(definition.notes);
    if (definition.notes) individual.setValue(definition);
    hint.textContent = definition.notes
      ? "Each voice has its own note, octave and cent offset. Inversion raises the lowest voices by one octave."
      : definition.degreeOffsets
      ? "Use increasing scale degrees beginning with 1, such as 1, 3, 5. Their pitches follow the selected scale or makam."
      : "Use increasing semitone intervals beginning with 0, such as 0, 3.8, 7.02. Decimal values retain microtonal pitch.";
  }
  edit.addEventListener("click", () => {
    if (edit.disabled) return;
    if (selector.value !== "custom") customChordDefinitions[index] = normalizeChordSlot(selectedChordSlots()[index]);
    selector.value = "custom";
    showDefinition();
    changeSettings({target:selector});
    fields.notes.focus();
  });
  fields.mode.addEventListener("change", () => {
    try {
      customChordDefinitions[index] = convertChordSlot(customChordDefinitions[index],fields.mode.value,
        {scale:ui.scale.value,firstDegree:Number(ui.firstDegree.value),root:Number(ui.root.value)});
      showDefinition();
      changeSettings({target:fields.mode});
    } catch (error) {
      showDefinition();
      putCameraText(ui.chordEditStatus,"Finger " + (index + 1) + " · " + error.message);
    }
  });
  selector.addEventListener("change",()=>{
    if(selector.value==="custom")freeEditor.focus("finger-"+index);
  });
  for (const input of [fields.name,fields.degree,fields.notes])
    input.addEventListener("change", event => changeSettings(event));
  showDefinition();
  return {row,summary,edit,editor,fields,individual,register,hint,preview,showDefinition,absolute};
});
function readCustomChords() {
  chordEditError = "";
  if (!isFinger() || ui.chordBank.value !== "custom") return;
  for (const [index,selector] of fingerSelectors.entries()) {
    const {fields} = chordEditors[index];
    if (selector.value !== "custom") continue;
    try {
      if (fields.mode.value === "notes") {
        chordEditors[index].individual.setName(fields.name.value);
        customChordDefinitions[index] = chordEditors[index].individual.read();
        continue;
      }
      const text = fields.notes.value.trim();
      const tokens = text ? text.split(/[\s,]+/) : [];
      if (!tokens.length || tokens.some(value => !/^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/.test(value)))
        throw Error("Enter a comma-separated sequence of numbers.");
      const values = tokens.map(Number);
      const slot = {name:fields.name.value,degree:Number(fields.degree.value)-1,octaveOffset:customChordDefinitions[index].octaveOffset??0};
      if (fields.mode.value === "degrees") slot.degreeOffsets = values.map(value => value - 1);
      else slot.intervals = values;
      customChordDefinitions[index] = normalizeChordSlot(slot);
    } catch (error) {
      chordEditError = "Finger " + (index + 1) + " · " + error.message;
      break;
    }
  }
}
function openFingerEditor(index) {
  if (ui.editChordBank.disabled) return;
  ui.fingerEditorDetails.open=true;
  if (ui.chordBank.value==="custom") {
    const editor=chordEditors[index];
    editor.row.open=true;
    if (fingerSelectors[index].value!=="custom") editor.edit.click();
    editor.fields.name.focus();
    return;
  }
  const selected = selectedChordSlots();
  selected.forEach((slot,index) => { customChordDefinitions[index] = normalizeChordSlot(slot); });
  ui.chordBank.value = "custom";
  populateFingerChoices();
  fingerSelectors.forEach((selector,index) => {
    selector.value = "custom";
    chordEditors[index].showDefinition();
  });
  changeSettings({target:ui.chordBank});
  chordEditors[index].row.open=true;
  chordEditors[index].fields.name.focus();
}
ui.editChordBank.addEventListener("click",()=>openFingerEditor(0));
ui.fingerLegend.addEventListener("click",event=>{
  const button=event.target.closest("button[data-finger]");
  if (!button || button.disabled || ui.editChordBank.disabled) return;
  const count=Number(button.dataset.finger);
  if (songWorkspace?.active) songWorkspace.editFinger(count);
  else openFingerEditor(count-1);
});
function selectedChordSlots() {
  if (ui.chordBank.value==="custom") return fingerSelectors.map((el, i)=>
    el.value === "custom" ? customChordDefinitions[i] : factoryRegisters[i]
      ? {...normalizeChordSlot(el.value || defaultFingerSlots[i]),octaveOffset:factoryRegisters[i]}
      : el.value || defaultFingerSlots[i]);
  return ui.chordBank.value==="jazz" ? jazzFingerSlots : defaultFingerSlots;
}
let fingerSets=null, customSets=null, showMine=false;
const setSwitch=document.createElement("button"), customHost=document.createElement("div");
setSwitch.id="switchHandSets";setSwitch.type="button";setSwitch.hidden=true;
customHost.id="handCustomSets";customHost.hidden=true;
ui.fingerSongSets.before(setSwitch,customHost);

function customPads() {
  const legend=getGestureLegend(guideOptions());
  return (isFinger()?legend.fingers:legend.lanes).map((pad,index)=>({
    index,label:pad.chordLabel??pad.label,notes:pad.pitches
  })).filter(pad=>pad.notes.length);
}
function syncHandSets() {
  const available=!songWorkspace?.active && (isFinger() || roles().includes("chord"));
  setSwitch.hidden=!available || !fingerSets;
  setSwitch.textContent=cameraLanguage==="tr" ? (showMine?"Şarkı setleri":"Setlerim") : (showMine?"Song sets":"My sets");
  ui.fingerSongSets.hidden=!available || !fingerSets || showMine;
  customHost.hidden=!available || Boolean(fingerSets && !showMine);
  if (customHost.hidden) {
    customSets?.destroy();customSets=null;
  } else if (!customSets) {
    customSets=mountCustomSets(customHost,{
      scope:"hand",language:()=>cameraLanguage,bpm:()=>cameraAccompaniment?.snapshot().bpm ?? 110,
      pads:customPads,
      ...setPlayback({source:"custom:sets",pitches:chord=>chord.notes,rearticulate:()=>!ui.legato.checked,
        getSettings:cameraAccompaniment.linkedSettings,
        acquireOutput:acquireSongOutput,releaseSetOutput,stopAll,scoreClock:cameraAccompaniment.scoreClock,
        onAuditionNotes:(source,notes,out)=>cameraAccompaniment.harmony(source,notes,notes,out,!notes.length),
        onSound(chord,notes) {
          // A saved chord may no longer match its original finger assignment.
          const slot=notes.length && isFinger() && customPads().find(pad=>
            pad.index===chord.index && pad.notes.length===notes.length && pad.notes.every((n,i)=>n===notes[i]));
          [...ui.fingerLegend.children].forEach((el,i)=>el.classList.toggle("setPlaying",slot?.index===i));
        }})
    });
  }
}
// Keep the factory controller, page and unsaved finger edits while using
// those same chords in an independently stored sequence.
setSwitch.addEventListener("click",()=>{
  fingerSets?.stop();
  showMine=!showMine;
  syncHandSets();
  customSets?.open();
});
function setFingerBank(bank) {
  customChordDefinitions.splice(0,5,...bank.map(normalizeChordSlot));
  fingerSelectors.forEach((select,index)=>{select.value="custom";chordEditors[index].showDefinition();});
  session?.mapper.setChordSlots(bank);
  guide.configure(guideOptions());
}
function clearFingerSets() {
  fingerSets?.destroy();fingerSets=null;
  showMine=false;
}
function loadFingerSets(saved,song=saved?.id && findRepertoireSong(saved.id)) {
  clearFingerSets();
  if (!song || !isFinger() || ui.chordBank.value!=="custom") return;
  // The same arrangement can also be edited on stage while free play is hidden.
  if (saved?.edits) {
    const restored=initialFingerBank(song,saved);
    if (JSON.stringify(restored)!==JSON.stringify(selectedChordSlots().map(normalizeChordSlot)))
      setFingerBank(restored);
  }
  const fingers=()=>getGestureLegend(guideOptions()).fingers;
  fingerSets=mountFingerSets(ui.fingerSongSets,{song,saved,read:selectedChordSlots,
    getSettings:cameraAccompaniment.linkedSettings,
    slotPitches(definition,index){
      const options=guideOptions();
      options.chordSlots[index]=definition;
      return getGestureLegend(options).fingers[index].pitches;
    },
    labels:()=>fingers().map(slot=>slot.label),pitches:index=>fingers()[index].pitches,
    apply(bank) {
      chordEditError="";factoryRegisters.fill(0);setFingerBank(bank);
      refreshForm();saveFingerBank();
    },
    bpm:()=>cameraAccompaniment?.snapshot().bpm ?? song.bpm,
    acquireOutput:acquireSongOutput,releaseSetOutput,stopAll,scoreClock:cameraAccompaniment.scoreClock,
    onAuditionNotes:(source,notes,out)=>cameraAccompaniment.harmony(source,notes,notes,out,!notes.length),
    onSound(index) {
      [...ui.fingerLegend.children].forEach((el,i)=>el.classList.toggle("setPlaying",i===index));
    }});
}
window.addEventListener("tihulu-camera-language",()=>{
  syncHandSets();customSets?.refresh();fingerSets?.refresh();
});
function saveFingerBank() {
  if (ui.chordBank.value!=="custom" && !fingerBankRestored && !Object.keys(activeLanes()).length) return;
  try {
    const snapshot={layout:ui.layout.value,bank:ui.chordBank.value,scale:ui.scale.value,
      root:Number(ui.root.value),firstDegree:Number(ui.firstDegree.value),degreeCount:Number(ui.degreeCount.value),
      choices:fingerSelectors.map((el,i)=>el.value || defaultFingerSlots[i]),definitions:customChordDefinitions,
      registers:factoryRegisters,handSets:fingerSets?.capture()};
    localStorage.setItem(fingerBankKey,JSON.stringify(snapshot)); fingerBankRestored=true; pendingBankScale=null;
  } catch { /* Musical edits continue when persistent storage is unavailable. */ }
}
let fingerBankRestored=false, pendingBankScale=null;
function restoreFingerBank() {
  try {
    const raw=localStorage.getItem(fingerBankKey);
    if(!raw || raw.length>128*1024) return;
    const data=JSON.parse(raw);
    if(!Object.hasOwn(layouts,data.layout) ||
       !(layouts[data.layout].roles.includes("fingerChord") || Object.keys(freeLanes[laneRole(data.layout)]??{}).length) ||
       !["custom","degrees","jazz"].includes(data.bank) ||
       ![data.choices,data.definitions,data.registers].every(list=>Array.isArray(list) && list.length===5) ||
       !data.choices.every(choice=>typeof choice==="string" && (choice==="custom" || normalizeChordSlot(choice))) ||
       !data.registers.every(n=>Number.isInteger(n)&&Math.abs(n)<=10) ||
       !Number.isInteger(data.root) || data.root<0 || data.root>127 || !Number.isInteger(data.firstDegree) ||
       data.firstDegree<0 || data.firstDegree>128 || !Number.isInteger(data.degreeCount) ||
       data.degreeCount<1 || data.degreeCount>129) return;
    const definitions=data.definitions.map(normalizeChordSlot);
    // When the bank references an imported tuning, wait until that scale is available.
    if (!Object.hasOwn(scales,data.scale)) { pendingBankScale=data.scale; return; }
    pendingBankScale=null;
    populateCollections(scales[data.scale].group); ui.scale.value=data.scale; ui.root.value=String(data.root);
    if (!ui.root.value) return;
    populatePitchRange(true);
    if([...ui.firstDegree.options].some(o=>Number(o.value)===data.firstDegree)) ui.firstDegree.value=String(data.firstDegree);
    ui.degreeCount.value=String(data.degreeCount);
    customChordDefinitions.splice(0,5,...definitions); factoryRegisters.splice(0,5,...data.registers);
    ui.layout.value=data.layout; ui.chordBank.value=data.bank;
    populateFingerChoices();
    fingerSelectors.forEach((el,i)=>{el.value=data.choices[i];chordEditors[i].showDefinition();});
    if (data.handSets && isFinger()) loadFingerSets(data.handSets);
    fingerBankRestored=true;
    changeSettings({target:ui.layout});showTuning();
  } catch { /* An incompatible saved bank leaves the initial studio usable. */ }
}
// Finger edits use the existing five-slot bank. Height lanes are saved by
// role and absolute degree, so changing scale or root never revoices them.
const freeLaneKey="tihulu.handStudio.freeLanes.v1";
const freeLanes={note:{},chord:{}};
function checkedMap(role,data) {
  const map=normalizeLaneAssignments(data);
  if(role==="note" && Object.values(map).some(slot=>slot.notes.length!==1))
    throw RangeError("A melody lane takes one note.");
  return map;
}
try {
  const saved=JSON.parse(localStorage.getItem(freeLaneKey));
  if(saved?.version===1)for(const role of ["note","chord"])freeLanes[role]=checkedMap(role,saved[role]);
} catch { /* Ignore an unavailable or invalid local map. */ }
function saveLanes(){
  try { localStorage.setItem(freeLaneKey,JSON.stringify({version:1,...freeLanes})); } catch {}
}
function laneRole(layout=ui.layout.value) {
  return layouts[layout]?.roles.find(role=>role==="chord"||role==="note");
}
function activeLanes(){
  return songWorkspace?.active ? {} : freeLanes[laneRole()]??{};
}
function tunedLanes() {
  return Object.values(activeLanes()).some(slot=>slot.notes.some(n=>!Number.isInteger(n.cents/100)));
}
const freeEditor=createFreeAssignments({
  after:ui.layout.closest("label"),language:()=>document.documentElement.lang==="de"?"de":cameraLanguage,
  noteName:pitch=>noteName(pitch),
  onAssign({role,index},entry) {
    if(ui.layout.disabled||songWorkspace?.active)return;
    const definition=entry && normalizeChordSlot(entry);
    if(role==="finger"){
      if(!isFinger())return;
      const selected=selectedChordSlots();
      if(ui.chordBank.value!=="custom"){
        ui.chordBank.value="custom";
        populateFingerChoices();
        selected.forEach((slot,i)=>{
          factoryRegisters[i]=0;
          fingerSelectors[i].value=slot;
        });
      }
      customChordDefinitions[index]=definition||normalizeChordSlot(defaultFingerSlots[index]);
      factoryRegisters[index]=0;
      fingerSelectors[index].value=definition?"custom":defaultFingerSlots[index];
      chordEditors[index].showDefinition();
      changeSettings({target:fingerSelectors[index]});
    }else{
      if(role!==laneRole())return;
      if(definition)freeLanes[role][index]=definition;
      else delete freeLanes[role][index];
      saveLanes();
      changeSettings({target:ui.layout});
    }
  }
});
function refreshAssignments(options,locked){
  const items=[];
  if(!onlyHelper()&&!songWorkspace?.active){
    const {fingers,lanes}=getGestureLegend(options);
    if(isFinger())fingers.forEach((finger,index)=>items.push({
      key:"finger-"+index,role:"finger",index,label:finger.label,pitches:finger.pitches,
      fixed:Boolean(options.chordSlots[index]?.notes)
    }));
    const role=laneRole();
    if(role)for(const lane of lanes)items.push({
      key:role+"-"+lane.degree,role,index:lane.degree,
      fixed:Boolean(options.laneAssignments[lane.degree]),
      label:role==="chord"?lane.chordLabel:lane.label,
      pitches:role==="chord"?lane.pitches:[lane.pitch]
    });
  }
  freeEditor.refresh({items,disabled:locked,layout:ui.layout.value});
}
window.addEventListener("tihulu-camera-language",()=>refreshAssignments(guideOptions(),ui.layout.disabled));

function guideOptions() {
  return {layout:ui.layout.value,scale:ui.scale.value,chord:ui.chord.value,root:Number(ui.root.value),
    firstDegree:Number(ui.firstDegree.value),degreeCount:Number(ui.degreeCount.value),
    chordSlots:selectedChordSlots(),chordOctaveOffset:laneOffset,laneAssignments:activeLanes(),swap:ui.swap.checked,mirror:ui.mirror.checked,
    helperAssignments:helperAssignments(),controllers:selectedControllers(),sustainLatch:ui.sustainLatch.checked,
    fingerDebounceMS:Number(ui.fingerDebounce.value),fingerStableFrames:Number(ui.fingerFrames.value),legato:ui.legato.checked};
}
const ctx = ui.overlay.getContext("2d");
const names = ["C","C♯","D","E♭","E","F","F♯","G","A♭","A","B♭","B"];
const noteName = n => {
  const base = Math.round(n), cents = Math.round((n-base)*100);
  return names[((base%12)+12)%12]+(Math.floor(base/12)-1)+(cents ? " "+(cents>0?"+":"")+cents+"¢" : "");
};
function optionList(select, pairs) {
  select.replaceChildren(...pairs.map(([value,label]) => new Option(label,String(value))));
  translateControls(select);
}
optionList(ui.layout,Object.entries(layouts).filter(([id]) => id !== "helper").map(([id,entry])=>[id,entry.label]));
optionList(ui.chord,Object.entries(chords).map(([id,entry])=>[id,entry.label]));
function scaleFamily(group) {
  if (group === "Classical & chord scales") return "Classical";
  if (group === "Mathematical / experimental") return "Experimental";
  if (group === "Jazz" || group === personalGroup) return group;
  return "World";
}
function populateCollections(group) {
  const groups = [...new Set(Object.values(scales).map(entry => entry.group))];
  const family = scaleFamily(group);
  const families = [...new Set(groups.map(scaleFamily))];
  optionList(ui.scaleFamily, families.map(label => [label, label]));
  ui.scaleFamily.value = family;
  ui.scaleTraditionBox.hidden = family !== "World";
  optionList(ui.scaleGroup, groups.filter(label => scaleFamily(label) === family).map(label => [label, label]));
  ui.scaleGroup.value = group;
  populateScaleMenu();
}
function populateScaleMenu() {
  const entries = Object.entries(scales).filter(([, entry]) => entry.group === ui.scaleGroup.value);
  if (ui.scaleGroup.value === personalGroup)
    entries.sort(([, a], [, b]) => Number(Boolean(b.favorite)) - Number(Boolean(a.favorite)) || a.label.localeCompare(b.label));
  optionList(ui.scale, entries.map(([id,entry]) => [id, (entry.favorite ? "★ " : "") + entry.label +
    (Number.isInteger(entry.root) ? " · " + noteName(entry.root) : "")]));
}
function populatePitchRange(reset) {
  const entry = scales[ui.scale.value], root = Number(ui.root.value);
  const count = entry.steps.length + (entry.octavePeriodic ? 1 : 0);
  const choices = Array.from({length:count}, (_, index) => {
    const pitch = root + (index === entry.steps.length ? 12 : entry.steps[index]);
    return [index, "Degree " + (index + 1) + " · " + noteName(pitch), pitch];
  }).filter(([, , pitch]) => pitch >= 0 && pitch <= 127);
  const previous = reset ? entry.firstDegree ?? 0 : Number(ui.firstDegree.value);
  optionList(ui.firstDegree, choices);
  ui.firstDegree.value = String(Math.min(previous, choices.at(-1)?.[0] ?? 0));
  if (!ui.firstDegree.value) ui.firstDegree.selectedIndex = 0;
  const visible = reset ? entry.degreeCount ?? Math.min(count, count > 13 ? 8 : count) : Number(ui.degreeCount.value);
  ui.degreeCount.value = String(Math.max(1, Math.min(25, Math.round(visible || 8))));
}
function showTuning() {
  const id = ui.scale.value, entry = scales[id];
  const cents = entry.steps.map(step => Number((step * 100).toFixed(2)));
  const kind = {theoretical:"Theoretical pitch collection", approximation:"Approximate pitch model",
    researchPrototype:"Published research prototype", mathematical:"Mathematical tuning", documentedSample:"Documented sample"};
  ui.scaleRange.textContent = (kind[entry.kind] || entry.kind) + " · " + entry.steps.length +
    (entry.octavePeriodic ? " degrees per octave" : " degrees in a finite reference");
  ui.scaleCents.textContent = "Cents from root · " + cents.join(" · ");
  const divisions = entry.equalDivisions ?? entry.commaDivisions;
  ui.scaleCommas.hidden = !divisions;
  const referenceShift = entry.nativeInputs ? entry.root - entry.nativeTonic : 0;
  ui.scaleCommas.textContent = divisions ? divisions + "-EDO positions · " + entry.steps
    .map(n => Number(((n + referenceShift) * divisions / 12).toFixed(4))).join(" · ") : "";
  ui.nativeMapping.hidden = !entry.nativeInputs;
  ui.nativeMapping.textContent = entry.nativeInputs ? "Original keyboard tonic " + noteName(entry.nativeTonic) +
    " · Input key → applied pitch · " + entry.nativeInputs.map((key, index) =>
      noteName(key) + " → " + noteName(entry.root + entry.steps[index])).join(" · ") : "";
  ui.scaleNote.textContent = entry.note;
  ui.scaleSource.textContent = entry.source;
}
populateCollections(scales["classical.Major"].group);
optionList(ui.root,Array.from({length:128},(_,i)=>[i,noteName(i)]));
ui.layout.value="note";ui.scale.value="classical.Major";ui.root.value="60";

const bones=[[0,1,2,3,4],[0,5,6,7,8],[5,9,10,11,12],[9,13,14,15,16],[13,17,18,19,20],[0,17]];
const colors=["#99f8c6","#ffc489"];
const empty = {hands:[],pitches:[],helpers:[]};
let midi=null, midiRequest=0, session=null, acquiring=false, closing=false, testRun=null, releaseDebt=null;
let pitchCheck=null,midiPanel=null;
const panelRangeKey='tihulu-hand-panel-note-range-v1';
let panelNoteRange=null;
try{panelNoteRange=normalizeNoteRange(JSON.parse(localStorage.getItem(panelRangeKey))) ?? null;}catch{}
let cameraAccompaniment=null, songRun=null, songWorkspace=null, freeConfiguration=null, presetLibrary=null, repertoireStage=null;
let handRows=[], lastRoute="";
let instrumentOutput=ui.output.value;
const midiTuningKey="tihulu.handStudio.midiTuning.v1";
try { if (localStorage.getItem(midiTuningKey)==="melody") ui.midiTuning.value="melody"; } catch {}
const toneKey="tihulu.handStudio.tone.v1";
let currentTone="grand-piano";
try {
  const saved=localStorage.getItem(toneKey);
  if (isHandTone(saved)) currentTone=saved;
} catch { /* Sound selection remains available in memory. */ }
const foldSound = text => text.toLowerCase().normalize("NFD").replace(/\p{M}/gu,"").replaceAll("ı","i")
  .replace(/[^a-z0-9]+/g," ").trim();
const toneLabels = new Map(handToneGroups.map(group=>[group.id,group.name]));
const searchTones = handTones.map(tone=>{
  const group=toneLabels.get(tone.group);
  return {tone,group,words:foldSound([tone.id, tone.name.en,tone.name.tr,group.en,group.tr].join(" "))};
});
function renderToneSearch() {
  const query=foldSound(ui.toneSearch.value);
  ui.toneMatches.replaceChildren();
  ui.toneMatches.hidden=!query;
  const matches=query ? searchTones.filter(({words})=>query.split(" ").every(word=>words.includes(word))) : searchTones;
  ui.toneCount.textContent=(query ? matches.length+" / " : "")+handTones.length+(cameraLanguage==="tr"?" ses":" sounds");
  if(!query)return;
  if(!matches.length) {
    const message=document.createElement("span");
    message.setAttribute("role","status");
    putCameraText(message,"No matching instruments");
    ui.toneMatches.append(message);
  }
  for(const {tone,group} of matches) {
    const button=document.createElement("button"),family=document.createElement("small");
    button.type="button";button.dataset.tone=tone.id;
    button.setAttribute("aria-pressed",String(tone.id===currentTone));
    button.disabled=ui.tone.disabled;
    family.textContent=group[cameraLanguage];
    button.append(tone.name[cameraLanguage],family);
    button.addEventListener("click",()=>{
      ui.tone.value=tone.id;
      ui.tone.dispatchEvent(new Event("change",{bubbles:true}));
      ui.tone.focus({preventScroll:true});
    });
    ui.toneMatches.append(button);
  }
}
function renderTones() {
  ui.tone.replaceChildren();
  for(const group of handToneGroups) {
    const section=document.createElement("optgroup");
    section.label=group.name[cameraLanguage];
    for(const tone of handTones.filter(t=>t.group===group.id))
      section.append(new Option(tone.name[cameraLanguage],tone.id));
    ui.tone.append(section);
  }
  ui.tone.value=currentTone;
  installStudioSwitch(ui.tone);
  const label=cameraLanguage==="tr"?"Enstrüman ara":"Search instruments";
  ui.toneSearch.placeholder=label;
  ui.toneSearch.setAttribute("aria-label",label);
  renderToneSearch();
}
function chooseTone(id) {
  if(!isHandTone(id)) {ui.tone.value=currentTone;return;}
  // A patch change applies to new attacks. Held camera, pedal and song notes
  // retain their own envelopes and fractional pitches until their owner lets go.
  const output=(session || songRun)?.output;
  if(output && ui.output.value==="synth")output.setTone(id);
  currentTone=id;ui.tone.value=id;ui.toneSearch.value="";ui.tone.dispatchEvent(new Event("tihulu-tone"));warmRange(null,id);
  putCameraText(ui.tonePreviewNotes,"");
  renderToneSearch();
  try {localStorage.setItem(toneKey,id);} catch { /* Session only. */ }
}
ui.toneSearch.addEventListener("input",renderToneSearch);
ui.toneSearch.addEventListener("keydown",event=>{
  if(event.isComposing)return;
  if(event.key==="Enter" && !ui.toneMatches.hidden) {
    event.preventDefault();ui.toneMatches.querySelector("button")?.click();
  } else if(event.key==="Escape") {
    ui.toneSearch.value="";renderToneSearch();
  }
});
ui.tone.addEventListener("change",()=>{
  if(ui.tone.disabled) {ui.tone.value=currentTone;return;}
  try {chooseTone(ui.tone.value);}
  catch {ui.tone.value=currentTone;putCameraText(ui.tonePreviewNotes,"The sound could not be changed.");}
});
renderTones();
window.addEventListener("tihulu-camera-language",renderTones);
const roles = () => ui.swap.checked ? [...layouts[ui.layout.value].roles].reverse() : layouts[ui.layout.value].roles;
const nextMelodicChannel = ch => (ch % 16 + 1) === 10 ? 11 : ch % 16 + 1;
const selectedPort = () => midi?.outputs.get(ui.port.value);
const nativeMIDI = Boolean(window.TihuluStudioMIDI);
const logicName = nativeMIDI ? "Tihulu Hand Studio Out" : "Logic Pro Virtual In";
if (nativeMIDI) ui.logic.textContent = "Use Hand Studio MIDI Out";
const isLogic = port => port?.name?.trim().toLowerCase() === logicName.toLowerCase();
const isHaptics = port => port?.name?.trim().toLowerCase() === "nospeaker haptic midi in";
const helperRoles = () => roles().filter(role=>role==="helper").length;
const onlyHelper = () => roles().every(role => role === "helper" || role === "multiHelper");
function microtonal() {
  if (songWorkspace?.active || fingerSets?.microtonal || customSets?.microtonal) return true;
  if (onlyHelper()) return false;
  if (tunedLanes() || scales[ui.scale.value].steps.some(pitch => !Number.isInteger(pitch))) return true;
  return isFinger() && getGestureLegend(guideOptions()).fingers
    .some(chord => chord.pitches.some(pitch => !Number.isInteger(pitch)));
}
function pitchedMIDITuning() {
  return ui.output.value==="midi" && !onlyHelper() && !isHaptics(selectedPort()) ? ui.midiTuning.value : null;
}
function independentVoiceChannels() {
  return pitchedMIDITuning()!=="melody" && microtonal();
}
function firstNoteChannel(primary) {
  return independentVoiceChannels() ? nextMelodicChannel(primary) : primary;
}
function mixedMIDITarget() {
  return ui.output.value==="midi" && helperRoles()===1 && independentVoiceChannels() ? ui.helperTarget.value : null;
}
function say(msg,error=false) {
  putCameraText(ui.status,msg);
  ui.status.dataset.error=String(error);
}
function renderHands(frame) {
  const assignments = helperAssignments();
  roles().forEach((role,i)=>{
    const hand = frame.hands.find(h=>h.slot===i);
    const assignment = assignments.find(entry => entry.slot === i);
    const label = role === "helper" || role === "multiHelper" ? "Helpers" : role==="fingerChord"?"Finger chords":role==="chord"?"Chord":"Melody";
    let tip = !hand ? (session?"Show an open hand":"Camera off") :
      hand.pitches?.length ? hand.pitches.map(noteName).join(" · ") : hand.armed ? "Hand detected · pinch to play" : "Hand detected · open to arm";
    if (hand && role==="fingerChord") tip=hand.stableCount && hand.pitches?.length ? hand.stableCount+" · "+hand.chordLabel+" · playing" : hand.count===0 ? "Fist · released" : "Hold up 1–5 fingers";
    if (hand && role==="fingerChord" && hand.stableCount > 0 && hand.count === hand.stableCount && !hand.pitches?.length)
      tip = hand.chordLabel + " · choose another finger assignment";
    if (hand && assignment && (role === "helper" || role === "multiHelper"))
      tip=effectReadout(hand.controls,assignment.controllers).join(" · ") || "No effects selected for this hand";
    if (hand && role==="note" && hand.armed && !hand.pinched && hand.pitchLabel) tip=hand.pitchLabel+" · ready · pinch to play";
    if (!hand && session && role==="fingerChord") tip="Show 1–5 fingers";
    if (hand?.missingUntil != null) tip="Holding the last note · looking for this hand";
    const title=(roles().length===2 ? (i===0?"Starts left · ":"Starts right · ") : "")+label;
    const [a,b]=handRows[i];putCameraText(a,title);putCameraText(b,tip);
  });
}
function initHandRows(){
  handRows=[];ui.hands.replaceChildren();
  for(const role of roles()){
    const box=document.createElement("div");box.className="hand";
    const a=document.createElement("strong"),b=document.createElement("span");
    box.append(a,b);ui.hands.append(box);handRows.push([a,b]);
  }
  renderHands(empty);
}
function refreshForm() {
  syncHandSets();
  midiPanel?.refresh();
  const locked=Boolean(session||acquiring||closing||testRun||releaseDebt||songRun),midiMode=ui.output.value==="midi";
  if (ui.midiPitchCheck) {
    ui.midiPitchCheck.hidden=locked || !midiMode || isHaptics(selectedPort());
    if (locked) pitchCheck?.stop();
    else pitchCheck?.refresh();
  }
  const cameraError=cameraSettingsError();
  putCameraText(ui.cameraSettingsStatus,cameraError);
  const lockChanged=ui.layout.disabled!==locked;
  for(const el of [ui.layout,ui.swap,ui.scaleFamily,ui.scaleGroup,ui.scale,ui.chord,ui.root,ui.firstDegree,ui.degreeCount,ui.output,ui.port,ui.channel,ui.midiTuning,ui.helperTarget,ui.facing,ui.device,ui.noteGap,ui.fingerDebounce,ui.fingerFrames,ui.legato,ui.mirror,ui.chordBank,ui.keyboardInput,...fingerSelectors,ui.importScales,ui.editChordBank]) el.disabled=locked;
  if (lockChanged) presetLibrary?.formLockChanged(locked);
  ui.fingerSettings.hidden=!isFinger() || Boolean(songWorkspace?.active);
  ui.layout.closest("label").hidden=Boolean(songWorkspace?.active);
  ui.customSlots.hidden=ui.chordBank.value!=="custom";
  ui.editChordBank.hidden=ui.chordBank.value==="custom";
  ui.fingerEditorDetails.hidden=ui.customSlots.hidden;
  putCameraText(ui.chordEditStatus,chordEditError);
  ui.chordEditStatus.dataset.error=String(Boolean(chordEditError));
  const options=guideOptions();
  refreshAssignments(options,locked);
  const fingerPreview = isFinger() ? getGestureLegend(options).fingers : [];
  for (const [index,editor] of chordEditors.entries()) {
    editor.editor.hidden = fingerSelectors[index].value !== "custom";
    editor.edit.hidden = !editor.editor.hidden;
    editor.absolute.disabled=editor.edit.disabled = locked;
    for (const input of Object.values(editor.fields)) input.disabled = locked;
    editor.individual.setDisabled(locked);
    if(!ui.fingerSettings.hidden && !ui.customSlots.hidden)
      editor.register.update(options.chordSlots[index],options,locked);
    editor.summary.textContent=(index+1)+(index===0?" finger":" fingers")+" · "+(fingerPreview[index]?.label || "Chord");
    editor.preview.textContent = fingerPreview[index]?.pitches.map(noteName).join(" · ") || "Outside the selected pitch range";
  }
  refreshEffects(locked);
  ui.keyboardInputBox.hidden=!onlyHelper();
  guide.configure(guideOptions());
  for (const button of ui.fingerLegend.querySelectorAll("button")) button.disabled=locked;
  ui.midiPanel.hidden=!midiMode;ui.toneBox.hidden=midiMode;ui.synthControls.hidden=midiMode;ui.pitchControls.hidden=onlyHelper() || Boolean(songWorkspace?.active);
  ui.tone.disabled=ui.toneSearch.disabled=Boolean(midiMode||acquiring||closing||releaseDebt||testRun||songRun?.pending);
  ui.previewChord.disabled=locked||midiMode||Boolean(chordEditError);
  for(const button of ui.toneMatches.querySelectorAll("button"))button.disabled=ui.tone.disabled;
  for (const {input} of soundInputs.values()) input.disabled = acquiring || closing || Boolean(releaseDebt) || midiMode;
  ui.resetSound.disabled = acquiring || closing || Boolean(releaseDebt) || midiMode;
  ui.swapBox.hidden=roles().length!==2||roles()[0]===roles()[1];
  ui.chordBox.hidden=!roles().includes("chord");
  ui.laneChordRegisterBox.hidden=ui.chordBox.hidden;
  let laneOctaveError=false;
  if(!ui.chordBox.hidden) {
    const {lanes}=getGestureLegend(options);
    const registers=laneChordOctaves(options,lanes);
    laneRegister.updateChoices(registers,laneOffset,locked);
    laneOctaveError=!registers.some(choice=>choice.offset===laneOffset);
    ui.laneChordPreview.textContent=!laneOctaveError
      ? "Lowest lane · "+lanes[0].pitches.map(noteName).join(" · ") : "Choose an octave that fits this pitch range.";
  }
  const helperTarget=mixedMIDITarget();
  const tuning=pitchedMIDITuning(), melody=tuning==="melody";
  ui.midiTuningBox.hidden=tuning===null;
  ui.helperTargetBox.hidden=helperTarget===null;
  ui.channelLabel.textContent=independentVoiceChannels()?"Primary channel":"MIDI channel";
  const hasMIDI=typeof navigator.requestMIDIAccess==="function",port=selectedPort(),validPort=port?.state==="connected";
  const ch=Number(ui.channel.value),drumConflict=melody && ch===10;
  const validChannel=Number.isInteger(ch)&&ch>=1&&ch<=16&&!drumConflict;
  ui.output.options[0].disabled=onlyHelper();
  ui.logic.disabled=ui.scan.disabled=locked||!hasMIDI;
  ui.test.disabled=locked||!validChannel||!validPort||onlyHelper();
  ui.testSound.hidden=midiMode;ui.testSound.disabled=locked||midiMode;
  ui.synthReceipt.hidden=midiMode;
  if(session)putCameraText(ui.synthReceipt,"");
  ui.setupMIDI.hidden=!midiMode||locked;
  ui.setupMIDI.textContent=validPort?"Output settings":"Set up MIDI";
  let destination="This device · synth";
  if(midiMode){
    if(!hasMIDI)destination="MIDI unavailable in this browser";
    else if(!validPort)destination="Choose a MIDI destination";
    else if(drumConflict)destination="Channel 10 is reserved for drums. Choose another melody channel.";
    else if(!validChannel)destination="Choose a MIDI channel from 1 to 16";
    else {
      const channels=independentVoiceChannels()?"notes start on channel "+firstNoteChannel(ch):"channel "+ch;
      const portLabel=(port.name||"MIDI destination")+(isHaptics(port)?" · trackpad vibration":"");
      destination=portLabel+" · "+channels;
      if (helperTarget==="camera") destination+=" · Helper on camera notes";
      if (helperTarget==="keyboard") destination+=" · Helper on keyboard channel "+ch;
    }
  }
  ui.destination.textContent=destination;
  ui.start.disabled=Boolean(session||acquiring||closing||testRun||releaseDebt||songRun?.pending)||Boolean(chordEditError||cameraError||laneOctaveError)||(onlyHelper() && !selectedControllers()?.length)||(midiMode&&(!validPort||!validChannel));
  ui.stop.disabled=closing||!(session||testRun||releaseDebt||songRun);
  ui.stop.textContent=releaseDebt?"Retry MIDI release":"Stop & release";
  ui.playingTip.textContent=onlyHelper()?"Play your keyboard and use the selected hand gestures to shape its sound." :
    roles().length===2?"Show open hands on the indicated sides to begin. Pinch a note or chord hand to play.":"Show an open hand, then pinch thumb and index to play. Raise your hand to raise the pitch.";
  if(isFinger()) ui.playingTip.textContent=ui.layout.value==="expressiveChords"?"Hold up 1–5 fingers to play a chord and make a fist to release. Choose the effects that hand controls.":
    "Hold up 1–5 fingers to play the chord shown on camera. Make a fist to release.";
  if(onlyHelper() && !selectedControllers()?.length)
    ui.playingTip.textContent="Select at least one effect to start Helpers.";
  refreshAudio();
  songWorkspace?.refresh();
  for (const area of [ui.playingTip,ui.destination,ui.stage.querySelector(".guideHints"),ui.cameraEffects,ui.fingerEditorDetails,ui.synthControls,ui.stop,ui.setupMIDI,ui.channelLabel,ui.rootLabel]) translateControls(area);
  if(!midiMode)return;
  let route;
  if(!hasMIDI)route="Web MIDI is unavailable here. On a phone or tablet, pair with the Mac and choose Play → Webcam Music. On this Mac, use the native camera → DAW preset.";
  else if(!validPort)route=nativeMIDI?"Choose Use Hand Studio MIDI Out, then select Tihulu Hand Studio Out on your receiving track.":"Choose Use Logic Pro Virtual In for Logic, or find a MIDI destination.";
  else if(drumConflict)route="Channel 10 is reserved for drums. Choose another melody channel.";
  else if(!validChannel)route="Choose a MIDI channel from 1 to 16.";
  else if(isHaptics(port))route="This destination drives trackpad vibration. Choose a DAW MIDI destination to play an instrument.";
  else if(onlyHelper())route=ui.keyboardInput.value ?
    "In your DAW, listen to "+(port.name||"this destination")+" only. The selected keyboard and camera share channel "+ch+"; the camera adds your selected effects." :
    "Send the selected camera effects to your instrument on channel "+ch+". To route your keyboard through Hand Studio too, choose its input here.";
  else if(melody) {
    route="Play one tuned note on the selected channel. A chord plays its highest note. Set the instrument’s pitch bend range to ±2 semitones.";
    if(helperRoles())route+=" · The Helper shapes the camera melody on this channel.";
  }
  else if(helperTarget==="keyboard") {
    route="Use a separate instrument for your keyboard and its Helper on the primary channel. Route only the camera note channels to the camera instrument, with independent ±2-semitone bends.";
  }
  else if(independentVoiceChannels()) {
    route=isLogic(port) || /^IAC (Driver|Bus)\b/i.test(port.name||"")
      ? "For chords, set the primary channel to 1 and route all note channels unchanged to one DAW instrument, with a per-note bend range of ±2 semitones. In Logic Pro, set MIDI In Channel and MIDI Out Channel to All and use MIDI Mono Mode (common channel 1) with Mono Mode Pitch Range 2."
      : "Each note uses its own channel. Set the instrument’s per-channel pitch bend range to ±2 semitones.";
    route+=" · For a single-channel instrument, choose Melody.";
    if (helperTarget==="camera" && selectedControllers()?.includes("pitch"))
      route+=" · The selected pitch movement bends all camera notes together by up to 150 cents.";
  }
  else if(isLogic(port)||/^IAC (Driver|Bus)\b/i.test(port.name||""))route="In your DAW, arm an instrument track, select "+port.name+" as its MIDI input, and match channel "+ch+".";
  else route="Camera MIDI goes to "+(port.name||"this destination")+" on channel "+ch+".";
  if(route!==lastRoute){putCameraText(ui.route,route);lastRoute=route;}
}
let customChoiceKey="";
function populateFingerChoices() {
  const key=ui.scale.value+"/"+ui.root.value+"/"+ui.firstDegree.value;
  if(customChoiceKey===key)return;
  const saved=fingerSelectors.map((el,i)=>el.value || defaultFingerSlots[i]);
  const choices = getFingerChordChoices({scale:ui.scale.value, root:Number(ui.root.value), firstDegree:Number(ui.firstDegree.value)});
  fingerSelectors.forEach((el,i) => {
    el.replaceChildren(...choices.map(({id,label,pitches}) => {
      const option = new Option(label,id);
      option.disabled = !pitches.length;
      return option;
    }));
    el.append(new Option("Custom notes…","custom"));
    el.value = saved[i];
  });
  customChoiceKey=key;
}
function showRootMenu(entry,root) {
  ui.rootLabel.textContent = entry.nativeInputs ? "Transpose" : "Root";
  optionList(ui.root, Array.from({length:128}, (_, index) => [index, entry.nativeInputs
      ? (index - entry.root > 0 ? "+" : "") + (index - entry.root) + " semitones" : noteName(index)]));
  ui.root.value = String(root);
}
function changeSettings(event) {
  putCameraText(ui.tonePreviewNotes,"");
  let target = event?.target;
  if (target === ui.scaleFamily) {
    const group = Object.values(scales).find(entry => scaleFamily(entry.group) === ui.scaleFamily.value).group;
    populateCollections(group);
    target = ui.scaleGroup;
  }
  if (target === ui.scaleGroup) populateScaleMenu();
  if (target === ui.scaleGroup || target === ui.scale) {
    const entry = scales[ui.scale.value], root = entry.root ?? Number(ui.root.value);
    showRootMenu(entry,root);
  }
  const entry = scales[ui.scale.value];
  const maximumRoot = Math.floor(127 - entry.steps[0]);
  for (const option of ui.root.options) option.disabled = Number(option.value) > maximumRoot;
  if (Number(ui.root.value) > maximumRoot) ui.root.value = String(maximumRoot);
  if (!event || [ui.scaleGroup,ui.scale,ui.root,ui.degreeCount].includes(target))
    populatePitchRange(!event || target === ui.scaleGroup || target === ui.scale);
  if (!event || target === ui.scaleGroup || target === ui.scale) showTuning();
  if (isFinger() && ui.chordBank.value === "custom") populateFingerChoices();
  readCustomChords();
  if (fingerSets && !songWorkspace?.active) {
    if (!isFinger() || ui.chordBank.value!=="custom") clearFingerSets();
    else if (!chordEditError) fingerSets.refresh();
  }
  midiRequest++;putCameraText(ui.receipt,"");putCameraText(ui.synthReceipt,"");
  if(target===ui.midiTuning) {
    try { localStorage.setItem(midiTuningKey,ui.midiTuning.value); } catch {}
  }
  if(event?.target===ui.output&&!onlyHelper())instrumentOutput=ui.output.value;
  if(onlyHelper())ui.output.value="midi";
  else if(event?.target===ui.layout)ui.output.value=instrumentOutput;
  ui.picture.classList.toggle("mirror",ui.mirror.checked);
  initHandRows();refreshForm();
  if (!chordEditError) customSets?.refresh();
  if(event && !songWorkspace?.active && !chordEditError &&
     (isFinger() || Object.keys(activeLanes()).length)) saveFingerBank();
}
for(const el of [ui.layout,ui.swap,ui.scaleFamily,ui.scaleGroup,ui.scale,ui.chord,ui.root,ui.firstDegree,ui.degreeCount,ui.output,ui.channel,ui.midiTuning,ui.helperTarget,ui.facing,ui.device,ui.noteGap,ui.fingerDebounce,ui.fingerFrames,ui.legato,ui.mirror,ui.port,ui.chordBank,ui.keyboardInput,...fingerSelectors])el.addEventListener("change",changeSettings);
let importSequence = 0;
function applyImportedScales(records) {
  replacePersonalScales(records);
  customChoiceKey = "";
  populateCollections(personalGroup);
  if(pendingBankScale && Object.hasOwn(records,pendingBankScale)) restoreFingerBank();
  else changeSettings({target:ui.scale});
  const count = Object.keys(records).length;
  putCameraText(ui.importStatus,records["personal.keyboard"]
    ? "Current keyboard pitches and applied cents loaded. Choose the starting degree, then Start camera."
    : count + (count === 1 ? " personal scale available" : " personal scales available") + " for this session.");
}
ui.importScales.addEventListener("change", async () => {
  const sequence = ++importSequence;
  const file = ui.importScales.files[0];
  ui.importScales.value = "";
  if (!file || ui.importScales.disabled) return;
  try {
    if (file.size > practiceFileLimit) throw new Error("Choose a Studio scale file of at most 256 KiB.");
    const records = parsePracticeScales(await file.text());
    if (sequence !== importSequence) return;
    if (ui.importScales.disabled) throw new Error("Stop playback and select the file again.");
    applyImportedScales(records);
  } catch (error) {
    if (sequence === importSequence)
      putCameraText(ui.importStatus,error instanceof SyntaxError ? "Choose a valid Studio JSON file." : error.message);
  }
});
function refreshPorts() {
  const keyboard=ui.keyboardInput.value;
  const inputs=Array.from(midi?.inputs?.values()||[]).filter(input=>input.state==="connected");
  optionList(ui.keyboardInput,[["","Camera controls only"],...inputs.map(p=>[p.id,p.name||"MIDI keyboard"])]);
  if(inputs.some(input=>input.id===keyboard))ui.keyboardInput.value=keyboard;
  if(session?.keyboardID && !inputs.some(input=>input.id===session.keyboardID))void stopAll("Keyboard disconnected. Camera and keyboard notes released.",true);
  const selected=ui.port.value;
  const outputs=Array.from(midi?.outputs.values()||[]).filter(p=>p.state==="connected");
  optionList(ui.port,[["","Choose a destination"],...outputs.map(p=>[p.id,(p.name||"MIDI destination")+(isHaptics(p)?" · trackpad vibration":"")])]);
  ui.port.value=outputs.some(p=>p.id===selected)?selected:"";
  if(selected&&!ui.port.value){
    putCameraText(ui.receipt,"");
    if(session?.portID===selected || testRun?.portID===selected || songRun?.portID===selected)void stopAll("MIDI destination disconnected.",true);
  }
  if(releaseDebt&&midi?.outputs.get(releaseDebt.portID)?.state==="connected")say("Original MIDI destination reconnected. Choose Retry MIDI release.");
  cameraAccompaniment?.refreshMidiPorts?.();
  refreshForm();return outputs;
}
async function findPorts(preferLogic){
  const id=++midiRequest;
  if(preferLogic)ui.port.value="";
  putCameraText(ui.receipt,preferLogic?"Looking for "+logicName+"…":"Finding MIDI destinations…");refreshForm();
  try{
    const access=await navigator.requestMIDIAccess({sysex:false});
    if(id!==midiRequest||session||testRun||songRun||releaseDebt)return;
    midi?.removeEventListener("statechange",refreshPorts);midi=access;midi.addEventListener("statechange",refreshPorts);
    const outputs=refreshPorts();
    let msg=outputs.length?"Choose a destination.":"No connected MIDI destinations.";
    if(preferLogic){
      const matches=outputs.filter(isLogic);
      if(matches.length===1){ui.port.value=matches[0].id;msg="";}
      else msg=matches.length?"Several destinations have this name. Choose one from the list.":
        nativeMIDI?"Reopen Hand Studio and scan for its MIDI output again.":"In Logic Pro → Settings → MIDI → Inputs, enable Logic Pro Virtual In, then try again.";
    }
    putCameraText(ui.receipt,msg);refreshForm();
  }catch{if(id===midiRequest)putCameraText(ui.receipt,"MIDI access unavailable. Check this site’s MIDI permission.");}
}
ui.logic.onclick=()=>findPorts(true);ui.scan.onclick=()=>findPorts(false);
function outputOptions(test=false){
  const keyboardSource=Symbol(),midiTuning=pitchedMIDITuning();
  return {noteRange:panelNoteRange,midiTuning,mode:ui.output.value,port:selectedPort(),channel:Number(ui.channel.value),microtonal:microtonal(),splitHelper:false,
    helper:null,
    controllers:test ? undefined : selectedControllers(),
    keyboardInput:!test && onlyHelper() ? midi?.inputs?.get(ui.keyboardInput.value):null,
    onKeyboardNotes:notes=>cameraAccompaniment?.harmony(keyboardSource,[],notes,session?.output ?? songRun?.output),
    onKeyboardError:message=>void stopAll(message,true),
    onAudioState:refreshAudio,
    helperTarget:!test && (midiTuning==="melody" || songWorkspace?.active || ["expressiveChords","fingerChordMelody"].includes(ui.layout.value))?"camera":(!test?(mixedMIDITarget()??"primary"):"primary"),tone:ui.tone.value,synth:synthSettings};
}
function refreshAudio() {
  const run = session || testRun || songRun;
  const state = run?.output?.audioState;
  ui.audioPanel.hidden = !state;
  ui.resumeSound.hidden = !state || state === "running" || state === "closed";
  ui.resumeSound.disabled = closing;
  if (!state) return;
  putCameraText(ui.audioStatus,state === "running" ? "Device synth ready" : state === "closed"
    ? "Device sound ended. Use Stop & release, then start again."
    : "Device sound is paused. Choose Enable sound.");
  if (state === "running" && testRun === run && !run.testStarted) {
    run.testStarted = true;
    if(run.preview) {
      run.output.update(run.preview,null);
      putCameraText(ui.tonePreviewNotes,run.preview.map(noteName).join(" · "));
      run.timer=setTimeout(()=>{
        if(testRun!==run)return;
        run.output.update([],null);
        run.timer=setTimeout(()=>{if(testRun===run)void stopAll("Camera off");},320);
      },960);
      return;
    }
    run.output.update([60],null);
    putCameraText(ui.synthReceipt,"Synth generated C4. Listen through this device’s selected audio output.");
    run.timer = setTimeout(()=>{if(testRun===run)void stopAll("Camera off");},250);
  }
}
ui.resumeSound.addEventListener("click", async () => {
  const run = session || testRun || songRun;
  if (!run?.output || ui.resumeSound.disabled) return;
  try {
    await run.output.resumeAudio();
    if (run === (session || testRun || songRun)) refreshAudio();
  } catch (error) {
    if (run === (session || testRun || songRun))
      putCameraText(ui.audioStatus,error.message || "Allow sound for this page, then choose Enable sound.");
  }
});
async function closeOutput(output,portID){
  if(!output)return;
  try{await output.close(midi?.outputs.get(portID));}
  catch{releaseDebt={output,portID};say("MIDI release is pending. Reconnect the original destination, then retry.",true);}
}
async function testDestination(preview=null){
  const local=ui.output.value==="synth";
  if(preview && (!local || ui.previewChord.disabled))return;
  if(local ? ui.testSound.disabled : ui.test.disabled)return;
  const port=selectedPort(),ch=Number(ui.channel.value);
  const run={portID:local?null:port.id,preview};testRun=run;midiRequest++;refreshForm();
  try{
    const out=await createGestureOutput(outputOptions(true));
    if(testRun!==run){await closeOutput(out,run.portID);return;}
    run.output=out;
    if(local) refreshAudio();
    else {
      out.update([60],null);
      putCameraText(ui.receipt,"Sent test note 60 to "+(port.name||"selected MIDI destination")+" · channel "+firstNoteChannel(ch)+".");
      run.timer=setTimeout(()=>{if(testRun===run)void stopAll("Camera off");},250);
    }
  }catch{await stopAll("Could not send the test note. Check the selected destination.",true);}
}
ui.test.onclick=ui.testSound.onclick=()=>void testDestination();
ui.previewChord.addEventListener("click",()=>{
  if(ui.previewChord.disabled || ui.output.value!=="synth")return;
  const legend=getGestureLegend(guideOptions());
  const bank=(songWorkspace?.active || isFinger()) ? legend.fingers : legend.lanes;
  const choices=bank.map(item=>item.pitches.filter(note=>noteInRange(note,panelNoteRange)));
  const notes=choices.find(pitches=>pitches.length>1) ?? choices.find(pitches=>pitches.length);
  if(!notes) {putCameraText(ui.tonePreviewNotes,"No chord in the selected note range");return;}
  putCameraText(ui.synthReceipt,"");
  void testDestination(notes);
});
const pen = (x,y) => [x*ui.overlay.width,y*ui.overlay.height];
function draw(frame,options){
  guide.render(frame,options);
  const canvas=ui.overlay;ctx.clearRect(0,0,canvas.width,canvas.height);
  for(const hand of frame.hands){
    const points=hand.landmarks;if(!points?.length)continue;
    ctx.strokeStyle=colors[hand.slot];ctx.fillStyle=colors[hand.slot];ctx.lineWidth=3;
    for(const chain of bones){ctx.beginPath();for(let i=0;i<chain.length;i++){const pt=points[chain[i]],xy=pen(pt.x,pt.y);if(i)ctx.lineTo(...xy);else ctx.moveTo(...xy);}ctx.stroke();}
    for(let i=0;i<points.length;i++){const [x,y]=pen(points[i].x,points[i].y);ctx.beginPath();ctx.arc(x,y,([4,8].includes(i)?6:3),0,2*Math.PI);ctx.fill();}
  }
}
function neutral(run){
  run.waitingNotes=0;run.lastFinger=null;run.lastLane=null;run.mapper.reset();run.expressive?.reset();
  cameraAccompaniment?.harmony("camera",[],[],null,true);
  if (songRun || songWorkspace?.active || cameraAccompaniment?.active || fingerSets || customSets?.playing) run.output.updateControls([],{});
  else run.output.silence();
  songWorkspace?.updateCameraPitches([]);draw(empty);renderHands(empty);
}
async function stopAll(msg="Stopped. Start again when ready.",error=false){
  pitchCheck?.stop();
  if(closing)return;
  midiPanel?.reset();
  closing=true;midiRequest++;const run=session,test=testRun,song=songRun;session=null;testRun=null;songRun=null;
  customSets?.stop();
  fingerSets?.stop();
  if(run){
    acquiring=false;run.trackListeners?.abort();run.trackerAbort.abort();
    performanceTimers.clearInterval(run.watch);
    if(run.callback!=null)ui.video.cancelVideoFrameCallback?.(run.callback);
    for(const track of run.stream?.getTracks()||[])track.stop();
    ui.video.srcObject=null;run.tracker?.close();run.mapper.reset();
  }
  if(test)clearTimeout(test.timer);
  try { cameraAccompaniment?.stop(); } catch { /* closeOutput retries the original port. */ }
  try { await songWorkspace?.stop(msg); }
  catch { /* The output below retains and retries any outstanding MIDI releases. */ }
  draw(empty);renderHands(empty);ui.idle.hidden=false;say(msg,error);
  if(releaseDebt){const prior=releaseDebt;releaseDebt=null;await closeOutput(prior.output,prior.portID);}
  const outputs=new Map([run,test,song].filter(item=>item?.output).map(item=>[item.output,item.portID]));
  for (const [output,portID] of outputs) await closeOutput(output,portID);
  closing=false;refreshForm();
}
ui.stop.onclick=()=>void stopAll();
function cameraSettingsError() {
  const debounce=Number(ui.fingerDebounce.value),frames=Number(ui.fingerFrames.value);
  if (!ui.fingerDebounce.value.trim() || !Number.isFinite(debounce) || debounce<40 || debounce>500)
    return "Set finger-count debounce between 40 and 500 ms.";
  if (!Number.isInteger(frames) || frames<1 || frames>5)
    return "Set matching hand checks to a whole number from 1 to 5.";
  return "";
}
async function start(){
  if(ui.start.disabled)return;
  midiRequest++;
  const noteGapMS=Number(ui.noteGap.value);
  const freshFrameMS=150;
  let mapper,expressive;
  try {
    mapper=createGestureMapper({...guideOptions(),noteGapMS});
    expressive=helperAssignments().length?createExpressiveHelperBank({assignments:helperAssignments()}):null;
  } catch (problem) { say(problem.message,true); refreshForm(); return; }
  const run={mapper,expressive,
    keyboardID:onlyHelper()?ui.keyboardInput.value:null,
    portID:ui.output.value==="midi"?selectedPort()?.id:null,trackerAbort:new AbortController(),
    waitingNotes:0,lastPose:null,lastVideo:null,lastDetect:-Infinity,mediaTime:-1,presented:-1,decoded:null,
    frames:0,checks:0,modelMS:null,statsAt:-Infinity,epoch:0,paused:true,muted:false,acceptAfter:null,inFlight:false};
  session=run;acquiring=true;putCameraText(ui.receipt,"");say("Waiting for camera permission…");refreshForm();
  function handPrompt(message){
    for(const [,value] of handRows)putCameraText(value,message);
  }
  handPrompt("Waiting for camera");putCameraText(ui.cameraStats,"Video frames: 0 · Hand checks: 0");
  try{
    const out=await (songRun ? songRun.promise : createGestureOutput(outputOptions()));
    if(session!==run){await closeOutput(out,run.portID);return;}run.output=out;refreshAudio();
    const choice=ui.device.value?{deviceId:{exact:ui.device.value}}:{facingMode:{ideal:ui.facing.value}};
    const stream=await navigator.mediaDevices.getUserMedia({audio:false,video:{...choice,width:{ideal:640},height:{ideal:480},frameRate:{ideal:24,max:30}}});
    if(session!==run){stream.getTracks().forEach(t=>t.stop());return;}
    run.stream=stream;ui.video.srcObject=stream;
    const track=stream.getVideoTracks()[0];
    if(!track||track.readyState==="ended")throw Error("Selected camera has ended.");
    const source=track.label||"Camera";
    const listeners=new AbortController();run.trackListeners=listeners;
    const started=performance.now();
    let lastCallback=started, displayedLateAt=null;
    let latestCapture=null, continuousSince=null, detectionCapture=null, lastPoseDelivered=null;
    let waitingForMusicalPose=false;
    function pauseNotes(){
      waitingForMusicalPose=false;
      if(!run.paused){run.paused=true;neutral(run);}
    }
    function canWaitForPose(now){
      // Keep a sounding note or a pending finger count while fresh pictures
      // keep arriving. Only a new, timely recognition can start or change music.
      if(!waitingForMusicalPose || noteGapMS<=freshFrameMS || run.lastPose===null ||
         continuousSince>run.lastPose || latestCapture<=run.lastPose ||
         now-latestCapture>=freshFrameMS || now-lastPoseDelivered>=noteGapMS)return false;
      if(now-run.lastPose<noteGapMS)return true;
      // A capture made before expiry can finish its bounded inference. A stalled
      // worker or a later capture cannot renew the hold.
      return run.inFlight && detectionCapture>run.lastPose &&
        detectionCapture-run.lastPose<noteGapMS && now-detectionCapture<freshFrameMS;
    }
    function showWaiting(message,prompt){
      pauseNotes();
      if(displayedLateAt!==null)draw(empty);
      displayedLateAt=null;handPrompt(prompt);say(message);
    }
    function onMute(){
      if(session!==run)return;
      run.muted=true;run.epoch++;run.lastPose=null;
      latestCapture=null;continuousSince=null;
      try{showWaiting("Camera is open. Waiting for video to resume.","Waiting for video");}
      catch{void stopAll("Could not release the previous gesture.",true);}
    }
    function onUnmute(){
      if(session!==run||!run.muted)return;
      run.muted=false;run.acceptAfter=performance.now();run.mediaTime=-1;run.presented=-1;run.decoded=null;
    }
    track.addEventListener("ended",()=>{if(session===run)void stopAll("Camera ended. Choose a camera and start again.",true);},{signal:listeners.signal});
    track.addEventListener("mute",onMute,{signal:listeners.signal});
    track.addEventListener("unmute",onUnmute,{signal:listeners.signal});
    ui.idle.hidden=true;
    if(track.muted)onMute();
    else {say("Camera is open. Waiting for the first video frame…");handPrompt("Waiting for video");}
    // Video delivery, recognition, and playable observations have independent lifetimes.
    // A slow detector or temporary driver stall releases owned music, keeping the live preview open.
    function checkProgress(now){
      if(run.lastPose!==null && now-run.lastPose>=freshFrameMS && !canWaitForPose(now))pauseNotes();
      if(run.muted||track.muted)return;
      const expired=run.mapper.expireMissing(now);
      if(expired)deliverPlan(expired,[]);
      if(!ui.video.requestVideoFrameCallback && run.decoded===null){
        showWaiting("Camera preview is open. This browser cannot report new video frames for hand tracking.","Frame timing unavailable");
        return;
      }
      if(now-(run.lastVideo??started)>=1100){
        showWaiting("Camera is open. Waiting for new video frames. Use Stop & release to change cameras.","Waiting for video");
      }else if(run.lastVideo!==null && !run.tracker){
        handPrompt(run.trackerError?"Tracking unavailable":"Loading hand tracking");
        say(run.trackerError || "Video is live. Loading hand tracking…");
      }else if(run.paused && run.lastVideo!==null && (displayedLateAt===null || now-displayedLateAt>=600)){
        if(displayedLateAt!==null){draw(empty);displayedLateAt=null;}
        handPrompt("Waiting for a current hand position");
        say("Video is live. Waiting for a current hand position…");
      }
    }
    function decodedFrames(){
      const quality=ui.video.getVideoPlaybackQuality?.();
      const count=quality?quality.totalVideoFrames-quality.droppedVideoFrames:ui.video.webkitDecodedFrameCount;
      return Number.isInteger(count)&&count>=0?count:null;
    }
    function watch(){
      if(session!==run)return;
      try{
        const now=performance.now(),count=decodedFrames(),previous=run.decoded;
        run.decoded=count;
        // Some browsers deliver video while their presentation callbacks stall. Count only
        // a newly displayed frame here, never a merely advancing playback clock.
        if((!ui.video.requestVideoFrameCallback || now-lastCallback>=250) &&
            count!==null && previous!==null && count>previous){
          frame(now,{mediaTime:ui.video.currentTime},true);
        }
        checkProgress(now);
        if(now-run.statsAt>=500){
          run.statsAt=now;
          putCameraText(ui.cameraStats,"Video frames: "+run.frames+" · Hand checks: "+run.checks+
            (run.modelMS===null?"":" · Last hand check: "+run.modelMS+" ms"));
        }
      }catch{void stopAll("Could not read the camera or release its previous gesture.",true);}
    }
    run.watch=performanceTimers.setInterval(watch,45);
    await ui.video.play();if(session!==run)return;
    navigator.mediaDevices.enumerateDevices?.().then(devices=>{
      if(session!==run)return;
      const old=ui.device.value;optionList(ui.device,[["","System default"],...devices.filter(d=>d.kind==="videoinput"&&d.deviceId).map((d,i)=>[d.deviceId,d.label||"Camera "+(i+1)])]);
      if(old&&Array.from(ui.device.options).some(o=>o.value===old))ui.device.value=old;
    }).catch(()=>{});
    function next(){
      if(session!==run)return;
      if(ui.video.requestVideoFrameCallback){
        run.callback=ui.video.requestVideoFrameCallback((t,meta)=>{if(session!==run)return;lastCallback=performance.now();next();frame(t,meta);});
      }
    }
    function trackingFailed(error){
      if(session!==run)return;
      try{showWaiting("Video is live. Hand tracking could not run. Stop & release, then restart to retry.","Tracking unavailable");}
      catch{void stopAll("Could not release the previous gesture.",true);return;}
      run.trackerError=ui.status.textContent+(error?.message?" "+error.message:"");
      run.tracker?.close();run.tracker=null;say(run.trackerError,true);
    }
    function applyPose(result,observedAt,epoch,width,height){
      if(session!==run || run.epoch!==epoch || run.muted || track.muted)return;
      const finished=performance.now();
      run.checks++;run.modelMS=Math.round(finished-run.lastDetect);
      if(finished-observedAt>=freshFrameMS){
        if(latestCapture>observedAt && canWaitForPose(finished))return;
        pauseNotes();
        // A delayed skeleton can explain what the model sees, but cannot arm or play a note.
        const hands=(result.landmarks||[]).filter(points=>points?.length===21).map((landmarks,slot)=>({landmarks,slot}));
        if(finished-observedAt<600){
          draw({hands});displayedLateAt=finished;
          handPrompt(hands.length?"Hand detected · sound paused":"Waiting for a current hand position");
          say(hands.length?"Hand detected. Tracking is delayed. Sound is paused.":"Video is live. Hand tracking is delayed.");
        }else{
          showWaiting(hands.length?"Hand detected in delayed video. Sound is paused.":"Video is live. Hand tracking is delayed. Sound is paused.",
            hands.length?"Hand detected · delayed video":"Waiting for a current hand position");
          displayedLateAt=finished;
        }
        return;
      }
      if(run.lastPose!==null && observedAt<=run.lastPose)return;
      // Compare capture cadence with capture cadence. Inference time is already
      // checked above and must not be added to the gap between two fresh frames.
      if(run.lastPose!==null && observedAt-run.lastPose>=freshFrameMS && !canWaitForPose(finished))pauseNotes();
      run.lastPose=observedAt;lastPoseDelivered=finished;run.paused=false;displayedLateAt=null;
      const plan=run.mapper.update(result,{width,height,timestamp:observedAt,notesAllocated:!run.waitingNotes});
      let current=run.mapper.expireMissing(finished) || plan;
      if (current!==plan && plan.rearticulatePitches?.length) {
        const remaining=new Set(current.pitches.map(note=>note.pitch));
        current={...current,rearticulatePitches:plan.rearticulatePitches.filter(pitch=>remaining.has(pitch))};
      }
      deliverPlan(current,result.landmarks || []);
    }
    const hasFixedMicrotones=tunedLanes();
    function deliverPlan(plan,observedLandmarks) {
      const chordSlots=plan.hands.filter(h=>h.role==="chord" || h.role==="fingerChord").map(h=>h.slot);
      const hasChordRole=roles().some(role=>role==="chord" || role==="fingerChord");
      const harmony=plan.pitches.filter(n=>!hasChordRole || chordSlots.includes(n.slot)).map(n=>n.pitch);
      const dry=cameraAccompaniment.harmony("camera",harmony,plan.pitches,run.output);
      const pitches=plan.pitches.filter(n=>dry.length || (hasChordRole && !chordSlots.includes(n.slot))).map(n=>n.pitch);
      // Keep each pinched melody tied to its tracked hand, even if two
      // melodies cross. Chords and accompaniment never provide slide IDs.
      const melodies=new Map();
      if (hasFixedMicrotones || scales[ui.scale.value].steps.some(p=>!Number.isInteger(p))) {
        for (const hand of plan.hands) if (hand.role==="note" && hand.pitches.length && pitches.includes(hand.pitches[0]))
          melodies.set(hand.trackID,hand.pitches[0]);
      }
      const options={melodies,rearticulatePitches:plan.rearticulatePitches};
      let waiting;
      if(run.expressive){
        const controls=run.expressive.update(plan.hands);
        waiting=run.output.updateControls(pitches,controls,options);
      }else waiting=run.output.update(pitches,null,options);
      run.waitingNotes=waiting;
      // One press per debounced shape. A brief tracking gap or a new bank
      // underneath a held hand must not advance the queue a second time.
      const hand=plan.hands.find(h=>h.role==="fingerChord");
      if (!hand?.pitches.length) run.lastFinger=null;
      else if (hand.stableCount>0 && hand.stableCount!==run.lastFinger) {
        run.lastFinger=hand.stableCount;
        if (songWorkspace?.active) songWorkspace.hit(hand.stableCount-1);
        else if (customSets) customSets.capture({index:hand.stableCount-1,label:hand.chordLabel,notes:hand.pitches});
        else fingerSets?.hit(hand.stableCount-1);
      }
      const lane=plan.hands.find(h=>h.role==="chord");
      if (!lane?.pitches.length) run.lastLane=null;
      else if (Number.isInteger(lane.degree) && lane.degree!==run.lastLane) {
        run.lastLane=lane.degree;
        customSets?.capture({index:lane.degree,label:lane.chordLabel,notes:lane.pitches});
      }
      // Finger chords need more than one observation even to play their first
      // note. Preserve that first count under the same deadline as a held chord.
      const countingChord=plan.hands.some(hand=>hand.role==="fingerChord" && hand.count>0 &&
        hand.count!==hand.stableCount);
      waitingForMusicalPose=!waiting && (plan.pitches.length>0 || countingChord);
      draw(plan,{waiting});renderHands(plan);
      songWorkspace?.updateCameraPitches(pitches);
      const n=plan.hands.filter(hand=>hand.missingUntil == null).length;
      let tracking=n===1?"1 hand detected":n===2?"2 hands detected":"Tracking active · no hand detected";
      if(n<plan.hands.length)tracking+=" · briefly holding the last notes";
      if(plan.ambiguous)tracking="Separate your hands to restore their assignments";
      if(plan.framingHint){
        const hint=plan.framingHint==="center"?"Move your palm toward the center":"Bring your palm closer to the camera";
        tracking=(n?tracking+". ":"Hand visible. ")+hint+".";
        if(!n){
          const hands=observedLandmarks.filter(points=>points?.length===21).map((landmarks,slot)=>({landmarks,slot}));
          draw({hands});handPrompt(hint);
        }
      }
      say(source+" · "+tracking+(waiting>0?" · MIDI channels full. Lift sustain to play the waiting pitches.":""));
    }
    function frame(t,meta,decodedAdvanced=false){
      if(session!==run || run.muted || track.muted || ui.video.readyState<2)return;
      const now=performance.now(),w=ui.video.videoWidth,h=ui.video.videoHeight;
      if(!w||!h||!Number.isFinite(meta.mediaTime))return;
      if(meta.mediaTime<=run.mediaTime && !decodedAdvanced &&
         !(Number.isFinite(meta.presentedFrames)&&meta.presentedFrames>run.presented))return;
      run.mediaTime=meta.mediaTime;run.lastVideo=now;run.frames++;
      if(Number.isFinite(meta.presentedFrames))run.presented=meta.presentedFrames;
      const captured=Number.isFinite(meta.captureTime)&&meta.captureTime>0&&meta.captureTime<=now?meta.captureTime:null;
      const observedAt=Math.min(t,captured??t,now);
      if(latestCapture===null || observedAt>latestCapture){
        if(latestCapture===null || observedAt-latestCapture>=freshFrameMS)continuousSince=observedAt;
        latestCapture=observedAt;
      }
      if(!run.tracker||run.inFlight||now-run.lastDetect<40)return;
      if(run.acceptAfter!==null){
        if(t<run.acceptAfter||(captured!==null&&captured<run.acceptAfter))return;
        run.acceptAfter=null;
        if(captured===null)return;
      }
      if(ui.overlay.width!==w||ui.overlay.height!==h){ui.overlay.width=w;ui.overlay.height=h;}
      const epoch=run.epoch;
      detectionCapture=observedAt;
      run.lastDetect=now;run.inFlight=true;
      function deliver(pose){
        try{applyPose(pose,observedAt,epoch,w,h);}
        catch(error){if(session===run)void stopAll("Could not deliver the gesture. "+(error?.message||"Check the output."),true);}
      }
      try{
        const result=run.tracker.detect(ui.video,now);
        if(typeof result?.then==="function"){
          result.then(deliver,trackingFailed).finally(()=>{run.inFlight=false;});
        }else{run.inFlight=false;deliver(result);}
      }catch(error){run.inFlight=false;trackingFailed(error);}
    }
    next();acquiring=false;
    try{
      const tracker=await loadPlayerTracker({numHands:roles().length,signal:run.trackerAbort.signal});
      if(session!==run){tracker.close();return;}
      run.tracker=tracker;
    }catch(error){trackingFailed(error);}
  }catch(e){
    if(session===run)await stopAll(e?.name==="NotAllowedError"?"Camera permission denied. Allow this page to use the camera and start again.":
      "Could not start Hand Studio. "+(e?.message||"Check camera and output."),true);
  }finally{if(session===run)acquiring=false;refreshForm();}
}
ui.start.onclick=()=>void start();
window.addEventListener("pagehide",()=>void stopAll("Page closed."));
function pauseHiddenCamera() {
  if (session || testRun || songRun) void stopAll("Camera paused. Start again when ready.");
}
window.addEventListener("tihulu-camera-pause", pauseHiddenCamera);
document.addEventListener("freeze",()=>void stopAll("Page suspended. Start again when ready."));
async function loadTuningLink() {
  if (!location.hash.startsWith("#tihuluTuning=")) return;
  const fragment=location.hash,sequence=++importSequence;
  try {
    if (ui.importScales.disabled) throw new Error("Stop playback, then open the current keyboard tuning again.");
    const records = parseTuningFragment(fragment);
    if (songWorkspace?.active) await songWorkspace.selectWorkspace(false);
    if (sequence!==importSequence || location.hash!==fragment) return;
    if (songWorkspace?.active || ui.importScales.disabled)
      throw new Error("Finish the workspace change, then open the current keyboard tuning again.");
    applyImportedScales(records);
    history.replaceState(null, "", location.pathname + location.search);
  } catch (error) {
    putCameraText(ui.importStatus,"Could not load the keyboard tuning. " + error.message);
  }
}

async function releaseSetOutput() {
  if (!songRun?.forSets || session || closing || cameraAccompaniment?.active) return;
  const run=songRun;songRun=null;
  await closeOutput(run.output,run.portID);
  refreshForm();
}
async function acquireSongOutput({forSets=false}={}) {
  if (closing || releaseDebt || testRun) throw new Error("Use Stop & release before starting the song.");
  if (session) {
    if (!session.output) throw new Error("Wait for the camera output to become ready.");
    return session.output;
  }
  if (songRun) {
    if (!forSets) songRun.forSets=false;
    return songRun.promise;
  }
  if (ui.output.value === "midi" && selectedPort()?.state !== "connected")
    throw new Error("Choose a MIDI destination or play through this device's synth.");
  const run={portID:ui.output.value === "midi" ? selectedPort().id : null,pending:true,forSets};
  songRun=run;
  run.promise=createGestureOutput(outputOptions()).then(async output => {
    if (songRun !== run) {
      await closeOutput(output,run.portID);
      throw new Error("Song start was cancelled.");
    }
    run.output=output; run.pending=false; refreshForm();
    return output;
  }).catch(problem => {
    if (songRun===run) songRun=null;
    refreshForm(); throw problem;
  });
  refreshForm();
  return run.promise;
}

// Pitched and drum accompaniment can have separate hardware MIDI buses or
// synthesizers. No route change reuses a sounding voice from the old bus.
async function createAccompanimentPartOutput(part,route) {
  const modes=route.mode==='both'?['synth','midi']:[route.mode==='internal'?'synth':'midi'];
  const opened=[];
  try {
    for(const mode of modes){
      const port=mode==='midi'?midi?.outputs.get(route.port):null;
      if(mode==='midi'&&(!port||port.state!=='connected'))
        throw Error('The '+part+' MIDI destination is not connected. Connect MIDI first.');
      const tone=isHandTone(route.voice)?route.voice:(part==='bass'?'studio-current':'studio-prism');
      const sink=await createGestureOutput({mode,port,channel:part==='drums'?10:route.channel,
        microtonal:mode==='midi'&&microtonal(),midiTuning:'poly',tone,controllers:[]});
      opened.push(sink);
    }
    return {
      get audioState(){return opened.find(x=>x.audioState)?.audioState??null;},
      updateSource(name,notes){for(const x of opened)x.updateSource(name,notes);},
      releaseSource(name){for(const x of opened)x.releaseSource(name);},
      drumHit(hit){for(const x of opened)x.drumHit(hit);},
      releaseDrums(){for(const x of opened)x.releaseDrums();},
      async resumeAudio(){for(const x of opened)if(x.audioState&&x.audioState!=='running')await x.resumeAudio();},
      silence(){for(const x of opened)x.silence();},
      async close(){await Promise.all(opened.map(x=>x.close()));}
    };
  }catch(error){for(const x of opened){try{x.silence();await x.close();}catch{}}throw error;}
}
cameraAccompaniment=mountCameraAccompaniment({element:ui.cameraAccompaniment,acquireOutput:acquireSongOutput,
  createPartOutput:createAccompanimentPartOutput,
  getPartPorts:()=>Array.from(midi?.outputs?.values()??[]).filter(port=>port.state==='connected').map(port=>({id:port.id,name:port.name||port.id})),
  onConnectPartMidi:()=>void findPorts(false),
  legato:ui.legato,onLegato:enabled=>session?.mapper.setLegato(enabled),
  releaseIdle:()=>{if(!session && !songWorkspace?.active && songRun)return stopAll();},
  onError:message=>stopAll(message,true)});
changeSettings();
restoreFingerBank();
window.addEventListener("hashchange", loadTuningLink);
loadTuningLink();
songWorkspace=createSongWorkspace({
  onAuditionNotes:(source,pitches,out)=>cameraAccompaniment.harmony(source,pitches,pitches,out,
    !pitches.length && (source==="song:sets" || source==="song:practice")),
  scoreClock:cameraAccompaniment.scoreClock,onTempo:cameraAccompaniment.setTempo,getSettings:cameraAccompaniment.linkedSettings,
  element:ui.songPanel,acquireOutput:acquireSongOutput,stopAll,startCamera:start,
  releaseSetOutput,
  findPiece:findRepertoireSong,
  canStartCamera:()=>!ui.start.disabled,
  hasReleaseDebt:()=>Boolean(releaseDebt),
  isBusy:()=>Boolean(session||songRun||testRun||acquiring||closing||releaseDebt),
  onPiece(item) { repertoireStage?.selected(item); },
  onActive(active) {
    if (!active) repertoireStage?.hide();
    presetLibrary?.workspaceChanged(active);
    if (active) {
      freeConfiguration={personal:Object.fromEntries(Object.entries(scales).filter(([id])=>id.startsWith("personal."))),
        layout:ui.layout.value,scale:ui.scale.value,group:ui.scaleGroup.value,root:ui.root.value,
        firstDegree:ui.firstDegree.value,degreeCount:ui.degreeCount.value,bank:ui.chordBank.value,
        slots:fingerSelectors.map(select=>select.value),definitions:structuredClone(customChordDefinitions),
        handSets:fingerSets?.capture()};
      clearFingerSets();
      ui.songCameraSlot.append(document.querySelector(".performance"));
    } else if (freeConfiguration) {
      document.querySelector(".workspace").prepend(document.querySelector(".performance"));
      ui.layout.value=freeConfiguration.layout;
      replacePersonalScales(freeConfiguration.personal);
      populateCollections(freeConfiguration.group); ui.scale.value=freeConfiguration.scale;
      ui.root.value=freeConfiguration.root; populatePitchRange(false);
      ui.firstDegree.value=freeConfiguration.firstDegree; ui.degreeCount.value=freeConfiguration.degreeCount;
      ui.chordBank.value=freeConfiguration.bank;
      customChordDefinitions.splice(0,5,...freeConfiguration.definitions);
      customChoiceKey=""; populateFingerChoices();
      fingerSelectors.forEach((select,index)=>{ select.value=freeConfiguration.slots[index]; chordEditors[index].showDefinition(); });
      if (freeConfiguration.handSets) loadFingerSets(freeConfiguration.handSets);
      changeSettings({target:ui.layout}); showTuning(); freeConfiguration=null;
    }
    refreshForm();
  },
  onConfiguration({layout,song,bank,cameraEnabled}) {
    ui.songCameraSlot.hidden=!cameraEnabled;
    ui.songLive.dataset.camera=String(cameraEnabled);
    let noteCount;
    if (song.scaleId) {
      const scale=scales[song.scaleId];
      populateCollections(scale.group);ui.scale.value=song.scaleId;showRootMenu(scale,song.tonicMidi);
      noteCount=Math.min(8,scale.steps.length+(scale.octavePeriodic?1:0));
    } else {
      const pitches=[...new Set(song.melody.map(note=>note.pitch))].sort((a,b)=>a-b);
      const root=Math.floor(pitches[0]);
      const records=Object.fromEntries(Object.entries(scales).filter(([id])=>id.startsWith("personal.")));
      records["personal.song"]={label:"Kimseye Etmem Şikâyet · score pitches",group:personalGroup,
        kind:"documentedSample",steps:pitches.map(pitch=>pitch-root),octavePeriodic:false,root,
        source:"SymbTr score coordinates · edited song tuning",note:"Complete melodic range of the selected song preset."};
      replacePersonalScales(records);
      populateCollections(personalGroup);ui.scale.value="personal.song";ui.root.value=String(root);
      noteCount=pitches.length;
    }
    ui.layout.value=layout; ui.chordBank.value="custom";
    customChordDefinitions.splice(0,5,...bank.map(normalizeChordSlot));
    customChoiceKey=""; populateFingerChoices();
    fingerSelectors.forEach((select,index)=>{select.value="custom";chordEditors[index].showDefinition();});
    populatePitchRange(true); ui.degreeCount.value=String(noteCount);
    changeSettings({target:ui.layout}); showTuning();
  },
  onBank(bank) {
    if (!songWorkspace?.active) return;
    setFingerBank(bank);
  }
});

function capturePerformancePreset() {
  if (songWorkspace.active) return {...songWorkspace.capturePreset(),tone:currentTone,synth:{...synthSettings},liveAccompaniment:cameraAccompaniment.snapshot()};
  if (chordEditError || cameraSettingsError()) throw Error(chordEditError || cameraSettingsError());
  return {kind:"instrument",liveAccompaniment:cameraAccompaniment.snapshot(),layout:ui.layout.value,swap:ui.swap.checked,scale:ui.scale.value,root:Number(ui.root.value),
    firstDegree:Number(ui.firstDegree.value),degreeCount:Number(ui.degreeCount.value),chord:ui.chord.value,
    octaveOffset:laneOffset,assignments:selectedChordSlots().map(normalizeChordSlot),
    ...(laneRole()?{laneAssignments:structuredClone(activeLanes())}:{}),handSets:fingerSets?.capture(),
    helpers:currentHelperConfigurations().map(entry=>({...entry,controllers:[...entry.controllers]})),
    tone:ui.tone.value,synth:{...synthSettings},
    ...(ui.scale.value.startsWith("personal.") ? {personal:structuredClone(scales[ui.scale.value])} : {})};
}

function validatedInstrumentSetup(raw) {
  const validInteger=(value,min,max)=>Number.isInteger(value) && value>=min && value<=max;
  if (raw.kind!=="instrument" || !Object.hasOwn(layouts,raw.layout) || typeof raw.swap!=="boolean" ||
      !Object.hasOwn(chords,raw.chord) || !validInteger(raw.octaveOffset,-10,10) || !validInteger(raw.root,0,127) ||
      !validInteger(raw.firstDegree,0,128) || !validInteger(raw.degreeCount,1,129) ||
      typeof raw.scale!=="string" || !Array.isArray(raw.assignments) || raw.assignments.length!==5 ||
      !isHandTone(raw.tone)) throw Error("This instrument preset has invalid settings.");
  const scale=raw.personal ?? scales[raw.scale];
  if (!scale || (raw.personal && (!raw.scale.startsWith("personal.") || scale.group!==personalGroup ||
      !Array.isArray(scale.steps) || !scale.steps.length || scale.steps.length>129 ||
      !scale.steps.every(Number.isFinite) || typeof scale.label!=="string" || typeof scale.octavePeriodic!=="boolean" ||
      (scale.nativeInputs && (!Array.isArray(scale.nativeInputs) || scale.nativeInputs.length!==scale.steps.length)))))
    throw Error("The scale saved with this preset is unavailable.");
  const slots=helperSlots(raw.layout,raw.swap);
  if (raw.helpers) {
    if (!Array.isArray(raw.helpers) || raw.helpers.length!==slots.length) throw Error("Invalid saved Helpers.");
    if (slots.length) createExpressiveHelperBank({assignments:raw.helpers.map((entry,i)=>({...entry,...slots[i]}))});
  }
  return {...raw,laneAssignments:checkedMap(laneRole(raw.layout),raw.laneAssignments),assignments:raw.assignments.map(normalizeChordSlot),synth:normalizeSynthSettings(raw.synth)};
}

function applyFactoryRhythm(item) {
  const rhythm=songRhythm(item);
  if(!rhythm)return;
  cameraAccompaniment.setRhythm(rhythm);
  window.dispatchEvent(new CustomEvent("tihulu-song-tempo",{detail:rhythm}));
}

async function performFactoryPiece(item) {
  await songWorkspace.openPiece(item);
  applyFactoryRhythm(item);
}

async function loadPerformancePreset(request) {
  if (request.kind==="perform") return performFactoryPiece(request.item);
  if (request.kind==="song" || request.kind==="repertoire") {
    if(request.tone!==undefined && !isHandTone(request.tone))throw Error("This instrument preset has invalid settings.");
    const savedSynth=request.synth===undefined ? null : normalizeSynthSettings(request.synth);
    await songWorkspace.loadPreset(request);
    if(request.tone!==undefined)chooseTone(request.tone);
    if(savedSynth)applySoundSettings(savedSynth);
    cameraAccompaniment.restore(request.liveAccompaniment);return;
  }
  let raw=request;
  if (request.kind==="factory") {
    const {item}=request;
    raw={kind:"instrument",layout:(!songWorkspace.active && isFinger())?ui.layout.value:"fingerChords",
      swap:!songWorkspace.active && isFinger() && ui.swap.checked, scale:item.scaleId,root:item.tonicMidi,
      firstDegree:0,degreeCount:Math.min(8,scales[item.scaleId].steps.length+1),chord:"auto",octaveOffset:0,
      assignments:initialFingerBank(item),handSets:{id:item.id},tone:ui.tone.value,synth:synthSettings};
  }
  const setup=validatedInstrumentSetup(raw);
  if (songWorkspace.active) await songWorkspace.selectWorkspace(false);
  if (songWorkspace.active || ui.layout.disabled) throw Error("Stop & release before loading a preset.");
  if (setup.personal) replacePersonalScales({...Object.fromEntries(Object.entries(scales).filter(([id])=>id.startsWith("personal."))),
    [setup.scale]:setup.personal});
  ui.layout.value=setup.layout;ui.swap.checked=setup.swap;
  populateCollections(scales[setup.scale].group);ui.scale.value=setup.scale;showRootMenu(scales[setup.scale],setup.root);
  populatePitchRange(true);ui.firstDegree.value=String(setup.firstDegree);ui.degreeCount.value=String(setup.degreeCount);
  ui.chord.value=setup.chord;laneOffset=setup.octaveOffset;
  if(laneRole()){
    freeLanes[laneRole()]=setup.laneAssignments;
    saveLanes();
  }
  chooseTone(setup.tone);applySoundSettings(setup.synth);
  if (setup.helpers) {
    helperConfigurations.set(setup.layout,setup.helpers.map(entry=>({...entry,controllers:new Set(entry.controllers)})));
    if (setup.helpers.length) saveHelperConfigurations();
  }
  if (layouts[setup.layout].roles.includes("fingerChord")) {
    ui.chordBank.value="custom";customChordDefinitions.splice(0,5,...setup.assignments);
    factoryRegisters.fill(0);customChoiceKey="";populateFingerChoices();
    fingerSelectors.forEach((el,i)=>{el.value="custom";chordEditors[i].showDefinition();});
    ui.fingerEditorDetails.open=false;
  }
  try {localStorage.setItem(laneRegisterKey,String(laneOffset));} catch {}
  cameraAccompaniment.restore(setup.liveAccompaniment);
  loadFingerSets(setup.handSets,request.kind==="factory" ? request.item : undefined);
  changeSettings({target:ui.layout});showTuning();
  if (request.kind==="factory") applyFactoryRhythm(request.item);
}

mountCameraLanguage(ui.cameraLanguage);
// The public Pages build supplies the shared diagnostic. Offline players keep their local audition.
if (ui.midiPitchCheck) {
  import(ui.midiPitchCheck.dataset.module).then(({mountPitchCheck})=>{
    pitchCheck=mountPitchCheck(ui.midiPitchCheck,{
      route() {
        const port=selectedPort(), primary=Number(ui.channel.value);
        if (ui.output.value!=="midi" || !port || isHaptics(port) ||
            !Number.isInteger(primary) || primary<1 || primary>16 || (pitchedMIDITuning()==="melody" && primary===10)) return null;
        const channel=firstNoteChannel(primary);
        // Initialize the receiving instrument only when the musician starts the test.
        let prepared=false;
        const diagnosticPort={id:port.id,name:port.name,get state(){return port.state;},send(bytes){
          if(!prepared){
            setTwoSemitoneRange(message=>port.send(message),channel);
            prepared=true;
          }
          return port.send(bytes);
        }};
        return {port:diagnosticPort,channel,range:2};
      },
      language:()=>cameraLanguage,
      before:()=>!(session||acquiring||closing||testRun||releaseDebt||songRun),
    });
    window.addEventListener("tihulu-camera-language",()=>pitchCheck.refresh());
  }).catch(()=>{
    putCameraText(ui.midiPitchCheck,cameraLanguage==="tr"?"Akort testi yüklenemedi. Sayfayı yenile.":"The tuning test could not load. Reload the page.");
  });
}
presetLibrary=mountCameraPresets({ui,capture:capturePerformancePreset,apply:loadPerformancePreset,locked:()=>ui.layout.disabled});

repertoireStage=mountRepertoireStage(ui,performFactoryPiece);

// One shared controller surface follows the same gesture output as camera, score and accompaniment.
const panelRoot=createMidiPanel();document.querySelector('.workspace').before(panelRoot);
let panelRoute;
const panelOutput=()=> (session || testRun || songRun)?.output;
const panelLocalControls=new Set(['pitch','sustain','expression','volume','modulation','brightness','resonance','attack','decay','release','vibratoDepth','vibratoRate','portamento','glideTime']);
midiPanel=mountMidiPanel(panelRoot,{
  storageKey:'tihulu-hand-panel',language:()=>document.documentElement.lang==='de'?'de':cameraLanguage,currentPart:()=> 'hand',
  targetLabels:{hand:['Hand instrument','El enstrümanı','Hand-Instrument']},
  engine:{get routes(){const next={mode:ui.output.value==='midi'?'midi':'internal',output:ui.port.value,channel:Number(ui.channel.value),tuning:pitchedMIDITuning(),helperTarget:mixedMIDITarget()};if(JSON.stringify(next)!==JSON.stringify(panelRoute))panelRoute=next;return {hand:panelRoute};},
    ports:()=>({outputs:midi?[...midi.outputs.values()].filter(p=>p.state==='connected'):[]}),
    control:(_,action,value,owner)=>panelOutput()?.panelControl(action,value,owner),
    releaseControl:(_,owner)=>{try{panelOutput()?.releasePanelControl(owner);}catch(problem){putCameraText(ui.receipt,problem.message);}}},
  perform:async callback=>{try{
    const output=await acquireSongOutput();
    if(output.audioState && output.audioState!=='running')await output.resumeAudio();
    if(!output.audioState || output.audioState==='running')callback();
  }catch(problem){putCameraText(ui.receipt,problem.message);}},
  getNoteRange:()=>panelNoteRange,
  setNoteRange:(_,range)=>{const next=normalizeNoteRange(range);if(next===undefined)return false;panelOutput()?.setNoteRange(next);panelNoteRange=next;try{localStorage.setItem(panelRangeKey,JSON.stringify(next));}catch{}return true;},
  canControl:(_,spec)=>ui.output.value==='midi'?Boolean(selectedPort()?.state==='connected'):panelLocalControls.has(spec.action),
  getProfile:route=>selectInstrumentProfile(profilesFromHost(window.TihuluFX?.getHostContext?.()),route.channel),
});
window.addEventListener('tihulu-host-context',()=>midiPanel.refresh());
window.addEventListener('tihulu-camera-language',()=>midiPanel.refresh());
new MutationObserver(()=>midiPanel.refresh()).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
