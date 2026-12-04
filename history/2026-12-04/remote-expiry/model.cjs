// Run with Node from the checked-out product root. Exhaustive policy model, not native timing.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const runtime = fs.readFileSync("studio/Sources/NoSpeakerCore/PhysicalPatchRuntime.swift","utf8");
const bridge = fs.readFileSync("studio/Sources/NoSpeakerCore/RemoteHostBridge.swift","utf8");
const wiring = ((r,b)=>[r.includes('func hasRemotePeer(_ id: UUID) -> Bool { remotePeers[id] != nil }'),b.split('runtime.hasRemotePeer($0.value)').length===3,!b.includes('runtime.remotePeerIDs.contains(')])(runtime,bridge);
const orderings = xs => xs.length === 0 ? [[]] : xs.flatMap(x =>
    orderings(xs.filter(y => x !== y)).map(rest => [x,...rest]));
let cases = 0, snapshotBuilds = 0, copiedIDs = 0, directLookups = 0;
for (let size = 0; size <= 4; size++) {
    const slots = Array.from({length:size}, (_,i) => i);
    for (const order of orderings(slots)) {
        for (let scenario = 0; scenario < 3 ** size; scenario++) {
            // 0 = live, 1 = lease expired, 2 = transport disconnected.
            const state = i => Math.floor(scenario / 3 ** i) % 3;
            const bindings = order.filter(i => state(i) !== 2);
            const live = new Map(order.filter(i => state(i) === 0).map(i => ["peer"+i, true]));
            const old = bindings.filter(i => {
                snapshotBuilds++;
                copiedIDs += live.size;
                return !new Set(live.keys()).has("peer"+i);
            }).sort();
            const current = bindings.filter(i => {
                directLookups++;
                return !live.has("peer"+i);
            }).sort();
            assert.deepEqual(current,old);
            assert.deepEqual(current,slots.filter(i => state(i) === 1));
            cases++;
        }
    }
}
console.log(JSON.stringify({wiring,cases,snapshotBuilds,copiedIDs,directLookups}));
