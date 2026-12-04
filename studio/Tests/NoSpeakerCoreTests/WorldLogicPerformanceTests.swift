import Foundation
import Testing
@testable import NoSpeakerCore

@Test func worldLogicMasterControlsNeverReplaceThreeMemberTunings() throws {
    let rast = try #require(WorldTuningLibrary.preset(id: "tr.rast"))
    let filter = try #require(PhysicalKeyboardScaleLock(world: rast, root: 60, channel: 0, mode: .locked,
        keyPermissions: [60: true, 64: true, 67: true],
        centOverrides: [60: 25, 64: -37.5, 67: 70], nativeLogicSustain: true))
    let binding = try #require(PhysicalKeyboardIngress.Binding(generation: UUID(), sourceID: 1, group: 0, channel: 0))
    var ingress = try #require(PhysicalKeyboardIngress(binding: binding, filter: filter, confirmedReleased: true))
    var sent: [SensorCommand] = []
    func output(_ command: SensorCommand) -> Bool { sent.append(command); return true }
    for note in [60, 64, 67] {
        let attack = ingress.receive(word: 0x20900064 | (UInt32(note) << 8), from: binding, send: output)
        #expect(attack == .delivered)
    }
    #expect(sent.count == 6)
    let attacks = sent
    #expect(Set(attacks.filter { $0.destination.kind == .pitchBend }.map(\.destination.channel)) == [1, 2, 3])
    sent.removeAll()
    let wheel = SensorDestination(.pitchBend, channel: 0)
    let mod = SensorDestination(.controlChange, channel: 0, number: 1)
    let helper = ingress.replaceWorldLogicControls(.helper,
        values: [wheel: .init(12000, neutral: 8192), mod: .init(60, neutral: 0)], send: output)
    #expect(helper == .delivered)
    #expect(sent.count == 2)
    #expect(sent.allSatisfy { $0.destination.channel == 0 })
    sent.removeAll()
    let physical = ingress.receive(word: 0x20e00050, from: binding, send: output)
    #expect(physical == .delivered)
    #expect(sent == [.init(wheel, value: 10240)])
    let center = ingress.receive(word: 0x20e00040, from: binding, send: output)
    #expect(center == .delivered)
    #expect(sent.last == .init(wheel, value: 12000))
    let lift = ingress.replaceWorldLogicControls(.helper, values: [:], send: output)
    #expect(lift == .delivered)
    #expect(sent.contains(.init(wheel, value: 8192)))
    #expect(sent.contains(.init(mod, value: 0)))
    #expect(sent.allSatisfy { $0.destination.channel == 0 })
    sent.removeAll()
    for note in [60, 64, 67] {
        let release = ingress.receive(word: 0x20800000 | (UInt32(note) << 8), from: binding, send: output)
        #expect(release == .delivered)
    }
    #expect(sent == attacks.filter { $0.destination.kind == .note }.map { .init($0.destination, value: 0) })
}

@Test func worldLogicPedalsCombineWithoutStealingOrLosingHalfPedal() throws {
    let preset = try #require(WorldTuningLibrary.preset(id: "tr.rast"))
    var filter = try #require(PhysicalKeyboardScaleLock(world: preset, root: 60, channel: 0, mode: .locked,
        centOverrides: [:], nativeLogicSustain: true))
    let pedal = SensorDestination(.sustain, channel: 0)
    var sent: [SensorCommand] = []
    func output(_ command: SensorCommand) -> Bool { sent.append(command); return true }
    _ = filter.sustain(93, send: output)
    _ = filter.setWorldLogicPedal(.helper, value: 127, send: output)
    _ = filter.setWorldLogicPedal(.helper, value: 0, send: output)
    _ = filter.setWorldLogicPedal(.touchBar, value: 127, send: output)
    _ = filter.sustain(0, send: output)
    _ = filter.setWorldLogicPedal(.touchBar, value: 0, send: output)
    #expect(sent == [93, 127, 93, 127, 0].map { .init(pedal, value: $0) })
    #expect(filter.isIdle)
}

