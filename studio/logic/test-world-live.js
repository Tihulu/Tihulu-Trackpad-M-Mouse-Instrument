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
const traces = [];
const host = { NoteOn, NoteOff, PitchBend, ControlChange, Trace: message => traces.push(message) };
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

// Wrong input channel, missing tuning and malformed bend must not produce
// a silent 12-TET fallback or an unbounded stream of log messages.
output.length = 0;
traces.length = 0;
for (let i = 0; i < 50; i++) send(NoteOn, 1, { pitch: 60, velocity: 100 });
assert.equal(traces.length, 1);
assert.ok(traces[0].includes("channel 1"));
for (let i = 0; i < 50; i++) send(NoteOn, 2, { pitch: 60, velocity: 100 });
assert.equal(traces.length, 2);
assert.ok(traces[1].includes("Missing tuning bend"));
send(PitchBend, 3, { value: 1024 });
send(PitchBend, 3, { value: NaN });
send(NoteOn, 3, { pitch: 60, velocity: 100 });
assert.equal(output.length, 0);
assert.ok(traces.some(t => t.includes("Invalid tuning bend")));
host.ParameterChanged(0, 1);
send(PitchBend, 3, { value: 1024 });
send(NoteOn, 3, { pitch: 60, velocity: 100 });
assert.ok(traces.some(t => t.includes("note ch 3") && t.includes("cents")));
send(NoteOff, 3, { pitch: 61, velocity: 0 });
assert.ok(traces.some(t => t.includes("does not match")));
assert.equal(output.length, 1);
send(NoteOff, 3, { pitch: 60, velocity: 0 });
for (let i = 0; i < 50; i++) send(PitchBend, 4, { value: i });
assert.ok(traces.some(t => t.includes("trace limit reached")));
const traceCount = traces.length;
send(PitchBend, 4, { value: 200 });
assert.equal(traces.length, traceCount);
host.ParameterChanged(0, 0);
host.Reset();
console.log("World live adapter: wrong routing, missing tuning, invalid bends and bounded diagnostics passed");

// Master performance wheel is independent from member-note detune.
// A real receiver must still be auditioned for pitch stability.
output.length = 0;
for (const [channel, bend, pitch] of [[2,1024,60],[3,-1536,64],[4,3072,67]]) {
    send(PitchBend, channel, { value: bend });
    send(NoteOn, channel, { pitch, velocity: 100 });
}
const tuned = output.slice();
send(PitchBend, 1, { value: 4096 });
assert.equal(output.length, 18);
assert.ok(output.slice(3).every(e => e.type === "PitchBend" && e.value === 4096));
assert.deepEqual(output.slice(3).map(e => e.channel), Array.from({length: 15}, (_, i) => i + 2));
send(ControlChange, 1, { number: 4, value: 55 });
assert.ok(output.slice(18,33).every(e => e.type === "ControlChange" && e.number === 4 && e.value === 55));
send(PitchBend, 1, { value: 0 });
assert.ok(output.slice(33,48).every(e => e.type === "PitchBend" && e.value === 0));
assert.deepEqual(output.slice(0,3), tuned);
send(ControlChange, 1, { number: 101, value: 0 });
send(ControlChange, 3, { number: 4, value: 70 });
assert.equal(output.length, 48);
send(NoteOff, 2, { pitch: 60, velocity: 0 });
assert.equal(output[48].pitch, tuned[0].pitch);
send(PitchBend, 2, { value: -2048 });
send(NoteOn, 2, { pitch: 60, velocity: 100 });
assert.equal(output[49].pitch + output[49].detune / 100, 59.5);
send(PitchBend, 1, { value: -2048 });
host.Reset();
assert.ok(output.slice(-30,-15).every(e => e.type === "PitchBend" && e.value === 0));
assert.ok(output.slice(-15).every(e => e.type === "ControlChange" && e.number === 4 && e.value === 0));
console.log("World live adapter: isolated master performance wheel and CC reset passed");

// Keep a left-hand note physically down while the right hand changes notes
// many times and reuses member channels. No pitch, reattack or release may
// be sent to the held member until that key actually lifts.
output.length = 0;
send(PitchBend, 2, { value: 1024 });
send(NoteOn, 2, { pitch: 57, velocity: 100 });
const leftAttack = { ...output[0] };
for (let i = 0; i < 128; i++) {
    const member = 3 + i % 14;
    const pitch = 72 + i % 12;
    const bend = [-1536, 2048, -1024, 3072][i % 4];
    send(PitchBend, member, { value: bend });
    send(NoteOn, member, { pitch, velocity: 90 });
    const attack = output[output.length - 1];
    const expected = pitch + 2 * bend / (bend >= 0 ? 8191 : 8192);
    assert.ok(Math.abs(attack.pitch + attack.detune / 100 - expected) < 1e-10);
    send(NoteOff, member, { pitch, velocity: 0 });
}
assert.equal(output.length, 257);
assert.deepEqual(output.filter(e => e.channel === 2), [leftAttack]);
assert.ok(output.every(e => e.type === "NoteOn" || e.type === "NoteOff"));
send(NoteOff, 2, { pitch: 57, velocity: 0 });
assert.deepEqual(output[257], {channel: 2, pitch: leftAttack.pitch, velocity: 0, type: "NoteOff"});
console.log("World live adapter: held left-hand pitch and right-hand channel reuse passed");

