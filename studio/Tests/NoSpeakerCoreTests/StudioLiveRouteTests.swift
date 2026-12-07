import Testing
@testable import NoSpeakerCore

private func note(_ pitch: Int, channel: Int = 0, velocity: Int = 0) -> SensorCommand {
    SensorCommand(.init(.note, channel: channel, number: pitch), value: velocity)
}

private func noteChanges(_ commands: [SensorCommand]) -> [SensorCommand] {
    commands.filter { $0.destination.kind == .note }
}

@Test func pocketReceiverRetriggersUseOneReleasePerChannelAndPitch() {
    var pocket = StudioRouteNotes()
    #expect(pocket.receive([0x92, 60, 72]) == [note(60, channel: 2, velocity: 72)])
    let again = noteChanges(pocket.receive([0x92, 60, 108]))
    #expect(again.last == note(60, channel: 2, velocity: 108))
    #expect(pocket.receive([0x93, 60, 87]) == [note(60, channel: 3, velocity: 87)])

    // Pocket's receiver sends only one release for a retriggered key. Velocity-zero On is Off.
    #expect(pocket.receive([0x92, 60, 0]) == [note(60, channel: 2)])
    #expect(pocket.receive([0x82, 60, 0]).isEmpty)
    #expect(pocket.release() == [note(60, channel: 3)])
    #expect(pocket.release().isEmpty)
}

@Test func pocketPedalAndChannelModeMessagesReleaseOnlyOwnedNotes() {
    var pocket = StudioRouteNotes()
    _ = pocket.receive([0x90, 60, 100])
    _ = pocket.receive([0x91, 67, 100])
    _ = pocket.receive([0xB0, 64, 127])
    #expect(noteChanges(pocket.receive([0x80, 60, 0])).isEmpty)
    #expect(noteChanges(pocket.receive([0xB0, 123, 0])).isEmpty)
    #expect(noteChanges(pocket.receive([0xB0, 121, 0])) == [note(60)])

    _ = pocket.receive([0xB1, 64, 127])
    #expect(noteChanges(pocket.receive([0xB1, 120, 0])) == [note(67, channel: 1)])
    #expect(pocket.release().isEmpty)
    _ = pocket.receive([0x91, 67, 90])
    #expect(pocket.receive([0x81, 67, 64]) == [note(67, channel: 1)])
}

@Test func studioRouteRejectsIncompleteMessagesWithoutDisturbingAnActiveKey() {
    var pocket = StudioRouteNotes()
    _ = pocket.receive([0x90, 62, 100])
    let invalid: [[UInt8]] = [[], [0x80], [0x80, 62], [0x80, 0xF8, 0], [0x90, 62, 128]]
    for message in invalid {
        #expect(pocket.receive(message).isEmpty)
    }
    #expect(pocket.release() == [note(62)])
}

@Test func pocketMissingReleaseExpiresPerNoteAndRetriggerRenewsOnlyThatPitch() {
    var pocket = StudioRouteNotes()
    let ttl = StudioRouteNotes.maximumHoldSeconds
    _ = pocket.receive([0x90, 60, 75], now: 10)
    _ = pocket.receive([0xB0, 64, 127], now: 11)
    _ = pocket.receive([0x80, 60, 0], now: 12)
    _ = pocket.receive([0x91, 60, 95], now: 14)
    _ = pocket.receive([0x91, 60, 98], now: 16)
    #expect(pocket.expire(now: 10 + ttl - 0.1).isEmpty)
    #expect(pocket.expire(now: 10 + ttl) == [note(60)])
    #expect(pocket.expire(now: 14 + ttl).isEmpty)
    #expect(pocket.expire(now: 16 + ttl) == [note(60, channel: 1)])
    #expect(pocket.expire(now: 17 + ttl).isEmpty)
    #expect(pocket.release().isEmpty)
}

@Test func lostPocketPedalReleaseCannotLatchTheNextPlayersNotes() {
    var pocket = StudioRouteNotes()
    let ttl = StudioRouteNotes.maximumHoldSeconds
    _ = pocket.receive([0xB1, 64, 127], now: 1)
    _ = pocket.receive([0x91, 64, 75], now: 15)
    #expect(pocket.receive([0x81, 64, 0], now: 16).isEmpty)
    _ = pocket.receive([0x91, 67, 90], now: 17)
    #expect(pocket.expire(now: 1 + ttl) == [note(64, channel: 1)])
    #expect(pocket.receive([0x81, 67, 0], now: 2 + ttl) == [note(67, channel: 1)])
    _ = pocket.receive([0xB1, 64, 127], now: 50)
    #expect(pocket.expire(now: 50 + ttl).isEmpty)
    _ = pocket.receive([0x91, 69, 82], now: 51 + ttl)
    #expect(pocket.receive([0x81, 69, 0], now: 52 + ttl) == [note(69, channel: 1)])
    #expect(pocket.release().isEmpty)
}

private func padFrame(_ pressed: Set<SensorSignal>) throws -> GamepadFrame {
    try #require(GamepadFrame(
        buttons: GamepadFrame.buttons.map { pressed.contains($0) ? 1 : 0 },
        triggers: [0, 0], sticks: [0, 0, 0, 0]
    ))
}

@Test func xboxRoutePrimesHeldControlsAndAReconnectNeedsNewPresses() throws {
    var pad = StudioGamepadNotes()
    let a = try padFrame([.padA])
    let b = try padFrame([.padB])
    let neutral = try padFrame([])
    #expect(pad.receive(a).isEmpty)
    #expect(pad.receive(a).isEmpty)
    #expect(pad.receive(neutral).isEmpty)
    let ab = pad.receive(try padFrame([.padA, .padB]))
    #expect(ab.count == 2)
    #expect(ab.allSatisfy { $0.count == 3 && $0[0] == 0x90 && $0[2] > 0 })
    #expect(Set(ab.compactMap { $0.dropFirst().first }) == Set<UInt8>([60, 62]))
    #expect(pad.receive(b) == [[0x80, 60, 0]])
    #expect(pad.release() == [[0x80, 62, 0]])
    #expect(pad.release().isEmpty)
    #expect(pad.receive(b).isEmpty)
    #expect(pad.receive(neutral).isEmpty)
    #expect(pad.receive(b).count == 1)
}

@Test func xboxPressAndReleaseBetweenPollsStillProducesOneShortNote() throws {
    var pad = StudioGamepadNotes()
    let watched: Set<SensorSignal> = [.padA]
    let neutral = try padFrame([])
    _ = pad.receive(neutral)
    #expect(pad.receive(button: .padA, pressed: true) == [0x90, 60, 100])
    // Polling another button does not fabricate an A release.
    #expect(pad.receive(try padFrame([.padB]), ignoring: watched) == [[0x90, 62, 100]])
    #expect(pad.receive(button: .padA, pressed: true) == nil)
    #expect(pad.receive(button: .padA, pressed: false) == [0x80, 60, 0])
    #expect(pad.receive(neutral, ignoring: watched) == [[0x80, 62, 0]])
    #expect(pad.release().isEmpty)
    #expect([60, 62, 64, 67].compactMap(StudioGamepadNotes.buttonName) == ["A", "B", "X", "Y"])
}