@Test func worldLogicRejectsMemberAndRPNAndRetainsFailedMasterCleanup() throws {
    let preset = try #require(WorldTuningLibrary.preset(id: "tr.rast"))
    var filter = try #require(PhysicalKeyboardScaleLock(world: preset, root: 60, channel: 0, mode: .locked,
        centOverrides: [:], nativeLogicSustain: true))
    let wheel = SensorDestination(.pitchBend, channel: 0)
    var sent: [SensorCommand] = []
    var permitsNeutral = false
    func output(_ command: SensorCommand) -> Bool {
        sent.append(command)
        return permitsNeutral || command != .init(wheel, value: 8192)
    }
    let member = filter.replaceWorldLogicControls(.helper,
        values: [.init(.pitchBend, channel: 2): .init(9000, neutral: 8192)], send: output)
    #expect(member == .invalid)
    let range = filter.replaceWorldLogicControls(.helper,
        values: [wheel: .init(9000, neutral: 8192, bendRange: 2)], send: output)
    #expect(range == .invalid)
    let reserved = filter.replaceWorldLogicControls(.helper,
        values: [.init(.controlChange, channel: 0, number: 101): .init(1, neutral: 0)], send: output)
    #expect(reserved == .invalid)
    let denied = filter.replaceWorldLogicControls(.helper,
        values: [wheel: .init(9000, neutral: 8192)], permits: { false }, send: output)
    #expect(denied == .invalid)
    #expect(sent.isEmpty)
    #expect(!filter.retired)
    let active = filter.replaceWorldLogicControls(.helper,
        values: [wheel: .init(9000, neutral: 8192)], send: output)
    #expect(active == .delivered)
    let failed = filter.replaceWorldLogicControls(.helper, values: [:], send: output)
    #expect(failed == .failed)
    #expect(filter.retired)
    #expect(filter.pendingCleanup)
    permitsNeutral = true
    let clean = filter.stop(send: output)
    #expect(clean)
    #expect(!filter.pendingCleanup)
    #expect(sent.last == .init(wheel, value: 8192))
}

@Test func legacyWorldMPEIgnoresNewMasterControls() throws {
    let preset = try #require(WorldTuningLibrary.preset(id: "tr.rast"))
    var filter = try #require(PhysicalKeyboardScaleLock(world: preset, root: 60, channel: 0, mode: .locked))
    var sent: [SensorCommand] = []
    let result = filter.replaceWorldLogicControls(.helper,
        values: [.init(.pitchBend, channel: 0): .init(9000, neutral: 8192)]) { sent.append($0); return true }
    #expect(result == .ignored)
    #expect(sent.isEmpty)
}

@Test func heldWorldKeyKeepsMemberAcrossRepeatedOtherHandChanges() throws {
    let rast = try #require(WorldTuningLibrary.preset(id: "tr.rast"))
    let keys = [57, 72, 74, 76]
    for nativePedal in [false, true] {
        var filter = try #require(PhysicalKeyboardScaleLock(world: rast, root: 60, channel: 0, mode: .locked,
            keyPermissions: Dictionary(uniqueKeysWithValues: keys.map { ($0, true) }),
            centOverrides: [57: 25, 72: -40, 74: 35, 76: -20], nativeLogicSustain: nativePedal))
        var sent: [SensorCommand] = []
        func output(_ command: SensorCommand) -> Bool { sent.append(command); return true }
        let held = filter.note(57, velocity: 100, send: output)
        #expect(held == .delivered)
        let left = try #require(sent.last)
        let leftMember = left.destination.channel
        #expect(sent.first?.value == PhysicalKeyboardScaleMap.pitchBend(cents: 25, rangeSemitones: 2))
        sent.removeAll()
        if nativePedal {
            let down = filter.sustain(93, send: output)
            #expect(down == .delivered)
        }
        for index in 0..<128 {
            let note = keys[1 + index % 3]
            let tuning = try #require(filter.worldKeyTuning(note))
            let bend = try #require(PhysicalKeyboardScaleMap.pitchBend(cents: tuning.cents, rangeSemitones: 2))
            let before = sent.count
            let attack = filter.note(note, velocity: 90, send: output)
            #expect(attack == .delivered)
            #expect(sent.count == before + 2)
            let right = try #require(sent.last)
            #expect(right.destination.channel != leftMember)
            #expect(sent[before] == .init(.init(.pitchBend, channel: right.destination.channel), value: bend))
            #expect(right.destination.number == tuning.anchor)
            let release = filter.note(note, velocity: 0, send: output)
            #expect(release == .delivered)
            #expect(sent.last == .init(right.destination, value: 0))
        }
        if nativePedal {
            let up = filter.sustain(0, send: output)
            #expect(up == .delivered)
        }
        #expect(!sent.contains { $0.destination.channel == leftMember })
        let release = filter.note(57, velocity: 0, send: output)
        #expect(release == .delivered)
        #expect(sent.last == .init(left.destination, value: 0))
        #expect(filter.isIdle)
    }
}

