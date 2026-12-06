import {getGestureLegend, layouts} from "./music.58f8dcaf601ce78cf9329e815e0c904b6899e422.mjs";

import {defaultExpressiveControllers, defaultHelperGesture} from "./expressive-helpers.58f8dcaf601ce78cf9329e815e0c904b6899e422.mjs";

export const effectNames = {
  vibrato:"Vibrato · CC76/77", pitch:"Pitch bend", expression:"Expression · CC11", volume:"Volume · CC7",
  sustain:"Sustain · CC64", portamento:"Portamento · CC5/65", filter:"Filter · CC74", wah:"Wah · CC4",
  modulation:"Modulation · CC1"
};
const shortNames = {vibrato:"Vibrato",pitch:"Bend",expression:"Expression",volume:"Volume",sustain:"Sustain",
  portamento:"Portamento",filter:"Filter",wah:"Wah",modulation:"Modulation"};
const movementDirections = {
  height:"Raise your palm", sideways:"Move your palm sideways", proximity:"Move your palm closer to the camera",
  wrist:"Rotate your wrist", aperture:"Open thumb + index farther apart",
  pinchSlide:"Pinch thumb + index, then slide sideways", indexPinch:"Hold thumb + index finger together",
  middlePinch:"Hold thumb + middle finger together", fist:"Hold a fist"
};
const switchToggles = {
  indexPinch:"Pinch thumb + index finger to toggle", middlePinch:"Pinch thumb + middle finger to toggle",
  fist:"Make a fist to toggle"
};
export function effectGesture(mode, id, selected, latch, gestures = {}) {
  const movement = gestures[id] ?? defaultHelperGesture(mode,id,selected);
  const direction = movementDirections[movement];
  if (id === "sustain") {
    if (switchToggles[movement]) return latch ? switchToggles[movement] : direction;
    return direction + (latch ? " to 65% to toggle sustain. Return below 45% to rearm"
      : " to 65% to hold sustain. Return below 45% to release");
  }
  if (id === "portamento" && movement === "aperture") return direction + " · fist turns glide off";
  if (id === "pitch" && switchToggles[movement]) return direction + " to bend up. Release to center";
  return direction;
}
function gestureSummary({mode,controllers,sustainMode,gestures}) {
  return controllers.map(id => effectGesture(mode,id,controllers,sustainMode === "latch",gestures)
    + " for " + shortNames[id].toLowerCase()).join(" · ");
}
export function effectReadout(controls, selected) {
  return selected.map(id => {
    const value = controls?.[id];
    if (id === "pitch") return "Bend " + (Number.isFinite(value) ? Math.round((value-.5)*200) + "%" : "center");
    if (id === "sustain") return "Sustain " + (value ? "on" : "off");
    const name = id === "expression" ? "Expr" : shortNames[id];
    return name + " " + (Number.isFinite(value) ? percent(value) : "—");
  });
}

const helpers = {...shortNames,pitch:"Pitch bend"};
const bounded = value => Math.max(0, Math.min(1, value));
const percent = value => Math.round(bounded(value) * 100) + "%";

export function containedImage(width, height, videoWidth, videoHeight) {
  if (!width || !height) return {x:0,y:0,width:0,height:0};
  const ratio = videoWidth > 0 && videoHeight > 0 ? videoWidth / videoHeight : 4/3;
  const w = Math.min(width, height * ratio);
  const h = w / ratio;
  return {x:(width-w)/2, y:(height-h)/2, width:w, height:h};
}

function helperAt(config, roles, slot) {
  const preceding = roles.slice(0,slot).filter(role => role === "helper").length;
  const key = preceding ? config.helperB : config.helperA;
  return {key, name: helpers[key] || "Modulation"};
}

function effectsAt(config, role, slot) {
  const assigned = config.helperAssignments?.find(assignment => assignment.slot === slot);
  if (assigned) return assigned;
  if (role === "multiHelper") return {mode:"keyboard",controllers:config.controllers ?? defaultExpressiveControllers.keyboard,
    sustainMode:config.sustainLatch ? "latch" : "hold"};
  if (role === "fingerChord" && (config.layout === "expressiveChords" ||
      (config.layout === "fingerChordMelody" && config.controllers?.length))) return {
    mode:"chord",controllers:config.controllers ?? defaultExpressiveControllers.chord,
    sustainMode:config.sustainLatch ? "latch" : "hold"};
  return null;
}

