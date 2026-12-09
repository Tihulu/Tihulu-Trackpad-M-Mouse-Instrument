const {gestureFixture} = require('./gesture-fixture.cjs');
const {test}=require("node:test");
const assert=require("node:assert/strict");
const {execFileSync}=require("node:child_process");
const fs=require("node:fs"),path=require("node:path");
const {pathToFileURL}=require("node:url");

async function repertoire(frame) {
  let win=frame.contentWindow,doc=frame.contentDocument;
  const get=id=>doc.getElementById(id),click=id=>get(id).click();
  const check=(value,message)=>{if(!value) throw Error(message);};
  const choose=(id,value)=>{const el=get(id);el.value=value;el.dispatchEvent(new win.Event("change"));};
  const tick=()=>new Promise(resolve=>setTimeout(resolve,30));
  const load=async(id)=>{choose("presetChoice",id);click("loadPreset");await tick();check(!get("presetDialog").open,get("presetNotice").textContent || "Could not load preset");};
  async function reload() {
    const ready=new Promise(resolve=>{frame.onload=resolve;});
    win.location.reload();await ready;win=frame.contentWindow;doc=frame.contentDocument;
  }
  check(doc.body.dataset.view==="basic","First visit bypassed Basic");
  check(doc.documentElement.lang==="en" && get("start").textContent==="Start camera","First visit must use English");
  check(get("songPanel").hidden && !get("songWorkspace").getBoundingClientRect().height,"Basic opened the score workspace");
  click("openPresets");
  check(get("presetDialog").open && !get("presetGroup").value && !get("presetChoice").options.length && get("songWorkspace").hidden,"First visit exposed an unrelated song");
  get("presetSearch").value="GULNIHAL";get("presetSearch").dispatchEvent(new win.Event("input"));
  check(get("presetChoice").length===1 && get("presetChoice").value==="yine-bir-gulnihal" && get("scale").value==="classical.Major",
    "ASCII search must find the accented song without loading its makam");
  get("presetSearch").value="no-matching-piece-9021";get("presetSearch").dispatchEvent(new win.Event("input"));
  check(!get("presetChoice").length && get("loadPreset").hidden && get("presetResults").textContent.includes("No matching"),"Empty search retained a loadable stale result");
  get("presetSearch").value="";get("presetSearch").dispatchEvent(new win.Event("input"));
  choose("presetGroup","world");
  check(!get("presetChoice").options.length,"World must wait for a tradition");
  choose("presetTradition","Turkish / Anatolian");
  check(!get("presetScaleFilterBox").hidden && !get("presetScaleFilter").value,"Optional makam filter omitted its All scales choice");
  choose("presetScaleFilter","tr.nihavend-song53");
  check([...get("presetChoice").options].some(item=>item.value==="kimseye-etmem-sikayet") &&
    ![...get("presetChoice").options].some(item=>item.value==="yine-bir-gulnihal"),"Makam filter mixed unrelated song presets");
  await load("kimseye-etmem-sikayet");
  check(get("scale").value==="tr.nihavend-song53" && get("layout").value==="fingerChords" && get("fingerLegend").textContent.includes("Gm"),"Turkish factory bank did not reach live gesture mappings");
  choose("finger3-octave","-1");
  check(get("finger3-voice-2-cents").value.startsWith("-5.66"),"Loading the factory bank rounded a voice");
  click("cameraLanguage");
  check(doc.documentElement.lang==="tr" && get("start").textContent==="Kamerayı başlat" &&
    get("scale").value==="tr.nihavend-song53" && get("finger3-voice-2-cents").value.startsWith("-5.66"),
    "Language switch changed chord tuning, scale or camera text");
  await reload();
  check(doc.documentElement.lang==="tr" && get("openPresets").textContent==="Şarkı presetleri","Turkish choice was not restored");
  click("openPresets"); choose("presetGroup","world"); choose("presetTradition","Turkish / Anatolian"); choose("presetChoice","kimseye-etmem-sikayet");
  const factory=await import(new URL("./song-repertoire.mjs",doc.baseURI));
  const song=factory.SONG_REPERTOIRE.find(item=>item.id==="kimseye-etmem-sikayet");
  check(get("presetDescription").textContent.includes(song.description.tr),"Factory bank's Turkish description was not used");
  click("closePresets"); click("cameraLanguage");
  click("openPresets");get("presetName").value="Nihavend set";click("savePreset");
  const savedID=get("presetChoice").value;
  check(get("presetGroup").value==="mine" && get("presetNotice").textContent.includes("Saved"),"Save did not create My preset");
  click("savePreset");check(get("presetNotice").dataset.error==="true" && get("presetChoice").length===1,"Duplicate creation overwrote the bank");
  choose("presetGroup","jazz");const jazzId=get("presetChoice").value;await load(jazzId);
  check(get("scale").value.startsWith("jazz."),"Jazz factory bank did not switch the musical scale");
  click("openPresets");get("presetName").value="Late set";click("savePreset");click("closePresets");
  click("proView");await reload();
  check(doc.body.dataset.view==="pro","Pro selection was lost across reload");
  click("openPresets");check(get("presetChoice").length===2,"Named banks did not survive reload");
  await load(savedID);
  check(get("finger3-octave").value==="-1" && get("finger3-voice-2-cents").value.startsWith("-5.66") && get("scale").value==="tr.nihavend-song53","Named bank lost register, makam or per-voice tuning");
  click("openPresets");choose("presetGroup","world");choose("presetTradition","Turkish / Anatolian");choose("presetChoice","kimseye-etmem-sikayet");
  click("songWorkspace");await tick();choose("songStyle","western");choose("song-chord-octave","-1");choose("songMode","chords");
  click("openPresets");get("presetName").value="My full score";click("savePreset");
  const scoredID=get("presetChoice").value;click("closePresets");await reload();
  click("openPresets");await load(scoredID);
  check(!get("songPanel").hidden && get("songStyle").value==="western" && get("songMode").value==="chords" &&
    get("song-chord-octave").value==="-1" && !get("songPiano") && !get("songAudition").open,"Saved score lost banks, mode, register, or reopened the piano");
  choose("song-chord-octave","1");click("openPresets");click("updatePreset");await load(scoredID);
  check(get("song-chord-octave").value==="1","Updating a loaded song created a stale copy");
  click("openPresets");click("deletePreset");click("confirmDeletePreset");
  check(get("presetChoice").length===2 && ![...get("presetChoice").options].some(item=>item.value===scoredID),"Deleting a named score affected other banks");
}

