// Usage: node receiver-pair.cjs path/to/Tihulu-World-Live.js
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const code = fs.readFileSync(process.argv[2], "utf8");
const channels = [2, 8, 16];
function receiver() {
    const output = [];
    class Event { send() { output.push({ ...this, type: this.constructor.name }); } }
    class NoteOn extends Event {}
    class NoteOff extends Event {}
    class ControlChange extends Event {}
    class PitchBend extends Event {}
    const host = { NoteOn, NoteOff, ControlChange, PitchBend, Trace() {} };
    vm.runInNewContext(code, host);
    return {
        output,
        send(type, channel, fields) {
            host.HandleMIDI(Object.assign(new host[type](), {channel}, fields));
        },
        reset() { host.Reset(); }
    };
}
function controls(r, wheel, cc1, pedal, repeated = false) {
    for (const [type, fields] of [
        ["PitchBend", {value:wheel}],
        ["ControlChange", {number:1, value:cc1}],
        ["ControlChange", {number:64, value:pedal}]
    ]) {
        const start = r.output.length;
        r.send(type, 1, fields);
        const expected = repeated ? [] : Array.from({length:15}, (_, i) =>
            ({type, channel:i+2, ...fields}));
        assert.deepEqual(r.output.slice(start), expected);
    }
}
function attack(r, channel, bend) {
    const start = r.output.length;
    r.send("PitchBend", channel, {value:bend});
    r.send("NoteOn", channel, {pitch:60, velocity:93});
    const events = r.output.slice(start);
    assert.equal(events.length, 1);
    const e = events[0];
    assert.deepEqual([e.type,e.channel,e.velocity], ["NoteOn",channel,93]);
    const expected = 60 + 2*bend/(bend < 0 ? 8192 : 8191);
    assert.ok(Math.abs(e.pitch + e.detune/100 - expected) < 1e-10);
    return e.pitch;
}
for (const resetFirst of [0,1]) {
    const pair = [receiver(), receiver()];
    const bends = [-6144, 3072];
    const state = [[-1000, 27, 74], [2000, 92, 111]];
    const pitches = [[], []];
    for (const ch of channels) {
        for (const [i,r] of pair.entries()) pitches[i].push(attack(r,ch,bends[i]));
    }
    for (const [i,r] of pair.entries()) controls(r,...state[i]);
    const survivor = 1 - resetFirst;
    const other = pair[survivor], stopped = pair[resetFirst];
    const before = other.output.length;
    const start = stopped.output.length;
    stopped.reset();
    const cleanup = stopped.output.slice(start);
    assert.deepEqual(cleanup.filter(e=>e.type === "NoteOff").map(e=>[e.channel,e.pitch]),
        channels.map((ch,j)=>[ch,pitches[resetFirst][j]]));
    const neutral = cleanup.filter(e=>e.type !== "NoteOff");
    assert.equal(neutral.length,45);
    for(let ch=2; ch<=16; ch++) {
        assert.deepEqual(neutral.filter(e=>e.channel === ch).map(e=>[e.type,e.number,e.value]),
            [["ControlChange",64,0],["PitchBend",undefined,0],["ControlChange",1,0]]);
    }
    stopped.reset();
    assert.equal(stopped.output.length,start+cleanup.length);
    assert.equal(other.output.length,before);
    controls(other,...state[survivor],true);
    // Restart the stopped lane while the other lane still holds the same input pitch.
    controls(stopped,...state[resetFirst]);
    const restarted = attack(stopped,2,0);
    for(const [j,ch] of channels.entries()) {
        other.send("NoteOff",ch,{pitch:60,velocity:42});
        assert.deepEqual(other.output.at(-1),{type:"NoteOff",channel:ch,pitch:pitches[survivor][j],velocity:42});
    }
    assert.equal(other.output.length,before+3);
    stopped.send("NoteOff",2,{pitch:60,velocity:35});
    assert.deepEqual(stopped.output.at(-1),{type:"NoteOff",channel:2,pitch:restarted,velocity:35});
}
console.log("PASS both receiver reset orders; 14 attacks and 14 corresponding releases.");
