import Foundation
import Testing
@testable import NoSpeakerCore

@Test func worldKeyboardUsesCatalogPitchesAndKeepsFreeChromatic() throws {
    let hicaz = try #require(WorldTuningLibrary.preset(id: "tr.hicaz-a"))
    let map = try #require(hicaz.keyboardMap(root: 60))
    let pitch = try #require(map.memberPitch(61))
    #expect(pitch.anchor == 61 && pitch.bend == 8733)
    #expect(map.output(62) == .muted)
    for mode in [PracticeKeyMode.free, .highlight] {
        var route = try #require(PhysicalKeyboardScaleLock(world: hicaz, root: 70, channel: 6, mode: mode))
        var sent: [SensorCommand] = []
        #expect(!route.usesWorldMPE)
        for key in 0...127 {
            #expect(route.note(key, velocity: 81) { sent.append($0); return true } == .delivered)
            #expect(route.note(key, velocity: 0) { sent.append($0); return true } == .delivered)
        }
        #expect(sent.allSatisfy { $0.destination.kind == .note && $0.destination.channel == 6 })
        #expect(sent.map(\.destination.number) == (0...127).flatMap { [$0, $0] })
    }
    for preset in WorldTuningLibrary.presets {
        let map = preset.keyboardMap(root: 60)
        #expect((map != nil) == preset.octavePeriodic)
        #expect((PhysicalKeyboardScaleLock(world: preset, root: 60, channel: 0, mode: .locked) != nil) == preset.octavePeriodic)
        if let map {
            for key in 0...127 {
                guard let tuned = map.key(key)?.pitch else { continue }
                let encoded = try #require(map.memberPitch(key))
                let delta = Double(encoded.bend - 8192)
                let wire = Double(encoded.anchor) + 2 * delta / (delta >= 0 ? 8191 : 8192)
                let target = 69 + 12 * log2(tuned.frequency / 440)
                #expect(abs(wire - target) * 100 < 0.013)
            }
        }
    }
}

@Test func worldKeyboardSustainReservesVoicesAndStopRetriesOriginalMember() throws {
    let preset = try #require(WorldTuningLibrary.preset(id: "tr.hicaz-a"))
    var route = try #require(PhysicalKeyboardScaleLock(world: preset, root: 60, channel: 4, mode: .locked))
    var sent: [SensorCommand] = []
    func receive(_ command: SensorCommand) -> Bool { sent.append(command); return true }
    #expect(route.note(61, velocity: 92, send: receive) == .delivered)
    #expect(route.sustain(127, send: receive) == .delivered)
    #expect(route.note(61, velocity: 0, send: receive) == .delivered)
    #expect(route.note(61, velocity: 88, send: receive) == .delivered)
    #expect(route.note(62, velocity: 88, send: receive) == .muted)
    #expect(sent.map(\.destination.channel) == [1, 1, 2, 2])
    #expect(sent.map(\.value) == [8733, 92, 8733, 88])
    #expect(route.sustain(0, send: receive) == .delivered)
    #expect(sent.last == SensorCommand(.init(.note, channel: 1, number: 61), value: 0))
    let hanging = SensorCommand(.init(.note, channel: 2, number: 61), value: 0)
    let incomplete = route.stop { $0 != hanging }
    #expect(!incomplete)
    #expect(route.pendingCleanup && route.retired)
    sent.removeAll()
    let retried = route.stop(send: receive)
    #expect(retried)
    #expect(sent == [hanging, .init(.init(.pitchBend, channel: 2), value: 8192)])
    #expect(!route.pendingCleanup)
}