async function factoryTempo(frame) {
  const win=frame.contentWindow,doc=frame.contentDocument;
  const get=id=>doc.getElementById(id);
  const choose=(id,value)=>{const el=get(id);el.value=value;el.dispatchEvent(new win.Event("change"));};
  const click=id=>get(id).click(),settle=()=>new Promise(resolve=>setTimeout(resolve,30));
  const check=(ok,message)=>{if(!ok)throw Error(message);};
  const songID="cranberries-zombie",events=[];
  win.addEventListener("tihulu-song-tempo",event=>events.push(event.detail.bpm));
  function chooseZombie(){
    click("openPresets");choose("presetGroup","popular");choose("presetChoice",songID);
  }
  choose("accompanimentBpm","151");
  chooseZombie();
  check(get("presetDescription").textContent.includes("Recording tempo · 83 BPM"),"Missing recording tempo in song picker");
  check(get("accompanimentBpm").value==="151","Browsing committed a song tempo");
  click("loadPreset");await settle();
  check(get("songPanel").hidden && get("accompanimentBpm").value==="83","Free-play factory bank kept old accompaniment BPM");
  choose("accompanimentBpm","140");
  click("openStage");choose("stageCollection","popular");choose("stagePiece",songID);click("performPiece");await settle();
  check(!get("songPanel").hidden && get("songTempo").value==="83" && get("accompanimentBpm").value==="83",
    "Stage applied different BPMs to the song and its accompaniment");
  choose("songTempo","212");choose("accompanimentBpm","96");
  click("openPresets");get("presetName").value="Zombie rehearsal";click("savePreset");
  const saved=get("presetChoice").value;click("closePresets");
  chooseZombie();click("songWorkspace");await settle();
  check(get("songTempo").value==="83" && get("accompanimentBpm").value==="83","Reselecting the factory song retained practice BPM");
  click("openPresets");choose("presetGroup","mine");choose("presetChoice",saved);click("loadPreset");await settle();
  check(get("songTempo").value==="212" && get("accompanimentBpm").value==="96","A named preset lost its custom clock settings");
  check(events.join(",")==="83,83,83","Manual tempo or restoration published a factory song event");
}

