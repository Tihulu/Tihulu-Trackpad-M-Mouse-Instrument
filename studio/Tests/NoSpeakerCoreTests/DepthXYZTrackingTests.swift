import Foundation
import Testing
@testable import NoSpeakerCore

private let palm = DepthXYZPoint(x: 0.4, y: 0.5, meters: 0.4, confidence: 0.8)

@Test func depthXYZNormalizesTheMeasuredVolumeInScreenCoordinates() throws {
    let volume = DepthXYZVolume(left: 0.2, right: 0.6, bottom: 0.4, top: 0.6, nearMeters: 0.2, farMeters: 1)
    let point = try #require(volume.normalize(palm))
    #expect(abs(point.x - 0.5) < 1e-12 && abs(point.y - 0.5) < 1e-12 && abs(point.z - 0.25) < 1e-12)
    #expect(volume.normalize(.init(x: 0.6, y: 0.4, meters: 1, confidence: 0.65)) == .init(x: 1, y: 0, z: 1))
    #expect(volume.normalize(.init(x: 0.61, y: 0.5, meters: 0.4, confidence: 1)) == nil)
    #expect(volume.normalize(.init(x: 0.4, y: 0.39, meters: 0.4, confidence: 1)) == nil)
    #expect(volume.normalize(.init(x: 0.4, y: 0.5, meters: 1.01, confidence: 1)) == nil)
    #expect(volume.normalize(.init(x: .nan, y: 0.5, meters: 0.4, confidence: 1)) == nil)
    #expect(volume.normalize(.init(x: 0.4, y: 0.5, meters: .infinity, confidence: 1)) == nil)
    #expect(volume.normalize(.init(x: 0.4, y: 0.5, meters: 0.4, confidence: 0.64)) == nil)
    #expect(try JSONDecoder().decode(DepthXYZVolume.self, from: JSONEncoder().encode(volume)) == volume)
}

@Test func depthXYZRejectsInvalidCalibration() {
    for bad in [DepthXYZVolume(left: 1), .init(right: 0.01), .init(top: .nan),
                .init(bottom: -0.01), .init(nearMeters: 0), .init(farMeters: 0.28), .init(farMeters: 4)] {
        #expect(!bad.isValid)
        #expect(bad.normalize(palm) == nil)
        #expect(DepthXYZTracking(volume: bad) == nil)
    }
}

@Test func depthXYZPairingRequiresAPlayableLocalSetup() {
    let volume = DepthXYZVolume()
    for axes: Int? in [nil, 1, 5, 7] {
        #expect(DepthXYZTracking.canPrepare(volume: volume, hasRearDepth: true, controlAxes: axes))
        #expect(!DepthXYZTracking.canPrepare(volume: volume, hasRearDepth: false, controlAxes: axes))
        for invalid in [DepthXYZVolume(left: 0.7, right: 0.4), .init(nearMeters: 0.8, farMeters: 0.85)] {
            #expect(!DepthXYZTracking.canPrepare(volume: invalid, hasRearDepth: true, controlAxes: axes))
        }
    }
    for axes in [0, -1, 8] {
        #expect(!DepthXYZTracking.canPrepare(volume: volume, hasRearDepth: true, controlAxes: axes))
    }
}

@Test func depthXYZRequiresReacquisitionAndNeverReplaysBufferedSamples() throws {
    var tracker = try #require(DepthXYZTracking())
    #expect(tracker.observe(palm, at: 0, now: 0) == nil)
    #expect(tracker.observe(palm, at: 0.01, now: 0.01) != nil)
    #expect(tracker.observe(nil, at: 0.02, now: 0.03) == nil)
    #expect(tracker.observe(palm, at: 0.025, now: 0.031) == nil)
    #expect(tracker.observe(palm, at: 0.04, now: 0.04) == nil)
    #expect(tracker.observe(palm, at: 0.05, now: 0.05) != nil)
    let beforeDeadline = tracker.expire(now: 0.199)
    #expect(!beforeDeadline)
    let atDeadline = tracker.expire(now: 0.2)
    #expect(atDeadline)
    let afterRelease = tracker.expire(now: 0.21)
    #expect(!afterRelease)
    #expect(tracker.observe(palm, at: 0.19, now: 0.22) == nil)
    #expect(tracker.observe(palm, at: 0.23, now: 0.23) == nil)
    #expect(tracker.observe(palm, at: 0.24, now: 0.24) != nil)
}

@Test func depthXYZRejectsFutureStaleAndNonmonotonicClocksAndResetsOnGap() throws {
    var tracker = try #require(DepthXYZTracking())
    #expect(tracker.observe(palm, at: 0.01, now: 0) == nil)
    #expect(tracker.observe(palm, at: 0.1, now: 0.25) == nil)
    #expect(tracker.observe(palm, at: 0.26, now: 0.26) == nil)
    #expect(tracker.observe(palm, at: 0.27, now: 0.27) != nil)
    #expect(tracker.observe(palm, at: 0.42, now: 0.42) == nil)
    #expect(tracker.observe(palm, at: 0.43, now: 0.43) != nil)
    let clockRegressed = tracker.expire(now: 0.42)
    #expect(clockRegressed)
    #expect(tracker.observe(palm, at: 0.44, now: 0.44) == nil)
    #expect(tracker.observe(palm, at: 0.45, now: 0.45) != nil)
    tracker.reset()
    #expect(tracker.observe(palm, at: 0.45, now: 0.46) == nil)
    #expect(tracker.observe(palm, at: .infinity, now: .nan) == nil)
}

