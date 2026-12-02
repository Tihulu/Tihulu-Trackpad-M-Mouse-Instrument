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
