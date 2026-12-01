import Testing
@testable import NoSpeakerCore

@Test func worldKeyboardUsesFreshMembersForNihavendReleaseTails() throws {
    let preset = try #require(WorldTuningLibrary.preset(id: "tr.nihavend"))
    var route = try #require(PhysicalKeyboardScaleLock(world: preset, root: 60, channel: 0, mode: .locked))
    var wire: [SensorCommand] = []
    func receive(_ command: SensorCommand) -> Bool { wire.append(command); return true }

    #expect(route.note(63, velocity: 94, send: receive) == .delivered)
    #expect(route.note(67, velocity: 92, send: receive) == .delivered)
    #expect(route.note(63, velocity: 0, send: receive) == .delivered)
    #expect(route.note(60, velocity: 98, send: receive) == .delivered)
    #expect(wire == [
        .init(.init(.pitchBend, channel: 1), value: 7960), .init(.init(.note, channel: 1, number: 63), value: 94),
        .init(.init(.pitchBend, channel: 2), value: 8269), .init(.init(.note, channel: 2, number: 67), value: 92),
        .init(.init(.note, channel: 1, number: 63), value: 0),
        .init(.init(.pitchBend, channel: 3), value: 8192), .init(.init(.note, channel: 3, number: 60), value: 98)
    ])
    wire.removeAll()
    let stopped = route.stop(send: receive)
    #expect(stopped)
    #expect(wire == [
        .init(.init(.note, channel: 2, number: 67), value: 0), .init(.init(.note, channel: 3, number: 60), value: 0),
        .init(.init(.pitchBend, channel: 1), value: 8192), .init(.init(.pitchBend, channel: 2), value: 8192)
    ])
}

@Test func worldKeyboardPrefersAMatchingBendThenOldestReleaseAfterPoolRotation() throws {
    let preset = try #require(WorldTuningLibrary.preset(id: "tr.nihavend"))
    var route = try #require(PhysicalKeyboardScaleLock(world: preset, root: 60, channel: 0, mode: .locked))
    var wire: [SensorCommand] = []
    func receive(_ command: SensorCommand) -> Bool { wire.append(command); return true }

    // Keep the first member sounding while cycling all fourteen remaining members.
    #expect(route.note(63, velocity: 90, send: receive) == .delivered)
    for member in 2...15 {
        #expect(route.note(75, velocity: 80, send: receive) == .delivered)
        #expect(wire.last == .init(.init(.note, channel: member, number: 75), value: 80))
        #expect(route.note(75, velocity: 0, send: receive) == .delivered)
    }
    #expect(route.note(63, velocity: 0, send: receive) == .delivered)
    // No member was at center bend; the oldest release belongs to member 2, not 1.
    #expect(route.note(60, velocity: 95, send: receive) == .delivered)
    #expect(wire.last == .init(.init(.note, channel: 2, number: 60), value: 95))
    #expect(route.note(60, velocity: 0, send: receive) == .delivered)
    // Member 2 is now the newest release but the only one already at the required pitch bend.
    #expect(route.note(72, velocity: 87, send: receive) == .delivered)
    #expect(wire.last == .init(.init(.note, channel: 2, number: 72), value: 87))
    let stopped = route.stop(send: receive)
    #expect(stopped)
}

@Test func worldKeyboardPedalUpPreservesHeldAndRecentlyReleasedMemberPitches() throws {
    let preset = try #require(WorldTuningLibrary.preset(id: "tr.nihavend"))
    var route = try #require(PhysicalKeyboardScaleLock(world: preset, root: 60, channel: 0, mode: .locked))
    var wire: [SensorCommand] = []
    func receive(_ command: SensorCommand) -> Bool { wire.append(command); return true }

    #expect(route.note(63, velocity: 90, send: receive) == .delivered)
    #expect(route.sustain(127, send: receive) == .delivered)
    #expect(route.note(63, velocity: 0, send: receive) == .delivered)
    #expect(route.note(63, velocity: 87, send: receive) == .delivered)
    #expect(route.note(67, velocity: 85, send: receive) == .delivered)
    #expect(route.note(63, velocity: 0, send: receive) == .delivered)
    wire.removeAll()
    #expect(route.sustain(0, send: receive) == .delivered)
    #expect(route.note(60, velocity: 88, send: receive) == .delivered)
    #expect(wire == [
        .init(.init(.note, channel: 1, number: 63), value: 0), .init(.init(.note, channel: 2, number: 63), value: 0),
        .init(.init(.pitchBend, channel: 4), value: 8192), .init(.init(.note, channel: 4, number: 60), value: 88)
    ])
    let stopped = route.stop(send: receive)
    #expect(stopped)
}
