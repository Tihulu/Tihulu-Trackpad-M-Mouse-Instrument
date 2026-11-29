import Testing
@testable import NoSpeakerCore

@Test func readySongMIDIPhraseMapsRepeatedNotesAndExactScopedRelease() throws {
    let phrase = try #require(TrackpadSongMIDIPhrase(notes: [
        .init(pitch: 60, velocity: 45), .init(pitch: 60, velocity: 100), .init(pitch: 67, velocity: 70)
    ], channel: 3))
    let a = try #require(phrase.command(for: .start(step: 0)))
    let b = try #require(phrase.command(for: .start(step: 1)))
    let release = try #require(phrase.cleanupCommand(possibleSoundingStep: 1))
    #expect(a.destination == b.destination)
    #expect(a.value == 45)
    #expect(b.value == 100)
    #expect(release.destination == b.destination)
    #expect(release.value == 0)
    #expect(release.destination.channel == 3)
    #expect(release.destination.number == 60)
    #expect(phrase.cleanupCommand(possibleSoundingStep: nil) == nil)
    #expect(phrase.command(for: .start(step: -1)) == nil)
    #expect(phrase.command(for: .release(step: 3)) == nil)
}

@Test func readySongMIDIPhraseRejectsInvalidNotesAndChannels() {
    #expect(TrackpadSongMIDIPhrase(notes: [], channel: 0) == nil)
    #expect(TrackpadSongMIDIPhrase(notes: [.init(pitch: 128, velocity: 1)], channel: 0) == nil)
    #expect(TrackpadSongMIDIPhrase(notes: [.init(pitch: 60, velocity: 0)], channel: 0) == nil)
    #expect(TrackpadSongMIDIPhrase(notes: [.init(pitch: 60, velocity: 128)], channel: 0) == nil)
    #expect(TrackpadSongMIDIPhrase(notes: [.init(pitch: 60, velocity: 1)], channel: 16) == nil)
}

@Test func readySongMIDIPhraseTimedOwnerFailureRetainsExactNoteOff() throws {
    let phrase = try #require(TrackpadSongMIDIPhrase(notes: [.init(pitch: 64, velocity: 90)], channel: 7))
    var owner = try #require(TrackpadSongTimedOwner(stepCount: phrase.notes.count, receiptTimeoutNS: 10))
    _ = owner.observe(now: 0, sequence: 0, contacts: [])
    let issued = owner.observe(now: 1, sequence: 1, contacts: [0])
    let start = try #require(issued)
    let note = try #require(phrase.command(for: start.action))
    owner.poll(now: 11)
    #expect(owner.state == .cleanupRequired)
    let cleanup = try #require(phrase.cleanupCommand(possibleSoundingStep: owner.possibleSoundingStep))
    #expect(cleanup.destination == note.destination)
    #expect(cleanup.value == 0)
    let stale = owner.acknowledge(now: 12, command: start, succeeded: true)
    #expect(stale == nil)
}
