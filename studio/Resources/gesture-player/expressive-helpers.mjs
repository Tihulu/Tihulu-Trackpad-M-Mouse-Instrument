// The keyboard and finger-chord layouts retain their original axes when first opened.
export const defaultExpressiveControllers = Object.freeze({
  keyboard:Object.freeze(["modulation","filter","pitch","sustain"]),
  chord:Object.freeze(["expression","filter"])
});
export const expressiveControllerIDs = Object.freeze([
  "vibrato","pitch","expression","volume","sustain","portamento","filter","wah","modulation"
]);
const controllerIDs = expressiveControllerIDs;
const continuousIDs = controllerIDs.filter(id => id !== "sustain");
const clamp = value => Math.max(0, Math.min(1, value));

export function expressiveAxes(mode, controllers) {
  const height = mode === "chord" ? "expression" : "modulation";
  const other = height === "expression" ? "modulation" : "expression";
  if (controllers.includes(height)) return {height, distance:controllers.includes(other) ? other : null};
  return {height:controllers.includes(other) ? other : null, distance:null};
}

export const helperGestureLabels = Object.freeze({
  height:"Palm height", sideways:"Palm horizontal position", proximity:"Palm proximity",
  wrist:"Wrist rotation", aperture:"Thumb–index opening", indexPinch:"Thumb–index pinch",
  middlePinch:"Thumb–middle pinch", fist:"Fist", pinchSlide:"Pinch and slide sideways"
});
const axisProperties = Object.freeze({height:"expression",sideways:"x",proximity:"proximity",wrist:"filter",aperture:"aperture"});
const defaultGestures = Object.freeze({vibrato:"proximity",pitch:"pinchSlide",volume:"height",
  portamento:"aperture",filter:"wrist",wah:"sideways"});

export function helperGestureOptions(mode, id) {
  if (!Object.hasOwn(defaultExpressiveControllers,mode) || !controllerIDs.includes(id)) return [];
  return Object.keys(helperGestureLabels).filter(gesture =>
    (gesture !== "fist" || mode !== "chord") && (gesture !== "pinchSlide" || id === "pitch"));
}

export function defaultHelperGesture(mode, id, controllers=defaultExpressiveControllers[mode]) {
  if (id === "sustain") return mode === "chord" ? "middlePinch" : "fist";
  if (Object.hasOwn(defaultGestures,id)) return defaultGestures[id];
  const selected = controllers.includes(id) ? controllers : [...controllers,id];
  return expressiveAxes(mode,selected).height === id ? "height" : "proximity";
}

// Keep inactive overrides so an effect can be unchecked, then enabled again.
export function resolveHelperGestures(mode, controllers, gestures={}) {
  if (!Object.hasOwn(defaultExpressiveControllers,mode) || !Array.isArray(controllers) ||
      controllers.some(id => !controllerIDs.includes(id)) || !gestures ||
      ![Object.prototype,null].includes(Object.getPrototypeOf(gestures)) ||
      Object.entries(gestures).some(([id,gesture]) => !helperGestureOptions(mode,id).includes(gesture)))
    throw new RangeError("Choose a valid camera Helper gesture for this hand.");
  return Object.fromEntries(controllers.map(id => [id,Object.hasOwn(gestures,id) ? gestures[id] : defaultHelperGesture(mode,id,controllers)]));
}