@Test func worldKeyboardExplicitGainResetRecoversStickyHelperWithoutStealingActiveOwner() throws {
    let preset = try #require(WorldTuningLibrary.preset(id: "tr.rast"))
    var filter = try #require(PhysicalKeyboardScaleLock(world: preset, root: 60, channel: 0, mode: .locked,
        centOverrides: [:], nativeLogicSustain: true))
    let gain = SensorDestination(.controlChange, channel: 0, number: 11)
    var wire: [SensorCommand] = []
    func output(_ command: SensorCommand) -> Bool { wire.append(command); return true }
    let initial = filter.keyboardWorldLogicControl(gain, value: 127, send: output)
    let duplicate = filter.keyboardWorldLogicControl(gain, value: 127, send: output)
    #expect(initial == .delivered && duplicate == .ignored)
    let held = filter.replaceWorldLogicControls(.helper,
        values: [gain: .init(45, neutral: 127, preserveOnRelease: true)], send: output)
    #expect(held == .delivered)
    let protected = filter.keyboardWorldLogicControl(gain, value: 127, send: output)
    #expect(protected == .ignored)
    _ = filter.replaceWorldLogicControls(.helper, values: [:], send: output)
    #expect(wire == [.init(gain,value:127), .init(gain,value:45)])
    let reset = filter.keyboardWorldLogicControl(gain, value: 127, send: output)
    let repeatReset = filter.keyboardWorldLogicControl(gain, value: 127, send: output)
    #expect(reset == .delivered && repeatReset == .ignored)
    #expect(wire == [.init(gain,value:127), .init(gain,value:45), .init(gain,value:127)])
    #expect(filter.isIdle)
}

@Test func worldKeyboardGainResetFailureRetiresAndRetainsMasterCleanup() throws {
    let preset = try #require(WorldTuningLibrary.preset(id: "tr.rast"))
    var filter = try #require(PhysicalKeyboardScaleLock(world: preset, root: 60, channel: 0, mode: .locked,
        centOverrides: [:], nativeLogicSustain: true))
    let gain = SensorDestination(.controlChange, channel: 0, number: 7)
    let result = filter.keyboardWorldLogicControl(gain, value: 127, send: { _ in false })
    #expect(result == .failed && filter.retired && filter.pendingCleanup)
    var wire: [SensorCommand] = []
    let clean = filter.stop { wire.append($0); return true }
    #expect(clean && wire == [.init(gain,value:127)])
}

