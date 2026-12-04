// All coordinates come from the same palm and mirror transform used on the stage.
export function createExpressiveHelpers({mode, sustainMode="hold"} = {}) {
  if (!["chord","keyboard"].includes(mode) || !["hold","latch"].includes(sustainMode))
    throw Error("Choose an expressive gesture and pedal mode.");
  let bendStart, lastIdentity, wasFist, latch, armed;
  function reset() {
    bendStart=null; lastIdentity=null; wasFist=false; latch=false; armed=false;
    return {};
  }
  reset();
  function update(hand) {
    if (!hand) return reset();
    if (lastIdentity && hand.identity && hand.identity !== lastIdentity) reset();
    lastIdentity = hand.identity || lastIdentity;
    const level = hand.expression;
    if (!Number.isFinite(level) || !Number.isFinite(hand.filter)) return reset();
    if (mode === "chord") return {expression:level, filter:hand.filter};
    const fist = hand.stableCount === 0;
    if (hand.stableCount != null && !fist) armed = true;
    if (fist && armed && !wasFist) latch = !latch;
    wasFist = fist;
    const controls = {modulation:level, filter:hand.filter,
      sustain: Number(sustainMode === "latch" ? latch : fist && armed)};
    if (hand.pinched && !fist) {
      if (bendStart == null) bendStart = hand.x;
      const displacement = hand.x - bendStart;
      const magnitude = Math.max(0, Math.abs(displacement) - .016);
      controls.pitch = .5 + Math.sign(displacement) * Math.min(.5, magnitude * 2.4);
    } else {
      bendStart = null;
    }
    return controls;
  }
  return {update,reset};
}
