import Testing
@testable import NoSpeakerCore

private func zeroToneFrame(_ tones: [HapticTone], duration: Double = 18) -> HapticFrame {
    .init(tones: tones, durationMS: duration, level: 0.5)
}

@Test(arguments: Array(1...5))
func liveHapticSilentSlotsDoNotSuppressDistinctAttacks(count: Int) throws {
    let silent = (0..<count).map { HapticTone(frequencyHz: 660 + Double($0)*100, amplitude: 0) }
    let held = zeroToneFrame([.init(frequencyHz: 440)] + silent)
    let attack = zeroToneFrame([.init(frequencyHz: 660)], duration: 12)
    let mixed = try #require(LiveHapticFrameSelection.select(held: held, attack: attack))
    #expect(mixed.tones.map(\.frequencyHz) == [440, 660])
    #expect(mixed.tones.allSatisfy { $0.amplitude > 0 })
    #expect(mixed.durationMS == 12)
}

@Test func liveHapticSoloFramesDropSilentSlotsButKeepGainAndTiming() {
    let frame = zeroToneFrame([.init(frequencyHz: 440, amplitude: 0), .init(frequencyHz: 880, amplitude: 0.25)])
    let expected = zeroToneFrame([.init(frequencyHz: 880, amplitude: 0.25)])
    #expect(LiveHapticFrameSelection.select(held: frame, attack: nil) == expected)
    #expect(LiveHapticFrameSelection.select(held: nil, attack: frame) == expected)
}

@Test func liveHapticSilentMalformedToneStillRejectsWholeSource() {
    let invalid = zeroToneFrame([.init(frequencyHz: .nan, amplitude: 0), .init(frequencyHz: 880)])
    let valid = zeroToneFrame([.init(frequencyHz: 440)])
    #expect(LiveHapticFrameSelection.select(held: invalid, attack: nil) == nil)
    #expect(LiveHapticFrameSelection.select(held: invalid, attack: valid) == valid)
    #expect(LiveHapticFrameSelection.select(held: valid, attack: invalid) == valid)
}
