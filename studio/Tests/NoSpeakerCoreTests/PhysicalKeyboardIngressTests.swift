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

@Test func standardFirstPedalUpClearsTheSelectedOutputOnceAndProtectsAHelperPedal() throws {
    let binding = try #require(PhysicalKeyboardIngress.Binding(generation: UUID(), sourceID: 7, group: 2, channel: 4))
    let filter = try #require(PhysicalKeyboardScaleLock(intervals: [0,2,4,7,9], root: 60, channel: 8))
    let fresh = try #require(PhysicalKeyboardIngress(binding: binding, filter: filter, confirmedReleased: true))
    let up = keyWord(11, 64, 0)
    let pedal = SensorDestination(.sustain, channel: 8)
    var wire: [SensorCommand] = []
    func output(_ command: SensorCommand) -> Bool { wire.append(command); return true }

    var solo = fresh
    let idleHelper = solo.setAttachedPedal(.helper, value: 0, send: output)
    let first = solo.receive(word: up, from: binding, send: output)
    let duplicate = solo.receive(word: up, from: binding, send: output)
    #expect(idleHelper == .ignored && first == .delivered && duplicate == .ignored)
    #expect(solo.filter.isIdle && wire == [.init(pedal, value: 0)])

    var shared = fresh
    wire.removeAll()
    _ = shared.setAttachedPedal(.helper, value: 127, send: output)
    let protected = shared.receive(word: up, from: binding, send: output)
    _ = shared.setAttachedPedal(.helper, value: 0, send: output)
    #expect(protected == .ignored && wire == [.init(pedal, value: 127), .init(pedal, value: 0)])

    var failed = fresh
    let result = failed.receive(word: up, from: binding, send: { _ in false })
    #expect(result == .failed && failed.filter.pendingCleanup)
    wire.removeAll()
    let clean = failed.stop(send: output)
    #expect(clean && wire == [.init(pedal, value: 0)])
}

@Test func standardKeyboardAndHelpersShareTheFrozenOutputOnEveryChannel() throws {
    let patch = try #require(MusicianQuickStart.controllerDrumsHelper.patch(helperChannel: 3))
    var gamepad = try #require(WorldGamepadRouting(patch: patch, target: .standard))
    let projected = gamepad.project(.init(.init(.pitchBend, channel: 3), value: 10000))
    guard case .controls(let padValues) = projected else {
        Issue.record("Gamepad bend did not produce keyboard controls")
        return
    }
    let drum = gamepad.project(.init(.init(.note, channel: 9, number: 36), value: 90))
    #expect(drum == .drum)
    let wheel = SensorDestination(.pitchBend)
    for channel in 0..<16 {
        let binding = try #require(PhysicalKeyboardIngress.Binding(generation: UUID(), sourceID: 7, group: 2, channel: 4))
        let filter = try #require(PhysicalKeyboardScaleLock(intervals: [0,2,4,7,9], root: 60, channel: channel))
        var ingress = try #require(PhysicalKeyboardIngress(binding: binding, filter: filter, confirmedReleased: true))
        var wire: [SensorCommand] = []
        func send(_ command: SensorCommand) -> Bool { wire.append(command); return true }

        _ = ingress.receive(word: keyWord(9,60,93), from: binding, send: send)
        _ = ingress.replaceAttachedControls(.gamepad, values: padValues, send: send)
        _ = ingress.replaceAttachedControls(.helper, values: [wheel: .init(12000, neutral: 8192)], send: send)
        _ = ingress.receive(word: keyWord(14,0,100), from: binding, send: send)
        _ = ingress.receive(word: keyWord(11,1,77), from: binding, send: send)
        _ = ingress.receive(word: keyWord(14,0,64), from: binding, send: send)
        _ = ingress.replaceAttachedControls(.helper, values: [:], send: send)
        _ = ingress.replaceAttachedControls(.gamepad, values: [:], send: send)
        _ = ingress.receive(word: keyWord(11,64,100), from: binding, send: send)
        _ = ingress.setAttachedPedal(.helper, value: 127, send: send)
        _ = ingress.setAttachedPedal(.gamepad, value: 127, send: send)
        _ = ingress.receive(word: keyWord(8,60,0), from: binding, send: send)
        _ = ingress.receive(word: keyWord(11,64,0), from: binding, send: send)
        _ = ingress.setAttachedPedal(.helper, value: 0, send: send)
        #expect(wire.last?.destination.kind == .note)
        _ = ingress.setAttachedPedal(.gamepad, value: 0, send: send)
        let clean = ingress.stop(send: send)

        #expect(clean && wire.allSatisfy { $0.destination.channel == channel })
        #expect(wire.filter { $0.destination.kind == .pitchBend }.map(\.value) == [10000,12000,12800,12000,10000,8192])
        #expect(wire.filter { $0.destination.kind == .sustain }.map(\.value) == [127,0])
        #expect(wire.filter { $0.destination.kind == .note }.map(\.value) == [93,0])
        #expect(wire.filter { $0.destination.kind == .controlChange }.map(\.value) == [77,0])
    }
}

