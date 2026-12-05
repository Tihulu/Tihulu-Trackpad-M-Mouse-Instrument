import {loadPlayerTracker} from "./standalone-tracker.mjs";
import {createGestureMapper, layouts, scales, chords, getFingerChordChoices, replacePersonalScales, defaultFingerSlots, jazzFingerSlots} from "./music.mjs";
import {parsePracticeScales, parseTuningFragment, personalGroup, practiceFileLimit} from "./practice-scales.mjs";
import {createGestureOutput} from "./output.mjs";

const ui = Object.fromEntries(Array.from(document.querySelectorAll("[id]"), el => [el.id,el]));
import {createStageLegend, effectGesture, effectNames, effectReadout} from "./legend.mjs";
import {createExpressiveHelpers, defaultExpressiveControllers} from "./expressive-helpers.mjs";

const guide = createStageLegend(ui);
const fingerSelectors = Array.from({length:5}, (_,i)=>ui["fingerSlot"+(i+1)]);
const isFinger = () => roles().includes("fingerChord");
const isMultiHelper = () => ui.layout.value==="multiHelper";
const expressiveMode = () => ui.layout.value==="expressiveChords" ? "chord" : isMultiHelper() ? "keyboard" : null;
const effectSelections = {
  keyboard:new Set(defaultExpressiveControllers.keyboard),
  chord:new Set(defaultExpressiveControllers.chord)
};
let keyboardEffectsConfigured = false;
const selectedControllers = () => expressiveMode() ? [...effectSelections[expressiveMode()]] : undefined;
const effectChoices = Object.entries(effectNames).map(([id, name]) => {
  const label = document.createElement("label");
  label.className = "check effectChoice";
  const input = document.createElement("input");
  input.type = "checkbox";
  input.value = id;
  const text = document.createElement("span");
  const gesture = document.createElement("small");
  text.append(name,gesture);
  label.append(input,text);
  ui.effectChoices.append(label);
  input.addEventListener("change", event => {
    const selection = effectSelections[expressiveMode()];
    if (!selection || input.disabled) return;
    if (isMultiHelper()) keyboardEffectsConfigured = true;
    if (input.checked) selection.add(id);
    else selection.delete(id);
    changeSettings(event);
  });
  return {id,label,input,gesture};
});
function refreshEffects(locked) {
  const mode = expressiveMode(), selected = selectedControllers();
  ui.cameraEffects.hidden = !mode;
  ui.latchBox.hidden = mode !== "keyboard" || !selected.includes("sustain");
  if (!mode) return;
  ui.effectsHint.textContent = locked ? "Stop & release to change the selected effects." : mode === "chord"
    ? "Choose effects for the same hand that plays the chord."
    : "Select one effect or combine several with the same hand.";
  for (const {id,label,input,gesture} of effectChoices) {
    label.hidden = mode === "chord" && (id === "pitch" || id === "sustain");
    input.disabled = locked || label.hidden;
    input.checked = selected.includes(id);
    label.dataset.selected = String(input.checked);
    gesture.textContent = effectGesture(mode,id,selected,ui.sustainLatch.checked);
  }
  ui.vibratoHint.hidden = !selected.includes("modulation");
  ui.vibratoHint.textContent = ui.output.value === "midi"
    ? "For vibrato, choose a receiving sound that maps its mod wheel (CC1) to vibrato depth."
    : "The built-in synth uses this movement to set vibrato depth.";
}
function selectedChordSlots() {
  if (ui.chordBank.value==="custom") return fingerSelectors.map((el, i)=>el.value || defaultFingerSlots[i]);
  return ui.chordBank.value==="jazz" ? jazzFingerSlots : defaultFingerSlots;
}
function guideOptions() {
  return {layout:ui.layout.value,scale:ui.scale.value,chord:ui.chord.value,root:Number(ui.root.value),
    firstDegree:Number(ui.firstDegree.value),degreeCount:Number(ui.degreeCount.value),
    chordSlots:selectedChordSlots(),swap:ui.swap.checked,mirror:ui.mirror.checked,
    helperA:ui.helperA.value,helperB:ui.helperB.value,controllers:selectedControllers(),sustainLatch:ui.sustainLatch.checked};
}
const ctx = ui.overlay.getContext("2d");
const helpers = {modulation:"Modulation / vibrato · CC1",filter:"Filter · CC74",expression:"Expression · CC11",sustain:"Sustain pedal · CC64",pitch:"Pitch bend"};
const names = ["C","C♯","D","E♭","E","F","F♯","G","A♭","A","B♭","B"];
const noteName = n => {
  const base = Math.round(n), cents = Math.round((n-base)*100);
  return names[((base%12)+12)%12]+(Math.floor(base/12)-1)+(cents ? " "+(cents>0?"+":"")+cents+"¢" : "");
};
function optionList(select, pairs) {
  select.replaceChildren(...pairs.map(([value,label]) => new Option(label,String(value))));
}
optionList(ui.layout,Object.entries(layouts).map(([id,entry])=>[id,entry.label]));
optionList(ui.chord,Object.entries(chords).map(([id,entry])=>[id,entry.label]));
function populateCollections(group) {
  const groups = [...new Set(Object.values(scales).map(entry => entry.group))];
  optionList(ui.scaleGroup, groups.map(label => [label, label]));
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
  const turkish = id.startsWith("tr.") || entry.commaDivisions === 53;
  ui.scaleCommas.hidden = !turkish;
  const referenceShift = entry.nativeInputs ? entry.root - entry.nativeTonic : 0;
  ui.scaleCommas.textContent = turkish ? "53-comma positions · " + entry.steps
    .map(n => Number(((n + referenceShift) * 53 / 12).toFixed(4))).join(" · ") : "";
  ui.nativeMapping.hidden = !entry.nativeInputs;
  ui.nativeMapping.textContent = entry.nativeInputs ? "Original keyboard tonic " + noteName(entry.nativeTonic) +
    " · Input key → applied pitch · " + entry.nativeInputs.map((key, index) =>
      noteName(key) + " → " + noteName(entry.root + entry.steps[index])).join(" · ") : "";
  ui.scaleNote.textContent = entry.note;
  ui.scaleSource.textContent = entry.source;
}
populateCollections(scales["classical.Major"].group);
optionList(ui.root,Array.from({length:128},(_,i)=>[i,noteName(i)]));
for (const select of [ui.helperA,ui.helperB]) optionList(select,Object.entries(helpers));
ui.layout.value="note";ui.scale.value="classical.Major";ui.root.value="60";ui.helperB.value="sustain";

