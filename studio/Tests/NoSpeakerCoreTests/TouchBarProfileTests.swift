import XCTest
@testable import NoSpeakerCore

final class TouchBarProfileTests: XCTestCase {
    func testKeyboardHelperProjectsOnlyTheFiveStripsAndKeepsThePlayersLiftSettings() throws {
        var saved = TouchBarProfile(zones: [.keys, .fretless], sustainMode: .slideLock, channel: 9, tiltTarget: .wah)
        saved.setLiftBehavior(.keepLastValue, for: .pitchBend)
        saved.setLiftBehavior(.keepLastValue, for: .fretless)
        saved.fretlessLengthScale = 3
        saved.setLiftBehavior(.returnToNeutral, for: .expression)
        let profile = saved.keyboardHelperProfile
        XCTAssertEqual(profile.zones, [.sustain, .pitchBend, .vibrato, .expression, .filter, .wah])
        XCTAssertEqual(profile.sustainMode, .slideLock)
        XCTAssertNil(profile.releasePosition(for: .pitchBend))
        XCTAssertEqual(profile.releasePosition(for: .expression), 1)
        XCTAssertEqual(profile.tiltTarget, .disabled)
        XCTAssertFalse(profile.zones.contains(.fretless))
        XCTAssertNil(profile.releasePosition(for: .fretless))
        XCTAssertEqual(profile.effectiveFretlessLengthScale, 3)
        XCTAssertEqual(saved.zones, [.keys, .fretless])
        let controls: [(TouchBarZone, SensorDestination)] = [
            (.pitchBend, .init(.pitchBend)), (.vibrato, .init(.controlChange, number: 1)),
            (.expression, .init(.controlChange, number: 11)), (.filter, .init(.controlChange, number: 74)),
            (.wah, .init(.controlChange, number: 4))
        ]
        for (zone, target) in controls {
            XCTAssertEqual(zone.keyboardControl(at: 0), .init(target, value: 0))
            XCTAssertEqual(zone.keyboardControl(at: 0.5), .init(target, value: zone == .pitchBend ? 8192 : 64))
            XCTAssertEqual(zone.keyboardControl(at: 1), .init(target, value: zone == .pitchBend ? 16383 : 127))
            for invalid in [Double.nan, .infinity, -0.01, 1.01] {
                XCTAssertNil(zone.keyboardControl(at: invalid))
            }
        }
        for zone in [TouchBarZone.keys, .chords, .fretless, .sustain] {
            XCTAssertNil(zone.keyboardControl(at: 0.5))
        }
    }

    func testKeptStripUsesDistinctFinalPositionWhileReturningStripSkipsIt() {
        for zone in TouchBarProfile.liftConfigurableZones {
            var profile = TouchBarProfile()
            profile.setLiftBehavior(.keepLastValue, for: zone)
            let keep = profile.liftBehavior(for: zone)
            XCTAssertEqual(keep.finalSample(at: 0.8, after: 0.3), 0.8)
            XCTAssertEqual(keep.finalSample(at: -0.2, after: 0.3), 0)
            XCTAssertEqual(keep.finalSample(at: 1.2, after: 0.3), 1)
            XCTAssertNil(keep.finalSample(at: 1.2, after: 1))
            XCTAssertNil(keep.finalSample(at: 0.3, after: 0.3))
            XCTAssertNil(keep.finalSample(at: .nan, after: 0.3))
            profile.setLiftBehavior(.returnToNeutral, for: zone)
            XCTAssertNil(profile.liftBehavior(for: zone).finalSample(at: 0.8, after: 0.3))
            XCTAssertEqual(profile.releasePosition(for: zone), zone.initialPosition)
        }
    }

