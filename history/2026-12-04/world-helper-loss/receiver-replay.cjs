// Replay the shipped World Logic adapter in Node's VM with MIDI event stubs.
// Run: node receiver-replay.cjs /path/to/studio/logic/Tihulu-World-Live.js
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const output = [];
class Event {
  send() { output.push({ ...this, type: this.constructor.name }); }
}
class NoteOn extends Event {}
class NoteOff extends Event {}
class PitchBend extends Event {}
class ControlChange extends Event {}
const host = { NoteOn, NoteOff, PitchBend, ControlChange, Trace() {} };
vm.runInNewContext(fs.readFileSync(process.argv[2], "utf8"), host);
function send(Type, channel, fields) {
  host.HandleMIDI(Object.assign(new Type(), { channel }, fields));
}
const members = Array.from({ length: 15 }, (_, i) => i + 2);
let broadcasts = 0;
function expectFanout(Type, fields) {
  output.length = 0;
  send(Type, 1, fields);
  assert.deepEqual(output, members.map(channel => ({ channel, ...fields, type: Type.name })));
  broadcasts++;
}
const keys = [60, 64, 67];
const bends = [1024, -1536, 2867];
for (const [i, pitch] of keys.entries()) {
  send(PitchBend, i + 2, { value: bends[i] });
  send(NoteOn, i + 2, { pitch, velocity: 100 });
}
assert.equal(output.length, 3);
const attacks = output.slice();
for (const [i, note] of attacks.entries()) {
  assert.equal(note.channel, i + 2);
  assert.equal(note.type, "NoteOn");
  const cents = (note.pitch - keys[i]) * 100 + note.detune;
  assert.ok(Math.abs(cents - 200 * bends[i] / (bends[i] < 0 ? 8192 : 8191)) < 1e-8);
}
expectFanout(ControlChange, { number: 64, value: 100 });
output.length = 0;
for (const [i, pitch] of keys.entries()) send(NoteOff, i + 2, { pitch, velocity: 0 });
assert.deepEqual(output, attacks.map(n => ({ channel: n.channel, pitch: n.pitch, velocity: 0, type: "NoteOff" })));
expectFanout(PitchBend, { value: 11000 - 8192 });
expectFanout(ControlChange, { number: 1, value: 88 });
output.length = 0;
for (let i = 0; i < 64; i++) {
  send(PitchBend, 1, { value: 11000 - 8192 });
  send(ControlChange, 1, { number: 1, value: 88 });
}
assert.equal(output.length, 0);
expectFanout(PitchBend, { value: 10000 - 8192 });
expectFanout(ControlChange, { number: 1, value: 92 });
expectFanout(ControlChange, { number: 64, value: 0 });
console.log(`PASS: ${attacks.length} tuned attacks and matching releases, ${broadcasts} distinct master changes broadcast to ${members.length} members each, 128 repeated master inputs produced zero extra events.`);
