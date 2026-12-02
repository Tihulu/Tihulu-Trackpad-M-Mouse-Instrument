import Foundation
import Testing
@testable import NoSpeakerCore

private func keyWord(_ status: UInt32, _ first: UInt32, _ second: UInt32,
                     group: UInt32 = 2, channel: UInt32 = 4) -> UInt32 {
    (2 << 28) | (group << 24) | (status << 20) | (channel << 16) | (first << 8) | second
}

@Test func keyboardIngressScopesPhysicalInputAndPreservesOutputChannel() throws {
    let binding = try #require(PhysicalKeyboardIngress.Binding(generation: UUID(), sourceID: 7, group: 2, channel: 4))
    let stale = try #require(PhysicalKeyboardIngress.Binding(generation: UUID(), sourceID: 7, group: 2, channel: 4))
    let policy = try #require(PracticeKeyPolicy(intervals: [0,2,4,7,9], root: 60, mode: .locked))
    let filter = try #require(PhysicalKeyboardScaleLock(intervals: [0,2,4,7,9], root: 60, channel: 8, overrideToken: policy.togglingExactException(61)))
    #expect(PhysicalKeyboardIngress(binding: binding, filter: filter, confirmedReleased: false) == nil)
    var ingress = try #require(PhysicalKeyboardIngress(binding: binding, filter: filter, confirmedReleased: true))
    var sent: [SensorCommand] = []
    let sink: (SensorCommand) -> Bool = { sent.append($0); return true }
    let wrongGeneration = ingress.receive(word: keyWord(9,61,80), from: stale, send: sink)
    let wrongChannel = ingress.receive(word: keyWord(9,61,80,channel: 3), from: binding, send: sink)
    let wrongGroup = ingress.receive(word: keyWord(9,61,80,group: 1), from: binding, send: sink)
    let malformed = ingress.receive(word: keyWord(9,61,128), from: binding, send: sink)
    let muted = ingress.receive(word: keyWord(9,73,80), from: binding, send: sink)
    let attack = ingress.receive(word: keyWord(9,61,80), from: binding, send: sink)
    let release = ingress.receive(word: keyWord(8,61,45), from: binding, send: sink)
    #expect(wrongGeneration == .ignored && wrongChannel == .ignored && wrongGroup == .ignored)
    #expect(malformed == .invalid && muted == .muted)
    #expect(attack == .delivered && release == .delivered)
    #expect(sent == [.init(.init(.note,channel:8,number:61),value:80), .init(.init(.note,channel:8,number:61),value:0)])
}

@Test func keyboardIngressRetainsCleanupAndRejectsRearmWithHeldNotes() throws {
    let binding = try #require(PhysicalKeyboardIngress.Binding(generation: UUID(), sourceID: 7, group: 2, channel: 4))
    var filter = try #require(PhysicalKeyboardScaleLock(intervals: [0,2,4,7,9], root: 60))
    _ = filter.note(60,velocity:90,send:{_ in true})
    #expect(PhysicalKeyboardIngress(binding:binding,filter:filter,confirmedReleased:true) == nil)
    _ = filter.note(60,velocity:0,send:{_ in true})
    var ingress = try #require(PhysicalKeyboardIngress(binding:binding,filter:filter,confirmedReleased:true))
    _ = ingress.receive(word:keyWord(11,64,127),from:binding,send:{_ in true})
    _ = ingress.receive(word:keyWord(9,60,90),from:binding,send:{_ in true})
    let failed = ingress.stop(send:{_ in false})
    #expect(!failed && ingress.filter.pendingCleanup)
    let late = ingress.receive(word:keyWord(9,62,90),from:binding,send:{_ in true})
    #expect(late == .retired)
    var cleanup: [SensorCommand] = []
    let recovered = ingress.stop(send:{cleanup.append($0);return true})
    #expect(recovered)
    #expect(cleanup == [.init(.init(.note,number:60),value:0),.init(.init(.sustain),value:0)])
    #expect(PhysicalKeyboardIngress(binding:binding,filter:ingress.filter,confirmedReleased:true) == nil)
}

@Test func keyboardPreviewAndAdmissionAgreeForEveryKey() throws {
    let intervals = [0,2,4,7,9]
    let base = try #require(PracticeKeyPolicy(intervals:intervals,root:60,mode:.locked))
    let unlocked = try #require(PracticeKeyPolicy(intervals:intervals,root:60,mode:.locked,overrideToken:base.togglingException(61)))
    let token = unlocked.togglingExactException(73)
    let filter = try #require(PhysicalKeyboardScaleLock(intervals:intervals,root:60,overrideToken:token))
    #expect(filter.output(61) == .originalMIDI(61))
    #expect(filter.output(73) == .muted)
    #expect(filter.output(-1) == .unavailable)
    #expect(filter.output(128) == .unavailable)
    for note in 0...127 {
        switch filter.output(note) {
        case .tuned, .originalMIDI: #expect(filter.permits(note))
        case .muted, .unavailable: #expect(!filter.permits(note))
        }
    }
}

