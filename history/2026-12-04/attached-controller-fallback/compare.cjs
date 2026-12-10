// Run with Node. Two control destinations, two owners and per-call admission/send failures.
// Values are CC1/CC74 levels with a zero neutral. Lower array index has priority.
const assert = require("node:assert/strict");
const states = [null, 24, 96];
const targets = [0, 1];
function simulate(initial, owner, desired, denyAt, failAt, rescan) {
  let held = initial.map(row => [...row]);
  let checks = 0, sets = 0;
  const wire = [];
  const allowed = () => ++checks !== denyAt;
  const winner = (snapshot, t) => snapshot[0][t] ?? snapshot[1][t];
  const changed = targets.filter(t => held[owner][t] !== desired[t]);
  function apply() {
    for (const t of changed) {
      if (!allowed()) return false;
      const next = held.map(row => [...row]);
      next[owner][t] = desired[t];
      const visit = rescan ? targets.filter(k => held[owner][k] !== next[owner][k]) : [t];
      if (rescan) sets++;
      for (const k of visit) {
        const previous = winner(held, k), value = winner(next, k);
        if (previous === value) continue;
        if (!allowed()) return false;
        wire.push([k, value ?? 0]);
        if (wire.length === failAt) return false;
      }
      held = next;
    }
    return allowed();
  }
  const ok = apply();
  return { outcome: {ok, held, wire, checks}, sets };
}
let cases = 0, avoided = 0;
for (const a of states) for (const b of states)
for (const c of states) for (const d of states)
for (const x of states) for (const y of states)
for (const owner of [0, 1]) for (let deny = 0; deny <= 5; deny++)
for (let fail = 0; fail <= 2; fail++) {
  const args = [[[a,b],[c,d]], owner, [x,y], deny, fail];
  const before = simulate(...args, true), after = simulate(...args, false);
  assert.deepEqual(before.outcome, after.outcome);
  cases++;
  avoided += before.sets;
}
console.log(JSON.stringify({ cases, avoided }));