@Test(arguments: [false, true])
func worldPerformanceFirstPhysicalNeutralsReachMasterOnceOnEveryKeyboardInputChannel(logic: Bool) throws {
    let preset = try #require(WorldTuningLibrary.preset(id: "tr.rast"))
    let wheel = SensorDestination(.pitchBend)
    let pedal = SensorDestination(.sustain)
    for channel in 0..<16 {
        let filter = try #require(PhysicalKeyboardScaleLock(world: preset, root: 60, channel: channel,
            mode: .locked, centOverrides: [:], nativeLogicSustain: logic, nativeMPEPerformance: !logic))
        let binding = try #require(PhysicalKeyboardIngress.Binding(generation: UUID(), sourceID: 1,
            group: 0, channel: channel))
        var ingress = try #require(PhysicalKeyboardIngress(binding: binding, filter: filter, confirmedReleased: true))
        var wire: [SensorCommand] = []
        func output(_ command: SensorCommand) -> Bool { wire.append(command); return true }
        let channelBits = UInt32(channel) << 16
        var inputs: [(UInt32, SensorCommand)] = [(0x20e00040, .init(wheel, value: 8192))]
        if logic {
            inputs.append((0x20b04000, .init(pedal, value: 0)))
        } else {
            let up = ingress.receive(word: 0x20b04000 | channelBits, from: binding, send: output)
            #expect(up == .ignored && wire.isEmpty)
        }
        for cc in WorldLogicControlPolicy.controlChanges {
            let value = cc == 7 || cc == 11 ? 127 : 0
            let word = UInt32(0x20b00000) | UInt32(cc) << 8 | UInt32(value)
            inputs.append((word, .init(.init(.controlChange, number: cc), value: value)))
        }
        for (word, expected) in inputs {
            let before = wire.count
            let first = ingress.receive(word: word | channelBits, from: binding, send: output)
            let repeatValue = ingress.receive(word: word | channelBits, from: binding, send: output)
            #expect(first == .delivered && repeatValue == .ignored)
            #expect(wire.count == before + 1 && wire.last == expected)
        }
        let beforeStop = wire.count
        let clean = ingress.stop(send: output)
        #expect(clean && wire.count == beforeStop)
    }
}

@Test func worldLogicFirstKeyboardReleaseProtectsOtherPlayersAndRetainsFailedPedalCleanup() throws {
    let preset = try #require(WorldTuningLibrary.preset(id: "tr.rast"))
    let filter = try #require(PhysicalKeyboardScaleLock(world: preset, root: 60, channel: 0, mode: .locked,
        centOverrides: [:], nativeLogicSustain: true))
    var shared = filter
    let mod = SensorDestination(.controlChange, number: 1)
    let pedal = SensorDestination(.sustain)
    var wire: [SensorCommand] = []
    func output(_ command: SensorCommand) -> Bool { wire.append(command); return true }
    _ = shared.replaceWorldLogicControls(.helper, values: [mod: .init(72, neutral: 0)], send: output)
    _ = shared.setWorldLogicPedal(.gamepad, value: 93, send: output)
    let neutral = shared.keyboardWorldLogicControl(mod, value: 0, send: output)
    let up = shared.sustain(0, send: output)
    #expect(neutral == .ignored && up == .ignored)
    #expect(wire == [.init(mod, value: 72), .init(pedal, value: 93)])
    _ = shared.replaceWorldLogicControls(.helper, values: [:], send: output)
    _ = shared.setWorldLogicPedal(.gamepad, value: 0, send: output)
    #expect(Array(wire.suffix(2)) == [.init(mod, value: 0), .init(pedal, value: 0)])

    var failed = filter
    let result = failed.sustain(0, send: { _ in false })
    #expect(result == .failed && failed.retired && failed.pendingCleanup)
    wire.removeAll()
    let clean = failed.stop(send: output)
    #expect(clean && wire == [.init(pedal, value: 0)])
}

@Test func gamepadWorldProjectionSeparatesDrumsAndMasterAndRejectsUnsupportedRoutes() throws {
    let patch = try #require(MusicianQuickStart.controllerDrumsHelper.patch())
    var projection = try #require(WorldGamepadRouting(patch: patch))
    #expect(projection.hasDrums)
    #expect(WorldGamepadRouting(patch: try #require(MusicianQuickStart.controllerLead.patch())) == nil)
    #expect(WorldGamepadRouting(patch: try #require(MusicianQuickStart.controllerDrums.patch())) == nil)
    #expect(WorldGamepadRouting(patch: try #require(MusicianQuickStart.controllerDrumsHelper.patch(helperChannel: 3))) == nil)
    let wheel = SensorDestination(.pitchBend)
    let drum = SensorDestination(.note, channel: 9, number: 36)
    let bend = projection.project(.init(wheel, value: 10000))
    #expect(bend == .controls([wheel: .init(10000, neutral: 8192)]))
    #expect(projection.project(.init(drum, value: 100)) == .drum)
    #expect(projection.project(.init(.init(.sustain), value: 127)) == .pedal(127))
    #expect(projection.project(.init(.init(.pitchBend, channel: 3), value: 10000)) == nil)
    #expect(projection.project(.init(.init(.controlChange, number: 101), value: 0)) == nil)
    #expect(projection.project(.init(wheel, value: 16384)) == nil)
    #expect(projection.project(.init(wheel, value: 8192)) == .controls([:]))
    #expect(projection.values.isEmpty)
}

