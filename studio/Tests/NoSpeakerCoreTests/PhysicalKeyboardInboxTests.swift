import Foundation
import Testing
@testable import NoSpeakerCore

private func binding() throws -> PhysicalKeyboardIngress.Binding {
    try #require(.init(generation:UUID(),sourceID:17,group:0,channel:0))
}
@Test func keyboardInboxPreservesOrderAndRejectsWrongGeneration() throws {
    let source = try binding()
    let stale = try binding()
    let inbox = PhysicalKeyboardInbox(binding:source)
    #expect(inbox.offer([0x20903c64],from:stale,at:1) == .ignored)
    #expect(inbox.offer([0x20903c64,0x20b0407f],from:source,at:2) == .accepted)
    #expect(inbox.offer([0x20803c00],from:source,at:3) == .accepted)
    #expect(inbox.drain(now:4) == .words([0x20903c64,0x20b0407f,0x20803c00]))
    #expect(inbox.drain(now:5) == .words([]))
    inbox.retire()
    #expect(inbox.offer([0x20903c64],from:source,at:6) == .retired)
    #expect(inbox.drain(now:7) == .retired)
}
@Test func keyboardInboxOverflowAndStaleTrafficFailClosed() throws {
    let source = try binding()
    let inbox = PhysicalKeyboardInbox(binding:source)
    #expect(inbox.offer(Array(repeating:0x20903c64,count:256),from:source,at:10) == .accepted)
    #expect(inbox.offer([0x20803c00],from:source,at:11) == .retired)
    #expect(inbox.drain(now:12) == .retired)
    let expired = PhysicalKeyboardInbox(binding:source)
    #expect(expired.offer([0x20903c64],from:source,at:10) == .accepted)
    #expect(expired.drain(now:10+PhysicalKeyboardInbox.maximumAgeNS) == .retired)
    let reversed = PhysicalKeyboardInbox(binding:source)
    #expect(reversed.offer([0x20903c64],from:source,at:10) == .accepted)
    #expect(reversed.offer([0x20803c00],from:source,at:9) == .retired)
    let future = PhysicalKeyboardInbox(binding:source)
    #expect(future.offer([0x20903c64],from:source,at:10) == .accepted)
    #expect(future.drain(now:9) == .retired)
    let malformed = PhysicalKeyboardInbox(binding:source)
    #expect(malformed.offer([0x40903c64],from:source,at:10) == .retired)
}

@Test func splitKeyboardBurstKeepsWorldNotesWheelModulationAndPedalInOrder() throws {
    let source = try binding()
    let preset = try #require(WorldTuningLibrary.preset(id: "tr.rast"))
    let filter = try #require(PhysicalKeyboardScaleLock(world: preset, root: 60, channel: 0, mode: .locked,
        keyPermissions: [60: true], centOverrides: [60: 25], nativeLogicSustain: true))
    var ingress = try #require(PhysicalKeyboardIngress(binding: source, filter: filter, confirmedReleased: true))
    let inbox = PhysicalKeyboardInbox(ingress: ingress)
    let ignored: [UInt32] = [
        0x21903c64, 0x20913c64, 0x20813c00, 0x20b1407f,
        0x20a03c64, 0x20d04000, 0x20c00300, 0x20b0107f
    ]
    let otherMessages = (0..<224).map { ignored[$0 % ignored.count] }
    let selected: [UInt32] = [
        0x20903c64, 0x20e00050, 0x20b00149, 0x20b0405f,
        0x20803c00, 0x20b04000, 0x20e00040, 0x20b00100
    ]
    for (index, word) in selected.enumerated() {
        let outcome = inbox.offer(otherMessages + [word], from: source, at: UInt64(index + 1))
        try #require(outcome == .accepted)
    }
    guard case .words(let words) = inbox.drain(now: 9) else {
        Issue.record("The selected keyboard retired while other MIDI zones were playing.")
        return
    }
    #expect(words == selected)
    var sent: [SensorCommand] = []
    func output(_ command: SensorCommand) -> Bool { sent.append(command); return true }
    for word in words {
        let result = ingress.receive(word: word, from: source, send: output)
        #expect(result == .delivered)
    }
    let tuned = try #require(PhysicalKeyboardScaleMap.pitchBend(cents: 25, rangeSemitones: 2))
    let note = SensorDestination(.note, channel: 1, number: 60)
    let tuning = SensorDestination(.pitchBend, channel: 1)
    let wheel = SensorDestination(.pitchBend, channel: 0)
    let modulation = SensorDestination(.controlChange, channel: 0, number: 1)
    let pedal = SensorDestination(.sustain, channel: 0)
    #expect(sent == [
        .init(tuning, value: tuned), .init(note, value: 100), .init(wheel, value: 10240),
        .init(modulation, value: 73), .init(pedal, value: 95), .init(note, value: 0),
        .init(pedal, value: 0), .init(wheel, value: 8192), .init(modulation, value: 0)
    ])
    #expect(ingress.filter.heldInputNotes.isEmpty)
    sent.removeAll()
    let stopped = ingress.stop(send: output)
    #expect(stopped && sent == [.init(tuning, value: 8192)])
}

