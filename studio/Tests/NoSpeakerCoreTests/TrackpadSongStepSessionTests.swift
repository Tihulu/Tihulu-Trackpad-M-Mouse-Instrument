import Testing
@testable import NoSpeakerCore

@Test(arguments: [false, true])
func songTouchRequiresNeutralAndAdvancesOnlyOnFreshEdge(loop: Bool) throws {
    var session = try #require(TrackpadSongStepSession(stepCount: 2, loop: loop))
    #expect(session.observe(sequence: 1, contacts: [4]).isEmpty)
    #expect(session.observe(sequence: 2, contacts: []).isEmpty)
    #expect(session.observe(sequence: 3, contacts: [4]) == [.start(step: 0)])
    #expect(session.observe(sequence: 4, contacts: [4]).isEmpty)
    #expect(session.observe(sequence: 5, contacts: []) == [.release(step: 0)])
    #expect(session.observe(sequence: 6, contacts: [4]) == [.start(step: 1)])
    #expect(session.observe(sequence: 7, contacts: []) == [.release(step: 1)])
    #expect(session.observe(sequence: 8, contacts: [4]) == (loop ? [.start(step: 0)] : []))
    #expect(session.close() == (loop ? [.release(step: 0)] : []))
    #expect(session.observe(sequence: 9, contacts: []).isEmpty)
    #expect(session.observe(sequence: 10, contacts: [4]).isEmpty)
    #expect(session.close().isEmpty)
}

@Test(arguments: [[2], [1, 2], [-1], [1, 1]])
func songTouchMalformedOrSubstitutedContactRequiresRearm(contacts: [Int]) throws {
    var session = try #require(TrackpadSongStepSession(stepCount: 3))
    #expect(session.observe(sequence: 1, contacts: []).isEmpty)
    #expect(session.observe(sequence: 2, contacts: [1]) == [.start(step: 0)])
    #expect(session.observe(sequence: 3, contacts: contacts) == [.release(step: 0)])
    #expect(session.observe(sequence: 4, contacts: [1]).isEmpty)
    #expect(session.observe(sequence: 5, contacts: [], valid: false).isEmpty)
    #expect(session.observe(sequence: 6, contacts: [1]).isEmpty)
    #expect(session.observe(sequence: 7, contacts: []).isEmpty)
    #expect(session.observe(sequence: 8, contacts: [1]) == [.start(step: 1)])
    #expect(session.interrupt() == [.release(step: 1)])
    #expect(session.interrupt().isEmpty)
}

@Test func songTouchStaleFramesAndClosedSessionsCannotAdvance() throws {
    var session = try #require(TrackpadSongStepSession(stepCount: 4))
    #expect(session.observe(sequence: 100, contacts: []).isEmpty)
    #expect(session.observe(sequence: 101, contacts: [1]) == [.start(step: 0)])
    #expect(session.observe(sequence: 99, contacts: []).isEmpty)
    #expect(session.observe(sequence: 101, contacts: [], valid: false).isEmpty)
    #expect(session.observe(sequence: 102, contacts: [1]).isEmpty)
    #expect(session.close() == [.release(step: 0)])
    #expect(session.nextStep == 1)
    #expect(session.observe(sequence: .max, contacts: []).isEmpty)
    #expect(session.nextStep == 1)
}

@Test func songTouchBoundsAndLongRepeatedSamples() throws {
    for count in [Int.min, 0, 4097, Int.max] { #expect(TrackpadSongStepSession(stepCount: count) == nil) }
    var session = try #require(TrackpadSongStepSession(stepCount: 4096))
    #expect(session.observe(sequence: 0, contacts: []).isEmpty)
    #expect(session.observe(sequence: 1, contacts: [7]) == [.start(step: 0)])
    for sequence in 2...10_000 { #expect(session.observe(sequence: UInt64(sequence), contacts: [7]).isEmpty) }
    #expect(session.nextStep == 1)
    #expect(session.observe(sequence: 10_001, contacts: []) == [.release(step: 0)])
}