const bones=[[0,1,2,3,4],[0,5,6,7,8],[5,9,10,11,12],[9,13,14,15,16],[13,17,18,19,20],[0,17]];
const colors=["#99f8c6","#ffc489"];
const empty = {hands:[],pitches:[],helpers:[]};
let midi=null, midiRequest=0, session=null, acquiring=false, closing=false, testRun=null, releaseDebt=null;
let handRows=[], lastRoute="";
let instrumentOutput=ui.output.value;
const roles = () => ui.swap.checked ? [...layouts[ui.layout.value].roles].reverse() : layouts[ui.layout.value].roles;
const nextMelodicChannel = ch => (ch % 16 + 1) === 10 ? 11 : ch % 16 + 1;
const selectedPort = () => midi?.outputs.get(ui.port.value);
const logicName = "Logic Pro Virtual In";
const isLogic = port => port?.name?.trim().toLowerCase() === logicName.toLowerCase();
const isHaptics = port => port?.name?.trim().toLowerCase() === "nospeaker haptic midi in";
const helperRoles = () => roles().filter(role=>role==="helper").length;
const onlyHelper = () => isMultiHelper() || helperRoles()===roles().length;
const microtonal = () => !onlyHelper() && scales[ui.scale.value].steps.some(n=>!Number.isInteger(n));
function mixedMIDITarget() {
  return ui.output.value==="midi" && helperRoles()===1 && microtonal() ? ui.helperTarget.value : null;
}
function say(msg,error=false) {
  if (ui.status.textContent!==msg) ui.status.textContent=msg;
  ui.status.dataset.error=String(error);
}
function renderHands(frame) {
  roles().forEach((role,i)=>{
    const hand = frame.hands.find(h=>h.slot===i), label = role==="helper" ? (i===1&&helperRoles()===2?ui.helperB:ui.helperA).selectedOptions[0].textContent : role==="fingerChord"?"Finger chords":role==="multiHelper"?"Keyboard gestures":role==="chord"?"Chord":"Melody";
    let tip = !hand ? (session?"Show an open hand":"Camera off") : role==="helper" ? (hand.value==null ? "Open hand to engage" : Math.round(hand.value*100)+"%") :
      hand.pitches?.length ? hand.pitches.map(noteName).join(" · ") : hand.armed ? "Hand detected · pinch to play" : "Hand detected · open to arm";
    if (hand && role==="fingerChord") tip=hand.stableCount && hand.pitches?.length ? hand.stableCount+" · "+hand.chordLabel+" · playing" : hand.count===0 ? "Fist · released" : "Hold up 1–5 fingers";
    if (hand && role==="fingerChord" && hand.stableCount > 0 && hand.count === hand.stableCount && !hand.pitches?.length)
      tip = hand.chordLabel + " · choose another finger assignment";
    if (hand && role==="multiHelper") tip=effectReadout(hand.controls,selectedControllers()).join(" · ");
    if (hand && role==="note" && hand.armed && !hand.pinched && hand.pitchLabel) tip=hand.pitchLabel+" · ready · pinch to play";
    if (!hand && session && role==="fingerChord") tip="Show 1–5 fingers";
    if (role==="helper" && ui.helperA.value==="pitch" && mixedMIDITarget()==="camera" && hand?.value!=null) {
      const cents=Math.round((hand.value-.5)*300);
      tip=(cents>0?"+":"")+cents+"¢";
    }
    if (hand?.missingUntil != null) tip="Holding the last note · looking for this hand";
    const title=(roles().length===2 ? (i===0?"Starts left · ":"Starts right · ") : "")+label;
    const [a,b]=handRows[i];if(a.textContent!==title)a.textContent=title;if(b.textContent!==tip)b.textContent=tip;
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
  const locked=Boolean(session||acquiring||closing||testRun||releaseDebt),midiMode=ui.output.value==="midi";
  for(const el of [ui.layout,ui.swap,ui.scaleGroup,ui.scale,ui.chord,ui.root,ui.firstDegree,ui.degreeCount,ui.output,ui.tone,ui.port,ui.channel,ui.helperA,ui.helperB,ui.helperTarget,ui.facing,ui.device,ui.noteGap,ui.mirror,ui.chordBank,ui.sustainLatch,ui.keyboardInput,...fingerSelectors,ui.importScales]) el.disabled=locked;
  ui.fingerSettings.hidden=!isFinger();
  ui.customSlots.hidden=ui.chordBank.value!=="custom";
  refreshEffects(locked);
  ui.expandHelper.hidden = ui.layout.value !== "helper";
  ui.expandHelper.disabled = locked;
  ui.keyboardInputBox.hidden=!isMultiHelper();
  guide.configure(guideOptions());
  ui.midiPanel.hidden=!midiMode;ui.toneBox.hidden=midiMode;ui.pitchControls.hidden=onlyHelper();
  ui.swapBox.hidden=roles().length!==2||roles()[0]===roles()[1];
  ui.chordBox.hidden=!roles().includes("chord");
  ui.helperABox.hidden=helperRoles()===0;ui.helperBBox.hidden=helperRoles()!==2;
  const helperTarget=mixedMIDITarget();
  ui.helperTargetBox.hidden=helperTarget===null;
  ui.channelLabel.textContent=microtonal()?"Primary channel":"MIDI channel";
  const hasMIDI=typeof navigator.requestMIDIAccess==="function",port=selectedPort(),validPort=port?.state==="connected";
  const ch=Number(ui.channel.value),validChannel=Number.isInteger(ch)&&ch>=1&&ch<=16;
  const duplicate=helperRoles()===2&&ui.helperA.value===ui.helperB.value;
  ui.output.options[0].disabled=onlyHelper();
  ui.logic.disabled=ui.scan.disabled=locked||!hasMIDI;
  ui.test.disabled=locked||!validChannel||!validPort||onlyHelper();
  ui.testSound.hidden=midiMode;ui.testSound.disabled=locked||midiMode;
  ui.synthReceipt.hidden=midiMode;
  if(session)ui.synthReceipt.textContent="";
  ui.setupMIDI.hidden=!midiMode||locked;
  ui.setupMIDI.textContent=validPort?"Output settings":"Set up MIDI";
  let destination="This device · synth";
  if(midiMode){
    if(!hasMIDI)destination="MIDI unavailable in this browser";
    else if(!validPort)destination="Choose a MIDI destination";
    else if(!validChannel)destination="Choose a MIDI channel from 1 to 16";
    else {
      const channels=microtonal()?"notes start on channel "+nextMelodicChannel(ch):"channel "+ch;
      const portLabel=(port.name||"MIDI destination")+(isHaptics(port)?" · trackpad vibration":"");
      destination=portLabel+" · "+channels;
      if (helperTarget==="camera") destination+=" · Helper on camera notes";
      if (helperTarget==="keyboard") destination+=" · Helper on keyboard channel "+ch;
    }
  }
  ui.destination.textContent=destination;
  ui.start.disabled=locked||duplicate||(isMultiHelper() && !effectSelections.keyboard.size)||(midiMode&&(!validPort||!validChannel));
  ui.stop.disabled=closing||!(session||testRun||releaseDebt);
  ui.stop.textContent=releaseDebt?"Retry MIDI release":"Stop & release";
  ui.playingTip.textContent=duplicate?"Choose a different control for each hand." : onlyHelper()?"Play your keyboard. Move your hand up or down to shape its sound." :
    roles().length===2?"Show open hands on the indicated sides to begin. Pinch a note or chord hand to play.":"Show an open hand, then pinch thumb and index to play. Raise your hand to raise the pitch.";
  if(isFinger()) ui.playingTip.textContent=ui.layout.value==="expressiveChords"?"Hold up 1–5 fingers to play a chord and make a fist to release. Choose the effects that hand controls.":
    "Hold up 1–5 fingers to play the chord shown on camera. Make a fist to release.";
  if(isMultiHelper()) ui.playingTip.textContent=effectSelections.keyboard.size
    ? "Play your keyboard and use one hand for the selected camera effects."
    : "Select at least one camera effect to start the keyboard Helper.";
  refreshAudio();
  if(!midiMode)return;
  let route;
  if(!hasMIDI)route="Web MIDI is unavailable here. On a phone or tablet, pair with the Mac and choose Play → Webcam Music. On this Mac, use the native camera → Logic preset.";
  else if(!validPort)route="Choose Use Logic Pro Virtual In for Logic, or find a MIDI destination.";
  else if(!validChannel)route="Choose a MIDI channel from 1 to 16.";
  else if(isHaptics(port))route="This destination drives trackpad vibration. Choose Use Logic Pro Virtual In to play a Logic instrument.";
  else if(isMultiHelper())route=ui.keyboardInput.value ?
    "In Logic, listen to "+(port.name||"this destination")+" only. The selected keyboard and camera share channel "+ch+"; the camera adds your selected effects." :
    "Send the selected camera effects to your instrument on channel "+ch+". To route your keyboard through Hand Studio too, choose its input here.";
  else if(onlyHelper())route="Play your keyboard into the same instrument on channel "+ch+". In Logic choose All as the track’s MIDI input to receive both sources.";
  else if(microtonal()) {
    route="Use a multichannel instrument with independent ±2-semitone pitch bend on each channel.";
    if (helperTarget==="camera" && ui.helperA.value==="pitch")
      route+=" Move the Helper up or down to bend all camera notes together by up to 150 cents. Center it to return to the selected tuning.";
    if (helperTarget==="keyboard")
      route+=" Set the keyboard to channel "+ch+" and let its instrument receive both MIDI inputs.";
  }
  else if(isLogic(port)||/^IAC (Driver|Bus)\b/i.test(port.name||""))route="In Logic, arm a software instrument, select "+port.name+" as its MIDI input, and match channel "+ch+".";
  else route="Camera MIDI goes to "+(port.name||"this destination")+" on channel "+ch+".";
  if(route!==lastRoute){ui.route.textContent=route;lastRoute=route;}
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
    el.value = saved[i];
  });
  customChoiceKey=key;
}
function changeSettings(event) {
  const target = event?.target;
  if (target === ui.scaleGroup) populateScaleMenu();
  if (target === ui.scaleGroup || target === ui.scale) {
    const entry = scales[ui.scale.value], root = entry.root ?? Number(ui.root.value);
    ui.rootLabel.textContent = entry.nativeInputs ? "Transpose" : "Root";
    optionList(ui.root, Array.from({length:128}, (_, index) => [index, entry.nativeInputs
      ? (index - entry.root > 0 ? "+" : "") + (index - entry.root) + " semitones" : noteName(index)]));
    ui.root.value = String(root);
  }
  const entry = scales[ui.scale.value];
  const maximumRoot = Math.floor(127 - entry.steps[0]);
  for (const option of ui.root.options) option.disabled = Number(option.value) > maximumRoot;
  if (Number(ui.root.value) > maximumRoot) ui.root.value = String(maximumRoot);
  if (!event || [ui.scaleGroup,ui.scale,ui.root,ui.degreeCount].includes(target))
    populatePitchRange(!event || target === ui.scaleGroup || target === ui.scale);
  if (!event || target === ui.scaleGroup || target === ui.scale) showTuning();
  if (isFinger() && ui.chordBank.value === "custom") populateFingerChoices();
  midiRequest++;ui.receipt.textContent="";ui.synthReceipt.textContent="";
  if(event?.target===ui.output&&!onlyHelper())instrumentOutput=ui.output.value;
  if(onlyHelper())ui.output.value="midi";
  else if(event?.target===ui.layout)ui.output.value=instrumentOutput;
  ui.picture.classList.toggle("mirror",ui.mirror.checked);
  initHandRows();refreshForm();
}
for(const el of [ui.layout,ui.swap,ui.scaleGroup,ui.scale,ui.chord,ui.root,ui.firstDegree,ui.degreeCount,ui.output,ui.tone,ui.channel,ui.helperA,ui.helperB,ui.helperTarget,ui.facing,ui.device,ui.noteGap,ui.mirror,ui.port,ui.chordBank,ui.sustainLatch,ui.keyboardInput,...fingerSelectors])el.addEventListener("change",changeSettings);
ui.expandHelper.addEventListener("click", () => {
  if (ui.expandHelper.disabled || ui.layout.value !== "helper") return;
  if (!keyboardEffectsConfigured) effectSelections.keyboard.clear();
  effectSelections.keyboard.add(ui.helperA.value);
  keyboardEffectsConfigured = true;
  ui.layout.value = "multiHelper";
  changeSettings({target:ui.layout});
  effectChoices.find(choice => choice.id === ui.helperA.value).input.focus();
});
let importSequence = 0;
function applyImportedScales(records) {
  replacePersonalScales(records);
  customChoiceKey = "";
  populateCollections(personalGroup);
  changeSettings({target:ui.scale});
  const count = Object.keys(records).length;
  ui.importStatus.textContent = records["personal.keyboard"]
    ? "Current keyboard pitches and applied cents loaded. Choose the starting degree, then Start camera."
    : count + (count === 1 ? " personal scale available" : " personal scales available") + " for this session.";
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
      ui.importStatus.textContent = error instanceof SyntaxError ? "Choose a valid Studio JSON file." : error.message;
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
    ui.receipt.textContent="";
    if(session?.portID===selected || testRun?.portID===selected)void stopAll("MIDI destination disconnected.",true);
  }
  if(releaseDebt&&midi?.outputs.get(releaseDebt.portID)?.state==="connected")say("Original MIDI destination reconnected. Choose Retry MIDI release.");
  refreshForm();return outputs;
}
async function findPorts(preferLogic){
  const id=++midiRequest;
  if(preferLogic)ui.port.value="";
  ui.receipt.textContent=preferLogic?"Looking for Logic Pro Virtual In…":"Finding MIDI destinations…";refreshForm();
  try{
    const access=await navigator.requestMIDIAccess({sysex:false});
    if(id!==midiRequest||session||testRun||releaseDebt)return;
    midi?.removeEventListener("statechange",refreshPorts);midi=access;midi.addEventListener("statechange",refreshPorts);
    const outputs=refreshPorts();
    let msg=outputs.length?"Choose a destination.":"No connected MIDI destinations.";
    if(preferLogic){
      const matches=outputs.filter(isLogic);
      if(matches.length===1){ui.port.value=matches[0].id;msg="";}
      else msg=matches.length?"Several destinations have this name. Choose one from the list.":
        "In Logic Pro → Settings → MIDI → Inputs, enable Logic Pro Virtual In, then try again.";
    }
    ui.receipt.textContent=msg;refreshForm();
  }catch{if(id===midiRequest)ui.receipt.textContent="MIDI access unavailable. Check this site’s MIDI permission.";}
}
ui.logic.onclick=()=>findPorts(true);ui.scan.onclick=()=>findPorts(false);
function outputOptions(test=false){
  return {mode:ui.output.value,port:selectedPort(),channel:Number(ui.channel.value),microtonal:microtonal(),splitHelper:false,
    helper:!test&&helperRoles()>0?ui.helperA.value:null,secondHelper:!test&&helperRoles()===2?ui.helperB.value:null,
    controllers:test ? undefined : selectedControllers(),
    keyboardInput:!test && isMultiHelper() ? midi?.inputs?.get(ui.keyboardInput.value):null,
    onKeyboardError:message=>void stopAll(message,true),
    onAudioState:refreshAudio,
    helperTarget:!test && ui.layout.value==="expressiveChords"?"camera":(!test?(mixedMIDITarget()??"primary"):"primary"),tone:ui.tone.value};
}
function refreshAudio() {
  const run = session || testRun;
  const state = run?.output?.audioState;
  ui.audioPanel.hidden = !state;
  ui.resumeSound.hidden = !state || state === "running" || state === "closed";
  ui.resumeSound.disabled = closing;
  if (!state) return;
  ui.audioStatus.textContent = state === "running" ? "Device synth ready" : state === "closed"
    ? "Device sound ended. Use Stop & release, then start again."
    : "Device sound is paused. Choose Enable sound.";
  if (state === "running" && testRun === run && !run.testStarted) {
    run.testStarted = true;
    run.output.update([60],null);
    ui.synthReceipt.textContent = "Synth generated C4. Listen through this device’s selected audio output.";
    run.timer = setTimeout(()=>{if(testRun===run)void stopAll("Camera off");},250);
  }
}
ui.resumeSound.addEventListener("click", async () => {
  const run = session || testRun;
  if (!run?.output || ui.resumeSound.disabled) return;
  try {
    await run.output.resumeAudio();
    if (run === (session || testRun)) refreshAudio();
  } catch (error) {
    if (run === (session || testRun))
      ui.audioStatus.textContent = error.message || "Allow sound for this page, then choose Enable sound.";
  }
});
async function closeOutput(output,portID){
  if(!output)return;
  try{await output.close(midi?.outputs.get(portID));}
  catch{releaseDebt={output,portID};say("MIDI release is pending. Reconnect the original destination, then retry.",true);}
}
async function testDestination(){
  const local=ui.output.value==="synth";
  if(local ? ui.testSound.disabled : ui.test.disabled)return;
  const port=selectedPort(),ch=Number(ui.channel.value);
  const run={portID:local?null:port.id};testRun=run;midiRequest++;refreshForm();
  try{
    const out=await createGestureOutput(outputOptions(true));
    if(testRun!==run){await closeOutput(out,run.portID);return;}
    run.output=out;
    if(local) refreshAudio();
    else {
      out.update([60],null);
      ui.receipt.textContent="Sent test note 60 to "+(port.name||"selected MIDI destination")+" · channel "+(microtonal()?nextMelodicChannel(ch):ch)+".";
      run.timer=setTimeout(()=>{if(testRun===run)void stopAll("Camera off");},250);
    }
  }catch{await stopAll("Could not send the test note. Check the selected destination.",true);}
}
ui.test.onclick=ui.testSound.onclick=()=>void testDestination();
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
  run.waitingNotes=0;run.mapper.reset();run.expressive?.reset();run.output.silence();draw(empty);renderHands(empty);
}
async function stopAll(msg="Stopped. Start again when ready.",error=false){
  if(closing)return;
  closing=true;midiRequest++;const run=session,test=testRun;session=null;testRun=null;
  if(run){
    acquiring=false;run.trackListeners?.abort();run.trackerAbort.abort();
    clearInterval(run.watch);
    if(run.callback!=null)ui.video.cancelVideoFrameCallback?.(run.callback);
    for(const track of run.stream?.getTracks()||[])track.stop();
    ui.video.srcObject=null;run.tracker?.close();run.mapper.reset();
  }
  if(test)clearTimeout(test.timer);
  draw(empty);renderHands(empty);ui.idle.hidden=false;say(msg,error);
  if(releaseDebt){const prior=releaseDebt;releaseDebt=null;await closeOutput(prior.output,prior.portID);}
  await closeOutput(run?.output,run?.portID);await closeOutput(test?.output,test?.portID);
  closing=false;refreshForm();
}
ui.stop.onclick=()=>void stopAll();
async function start(){
  if(ui.start.disabled)return;
  midiRequest++;
  const run={mapper:createGestureMapper({...guideOptions(),noteGapMS:Number(ui.noteGap.value)}),
    expressive:expressiveMode()?createExpressiveHelpers({mode:expressiveMode(),controllers:selectedControllers(),sustainMode:ui.sustainLatch.checked?"latch":"hold"}):null,
    keyboardID:isMultiHelper()?ui.keyboardInput.value:null,
    portID:ui.output.value==="midi"?selectedPort()?.id:null,trackerAbort:new AbortController(),
    waitingNotes:0,lastPose:null,lastVideo:null,lastDetect:-Infinity,mediaTime:-1,presented:-1,decoded:null,
    frames:0,checks:0,modelMS:null,statsAt:-Infinity,epoch:0,paused:true,muted:false,acceptAfter:null,inFlight:false};
  session=run;acquiring=true;ui.receipt.textContent="";say("Waiting for camera permission…");refreshForm();
  function handPrompt(message){
    for(const [,value] of handRows)if(value.textContent!==message)value.textContent=message;
  }
  handPrompt("Waiting for camera");ui.cameraStats.textContent="Video frames: 0 · Hand checks: 0";
  try{
    const out=await createGestureOutput(outputOptions());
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
    function pauseNotes(){
      if(!run.paused){run.paused=true;neutral(run);}
    }
    function showWaiting(message,prompt){
      pauseNotes();
      if(displayedLateAt!==null)draw(empty);
      displayedLateAt=null;handPrompt(prompt);say(message);
    }
    function onMute(){
      if(session!==run)return;
      run.muted=true;run.epoch++;run.lastPose=null;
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
      if(run.lastPose!==null && now-run.lastPose>=150)pauseNotes();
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
          ui.cameraStats.textContent="Video frames: "+run.frames+" · Hand checks: "+run.checks+
            (run.modelMS===null?"":" · Last hand check: "+run.modelMS+" ms");
        }
      }catch{void stopAll("Could not read the camera or release its previous gesture.",true);}
    }
    run.watch=setInterval(watch,45);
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
      if(finished-observedAt>=150){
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
      if(run.lastPose!==null && observedAt-run.lastPose>=150)pauseNotes();
      run.lastPose=observedAt;run.paused=false;displayedLateAt=null;
      const plan=run.mapper.update(result,{width,height,timestamp:observedAt,notesAllocated:!run.waitingNotes});
      deliverPlan(run.mapper.expireMissing(finished) || plan,result.landmarks || []);
    }
    function deliverPlan(plan,observedLandmarks) {
      const helperSlots=roles().map((role,i)=>role==="helper"?i:-1).filter(i=>i>=0);
      const levels=helperSlots.map(slot=>plan.helpers.find(h=>h.slot===slot)?.value??null);
      const pitches=plan.pitches.map(p=>p.pitch);
      let waiting;
      if(run.expressive){
        const hand=plan.hands[0];
        const controls=run.expressive.update(hand);
        if(hand)hand.controls=controls;
        waiting=run.output.updateControls(pitches,controls);
      }else waiting=run.output.update(pitches,levels[0]??null,levels[1]??null);
      run.waitingNotes=waiting;draw(plan,{waiting});renderHands(plan);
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
      if(!run.tracker||run.inFlight||now-run.lastDetect<40)return;
      const captured=Number.isFinite(meta.captureTime)&&meta.captureTime>0&&meta.captureTime<=now?meta.captureTime:null;
      if(run.acceptAfter!==null){
        if(t<run.acceptAfter||(captured!==null&&captured<run.acceptAfter))return;
        run.acceptAfter=null;
        if(captured===null)return;
      }
      if(ui.overlay.width!==w||ui.overlay.height!==h){ui.overlay.width=w;ui.overlay.height=h;}
      const observedAt=Math.min(t,captured??t,now),epoch=run.epoch;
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
document.addEventListener("visibilitychange",()=>{if(document.hidden&&(session||testRun))void stopAll("Page hidden. Start again when ready.");});
changeSettings();
function loadTuningLink() {
  if (!location.hash.startsWith("#tihuluTuning=")) return;
  try {
    if (ui.importScales.disabled) throw new Error("Stop playback, then open the current keyboard tuning again.");
    const records = parseTuningFragment(location.hash);
    importSequence++;
    applyImportedScales(records);
    history.replaceState(null, "", location.pathname + location.search);
  } catch (error) {
    ui.importStatus.textContent = "Could not load the keyboard tuning. " + error.message;
  }
}
window.addEventListener("hashchange", loadTuningLink);
loadTuningLink();