async function repertoireStage(frame) {
  let win=frame.contentWindow,doc=frame.contentDocument;
  const get=id=>doc.getElementById(id),click=id=>get(id).click();
  const check=(ok,message)=>{if(!ok)throw Error(message);};
  const choose=(id,value)=>{const el=get(id);el.value=value;check(el.value===value,id+" missing "+value);el.dispatchEvent(new win.Event("change",{bubbles:true}));};
  const settle=()=>new Promise(resolve=>setTimeout(resolve,30));
  const bank=()=>[...get("songFingerBank").children];
  const sent=[],access=new win.EventTarget(),port={id:"stage",name:"Logic Pro Virtual In",state:"connected",send(bytes){sent.push([...bytes]);}};
  access.outputs=new Map([[port.id,port]]);access.inputs=new Map();
  win.navigator.requestMIDIAccess=async()=>access;
  choose("output","midi");await get("logic").onclick();
  const count=type=>sent.filter(bytes=>(bytes[0]>>4)===type).length;
  const press=button=>button.dispatchEvent(new win.KeyboardEvent("keydown",{key:"Enter",bubbles:true}));
  const lift=button=>button.dispatchEvent(new win.KeyboardEvent("keyup",{key:"Enter",bubbles:true}));
  click("openStage");check(!get("repertoireStage").hidden && get("stageBrowser").open && get("songPanel").hidden,"Stage picker unavailable in Basic");
  get("stageSearch").value="GULNIHAL";get("stageSearch").dispatchEvent(new win.Event("input"));
  check(get("stagePiece").length===1 && get("stagePiece").value==="yine-bir-gulnihal" && get("songPanel").hidden,
    "Stage search lost the accented title or started performance before Load");
  get("stageSearch").value="";get("stageSearch").dispatchEvent(new win.Event("input"));
  choose("stageCollection","world");choose("stageTradition","Turkish / Anatolian");choose("stageScale","tr.rast");
  choose("stagePiece","yine-bir-gulnihal");click("performPiece");await settle();
  check(!get("songPanel").hidden && !get("stageBrowser").open && get("scale").value==="tr.rast" && get("root").value==="55" &&
    get("songPieceTitle").textContent.includes("Gülnihâl") && get("songStyle").closest("label").hidden,"Stage opened unrelated score controls");
  check(get("songMode").value==="chords" && !get("songCamera").hidden && bank().length===5,"Camera finger role or five playing cards unavailable");
  choose("songOtherHand","helper");check(get("layout").value==="fingerChordHelper","The second camera hand did not become a Helper");
  choose("songMode","melody");check(get("layout").value==="noteHelper","Melody + Helper layout was lost");
  choose("songMode","both");check(get("layout").value==="fingerChordMelody","Two-hand camera layout was lost");
  const first=bank()[0],third=bank()[2];
  press(first);await settle();press(third);await settle();
  check(count(9)>=3 && get("songPitches").textContent.includes("B3") && get("songPitches").textContent.includes("¢"),"Held cards lost their independent tuned pitches");
  const afterBoth=count(8);lift(first);await settle();check(count(8)>afterBoth && get("songPitches").textContent.includes("B3"),"Lifting one card silenced its neighbor");
  get("stageBrowser").open=true;choose("stageCollection","jazz");choose("stageJazzStyle","microtonal-jazz");
  check(get("stagePiece").length>=1,"No microtonal jazz piece is selectable");click("performPiece");await settle();
  check(count(8)===count(9) && !third.dataset.pressed && get("songPitches").textContent==="Ready","Changing repertoire retained a held old note");
  const selected=get("stagePiece").value,scale=get("scale").value,source=get("songSource").href;
  check(source.startsWith("https:") && bank().length===5,"Missing source or playable microtonal jazz bank");
  click("songPlay");await settle();check(!get("songPause").disabled && count(9)>count(8),"Practice pattern did not produce MIDI");
  click("songStop");await settle();check(count(8)===count(9),"Practice pattern retained a sounding note");
  choose("songEditFinger","3");choose("song-chord-voice-2-cents","-12.375");choose("song-chord-octave","-1");
  click("openPresets");get("presetName").value="Stage rehearsal";click("savePreset");const saved=get("presetChoice").value;click("closePresets");
  const ready=new Promise(resolve=>{frame.onload=resolve;});win.location.reload();await ready;win=frame.contentWindow;doc=frame.contentDocument;
  click("openPresets");choose("presetGroup","mine");choose("presetChoice",saved);click("loadPreset");await settle();
  choose("songEditFinger","3");check(get("stagePiece").value===selected && get("scale").value===scale && get("song-chord-octave").value==="-1" &&
    Number(get("song-chord-voice-2-cents").value)===-12.375,"Saved stage lost its piece, register or independent cents");
  click("freeWorkspace");await settle();check(get("repertoireStage").hidden && get("scale").value==="classical.Major","Free play did not restore the previous instrument");
}

