// Compare staged snapshot arbitration with a one-target winner override.
const assert = require("node:assert/strict");
const levels = [undefined, 0, 64, 127];
const winner = values => values.find(v => v !== undefined);
function proposed(values, owner, replacement) {
  for (let i = 0; i < values.length; i++) {
    const value = i === owner ? replacement : values[i];
    if (value !== undefined) return value;
  }
}
let cases = 0;
for (let state = 0; state < 4 ** 5; state++) {
  const values = Array.from({length: 5}, (_, i) => levels[(state >> (2*i)) & 3]);
  for (let owner = 0; owner < 5; owner++) {
    for (const replacement of levels) {
      const staged = values.slice();
      staged[owner] = replacement;
      assert.equal(proposed(values, owner, replacement), winner(staged));
      cases++;
    }
  }
}
console.log(cases + " prospective winners matched");
