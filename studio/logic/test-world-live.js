const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const output = [];
class Event { send() { output.push({ ...this, type: this.constructor.name }); } }
class NoteOn extends Event {}
class NoteOff extends Event {}
class PitchBend extends Event {}
const host = { NoteOn, NoteOff, PitchBend };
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
