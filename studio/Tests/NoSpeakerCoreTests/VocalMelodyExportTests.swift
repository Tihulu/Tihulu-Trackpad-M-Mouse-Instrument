import Testing
@testable import NoSpeakerCore

@Test func vocalMelodyExportPreservesRepeatsRestsAndTiming() throws {
    let clip = MIDIClip(bpm: 127, length: 960, notes: [
        .init(start: 0, duration: 120, channel: 0, pitch: 60, velocity: 80),
        .init(start: 120, duration: 120, channel: 0, pitch: 60, velocity: 85),
        .init(start: 480, duration: 240, channel: 0, pitch: 64, velocity: 96)
    ])
    let exported = try VocalMelodyExport.encode(clip)
    let standard = try MIDIClipWriter.encode(clip)
    #expect(exported == standard)
}

@Test func vocalMelodyExportRejectsSlidesAndMixedChannels() throws {
    let sequence = NoteSequence(length: 16, steps: [
        .init(index: 0, midi: 60),
        .init(index: 1, midi: 64)
    ])
    let sliding = try GeneratedPreviewPlayback.acidBassClip(sequence, slide: true)
    #expect(throws: VocalMelodyExport.Failure.overlappingNotes) {
        try VocalMelodyExport.encode(sliding)
    }

    var mixed = try MIDIClip.melody(sequence)
    mixed.notes[1].channel = 1
    #expect(throws: VocalMelodyExport.Failure.multipleChannels) {
        try VocalMelodyExport.encode(mixed)
    }
}
