import Testing
@testable import NoSpeakerCore

@Test func quickStartProfilesUseOnlySupportedBoundedRoutes() throws {
    for preset in MusicianQuickStart.allCases {
        let patch = try #require(preset.patch())
        #expect(patch.isValid)
        #expect(!patch.routes.isEmpty)
        #expect(patch.routes.count <= SensorRouter.maxMappings)
        #expect(PhysicalPatchRuntime.supports(patch, allowRemote: true))
    }
}

@Test func simpleQuickStartsDoNotRequireUnrelatedDevices() throws {
    let phone = try #require(MusicianQuickStart.phoneDrums.patch())
    #expect(Set(phone.routes.map(\.source)) == [.phone])
    #expect(Set(phone.routes.map { $0.destination.channel }) == [9])
    let air = try #require(MusicianQuickStart.phoneAirDrums.patch())
    let strike = try #require(air.routes.first)
    #expect(air.routes.count == 1)
    #expect(strike.source == .phone && strike.signal == .airStrike)
    #expect(strike.destination == .init(.note, channel: 9, number: 38))
    let lead = try #require(MusicianQuickStart.controllerLead.patch())
    #expect(Set(lead.routes.map(\.source)) == [.gamepad1])
    #expect(Set(lead.routes.map { $0.destination.channel }) == [3])
    let helper = try #require(MusicianQuickStart.controllerHelper.patch())
    #expect(Set(helper.routes.map(\.source)) == [.gamepad1])
    #expect(Set(helper.routes.map { $0.destination.channel }) == [0])
    #expect(!helper.routes.contains { $0.destination.kind == .note })
    #expect(!helper.routes.contains {
        $0.destination.kind == .controlChange && [7, 11].contains($0.destination.number)
    })
    #expect(helper.routes.contains { $0.destination.kind == .sustain })
}

@Test func quickStartDuosKeepSeparateSourcesAndChannels() throws {
    let controllers = try #require(MusicianQuickStart.controllerDuo.patch())
    #expect(Set(controllers.routes.map(\.source)) == [.gamepad1, .gamepad2])
    #expect(Set(controllers.routes.filter { $0.source == .gamepad1 }.map { $0.destination.channel }) == [3])
    #expect(Set(controllers.routes.filter { $0.source == .gamepad2 }.map { $0.destination.channel }) == [9])
    let mobile = try #require(MusicianQuickStart.mobileDuo.patch())
    #expect(Set(mobile.routes.map(\.source)) == [.phone, .tablet])
    #expect(Set(mobile.routes.filter { $0.source == .phone }.map { $0.destination.channel }) == [9])
    #expect(Set(mobile.routes.filter { $0.source == .tablet }.map { $0.destination.channel }) == [1])
    var quickParty = try #require(MusicianQuickStart.fullParty.patch())
    var originalParty = try #require(PartyJamPreset.patch())
    // Existing mobile/camera factories generate fresh route IDs on every call.
    for index in quickParty.routes.indices { quickParty.routes[index].id = String(index) }
    for index in originalParty.routes.indices { originalParty.routes[index].id = String(index) }
    #expect(quickParty == originalParty)
}

@Test func quickStartExpressionUsesOnlyRequestedDeviceAndSeparateChannels() throws {
    let phone = try #require(MusicianQuickStart.phoneExpression.patch())
    let tablet = try #require(MusicianQuickStart.tabletExpression.patch())
    #expect(Set(phone.routes.map(\.source)) == [.phone])
    #expect(Set(tablet.routes.map(\.source)) == [.tablet])
    #expect(Set(phone.routes.map { $0.destination.channel }) == [0])
    #expect(Set(tablet.routes.map { $0.destination.channel }) == [1])
    #expect(phone.routes.filter { $0.destination.kind == .note }.map { $0.destination.number } == [48,50,52,53,55,57,59,60])
    #expect(tablet.routes.contains { $0.destination.kind == .sustain })
}