@Test func depthXYZKeysUseOnlyGrantedZonesAndForgetHysteresisOnLoss() throws {
    var keys = try #require(DepthXYZKeys(authorized: (1 << 3) | (1 << 15), axis: .y))
    #expect(keys.output(.init(x: 1,y: 0,z: 1)).keys == 1 << 3)
    #expect(keys.output(.init(x: 1,y: 0.53,z: 1)).keys == 1 << 3)
    #expect(keys.output(nil).keys == 0)
    #expect(keys.output(.init(x: 1,y: 0.53,z: 1)).keys == 1 << 15)
    #expect(keys.output(.init(x: 0,y: 1,z: 0)).keys == 1 << 15)
    #expect(DepthXYZKeys(authorized: RemotePiano.sustainBit, axis: .z) == nil)
}

@Test func depthXYZDelayedWatchdogRejectsBufferedReacquisition() throws {
    var tracker = try #require(DepthXYZTracking())
    #expect(tracker.observe(palm, at: 0, now: 0) == nil)
    #expect(tracker.observe(palm, at: 0.01, now: 0.01) != nil)
    // Both buffered stamps are individually fresh, but the old acquisition
    // expired at 0.16 before the delayed UI drain.
    #expect(tracker.observe(palm, at: 0.14, now: 0.17) == nil)
    #expect(tracker.observe(palm, at: 0.15, now: 0.171) == nil)
    #expect(tracker.observe(palm, at: 0.18, now: 0.18) == nil)
    #expect(tracker.observe(palm, at: 0.19, now: 0.19) != nil)
}

@Test func mobileTrackingRecoversWithSteadyCaptureLatencyAfterBufferedFrames() throws {
    var tracker = try #require(DepthXYZTracking())
    var beam = try #require(MobileAirInstrument(mode: .depthKeys, keys: 1))
    let pose = try #require(AirHandSample.debugSample(x: 0.5, y: 0.5, aperture: 0.5))
    func expectFrame(at capture: Double, received: Double, visible: Bool = true, tracking: Bool) {
        let measured = tracker.observe(visible ? palm : nil, at: capture, now: received)
        let output = beam.frame(hand: visible ? pose : nil, depth: 0.55, at: capture, now: received)
        #expect((measured != nil) == tracking)
        #expect(output.keys == (tracking ? 1 : 0))
    }
    expectFrame(at: 1.00, received: 1.02, tracking: false)
    expectFrame(at: 1.04, received: 1.06, tracking: true)
    expectFrame(at: 1.07, received: 1.16, visible: false, tracking: false)
    // Both captures precede the loss receipt. Continued 90 ms delivery lag
    // must allow two subsequent fresh captures to bring the hand back.
    expectFrame(at: 1.10, received: 1.19, tracking: false)
    expectFrame(at: 1.14, received: 1.23, tracking: false)
    expectFrame(at: 1.18, received: 1.27, tracking: false)
    expectFrame(at: 1.22, received: 1.31, tracking: true)
    expectFrame(at: 1.26, received: 1.35, visible: false, tracking: false)
    expectFrame(at: 1.30, received: 1.39, tracking: false)
}

@Test func depthXYZDecimalCalibrationStepsHonorMinimumSpacing() throws {
    let exact = DepthXYZVolume(left: 0.3, right: 0.35, bottom: 0.7, top: 0.75,
                               nearMeters: 0.2, farMeters: 0.3)
    #expect(exact.isValid)
    let normalized = try #require(exact.normalize(.init(x: 0.35, y: 0.75, meters: 0.3, confidence: 1)))
    #expect(normalized == .init(x: 1, y: 1, z: 1))
    var narrow = exact
    narrow.right = 0.349999
    #expect(!narrow.isValid)
    narrow = exact
    narrow.farMeters = 0.299999
    #expect(!narrow.isValid)
    narrow = exact
    narrow.left = -.ulpOfOne
    #expect(!narrow.isValid)
}

@Test func lidarPositioningNamesTheCorrectSideOfTheCalibratedSpace() {
    let volume = DepthXYZVolume(left: 0.2, right: 0.8, bottom: 0.2, top: 0.8, nearMeters: 0.35, farMeters: 0.75)
    func hint(x: Double = 0.5, y: Double = 0.5, z: Double = 0.55, confidence: Double = 1) -> String {
        volume.positioningHint(for: .init(x: x, y: y, meters: z, confidence: confidence))
    }
    #expect(hint(z: 0.2).contains("away"))
    #expect(hint(z: 0.9).contains("toward"))
    #expect(hint(x: 0.1).contains("right"))
    #expect(hint(x: 0.9).contains("left"))
    #expect(hint(y: 0.1).contains("Raise"))
    #expect(hint(y: 0.9).contains("Lower"))
    #expect(hint(z: 0.35).contains("locks") && hint(z: 0.75).contains("locks"))
    #expect(hint(z: 0.1, confidence: 0.4) == volume.positioningHint(for: nil))
}