    func testCustomZonesCanBeSelectedTogether() {
        var profile = TouchBarProfile()
        profile.zones = [.vibrato, .sustain, .pitchBend, .vibrato]
        XCTAssertEqual(profile.normalized().zones, [.vibrato, .sustain, .pitchBend])
    }
    func testChordZoneIsOptInAndCompatibleWithExistingZones() throws {
        XCTAssertFalse(TouchBarProfile().zones.contains(.chords))
        let profile = TouchBarProfile(zones: [.chords, .sustain, .pitchBend, .chords])
        XCTAssertEqual(profile.normalized().zones, [.chords, .sustain, .pitchBend])
        let data = try JSONEncoder().encode(profile)
        XCTAssertEqual(try JSONDecoder().decode(TouchBarProfile.self, from: data).normalized(),
                       profile.normalized())
    }
    func testEmptyLayoutStillHasAnEscapeHatch() {
        XCTAssertEqual(TouchBarProfile(zones: []).normalized().zones, [.keys])
    }
    func testTiltNormalizationAndClamping() {
        let profile = TouchBarProfile(tiltTarget: .filter, tiltMinDegrees: 50, tiltMaxDegrees: 150)
        XCTAssertEqual(profile.normalizedTilt(50), 0)
        XCTAssertEqual(profile.normalizedTilt(100), 0.5)
        XCTAssertEqual(profile.normalizedTilt(180), 1)
        XCTAssertNil(profile.normalizedTilt(.infinity))
    }
    func testDisabledTiltDoesNotSendMIDI() {
        XCTAssertNil(TouchBarProfile().normalizedTilt(90))
        XCTAssertNil(TouchBarProfile().neutralTilt)
    }
    func testTiltNeutralMatchesControllerAndCalibration() throws {
        let targets: [(TiltMIDITarget, TouchBarZone, Double)] = [
            (.filter, .filter, 0), (.wah, .wah, 0), (.vibrato, .vibrato, 0),
            (.expression, .expression, 1), (.pitchBend, .pitchBend, 0.5)
        ]
        for (target, zone, value) in targets {
            for (minimum, maximum) in [(50.0, 135.0), (0.0, 200.0), (170.0, 50.0)] {
                let profile = TouchBarProfile(tiltTarget: target, tiltMinDegrees: minimum, tiltMaxDegrees: maximum)
                let neutral = try XCTUnwrap(profile.neutralTilt)
                XCTAssertEqual(neutral.zone, zone)
                XCTAssertEqual(neutral.value, value)
                XCTAssertEqual(try XCTUnwrap(profile.normalizedTilt(neutral.angle)), value, accuracy: 0.000001)
            }
        }
    }
}

extension TouchBarProfileTests {
    func testWahZoneAndTiltRoundTripWithoutChangingDefaults() throws {
        XCTAssertFalse(TouchBarProfile().zones.contains(.wah))
        let profile = TouchBarProfile(zones: [.keys, .wah, .wah], tiltTarget: .wah)
        let restored = try JSONDecoder().decode(TouchBarProfile.self, from: JSONEncoder().encode(profile))
        XCTAssertEqual(restored.normalized().zones, [.keys, .wah])
        XCTAssertEqual(restored.neutralTilt?.value, 0)
    }
}

extension TouchBarProfileTests {
    func testRibbonNeutralAndInitialPositions() {
        XCTAssertEqual(TouchBarZone.pitchBend.releasePosition,0.5)
        XCTAssertEqual(TouchBarZone.fretless.releasePosition,0.5)
        XCTAssertNil(TouchBarZone.expression.releasePosition)
        XCTAssertNil(TouchBarZone.wah.releasePosition)
        XCTAssertEqual(TouchBarZone.expression.initialPosition,1)
        XCTAssertEqual(TouchBarZone.pitchBend.initialPosition,0.5)
        XCTAssertEqual(TouchBarZone.wah.initialPosition,0)
    }
    func testOlderProfilesRetainTheirLiftDefaults() throws {
        let legacy = Data("""
        {"zones":["Pitch Bend","Vibrato"],"sustainMode":"Hold","channel":0,
         "baseNote":60,"noteVelocity":100,"tiltTarget":"Disabled","tiltMinDegrees":50,"tiltMaxDegrees":135}
        """.utf8)
        let profile = try JSONDecoder().decode(TouchBarProfile.self, from: legacy)
        XCTAssertNil(profile.fretlessLengthScale)
        XCTAssertEqual(profile.effectiveFretlessLengthScale, 1)
        XCTAssertEqual(profile.nativeFretlessWidth, 114)
        for zone in TouchBarZone.allCases {
            XCTAssertEqual(profile.releasePosition(for: zone), zone.releasePosition)
        }
    }