@Test func standardHelperRejectsForeignTargetsAndRetriesOnlyItsOwnFailedOutput() throws {
    let binding = try #require(PhysicalKeyboardIngress.Binding(generation: UUID(), sourceID: 7, group: 2, channel: 4))
    let filter = try #require(PhysicalKeyboardScaleLock(intervals: [0,2,4,7,9], root: 60, channel: 5))
    var ingress = try #require(PhysicalKeyboardIngress(binding: binding, filter: filter, confirmedReleased: true))
    var wire: [SensorCommand] = []
    func send(_ command: SensorCommand) -> Bool { wire.append(command); return true }
    let wheel = SensorDestination(.pitchBend)
    let gain = SensorDestination(.controlChange, number: 11)
    let legacy = ingress.replaceWorldLogicControls(.helper, values: [wheel: .init(9000, neutral: 8192)], send: send)
    let foreign = ingress.replaceAttachedControls(.helper,
        values: [.init(.controlChange, channel: 5, number: 11): .init(45, neutral: 127)], send: send)
    let reserved = ingress.replaceAttachedControls(.helper, values: [.init(.controlChange, number: 101): .init(1, neutral: 0)], send: send)
    let expired = ingress.replaceAttachedControls(.gamepad, values: [wheel: .init(10000, neutral: 8192)], permits: { false }, send: send)
    #expect(legacy == .ignored && foreign == .invalid && reserved == .invalid && expired == .invalid && wire.isEmpty)
    _ = ingress.replaceAttachedControls(.helper, values: [gain: .init(45, neutral: 127, preserveOnRelease: true)], send: send)
    _ = ingress.receive(word: keyWord(11,11,127), from: binding, send: send)
    #expect(wire.map(\.value) == [45])
    _ = ingress.replaceAttachedControls(.helper, values: [:], send: send)
    let failed = ingress.receive(word: keyWord(11,11,127), from: binding, send: { _ in false })
    let late = ingress.setAttachedPedal(.gamepad, value: 127, send: send)
    #expect(failed == .failed && late == .retired && ingress.filter.pendingCleanup)
    let clean = ingress.stop(send: send)
    #expect(clean && wire == [.init(.init(.controlChange, channel: 5, number: 11), value: 45),
                              .init(.init(.controlChange, channel: 5, number: 11), value: 127)])
}

@Test func heldKeysFollowTheSelectedKeyboardAndExcludeMutedKeysAndPedalTails() throws {
    let standard = try #require(PhysicalKeyboardScaleLock(intervals: [0,1,7], root: 60, channel: 5))
    let hicaz = try #require(WorldTuningLibrary.preset(id: "tr.hicaz-a"))
    let world = try #require(PhysicalKeyboardScaleLock(world: hicaz, root: 60, channel: 5,
        mode: .locked, centOverrides: [:], nativeMPEPerformance: true))
    for initial in [standard, world] {
        var keyboard = initial
        var output: [SensorCommand] = []
        func send(_ command: SensorCommand) -> Bool { output.append(command); return true }
        _ = keyboard.note(61, velocity: 90, send: send)
        _ = keyboard.note(60, velocity: 80, send: send)
        _ = keyboard.note(62, velocity: 70, send: send)
        #expect(keyboard.heldInputNotes == [60,61])
        _ = keyboard.sustain(127, send: send)
        _ = keyboard.note(61, velocity: 0, send: send)
        #expect(keyboard.heldInputNotes == [60])
        _ = keyboard.note(60, velocity: 0, send: send)
        #expect(keyboard.heldInputNotes.isEmpty)
        let before = output.count
        _ = keyboard.sustain(0, send: send)
        #expect(output.count > before && keyboard.heldInputNotes.isEmpty)
    }
}