// A receiver or saved instrument can start with old wheel, pedal or gain
// values. An explicitly received neutral must reach every member once.
host.Reset();
output.length = 0;
const members = Array.from({ length: 15 }, (_, i) => i + 2);
const neutralControls = [
    [PitchBend, { value: 0 }],
    [ControlChange, { number: 64, value: 0 }],
    ...[1, 4, 7, 11, 74].map(number => [
        ControlChange, { number, value: number === 7 || number === 11 ? 127 : 0 }
    ])
];
for (let session = 0; session < 2; session++) {
    for (const [Type, fields] of neutralControls) {
        const before = output.length;
        send(Type, 1, fields);
        assert.deepEqual(output.slice(before), members.map(channel => ({
            channel, ...fields, type: Type.name
        })));
        send(Type, 1, fields);
        assert.equal(output.length, before + members.length);
    }
    const beforeReset = output.length;
    host.Reset();
    host.Reset();
    assert.equal(output.length, beforeReset);
}
console.log("World live adapter: first explicit expression, bend and pedal recover every member once per session");

output.length = 0;
const probe = { NoteOn, NoteOff, PitchBend, ControlChange };
vm.runInNewContext(fs.readFileSync(path.join(__dirname, "Tihulu-World-HeldPitch-Probe.js"), "utf8"), probe);
function probeEvent(Type, channel, fields) {
    probe.HandleMIDI(Object.assign(new Type(), { channel }, fields));
}
probeEvent(NoteOn, 1, { pitch: 57, velocity: 90 });
for (let i = 0; i < 30; i++) {
    const pitch = 72 + i % 3;
    probeEvent(NoteOn, 1, { pitch, velocity: 90 });
    probeEvent(NoteOff, 1, { pitch, velocity: 0 });
}
probeEvent(PitchBend, 1, { value: 4096 });
probeEvent(ControlChange, 1, { number: 64, value: 127 });
assert.equal(output.length, 61);
assert.equal(output[0].detune, 25);
assert.deepEqual(output.filter(e => e.pitch === 57), [output[0]]);
assert.deepEqual(output.filter(e => e.type === "NoteOn").slice(1,4).map(e => e.detune), [-40,35,-20]);
probe.Reset();
assert.equal(output.length, 62);
assert.deepEqual(output[61], { channel: 1, pitch: 57, type: "NoteOff" });
probe.Reset();
assert.equal(output.length, 62);
console.log("World held-pitch probe: independent physical input, fixed offsets and scoped reset passed");

function replayTraceBurst(enabled) {
    host.Reset();
    host.ParameterChanged(0, enabled ? 1 : 0);
    output.length = 0;
    traces.length = 0;
    vm.runInContext("formatCalls = 0", host);
    for (let i = 0; i < 128; i++) {
        const channel = 2 + i % 15;
        send(PitchBend, channel, { value: i % 2 ? 3072 : -2048 });
        send(NoteOn, channel, { pitch: 60, velocity: 91 });
        send(NoteOff, channel, { pitch: 60, velocity: 42 });
    }
    return { events: output.slice(), details: traces.slice(), formats: host.formatCalls };
}
// Count decimal formatting inside the isolated script host, not in Node's own realm.
vm.runInContext(`
    const originalToFixed = Number.prototype.toFixed;
    Number.prototype.toFixed = function(digits) {
        formatCalls++;
        return originalToFixed.call(this, digits);
    };
`, host);
const quietBurst = replayTraceBurst(false);
const tracedBurst = replayTraceBurst(true);
assert.deepEqual(quietBurst.events, tracedBurst.events);
assert.equal(quietBurst.events.length, 256);
assert.equal(quietBurst.details.length, 0);
assert.equal(tracedBurst.details.length, 25); // 24 detail messages plus the limit notice
const tracedAttacks = tracedBurst.details.filter(message => message.startsWith("TIHULU World: note ch "));
assert.equal(tracedAttacks.length, 8);
assert.equal(quietBurst.formats, 0);
assert.equal(tracedBurst.formats, tracedAttacks.length);
console.log("World live adapter: tracing formats cents only for printed attacks");