@Test func controllerDrumQuickStartRequiresOnlyOneControllerAndGMDrumChannel() throws {
    let patch = try #require(MusicianQuickStart.controllerDrums.patch())
    #expect(Set(patch.routes.map(\.source)) == [.gamepad1])
    #expect(Set(patch.routes.map { $0.destination.channel }) == [9])
    #expect(patch.routes.count == 8)
    #expect(patch.routes.allSatisfy { $0.destination.kind == .note })
}

@Test func gamepadHybridKeepsKitAndHelperChannelsSeparateAndRejectsSharedKitChannel() throws {
    let patch = try #require(MusicianQuickStart.controllerDrumsHelper.patch(helperChannel: 4))
    #expect(patch.routes.count == 12)
    #expect(Set(patch.routes.map(\.source)) == [.gamepad1])
    #expect(Set(patch.routes.filter { $0.destination.kind == .note }.map { $0.destination.channel }) == [9])
    #expect(Set(patch.routes.filter { $0.destination.kind != .note }.map { $0.destination.channel }) == [4])
    #expect(MusicianQuickStart.controllerDrumsHelper.patch(helperChannel: 9) == nil)
    #expect(MusicianQuickStart.controllerHelper.patch(helperChannel: 16) == nil)
    let helper = try #require(MusicianQuickStart.controllerHelper.patch(helperChannel: 6))
    #expect(Set(helper.routes.map { $0.destination.channel }) == [6])
    #expect(GamepadQuickPerformance.matches(patch, template: .controllerDrumsHelper, helperChannel: 4))
    #expect(!GamepadQuickPerformance.matches(patch, template: .controllerDrumsHelper, helperChannel: 0))
    #expect(!GamepadQuickPerformance.matches(patch, template: .controllerDrums, helperChannel: 4))
    #expect(GamepadQuickPerformance.label(for: .init(.note, channel: 9, number: 36)) == "Kick · Note 36")
    #expect(GamepadQuickPerformance.label(for: .init(.controlChange, channel: 4, number: 74)) == "Filter · CC74")
    let projection = DAWSetupProjection(patch: patch, sendMIDI: true)
    #expect(projection.port == "TIHULU Instrument Builder")
    #expect(projection.channels.map(\.number) == [5, 10])
}

@Test func gamepadHybridPhysicalFramesReleaseKitAndHelperWithoutCrossChannelCommands() throws {
    let patch = try #require(MusicianQuickStart.controllerDrumsHelper.patch(helperChannel: 4))
    var runtime = PhysicalPatchRuntime()
    try runtime.configure(patch)
    let idle = try #require(GamepadFrame(buttons: Array(repeating: 0, count: 12), triggers: [0,0], sticks: [0,0,0,0]))
    var buttons = Array(repeating: 0.0, count: 12); buttons[0] = 1; buttons[1] = 1
    let held = try #require(GamepadFrame(buttons: buttons, triggers: [0.8,1], sticks: [0.5,0,0,0.5]))
    #expect(runtime.receiveGamepad(source: .gamepad1, frame: held, now: 1).isEmpty)
    #expect(runtime.receiveGamepad(source: .gamepad1, frame: idle, now: 1.01).isEmpty)
    let on = runtime.receiveGamepad(source: .gamepad1, frame: held, now: 1.02)
    #expect(on.contains(.init(.init(.note, channel: 9, number: 36), value: 100)))
    #expect(on.contains(.init(.init(.note, channel: 9, number: 38), value: 100)))
    #expect(on.contains(.init(.init(.sustain, channel: 4), value: 127)))
    #expect(on.contains { $0.destination == .init(.pitchBend, channel: 4) && $0.value > 8192 })
    #expect(on.contains { $0.destination == .init(.controlChange, channel: 4, number: 1) && $0.value > 0 })
    #expect(on.allSatisfy { $0.destination.channel == ($0.destination.kind == .note ? 9 : 4) })
    let off = runtime.releaseGamepad(.gamepad1)
    #expect(off.contains(.init(.init(.note, channel: 9, number: 36), value: 0)))
    #expect(off.contains(.init(.init(.note, channel: 9, number: 38), value: 0)))
    #expect(off.contains(.init(.init(.sustain, channel: 4), value: 0)))
    #expect(off.contains(.init(.init(.pitchBend, channel: 4), value: 8192)))
    #expect(off.contains(.init(.init(.controlChange, channel: 4, number: 1), value: 0)))
    #expect(off.contains(.init(.init(.controlChange, channel: 4, number: 74), value: 0)))
    #expect(runtime.receiveGamepad(source: .gamepad1, frame: held, now: 1.03).isEmpty)
    #expect(runtime.receiveGamepad(source: .gamepad1, frame: idle, now: 1.04).isEmpty)
    #expect(runtime.receiveGamepad(source: .gamepad1, frame: held, now: 1.05).contains(.init(.init(.note, channel: 9, number: 36), value: 100)))
}