@Test func worldGamepadHasIndependentLowerPriorityAndPedalOwnership() throws {
    let preset = try #require(WorldTuningLibrary.preset(id: "tr.rast"))
    var filter = try #require(PhysicalKeyboardScaleLock(world: preset, root: 60, channel: 0, mode: .locked,
        centOverrides: [:], nativeLogicSustain: true))
    let wheel = SensorDestination(.pitchBend)
    let pedal = SensorDestination(.sustain)
    var wire: [SensorCommand] = []
    func output(_ command: SensorCommand) -> Bool { wire.append(command); return true }
    let gamepad = filter.replaceWorldLogicControls(.gamepad, values: [wheel:.init(10000, neutral:8192)], send:output)
    #expect(gamepad == .delivered)
    _ = filter.replaceWorldLogicControls(.helper, values: [wheel:.init(12000, neutral:8192)], send:output)
    _ = filter.keyboardWorldLogicControl(wheel, value: 14000, send:output)
    _ = filter.replaceWorldLogicControls(.gamepad, values: [wheel:.init(9000, neutral:8192)], send:output)
    _ = filter.keyboardWorldLogicControl(wheel, value: 8192, send:output)
    _ = filter.replaceWorldLogicControls(.helper, values: [:], send:output)
    _ = filter.replaceWorldLogicControls(.gamepad, values: [:], send:output)
    #expect(wire == [10000,12000,14000,12000,9000,8192].map { .init(wheel,value:$0) })
    wire.removeAll()
    _ = filter.sustain(93, send:output)
    _ = filter.setWorldLogicPedal(.gamepad, value:127, send:output)
    _ = filter.setWorldLogicPedal(.helper, value:100, send:output)
    _ = filter.setWorldLogicPedal(.gamepad, value:0, send:output)
    _ = filter.setWorldLogicPedal(.helper, value:0, send:output)
    _ = filter.sustain(0, send:output)
    #expect(wire == [93,127,100,93,0].map { .init(pedal,value:$0) })
    #expect(filter.isIdle)
}

@Test func worldGamepadFailedNeutralRemainsOwnedByOriginalWorldCleanup() throws {
    let preset = try #require(WorldTuningLibrary.preset(id: "tr.rast"))
    var filter = try #require(PhysicalKeyboardScaleLock(world: preset, root: 60, channel: 0, mode: .locked,
        centOverrides: [:], nativeLogicSustain: true))
    let wheel = SensorDestination(.pitchBend)
    _ = filter.replaceWorldLogicControls(.gamepad, values: [wheel:.init(10000, neutral:8192)], send:{ _ in true })
    let failed = filter.replaceWorldLogicControls(.gamepad, values: [:], send:{ _ in false })
    #expect(failed == .failed && filter.retired && filter.pendingCleanup)
    var wire: [SensorCommand] = []
    let clean = filter.stop { wire.append($0); return true }
    #expect(clean && wire == [.init(wheel,value:8192)])
}

