import Foundation
import Testing
@testable import NoSpeakerCore

@Test func readySongGateLatchesReleaseBeforeStartReceipt() throws {
    var gate = TrackpadSongReceiptGate()
    let start = try #require(gate.submit(.start(step: 2)))
    #expect(gate.submit(.release(step: 2)) == nil)
    #expect(gate.submit(.start(step: 3)) == nil)
    let release = try #require(gate.acknowledge(start, succeeded: true))
    #expect(release.action == .release(step: 2))
    #expect(gate.acknowledge(start, succeeded: true) == nil)
    #expect(gate.state == .awaitingRelease)
    #expect(gate.submit(.start(step: 3)) == nil)
    #expect(gate.acknowledge(release, succeeded: true) == nil)
    #expect(gate.state == .idle)
    #expect(gate.possibleSoundingStep == nil)
    #expect(gate.submit(.start(step: 3)) != nil)
}

@Test(arguments: [false, true])
func readySongGateFailedReceiptPreservesCleanupDebt(failRelease: Bool) throws {
    var gate = TrackpadSongReceiptGate()
    let start = try #require(gate.submit(.start(step: 1)))
    var failed = start
    if failRelease {
        #expect(gate.acknowledge(start, succeeded: true) == nil)
        failed = try #require(gate.submit(.release(step: 1)))
    }
    #expect(gate.acknowledge(failed, succeeded: false) == nil)
    #expect(gate.state == .cleanupRequired)
    #expect(gate.possibleSoundingStep == 1)
    #expect(gate.acknowledge(failed, succeeded: true) == nil)
    #expect(gate.submit(.start(step: 2)) == nil)
    #expect(gate.retire() == nil)
    #expect(gate.state == .cleanupRequired)
}

@Test func readySongGateRetirementAndForeignReceiptFence() throws {
    var gate = TrackpadSongReceiptGate()
    var other = TrackpadSongReceiptGate()
    let start = try #require(gate.submit(.start(step: 0)))
    let foreign = try #require(other.submit(.start(step: 0)))
    #expect(gate.acknowledge(foreign, succeeded: true) == nil)
    #expect(gate.state == .awaitingStart)
    #expect(gate.retire() == nil)
    let release = try #require(gate.acknowledge(start, succeeded: true))
    #expect(gate.acknowledge(release, succeeded: true) == nil)
    #expect(gate.state == .retired)
    #expect(gate.submit(.start(step: 0)) == nil)
}

@Test func readySongGateAbandonFencesLateReceiptAndInvalidSteps() throws {
    var gate = TrackpadSongReceiptGate()
    #expect(gate.submit(.start(step: -1)) == nil)
    #expect(gate.submit(.start(step: 4096)) == nil)
    let start = try #require(gate.submit(.start(step: 0)))
    gate.abandon()
    #expect(gate.state == .cleanupRequired)
    #expect(gate.possibleSoundingStep == 0)
    #expect(gate.acknowledge(start, succeeded: true) == nil)
    #expect(gate.submit(.release(step: 0)) == nil)
    #expect(gate.submit(.start(step: 1)) == nil)
}