    func testPerControlLiftOverridesSurviveProfileRoundTripAndStayIndependent() throws {
        var profile = TouchBarProfile()
        profile.setLiftBehavior(.returnToNeutral, for: .expression)
        XCTAssertEqual(profile.releasePosition(for: .pitchBend), 0.5)
        XCTAssertNil(profile.releasePosition(for: .vibrato))
        XCTAssertEqual(profile.releasePosition(for: .expression), 1)

        profile.setLiftBehavior(.keepLastValue, for: .pitchBend)
        profile.setLiftBehavior(.returnToNeutral, for: .vibrato)
        profile.setLiftBehavior(.returnToNeutral, for: .filter)
        profile.setLiftBehavior(.returnToNeutral, for: .wah)
        profile.setLiftBehavior(.keepLastValue, for: .fretless)
        profile.setLiftBehavior(.returnToNeutral, for: .sustain)

        let encoded = try JSONEncoder().encode(profile)
        var restored = try JSONDecoder().decode(TouchBarProfile.self, from: encoded).normalized()
        XCTAssertEqual(restored, profile)
        XCTAssertNil(restored.releasePosition(for: .pitchBend))
        XCTAssertEqual(restored.releasePosition(for: .vibrato), 0)
        XCTAssertEqual(restored.releasePosition(for: .expression), 1)
        XCTAssertEqual(restored.releasePosition(for: .filter), 0)
        XCTAssertEqual(restored.releasePosition(for: .wah), 0)
        XCTAssertNil(restored.releasePosition(for: .fretless))
        XCTAssertNil(restored.releasePosition(for: .sustain))

        restored.setLiftBehavior(.returnToNeutral, for: .pitchBend)
        restored.setLiftBehavior(.returnToNeutral, for: .fretless)
        for zone in [TouchBarZone.vibrato, .expression, .filter, .wah] {
            restored.setLiftBehavior(.keepLastValue, for: zone)
        }
        XCTAssertEqual(restored, TouchBarProfile())
    }

    func testFretlessLengthAndLiftChoicePersistWithoutChangingOtherControls() throws {
        var profile = TouchBarProfile(zones: [.fretless, .expression, .sustain], channel: 3)
        profile.fretlessLengthScale = 2.5
        profile.setLiftBehavior(.keepLastValue, for: .fretless)
        let restored = try JSONDecoder().decode(TouchBarProfile.self, from: JSONEncoder().encode(profile)).normalized()
        XCTAssertEqual(restored, profile)
        XCTAssertEqual(restored.effectiveFretlessLengthScale, 2.5)
        XCTAssertEqual(restored.nativeFretlessWidth, 285)
        XCTAssertNil(restored.releasePosition(for: .fretless))
        XCTAssertEqual(restored.releasePosition(for: .pitchBend), 0.5)
        XCTAssertNil(restored.releasePosition(for: .expression))
        XCTAssertEqual(restored.baseNote, 60)
        XCTAssertEqual(restored.channel, 3)
    }

    func testFretlessLengthNormalizesBoundsAndNonFiniteValues() throws {
        let cases: [(Double, Double)] = [(-10, 1), (0, 1), (1, 1), (1.25, 1.25), (4, 4), (20, 4),
                                       (.nan, 1), (.infinity, 1), (-.infinity, 1)]
        for (requested, expected) in cases {
            var profile = TouchBarProfile()
            profile.fretlessLengthScale = requested
            XCTAssertEqual(profile.effectiveFretlessLengthScale, expected)
            let normalized = profile.normalized()
            XCTAssertEqual(normalized.nativeFretlessWidth, expected * 114)
            XCTAssertEqual(normalized.fretlessLengthScale, expected == 1 ? nil : expected)
            XCTAssertEqual(try JSONDecoder().decode(TouchBarProfile.self, from: JSONEncoder().encode(normalized)), normalized)
        }
    }

    func testNonFiniteTiltSettingsNormalizeToFiniteRange() {
        let profile = TouchBarProfile(tiltTarget:.pitchBend,tiltMinDegrees:.nan,tiltMaxDegrees:.infinity)
        XCTAssertEqual(profile.normalized().tiltMinDegrees,90)
        XCTAssertEqual(profile.normalized().tiltMaxDegrees,120)
        XCTAssertEqual(profile.normalizedTilt(105),0.5)
    }
}

