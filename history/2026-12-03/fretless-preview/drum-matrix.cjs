// Replay the shipped browser handlers with a held host acknowledgement.
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const vm = require('node:vm');
const [repo, revision] = process.argv.slice(2);
const show = file => execFileSync('git', ['-C', repo, 'show', `${revision}:${file}`], {encoding:'utf8'});
const server = show('studio/Sources/NoSpeakerMac/RemoteLoopbackPageServer.swift');
const harness = show('studio/scripts/test-remote-browser.cjs');
const script = server.split('private static let script = #"""')[1].split('"""#')[0]
    .replaceAll('__REMOTE_ORIGIN__','https://local.test').replaceAll('__REMOTE_SOCKET__','wss://local.test');
const setup = Function('script','vm','assert', harness.slice(harness.indexOf('const fullManifest'),
    harness.indexOf('test("permission denial')) + '\nreturn setup;')(script, vm, assert);
const orders = [[0, 1], [1, 0]];
const ends = ['pointerup', 'pointercancel', 'lostpointercapture'];
const delayed = process.argv.includes('--delayed');
// Adjacent release-only snapshots may share one frame when the sender is late.
// A valid reduction preserves every new attack, its order, and the final idle state.
function matchesMusic(expected, actual) {
    let cursor = 0, previous = 0;
    for (const mask of actual) {
        if (expected[cursor] !== mask) {
            if (!delayed) return false;
            while (cursor < expected.length && expected[cursor] !== mask) {
                if (expected[cursor] & ~previous) return false;
                previous = expected[cursor++];
            }
            if (mask & ~previous) return false;
        }
        if (cursor === expected.length) return false;
        cursor++;
        previous = mask;
    }
    return cursor === expected.length;
}
let matched = 0, exact = 0, closed = 0, total = 0;
for (const pads of [[1, 2], [1, 1]]) for (const down of orders) for (const up of orders) {
    for (const endA of ends) for (const endB of ends) {
        const finish = [endA, endB];
        const app = setup();
        const fire = (index, event, id) => app.elements['drum' + index].emit(event,
            {pointerId:id, button:0, preventDefault(){}});
        app.elements.drumEnable.emit('click');
        fire(0, 'pointerdown', 10);
        for (const i of down) fire(pads[i], 'pointerdown', i + 1);
        for (const i of up) fire(pads[i], finish[i], i + 1);
        fire(0, 'pointerup', 10);
        let acknowledged = 0;
        for (let tick = 0; tick < 8 && !app.socket.closed; tick++) {
            const needsAck = app.socket.frames.length > acknowledged;
            if (needsAck) {
                acknowledged = app.socket.frames.length;
                app.ack();
            }
            // The fixture advances 13 ms when acknowledging. A normal slot is 25 ms total.
            app.step(needsAck && !delayed ? 12 : 25);
        }
        // A pad shared without a gap represents one hit if any finger completed it.
        const accepted = new Set(pads.filter((pad, i) => finish[i] === 'pointerup'));
        const held = new Map(), expected = [1];
        function record() {
            let mask = 1;
            for (const pad of held.values()) if (accepted.has(pad)) mask |= 1 << pad;
            if (mask !== expected.at(-1)) expected.push(mask);
        }
        for (const i of down) { held.set(i, pads[i]); record(); }
        for (const i of up) { held.delete(i); record(); }
        expected.push(0);
        const actual = app.socket.frames.filter(frame => frame.kind === 'drumPads').map(frame => frame.mask);
        total++;
        if (process.argv.includes('--details') && (app.socket.closed || JSON.stringify(actual) !== JSON.stringify(expected))) {
            console.log({pads, down, up, finish, actual, expected, status: app.elements.status?.textContent, frames: app.socket.frames.map(f=>f.kind)});
        }
        if (app.socket.closed) closed++;
        else {
            if (JSON.stringify(actual) === JSON.stringify(expected)) exact++;
            if (matchesMusic(expected, actual)) matched++;
        }
    }
}
console.log(JSON.stringify({revision, ack_ms: 13, dispatch_slot_ms: delayed ? 38 : 25, matched, exact, total, closed}));
if (process.argv.includes('--require-all')) assert.equal(matched, total);
