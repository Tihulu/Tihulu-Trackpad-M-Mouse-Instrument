#if os(macOS) && DEBUG
import Foundation
import Testing
import NoSpeakerCore
@testable import NoSpeakerStudio

@MainActor
private final class InputFixture {
    var now = 10.0
    var commands: [SensorCommand] = []
    var failRelease = false
    let preset: StudioInstrumentPreset
    lazy var input = NativeInputSession(midiPortName: preset.rawValue, level: { 1 },
                                        lifecycleChanged: {}, clock: { self.now }, preferences: nil)

    init(_ preset: StudioInstrumentPreset) { self.preset = preset }

    func start() throws {
        let patch = try #require(preset.patch(root: 60, channel: 3))
        try input.startForInspection(.init(preset: preset, patch: patch, root: 60, channel: 3)) { command in
            self.commands.append(command)
            return !self.failRelease || command.value != 0
        }
    }

    func pad(pressed: Bool) throws {
        now += 0.01
        var buttons = Array(repeating: 0.0, count: 12)
        if pressed { buttons[0] = 1.0 }
        let frame = try #require(GamepadFrame(buttons: buttons, triggers: [0, 0], sticks: [0, 0, 0, 0]))
        input.receiveGamepad(frame, receipt: now)
    }

    func camera(aperture: Double) throws {
        now += 0.01
        let hand = try #require(AirHandSample.debugSample(x: 0.5, y: 0.5, aperture: aperture))
        input.receiveHand(hand, receipt: now)
    }
}

@MainActor @Test
func nativeInputPanelScopesControlsAndRangeRetiresNotesBeforeNeutralRearm() throws {
    let pad = InputFixture(.melody), hand = InputFixture(.pinch), owner = UUID()
    try pad.start(); try hand.start()
    let token = try #require(pad.input.panelSession)
    try pad.pad(pressed: false); try pad.pad(pressed: true)
    let notes = pad.commands.filter { $0.destination.kind == .note && $0.value > 0 }
    let note = try #require(notes.first?.destination)
    let otherBefore = hand.commands
    let range = try #require(MIDIPanelNoteRange(low: note.number + 1, high: 127))
    let pedal = SensorDestination(.sustain, channel: note.channel)
    #expect(pad.input.sendPanel(.init(pedal, value: 127), owner: owner, session: token))
    let beforeRange = pad.commands.count
    #expect(pad.input.setPanelRange(range, session: token))
    #expect(pad.commands.contains(.init(note, value: 0)))
    let retired = Array(pad.commands.dropFirst(beforeRange))
    #expect(retired.first == .init(pedal, value: 0) && retired.last == .init(pedal, value: 127))
    let attacks = pad.commands.filter { $0.destination.kind == .note && $0.value > 0 }.count
    try pad.pad(pressed: true)
    try pad.pad(pressed: false); try pad.pad(pressed: true)
    #expect(pad.commands.filter { $0.destination.kind == .note && $0.value > 0 }.count == attacks)
    #expect(hand.commands == otherBefore && hand.input.run != nil)
    let channel = try #require(pad.input.panelChannels.first)
    let bend = SensorCommand(.init(.pitchBend, channel: channel), value: 12000)
    #expect(pad.input.sendPanel(bend, owner: owner, session: token))
    #expect(!pad.input.sendPanel(.init(.init(.pitchBend, channel: 15), value: 12000), owner: owner, session: token))
    pad.input.releasePanel(owner, session: token)
    #expect(pad.commands.last?.destination == bend.destination && pad.commands.last?.value == 8192)
    pad.input.stop()
    let stopped = pad.commands
    #expect(!pad.input.sendPanel(bend, owner: owner, session: token))
    #expect(pad.commands == stopped)
    hand.input.stop()
}

@MainActor @Test
func nativeInputPanelCleanupFailureCannotBeInheritedByAnotherSession() throws {
    let pad = InputFixture(.controllerHelper), owner = UUID()
    try pad.start()
    let token = try #require(pad.input.panelSession), channel = try #require(pad.input.panelChannels.first)
    #expect(pad.input.sendPanel(.init(.init(.controlChange, channel: channel, number: 1), value: 100), owner: owner, session: token))
    pad.failRelease = true
    pad.input.releasePanel(owner, session: token)
    #expect(pad.input.run == nil && pad.input.hasPendingCleanup)
    #expect(throws: WorkspaceArchiveError.self) { try pad.start() }
    pad.failRelease = false
    pad.input.stop()
    #expect(!pad.input.hasPendingCleanup)
    try pad.start()
    #expect(pad.input.panelSession != token)
    pad.input.stop()
    let drums = InputFixture(.drums)
    try drums.start()
    let drumToken = try #require(drums.input.panelSession)
    #expect(!drums.input.setPanelRange(MIDIPanelNoteRange(low: 60, high: 72), session: drumToken))
    drums.input.stop()
}

