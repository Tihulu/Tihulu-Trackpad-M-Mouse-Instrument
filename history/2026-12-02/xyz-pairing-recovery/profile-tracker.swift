import Dispatch
import Foundation
import NoSpeakerCore

// Measure only the release-mode tracker and sparse-key projection, in-process.
// Capture timestamps model a 50 Hz producer. The loop runs as fast as possible.
enum Work: String, CaseIterable { case idlePoll, movingPalm, periodicLoss }
let samples = 32_768
let batches = 21

@inline(never)
func batch(_ work: Work) -> (UInt64, Int) {
    var tracker = DepthXYZTracking()!
    var keyboard = DepthXYZKeys(authorized: (1 << 25)-1, axis: .z)!
    var emitted = 0
    let start = DispatchTime.now().uptimeNanoseconds
    for i in 0..<samples {
        let captured = Double(i) * 0.02
        let now = captured + 0.004
        if work == .idlePoll {
            if tracker.expire(now: now) { emitted += 1 }
        } else {
            let z = 0.3 + Double(i % 101) / 200.0
            let palm = DepthXYZPoint(x: 0.5, y: 0.5, meters: z, confidence: 1)
            let measured = work == .periodicLoss && i % 16 == 0 ? nil : palm
            let levels = tracker.observe(measured, at: captured, now: now)
            if keyboard.output(levels).keys != 0 { emitted += 1 }
        }
    }
    return (DispatchTime.now().uptimeNanoseconds - start, emitted)
}

for work in Work.allCases {
    _ = batch(work)
    var perSample: [Double] = []
    let expected: Int
    switch work {
    case .idlePoll: expected = 0
    case .movingPalm: expected = samples - 1
    case .periodicLoss: expected = samples / 16 * 14
    }
    for _ in 0..<batches {
        let (ns, emitted) = batch(work)
        precondition(emitted == expected)
        perSample.append(Double(ns)/Double(samples))
    }
    perSample.sort()
    print(String(format: "%@ %d x %d; per-batch mean ns/sample median %.1f p95 %.1f; active projections/batch %d",
                 work.rawValue, batches, samples, perSample[batches/2], perSample[Int(ceil(Double(batches)*0.95))-1], expected))
}
