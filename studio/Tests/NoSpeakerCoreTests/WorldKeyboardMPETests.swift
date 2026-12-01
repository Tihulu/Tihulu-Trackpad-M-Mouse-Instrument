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
