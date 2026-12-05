import {getGestureLegend, layouts} from "./music.mjs";

import {defaultExpressiveControllers, expressiveAxes} from "./expressive-helpers.mjs";

export const effectNames = {
  modulation:"Vibrato · mod wheel CC1", expression:"Expression · CC11", filter:"Filter · CC74",
  pitch:"Pitch bend", sustain:"Sustain · CC64"
};
const shortNames = {modulation:"Vibrato", expression:"Expression", filter:"Filter", pitch:"Bend", sustain:"Sustain"};
export function effectGesture(mode, id, selected, latch) {
  const prospective = selected.includes(id) ? selected : [...selected, id];
  const {height, distance} = expressiveAxes(mode, prospective);
  if (id === height) return "Raise your palm";
  if (id === distance) return "Move your palm closer to the camera";
  if (id === "filter") return "Rotate your wrist";
  if (id === "pitch") return "Pinch, then slide sideways";
  return latch ? "Make a fist to toggle" : "Hold a fist";
}
function gestureSummary(mode, selected, latch) {
  return selected.map(id => effectGesture(mode,id,selected,latch) + " for " + shortNames[id].toLowerCase()).join(" · ");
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

const helpers = {modulation:"Modulation", filter:"Filter", sustain:"Sustain", expression:"Expression", pitch:"Pitch bend"};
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

function directions(role, config, roles, slot) {
  if (role === "note") return ["Melody", "Palm height picks a note. Pinch to play; open to release."];
  if (role === "chord") return ["Pinch chords", "Palm height picks a chord. Pinch to play; open to release."];
  if (role === "fingerChord") {
    return config.layout === "expressiveChords"
      ? ["Finger chords + Helpers", "1–5 play · fist releases. " + gestureSummary("chord", config.controllers ?? defaultExpressiveControllers.chord, false)]
      : ["Finger chords", "Show 1–5 fingers to play. Make a fist to release."];
  }
  if (role === "multiHelper") {
    const selected = config.controllers ?? defaultExpressiveControllers.keyboard;
    return ["Keyboard Helpers", selected.length ? gestureSummary("keyboard",selected,config.sustainLatch) : "Select a camera effect to play."];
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
        chip.setAttribute("aria-label",count+" "+(count === 1 ? "finger" : "fingers")+" · "+label);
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
        if (Number.isInteger(raw) && raw !== count) sub = raw === 0 ? "Fist seen" : raw + " seen · " + (data.fingers.find(f=>f.count===raw)?.label || "");
        else if (playing && config.layout === "expressiveChords") {
          const controls = hand.controls || hand;
          const values = effectReadout(controls,config.controllers ?? defaultExpressiveControllers.chord);
          if (values.length) sub += " · " + values.join(" · ");
        }
      } else if (role === "multiHelper") {
        const values = effectReadout(hand.controls,config.controllers ?? defaultExpressiveControllers.keyboard);
        line = values.slice(0,2).join(" · ");
        sub = values.slice(2).join(" · ");
      } else if (role === "helper") {
        const {key,name} = helperAt(config,roles,slot);
        line = name;
        sub = Number.isFinite(hand.value) ? percent(hand.value) + (key === "sustain" ? " · pedal height" : "") : "Ready";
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
