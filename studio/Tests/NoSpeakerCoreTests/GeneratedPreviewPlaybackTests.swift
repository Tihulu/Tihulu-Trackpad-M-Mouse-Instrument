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

@Test func generatedPreviewCanCompleteRepeatedCyclesWithoutResidualNotes() throws {
    var config = MelodicPatternGenerator.Configuration()
    config.bars = 4
    config.gate = 1
    config.density = 100
    let clip = try GeneratedPreviewPlayback.clip(MelodicPatternGenerator.generate(config))
    let schedule = try MIDIClipSchedule(clip)
    var ledger = MIDIClipNoteLedger()
    for _ in 0..<3 {
        for event in schedule.events {
            let delivered = ledger.deliver(event.command, send: { _ in true })
            #expect(delivered)
        }
        #expect(ledger.outstanding.isEmpty)
    }
    let first = try #require(schedule.events.first(where: { $0.isNoteOn }))
    let start = ledger.deliver(first.command, send: { _ in true })
    #expect(start)
    let cleaned = ledger.releaseAll(send: { _ in true })
    #expect(cleaned)
    #expect(ledger.outstanding.isEmpty)
}

@Test func acidBassPreviewBalancesAccentSlideRepeatAndRest() throws {
    let sequence = NoteSequence(length: 32, steps: [
        .init(index: 0, midi: 36, velocity: 0.4),
        .init(index: 1, midi: 36, velocity: 1, gate: 1),
        .init(index: 2, midi: 43, velocity: 0.8),
        .init(index: 4, midi: 45, velocity: 0.5),
        .init(index: 15, midi: 46, velocity: 0.5),
        .init(index: 16, midi: 48, velocity: 1)
    ])
    let plain = try GeneratedPreviewPlayback.clip(sequence)
    let acid = try GeneratedPreviewPlayback.acidBassClip(sequence)
    let sliding = try GeneratedPreviewPlayback.acidBassClip(sequence, slide: true)
    #expect(plain.notes.map(\.duration) == acid.notes.map(\.duration))
    #expect(acid.notes.map(\.velocity) == [100, 99, 99, 64, 64, 127])
    #expect(sliding.notes.map(\.start) == plain.notes.map(\.start))
    #expect(sliding.notes.map(\.pitch) == plain.notes.map(\.pitch))
    #expect(sliding.notes[1].duration == 270)
    for index in [0, 2, 3, 4, 5] {
        #expect(sliding.notes[index] == acid.notes[index])
    }
    let schedule = try MIDIClipSchedule(sliding)
    let target = try #require(schedule.events.firstIndex { $0.isNoteOn && $0.command.destination.number == 43 })
    let oldRelease = try #require(schedule.events.dropFirst(target + 1).first { !$0.isNoteOn })
    #expect(oldRelease.command.destination.number == 36)
    #expect(oldRelease.tick == 510)

    var ledger = MIDIClipNoteLedger()
    for event in schedule.events.prefix(target + 1) {
        let delivered = ledger.deliver(event.command, send: { _ in true })
        #expect(delivered)
    }
    #expect(ledger.outstanding.count == 2)
    let cleaned = ledger.releaseAll(send: { _ in true })
    #expect(cleaned)
    #expect(ledger.outstanding.isEmpty)
}

@Test func acidBassOverlapEndsBeforeShortTargetGate() throws {
    let sequence = NoteSequence(steps: [
        .init(index: 0, midi: 36),
        .init(index: 1, midi: 43, gate: 0.05)
    ])
    let clip = try GeneratedPreviewPlayback.acidBassClip(sequence, slide: true)
    #expect(clip.notes.map(\.duration) == [251, 12])
}