async function rehearse(frame,scenario) {
  const win=frame.contentWindow,doc=frame.contentDocument;
  const get=id=>doc.getElementById(id);
  const check=(condition,message)=>{ if (!condition) throw Error(message); };
  const settle=()=>new Promise(resolve=>setTimeout(resolve,30));
  const choose=(id,value)=>{ get(id).value=value; get(id).dispatchEvent(new win.Event("change")); };
  const sent=[],errors=[];
  let failRelease=false;
  win.addEventListener("error",event=>errors.push(event.message));
  win.addEventListener("unhandledrejection",event=>errors.push(String(event.reason)));
  const access=new win.EventTarget();
  const port={id:"song",name:"Logic Pro Virtual In",state:"connected",send(bytes) {
    if (failRelease && ((bytes[0]&240)===128 || ((bytes[0]&240)===176 && bytes[1]===64 && bytes[2]===0)))
      throw Error("Simulated receiver release failure");
    sent.push([...bytes]);
  }};
  access.outputs=new Map([[port.id,port]]); access.inputs=new Map();
  win.navigator.requestMIDIAccess=async()=>access;
  const notesOn=()=>sent.filter(bytes=>(bytes[0]&240)===144 && bytes[2]>0);
  const notesOff=()=>sent.filter(bytes=>(bytes[0]&240)===128);
  if (scenario!=="layout") {
    choose("output","midi"); await get("logic").onclick();
  }
  const originalScale=get("scale").value;
  get("proView").click();
  get("openPresets").click();choose("presetGroup","world");choose("presetTradition","Turkish / Anatolian");choose("presetChoice","kimseye-etmem-sikayet");
  get("songWorkspace").click(); await settle();
  check(!get("songPanel").hidden && get("songStyle").options.length===3,"Song preset or three styles unavailable");
  check(get("songTempo").value==="102" && get("songFingerBank").children.length===5 &&
    get("songSections").children.length===10 && get("songProgression").querySelectorAll("button").length===74,
    "Score duration, phrase structure or finger guide incomplete");

  if (scenario==="layout") {
    for (const [width,height] of [[320,568],[390,844],[768,1024],[1280,900]]) {
      frame.style.width=width+"px"; frame.style.height=height+"px";
      check(doc.documentElement.scrollWidth<=width,"Song overflow at "+width);
      const button=get("songPlay"),rect=button.getBoundingClientRect();
      check(!button.disabled && rect.height>=44 && rect.top>=0 && rect.bottom<=height,
        "Song start requires scrolling at "+width+"×"+height+" (bottom "+rect.bottom+")");
      choose("songMode","both");
      check(get("layout").value==="fingerChordMelody" && !get("songCameraSlot").hidden &&
        get("songCameraSlot").contains(get("stage")),"Two-hand camera is outside the song performance area");
      check(doc.documentElement.scrollWidth<=width,"Two-hand performance overflow at "+width);
      choose("songMode","listen");
    }
    get("songPlay").click(); await settle();
    check(get("songPlay").disabled && !get("songPause").disabled && get("audioStatus").textContent.includes("ready"),
      "Song requires MIDI configuration or local sound did not start");
    const mode=get("songMode").value,style=get("songStyle").value;
    get("cameraLanguage").click();
    check(doc.documentElement.lang==="tr" && get("songPlay").textContent==="Eseri çal" && !get("songPause").disabled &&
      get("songPlay").disabled && get("songMode").value===mode && get("songStyle").value===style,
      "Language change interrupted playback or reset the song configuration");
    get("cameraLanguage").click();
    get("songStop").click(); await settle();
  } else if (scenario==="editing") {
    choose("songStyle","western");
    check(get("songFingerBank").textContent.includes("Gm") && get("songFingerBank").textContent.includes("D7"),
      "Provisional Western assignments were lost");
    choose("song-chord-voice-2-cents","-31.25");
    choose("song-chord-voice-1-octave","2");
    choose("song-chord-inversion","1");
    choose("songChordName","My independently tuned G chord");
    check(get("songChordPreview").textContent.includes("B♭3 -31.25¢") &&
      get("songFingerBank").textContent.includes("My independently tuned G chord"),"Voice edits did not reach the playing bank");
    choose("song-chord-octave","1");
    check(get("songChordPreview").textContent.includes("B♭4 -31.25¢"),"Shifting the full chord lost the individual voice tuning");
    choose("song-chord-voice-2-cents","");
    check(get("songPlay").disabled && get("songSave").disabled,"Invalid voice armed song playback");
    choose("songMode","chords");
    check(get("songCamera").disabled,"Invalid chord still armed camera playback");
    choose("songEditFinger","2");
    check(!get("songPlay").disabled && !get("songSave").disabled,"Discarded invalid row permanently blocks the valid bank");
    choose("song-tuning-6","201");
    choose("songEditFinger","1");
    check(get("songPlay").disabled && get("song-tuning-6").value==="201","Changing chord hid an invalid tuning value");
    choose("song-tuning-6","200");
    check(!get("songPlay").disabled,"Final +200-cent endpoint rejected by relative adjustment bounds");
    choose("song-tuning-6","-13.20754716981132");
    let saved;
    const create=win.URL.createObjectURL,click=win.HTMLAnchorElement.prototype.click;
    win.URL.createObjectURL=blob=>{ saved=blob; return "blob:fixture"; };
    win.HTMLAnchorElement.prototype.click=function() {};
    get("songSave").click();
    win.URL.createObjectURL=create; win.HTMLAnchorElement.prototype.click=click;
    check(saved,"Song preset was not downloadable");
    const snapshot=JSON.parse(await saved.text());
    check(snapshot.format==="com.tihulu.instrument.song" && snapshot.banks.western.main[0].name==="My independently tuned G chord",
      "Saved preset omitted its editable banks");
    const transfer=new win.DataTransfer();
    transfer.items.add(new win.File([JSON.stringify(snapshot)],"my-song.json",{type:"application/json"}));
    get("songReset").click();
    // The import reads a real File asynchronously. Wait for its rendered bank
    // before asserting its contents, including on slower CI file reads.
    const bankRendered=new Promise(resolve=>{
      const observer=new win.MutationObserver(()=>{observer.disconnect();resolve();});
      observer.observe(get("songFingerBank"),{childList:true,subtree:true,characterData:true});
    });
    get("songLoad").files=transfer.files; get("songLoad").dispatchEvent(new win.Event("change")); await bankRendered;
    check(get("songStyle").value==="western" && get("songFingerBank").textContent.includes(snapshot.banks.western.main[0].name),
      "Saved preset did not restore its individual voicing");
    check(get("song-chord-octave").value==="1" && get("songChordPreview").textContent.includes("B♭4 -31.25¢"),
      "Song import lost the assignment register or applied it twice");
    choose("songTuning","aeu");
    check(get("song-tuning-6").value==="-13.69","The exact ratio alternative was replaced by53EDO");
  } else if (scenario==="transport") {
    get("songPlay").click(); await settle();
    check(notesOn().length>=3 && new Set(notesOn().map(bytes=>bytes[0]&15)).size>=3,
      "Melody and accompaniment did not receive independent MIDI voices");
    choose("songTempo","80"); choose("songLoop","meyan");
    check(get("songPhrase").textContent==="Meyan" && get("songFingerBank").textContent.includes("Acem"),
      "Loop seeking did not select the meyan bank");
    get("songPause").click(); await settle();
    const paused=get("songSeek").value; await settle();
    check(get("songSeek").value===paused && !get("songPlay").disabled,"Pause changed the song position");
    get("songPlay").click(); await settle();
    check(get("songPlay").disabled,"Resume failed");
    get("songStop").click(); await settle();
    check(notesOff().length>0 && !get("songStyle").disabled && get("songPitches").textContent==="Ready",
      "Stop retained song ownership or left the editor locked");
    check(get("songStatus").textContent==="Song stopped.","Stop left a stale playing label in the song workspace");
  } else if (scenario==="groove") {
    const fields=get("accompanimentFields"), key=get("auditionNotes").querySelector("button");
    const change=(input,value)=>{input.value=value;input.dispatchEvent(new win.Event("change"));};
    const checkBox=(input,checked)=>{input.checked=checked;input.dispatchEvent(new win.Event("change"));};
    const drumCount=()=>notesOn().filter(bytes=>bytes[0]===153).length;
    const waitBeat=()=>new Promise(resolve=>setTimeout(resolve,260));
    const control=name=>fields.querySelector('[aria-label="'+name+'"]');
    const [style,trigger]=fields.querySelectorAll(".groove-picker select");
    check(trigger.value==="notes" && !get("grooveMetronome").checked && !get("songMetronome").checked,"Drums or metronome started in continuous mode");
    change(style,"house");check(control("Drum voice 2").value==="clap","House did not apply its kit");
    choose("accompanimentBpm","300");checkBox(fields.querySelector(".drum-enable:has(+.drum-pattern-grid) input"),true);
    await waitBeat();check(!drumCount(),"Idle sequencer sent percussion");
    const press=()=>key.dispatchEvent(new win.KeyboardEvent("keydown",{key:"Enter",bubbles:true}));
    const lift=()=>key.dispatchEvent(new win.KeyboardEvent("keyup",{key:"Enter",bubbles:true}));
    press();await waitBeat();lift();let previous=drumCount();check(previous>0,"Repertoire note did not trigger percussion");
    await waitBeat();check(drumCount()===previous,"Note lift left the drum gate running");
    const latch=fields.querySelector(".drum-gate-lock input");checkBox(latch,true);
    press();await settle();lift();previous=drumCount();await waitBeat();check(drumCount()>previous,"Latched groove stopped on lift");
    checkBox(latch,false);previous=drumCount();await waitBeat();check(drumCount()===previous,"Unlatching retained the groove");
    change(trigger,"continuous");previous=drumCount();await waitBeat();check(drumCount()>previous,"Continuous rhythm needs a note");
    for(const mute of fields.querySelectorAll(".drum-lane-tools input"))checkBox(mute,true);
    previous=drumCount();await waitBeat();check(drumCount()===previous,"Silent lanes produced a click");
    const clicks=()=>notesOn().filter(bytes=>bytes[0]===153 && bytes[1]===76).length;
    check(!clicks(),"Deselecting the metronome did not suppress its MIDI voice");
    checkBox(get("grooveMetronome"),true);await waitBeat();
    check(clicks()>0 && !get("songMetronome").checked,"Sequencer metronome failed or enabled the score metronome");
    change(trigger,"notes");previous=clicks();await waitBeat();
    check(clicks()===previous,"Metronome continued after the note gate closed");
    press();await waitBeat();lift();check(clicks()>previous,"Metronome did not follow the triggered groove");
    checkBox(get("grooveMetronome"),false);
    change(trigger,"continuous");previous=drumCount();await waitBeat();
    check(drumCount()===previous,"Disabling the click left a sounding lane");
    get("accompanimentStop").click();await settle();
  } else if (scenario==="audition") {
    choose("auditionNote","58");
    const keys=[...get("auditionNotes").querySelectorAll("button")];
    const first=keys.find(button=>button.getAttribute("aria-label").startsWith("G3 "));
    const second=keys.find(button=>button.getAttribute("aria-label").startsWith("B♭3 "));
    first.dispatchEvent(new win.KeyboardEvent("keydown",{key:"Enter",bubbles:true})); await settle();
    second.dispatchEvent(new win.KeyboardEvent("keydown",{key:" ",bubbles:true})); await settle();
    check(notesOn().length===2 && notesOff().length===0,"Two held notes replaced each other's source");
    first.dispatchEvent(new win.KeyboardEvent("keyup",{key:"Enter",bubbles:true}));
    check(notesOff().length===1 && notesOff()[0][1]===55,"Releasing one key also released its neighbor");
    second.dispatchEvent(new win.KeyboardEvent("keyup",{key:" ",bubbles:true}));
    check(notesOff().length===2,"The second key retained ownership after lift");
    get("songStop").click(); await settle();
  } else if (["releaseDebt","seekReleaseDebt","auditionReleaseDebt"].includes(scenario)) {
    const key=get("auditionNotes").querySelector("button");
    if (scenario==="auditionReleaseDebt") key.dispatchEvent(new win.KeyboardEvent("keydown",{key:"Enter",bubbles:true}));
    else get("songPlay").click();
    await settle();
    check(notesOn().length>0,"Release fixture did not sound a song note");
    failRelease=true;
    if (scenario==="auditionReleaseDebt") key.dispatchEvent(new win.KeyboardEvent("keyup",{key:"Enter",bubbles:true}));
    else if (scenario==="seekReleaseDebt") get("songSections").querySelectorAll("button")[6].click();
    else get("songPause").click();
    await settle();
    check(get("stop").textContent==="Retry MIDI release" && !get("stop").disabled,
      "Song disposal failure bypassed release debt or left closing stuck");
    check(get("songStop").textContent==="Retry MIDI release" && get("songPlay").disabled,
      "Song release recovery is hidden or new attacks remain enabled");
    const attacks=notesOn().length;
    get("songPlay").click(); await settle();
    check(notesOn().length===attacks,"Pending release debt allowed fresh song attacks");
    failRelease=false; get("songStop").click(); await settle();
    check(get("stop").disabled && !get("songPlay").disabled,"Successful release retry left the song blocked");
  }
  get("freeWorkspace").click(); await settle();
  check(!get("activePreset").textContent && ![...get("scaleFamily").options].some(option=>option.value==="My scales"),
    "The score name or tuning leaked into the earlier instrument");
  check(get("songPanel").hidden && get("scale").value===originalScale &&
    doc.querySelector(".workspace").contains(get("stage")),"Returning to free play lost the earlier instrument");
  check(errors.length===0,"Browser error · "+errors.join(" · "));
}

