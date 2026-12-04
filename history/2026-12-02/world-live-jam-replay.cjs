// Usage: node world-live-jam-replay.cjs path/to/Tihulu-World-Live.js
// Captures Scripter event submissions. Acoustic release tails and DAW timing
// require a receiving instrument and do not enter these assertions.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const expectedNotes = new Map(), activeNotes = new Map();
const counts = {inputs: 0, attacks: 0, releases: 0, controls: 0};
const controls = new Map();
class Event {
    send() {
        assert.ok(this.channel >= 2 && this.channel <= 16);
        if (this instanceof NoteOn && this.velocity > 0) {
            assert.equal(activeNotes.has(this.channel), false);
            assert.ok(Math.abs(this.pitch + this.detune / 100 - expectedNotes.get(this.channel)) < 1e-10);
            activeNotes.set(this.channel, this.pitch);
            counts.attacks++;
        } else if (this instanceof NoteOff || this instanceof NoteOn) {
            assert.equal(this.pitch, activeNotes.get(this.channel));
            activeNotes.delete(this.channel);
            counts.releases++;
        } else {
            controls.set(this.channel + "/" + (this instanceof PitchBend ? "bend" : this.number), this.value);
            counts.controls++;
        }
    }
}
class NoteOn extends Event {}
class NoteOff extends Event {}
class PitchBend extends Event {}
class ControlChange extends Event {}
const host = {NoteOn, NoteOff, PitchBend, ControlChange, Trace() {}};
vm.runInNewContext(fs.readFileSync(process.argv[2], "utf8"), host);
function send(Type, channel, fields) {
    counts.inputs++;
    host.HandleMIDI(Object.assign(new Type(), {channel}, fields));
}
function play(channel, note, bend) {
    expectedNotes.set(channel, note + 2 * bend / (bend >= 0 ? 8191 : 8192));
    send(PitchBend, channel, {value: bend});
    send(NoteOn, channel, {pitch: note, velocity: 97});
}
function master(Type, fields) {
    const before = counts.controls;
    for (let i = 0; i < 12; i++) send(Type, 1, fields);
    assert.equal(counts.controls - before, 15);
    for (let channel = 2; channel <= 16; channel++) {
        assert.equal(controls.get(channel + "/" + (Type === PitchBend ? "bend" : fields.number)), fields.value);
    }
}
for (let round = 0; round < 512; round++) {
    const notes = new Map();
    for (let ch = 2; ch <= 16; ch++) {
        const note = 48 + (round + ch) % 24;
        notes.set(ch, note);
        play(ch, note, [-2048, 1024, 3072][(round + ch) % 3]);
    }
    const left = activeNotes.get(2);
    master(ControlChange, {number: 64, value: 93});
    master(PitchBend, {value: 4096});
    master(ControlChange, {number: 1, value: 80});
    for (let ch = 3; ch <= 16; ch++) {
        const note = notes.get(ch);
        send(ch % 2 ? NoteOff : NoteOn, ch, {pitch: note, velocity: 0});
        play(ch, note, -3072);
    }
    assert.equal(activeNotes.get(2), left);
    master(ControlChange, {number: 64, value: 0});
    master(PitchBend, {value: 0});
    master(ControlChange, {number: 1, value: 0});
    for (const [channel, note] of notes) send(NoteOff, channel, {pitch: note, velocity: 0});
    assert.equal(activeNotes.size, 0);
    host.Reset();
}
assert.equal(counts.attacks, 512 * 29);
assert.equal(counts.releases, counts.attacks);
assert.equal(counts.controls, 512 * 6 * 15);
console.log(JSON.stringify({rounds: 512, members: 15, ...counts, heldAfterLastRelease: activeNotes.size}));

// All members deliberately share the same outgoing semitone. Different cent
// offsets and channel identities must survive out-of-order key releases.
const previous = {...counts};
let seed = 0x54494855;
function shuffle(channels) {
    for (let i = channels.length - 1; i > 0; i--) {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        const j = seed % (i + 1);
        [channels[i], channels[j]] = [channels[j], channels[i]];
    }
}
for (let round = 0; round < 256; round++) {
    const channels = Array.from({length: 15}, (_, n) => n + 2);
    for (const channel of channels) {
        play(channel, 60, (channel - 9) * 233);
        assert.equal(activeNotes.get(channel), 60);
    }
    master(ControlChange, {number: 64, value: round % 2 ? 63 : 95});
    master(PitchBend, {value: round % 2 ? -5100 : 4900});
    master(ControlChange, {number: 1, value: 77});
    shuffle(channels);
    const releaseCount = 1 + round % 14;
    for (const channel of channels.slice(0, releaseCount)) {
        const before = activeNotes.size;
        send(NoteOff, channel, {pitch: 59, velocity: 0});
        assert.equal(activeNotes.size, before);
        send(NoteOff, channel, {pitch: 60, velocity: 0});
        send(NoteOff, channel, {pitch: 60, velocity: 0});
        assert.equal(activeNotes.size, before - 1);
    }
    for (const channel of channels.slice(releaseCount)) assert.equal(activeNotes.get(channel), 60);
    host.Reset();
    assert.equal(activeNotes.size, 0);
    for (const channel of channels) {
        for (const control of ["64", "1", "bend"]) assert.equal(controls.get(channel + "/" + control), 0);
    }
    const afterReset = {...counts};
    host.Reset();
    assert.deepEqual(counts, afterReset);
}
const sharedPitch = Object.fromEntries(Object.keys(counts).map(key => [key, counts[key] - previous[key]]));
assert.equal(sharedPitch.attacks, 256 * 15);
assert.equal(sharedPitch.releases, sharedPitch.attacks);
assert.equal(sharedPitch.controls, 256 * 6 * 15);
console.log(JSON.stringify({scenario: "shared MIDI pitch", rounds: 256, ...sharedPitch, heldAfterReset: activeNotes.size}));
