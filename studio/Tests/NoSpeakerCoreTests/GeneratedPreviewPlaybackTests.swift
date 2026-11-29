import Testing
@testable import NoSpeakerCore

@Test(arguments: [1, 4, 16])
func generatedFullPreviewPreservesExportTempoLengthVelocityAndGate(bars: Int) throws {
    var config = MelodicPatternGenerator.Configuration()
    config.bars = bars
    config.bpm = 137
    config.gate = 0.42
    config.velocity = 0.63
    let generated = try MelodicPatternGenerator.generate(config)
    let playback = try GeneratedPreviewPlayback.clip(generated)
    #expect(playback == (try MIDIClip.melody(generated)))
    #expect(playback.bpm == 137)
    #expect(playback.length == bars * 4 * MIDIClip.ppq)
    #expect(playback.notes.count == generated.steps.count)
    let schedule = try MIDIClipSchedule(playback)
    #expect(schedule.length == playback.length)
    #expect(schedule.events.count == playback.notes.count * 2)
}

@Test func generatedPreviewRejectsMalformedGridBeforeTransport() {
    let malformed = NoteSequence(length: 17, steps: [.init(index: 0, midi: 60)])
    #expect(throws: FrozenSequencerPattern.ValidationError.invalidGrid) {
        try GeneratedPreviewPlayback.clip(malformed)
    }
    let duplicate = NoteSequence(steps: [.init(index: 0, midi: 60), .init(index: 0, midi: 61)])
    #expect(throws: FrozenSequencerPattern.ValidationError.duplicateStep) {
        try GeneratedPreviewPlayback.clip(duplicate)
    }
}
