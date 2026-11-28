import Testing
@testable import NoSpeakerCore

@Test func readySongDeadlineDoesNotRefreshOnInputOrForeignReceipt() throws {
    var owner = try #require(TrackpadSongTimedOwner(stepCount: 2, receiptTimeoutNS: 10))
    var other = try #require(TrackpadSongTimedOwner(stepCount: 2, receiptTimeoutNS: 10))
    _ = owner.observe(now: 0, sequence: 0, contacts: [])
    let first = owner.observe(now: 1, sequence: 1, contacts: [1])
    let start = try #require(first)
    _ = other.observe(now: 0, sequence: 0, contacts: [])
    let otherStart = other.observe(now: 1, sequence: 1, contacts: [1])
    let foreign = try #require(otherStart)
    _ = owner.observe(now: 5, sequence: 2, contacts: [1])
    _ = owner.acknowledge(now: 10, command: foreign, succeeded: true)
    #expect(owner.receiptDeadline == 11)
    owner.poll(now: 11)
    #expect(owner.state == .cleanupRequired)
    #expect(owner.possibleSoundingStep == 0)
    let stale = owner.acknowledge(now: 12, command: start, succeeded: true)
    #expect(stale == nil)
    #expect(other.pending == foreign)
}

@Test func readySongTimelyStartAndReleaseGetSeparateDeadlines() throws {
    var owner = try #require(TrackpadSongTimedOwner(stepCount: 2, receiptTimeoutNS: 10))
    _ = owner.observe(now: 0, sequence: 0, contacts: [])
    let first = owner.observe(now: 1, sequence: 1, contacts: [1])
    let start = try #require(first)
    _ = owner.observe(now: 2, sequence: 2, contacts: [])
    let next = owner.acknowledge(now: 10, command: start, succeeded: true)
    let release = try #require(next)
    #expect(release.action == .release(step: 0))
    #expect(owner.receiptDeadline == 20)
    _ = owner.acknowledge(now: 19, command: release, succeeded: true)
    #expect(owner.state == .idle)
    #expect(owner.receiptDeadline == nil)
    #expect(owner.possibleSoundingStep == nil)
}

@Test func readySongDeadlineRegressionAndOverflowFailClosed() throws {
    #expect(TrackpadSongTimedOwner(stepCount: 2, receiptTimeoutNS: 0) == nil)
    var owner = try #require(TrackpadSongTimedOwner(stepCount: 2, receiptTimeoutNS: 10))
    _ = owner.observe(now: 100, sequence: 0, contacts: [])
    _ = owner.observe(now: 101, sequence: 1, contacts: [1])
    owner.poll(now: 100)
    #expect(owner.state == .cleanupRequired)
    #expect(owner.possibleSoundingStep == 0)
    var overflow = try #require(TrackpadSongTimedOwner(stepCount: 2, receiptTimeoutNS: 10))
    _ = overflow.observe(now: UInt64.max - 2, sequence: 0, contacts: [])
    let command = overflow.observe(now: UInt64.max - 1, sequence: 1, contacts: [1])
    #expect(command == nil)
    #expect(overflow.state == .cleanupRequired)
    #expect(overflow.pending == nil)
}