extension TouchBarProfileTests {
    func testPianoKeysMatchNormalizedBaseAcrossAllSupportedNotes() throws {
        for base in 0...115 {
            let profile=TouchBarProfile(baseNote:base)
            XCTAssertEqual(profile.pianoKeys.count,8)
            for (index,key) in profile.pianoKeys.enumerated() {
                XCTAssertEqual(key.note,base+index)
                XCTAssertEqual(try MusicTheory.midiNumber(note:key.label),key.note)
            }
        }
        XCTAssertEqual(TouchBarProfile(baseNote:62).pianoKeys.first?.label,"D4")
        XCTAssertEqual(TouchBarProfile(baseNote:-10).pianoKeys.first?.note,0)
        XCTAssertEqual(TouchBarProfile(baseNote:999).pianoKeys.last?.note,122)
    }
    func testVelocityRoundTripAndBounds() throws {
        let profile=TouchBarProfile(noteVelocity:77)
        XCTAssertEqual(try JSONDecoder().decode(TouchBarProfile.self,from:JSONEncoder().encode(profile)).noteVelocity,77)
        XCTAssertEqual(TouchBarProfile(noteVelocity:0).normalized().noteVelocity,1)
        XCTAssertEqual(TouchBarProfile(noteVelocity:128).normalized().noteVelocity,127)
    }
}

extension TouchBarProfileTests {
    func testVisibleKeysRoundTripAndOldProfilesKeepEight() throws {
        let old=TouchBarProfile(baseNote:115)
        let encoded=try JSONEncoder().encode(old)
        XCTAssertEqual(try JSONDecoder().decode(TouchBarProfile.self,from:encoded).effectiveKeyCount,8)
        var profile=old
        profile.visibleKeyCount=13
        XCTAssertEqual(profile.pianoKeys.count,13)
        XCTAssertEqual(profile.pianoKeys.last?.note,127)
        XCTAssertEqual(try JSONDecoder().decode(TouchBarProfile.self,from:JSONEncoder().encode(profile)).effectiveKeyCount,13)
        profile.visibleKeyCount=Int.max
        XCTAssertEqual(profile.normalized().visibleKeyCount,13)
        profile.visibleKeyCount=Int.min
        XCTAssertEqual(profile.normalized().visibleKeyCount,2)
    }
    func testLayoutPresetsChangeZonesOnly() {
        var profile=TouchBarProfile(sustainMode:.hold,channel:9,baseNote:45,noteVelocity:77)
        profile.visibleKeyCount=5
        let original=profile
        for preset in TouchBarLayoutPreset.allCases {
            profile.zones=preset.zones
            XCTAssertEqual(profile.normalized().zones,preset.zones)
            var restored=profile
            restored.zones=original.zones
            XCTAssertEqual(restored,original)
        }
    }
}

extension TouchBarProfileTests {
    func testSynthOnlyProfileAndEmptyFallback() throws {
        var profile=TouchBarProfile(zones:[])
        let bank=try XCTUnwrap(TouchBarSynthBank(controls:[.init(name:"Attack",cc:73)]))
        profile.synthBank=bank
        XCTAssertTrue(profile.normalized().zones.isEmpty)
        let restored=try JSONDecoder().decode(TouchBarProfile.self,from:JSONEncoder().encode(profile))
        XCTAssertTrue(restored.normalized().zones.isEmpty)
        XCTAssertEqual(restored.effectiveSynthBank,bank)
        profile.synthBank = .init()
        XCTAssertEqual(profile.normalized().zones,[.keys])
    }
}