@Test func nativeMPEPerformanceKeepsMemberTuningAndCombinesLocalPedals() throws {
    let rast = try #require(WorldTuningLibrary.preset(id: "tr.rast"))
    var filter = try #require(PhysicalKeyboardScaleLock(world: rast, root: 60, channel: 0, mode: .locked,
        keyPermissions: [60: true, 64: true], centOverrides: [60: 25, 64: -37.5], nativeMPEPerformance: true))
    #expect(filter.usesWorldPerformanceControls && filter.usesNativeMPEPerformance && !filter.usesNativeLogicSustain)
    var wire: [SensorCommand] = []
    func output(_ command: SensorCommand) -> Bool { wire.append(command); return true }
    let first = filter.note(60, velocity: 100, send: output)
    let second = filter.note(64, velocity: 90, send: output)
    #expect(first == .delivered && second == .delivered)
    let notes = wire.filter { $0.destination.kind == .note }
    #expect(notes.count == 2 && Set(notes.map { $0.destination.channel }).count == 2)
    wire.removeAll()
    let wheel = SensorDestination(.pitchBend)
    _ = filter.replaceWorldLogicControls(.gamepad, values: [wheel:.init(10000, neutral:8192)], send:output)
    _ = filter.keyboardWorldLogicControl(wheel, value:14000, send:output)
    _ = filter.keyboardWorldLogicControl(wheel, value:8192, send:output)
    _ = filter.replaceWorldLogicControls(.gamepad, values:[:], send:output)
    #expect(wire == [10000,14000,10000,8192].map { .init(wheel,value:$0) })
    wire.removeAll()
    _ = filter.sustain(127, send:output)
    _ = filter.setWorldLogicPedal(.gamepad, value:127, send:output)
    _ = filter.setWorldLogicPedal(.helper, value:127, send:output)
    _ = filter.note(60, velocity:0, send:output)
    _ = filter.note(64, velocity:0, send:output)
    _ = filter.sustain(0, send:output)
    _ = filter.setWorldLogicPedal(.gamepad, value:0, send:output)
    #expect(wire.isEmpty)
    _ = filter.setWorldLogicPedal(.helper, value:0, send:output)
    #expect(wire == notes.map { .init($0.destination,value:0) })
    #expect(filter.isIdle)
}

@Test func nativeMPEPerformanceReceiverCannotChangeWhileArmedAndLegacyStillIgnoresMaster() throws {
    let rast = try #require(WorldTuningLibrary.preset(id: "tr.rast"))
    #expect(PhysicalKeyboardScaleLock(world:rast,root:60,channel:0,mode:.locked,centOverrides:[:],
        nativeLogicSustain:true,nativeMPEPerformance:true) == nil)
    var active = try #require(PhysicalKeyboardScaleLock(world:rast,root:60,channel:0,mode:.locked,centOverrides:[:],
        nativeMPEPerformance:true))
    var legacy = try #require(PhysicalKeyboardScaleLock(world:rast,root:60,channel:0,mode:.locked,centOverrides:[:]))
    let logic = try #require(PhysicalKeyboardScaleLock(world:rast,root:60,channel:0,mode:.locked,centOverrides:[:],nativeLogicSustain:true))
    let legacyChange = active.updateWorldMap(legacy)
    let logicChange = active.updateWorldMap(logic)
    #expect(!legacyChange)
    #expect(!logicChange)
    var wire: [SensorCommand] = []
    let ignored = legacy.keyboardWorldLogicControl(.init(.pitchBend),value:10000,send:{wire.append($0);return true})
    #expect(ignored == .ignored && wire.isEmpty)
}

@Test func nativeMPEPerformanceFailedFinalPedalReleaseRetainsOriginalMemberDebt() throws {
    let rast = try #require(WorldTuningLibrary.preset(id: "tr.rast"))
    var filter = try #require(PhysicalKeyboardScaleLock(world:rast,root:60,channel:0,mode:.locked,
        centOverrides:[60:25],nativeMPEPerformance:true))
    var wire: [SensorCommand] = []
    func output(_ command: SensorCommand) -> Bool { wire.append(command); return true }
    _ = filter.note(60,velocity:100,send:output)
    let note = try #require(wire.last)
    _ = filter.setWorldLogicPedal(.gamepad,value:127,send:output)
    _ = filter.note(60,velocity:0,send:output)
    let failed = filter.setWorldLogicPedal(.gamepad,value:0,send:{_ in false})
    #expect(failed == .failed && filter.retired && filter.pendingCleanup)
    wire.removeAll()
    let clean = filter.stop(send:output)
    #expect(clean && wire.contains(.init(note.destination,value:0)))
    #expect(wire.allSatisfy { $0.destination.kind != .sustain })
}

