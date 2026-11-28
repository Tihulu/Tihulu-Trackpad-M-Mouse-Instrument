import Testing
@testable import NoSpeakerCore

@Test(arguments: [false, true])
func readySongPublicSessionUnaffectedByBusyIndependentOwner(loop: Bool) throws {
    var legacy = try #require(TrackpadSongStepSession(stepCount: 2, loop: loop))
    var explicit = try #require(TrackpadSongStepSession(stepCount: 2, loop: loop))
    var owner = try #require(TrackpadSongCoordinator(stepCount: 2, loop: loop))
    _ = owner.observe(sequence: 0, contacts: [])
    let result = owner.observe(sequence: 1, contacts: [1])
    let outstanding = try #require(result)
    for (index, contacts) in [[], [4], [4], [], [5], [], [6], [], [7]].enumerated() {
        let sequence = UInt64(index + 2)
        let original = legacy.observe(sequence: sequence, contacts: contacts)
        let policy = explicit.observe(sequence: sequence, contacts: contacts, valid: true, allowStart: true)
        #expect(original == policy)
        #expect(legacy.nextStep == explicit.nextStep)
        _ = owner.observe(sequence: sequence, contacts: contacts)
        #expect(owner.pending == outstanding)
        #expect(owner.nextStep == 1)
    }
    #expect(legacy.nextStep == 2)
    owner.abandon()
    #expect(owner.state == .cleanupRequired)
    #expect(!legacy.isClosed)
    #expect(!explicit.isClosed)
}

@Test func readySongReleaseWaitRequiresFreshNeutralWithoutBlockingOtherOwner() throws {
    var first = try #require(TrackpadSongCoordinator(stepCount: 3))
    var second = try #require(TrackpadSongCoordinator(stepCount: 3))
    _ = first.observe(sequence: 1, contacts: [])
    let started = first.observe(sequence: 2, contacts: [1])
    let start = try #require(started)
    _ = first.acknowledge(start, succeeded: true)
    let released = first.observe(sequence: 3, contacts: [])
    let release = try #require(released)
    let blocked = first.observe(sequence: 4, contacts: [2])
    #expect(blocked == nil)
    _ = second.observe(sequence: 1, contacts: [])
    let independent = second.observe(sequence: 2, contacts: [1])
    #expect(independent?.action == .start(step: 0))
    _ = first.acknowledge(release, succeeded: true)
    let held = first.observe(sequence: 5, contacts: [2])
    #expect(held == nil)
    #expect(first.nextStep == 1)
    _ = first.observe(sequence: 6, contacts: [])
    let next = first.observe(sequence: 7, contacts: [2])
    #expect(next?.action == .start(step: 1))
    #expect(second.pending == independent)
}
