import Testing
@testable import NoSpeakerCore

private enum ClickContact: Hashable, Sendable {
    case trackpad(Int)
    case mouse(Int)
}

@Test func physicalNoteClickKeepsOneContactAndRequiresANewEdgeAfterRelease() {
    var gate = PhysicalClickNoteGate<ClickContact>()
    let first = ClickContact.trackpad(1)
    let other = ClickContact.mouse(1)
    gate.begin(now: 10)
    gate.observe(.single(first), receipt: 10.01, now: 10.01)
    #expect(gate.ownedContact == nil)
    gate.button(true, receipt: 10.02, now: 10.03)
    #expect(gate.ownedContact == first)
    gate.observe(.single(first), receipt: 10.04, now: 10.04)
    #expect(gate.ownedContact == first)
    gate.observe(.ambiguous, receipt: 10.05, now: 10.05)
    #expect(gate.ownedContact == nil)
    gate.observe(.single(other), receipt: 10.06, now: 10.06)
    gate.button(true, receipt: 10.07, now: 10.07)
    #expect(gate.ownedContact == nil)
    gate.button(false, receipt: 10.08, now: 10.08)
    gate.button(true, receipt: 10.09, now: 10.1)
    #expect(gate.ownedContact == other)
    gate.button(false, receipt: 10.11, now: 10.3)
    #expect(gate.ownedContact == nil)
}

@Test func physicalNoteClickRejectsMissingAmbiguousAndStaleEvidence() {
    typealias Gate = PhysicalClickNoteGate<ClickContact>
    for evidence: Gate.Evidence in [.idle, .ambiguous, .unavailable] {
        var gate = Gate()
        gate.begin(now: 0)
        gate.observe(evidence, receipt: 0.01, now: 0.01)
        gate.button(true, receipt: 0.02, now: 0.02)
        #expect(gate.ownedContact == nil)
    }
    for (observation, edge, now) in [(0.02, 0.01, 0.03), (0, 0.34, 0.35), (0, 0, 0.1)] as [(Double, Double, Double)] {
        var gate = Gate()
        gate.begin(now: 0)
        gate.observe(.single(.trackpad(1)), receipt: observation, now: observation)
        gate.button(true, receipt: edge, now: now)
        #expect(gate.ownedContact == nil)
    }
}

@Test func physicalNoteClickRetiresOnLiftReplacementLossAndExpiry() {
    typealias Gate = PhysicalClickNoteGate<ClickContact>
    for evidence: Gate.Evidence in [.idle, .single(.trackpad(2)), .unavailable] {
        var gate = Gate()
        gate.begin(now: 0)
        gate.observe(.single(.trackpad(1)), receipt: 0.01, now: 0.01)
        gate.button(true, receipt: 0.02, now: 0.02)
        #expect(gate.ownedContact == .trackpad(1))
        gate.observe(evidence, receipt: 0.03, now: 0.03)
        #expect(gate.ownedContact == nil)
    }
    var gate = Gate()
    gate.begin(now: 0)
    gate.observe(.single(.trackpad(1)), receipt: 0, now: 0)
    gate.button(true, receipt: 0.01, now: 0.01)
    gate.expire(now: 0.349)
    #expect(gate.ownedContact == .trackpad(1))
    gate.expire(now: 0.35)
    #expect(gate.ownedContact == nil)
    gate.observe(.single(.trackpad(1)), receipt: 0.36, now: 0.36)
    #expect(gate.ownedContact == nil)
}

@Test func physicalNoteClickRejectsOldSessionsAndOutOfOrderInput() {
    var gate = PhysicalClickNoteGate<ClickContact>()
    gate.begin(now: 1)
    gate.observe(.single(.trackpad(1)), receipt: 0.99, now: 1.01)
    gate.button(true, receipt: 0.99, now: 1.01)
    #expect(gate.ownedContact == nil)
    gate.observe(.single(.trackpad(2)), receipt: 1.01, now: 1.01)
    gate.observe(.single(.trackpad(1)), receipt: 1.005, now: 1.02)
    gate.button(true, receipt: 1.02, now: 1.02)
    gate.button(false, receipt: 1.015, now: 1.03)
    #expect(gate.ownedContact == .trackpad(2))
    gate.button(false, receipt: .nan, now: 1.03)
    #expect(gate.ownedContact == nil)
    gate.observe(.single(.trackpad(2)), receipt: 1.04, now: 1.04)
    gate.button(true, receipt: 1.05, now: 1.05)
    #expect(gate.ownedContact == nil)
}
