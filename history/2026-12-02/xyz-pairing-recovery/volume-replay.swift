import Foundation
import NoSpeakerCore

// Exercise the real tracker, key hysteresis, paced sender and host wire decoder.
// Sensor observations and ACK times are synthetic. No network or MIDI port.
private func packet(_ action: MobileAirSendGate.Action, sequence: UInt64, key: Int, mask: Int) throws {
    guard case .send(let data) = action else { fatalError("Missing packet at sequence \(sequence): \(action)") }
    let frame = try RemoteTouchFrame.read(data)
    precondition(frame.kind == .xyzHybrid && frame.sequence == sequence && frame.keys == key && frame.mask == mask)
    for (i, level) in frame.levels!.enumerated() {
        let expected = mask & (1 << i) == 0 ? 0.0 : 0.5
        precondition(abs(level - expected) < 1e-10)
    }
}
private func point(_ x: Double, _ y: Double, _ z: Double) -> DepthXYZPoint {
    .init(x: x, y: y, meters: z, confidence: 1)
}
let center = point(0.5, 0.5, 0.75)
let losses: [DepthXYZPoint?] = [
    point(0.19, 0.5, 0.75), point(0.81, 0.5, 0.75),
    point(0.5, 0.29, 0.75), point(0.5, 0.71, 0.75),
    point(0.5, 0.5, 0.49), point(0.5, 0.5, 1.01), nil
]
var cases = 0
for pitch in DepthXYZPitchAxis.allCases {
    for axes in 1...7 {
        for loss in losses {
            let volume = DepthXYZVolume(left: 0.2, right: 0.8, bottom: 0.3, top: 0.7, nearMeters: 0.5, farMeters: 1)
            var tracker = DepthXYZTracking(volume: volume)!
            let grant = 1 | (1 << 8) | (1 << 24)
            var keys = DepthXYZKeys(authorized: grant, axis: pitch)!
            var gate = MobileAirSendGate(lane: .xyzHybrid(mask: axes, pedals: 7, piano: grant), initialSequence: 0)!
            func observe(_ palm: DepthXYZPoint?, at ms: Int, received: Int) -> MobileAirOutput {
                let v = tracker.observe(palm, at: Double(ms)/1000, now: Double(received)/1000)
                var out = keys.output(v)
                if let v {
                    out.xyz = [v.x,v.y,v.z].enumerated().map { axes & (1 << $0.offset) == 0 ? nil : $0.element }
                }
                return out
            }
            func offer(_ palm: DepthXYZPoint?, at ms: Int, received: Int) -> MobileAirSendGate.Action {
                gate.offer(observe(palm, at: ms, received: received), observedAt: Int64(ms)*1_000_000, now: Int64(received)*1_000_000)
            }
            try packet(gate.begin(now: 0), sequence: 1, key: 0, mask: 0)
            precondition(gate.acknowledge("accepted", now: 1_000_000) == .wait)
            precondition(offer(center, at: 15, received: 20) == .wait)
            try packet(offer(center, at: 45, received: 50), sequence: 2, key: 1 << 8, mask: axes)
            precondition(gate.acknowledge("accepted", now: 51_000_000) == .wait)
            try packet(offer(loss, at: 80, received: 90), sequence: 3, key: 0, mask: 0)
            precondition(gate.acknowledge("accepted", now: 91_000_000) == .wait)
            precondition(offer(center, at: 85, received: 100) == .wait) // captured before loss receipt
            precondition(offer(center, at: 105, received: 110) == .wait)
            try packet(offer(center, at: 135, received: 140), sequence: 4, key: 1 << 8, mask: axes)
            precondition(gate.acknowledge("accepted", now: 141_000_000) == .wait)
            precondition(!tracker.expire(now: 0.284))
            precondition(tracker.expire(now: 0.285))
            precondition(keys.output(nil) == .init())
            try packet(gate.poll(now: 285_000_000), sequence: 5, key: 0, mask: 0)
            precondition(gate.acknowledge("accepted", now: 286_000_000) == .wait)
            cases += 1
        }
    }
}
print("\(cases) hybrid calibration/loss cases passed; \(5*cases) decoded snapshots; \(2*cases) active and \(2*cases) corresponding releases")