@Test func standardKeyboardIngressPreservesWheelModulationAndScopedCleanup() throws {
    let binding = try #require(PhysicalKeyboardIngress.Binding(generation: UUID(), sourceID: 7, group: 2, channel: 4))
    let filter = try #require(PhysicalKeyboardScaleLock(intervals: [0,2,4,7,9], root: 60, channel: 8))
    var ingress = try #require(PhysicalKeyboardIngress(binding: binding, filter: filter, confirmedReleased: true))
    let wheel = SensorDestination(.pitchBend, channel: 8)
    let mod = SensorDestination(.controlChange, channel: 8, number: 1)
    var wire: [SensorCommand] = []
    func output(_ command: SensorCommand) -> Bool { wire.append(command); return true }
    let attack = ingress.receive(word: keyWord(9,60,90), from: binding, send: output)
    let bend = ingress.receive(word: keyWord(14,0,80), from: binding, send: output)
    let vibrato = ingress.receive(word: keyWord(11,1,71), from: binding, send: output)
    let reserved = ingress.receive(word: keyWord(11,101,0), from: binding, send: output)
    let foreign = ingress.receive(word: keyWord(14,0,64,channel: 3), from: binding, send: output)
    #expect(attack == .delivered && bend == .delivered && vibrato == .delivered)
    #expect(reserved == .ignored && foreign == .ignored)
    #expect(wire == [.init(.init(.note,channel:8,number:60),value:90),
                     .init(wheel,value:10240), .init(mod,value:71)])
    let failed = ingress.stop(send: { _ in false })
    #expect(!failed && ingress.filter.pendingCleanup)
    wire.removeAll()
    let cleaned = ingress.stop(send: output)
    #expect(cleaned)
    #expect(wire.count == 3)
    #expect(wire.contains(.init(wheel,value:8192)))
    #expect(wire.contains(.init(mod,value:0)))
    #expect(wire.contains(.init(.init(.note,channel:8,number:60),value:0)))
}

@Test func standardKeyboardFailedNeutralRemainsOwnedUntilRetry() throws {
    let binding = try #require(PhysicalKeyboardIngress.Binding(generation: UUID(), sourceID: 7, group: 2, channel: 4))
    let filter = try #require(PhysicalKeyboardScaleLock(intervals: [0,2,4,7,9], root: 60))
    var ingress = try #require(PhysicalKeyboardIngress(binding: binding, filter: filter, confirmedReleased: true))
    let bend = ingress.receive(word: keyWord(14,0,80), from: binding, send: { _ in true })
    #expect(bend == .delivered)
    let failed = ingress.receive(word: keyWord(14,0,64), from: binding, send: { _ in false })
    #expect(failed == .failed && ingress.filter.pendingCleanup)
    var cleanup: [SensorCommand] = []
    let clean = ingress.stop(send: { cleanup.append($0); return true })
    #expect(clean && cleanup == [.init(.init(.pitchBend),value:8192)])
}

@Test func standardKeyboardFirstExplicitNeutralReachesReceiverOnceWithoutIdleDebt() throws {
    let binding = try #require(PhysicalKeyboardIngress.Binding(generation: UUID(), sourceID: 7, group: 2, channel: 4))
    let filter = try #require(PhysicalKeyboardScaleLock(intervals: [0,2,4,7,9], root: 60, channel: 8))
    var ingress = try #require(PhysicalKeyboardIngress(binding: binding, filter: filter, confirmedReleased: true))
    var wire: [SensorCommand] = []
    func output(_ command: SensorCommand) -> Bool { wire.append(command); return true }
    let first = ingress.receive(word: keyWord(11,11,127), from: binding, send: output)
    let duplicate = ingress.receive(word: keyWord(11,11,127), from: binding, send: output)
    let wheel = ingress.receive(word: keyWord(14,0,64), from: binding, send: output)
    #expect(first == .delivered && duplicate == .ignored && wheel == .delivered)
    #expect(ingress.filter.isIdle)
    #expect(wire == [.init(.init(.controlChange,channel:8,number:11),value:127),
                     .init(.init(.pitchBend,channel:8),value:8192)])
    let stop = ingress.stop(send: output)
    #expect(stop && wire.count == 2)
}

@Test func standardKeyboardFirstNeutralFailureRetainsScopedDebt() throws {
    let binding = try #require(PhysicalKeyboardIngress.Binding(generation: UUID(), sourceID: 7, group: 2, channel: 4))
    let filter = try #require(PhysicalKeyboardScaleLock(intervals: [0,2,4,7,9], root: 60, channel: 8))
    var ingress = try #require(PhysicalKeyboardIngress(binding: binding, filter: filter, confirmedReleased: true))
    let failed = ingress.receive(word: keyWord(11,7,127), from: binding, send: { _ in false })
    #expect(failed == .failed && ingress.filter.pendingCleanup)
    var wire: [SensorCommand] = []
    let clean = ingress.stop { wire.append($0); return true }
    #expect(clean && wire == [.init(.init(.controlChange,channel:8,number:7),value:127)])
}
