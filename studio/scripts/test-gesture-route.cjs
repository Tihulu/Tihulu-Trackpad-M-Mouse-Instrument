const {test} = require("node:test");
const assert = require("node:assert/strict");
const {spawn} = require("node:child_process");
const fs = require("node:fs");
const http = require("node:http");
const os = require("node:os");
const path = require("node:path");

async function rehearse(frame, scenario) {
  const win = frame.contentWindow, doc = frame.contentDocument;
  const get = id => doc.getElementById(id);
  const choose = (id, value) => {
    get(id).value = value;
    get(id).dispatchEvent(new win.Event("change"));
  };
  const check = (ok, message) => { if (!ok) throw Error(message); };
  const names = ["Logic Pro Virtual In", "NoSpeaker Haptic MIDI In"];
  const access = new win.EventTarget(), sent = [];
  access.outputs = new Map(names.map(name => [name, {id:name, name, state:"connected", send:bytes=>sent.push([...bytes])}]));
  win.navigator.requestMIDIAccess = async () => access;

  if (scenario === "layout") {
    for (const [width,height] of [[320,568],[390,844],[768,1024],[1280,800]]) {
      frame.style.width = width+"px"; frame.style.height = height+"px";
      for (const id of ["testSound","start"]) {
        const button = get(id), rect = button.getBoundingClientRect();
        const hit = doc.elementFromPoint(rect.x+rect.width/2,rect.y+rect.height/2);
        check(!button.disabled && rect.height>=44 && rect.top>=0 && rect.bottom<=height &&
          button.contains(hit), id+" is unreachable at "+width+"×"+height);
      }
      check(doc.documentElement.scrollWidth<=width,"Horizontal overflow at "+width);
      check(get("destination").innerText==="This device · synth","Initial output is ambiguous");
    }
    get("testSound").click();
    get("openPresets").click();choose("presetGroup","jazz");
    check(get("loadPreset").disabled && get("savePreset").disabled,"A running synth test unlocked preset changes");
    await new Promise(resolve => setTimeout(resolve,500));
    check(!get("start").disabled && get("synthReceipt").innerText.includes("C4"), "Local test result was lost");
    check(get("presetDialog").open && !get("loadPreset").disabled && !get("savePreset").disabled,
      "Finishing the synth test left the open preset dialog locked");
    get("loadPreset").click();
    await new Promise(resolve => setTimeout(resolve,0));
    check(!get("presetDialog").open && get("scale").value.startsWith("jazz."),"The unlocked preset did not load");
  } else if (scenario === "tuning" || scenario === "tuningDelayed") {
    const catalogueIDs = new Set();
    for (const family of [...get("scaleFamily").options].map(option => option.value)) {
      choose("scaleFamily", family);
      for (const group of [...get("scaleGroup").options].map(option => option.value)) {
        choose("scaleGroup", group);
        for (const option of get("scale").options) {
          check(!catalogueIDs.has(option.value), "Scale shown twice in collection menus");
          catalogueIDs.add(option.value);
        }
      }
    }
    check(catalogueIDs.size >= 107 && ["jazz.dorian", "classical.Major", "tr.ussak-lower2", "ar.rast"]
      .every(id => catalogueIDs.has(id)), "Studio choices missing");
    choose("scaleFamily", "World"); choose("scaleGroup", "Turkish / Anatolian"); choose("scale", "tr.ussak-lower2");
    check(get("scaleCommas").textContent.includes("0 · 6 · 13") && get("scaleCents").textContent.includes("135.85") &&
      get("scaleSource").textContent.includes("Panteli"), "Uşşak comma variant or source lost");
    choose("scaleGroup", "Levant / Arabic"); choose("scale", "ar.jins-sikah");
    check(get("guideLanes").querySelectorAll(".pitchBand").length === 3 &&
      get("scaleRange").textContent.includes("finite") && get("scaleCommas").textContent.includes("24-EDO positions · 0 · 3 · 7"), "Finite profile wrapped or its documented division model was lost");
    choose("layout","fingerChords"); choose("chordBank","custom");
    check(get("fingerSlot1").querySelector('option[value="4/3"]').disabled, "Out-of-range finger slot enabled");
    choose("layout","note"); choose("scaleFamily","Experimental"); choose("scaleGroup","Mathematical / experimental"); choose("scale","edo.128");
    check(get("guideLanes").querySelectorAll(".pitchBand").length === 8 && get("firstDegree").options.length === 129,
      "Dense tuning needs a readable window and all available starting degrees");
    choose("firstDegree", "120");
    check(get("guideLanes").querySelector(".pitchBand").dataset.degree === "120" &&
      get("guideLanes").textContent.includes("B4 +25¢"), "Dense tuning window lost its exact upper pitches");
    choose("firstDegree", "128");
    check(get("guideLanes").querySelectorAll(".pitchBand").length === 1 &&
      get("guideLanes").textContent.includes("C5"), "Dense tuning octave endpoint is inaccessible");
    frame.style.width="320px"; frame.style.height="568px";
    get("scaleRange").closest("details").open=true;
    check(doc.documentElement.scrollWidth <= 320, "Tuning details overflow a narrow phone at " + doc.documentElement.scrollWidth + "px");
    const originalFileText = win.File.prototype.text;
    let fileReads = 0, imports = 0, delayedReadCompleted = false;
    const progress = message => fetch("/progress", {method:"POST",body:message});
    if (scenario === "tuningDelayed") win.File.prototype.text = async function() {
      const read = ++fileReads;
      void progress("Reading file " + read);
      const text = await originalFileText.call(this);
      if (read === 3) {
        // A real File read can finish after the old one-second virtual-time
        // polling window. The product must still replace the collection.
        void progress("Delaying file 3 delivery by 1500 ms");
        await new Promise(resolve => win.setTimeout(resolve,1500));
        delayedReadCompleted = true;
      }
      void progress("Delivering file " + read);
      return text;
    };
    async function importJSON(value) {
      const current = ++imports;
      void progress("Waiting for import " + current);
      const transfer = new win.DataTransfer();
      transfer.items.add(new win.File([JSON.stringify(value)], "scale.json", {type:"application/json"}));
      get("importScales").files = transfer.files;
      get("importStatus").textContent = "";
      const complete = new Promise(resolve => {
        const observer = new win.MutationObserver(() => {
          if (!get("importStatus").textContent) return;
          observer.disconnect();
          resolve();
        });
        observer.observe(get("importStatus"), {childList:true,subtree:true,characterData:true});
      });
      get("importScales").dispatchEvent(new win.Event("change"));
      // The unchanged browser/command budgets bound a missing completion.
      // Pending IO must not be mistaken for a completed, incorrect import.
      await complete;
      void progress("Completed import " + current + ": " + get("importStatus").textContent);
    }
    const scale = {name:"My Rast", intervals:[0,2,4], centOffsets:{"2":-19}, allowEqualTemperedMIDI:false};
    await importJSON([{id:"cff8be34-823e-4ec3-98db-201840e09b9d",scale,root:36,favorite:true}]);
    check(get("scaleGroup").value==="My scales" && get("root").value==="36" &&
      get("scale").selectedOptions[0].textContent.includes("★ My Rast") && get("scaleCents").textContent.includes("181") &&
      get("guideLanes").textContent.includes("D2 -19¢"), "Imported root, favorite, or pitch lost");
    const current = get("scale").value;
    get("importStatus").textContent="";
    await importJSON([{scale}]);
    check(get("scale").value === current && get("importStatus").textContent.includes("valid ID"),
      "Invalid import replaced the playing selection");
    get("importStatus").textContent="";
    await importJSON({...scale,name:"Other"});
    check(get("scale").value==="personal.single" && get("scale").options.length===1 &&
      get("root").value==="36", "Raw CustomScale import failed or old library remained");
    if (scenario === "tuningDelayed")
      check(delayedReadCompleted, "Raw CustomScale was asserted before its delayed file read completed");
    const keyboard = {format:"com.tihulu.instrument.hand-studio-keyboard",version:1,
      name:"Uşşak · applied",tonic:60,firstInput:60,commaDivisions:53,source:"Native World editor",note:"Applied key cents",
      keys:[{input:48,pitch:48},{input:60,pitch:60},{input:62,pitch:61.64875},{input:61,pitch:62.5025},{input:74,pitch:73.905}]};
    get("importStatus").textContent="";
    await importJSON(keyboard);
    check(get("scale").value==="personal.keyboard" && get("firstDegree").value==="1" &&
      get("rootLabel").textContent==="Transpose" && get("root").selectedOptions[0].textContent==="0 semitones" &&
      get("guideLanes").textContent.includes("D4 -35¢") &&
      get("nativeMapping").textContent.includes("Original keyboard tonic C4") &&
      get("scaleCommas").textContent.includes("7.282"), "Current native tuning lost cents, tonic, window or fractional commas");
    choose("root","49");
    check(get("guideLanes").textContent.includes("E♭4 -35¢"), "Imported finite tuning transposition rounded its pitches");
    choose("scaleFamily","Classical"); choose("scaleGroup","Classical & chord scales");
    check(get("rootLabel").textContent==="Root" && get("nativeMapping").hidden, "Native snapshot UI leaked into built-in tunings");
    const bytes = new TextEncoder().encode(JSON.stringify(keyboard));
    const encoded = win.btoa(String.fromCharCode(...bytes)).replaceAll("+","-").replaceAll("/","_").replaceAll("=","");
    win.location.hash="tihuluTuning="+encoded;
    await new Promise(resolve=>setTimeout(resolve,30));
    check(get("scale").value==="personal.keyboard" && !win.location.hash &&
      get("guideLanes").textContent.includes("D4 -35¢"), "Native camera handoff did not apply or consume its fragment");
    win.File.prototype.text = originalFileText;
  } else if (scenario === "savedHelperMovements") {
    get("proView").click();
    choose("layout", "fingerChordHelper");
    const chooseGesture = (group, effect, movement) => {
      const select = get("helper-" + group + "-gesture-" + effect);
      check(select && !select.disabled && [...select.options].some(option => option.value === movement),
        "Missing gesture option for " + effect + " on hand " + group);
      choose(select.id, movement);
    };
    chooseGesture(0, "expression", "sideways");
    chooseGesture(1, "modulation", "wrist");
    const guide = get("guideHints").textContent;
    check(guide.includes("sideways for expression") && guide.includes("wrist for modulation"),
      "The live playing guide still describes default movements after remapping");
    check(![...get("helper-0-gesture-expression").options].some(option => option.value === "fist") &&
      [...get("helper-1-gesture-modulation").options].some(option => option.value === "fist"),
      "The chord-release fist is not reserved on the chord hand");
    for (const width of [320, 390, 768, 1280]) {
      frame.style.width = width + "px";
      check(doc.documentElement.scrollWidth <= width, "Gesture choices overflow at " + width);
      for (const id of ["helper-0-gesture-expression", "helper-1-gesture-modulation"]) {
        const rect = get(id).getBoundingClientRect();
        check(get(id).getAttribute("aria-label") && rect.width > 0 && rect.height >= 44 && rect.left >= 0 && rect.right <= width,
          "Gesture selector is unreachable at " + width + ": " + id);
      }
    }
    get("swap").click();
    check(get("helper-0-gesture-expression").value === "sideways" && get("helper-1-gesture-modulation").value === "wrist",
      "Swapping starting sides reassigned the chord and Helper gestures");
    choose("layout", "expressiveChords");
    check(get("helper-0-gesture-expression").value === "auto", "A gesture edit leaked into a different layout");

    // Reload the actual app document and set the layout through its normal UI.
    async function reload() {
      const loaded = new Promise(resolve => { frame.onload = resolve; });
      frame.contentWindow.location.reload();
      await loaded;
    }
    await reload();
    const nextDoc = frame.contentDocument, nextWin = frame.contentWindow;
    const select = (id, value) => {
      const control = nextDoc.getElementById(id);
      control.value = value;
      control.dispatchEvent(new nextWin.Event("change"));
    };
    select("layout", "fingerChordHelper");
    check(nextDoc.getElementById("helper-0-gesture-expression").value === "sideways" &&
      nextDoc.getElementById("helper-1-gesture-modulation").value === "wrist",
      "The saved per-hand assignments did not survive a normal page reload");
    select("helper-0-gesture-expression", "auto");
    select("layout", "expressiveChords");
    select("layout", "fingerChordHelper");
    check(nextDoc.getElementById("helper-0-gesture-expression").value === "auto" &&
      nextDoc.getElementById("helper-1-gesture-modulation").value === "wrist",
      "Returning one Helper to its automatic movement discarded the other hand's mapping");
    const key = "tihulu.handStudio.helpers.v1.fingerChordHelper";
    const stored = JSON.parse(nextWin.localStorage.getItem(key));
    stored[1].gestures.modulation = "unknown-movement";
    nextWin.localStorage.setItem(key, JSON.stringify(stored));
    await reload();
    const restored = frame.contentDocument;
    restored.getElementById("layout").value = "fingerChordHelper";
    restored.getElementById("layout").dispatchEvent(new frame.contentWindow.Event("change"));
    check(restored.getElementById("helper-1-gesture-modulation").value === "auto" &&
      !restored.getElementById("start").disabled, "An incompatible stored mapping left the layout unplayable");
  } else if (scenario === "melodyRoute") {
    choose("output","midi");
    await get("logic").onclick();
    choose("scaleFamily","World"); choose("scaleGroup","Turkish / Anatolian"); choose("scale","tr.rast");
    choose("layout","chordHelper"); choose("channel","4");
    check(!get("midiTuningBox").hidden && get("midiTuning").value==="poly" &&
      get("midiTuning").getBoundingClientRect().height>0,"Tuning is missing in Basic view");
    check(get("route").textContent.includes("MIDI Mono Mode") && get("destination").textContent.includes("notes start on channel 5"),
      "Separate-channel chord guidance is missing");
    choose("helperTarget","keyboard");
    check(get("route").textContent.includes("separate instrument"),"Independent keyboard helper route is unclear");
    choose("midiTuning","melody");
    check(get("helperTargetBox").hidden && get("destination").textContent===names[0]+" · channel 4" &&
      get("route").textContent.includes("highest note"),"Melody still promises separate keyboard control or chord notes");
    get("cameraLanguage").click();
    check(get("midiTuning").selectedOptions[0].textContent==="Melodi · tek kanal" &&
      get("route").textContent.includes("en tiz nota"),"Turkish melody setup is incomplete");
    get("cameraLanguage").click();
    choose("channel","10");
    check(get("start").disabled && get("test").disabled && get("route").textContent.includes("drums"),
      "Drum channel accepted as a microtonal melody target");
    choose("channel","4");
    check(!sent.length,"Changing tuning emitted MIDI");
    get("test").click();
    await new Promise(resolve=>win.setTimeout(resolve,350));
    const notes=sent.splice(0).filter(bytes=>(bytes[0]&240)===144);
    check(notes.length===1 && notes[0][0]===0x93 && get("receipt").textContent.includes("channel 4"),
      "Melody test note or receipt sent to the old split channel");
    choose("layout","multiHelper");
    check(get("midiTuningBox").hidden && !get("keyboardInputBox").hidden,"Keyboard-only Helper inherited melody mode");
    choose("layout","chordHelper");choose("midiTuning","poly");
    check(get("helperTarget").value==="keyboard" && !get("helperTargetBox").hidden,"Melody changed the saved keyboard target");
    get("test").click();
    await new Promise(resolve=>win.setTimeout(resolve,350));
    const chordTest=sent.splice(0).filter(bytes=>(bytes[0]&240)===144);
    check(chordTest.length===1 && chordTest[0][0]===0x94 && get("receipt").textContent.includes("channel 5"),
      "Separate-channel test note disagrees with the first available voice channel");
    choose("midiTuning","melody");
    check(win.localStorage.getItem("tihulu.handStudio.midiTuning.v1")==="melody","Browser preference was not saved");
  } else if (scenario === "customChords") {
    choose("layout","expressiveChords");
    choose("chordBank","jazz");
    const before = get("fingerLegend").textContent;
    get("fingerLegend").querySelector('[data-finger="3"]').click();
    check(doc.activeElement===get("finger3-name"),"Finger card did not open its own chord editor");
    check(get("chordBank").value==="custom" && get("fingerLegend").textContent===before &&
      [...doc.querySelectorAll(".chordNotesEditor")].every(editor=>!editor.hidden),
      "Editing a selected progression changed its chords or hid a finger editor");
    check(get("finger1-degree").value==="2" && get("finger1-notes").value==="1, 3, 5, 7",
      "Jazz root or scale-aware seventh was lost when opening the editor");
    choose("finger1-degree","1");
    choose("finger1-mode","intervals");
    choose("finger1-notes","0, 3.8, 7.02");
    choose("finger1-name","My microtonal chord");
    check(get("finger1-preview").textContent.includes("E4 -20¢") &&
      get("finger1-preview").textContent.includes("G4 +2¢") &&
      get("fingerLegend").textContent.includes("My microtonal chord"),
      "Custom finger chord lost its name or fractional pitches");
    choose("output","midi");
    await get("logic").onclick();
    check(get("channelLabel").textContent==="Primary channel" && !get("start").disabled,
      "Fractional custom chords over Major did not enable microtonal MIDI");
    choose("finger1-notes","0, 7, 3");
    check(get("start").disabled && get("chordEditStatus").textContent.includes("Finger 1"),
      "An invalid chord silently armed playback");
    choose("layout","note");
    check(!get("start").disabled,"An unfinished finger chord blocks the melody layout");
    choose("layout","expressiveChords");
    check(get("start").disabled,"Returning to the editor lost its validation state");
    choose("finger1-notes","0, 3.8, 7.02");
    choose("finger2-mode","degrees");
    choose("finger2-notes","1, 2, 4");
    choose("scaleFamily","World"); choose("scaleGroup","Turkish / Anatolian");
    choose("scale","tr.ussak-lower2");
    check(get("fingerSlot1").value==="custom" && get("finger1-name").value==="My microtonal chord" &&
      !get("chordEditStatus").textContent, "Changing makam discarded the edited finger assignments");
    for (const width of [320,390,768,1280]) {
      frame.style.width=width+"px";
      check(doc.documentElement.scrollWidth<=width,"Custom chord editor overflows at "+width);
    }
  } else if (scenario === "soundSettings") {
    get("proView").click();
    get("synthControls").open=true;
    const sliders=[...get("synthSections").querySelectorAll('input[type="range"]')];
    check(sliders.length===16 && get("sound-filterType") && get("sound-arpMode"),
      "Synth sound controls are incomplete");
    for (const width of [320,390,768,1280]) {
      frame.style.width=width+"px";
      check(doc.documentElement.scrollWidth<=width,"Synth controls overflow at "+width);
      for (const slider of sliders) check(slider.getBoundingClientRect().height>=44,
        "A sound control has a short touch target");
    }
    function sound(key,value) {
      const input=get("sound-"+key);
      input.value=String(value);
      input.dispatchEvent(new win.Event("input"));
    }
    sound("attack",.7);sound("delayMix",.35);sound("compressorRatio",4);sound("arpMode","upDown");
    check(get("sound-attack").getAttribute("aria-valuetext")==="700 ms" &&
      get("sound-delayMix").getAttribute("aria-valuetext")==="35%", "Sound values lack readable units");
    get("testSound").click();
    await new Promise(resolve=>setTimeout(resolve,0));
    check(!get("sound-release").disabled,"Live synth settings are locked during sound");
    sound("release",.8);sound("vibratoDepth",35);
    check(!get("soundSettingsStatus").textContent,"Live sound settings failed");
    get("stop").click();
    await new Promise(resolve=>setTimeout(resolve,0));
    get("resetSound").click();
    check(get("sound-attack").value==="0.012" && get("sound-delayMix").value==="0" &&
      get("sound-arpMode").value==="off", "Reset did not restore the sound defaults");
    choose("output","midi");
    check(get("synthControls").hidden && sliders.every(slider=>slider.disabled),
      "Local sound settings appear active for an external MIDI receiver");
  } else if (scenario === "routes") {
    const helperChoice=[...get("layout").options].find(option=>option.textContent==="Helpers");
    check(helperChoice?.value==="multiHelper","The normal Helper choice does not open selectable effects");
    choose("layout",helperChoice.value);
    check(!get("cameraEffects").hidden && get("cameraEffects").previousElementSibling.querySelector("#layout"),
      "Helper effects require an extra disclosure or appear below unrelated tuning");
    for (const [width,height] of [[320,568],[390,844],[1280,800]]) {
      frame.style.width=width+"px";frame.style.height=height+"px";
      const choices=[...doc.querySelectorAll("#effectChoices label")].filter(label=>!label.hidden);
      check(choices.length===9 && doc.documentElement.scrollWidth<=width,"Helper effects overflow the viewport");
      for (const label of choices) {
        const bounds=label.getBoundingClientRect();
        check(bounds.width>0 && bounds.height>=44 && bounds.left>=0 && bounds.right<=width &&
          label.querySelector("small").textContent.length>0,"An effect lacks a readable gesture or tap target");
      }
    }
    check(get("output").value==="midi" && get("start").disabled,"Helper without a port should wait");
    for (const checkbox of doc.querySelectorAll('#effectChoices input:checked')) checkbox.click();
    const expression=doc.querySelector('#effectChoices input[value="expression"]');
    expression.click();
    for (const layout of ["noteHelper","chordHelper","fingerChordHelper","expressiveChords","fingerChordMelody","twoHelpers"]) {
      choose("layout",layout);
      check(!get("cameraEffects").hidden && get("cameraEffects").querySelector("legend").textContent==="Helpers",
        layout+" lacks the Helpers selector");
      check([...get("effectChoices").querySelectorAll("input")].every(input=>!input.closest("label").hidden),
        layout+" hides a required effect");
      check(get("helperGroupB").hidden === (!["twoHelpers","fingerChordHelper"].includes(layout)), "Second hand choices disagree with the layout");
    }
    const secondModulation=doc.querySelector('#effectChoicesB input[value="modulation"]');
    check(secondModulation.disabled,"Two hands can own the same modulation control");
    doc.querySelector('#effectChoices input[value="modulation"]').click();
    check(!secondModulation.disabled,"Releasing the first hand's assignment did not free the effect");
    secondModulation.click();
    check(doc.querySelector('#effectChoices input[value="modulation"]').disabled,
      "The newly assigned effect is available to two hands");
    choose("layout","multiHelper");
    check(expression.checked && doc.querySelectorAll('#effectChoices input:checked').length===1,
      "Other combinations overwrote the selected Helper effects");
    choose("layout","note");
    check(get("output").value==="synth" && !get("start").disabled,"Melody lost its selected synth after Helper");
    choose("output","midi");
    check(get("destination").innerText.includes("Choose a MIDI destination"),"Missing destination is unexplained");
    await get("logic").onclick();
    check(get("destination").innerText===names[0]+" · channel 1","Selected Logic route is missing");
    choose("port",names[1]); choose("channel","9"); choose("scaleFamily","World"); choose("scaleGroup","Turkish / Anatolian"); choose("scale","tr.rast");
    check(get("destination").innerText===names[1]+" · trackpad vibration · notes start on channel 11",
      "Haptic function or first microtonal note channel is misleading");
    choose("layout","twoHelpers"); choose("layout","chord");
    check(get("output").value==="midi" && get("port").value===names[1],"Explicit MIDI destination was lost");
    access.outputs.delete(names[1]); access.dispatchEvent(new win.Event("statechange"));
    check(get("start").disabled && get("destination").innerText.includes("Choose a MIDI destination"),
      "Removed destination still appears playable");
  } else {
    choose("output","midi");
    await get("logic").onclick();
    choose("channel","9");
    choose("layout","chordHelper");
    check(!get("helperTargetBox") || get("helperTargetBox").hidden,"Standard MIDI exposed a per-note target");
    choose("scaleFamily","World"); choose("scaleGroup","Turkish / Anatolian"); choose("scale","tr.rast");
    check(get("helperTargetBox") && !get("helperTargetBox").hidden && get("channelLabel").innerText==="Primary channel",
      "Microtonal MIDI is missing its target or primary channel");
    if (scenario === "cameraHelper") {
      check(get("helperTarget").value==="camera","Camera chords need the Helper by default");
      check(get("destination").innerText.includes("notes start on channel 11 · Helper on camera notes"),
        "Camera note channels are unclear");
      doc.querySelector('#effectChoices input[value="pitch"]').click();
      check(get("route").innerText.includes("150 cents"),"Camera pitch range is unclear");
      doc.querySelector('#effectChoices input[value="pitch"]').click();
      check(!get("route").innerText.includes("150 cents"),"Modulation shows the pitch range");
      choose("layout","chord");
      check(get("helperTargetBox").hidden && !get("destination").innerText.includes("Helper"),
        "Camera-only chord still shows a Helper");
    } else {
      choose("helperTarget","keyboard");
      check(get("destination").innerText.includes("notes start on channel 11 · Helper on keyboard channel 9"),
        "Keyboard and camera channels are unclear");
      get("swap").click();
      choose("layout","multiHelper");
      check(get("helperTargetBox").hidden && get("channelLabel").innerText==="MIDI channel" &&
        get("destination").innerText===names[0]+" · channel 9",
        "Keyboard-only Helper still shows per-note camera channels");
      choose("layout","noteHelper");
      choose("channel","16");
      check(get("helperTarget").value==="keyboard" && get("destination").innerText.includes(
        "notes start on channel 1 · Helper on keyboard channel 16"),"Saved keyboard target or channel wrap lost");
      choose("output","synth");
      check(get("helperTargetBox").hidden && get("destination").innerText==="This device · synth",
        "Local synth shows an external target");
    }
  }
  check(sent.length===0,"Configuration or a local synth test emitted MIDI");
}