@Test func worldKeyboardNoStealingAndFailedBendNeverSoundsANote() throws {
    let preset = try #require(WorldTuningLibrary.preset(id: "edo.24"))
    var route = try #require(PhysicalKeyboardScaleLock(world: preset, root: 60, channel: 0, mode: .locked))
    #expect(route.map.layout == .allKeys)
    for key in 60...74 { #expect(route.note(key, velocity: 100) { _ in true } == .delivered) }
    #expect(route.note(75, velocity: 100) { _ in false } == .muted)
    #expect(route.note(60, velocity: 0) { _ in true } == .delivered)
    #expect(route.note(75, velocity: 100) { _ in false } == .ignored)
    #expect(route.note(75, velocity: 0) { _ in false } == .ignored)
    #expect(route.note(75, velocity: 100) { _ in true } == .delivered)
    let stopped = route.stop { _ in true }
    #expect(stopped)
    var fresh = try #require(PhysicalKeyboardScaleLock(world: preset, root: 60, channel: 0, mode: .locked))
    var attempted: [SensorCommand] = []
    #expect(fresh.note(61, velocity: 99) { attempted.append($0); return false } == .failed)
    #expect(fresh.pendingCleanup)
    #expect(attempted.allSatisfy { $0.destination.kind == .pitchBend })
    let cleaned = fresh.stop { $0 == .init(.init(.pitchBend, channel: 1), value: 8192) }
    #expect(cleaned)
}

@Test func nihavendExactPermissionUsesOwnedNeutralAndTunedMembers() throws {
    let nihavend = try #require(WorldTuningLibrary.preset(id: "tr.nihavend"))
    let keys = [61: true, 62: false, 63: true]
    var route = try #require(PhysicalKeyboardScaleLock(world: nihavend, root: 60, channel: 0,
                                                       mode: .locked, keyPermissions: keys))
    #expect(route.guideDisposition(61) == .manualUnlock && route.output(61) == .originalMIDI(61))
    #expect(route.guideDisposition(62) == .locked && !route.permits(62))
    #expect(route.guideDisposition(63) == .member && route.permits(63))
    #expect(route.guideDisposition(73) == .locked && route.guideDisposition(74) == .member)
    var wire: [SensorCommand] = []
    func receive(_ command: SensorCommand) -> Bool { wire.append(command); return true }
    #expect(route.note(62, velocity: 84, send: receive) == .muted)
    #expect(route.note(73, velocity: 88, send: receive) == .muted)
    #expect(route.note(61, velocity: 89, send: receive) == .delivered)
    #expect(route.note(63, velocity: 87, send: receive) == .delivered)
    // Nihâvend’s third degree is 13/53 of an octave, about 5.66 cents below D#4.
    #expect(wire == [.init(.init(.pitchBend, channel: 1), value: 8192),
                     .init(.init(.note, channel: 1, number: 61), value: 89),
                     .init(.init(.pitchBend, channel: 2), value: 7960),
                     .init(.init(.note, channel: 2, number: 63), value: 87)])
    #expect(route.sustain(127, send: receive) == .delivered)
    #expect(route.note(61, velocity: 0, send: receive) == .delivered)
    #expect(wire.count == 4)
    let held = SensorCommand(.init(.note, channel: 1, number: 61), value: 0)
    let stopped = route.stop { command in wire.append(command); return command != held }
    #expect(!stopped && route.pendingCleanup)
    #expect(Array(wire.suffix(3)) == [held, .init(.init(.note, channel: 2, number: 63), value: 0),
                                     .init(.init(.pitchBend, channel: 2), value: 8192)])
    wire.removeAll()
    let retrySucceeded = route.stop(send: receive)
    #expect(retrySucceeded)
    #expect(wire == [held])

    let restored = try #require(PhysicalKeyboardScaleLock(world: nihavend, root: 60, channel: 0, mode: .locked))
    #expect(restored.guideDisposition(61) == .locked && restored.guideDisposition(62) == .member)
    let high = try #require(PhysicalKeyboardScaleLock(world: nihavend, root: 125, channel: 0,
                                                      mode: .locked, keyPermissions: [127: true]))
    #expect(high.output(127) == .unavailable && !high.permits(127))
    #expect(high.guideDisposition(127) == .unavailable)
    for mode in [PracticeKeyMode.free, .highlight] {
        let open = try #require(PhysicalKeyboardScaleLock(world: nihavend, root: 60, channel: 0,
                                                         mode: mode, keyPermissions: keys))
        #expect(!open.usesWorldMPE && open.permits(61) && open.permits(62))
        #expect(open.guideDisposition(62) == (mode == .highlight ? .member : .freeOutside))
        #expect(open.guideDisposition(61) == .freeOutside)
    }
    #expect(PhysicalKeyboardScaleLock(world: nihavend, root: 60, channel: 0,
                                      mode: .locked, keyPermissions: [128: false]) == nil)
}

@Test func worldKeyboardAtCapacityReplacesOldestPedalHeldVoice() throws {
    let preset = try #require(WorldTuningLibrary.preset(id: "edo.24"))
    var route = try #require(PhysicalKeyboardScaleLock(world: preset, root: 60, channel: 0, mode: .locked))
    var sent: [SensorCommand] = []
    func receive(_ command: SensorCommand) -> Bool { sent.append(command); return true }

    #expect(route.sustain(127, send: receive) == .delivered)
    for key in 60...74 { #expect(route.note(key, velocity: 100, send: receive) == .delivered) }
    // Lift channel 15 before channel 2 to distinguish lift order from channel order.
    #expect(route.note(74, velocity: 0, send: receive) == .delivered)
    #expect(route.note(61, velocity: 0, send: receive) == .delivered)
    sent.removeAll()
    #expect(route.note(75, velocity: 99, send: receive) == .delivered)
    let oldAnchor = try #require(route.worldKeyTuning(74)).anchor
    let newPitch = try #require(route.worldKeyTuning(75))
    let newBend = try #require(PhysicalKeyboardScaleMap.pitchBend(cents: newPitch.cents, rangeSemitones: 2))
    #expect(sent == [
        .init(.init(.note, channel: 15, number: oldAnchor), value: 0),
        .init(.init(.pitchBend, channel: 15), value: newBend),
        .init(.init(.note, channel: 15, number: newPitch.anchor), value: 99),
    ])

    sent.removeAll()
    #expect(route.sustain(0, send: receive) == .delivered)
    let remainingPedalAnchor = try #require(route.worldKeyTuning(61)).anchor
    #expect(sent == [.init(.init(.note, channel: 2, number: remainingPedalAnchor), value: 0)])
    #expect(route.note(75, velocity: 0, send: receive) == .delivered)
    #expect(sent.last == .init(.init(.note, channel: 15, number: newPitch.anchor), value: 0))
}

@Test func worldKeyboardFailedReplacementReleaseKeepsCleanupDebt() throws {
    let preset = try #require(WorldTuningLibrary.preset(id: "edo.24"))
    var route = try #require(PhysicalKeyboardScaleLock(world: preset, root: 60, channel: 0, mode: .locked))
    #expect(route.sustain(127) { _ in true } == .delivered)
    for key in 60...74 { #expect(route.note(key, velocity: 100) { _ in true } == .delivered) }
    #expect(route.note(60, velocity: 0) { _ in true } == .delivered)

    let oldRelease = SensorCommand(.init(.note, channel: 1, number: 60), value: 0)
    var attempted: [SensorCommand] = []
    #expect(route.note(75, velocity: 99) { command in
        attempted.append(command)
        return command != oldRelease
    } == .failed)
    #expect(attempted.first == oldRelease)
    #expect(!attempted.contains { $0.destination.kind == .note && $0.value > 0 })
    #expect(route.pendingCleanup && route.retired)
    attempted.removeAll()
    #expect(route.stop { attempted.append($0); return true })
    #expect(attempted == [oldRelease])
}
