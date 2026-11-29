#if os(macOS)
import Foundation
import Testing
import NoSpeakerCore
@testable import NoSpeakerMac

@Test func readySongMIDIFileReadsBoundedSnapshotAndRejectsSpecialPaths() throws {
    let fm = FileManager.default
    let root = fm.temporaryDirectory.appendingPathComponent(UUID().uuidString)
    try fm.createDirectory(at: root, withIntermediateDirectories: false)
    defer { try? fm.removeItem(at: root) }
    let file = root.appendingPathComponent("test.mid")
    let clip = MIDIClip(bpm: 120, length: 960, notes: [.init(start: 0, duration: 480, channel: 2, pitch: 60, velocity: 88)])
    try MIDIClipWriter.encode(clip).write(to: file)
    let parsed = try ReadySongMIDIFile.load(file)
    let phrase = try TrackpadSongMIDIImport.phrase(parsed: parsed, sourceChannel: 2, outputChannel: 4)
    #expect(phrase.notes == [.init(pitch: 60, velocity: 88)])
    #expect(throws: ReadySongMIDIFile.Failure.notRegular) { try ReadySongMIDIFile.load(root) }
    let link = root.appendingPathComponent("link.mid")
    try fm.createSymbolicLink(at: link, withDestinationURL: file)
    #expect(throws: ReadySongMIDIFile.Failure.cannotOpen) { try ReadySongMIDIFile.load(link) }
    let large = root.appendingPathComponent("large.mid")
    try Data(repeating: 0, count: TrackpadSongMIDIImport.maximumBytes + 1).write(to: large)
    #expect(throws: TrackpadSongMIDIImport.Failure.oversized) { try ReadySongMIDIFile.load(large) }
}
#endif
