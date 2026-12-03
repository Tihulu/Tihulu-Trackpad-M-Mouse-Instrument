/* Run with Node and an exact checkout: node replay.cjs /path/to/studio/logic/Tihulu-World-Live.js */
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const output = [];
class Event { send() { output.push({ ...this, type: this.constructor.name }); } }
class NoteOn extends Event {}
class NoteOff extends Event {}
class ControlChange extends Event {}
class PitchBend extends Event {}
const host = { NoteOn, NoteOff, ControlChange, PitchBend, Trace() {} };
vm.runInNewContext(fs.readFileSync(process.argv[2], "utf8"), host);
function send(Type, channel, fields) {
  host.HandleMIDI(Object.assign(new Type(), { channel }, fields));
}
const orders = [[0,1,2], [0,2,1], [1,0,2], [1,2,0], [2,0,1], [2,1,0]];
const members = Array.from({length: 15}, (_, i) => i + 2);
const tuning = [-3072, 1024, 6144];
let cases = 0, on = 0, off = 0, resets = 0;
for (let start = 0; start < members.length; start++) {
  for (const order of orders) {
    for (let manual = 0; manual <= 3; manual++) {
      output.length = 0;
      const voices = [0, 1, 2].map(i => members[(start + i) % members.length]);
      for (const [i, channel] of voices.entries()) {
        send(PitchBend, channel, {value: tuning[i]});
        send(NoteOn, channel, {pitch: 60, velocity: 80 + i});
      }
      const attacks = output.slice();
      assert.equal(attacks.length, 3);
      for (const [i, event] of attacks.entries()) {
        assert.equal(event.type, "NoteOn");
        assert.equal(event.channel, voices[i]);
        const target = 60 + 2 * tuning[i] / (tuning[i] < 0 ? 8192 : 8191);
        assert.ok(Math.abs(event.pitch + event.detune / 100 - target) < 1e-10);
      }
      const controls = [[PitchBend, {value: -1873}], [ControlChange, {number: 1, value: 83}],
                        [ControlChange, {number: 64, value: 96}]];
      for (const [Type, fields] of controls) {
        const before = output.length;
        send(Type, 1, fields);
        send(Type, 1, fields);
        assert.deepEqual(output.slice(before), members.map(channel => ({channel, ...fields, type: Type.name})));
      }
      for (const channel of voices) send(PitchBend, channel, {value: -8192});
      const beforeRelease = output.length;
      for (const i of order.slice(0, manual)) send(NoteOff, voices[i], {pitch: 60, velocity: 32});
      assert.deepEqual(output.slice(beforeRelease).map(e => [e.type, e.channel, e.pitch]),
        order.slice(0, manual).map(i => ["NoteOff", voices[i], attacks[i].pitch]));
      const beforeReset = output.length;
      host.Reset();
      const cleanup = output.slice(beforeReset);
      const expected = order.slice(manual).map(i => [voices[i], attacks[i].pitch]).sort((a,b) => a[0]-b[0]);
      assert.deepEqual(cleanup.filter(e => e.type === "NoteOff").map(e => [e.channel,e.pitch]), expected);
      for (const [Type, fields] of controls) {
        const neutral = cleanup.filter(e => e.type === Type.name && e.number === fields.number);
        assert.deepEqual(neutral, members.map(channel => ({channel, ...fields, value: 0, type: Type.name})));
      }
      assert.equal(cleanup.length, expected.length + controls.length * members.length);
      const count = output.length;
      host.Reset();
      for (const channel of voices) send(NoteOff, channel, {pitch: 60, velocity: 0});
      assert.equal(output.length, count);
      on += attacks.length; off += manual + expected.length; resets += expected.length; cases++;
    }
  }
}
console.log(JSON.stringify({cases, on, off, releasedByReset: resets}));
