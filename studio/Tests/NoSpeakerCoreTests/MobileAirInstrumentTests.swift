import Testing
@testable import NoSpeakerCore

private func hand(_ x: Double = 0.5, open: Bool = true) -> AirHandSample? {
    AirHandSample.debugSample(x: x, y: 0.7, aperture: open ? 0.6 : 0.1)
}

@Test func mobileBeamUsesRealDepthAndReacquiresAfterLoss() throws {
    var beam = try #require(MobileAirInstrument(mode: .depthControl, keys: 0, near: 0.25, far: 0.75))
    var t = 1.0
    func sample(_ depth: Double?, _ visible: Bool = true) -> MobileAirOutput {
        t += 0.06
        return beam.frame(hand: visible ? hand() : nil, depth: depth, at: t, now: t)
    }
    #expect(sample(0.5).level == nil)
    #expect(sample(0.5).level == 0.5)
    #expect(sample(0.25).level == 1)
    #expect(sample(0.75).level == 0)
    for invalid in [nil, .nan, .infinity, 2] as [Double?] {
        #expect(sample(invalid).level == nil)
        #expect(sample(0.5).level == nil)
        #expect(sample(0.5).level == 0.5)
    }
    #expect(sample(0.5, false).level == nil)
}

@Test func mobileAirRejectsQueuedFramesAfterSilenceBeforeAndAfterWatchdog() throws {
    for pollFirst in [false, true] {
        var beam = try #require(MobileAirInstrument(mode: .depthKeys, keys: 1))
        func frame(_ captured: Double, _ delivered: Double) -> Int {
            beam.frame(hand: hand(), depth: 0.55, at: captured, now: delivered).keys
        }
        #expect(frame(1, 1) == 0)
        #expect(frame(1.02, 1.02) == 1)
        if pollFirst {
            #expect(beam.expire(now: 1.18) == MobileAirOutput())
            #expect(beam.expire(now: 1.181) == nil)
        }
        #expect(frame(1.14, 1.19) == 0)
        #expect(frame(1.16, 1.19) == 0)
        #expect(frame(1.20, 1.20) == 0)
        #expect(frame(1.22, 1.22) == 1)
    }
}

@Test func mobileCameraLatchRearmsOnlyAfterFreshOpenGesture() throws {
    var helper = try #require(MobileAirInstrument(mode: .toggleHelper, keys: 0))
    func sample(_ t: Double, _ received: Double, open: Bool) -> Double? {
        helper.frame(hand: hand(open: open), at: t, now: received).level
    }
    #expect(sample(1.00, 1.00, open: true) == nil)
    #expect(sample(1.04, 1.04, open: true) == 0)
    #expect(sample(1.08, 1.08, open: false) == 1)
    #expect(sample(1.21, 1.26, open: true) == nil)
    #expect(sample(1.22, 1.26, open: false) == nil)
    #expect(sample(1.27, 1.27, open: false) == nil)
    #expect(sample(1.30, 1.30, open: false) == 0)
    #expect(sample(1.34, 1.34, open: true) == 0)
    #expect(sample(1.38, 1.38, open: false) == 1)
}

@Test func mobileBeamAcceptsDecimalBoundsSharedWithXYZCalibration() {
    #expect(MobileAirInstrument(mode: .depthControl, keys: 0, near: 0.2, far: 0.3) != nil)
    #expect(MobileAirInstrument(mode: .depthControl, keys: 0, near: 0.2, far: 0.29999) == nil)
}

@Test func beamZonesUseOnlyMappedKeysAndResistBoundaryJitter() throws {
    var beam = try #require(MobileAirInstrument(mode: .depthKeys, keys: 0b10001, near: 0.25, far: 0.75))
    var t = 0.0
    func sample(_ meters: Double) -> Int {
        t += 0.05
        return beam.frame(hand: hand(), depth: meters, at: t, now: t).keys
    }
    #expect(sample(0.65) == 0)
    #expect(sample(0.65) == 1)
    #expect(sample(0.49) == 1)
    #expect(sample(0.42) == 16)
    #expect(sample(0.51) == 16)
    #expect(sample(0.9) == 0)
}

@Test func mobilePinchRequiresOpenAndHoldsChosenKeyAcrossMotion() throws {
    var keys = try #require(MobileAirInstrument(mode: .pinchKeys, keys: 0b10001))
    func frame(_ h: AirHandSample?, at captured: Double, received: Double? = nil) -> Int {
        keys.frame(hand: h, at: captured, now: received ?? captured).keys
    }
    #expect(frame(hand(0, open: false), at: 1.00) == 0)
    #expect(frame(hand(0, open: false), at: 1.04) == 0)
    #expect(frame(hand(1), at: 1.08) == 0)
    #expect(frame(hand(1, open: false), at: 1.12) == 16)
    #expect(frame(hand(0, open: false), at: 1.16) == 16)
    // Delivery stalls. Both buffered poses precede recovery, even though
    // the second one is a recent-looking pinch. Neither may rearm a note.
    #expect(frame(hand(0, open: false), at: 1.20, received: 1.36) == 0)
    #expect(frame(hand(0), at: 1.25, received: 1.37) == 0)
    #expect(frame(hand(0, open: false), at: 1.33, received: 1.38) == 0)
    #expect(frame(hand(0, open: false), at: 1.40) == 0)
    #expect(frame(hand(0, open: false), at: 1.44) == 0)
    #expect(frame(hand(0), at: 1.48) == 0)
    #expect(frame(hand(0, open: false), at: 1.52) == 1)
    #expect(frame(nil, at: 1.56) == 0)
}