extension TouchBarProfileTests {
    func testLiveTiltRestoresSampleAfterManualRibbonRelease() {
        var handoff = LiveTiltManualHandoff()
        XCTAssertEqual(handoff.manualPosition(0.5, zone: .fretless, tiltZone: .pitchBend,
                                               livePosition: nil, releaseOnly: true), 0.5)
        XCTAssertNil(handoff.manualPosition(0.5, zone: .fretless, tiltZone: .pitchBend,
                                            livePosition: 0.75, releaseOnly: true))
        XCTAssertEqual(handoff.manualPosition(0.2, zone: .fretless, tiltZone: .pitchBend,
                                               livePosition: 0.75, releaseOnly: false), 0.2)
        XCTAssertEqual(handoff.manualPosition(0, zone: .vibrato, tiltZone: .pitchBend,
                                               livePosition: 0.75, releaseOnly: true), 0)
        XCTAssertEqual(handoff.manualPosition(0.5, zone: .pitchBend, tiltZone: .pitchBend,
                                               livePosition: 0.75, releaseOnly: true), 0.75)
        XCTAssertNil(handoff.restore(livePosition: 0.75))
    }

    func testLiveTiltScopedRestoreHonorsNewSamplesAndRetirement() {
        var handoff = LiveTiltManualHandoff()
        _ = handoff.manualPosition(0.2, zone: .expression, tiltZone: .expression,
                                   livePosition: 0.8, releaseOnly: false)
        XCTAssertEqual(handoff.restore(livePosition: 0.8), 0.8)
        XCTAssertNil(handoff.restore(livePosition: 0.8))

        _ = handoff.manualPosition(0.2, zone: .expression, tiltZone: .expression,
                                   livePosition: 0.8, releaseOnly: false)
        handoff.reset()
        XCTAssertNil(handoff.restore(livePosition: 0.6))

        _ = handoff.manualPosition(0.2, zone: .expression, tiltZone: .expression,
                                   livePosition: 0.6, releaseOnly: false)
        XCTAssertNil(handoff.restore(livePosition: nil))
        XCTAssertNil(handoff.restore(livePosition: 0.6))
        XCTAssertNil(handoff.manualPosition(.nan, zone: .expression, tiltZone: .expression,
                                            livePosition: 0.6, releaseOnly: false))
    }

    func testGuitarWahPresetPreservesChannelAndLayout() throws {
        var original = TouchBarProfile(zones: [.keys, .sustain], channel: 5)
        original.tiltInverted = true
        let preset = original.guitarWahPreset()
        XCTAssertEqual(preset.channel, 5)
        XCTAssertEqual(preset.zones, original.zones)
        XCTAssertEqual(preset.tiltTarget, .wah)
        XCTAssertEqual(preset.effectiveOutput, .midi)
        XCTAssertEqual(preset.normalizedTilt(70), 0)
        XCTAssertEqual(preset.normalizedTilt(95), 0.5)
        XCTAssertEqual(preset.normalizedTilt(120), 1)
        XCTAssertEqual(original.tiltTarget, .disabled)
    }

    func testReversedTiltPreservesOutputNeutralAndDecodesOldProfiles() throws {
        var profile = TouchBarProfile(tiltTarget: .wah, tiltMinDegrees: 70, tiltMaxDegrees: 120)
        let old = try JSONDecoder().decode(TouchBarProfile.self, from: JSONEncoder().encode(profile))
        XCTAssertNil(old.tiltInverted)
        profile.tiltInverted = true
        XCTAssertEqual(profile.normalizedTilt(70), 1)
        XCTAssertEqual(profile.normalizedTilt(120), 0)
        XCTAssertEqual(profile.normalizedTilt(20), 1)
        XCTAssertEqual(profile.normalizedTilt(175), 0)
        let neutral = try XCTUnwrap(profile.neutralTilt)
        XCTAssertEqual(neutral.angle, 120)
        XCTAssertEqual(neutral.value, 0)
        XCTAssertEqual(profile.normalizedTilt(neutral.angle), 0)
        XCTAssertEqual(try JSONDecoder().decode(TouchBarProfile.self, from: JSONEncoder().encode(profile)), profile)
    }
}