for (const [scenario,title] of [
  ["layout","Hand Studio offers a reachable synth test and camera start on phone, tablet and desktop"],
  ["tuning","Studio collections, finite ranges, comma variants and personal scales reach the camera on a narrow phone"],
  ["tuningDelayed","personal scale import waits for a delayed real file read before replacing the collection"],
  ["melodyRoute","MIDI tuning routes to the selected melody channel or separate chord channels in Basic view"],
  ["customChords","five finger chords open from the selected progression and retain custom microtonal edits with validation"],
  ["savedHelperMovements","per-hand Helper gesture selectors fit mobile, follow their role on swap and survive a real reload"],
  ["soundSettings","ADSR, filter, delay, compressor and arpeggiator settings are accessible and update the live synth"],
  ["routes","visiting Helper preserves the chosen instrument output and feedback follows the actual MIDI port"],
  ["cameraHelper","mixed microtonal MIDI defaults to camera notes and explains pitch range only for pitch bend"],
  ["keyboardHelper","keyboard target follows the primary channel across swap, Helper-only, synth and MIDI"]
]) test(title, async () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(),"tihulu-first-sound-"));
  let server, browser, timer;
  try {
    const resources = path.join(__dirname,"../Resources/gesture-player");
    for (const name of fs.readdirSync(resources).filter(name=>/\.(?:m?js|css|html)$/.test(name)))
      fs.copyFileSync(path.join(resources,name),path.join(directory,name));
    fs.writeFileSync(path.join(directory,"standalone-tracker.mjs"),"export function loadPlayerTracker(){throw Error('Unexpected camera start')}");
    const driver = 'const report=value=>fetch("/result",{method:"POST",body:JSON.stringify(value)});'+
      'const frame=document.querySelector("iframe"); frame.onload=()=>('+rehearse+')(frame,'+
      JSON.stringify(scenario)+').then(()=>report({result:"pass"}),e=>report({result:e.stack || e.message}));';
    const file = path.join(directory,"fixture.html");
    fs.writeFileSync(file,'<!doctype html><body><iframe src="index.html" allow="autoplay"></iframe><script>'+driver+'</script></body>');
    const exe = [process.env.CHROME_BIN,"/usr/bin/google-chrome","/usr/bin/chromium",
      "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"].find(p => p && fs.existsSync(p));
    assert.ok(exe,"Chromium is required to test the player");
    // File.text runs asynchronously outside the virtual clock. A DOM snapshot
    // can precede its completion even after the virtual-time budget is spent.
    // Require an explicit receipt from the completed rehearsal, as audio does.
    let finish, fail, phase="Loading route fixture", diagnostic="";
    const completion=new Promise((resolve,reject)=>{finish=resolve;fail=reject;});
    const files=new Map(fs.readdirSync(directory).map(name=>["/"+name,path.join(directory,name)]));
    server=http.createServer((request,response)=>{
      if(request.method==="POST" && ["/result","/progress"].includes(request.url)) {
        let body="";
        request.setEncoding("utf8");
        request.on("data",chunk=>{body+=chunk;});
        request.on("end",()=>{
          response.end("ok");
          if(request.url==="/progress") {phase=body;return;}
          try {finish(JSON.parse(body));} catch(error) {fail(error);}
        });
        return;
      }
      const source=files.get(request.url);
      if(!source) {response.writeHead(404);response.end();return;}
      const type=source.endsWith(".css")?"text/css":/\.m?js$/.test(source)?"text/javascript":"text/html";
      response.setHeader("Content-Type",type+"; charset=utf-8");
      response.end(fs.readFileSync(source));
    });
    await new Promise((resolve,reject)=>{server.once("error",reject);server.listen(0,"127.0.0.1",resolve);});
    const args=["--headless","--disable-gpu","--disable-dev-shm-usage","--no-first-run","--disable-background-networking",
      "--autoplay-policy=no-user-gesture-required","--window-size=1400,1200","--force-device-scale-factor=1",
      "--virtual-time-budget=4000","--user-data-dir="+path.join(directory,"profile"),
      "http://127.0.0.1:"+server.address().port+"/fixture.html"];
    if (process.getuid?.()===0 || process.env.CHROME_NO_SANDBOX==="1") args.unshift("--no-sandbox");
    browser=spawn(exe,args,{stdio:["ignore","ignore","pipe"]});
    browser.stderr.setEncoding("utf8");
    browser.stderr.on("data",chunk=>{diagnostic=(diagnostic+chunk).slice(-20000);});
    browser.once("error",fail);
    browser.once("exit",(code,signal)=>fail(Error("Browser ended before route receipt "+(signal??code)+
      " · "+phase+"\n"+diagnostic)));
    timer=setTimeout(()=>fail(Error("Timed out waiting for route receipt · "+phase+"\n"+diagnostic)),20000);
    const result=await completion;
    assert.equal(result.result,"pass");
  } finally {
    clearTimeout(timer);
    if(browser && browser.exitCode===null && browser.signalCode===null) {
      const exited=new Promise(resolve=>browser.once("exit",resolve));
      browser.kill();await exited;
    }
    if(server) await new Promise(resolve=>server.close(resolve));
    fs.rmSync(directory,{recursive:true,force:true});
  }
});