for (const [scenario,title] of Object.entries({
  tempo:"loading a factory song applies its displayed recording BPM on both Hand Studio clocks and preserves named practice tempos",
  stage:"the repertoire stage shares held MIDI voices, camera roles and durable independently tuned bank edits across pieces",
  library:"camera reopens named finger banks and edited scores independently from all repertoire families",
  layout:"song preset starts with local sound and keeps its camera and chord workspace responsive",
  editing:"song voices, cents, inversions and banks edit independently and round-trip through a validated preset",
  transport:"song melody and accompaniment share independent MIDI voices through tempo, loop, pause and Stop",
  groove:"played repertoire notes gate, latch and release style-based channel-ten percussion without an automatic metronome",
  audition:"song tuning supports independent held notes and accessible keyboard audition",
  releaseDebt:"song pause release failure retains scoped MIDI debt and allows recovery without a stuck closing state",
  seekReleaseDebt:"song section seeking recovers a failed release through the visible MIDI retry control",
  auditionReleaseDebt:"song audition lift recovers a failed MIDI release without retaining an inaudible ownership debt"
})) test(title,()=>{
  const {root, directory} = gestureFixture("tihulu-song-browser-");
  try {
    const resources=path.join(__dirname,"../Resources/gesture-player");
    for (const name of fs.readdirSync(resources).filter(name=>/\.(?:m?js|css|html|md)$/.test(name)))
      fs.copyFileSync(path.join(resources,name),path.join(directory,name));
    fs.writeFileSync(path.join(directory,"standalone-tracker.mjs"),"export function loadPlayerTracker(){throw Error('Unexpected camera start')}");
    const task=({library:repertoire,stage:repertoireStage,tempo:factoryTempo})[scenario]??rehearse;
    const driver='const frame=document.querySelector("iframe"); frame.onload=()=>('+task+')(frame,'+
      JSON.stringify(scenario)+').then(()=>document.body.dataset.result="pass",e=>document.body.dataset.result=e.message);';
    const file=path.join(directory,"fixture.html");
    fs.writeFileSync(file,'<!doctype html><body><iframe src="index.html" allow="autoplay"></iframe><script>'+driver+'</script></body>');
    const binary=[process.env.CHROME_BIN,"/usr/bin/google-chrome","/usr/bin/chromium",
      "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"].find(value=>value && fs.existsSync(value));
    assert.ok(binary,"Chromium is required for song integration tests");
    const args=["--headless","--disable-gpu","--disable-dev-shm-usage","--no-first-run","--allow-file-access-from-files",
      "--autoplay-policy=no-user-gesture-required","--window-size=1400,1200","--force-device-scale-factor=1",
      "--virtual-time-budget=5000","--user-data-dir="+path.join(directory,"profile"),"--dump-dom",pathToFileURL(file).href];
    if (process.getuid?.()===0 || process.env.CHROME_NO_SANDBOX==="1") args.unshift("--no-sandbox");
    const dom=execFileSync(binary,args,{encoding:"utf8",stdio:["ignore","pipe","pipe"],timeout:20000});
    assert.equal(dom.match(/<body[^>]* data-result="([^"]+)"/)?.[1],"pass");
  } finally { fs.rmSync(root,{recursive:true,force:true}); }
});

