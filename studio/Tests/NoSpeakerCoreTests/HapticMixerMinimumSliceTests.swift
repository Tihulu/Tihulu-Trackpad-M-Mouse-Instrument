import Testing
@testable import NoSpeakerCore

private func minimumSliceFrame(_ hz: Double, duration: Double) -> HapticFrame {
    .init(tones: [.init(frequencyHz: hz)], durationMS: duration, level: 0.5)
}

@Test(arguments: [0.0, 0.1, 1, 2, 60, 1000, 86400, 1_000_000])
func mixerRendersRepresentableMinimumSliceAtSubmission(origin: Double) throws {
    var mixer = HapticFrameMixer()
    let lease = mixer.begin(.touch)
    let accepted = mixer.submit(minimumSliceFrame(440, duration: 0.5), from: lease, now: origin)
    #expect(accepted)
    let rendered = mixer.render(now: origin, sliceMS: 0.5)
    let output = try #require(rendered)
    #expect(output.durationMS == 0.5)
    #expect(output.tones.map(\.frequencyHz) == [440])
    let expired = mixer.render(now: origin + 0.0005)
    #expect(expired == nil)
}

@Test(arguments: [false, true])
func mixerUnrenderableTailDoesNotBlockOtherSource(exclusive: Bool) throws {
    var mixer = HapticFrameMixer()
    let short = mixer.begin(.speech, mode: exclusive ? .exclusive : .continuous)
    let long = mixer.begin(.touch)
    let shortAccepted = mixer.submit(minimumSliceFrame(880, duration: 1), from: short, now: 1)
    #expect(shortAccepted)
    let longAccepted = mixer.submit(minimumSliceFrame(440, duration: 20), from: long, now: 1)
    #expect(longAccepted)
    let rendered = mixer.render(now: 1.00075)
    let output = try #require(rendered)
    #expect(output.tones.map(\.frequencyHz) == [440])
    #expect(output.durationMS == 18)
    let afterExpiry = mixer.render(now: 1.001)
    #expect(afterExpiry?.tones.map(\.frequencyHz) == [440])
    let refreshed = mixer.submit(minimumSliceFrame(880, duration: 10), from: short, now: 1.002)
    #expect(refreshed)
    let renderedAgain = mixer.render(now: 1.002)
    let resumed = try #require(renderedAgain)
    #expect(Set(resumed.tones.map(\.frequencyHz)) == (exclusive ? [880] : [440, 880]))
}

@Test func mixerUnresolvableMinimumSliceDoesNotRender() {
    let origin = 1e16
    var mixer = HapticFrameMixer()
    let lease = mixer.begin(.touch)
    let accepted = mixer.submit(minimumSliceFrame(440, duration: 120), from: lease, now: origin)
    #expect(accepted)
    let rendered = mixer.render(now: origin)
    #expect(rendered == nil)
}