@Test func unrelatedKeyboardTrafficUsesNeitherQueueSpaceNorReceiptTime() throws {
    let source = try binding()
    let inbox = PhysicalKeyboardInbox(binding: source)
    let extra: UInt32 = 0x20e10050
    let press: UInt32 = 0x20903c64
    let release: UInt32 = 0x20803c00
    let full = PhysicalKeyboardInbox.capacity
    #expect(inbox.offer(Array(repeating: extra, count: full), from: source, at: 1) == .ignored)
    let start = 1 + PhysicalKeyboardInbox.maximumAgeNS
    #expect(inbox.offer(Array(repeating: press, count: full - 1), from: source, at: start) == .accepted)
    #expect(inbox.offer([extra], from: source, at: start - 1) == .ignored)
    #expect(inbox.offer([extra], from: source, at: start + 10) == .ignored)
    let mixed = Array(repeating: extra, count: full - 1) + [release]
    #expect(inbox.offer(mixed, from: source, at: start + 1) == .accepted)
    #expect(inbox.offer([extra], from: source, at: start + 2) == .ignored)
    #expect(inbox.drain(now: start + 3) == .words(Array(repeating: press, count: full - 1) + [release]))
    let tooLarge = PhysicalKeyboardInbox(binding: source)
    #expect(tooLarge.offer(Array(repeating: extra, count: full + 1), from: source, at: 1) == .retired)
    let malformed = PhysicalKeyboardInbox(binding: source)
    #expect(malformed.offer([press, extra, 0x40903c64], from: source, at: 1) == .retired)
    #expect(malformed.drain(now: 2) == .retired)
}

@Test func keyboardInboxUsesTheArmedReceiversExpressionPolicy() throws {
    let source = try binding()
    let preset = try #require(WorldTuningLibrary.preset(id: "tr.rast"))
    let expressive: [UInt32] = [0x20e00050, 0x20b00140, 0x20b00440, 0x20b00740, 0x20b00b40, 0x20b04a40]
    let edges: [UInt32] = [0x20903c64, 0x20b0407f, 0x20903c00, 0x20b04000]
    let unsupported: [UInt32] = [0x20a03c64, 0x20d04000, 0x20c00300, 0x20b01040, 0x20903c80]
    let standard = try #require(PhysicalKeyboardScaleLock(intervals: [0,4,7], root: 60))
    let legacy = try #require(PhysicalKeyboardScaleLock(world: preset, root: 60, channel: 0, mode: .locked))
    let logic = try #require(PhysicalKeyboardScaleLock(world: preset, root: 60, channel: 0, mode: .locked,
        centOverrides: [:], nativeLogicSustain: true))
    let mpe = try #require(PhysicalKeyboardScaleLock(world: preset, root: 60, channel: 0, mode: .locked,
        centOverrides: [:], nativeMPEPerformance: true))
    for (filter, passesExpression) in [(standard, true), (legacy, false), (logic, true), (mpe, true)] {
        var ingress = try #require(PhysicalKeyboardIngress(binding: source, filter: filter, confirmedReleased: true))
        let inbox = PhysicalKeyboardInbox(ingress: ingress)
        #expect(inbox.offer(unsupported, from: source, at: 1) == .ignored)
        #expect(inbox.offer(expressive + edges, from: source, at: 2) == .accepted)
        #expect(inbox.drain(now: 3) == .words((passesExpression ? expressive : []) + edges))
        let invalid = ingress.receive(word: 0x20903c80, from: source) { _ in
            Issue.record("An invalid velocity produced a MIDI command.")
            return false
        }
        #expect(invalid == .invalid)
    }
}
