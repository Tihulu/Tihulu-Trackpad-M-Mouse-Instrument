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

@Test func worldPianoCentEditsAcrossOctavesPreserveLocksAndMidiBounds() throws {
    let preset = try #require(WorldTuningLibrary.preset(id: "tr.nihavend"))
    let permissions = [71: true, 83: false]
    let original = try #require(PhysicalKeyboardScaleLock(world: preset, root: 60, channel: 0, mode: .locked,
                                                          keyPermissions: permissions))
    let matched = original.worldCentOctaveKeys(for: 71, cents: 25)
    #expect(matched == Array(stride(from: 11, through: 127, by: 12)))
    let edits = Dictionary(uniqueKeysWithValues: matched.map { ($0, 25.0) })
    let applied = try #require(PhysicalKeyboardScaleLock(world: preset, root: 60, channel: 0, mode: .locked,
                                                         keyPermissions: permissions, centOverrides: edits))
    #expect(applied.worldKeyTuning(71)?.cents == 25)
    #expect(!applied.permits(59) && !applied.permits(83))
    let unlocked = try #require(PhysicalKeyboardScaleLock(world: preset, root: 60, channel: 0, mode: .locked,
                                                          keyPermissions: [59: true], centOverrides: edits))
    #expect(unlocked.worldKeyTuning(59)?.cents == 25)
    #expect(original.worldCentOctaveKeys(for: 60, cents: -25).first == 12)
    #expect(original.worldCentOctaveKeys(for: 71, cents: .infinity).isEmpty)
}

@Test func worldPianoCentEditsAcrossDenseOctavesFollowTheTuningDegree() throws {
    let preset = try #require(WorldTuningLibrary.preset(id: "edo.24"))
    let route = try #require(PhysicalKeyboardScaleLock(world: preset, root: 60, channel: 0, mode: .locked))
    #expect(route.worldCentOctaveKeys(for: 61, cents: 25) == [13, 37, 61, 85, 109])
}

@Test func keyboardAllOctavePermissionsPreserveOtherKeysAndAllowExactExceptions() throws {
    let scale = CustomScale()
    let source = try #require(PhysicalKeyboardScaleLock(scale: scale, root: 60, mode: .locked))
    let matched = source.octaveKeys(for: 61)
    #expect(matched == Array(stride(from: 1, through: 127, by: 12)))
    var edits = Dictionary(uniqueKeysWithValues: matched.map { ($0, true) })
    let open = try #require(PhysicalKeyboardScaleLock(scale: scale, root: 60, mode: .locked,
                                                       keyPermissions: edits))
    #expect(matched.allSatisfy(open.permits))
    #expect(!open.permits(63))
    for note in matched { edits[note] = false }
    edits[61] = true
    let locked = try #require(PhysicalKeyboardScaleLock(scale: scale, root: 60, mode: .locked,
                                                         keyPermissions: edits))
    #expect(matched.filter(locked.permits) == [61])
    #expect(locked.permits(60))
    #expect(locked.octaveKeys(for: 128).isEmpty)
}

@Test func worldEditedKeyAuditionMatchesItsMidiBend() throws {
    let preset = try #require(WorldTuningLibrary.preset(id: "tr.nihavend"))
    var route = try #require(PhysicalKeyboardScaleLock(world: preset, root: 60, channel: 0, mode: .locked,
                                                       centOverrides: [67: 80]))
    let tuning = try #require(route.worldKeyTuning(67))
    let wav = try #require(tuning.auditionWAV())
    try #require(wav.count == 44 + 24_000 * 2)
    let samples = stride(from: 44, to: wav.count, by: 2).map { offset in
        Int16(bitPattern: UInt16(wav[offset]) | (UInt16(wav[offset + 1]) << 8))
    }
    let crossings = (1..<samples.count).filter { samples[$0 - 1] <= 0 && samples[$0] > 0 }
    let span = try #require(crossings.last) - (try #require(crossings.first))
    try #require(span > 0)
    let audibleHz = 48_000 * Double(crossings.count - 1) / Double(span)

    var wire: [SensorCommand] = []
    #expect(route.note(67, velocity: 90) { wire.append($0); return true } == .delivered)
    try #require(wire.count == 2)
    let bend = Double(wire[0].value - 8192) / 8191 * 2
    let midiHz = 440 * pow(2, (Double(wire[1].destination.number - 69) + bend) / 12)
    #expect(abs(audibleHz - midiHz) < 0.1)
    #expect(abs(audibleHz - 392) > 15)
}