@Test func mobileChordProjectsOnlyCompleteAuthorizedShapes() throws {
    let mask = 1 | (1 << 4) | (1 << 7)
    var chords = try #require(MobileAirInstrument(mode: .chords, keys: mask))
    var t = 0.0
    func sample(_ n: Int, open: Bool = true) -> Int {
        t += 0.07
        return chords.frame(hand: hand(open: open), fingers: n, confidence: 1, at: t, now: t).keys
    }
    _ = sample(0); _ = sample(0)
    for _ in 0..<4 { _ = sample(1) }
    #expect(sample(1, open: false) == mask)
    #expect(sample(2, open: false) == 0)
    for _ in 0..<4 { _ = sample(2) }
    #expect(sample(2, open: false) == 0)
}

@Test func mobileStringsAndHelperModesGateFreshHands() throws {
    #expect(MobileAirInstrument(mode: .strings, keys: 3) == nil)
    var strings = try #require(MobileAirInstrument(mode: .strings, keys: 0b10101))
    _ = strings.frame(hand: hand(0.1), at: 0, now: 0)
    _ = strings.frame(hand: hand(0.1), at: 0.05, now: 0.05)
    let stroke = strings.frame(hand: hand(0.9), at: 0.1, now: 0.1)
    #expect(stroke.keys == 0b10101)
    let released = strings.frame(hand: nil, at: 0.14, now: 0.14)
    #expect(released.keys == 0)
    for mode in [MobileAirMode.horizontal,.vertical,.aperture,.speed] {
        var helper = try #require(MobileAirInstrument(mode: mode, keys: 0))
        let first = helper.frame(hand: hand(), at: 0, now: 0)
        let second = helper.frame(hand: hand(), at: 0.06, now: 0.06)
        let duplicate = helper.frame(hand: hand(), at: 0.06, now: 0.07)
        #expect(first.level == nil && second.level != nil && duplicate.level == nil)
    }
}

@Test func mobileLiDARUsesConfidentLocalConsensusAndCorrectPixelOrientation() throws {
    let near: (Float,UInt8) = (0.4,2), far: (Float,UInt8) = (2,1)
    let good = Array(repeating: near, count: 5) + Array(repeating: far, count: 4)
    let d = try #require(MobileSensorOrientation.palmDepth(good))
    #expect(abs(d-0.4) < 0.0001)
    #expect(MobileSensorOrientation.palmDepth(Array(good.dropFirst()) + [(.nan,2)]) == nil)
    #expect(MobileSensorOrientation.palmDepth(Array(repeating: (0.4,0), count: 9)) == nil)
    for (orientation, x, y) in [(MobileSensorOrientation.up,0.25,0.25),(.right,0.25,0.75),(.down,0.75,0.75),(.left,0.75,0.25)] {
        let p = try #require(orientation.depthPoint(x: 0.25, y: 0.75))
        #expect(p.x == x && p.y == y)
    }
}


@Test func mobileStringsExpireIndependentlyAtPulseDeadlineAndNeverReplayLateCrossing() throws {
    var p = try #require(MobileAirInstrument(mode:.strings,keys:7))
    _ = p.frame(hand:hand(0.1),at:0,now:0)
    _ = p.frame(hand:hand(0.1),at:0.05,now:0.05)
    #expect(p.frame(hand:hand(0.9),at:0.1,now:0.1).keys == 7)
    #expect(p.expire(now:0.21) == nil)
    #expect(p.expire(now:0.221) == MobileAirOutput())
    #expect(p.frame(hand:hand(0.1),at:0.23,now:0.36).keys == 0)
}

@Test func mobileStringsPartialExpiryKeepsOnlyUnexpiredKeys() throws {
    var p = try #require(MobileAirInstrument(mode:.strings,keys:7))
    _ = p.frame(hand:hand(0.1),at:0,now:0)
    _ = p.frame(hand:hand(0.1),at:0.05,now:0.05)
    #expect(p.frame(hand:hand(0.4),at:0.1,now:0.1).keys == 1)
    #expect(p.frame(hand:hand(0.65),at:0.16,now:0.16).keys == 3)
    #expect(p.expire(now:0.23)?.keys == 2)
    #expect(p.expire(now:0.29)?.keys == 0)
}

@Test func retainedBeamRangeOnlyBlocksDepthInstruments() throws {
    for mode in MobileAirMode.allCases {
        let projection = MobileAirCaptureProjection(mode: mode, keys: (1 << 25) - 1,
            role: .left, near: 0.8, far: 0.4)
        #expect((projection == nil) == mode.usesDepth)
    }
    var helper = try #require(MobileAirInstrument(mode: .horizontal, keys: 0, near: 0.8, far: 0.4))
    #expect(helper.frame(hand: hand(), at: 1, now: 1).level == nil)
    #expect(helper.frame(hand: hand(), at: 1.05, now: 1.05).level == 0.5)
    #expect(helper.frame(hand: nil, at: 1.10, now: 1.10).level == nil)
}