async function cancelledAudition(createSongWorkspace,createGestureOutput) {
  const check=(condition,message)=>{ if (!condition) throw Error(message); };
  const settle=()=>new Promise(resolve=>setTimeout(resolve,10));
  const sent=[],errors=[];
  addEventListener("error",event=>errors.push(event.message));
  addEventListener("unhandledrejection",event=>errors.push(String(event.reason)));
  const output=await createGestureOutput({mode:"midi",microtonal:true,
    port:{id:"current",state:"connected",send:bytes=>sent.push([...bytes])}});
  const obsoleteOutput=await createGestureOutput({mode:"midi",microtonal:true,
    port:{id:"obsolete",state:"connected",send:()=>{}}});
  let workspace,nextAcquisition=null,acquisitions=0,stops=0;
  workspace=createSongWorkspace({element:document.getElementById("songPanel"),
    acquireOutput() {
      acquisitions++;
      const pending=nextAcquisition; nextAcquisition=null;
      return pending ?? Promise.resolve(output);
    },
    async stopAll() { stops++; await workspace?.stop(); },
    startCamera:()=>{},onConfiguration:()=>{},onBank:()=>{},onActive:()=>{},isBusy:()=>false});
  await workspace.selectWorkspace(true);
  const get=id=>document.getElementById(id);
  get("auditionNote").value="36";
  get("auditionNote").dispatchEvent(new Event("change"));
  const key=name=>[...get("auditionNotes").querySelectorAll("button")]
    .find(button=>button.getAttribute("aria-label").startsWith(name+" "));
  const press=button=>button.dispatchEvent(new KeyboardEvent("keydown",{key:"Enter",bubbles:true}));
  const lift=button=>button.dispatchEvent(new KeyboardEvent("keyup",{key:"Enter",bubbles:true}));
  const attacks=()=>sent.filter(bytes=>(bytes[0]&240)===144 && bytes[2]>0);
  const releases=()=>sent.filter(bytes=>(bytes[0]&240)===128);
  for (const cancellation of ["stop","lift"]) for (const completion of ["reject","resolve"]) {
    const label=cancellation+" / "+completion;
    let resolveOld,rejectOld;
    nextAcquisition=new Promise((resolve,reject)=>{ resolveOld=resolve; rejectOld=reject; });
    const beforeAcquisition=acquisitions;
    press(key("G3"));
    check(acquisitions===beforeAcquisition+1,label+": the old audition was not pending");
    if (cancellation==="stop") get("songStop").click(); else lift(key("G3"));
    await settle();
    get("songPlay").click(); await settle();
    press(key("C2")); await settle();
    check(workspace.snapshot.playing && attacks().some(bytes=>bytes[1]===36),
      label+": the replacement song and held note did not start");
    const expectedStops=stops,expectedReleases=releases().length;
    if (completion==="reject") rejectOld(Error("Obsolete audition acquisition failed"));
    else resolveOld(obsoleteOutput);
    await settle();
    check(stops===expectedStops && workspace.snapshot.playing,
      label+": a cancelled acquisition stopped the newer performance");
    check(releases().length===expectedReleases && !get("songStatus").textContent.includes("Obsolete"),
      label+": an obsolete result released current notes or replaced the current status");
    lift(key("C2"));
    check(releases().length===expectedReleases+1 && releases().at(-1)[1]===36,
      label+": an obsolete output replaced the current audition owner");
    get("songStop").click(); await settle();
    check(!workspace.snapshot.playing && attacks().length===releases().length,
      label+": final Stop retained song or audition notes");
  }
  for (const releaseEarly of [false,true]) {
    let resume, ready=false, played=0;
    const coldOutput={
      get audioState(){return ready ? "running" : "suspended";},
      resumeAudio(){return new Promise(resolve=>{resume=()=>{ready=true;resolve(true);};});},
      updateSource(){check(ready,"The repertoire pad played before the synth resumed");played++;},
      releaseSource(){},
    };
    nextAcquisition=Promise.resolve(coldOutput);
    const pad=get("songFingerBank").querySelector("button");
    press(pad);await settle();
    check(typeof resume==="function" && played===0,"The first pad did not wait for a cold synth");
    if(releaseEarly)lift(pad);
    resume();await settle();
    check(played===(releaseEarly?0:1),"A cold pad ignored the state of the held input after resume");
    lift(pad);
  }
  await output.close(); await obsoleteOutput.close();
  check(errors.length===0,"Browser error · "+errors.join(" · "));
}