function directions(role, config, roles, slot) {
  const effects = effectsAt(config,role,slot);
  if (role === "note") return ["Melody", "Palm height picks a note. Pinch to play; open to release."];
  if (role === "chord") return ["Pinch chords", "Palm height picks a chord. Pinch to play; open to release."];
  if (role === "fingerChord") {
    return effects
      ? ["Finger chords + Helpers", "1–5 play · fist releases. " + gestureSummary(effects)]
      : ["Finger chords", "Show 1–5 fingers to play. Make a fist to release."];
  }
  if (effects) {
    return ["Helpers", effects.controllers.length
      ? gestureSummary(effects) : "Select a camera effect to play."];
  }
  return [helperAt(config,roles,slot).name, "Raise or lower your palm while playing."];
}

function element(tag, className, label) {
  const node = document.createElement(tag);
  node.className = className;
  if (label) node.textContent = label;
  return node;
}

function putText(el, text) {
  if (el.textContent !== text) el.textContent = text;
}

export function createStageLegend(ui) {
  const viewport = ui.cameraViewport;
  let config, signature, data, roles = [], fieldHeight = 0;
  let columns = [], pointers = [], chips = [];

  function labelDensity() {
    for (const column of columns) {
      const bands = column.bands;
      if (!bands?.length) continue;
      const interval = Math.max(1, Math.ceil(14 * (bands.length-1) / Math.max(fieldHeight * .70, 1)));
      for (let i=0; i<bands.length; i++) {
        bands[i].classList.toggle("quietLabel", i % interval !== 0 && i !== bands.length-1);
      }
    }
  }

  function fit() {
    const rect = containedImage(viewport.clientWidth,viewport.clientHeight,ui.video.videoWidth,ui.video.videoHeight);
    Object.assign(ui.guideField.style,{
      left:rect.x+"px", top:rect.y+"px", width:rect.width+"px", height:rect.height+"px"
    });
    fieldHeight = rect.height;
    labelDensity();
  }
  if (typeof ResizeObserver === "function") {
    const observer = new ResizeObserver(fit);
    observer.observe(viewport);
  } else window.addEventListener("resize",fit);
  ui.video.addEventListener("resize",fit);
  ui.video.addEventListener("loadedmetadata",fit);

  function configure(next) {
    const key = JSON.stringify(next);
    if (key === signature) return;
    config = next;
    signature = key;
    data = getGestureLegend(config);
    roles = [...layouts[config.layout].roles];
    if (config.swap) roles.reverse();
    ui.guideLanes.replaceChildren();
    ui.guideHints.replaceChildren();
    ui.guidePointers.replaceChildren();
    ui.fingerLegend.replaceChildren();
    columns = []; pointers = []; chips = [];
    ui.guideHints.dataset.count = roles.length;
    ui.guideLanes.dataset.count = roles.length;
    for (const [slot, role] of roles.entries()) {
      const [name,instruction] = directions(role,config,roles,slot);
      const hint = element("div","guideHint");
      const side = roles.length > 1 ? (slot === 0 ? "Start left · " : "Start right · ") : "";
      hint.append(element("strong","guideTitle",side+name),element("span","guideInstruction",instruction));
      ui.guideHints.append(hint);

      const column = element("div","guideColumn");
      const bands = [];
      if (role === "note" || role === "chord") {
        for (const lane of data.lanes) {
          const band = element("div","pitchBand");
          band.style.top = lane.minY * 100 + "%";
          band.style.height = (lane.maxY - lane.minY) * 100 + "%";
          band.dataset.degree = lane.degree;
          const label = element("span","pitchName",role === "chord" ? lane.chordLabel : lane.label);
          label.style.top = (lane.y - lane.minY) / (lane.maxY - lane.minY) * 100 + "%";
          band.append(label); column.append(band); bands.push(band);
        }
      }
      ui.guideLanes.append(column); columns.push({bands,current:null});
      const pointer = element("div","palmPointer");
      pointer.hidden = true;
      const readout = element("div","palmReadout");
      const title = element("strong","palmTitle"), detail = element("span","palmDetail");
      readout.append(title,detail);
      pointer.append(element("i","palmDot"),readout);
      ui.guidePointers.append(pointer);
      pointers.push({pointer,title,detail});
    }
    const hasFingers = roles.includes("fingerChord");
    ui.fingerLegend.hidden = !hasFingers;
    if (hasFingers) {
      for (const {count,label,pitches} of data.fingers) {
        const chip = element("li","fingerChip");
        chip.append(element("span","fingerCount",String(count)),element("strong","fingerChord",label));
        chip.classList.toggle("unavailable", !pitches.length);
        const edit=element("button","editFinger");
        edit.type="button";
        edit.disabled=Boolean(ui.editChordBank?.disabled);
        edit.dataset.finger=String(count);
        edit.setAttribute("aria-label","Edit "+count+" "+(count===1?"finger":"fingers")+" · "+label);
        chip.append(edit);
        ui.fingerLegend.append(chip); chips.push(chip);
      }
    }
    fit();
    render({hands:[]});
  }

  function render(frame, options = {}) {
    if (!config) return;
    const hands = frame?.hands || [];
    const waiting = Number(options.waiting ?? frame?.waiting) > 0;
    const finger = hands.find(hand => hand.role === "fingerChord" && Number.isFinite(hand.x));
    for (const [i,chip] of chips.entries()) {
      const count = data.fingers[i].count;
      const state = finger?.stableCount === count && finger.pitches?.length ? (waiting ? "requested" : "playing") : finger?.count === count ? "preview" : "";
      if (chip.dataset.state !== state) chip.dataset.state = state;
    }
    for (const [slot,role] of roles.entries()) {
      // A delayed detection may contain landmarks for the skeleton alone. It cannot light a note.
      const hand = hands.find(h => h.slot === slot && h.role === role && Number.isFinite(h.x) && Number.isFinite(h.y));
      const {pointer,title,detail} = pointers[slot];
      pointer.hidden = !hand;
      const column = columns[slot];
      const current = hand && column.bands.length ? column.bands[hand.degree] : null;
      if (column.current !== current) {
        if (column.current) delete column.current.dataset.state;
        column.current = current;
      }
      if (!hand) continue;
      const playing = Boolean(hand.pitches?.length);
      const state = playing ? (waiting ? "requested" : "playing") : "preview";
      if (current && current.dataset.state !== state) current.dataset.state = state;
      if (pointer.dataset.state !== state) pointer.dataset.state = state;
      pointer.style.left = bounded(hand.x)*100+"%";
      pointer.style.top = (1-bounded(hand.y))*100+"%";
      pointer.classList.toggle("towardLeft", hand.x > .5);
      pointer.classList.toggle("upward", hand.y < .32);
      let line, sub;
      if (role === "fingerChord") {
        const count = hand.stableCount, raw = hand.count;
        line = playing ? count + (count === 1 ? " finger · " : " fingers · ") + hand.chordLabel :
          count === 0 && raw === 0 ? "Fist · released" : "Hold the shape";
        sub = playing ? (waiting ? "MIDI allocation pending" : "Playing") : "";
        const selected = data.fingers[count - 1];
        if (selected && raw === count && !selected.pitches.length) {
          line = count + (count === 1 ? " finger · " : " fingers · ") + selected.label;
          sub = "Choose another finger assignment.";
        }
        if (hand.chordFrozen) sub = "Chord held for effect gesture";
        else if (Number.isInteger(raw) && raw !== count) sub = raw === 0 ? "Fist seen" : raw + " seen · " + (data.fingers.find(f=>f.count===raw)?.label || "");
        const effects = effectsAt(config,role,slot);
        if (playing && effects) {
          const controls = hand.controls || hand;
          const values = effectReadout(controls,effects.controllers);
          if (values.length) sub += " · " + values.join(" · ");
        }
      } else if (role === "multiHelper" || role === "helper") {
        const effects = effectsAt(config,role,slot);
        if (effects) {
          const values = effectReadout(hand.controls,effects.controllers);
          line = values.slice(0,2).join(" · ") || "Helpers";
          sub = values.slice(2).join(" · ") || (values.length ? "" : "No effects selected");
        } else {
          const {key,name} = helperAt(config,roles,slot);
          line = name;
          sub = Number.isFinite(hand.value) ? percent(hand.value) + (key === "sustain" ? " · pedal height" : "") : "Ready";
        }
      } else {
        const lane = data.lanes[hand.degree];
        line = role === "note" ? hand.pitchLabel || lane?.label : hand.chordLabel || lane?.chordLabel;
        sub = playing ? (waiting ? "MIDI allocation pending" : "Playing") : hand.armed ? "Ready · pinch to play" : "Open hand to arm";
      }
      putText(title,line || "Hand detected");
      putText(detail,sub || "");
    }
  }
  return {configure,render};
}
