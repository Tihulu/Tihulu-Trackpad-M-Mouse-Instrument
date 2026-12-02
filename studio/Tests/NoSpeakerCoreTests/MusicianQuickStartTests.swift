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