test("cancelled note auditions cannot stop a newer song or replace its held-note output after late rejection or success",()=>{
  const {root, directory} = gestureFixture("tihulu-song-cancel-");
  try {
    const resources=path.join(__dirname,"../Resources/gesture-player");
    for (const name of fs.readdirSync(resources).filter(name=>/\.(?:m?js|css)$/.test(name)))
      fs.copyFileSync(path.join(resources,name),path.join(directory,name));
    const markup=fs.readFileSync(path.join(resources,"index.html"),"utf8")
      .replace('<script type="module" src="./player.mjs"></script>',"");
    const driver='import {createSongWorkspace} from "./song-workspace.mjs";'+
      'import {createGestureOutput} from "./output.mjs";'+
      '('+cancelledAudition+')(createSongWorkspace,createGestureOutput).then('+
      '()=>document.body.dataset.result="pass",e=>document.body.dataset.result=e.message);';
    const file=path.join(directory,"fixture.html");
    fs.writeFileSync(file,markup.replace("</body>",'<script type="module">'+driver+'</script></body>'));
    const binary=[process.env.CHROME_BIN,"/usr/bin/google-chrome","/usr/bin/chromium",
      "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"].find(value=>value && fs.existsSync(value));
    assert.ok(binary,"Chromium is required for song cancellation tests");
    const args=["--headless","--disable-gpu","--disable-dev-shm-usage","--no-first-run","--allow-file-access-from-files",
      "--autoplay-policy=no-user-gesture-required","--virtual-time-budget=5000",
      "--user-data-dir="+path.join(directory,"profile"),"--dump-dom",pathToFileURL(file).href];
    if (process.getuid?.()===0 || process.env.CHROME_NO_SANDBOX==="1") args.unshift("--no-sandbox");
    const dom=execFileSync(binary,args,{encoding:"utf8",stdio:["ignore","pipe","pipe"],timeout:20000});
    assert.equal(dom.match(/<body[^>]* data-result="([^"]+)"/)?.[1],"pass");
  } finally { fs.rmSync(root,{recursive:true,force:true}); }
});