extension TouchBarProfileTests {
    func testTiltCurvesAreMonotonicAndNeutralIsInvertible() throws {
        for curve in TiltResponseCurve.allCases {
            for reversed in [false, true] {
                for target in TiltMIDITarget.allCases where target != .disabled {
                    var profile = TouchBarProfile(tiltTarget: target, tiltMinDegrees: 70, tiltMaxDegrees: 120)
                    profile.tiltCurve = curve; profile.tiltInverted = reversed
                    let neutral = try XCTUnwrap(profile.neutralTilt)
                    XCTAssertEqual(try XCTUnwrap(profile.normalizedTilt(neutral.angle)), neutral.value, accuracy: 0.000001)
                    let positions = try (70...120).map { try XCTUnwrap(profile.normalizedTilt(Double($0))) }
                    XCTAssertEqual(positions.first, reversed ? 1 : 0)
                    XCTAssertEqual(positions.last, reversed ? 0 : 1)
                    XCTAssertEqual(positions, positions.sorted(by: reversed ? (>) : (<)))
                    XCTAssertEqual(try JSONDecoder().decode(TouchBarProfile.self, from: JSONEncoder().encode(profile)), profile)
                }
            }
        }
    }

    func testLiveTiltSmoothingRejectsStaleAndResetsAcrossSessions() throws {
        var filter = TiltSampleFilter()
        XCTAssertEqual(filter.sample(0.2, at: 1, smoothing: .medium), 0.2)
        let next = try XCTUnwrap(filter.sample(0.8, at: 1.1, smoothing: .medium))
        XCTAssertGreaterThan(next, 0.2)
        XCTAssertLessThan(next, 0.8)
        XCTAssertNil(filter.sample(0.9, at: 1.1, smoothing: .medium))
        XCTAssertNil(filter.sample(.nan, at: 1.2, smoothing: .medium))
        XCTAssertEqual(filter.sample(1, at: 1.2, smoothing: .medium), 1)
        XCTAssertEqual(filter.sample(0.3, at: 2, smoothing: .medium), 0.3)
        filter.reset()
        XCTAssertEqual(filter.sample(0.7, at: 0, smoothing: .strong), 0.7)
        XCTAssertEqual(filter.sample(0.1, at: 0.1, smoothing: .off), 0.1)
    }
}

extension TouchBarProfileTests {
    func testTiltCalibrationBoundsAndInvalidSamples() throws {
        for (low, high, lower, upper) in [(Double.nan, .infinity, 90.0, 120.0),
                                           (-20, 200, 5, 175), (180, -10, 170, 175),
                                           (70, 72, 70, 75), (50, 135, 50, 135)] {
            let profile = TouchBarProfile(tiltTarget: .pitchBend, tiltMinDegrees: low, tiltMaxDegrees: high)
            let saved = profile.normalized()
            XCTAssertEqual(saved.tiltMinDegrees, lower)
            XCTAssertEqual(saved.tiltMaxDegrees, upper)
            XCTAssertEqual(profile.normalizedTilt(lower), 0)
            XCTAssertEqual(profile.normalizedTilt(upper), 1)
            let midpoint = (lower + upper) / 2
            XCTAssertEqual(profile.normalizedTilt(midpoint), 0.5)
            XCTAssertEqual(try XCTUnwrap(profile.neutralTilt).angle, midpoint)
            XCTAssertNil(profile.normalizedTilt(.nan))
        }
        XCTAssertNil(TouchBarProfile(tiltTarget: .disabled).normalizedTilt(100))
    }

    func testTiltSampleMappingMatchesFullProfileReference() {
        var profile = TouchBarProfile(zones: TouchBarZone.allCases, tiltTarget: .wah)
        profile.zones += [.keys, .sustain]
        profile.tiltInverted = true
        profile.tiltCurve = .softStart
        profile.setLiftBehavior(.returnToNeutral, for: .wah)
        let angles = (0..<8192).map { Double($0 % 181) }
        let clock = ContinuousClock()
        var reference = 0.0
        let full = clock.measure {
            for angle in angles {
                let p = profile.normalized()
                let position = min(1, max(0, (angle - p.tiltMinDegrees) / (p.tiltMaxDegrees - p.tiltMinDegrees)))
                reference += p.effectiveTiltCurve.output(p.tiltInverted == true ? 1 - position : position)
            }
        }
        var actual = 0.0
        let scalar = clock.measure {
            for angle in angles { actual += profile.normalizedTilt(angle) ?? -1 }
        }
        XCTAssertEqual(actual, reference)
        print("Tilt sample fixture 8192 angles: full profile \(full), calibrated range \(scalar)")
    }
}
