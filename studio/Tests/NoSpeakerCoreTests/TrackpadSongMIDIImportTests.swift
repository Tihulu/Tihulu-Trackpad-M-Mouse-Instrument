import Foundation
import Testing
@testable import NoSpeakerCore

@Test func readySongImportSelectsExplicitChannelAndPreservesRepeatedNotes() throws {
    let clip = MIDIClip(bpm: 120, length: 960, notes: [
        .init(start: 480, duration: 240, channel: 2, pitch: 64, velocity: 70),
        .init(start: 0, duration: 240, channel: 2, pitch: 64, velocity: 55),
        .init(start: 0, duration: 480, channel: 3, pitch: 50, velocity: 80)])
    let data = try MIDIClipWriter.encode(clip)
    let phrase = try TrackpadSongMIDIImport.phrase(data: data, sourceChannel: 2, outputChannel: 5)
    #expect(phrase.channel == 5)
    #expect(phrase.notes == [.init(pitch: 64, velocity: 55), .init(pitch: 64, velocity: 70)])
    #expect(throws: TrackpadSongMIDIImport.Failure.emptyChannel) {
        try TrackpadSongMIDIImport.phrase(data: data, sourceChannel: 4, outputChannel: 5)
    }
}

@Test func readySongImportRejectsChordsAndOverlapsRatherThanFlattening() throws {
    for start in [0, 120] {
        let clip = MIDIClip(bpm: 120, length: 960, notes: [
            .init(start: 0, duration: 240, channel: 0, pitch: 60, velocity: 80),
            .init(start: start, duration: 240, channel: 0, pitch: 67, velocity: 90)])
        let data = try MIDIClipWriter.encode(clip)
        #expect(throws: TrackpadSongMIDIImport.Failure.overlappingNotes) {
            try TrackpadSongMIDIImport.phrase(data: data, sourceChannel: 0, outputChannel: 0)
        }
    }
}

@Test func readySongImportRejectsInvalidChannelAndOversizedData() {
    #expect(throws: TrackpadSongMIDIImport.Failure.oversized) {
        try TrackpadSongMIDIImport.phrase(data: Data(repeating: 0, count: TrackpadSongMIDIImport.maximumBytes + 1),
            sourceChannel: 0, outputChannel: 0)
    }
    #expect(throws: TrackpadSongMIDIImport.Failure.invalidChannel) {
        try TrackpadSongMIDIImport.phrase(data: Data(), sourceChannel: 16, outputChannel: 0)
    }
}

@Test func readySongImportRejectsMalformedParsedNotes() {
    let parsed = ParsedMIDIFile(notes: [.init(startSeconds: .nan, durationSeconds: 1, channel: 0, note: 60, velocity: 80)], durationSeconds: 1)
    #expect(throws: TrackpadSongMIDIImport.Failure.invalidNote) {
        try TrackpadSongMIDIImport.phrase(parsed: parsed, sourceChannel: 0, outputChannel: 0)
    }
}