@Test func touchBarControlsReachAllThreeKeyboardReceiversOnEveryInputChannel() throws {
    let rast = try #require(WorldTuningLibrary.preset(id: "tr.rast"))
    for channel in 0..<16 {
        let standard = try #require(PhysicalKeyboardScaleLock(intervals: [0, 4, 7], root: 60, channel: channel))
        let logic = try #require(PhysicalKeyboardScaleLock(world: rast, root: 60, channel: channel,
            mode: .locked, centOverrides: [60: 25], nativeLogicSustain: true))
        let mpe = try #require(PhysicalKeyboardScaleLock(world: rast, root: 60, channel: channel,
            mode: .locked, centOverrides: [60: 25], nativeMPEPerformance: true))
        let binding = try #require(PhysicalKeyboardIngress.Binding(generation: UUID(), sourceID: 1, group: 0, channel: channel))
        for filter in [standard, logic, mpe] {
            var input = try #require(PhysicalKeyboardIngress(binding: binding, filter: filter, confirmedReleased: true))
            var sent: [SensorCommand] = []
            func send(_ command: SensorCommand) -> Bool { sent.append(command); return true }
            func word(_ status: Int, _ key: Int, _ value: Int) -> UInt32 {
                UInt32(0x20000000 | ((status + channel) << 16) | (key << 8) | value)
            }
            let master = filter.usesWorldMPE ? 0 : channel
            #expect(input.receive(word: word(0x90, 60, 99), from: binding, send: send) == .delivered)
            for zone in TouchBarProfile.liftConfigurableZones {
                let cmd = try #require(zone.keyboardControl(at: 0.75))
                let neutral = try #require(WorldLogicControlPolicy.neutral(for: cmd.destination))
                let values = [cmd.destination: LegacyContinuousOwners.Value(cmd.value, neutral: neutral)]
                let result = input.replaceAttachedControls(.touchBar, values: values, send: send)
                #expect(result == .delivered)
                #expect(sent.last == .init(.init(cmd.destination.kind, channel: master, number: cmd.destination.number), value: cmd.value))
                #expect(input.replaceAttachedControls(.touchBar, values: values, send: send) == .ignored)
                #expect(input.replaceAttachedControls(.touchBar, values: [:], send: send) == .delivered)
            }
            _ = input.receive(word: word(0xb0, 64, 93), from: binding, send: send)
            #expect(input.setAttachedPedal(.touchBar, value: 127, send: send) == .delivered)
            _ = input.receive(word: word(0x80, 60, 0), from: binding, send: send)
            let afterKeyUp = sent.count
            #expect(input.setAttachedPedal(.touchBar, value: 0, send: send) == .delivered)
            if filter.usesNativeMPEPerformance || !filter.usesWorldMPE {
                #expect(sent.count == afterKeyUp)
            } else {
                #expect(sent.last == .init(.init(.sustain, channel: master), value: 93))
            }
            _ = input.receive(word: word(0xb0, 64, 0), from: binding, send: send)
            let stopped = input.stop(send: send)
            #expect(stopped)
            #expect(sent.filter { $0.destination.kind == .note && $0.value > 0 }.count == 1)
            #expect(sent.filter { $0.destination.kind == .note && $0.value == 0 }.count == 1)
        }
    }
}

@Test(arguments: [false, true])
func sustainedWorldChordKeepsPhysicalWheelAndCC1AcrossHelperLoss(logic: Bool) throws {
    let rast = try #require(WorldTuningLibrary.preset(id: "tr.rast"))
    var filter = try #require(PhysicalKeyboardScaleLock(world: rast, root: 60, channel: 4, mode: .locked,
        keyPermissions: [60: true, 64: true, 67: true], centOverrides: [60: 25, 64: -37.5, 67: 70],
        nativeLogicSustain: logic, nativeMPEPerformance: !logic))
    var wire: [SensorCommand] = []
    func output(_ command: SensorCommand) -> Bool { wire.append(command); return true }
    let wheel = SensorDestination(.pitchBend)
    let mod = SensorDestination(.controlChange, number: 1)
    let notes = [60, 64, 67]
    for key in notes { _ = filter.note(key, velocity: 100, send: output) }
    let targets = wire.filter { $0.destination.kind == .note }.map(\.destination)
    #expect(Set(targets.map(\.channel)) == [1, 2, 3])
    _ = filter.sustain(100, send: output)
    for key in notes { _ = filter.note(key, velocity: 0, send: output) }
    let helper = [wheel: LegacyContinuousOwners.Value(9000, neutral: 8192), mod: .init(72, neutral: 0)]
    _ = filter.replaceWorldLogicControls(.helper, values: helper, send: output)
    _ = filter.keyboardWorldLogicControl(wheel, value: 11000, send: output)
    _ = filter.keyboardWorldLogicControl(mod, value: 88, send: output)
    wire.removeAll()
    for _ in 0..<64 {
        _ = filter.keyboardWorldLogicControl(wheel, value: 11000, send: output)
        _ = filter.keyboardWorldLogicControl(mod, value: 88, send: output)
    }
    _ = filter.replaceWorldLogicControls(.helper, values: [:], send: output)
    #expect(wire.isEmpty)
    _ = filter.keyboardWorldLogicControl(wheel, value: 10000, send: output)
    _ = filter.keyboardWorldLogicControl(mod, value: 92, send: output)
    #expect(wire == [.init(wheel, value: 10000), .init(mod, value: 92)])
    wire.removeAll()
    _ = filter.sustain(0, send: output)
    if logic {
        #expect(wire == [.init(.init(.sustain), value: 0)])
    } else {
        #expect(wire == targets.map { .init($0, value: 0) })
    }
}

