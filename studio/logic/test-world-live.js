const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const output = [];
class Event { send() { output.push({ ...this, type: this.constructor.name }); } }
class NoteOn extends Event {}
class NoteOff extends Event {}
class PitchBend extends Event {}
class ControlChange extends Event {}
const host = { NoteOn, NoteOff, PitchBend, ControlChange };
vm.runInNewContext(fs.readFileSync(path.join(__dirname, "Tihulu-World-Live.js"), "utf8"), host);
function send(Type, channel, fields) {
    host.HandleMIDI(Object.assign(new Type(), { channel }, fields));
}
send(PitchBend, 2, { value: 8191 });
send(NoteOn, 2, { pitch: 60, velocity: 100 });
send(PitchBend, 3, { value: -2048 });
send(NoteOn, 3, { pitch: 62, velocity: 80 });
assert.equal(output.length, 2);
assert.equal(output[0].pitch + output[0].detune / 100, 62);
assert.equal(output[1].pitch + output[1].detune / 100, 61.5);
send(PitchBend, 2, { value: 0 });
send(NoteOff, 2, { pitch: 60, velocity: 45 });
assert.deepEqual(output[2], { channel: 2, pitch: 62, velocity: 45, type: "NoteOff" });
host.Reset();
assert.equal(output[3].channel, 3);
assert.equal(output[3].pitch, output[1].pitch);
send(NoteOn, 3, { pitch: 62, velocity: 100 });
assert.equal(output.length, 4);
console.log("World live adapter: independent tuning, release mapping and reset passed");

output.length = 0;
// Three concurrent keys, three distinct nonzero offsets. A subsequent
// tuning packet on a held channel cannot alter the first attack.
send(PitchBend, 2, { value: 1024 });
send(NoteOn, 2, { pitch: 60, velocity: 100 });
send(PitchBend, 3, { value: -1536 });
send(NoteOn, 3, { pitch: 64, velocity: 80 });
send(PitchBend, 4, { value: 3072 });
send(NoteOn, 4, { pitch: 67, velocity: 90 });
assert.equal(output.length, 3);
const attacks = output.slice();
for (const [i, bend] of [1024, -1536, 3072].entries()) {
    const expected = [60, 64, 67][i] + 2 * bend / (bend >= 0 ? 8191 : 8192);
    assert.ok(Math.abs(attacks[i].pitch + attacks[i].detune / 100 - expected) < 1e-10);
    assert.equal(attacks[i].channel, i + 2);
}
send(PitchBend, 2, { value: -4096 });
send(NoteOn, 2, { pitch: 65, velocity: 100 });
assert.deepEqual(output, attacks);
// Native pedal retains the exact pedal values including half-pedal values.
send(ControlChange, 1, { number: 64, value: 93 });
assert.equal(output.length, 18);
assert.deepEqual(output.slice(3).map(e => e.channel), Array.from({length: 15}, (_, i) => i + 2));
assert.ok(output.slice(3).every(e => e.number === 64 && e.value === 93 && e.type === "ControlChange"));
send(NoteOff, 2, { pitch: 60, velocity: 30 });
assert.equal(output[18].pitch, attacks[0].pitch);
assert.equal(output[18].channel, 2);
assert.equal(output[18].type, "NoteOff");
// No stale bend after release; repeated note must carry a fresh tuning packet.
send(NoteOn, 2, { pitch: 60, velocity: 100 });
assert.equal(output.length, 19);
send(PitchBend, 2, { value: -2048 });
send(NoteOn, 2, { pitch: 60, velocity: 100 });
assert.equal(output[19].pitch + output[19].detune / 100, 59.5);
send(ControlChange, 1, { number: 64, value: 31 });
assert.ok(output.slice(20, 35).every(e => e.number === 64 && e.value === 31));
send(ControlChange, 1, { number: 64, value: 0 });
assert.ok(output.slice(35, 50).every(e => e.number === 64 && e.value === 0));
assert.equal(output.length, 50);
// Reset must release only the adapter's held notes and pedal.
send(ControlChange, 1, { number: 64, value: 127 });
host.Reset();
assert.deepEqual(output.slice(65, 68).map(e => e.channel), [2,3,4]);
assert.ok(output.slice(65, 68).every(e => e.type === "NoteOff"));
assert.ok(output.slice(68).every(e => e.type === "ControlChange" && e.value === 0));
assert.equal(output.length, 83);
host.Reset();
assert.equal(output.length, 83);
console.log("World live adapter: three independent offsets, native pedal, repeated attacks and cleanup passed");
