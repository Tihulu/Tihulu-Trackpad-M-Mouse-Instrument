// The keyboard and finger-chord layouts retain their original axes when first opened.
export const defaultExpressiveControllers = Object.freeze({
  keyboard:Object.freeze(["modulation","filter","pitch","sustain"]),
  chord:Object.freeze(["expression","filter"])
});

export function expressiveAxes(mode, controllers) {
  const height = mode === "chord" ? "expression" : "modulation";
  const other = height === "expression" ? "modulation" : "expression";
  if (controllers.includes(height)) return {height, distance:controllers.includes(other) ? other : null};
  return {height:controllers.includes(other) ? other : null, distance:null};
}

export function createExpressiveHelpers({mode, sustainMode="hold", controllers=defaultExpressiveControllers[mode]} = {}) {
  if (!Object.hasOwn(defaultExpressiveControllers,mode) || !["hold","latch"].includes(sustainMode) ||
      !Array.isArray(controllers) || controllers.some(id => !["modulation","expression","filter","pitch","sustain"].includes(id)) ||
      new Set(controllers).size !== controllers.length) throw Error("Choose valid expressive controls and pedal mode.");
  const enabled = new Set(controllers), axes = expressiveAxes(mode, controllers);
  let bendStart, lastIdentity, wasFist, latch, armed, lastControls;
  function reset() {
    bendStart=null; lastIdentity=null; wasFist=false; latch=false; armed=false; lastControls={};
    return lastControls;
  }
  reset();
  function update(hand) {
    if (!hand) return reset();
    if (lastIdentity && hand.identity && hand.identity !== lastIdentity) reset();
    // Only the note mapper can grant a bounded gap to a previously sounding chord.
    if (hand.missingUntil != null) return lastControls;
    lastIdentity = hand.identity || lastIdentity;
    if (!Number.isFinite(hand.expression) || !Number.isFinite(hand.filter)) return reset();
    const controls = {};
    if (axes.height) controls[axes.height] = hand.expression;
    if (axes.distance && Number.isFinite(hand.proximity)) controls[axes.distance] = hand.proximity;
    if (enabled.has("filter")) controls.filter = hand.filter;
    const fist = hand.stableCount === 0;
    if (enabled.has("sustain")) {
      if (hand.stableCount != null && !fist) armed = true;
      if (fist && armed && !wasFist) latch = !latch;
      wasFist = fist;
      controls.sustain = Number(sustainMode === "latch" ? latch : fist && armed);
    }
    if (enabled.has("pitch") && hand.pinched && !fist && Number.isFinite(hand.x)) {
      if (bendStart == null) bendStart = hand.x;
      const displacement = hand.x - bendStart;
      const magnitude = Math.max(0, Math.abs(displacement) - .016);
      controls.pitch = .5 + Math.sign(displacement) * Math.min(.5, magnitude * 2.4);
    } else bendStart = null;
    lastControls = controls;
    return controls;
  }
  return {update,reset};
}
