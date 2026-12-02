// Usage: node receiver-replay.cjs /path/to/Instrument-source-at-this-checkpoint
const assert = require("node:assert/strict");
const {readFileSync} = require("node:fs");
const {join} = require("node:path");
const vm = require("node:vm");
const root = process.argv[2] || ".";
const fixture = readFileSync(join(root, "studio/Tests/NoSpeakerMacTests/NativeKeyboardScaleReceiverTests.swift"), "utf8");
const trace = /#expect\(logicTrace\.snapshot\(\)\.map\(\\\.word\) == \[([^\]]+)\]/.exec(fixture);
assert.ok(trace, "Expected an exact World Logic receiver assertion in the native fixture");
const words = trace[1].match(/0x[\da-f]{8}/gi).map(Number);
assert.equal(words.length, 17);

const notes = [], controls = new Map(), held = new Map();
class Event {
    send() {
        assert.ok(this.channel >= 2 && this.channel <= 16);
        if (this instanceof NoteOn) {
            assert.equal(held.has(this.channel), false);
            held.set(this.channel, this.pitch);
            notes.push(["on", this.channel, this.pitch, this.velocity, this.detune]);
        } else if (this instanceof NoteOff) {
            assert.equal(held.get(this.channel), this.pitch);
            held.delete(this.channel);
            notes.push(["off", this.channel, this.pitch, Array.from(held.keys())]);
        } else {
            const lane = controls.get(this.channel) || [];
            lane.push([this instanceof PitchBend ? "bend" : this.number, this.value]);
            controls.set(this.channel, lane);
        }
    }
}
class NoteOn extends Event {}
class NoteOff extends Event {}
class PitchBend extends Event {}
class ControlChange extends Event {}
const warnings = [];
const scripter = {NoteOn, NoteOff, PitchBend, ControlChange, Trace(message) { warnings.push(message); }};
vm.runInNewContext(readFileSync(join(root, "studio/logic/Tihulu-World-Live.js"), "utf8"), scripter);
for (const word of words) {
    assert.equal(word >>> 24, 0x20);
    const channel = ((word >>> 16) & 15) + 1;
    const first = (word >>> 8) & 127, second = word & 127;
    let event;
    switch ((word >>> 20) & 15) {
    case 8: event = Object.assign(new NoteOff(), {pitch: first, velocity: second}); break;
    case 9: event = Object.assign(new NoteOn(), {pitch: first, velocity: second}); break;
    case 11: event = Object.assign(new ControlChange(), {number: first, value: second}); break;
    case 14: event = Object.assign(new PitchBend(), {value: first + 128 * second - 8192}); break;
    default: assert.fail("Unexpected event in the split-keyboard fixture");
    }
    scripter.HandleMIDI(Object.assign(event, {channel}));
}
assert.equal(notes.length, 4);
assert.deepEqual(notes[0].slice(0, 4), ["on", 2, 60, 99]);
assert.deepEqual(notes[1].slice(0, 4), ["on", 3, 64, 88]);
assert.ok(Math.abs(notes[0][4] - 25) < 0.01 && Math.abs(notes[1][4] + 25) < 0.01);
assert.deepEqual(notes.slice(2), [["off", 3, 64, [2]], ["off", 2, 60, []]]);
assert.equal(held.size, 0);
const expected = [["bend", 3072], ["bend", 4608], [1, 71], [64, 95], [64, 127],
                  ["bend", 3072], [64, 0], ["bend", 0], [1, 0]];
for (let channel = 2; channel <= 16; channel++) assert.deepEqual(controls.get(channel), expected);
scripter.Reset();
assert.equal(notes.length, 4);
for (const lane of controls.values()) assert.equal(lane.length, expected.length);
assert.deepEqual(warnings, []);
console.log(JSON.stringify({inputWords: words.length, noteOffsetsCents: notes.slice(0, 2).map(n => n[4]),
    controlDeliveries: controls.size * expected.length, remainingKeys: held.size}));