@Test func webcamDuoSeparatesTheTwoInvitedPlayersAndTheirKeyboardHelpers() throws {
    let patch = try #require(MusicianQuickStart.webcamDuo.patch())
    #expect(PhysicalPatchRuntime.supports(patch, allowRemote: true))
    #expect(Set(patch.routes.map(\.source)) == [.phone, .tablet])
    for (source, channel, root) in [(SensorSource.phone, 0, 60), (.tablet, 1, 36)] {
        let routes = patch.routes.filter { $0.source == source }
        #expect(Set(routes.map { $0.destination.channel }) == [channel])
        #expect(routes.filter { $0.destination.kind == .note }.map { $0.destination.number }
                == [0,2,4,5,7,9,11,12].map { root + $0 })
        let controls = routes.filter { RemotePedalboard.signals.contains($0.signal) }
        #expect(controls.map(\.destination) == [.init(.controlChange, channel: channel, number: 1),
                                              .init(.pitchBend, channel: channel),
                                              .init(.controlChange, channel: channel, number: 74),
                                              .init(.sustain, channel: channel)])
    }
}

@Test func webcamSoloUsesOneInvitationForNotesAndKeyboardEffects() throws {
    let patch = try #require(MusicianQuickStart.webcamSolo.patch())
    #expect(Set(patch.routes.map(\.source)) == [.phone])
    #expect(Set(patch.routes.map { $0.destination.channel }) == [0])
    #expect(patch.routes.filter { $0.destination.kind == .note }.count == 8)
    #expect(patch.routes.contains { $0.signal == .pedalSustain && $0.destination == .init(.sustain) })
    #expect(DAWSetupProjection(patch: patch, sendMIDI: true).port == "TIHULU Instrument Builder")
    #expect(RemotePlayerMIDIPlan(patch: patch) == nil)
}

@Test func nativeWebcamRoutesReachOneInstrumentWithIndependentReleases() throws {
    let instrument = try #require(MusicianQuickStart.macWebcamNotes.patch())
    let helper = try #require(MusicianQuickStart.macWebcamHelper.patch())
    #expect(PhysicalPatchRuntime.supports(instrument) && PhysicalPatchRuntime.supports(helper))
    #expect(instrument.routes.contains { $0.destination == .init(.note, channel: 0, number: 60) })
    #expect(helper.routes.count == 2 && helper.routes.allSatisfy { $0.source == .camera && $0.destination.channel == 0 })
    var runtime = PhysicalPatchRuntime()
    try runtime.configure(helper)
    let hand = AirHandSample.debugSample(x: 0.8, y: 0.7, aperture: 0.8)
    _ = runtime.receiveHelperHands(left: hand, right: hand, hostTime: 0, now: 0)
    let controls = runtime.receiveHelperHands(left: hand, right: hand, hostTime: 0.07, now: 0.07)
    #expect(controls.contains { $0.destination == .init(.pitchBend) && $0.value > 8192 })
    #expect(controls.contains { $0.destination == .init(.controlChange, number: 1) && $0.value > 0 })
    #expect(runtime.receiveHelperHands(left: nil, right: hand, hostTime: 0.14, now: 0.14) == [.init(.init(.pitchBend), value: 8192)])
    #expect(runtime.releaseCamera() == [.init(.init(.controlChange, number: 1), value: 0)])
}
