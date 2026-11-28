import Foundation
import Testing
@testable import NoSpeakerCore

@Test func readySongGateLatchesReleaseBeforeStartReceipt() throws {
    var gate = TrackpadSongReceiptGate()
    let receiptResult1 = gate.submit(.start(step: 2))
    let start = try #require(receiptResult1)
    let receiptResult2 = gate.submit(.release(step: 2))
    #expect(receiptResult2 == nil)
    let receiptResult3 = gate.submit(.start(step: 3))
    #expect(receiptResult3 == nil)
    let receiptResult4 = gate.acknowledge(start, succeeded: true)
    let release = try #require(receiptResult4)
    #expect(release.action == .release(step: 2))
    let receiptResult5 = gate.acknowledge(start, succeeded: true)
    #expect(receiptResult5 == nil)
    #expect(gate.state == .awaitingRelease)
    let receiptResult6 = gate.submit(.start(step: 3))
    #expect(receiptResult6 == nil)
    let receiptResult7 = gate.acknowledge(release, succeeded: true)
    #expect(receiptResult7 == nil)
    #expect(gate.state == .idle)
    #expect(gate.possibleSoundingStep == nil)
    let receiptResult8 = gate.submit(.start(step: 3))
    #expect(receiptResult8 != nil)
}

@Test(arguments: [false, true])
func readySongGateFailedReceiptPreservesCleanupDebt(failRelease: Bool) throws {
    var gate = TrackpadSongReceiptGate()
    let receiptResult9 = gate.submit(.start(step: 1))
    let start = try #require(receiptResult9)
    var failed = start
    if failRelease {
        let receiptResult10 = gate.acknowledge(start, succeeded: true)
        #expect(receiptResult10 == nil)
        let receiptResult11 = gate.submit(.release(step: 1))
        failed = try #require(receiptResult11)
    }
    let receiptResult12 = gate.acknowledge(failed, succeeded: false)
    #expect(receiptResult12 == nil)
    #expect(gate.state == .cleanupRequired)
    #expect(gate.possibleSoundingStep == 1)
    let receiptResult13 = gate.acknowledge(failed, succeeded: true)
    #expect(receiptResult13 == nil)
    let receiptResult14 = gate.submit(.start(step: 2))
    #expect(receiptResult14 == nil)
    let receiptResult15 = gate.retire()
    #expect(receiptResult15 == nil)
    #expect(gate.state == .cleanupRequired)
}

@Test func readySongGateRetirementAndForeignReceiptFence() throws {
    var gate = TrackpadSongReceiptGate()
    var other = TrackpadSongReceiptGate()
    let receiptResult16 = gate.submit(.start(step: 0))
    let start = try #require(receiptResult16)
    let receiptResult17 = other.submit(.start(step: 0))
    let foreign = try #require(receiptResult17)
    let receiptResult18 = gate.acknowledge(foreign, succeeded: true)
    #expect(receiptResult18 == nil)
    #expect(gate.state == .awaitingStart)
    let receiptResult19 = gate.retire()
    #expect(receiptResult19 == nil)
    let receiptResult20 = gate.acknowledge(start, succeeded: true)
    let release = try #require(receiptResult20)
    let receiptResult21 = gate.acknowledge(release, succeeded: true)
    #expect(receiptResult21 == nil)
    #expect(gate.state == .retired)
    let receiptResult22 = gate.submit(.start(step: 0))
    #expect(receiptResult22 == nil)
}

@Test func readySongGateAbandonFencesLateReceiptAndInvalidSteps() throws {
    var gate = TrackpadSongReceiptGate()
    let receiptResult23 = gate.submit(.start(step: -1))
    #expect(receiptResult23 == nil)
    let receiptResult24 = gate.submit(.start(step: 4096))
    #expect(receiptResult24 == nil)
    let receiptResult25 = gate.submit(.start(step: 0))
    let start = try #require(receiptResult25)
    gate.abandon()
    #expect(gate.state == .cleanupRequired)
    #expect(gate.possibleSoundingStep == 0)
    let receiptResult26 = gate.acknowledge(start, succeeded: true)
    #expect(receiptResult26 == nil)
    let receiptResult27 = gate.submit(.release(step: 0))
    #expect(receiptResult27 == nil)
    let receiptResult28 = gate.submit(.start(step: 1))
    #expect(receiptResult28 == nil)
}