@Test func duplicateControllerIntentStillChecksAdmission() {
    var owners = LegacyContinuousOwners()
    let values = [SensorDestination(.pitchBend): LegacyContinuousOwners.Value(9300, neutral: 8192)]
    let first = owners.replaceAdmitted(.helper, values: values, permits: { true }, send: { _ in true })
    #expect(first)
    var checks = 0, sends = 0
    let repeated = owners.replaceAdmitted(.helper, values: values,
        permits: { checks += 1; return false }, send: { _ in sends += 1; return true })
    #expect(!repeated && checks == 1 && sends == 0 && owners.values(for: .helper) == values)
}

@Test func touchBarReleaseWithFailedGamepadFallbackRetainsOnlyOriginalReceiverDebt() throws {
    let rast = try #require(WorldTuningLibrary.preset(id: "tr.rast"))
    let channel = 4
    let standard = try #require(PhysicalKeyboardScaleLock(intervals: [0, 4, 7], root: 60, channel: channel))
    let logic = try #require(PhysicalKeyboardScaleLock(world: rast, root: 60, channel: channel,
        mode: .locked, centOverrides: [:], nativeLogicSustain: true))
    let mpe = try #require(PhysicalKeyboardScaleLock(world: rast, root: 60, channel: channel,
        mode: .locked, centOverrides: [:], nativeMPEPerformance: true))
    let wheel = SensorDestination(.pitchBend)
    for var filter in [standard, logic, mpe] {
        let wireTarget = SensorDestination(.pitchBend, channel: filter.usesWorldMPE ? 0 : channel)
        var commands: [SensorCommand] = []
        func send(_ command: SensorCommand) -> Bool { commands.append(command); return true }
        _ = filter.replaceAttachedControls(.gamepad, values: [wheel: .init(9500, neutral: 8192)], permits: { true }, send: send)
        _ = filter.replaceAttachedControls(.touchBar, values: [wheel: .init(12400, neutral: 8192)], permits: { true }, send: send)
        #expect(commands == [9500, 12400].map { .init(wireTarget, value: $0) })
        commands.removeAll()
        let staleLift = filter.replaceAttachedControls(.touchBar, values: [:], permits: { false }, send: send)
        #expect(staleLift == .invalid && commands.isEmpty)
        let failedLift = filter.replaceAttachedControls(.touchBar, values: [:], permits: { true }) {
            commands.append($0)
            return false
        }
        #expect(failedLift == .failed && filter.retired && filter.pendingCleanup)
        #expect(commands.first == .init(wireTarget, value: 9500))
        #expect(commands.dropFirst().allSatisfy { $0 == .init(wireTarget, value: 8192) })
        commands.removeAll()
        let retired = filter.replaceAttachedControls(.gamepad, values: [:], permits: { true }, send: send)
        #expect(retired == .retired && commands.isEmpty)
        let clean = filter.stop(send: send)
        #expect(clean && commands == [.init(wireTarget, value: 8192)])
        commands.removeAll()
        let again = filter.stop(send: send)
        #expect(again && commands.isEmpty)
    }
}