@MainActor @Test
func samePitchAndChannelInTwoNativeStudiosHaveIndependentNoteOffs() throws {
    let hand = InputFixture(.pinch), pad = InputFixture(.melody)
    try hand.start()
    try pad.start()
    try hand.camera(aperture: 1)
    try hand.camera(aperture: 1)
    try hand.camera(aperture: 0)
    try pad.pad(pressed: true)
    #expect(pad.input.status == "Release all buttons and triggers, then center both sticks.")
    #expect(pad.commands.isEmpty)
    try pad.pad(pressed: false)
    #expect(pad.input.status == "Listening for the selected controller.")
    try pad.pad(pressed: true)
    let note = SensorDestination(.note, channel: 3, number: 60)
    #expect(hand.commands.contains { $0.destination == note && $0.value > 0 })
    #expect(pad.commands.contains { $0.destination == note && $0.value > 0 })
    let before = pad.commands
    hand.input.stop()
    #expect(hand.commands.last == SensorCommand(note, value: 0))
    #expect(pad.input.run != nil && pad.commands == before)
    try pad.pad(pressed: false)
    #expect(pad.commands.last == SensorCommand(note, value: 0))
    pad.input.stop()
}

@MainActor @Test
func failedReleaseAndStaleCallbackRetireOnlyTheirOwnNativeInput() throws {
    let hand = InputFixture(.pinch), pad = InputFixture(.melody)
    try hand.start()
    try pad.start()
    try pad.pad(pressed: false)
    try pad.pad(pressed: true)
    pad.failRelease = true
    pad.input.receiveGamepad(nil, receipt: pad.now - 1)
    #expect(pad.input.run == nil && pad.input.hasPendingCleanup)
    #expect(throws: WorkspaceArchiveError.self) { try pad.start() }
    #expect(hand.input.run?.preset == .pinch && !hand.input.hasPendingCleanup)
    let prior = pad.commands
    try pad.pad(pressed: true)
    #expect(pad.commands == prior)
    pad.failRelease = false
    pad.input.stop()
    #expect(!pad.input.hasPendingCleanup)
    #expect(pad.commands.count == prior.count + 1)
    try pad.start()
    #expect(pad.input.run?.preset == .melody && hand.input.run?.preset == .pinch)
    hand.input.stop()
    pad.input.stop()
}
@MainActor @Test
func nativeControllerDrumVibrationFollowsAcceptedAttacks() throws {
    let kick = SensorDestination(.note, channel: 9, number: 36)
    let snare = SensorDestination(.note, channel: 9, number: 38)
    let cc = SensorDestination(.controlChange, channel: 9, number: 74)
    let silent = NativeInputSession.controllerDrumPulse([.init(kick, value: 0), .init(cc, value: 127), .init(kick, value: 128)])
    #expect(silent == nil)

    let soft = try #require(NativeInputSession.controllerDrumPulse([.init(kick, value: 32)]))
    let loud = try #require(NativeInputSession.controllerDrumPulse([.init(kick, value: 127)]))
    let quiet = try #require(NativeInputSession.controllerDrumPulse([.init(kick, value: 1)]))
    let quietSnare = try #require(NativeInputSession.controllerDrumPulse([.init(snare, value: 1)]))
    #expect(abs(quiet.strong - 0.8 * (0.20 + 0.80 / 127)) < 0.000001)
    #expect(abs(quietSnare.weak - quiet.strong) < 0.000001)
    #expect(abs(quietSnare.strong - quiet.strong * 0.456) < 0.000001)
    #expect(abs(quiet.weak - quiet.strong * 0.472) < 0.000001)
    #expect(abs(soft.strong - 0.8 * (0.20 + 0.80 * 32 / 127)) < 0.000001)
    #expect(abs(loud.strong - 0.8) < 0.000001)
    #expect(quiet.strong < soft.strong)
    #expect(soft.strong < loud.strong)
    #expect(loud.strong > loud.weak)
    #expect(quiet.milliseconds == 94)
    #expect(quietSnare.milliseconds == 52)

    let combined = try #require(NativeInputSession.controllerDrumPulse([.init(snare, value: 127)], merging: loud))
    #expect(combined.strong == loud.strong)
    #expect(combined.weak > loud.weak)
    #expect(combined.milliseconds == 94)
}
@MainActor @Test
func nativeDrumFeedbackKeepsAtMostFourExplicitControllerIdentities() {
    let room = InputFixture(.drums).input
    let ids = (0..<5).map { _ in UUID() }
    room.setDrumSharing(true, input: ids[0], enabled: true)
    #expect(room.drumVibrationRecipients == [ids[0]])
    for id in ids.dropFirst() { room.setDrumRecipient(id, selected: true, enabled: true) }
    #expect(room.drumVibrationRecipients == Set(ids.prefix(4)))

    // Reordering and a fifth device do not replace the disconnected recipient.
    room.pruneDrumRecipients(connected: Set([ids[4], ids[3], ids[1], ids[0]]))
    #expect(room.drumVibrationRecipients == Set([ids[0], ids[1], ids[3]]))
    room.setDrumRecipient(ids[4], selected: true, enabled: true)
    #expect(room.drumVibrationRecipients == Set([ids[0], ids[1], ids[3], ids[4]]))
    #expect(room.run == nil)
}
#endif
