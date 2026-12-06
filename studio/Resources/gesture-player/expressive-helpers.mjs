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

export function createExpressiveHelpers({mode, sustainMode="hold", releasePolicy="return", sensitivity=1, smoothing=0,
  controllers=defaultExpressiveControllers[mode]} = {}) {
  if (!Object.hasOwn(defaultExpressiveControllers,mode) || !["hold","latch"].includes(sustainMode) ||
      !["return","keep"].includes(releasePolicy) ||
      !Number.isFinite(sensitivity) || sensitivity < .25 || sensitivity > 4 ||
      !Number.isFinite(smoothing) || smoothing < 0 || smoothing > .95 ||
      !Array.isArray(controllers) || controllers.some(id => !controllerIDs.includes(id)) ||
      new Set(controllers).size !== controllers.length) throw Error("Choose valid expressive controls and pedal mode.");
  const enabled = new Set(controllers), axes = expressiveAxes(mode, controllers);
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
    // Only the note mapper can grant a bounded gap to a previously sounding chord.
    if (hand.missingUntil != null) {
      // A missed observation never keeps a pedal latched. The authorized note gap
      // can retain its continuous controls until the mapper expires that note.
      lastControls={...lastControls};delete lastControls.sustain;
      latch=false; wasPedal=false; armed=false;
      lastTimestamp=null;
      return lastControls;
    }
    lastIdentity = hand.identity || lastIdentity;
    lastTrack = hand.trackID ?? lastTrack;
    if (!Number.isFinite(hand.expression) || !Number.isFinite(hand.filter)) return reset();
    const controls = {};
    if (axes.height) controls[axes.height] = hand.expression;
    if (axes.distance && Number.isFinite(hand.proximity)) controls[axes.distance] = hand.proximity;
    if (enabled.has("filter")) controls.filter = hand.filter;
    const fist = hand.fist ?? hand.stableCount === 0;
    // Effects can share a physical axis, but every selected output has its own
    // owner and release policy. Legacy modulation/expression axes stay intact.
    if (enabled.has("vibrato") && Number.isFinite(hand.proximity)) controls.vibrato = hand.proximity;
    if (enabled.has("volume")) controls.volume = hand.expression;
    if (enabled.has("wah") && Number.isFinite(hand.x)) controls.wah = hand.x;
    if (enabled.has("portamento") && Number.isFinite(hand.aperture)) controls.portamento = fist ? 0 : hand.aperture;
    const pedal = mode === "chord" ? Boolean(hand.sustainPinched) && !fist : fist;
    if (enabled.has("sustain")) {
      if (mode === "chord" && fist) {
        latch=false; armed=false; wasPedal=false;
      } else {
        if (hand.stableCount != null && !pedal) armed = true;
        if (pedal && armed && !wasPedal) latch = !latch;
        wasPedal = pedal;
      }
      controls.sustain = Number(sustainMode === "latch" ? latch : pedal && armed);
    }
    if (enabled.has("pitch") && hand.pinched && !fist && !(mode === "chord" && pedal) && Number.isFinite(hand.x)) {
      if (bendStart == null) bendStart = {x:hand.x, value:releasePolicy === "keep" ? lastControls.pitch ?? .5 : .5};
      const displacement = hand.x - bendStart.x;
      const magnitude = Math.max(0, Math.abs(displacement) - .016);
      controls.pitch = clamp(bendStart.value + Math.sign(displacement) * magnitude * 2.4 * sensitivity);
    } else {
      bendStart = null;
      if (enabled.has("pitch") && releasePolicy === "keep" && Number.isFinite(lastControls.pitch)) controls.pitch = lastControls.pitch;
    }
    const time = Number.isFinite(hand.timestamp) ? hand.timestamp : null;
    const elapsed = time != null && lastTimestamp != null && time >= lastTimestamp ? time-lastTimestamp : 1000/60;
    // The setting denotes the retained fraction after one 60 Hz frame. Using
    // elapsed time gives the same response on faster and slower camera feeds.
    const blend = smoothing === 0 ? 1 : 1-Math.pow(smoothing,elapsed/(1000/60));
    for (const id of continuousIDs) {
      if (!Number.isFinite(controls[id])) continue;
      let value = id === "pitch" || sensitivity === 1 ? controls[id] : clamp(.5+(controls[id]-.5)*sensitivity);
      if (id === "portamento" && fist) value=0;
      else if (smoothing > 0 && Number.isFinite(lastControls[id])) value=lastControls[id]+blend*(value-lastControls[id]);
      controls[id]=value;
    }
    lastTimestamp=time;
    lastControls = controls;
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
