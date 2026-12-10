const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const takes = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));
const receiver = fs.readFileSync(process.argv[3], "utf8");
const cents = {57: 25, 64: -37.5, 67: 70, 72: -40, 74: 35, 76: -20};
const controls = {
    first_neutral: ["bend:0", "cc1:0", "cc64:0"],
    helper: ["bend:8191", "cc1:64"],
    physical: ["bend:2048", "cc1:85", "cc64:93"],
    helper_pedal: ["cc64:127"],
    physical_lift: ["bend:8191", "cc1:64"],
    helper_lift: ["bend:0", "cc1:0", "cc64:0"]
};
let attacks = 0, releases = 0, controlMessages = 0, maxError = 0;
const inputs = [];
for (const take of takes) {
    inputs.push(take.channel);
    const active = new Map(), held = new Set(), perStage = new Map(), warnings = [];
    let stage = "", takeAttacks = 0, takeReleases = 0;
    class Event { send() {
        assert.ok(this.channel >= 2 && this.channel <= 16);
        if (this instanceof NoteOn) {
            const input = Number(stage.split("_")[1]);
            assert.ok(stage.startsWith("hold_") || stage.startsWith("play_"));
            const error = Math.abs((this.pitch - input) * 100 + this.detune - cents[input]);
            assert.ok(error < 0.025, `Unexpected cents for key ${input}: ${error}`);
            maxError = Math.max(maxError, error);
            assert.ok(!active.has(this.channel));
            active.set(this.channel, this.pitch);
            if (stage.startsWith("hold_")) held.add(this.channel);
            attacks++; takeAttacks++;
        } else if (this instanceof NoteOff) {
            assert.equal(active.get(this.channel), this.pitch);
            assert.equal(held.has(this.channel), stage === "release_held");
            active.delete(this.channel); held.delete(this.channel);
            releases++; takeReleases++;
        } else {
            assert.ok(Object.hasOwn(controls, stage), `Unexpected controller during ${stage}`);
            if (!perStage.has(stage)) perStage.set(stage, new Map());
            const byChannel = perStage.get(stage);
            if (!byChannel.has(this.channel)) byChannel.set(this.channel, []);
            byChannel.get(this.channel).push(this instanceof PitchBend ? "bend:" + this.value
                : "cc" + this.number + ":" + this.value);
            controlMessages++;
        }
    } }
    class NoteOn extends Event {}
    class NoteOff extends Event {}
    class PitchBend extends Event {}
    class ControlChange extends Event {}
    const host = {NoteOn, NoteOff, PitchBend, ControlChange, Trace: m => warnings.push(m)};
    vm.runInNewContext(receiver, host);
    for (const command of take.wire) {
        stage = command.stage;
        let event;
        if (command.kind === "note") {
            event = command.value ? new NoteOn() : new NoteOff();
            event.pitch = command.number; event.velocity = command.value;
        } else if (command.kind === "pitchBend") {
            event = new PitchBend(); event.value = command.value - 8192;
        } else {
            assert.ok(["controlChange", "sustain"].includes(command.kind));
            event = new ControlChange(); event.value = command.value;
            event.number = command.kind === "sustain" ? 64 : command.number;
        }
        event.channel = command.channel + 1;
        host.HandleMIDI(event);
    }
    stage = "reset";
    host.Reset(); host.Reset();
    assert.deepEqual(warnings, []);
    assert.equal(active.size, 0); assert.equal(held.size, 0);
    assert.equal(takeAttacks, 131); assert.equal(takeReleases, 131);
    for (const [phase, expected] of Object.entries(controls)) {
        const byChannel = perStage.get(phase);
        assert.equal(byChannel.size, 15);
        for (let channel = 2; channel <= 16; channel++)
            assert.deepEqual(byChannel.get(channel).sort(), [...expected].sort());
    }
}
assert.deepEqual(inputs, Array.from({length: 16}, (_, i) => i));
console.log(JSON.stringify({inputChannels: inputs.length, attacks, releases, controlMessages,
    maxCentsError: maxError, activeNotesAfterStop: 0, receiverWarnings: 0}));
