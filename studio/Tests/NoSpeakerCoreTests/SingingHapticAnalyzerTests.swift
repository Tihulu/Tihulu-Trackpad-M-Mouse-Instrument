import Foundation
import XCTest
@testable import NoSpeakerCore

final class SingingHapticAnalyzerTests: XCTestCase {
    private func tone(_ hz: Double, rate: Double = 16000, harmonic: Bool = false) -> [Float] {
        let step = 2 * Double.pi * hz / rate
        return (0..<Int(rate * 0.12)).map { i in
            let x = step * Double(i)
            let a = 0.22 * sin(x)
            let b = 0.4 * sin(2 * x)
            let c = 0.15 * sin(3 * x)
            return Float(harmonic ? a + b + c : 0.5 * sin(x))
        }
    }

    func testPitchAcrossRatesAndMicrotonalStep() throws {
        for rate in [8000.0, 16000, 44100, 48000, 96000, 192000] {
            for hz in [110.0, 160, 220, 220 * pow(2, 1.0 / 53), 440, 880, 1100] {
                for harmonic in [false, true] {
                    let samples = tone(hz, rate: rate, harmonic: harmonic)
                    // One representative window per case keeps debug CI bounded.
                    let window = Int((rate * SingingHapticAnalyzer.windowSeconds).rounded())
                    let estimate = try XCTUnwrap(SingingHapticAnalyzer.estimate(samples.prefix(window), sampleRate: rate))
                    let actual = try XCTUnwrap(estimate.fundamentalHz)
                    XCTAssertLessThan(abs(1200 * log2(actual / hz)), 15, "\(rate), \(hz), \(harmonic)")
                    let frame = try XCTUnwrap(SingingHapticAnalyzer.frame(estimate, level: 0.4))
                    XCTAssertEqual(frame.tones.first?.frequencyHz, actual)
                    XCTAssertLessThanOrEqual(frame.tones.count, 3)
                }
            }
        }
    }

    func testSilenceLowPitchAndSafety() throws {
        for value: Float in [0, 0.4] {
            let result = try SingingHapticAnalyzer.analyze(Array(repeating: value, count: 1600), sampleRate: 16000)
            XCTAssertTrue(result.allSatisfy { $0.estimate.fundamentalHz == nil && $0.frame == nil })
        }
        let low = try SingingHapticAnalyzer.analyze(tone(80), sampleRate: 16000)
        XCTAssertTrue(low.allSatisfy { $0.estimate.fundamentalHz != nil && $0.frame == nil })
        let estimate = try XCTUnwrap(SingingHapticAnalyzer.estimate(tone(440).prefix(640), sampleRate: 16000))
        XCTAssertNil(SingingHapticAnalyzer.frame(estimate, level: .nan))
        XCTAssertNil(SingingHapticAnalyzer.frame(estimate, level: 1, safety: .init(minFrequencyHz: 500)))
        XCTAssertNil(SingingHapticAnalyzer.frame(estimate, level: 1, safety: .init(maxLevel: 2)))
        let safe = try XCTUnwrap(SingingHapticAnalyzer.frame(estimate, level: 1, safety: .init(maxLevel: 0.3, maxTonesPerFrame: 1)))
        XCTAssertEqual(safe.level, 0.3)
        XCTAssertEqual(safe.tones.count, 1)
    }

    func testInvalidCancellationAndFileProfile() throws {
        XCTAssertThrowsError(try SingingHapticAnalyzer.analyze([0], sampleRate: 16000))
        XCTAssertThrowsError(try SingingHapticAnalyzer.analyze(tone(440), sampleRate: .infinity))
        var invalid = tone(440)
        invalid[0] = .nan
        XCTAssertThrowsError(try SingingHapticAnalyzer.analyze(invalid, sampleRate: 16000))
        let cancellation = VoiceRenderCancellation()
        cancellation.cancel()
        XCTAssertThrowsError(try SingingHapticAnalyzer.analyze(tone(440), sampleRate: 16000, cancellation: cancellation))
        let samples = tone(440)
        let expected = try SingingHapticAnalyzer.events(SingingHapticAnalyzer.analyze(samples, sampleRate: 16000))
        XCTAssertEqual(HapticSignalProcessor.hapticEvents(samples: samples, sampleRate: 16000, profile: .singingVoice), expected)
    }

    func testLivePacketBoundariesAndSilence() throws {
        let samples = tone(220 * pow(2, 1.0 / 53), harmonic: true)
        var whole = LiveSpeechProcessor(sampleRate: 16000, profile: .singingVoice, automaticGain: false)
        var split = LiveSpeechProcessor(sampleRate: 16000, profile: .singingVoice, automaticGain: false)
        let expected = whole.append(samples)
        let parts = split.append(Array(samples.prefix(317))) + split.append(Array(samples.dropFirst(317)))
        XCTAssertEqual(parts, expected)
        XCTAssertEqual(expected.count, (samples.count - 640) / 160 + 1)
        XCTAssertTrue(expected.allSatisfy { $0 != nil })
        let quiet = split.append(Array(repeating: 0, count: 1600))
        XCTAssertTrue(quiet.suffix(4).allSatisfy { $0 == nil })
    }
}
