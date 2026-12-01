import Foundation
import Testing
@testable import NoSpeakerCore

@Test func worldPianoCentsUseTheSoundingAnchorAndExactKey() throws {
    let preset = try #require(WorldTuningLibrary.preset(id: "tr.nihavend"))
    let route = try #require(PhysicalKeyboardScaleLock(world: preset, root: 60, channel: 0, mode: .locked,
                                                       keyPermissions: [61: true], centOverrides: [61: 11.5, 63: -22.25]))
    let edited = try #require(route.worldKeyTuning(63))
    let upper = try #require(route.worldKeyTuning(75))
    #expect(edited.anchor == 63 && edited.cents == -22.25)
    #expect(abs(edited.presetCents + 5.660377) < 0.00001)
    #expect(abs(upper.cents - edited.presetCents) < 0.00001)
    #expect(route.worldKeyTuning(61)?.cents == 11.5)
    #expect(route.worldKeyTuning(61)?.presetCents == 0)
    #expect(route.worldKeyTuning(73) == nil)

    let dense = try #require(WorldTuningLibrary.preset(id: "edo.24"))
    let denseRoute = try #require(PhysicalKeyboardScaleLock(world: dense, root: 60, channel: 0, mode: .locked,
                                                            centOverrides: [64: 75]))
    let denseKey = try #require(denseRoute.worldKeyTuning(64))
    #expect(denseKey.anchor == 62 && denseKey.cents == 75)
    #expect(abs(denseKey.presetCents) < 0.00001)
}

@Test func worldPianoCentEditsKeepHeldAndSustainedVoicesAtTheirOwnPitch() throws {
    let preset = try #require(WorldTuningLibrary.preset(id: "tr.nihavend"))
    var route = try #require(PhysicalKeyboardScaleLock(world: preset, root: 60, channel: 0, mode: .locked,
                                                       keyPermissions: [61: true], centOverrides: [60: -25, 61: 200, 67: -200]))
    var wire: [SensorCommand] = []
    func receive(_ command: SensorCommand) -> Bool { wire.append(command); return true }
    #expect(route.note(60, velocity: 90, send: receive) == .delivered)
    #expect(route.sustain(127, send: receive) == .delivered)
    for note in [61, 67] {
        #expect(route.note(note, velocity: 85, send: receive) == .delivered)
        #expect(route.note(note, velocity: 0, send: receive) == .delivered)
    }
    #expect(route.sustain(0, send: receive) == .delivered)
    #expect(wire == [
        .init(.init(.pitchBend, channel: 1), value: 7168), .init(.init(.note, channel: 1, number: 60), value: 90),
        .init(.init(.pitchBend, channel: 2), value: 16383), .init(.init(.note, channel: 2, number: 61), value: 85),
        .init(.init(.pitchBend, channel: 3), value: 0), .init(.init(.note, channel: 3, number: 67), value: 85),
        .init(.init(.note, channel: 2, number: 61), value: 0), .init(.init(.note, channel: 3, number: 67), value: 0)
    ])
    #expect(route.note(60, velocity: 0, send: receive) == .delivered)
    #expect(wire.last == .init(.init(.note, channel: 1, number: 60), value: 0))
}

@Test func worldCentEditsValidateBoundariesAndRemainInactiveOutsideLock() throws {
    let preset = try #require(WorldTuningLibrary.preset(id: "edo.12"))
    for entry: [Int: Double] in [[0: -0.01], [127: 0.01], [128: 0], [-1: 0], [60: .nan], [61: .infinity], [60: 201]] {
        #expect(PhysicalKeyboardScaleLock(world: preset, root: 60, channel: 0, mode: .locked, centOverrides: entry) == nil)
    }
    let edges = try #require(PhysicalKeyboardScaleLock(world: preset, root: 60, channel: 0, mode: .locked,
                                                       centOverrides: [0: 200, 127: -200]))
    #expect(edges.worldKeyTuning(0)?.editableRange == 0...200)
    #expect(edges.worldKeyTuning(127)?.editableRange == -200...0)
    for mode in [PracticeKeyMode.free, .highlight] {
        var route = try #require(PhysicalKeyboardScaleLock(world: preset, root: 60, channel: 4, mode: mode,
                                                           centOverrides: [60: 150]))
        #expect(route.worldKeyTuning(60) == nil)
        var wire: [SensorCommand] = []
        #expect(route.note(60, velocity: 100) { wire.append($0); return true } == .delivered)
        #expect(wire == [.init(.init(.note, channel: 4, number: 60), value: 100)])
    }

    let locked = try #require(PhysicalKeyboardScaleLock(world: preset, root: 60, channel: 0, mode: .locked,
                                                        keyPermissions: [60: false], centOverrides: [60: -25]))
    #expect(locked.worldKeyTuning(60) == nil)
    #expect(!locked.permits(60))
}