export function createExpressiveHelpers({mode, sustainMode="hold", releasePolicy="return", sensitivity=1, smoothing=0,
  controllers=defaultExpressiveControllers[mode], gestures} = {}) {
  if (!Object.hasOwn(defaultExpressiveControllers,mode) || !["hold","latch"].includes(sustainMode) ||
      !["return","keep"].includes(releasePolicy) ||
      !Number.isFinite(sensitivity) || sensitivity < .25 || sensitivity > 4 ||
      !Number.isFinite(smoothing) || smoothing < 0 || smoothing > .95 ||
      !Array.isArray(controllers) || controllers.some(id => !controllerIDs.includes(id)) ||
      new Set(controllers).size !== controllers.length) throw Error("Choose valid expressive controls and pedal mode.");
  const bindings = resolveHelperGestures(mode,controllers,gestures);
  const continuous = Object.entries(bindings).filter(([id]) => id !== "sustain");
  const scaleAxis = value => sensitivity === 1 ? clamp(value) : clamp(.5+(value-.5)*sensitivity);
  let bendStart, lastIdentity, lastTrack, wasPedal, latch, armed, lastControls, lastTimestamp;
  function clear(controls) {
    bendStart=null; lastIdentity=null; lastTrack=null; wasPedal=false; latch=false; armed=false; lastControls=controls;
    lastTimestamp=null;
    return lastControls;
  }
  const reset = () => clear({});
  function lift() {
    const retained = releasePolicy === "keep"
      ? Object.fromEntries(continuousIDs.filter(id => Number.isFinite(lastControls[id])).map(id => [id,lastControls[id]])) : {};
    return clear(retained);
  }
  reset();
  function update(hand) {
    if (!hand) return lift();
    if ((lastIdentity && hand.identity && hand.identity !== lastIdentity) ||
        (lastTrack != null && hand.trackID != null && hand.trackID !== lastTrack)) reset();
    if (hand.missingUntil != null) {
      // A brief note gap can retain continuous values until the note mapper's deadline.
      lastControls={...lastControls};delete lastControls.sustain;
      latch=false; wasPedal=false; armed=false;
      lastTimestamp=null;
      return lastControls;
    }
    lastIdentity = hand.identity || lastIdentity;
    lastTrack = hand.trackID ?? lastTrack;
    if (!Number.isFinite(hand.expression) || !Number.isFinite(hand.filter)) return reset();
    const controls = {};
    const fist = hand.fist ?? hand.stableCount === 0;
    const switches = {
      fist:Boolean(fist), middlePinch:!fist && Boolean(hand.sustainPinched),
      indexPinch:!fist && Boolean(hand.pinched) && !(mode === "chord" && hand.sustainPinched)
    };
    const time = Number.isFinite(hand.timestamp) ? hand.timestamp : null;
    const elapsed = time != null && lastTimestamp != null && time >= lastTimestamp ? time-lastTimestamp : 1000/60;
    // The setting denotes the retained fraction after one 60 Hz frame.
    const blend = smoothing === 0 ? 1 : 1-Math.pow(smoothing,elapsed/(1000/60));
    for (const [id,gesture] of continuous) {
      let value;
      if (gesture === "pinchSlide") {
        if (!switches.indexPinch || !Number.isFinite(hand.x)) {
          bendStart=null;
          if (releasePolicy === "keep" && Number.isFinite(lastControls.pitch)) controls.pitch=lastControls.pitch;
          continue;
        }
        if (bendStart == null) bendStart = {x:hand.x, value:releasePolicy === "keep" ? lastControls.pitch ?? .5 : .5};
        const displacement = hand.x - bendStart.x;
        const magnitude = Math.max(0,Math.abs(displacement)-.016);
        value=clamp(bendStart.value + Math.sign(displacement)*magnitude*2.4*sensitivity);
      } else if (Object.hasOwn(switches,gesture)) {
        value=switches[gesture] ? 1 : id === "pitch" ? .5 : 0;
      } else {
        const raw=hand[axisProperties[gesture]];
        if (!Number.isFinite(raw)) continue;
        value=scaleAxis(raw);
      }
      if (id === "portamento" && gesture === "aperture" && fist) value=0;
      else if (smoothing > 0 && Number.isFinite(lastControls[id])) value=lastControls[id]+blend*(value-lastControls[id]);
      controls[id]=value;
    }
    if (bindings.sustain) {
      const gesture=bindings.sustain;
      let pedal=switches[gesture];
      let valid=true;
      let neutral=!pedal;
      if (pedal == null) {
        const raw=hand[axisProperties[gesture]];
        valid=Number.isFinite(raw);
        // Acquire above the upper threshold, release below the lower one. Ignore
        // jitter inside the interval and require an inactive observation to rearm.
        const level=valid ? scaleAxis(raw) : 0;
        pedal=valid && (wasPedal ? level > .45 : level >= .65);
        neutral=valid && level <= .45;
      }
      if (!valid || (mode === "chord" && fist)) {
        latch=false; armed=false; wasPedal=false;
      } else {
        if (hand.stableCount != null && neutral) armed=true;
        if (pedal && armed && !wasPedal) latch=!latch;
        wasPedal=pedal;
      }
      controls.sustain=Number(sustainMode === "latch" ? latch : pedal && armed);
    }
    lastTimestamp=time;
    lastControls=controls;
    return controls;
  }
  return {update,reset};
}

// Every selected effect has one hand owner, including two-Helper layouts. This
// keeps loss of one hand from resetting a controller still owned by the other.
export function createExpressiveHelperBank({assignments=[]} = {}) {
  if (!Array.isArray(assignments) || assignments.length > 2) throw Error("Choose at most two camera Helper hands.");
  const slots = new Set(), controllers = new Set();
  const entries = assignments.map(assignment => {
    if (!assignment || !Number.isInteger(assignment.slot) || assignment.slot < 0 || assignment.slot > 1 ||
        slots.has(assignment.slot) || !Array.isArray(assignment.controllers)) throw Error("Choose distinct camera Helper hands.");
    slots.add(assignment.slot);
    for (const id of assignment.controllers) {
      if (controllers.has(id)) throw Error("Assign each camera effect to only one hand.");
      controllers.add(id);
    }
    return {slot:assignment.slot, helper:createExpressiveHelpers(assignment)};
  });
  return {
    update(hands=[]) {
      if (!Array.isArray(hands)) throw Error("Camera Helper observations must be a hand list.");
      const merged = {};
      for (const {slot,helper} of entries) {
        const hand = hands.find(hand => hand.slot === slot);
        const controls = helper.update(hand);
        if (hand) hand.controls = controls;
        Object.assign(merged,controls);
      }
      return merged;
    },
    reset() {
      for (const {helper} of entries) helper.reset();
      return {};
    }
  };
}
