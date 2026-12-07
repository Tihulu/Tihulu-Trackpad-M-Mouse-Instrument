import Testing
@testable import NoSpeakerCore

@Test func mobilePlaySetupRolesKeepOnlyTheChosenDeviceAndExistingRoutes() throws {
    for source in [SensorSource.phone, .tablet] {
        for role in PlaySetupMobileRole.allCases {
            let patch = try #require(role.patch(source: source))
            #expect(patch.isValid)
            #expect(PhysicalPatchRuntime.supports(patch, allowRemote: true))
            #expect(Set(patch.routes.map(\.source)) == [source])
            switch role {
            case .notes:
                #expect(patch.routes.filter { $0.destination.kind == .note }.map { $0.destination.number }
                        == [48, 50, 52, 53, 55, 57, 59, 60])
                #expect(Set(patch.routes.map { $0.destination.channel }) == [source == .phone ? 0 : 1])
                #expect(patch.routes.contains { $0.destination.kind == .sustain })
            case .drums:
                #expect(patch.routes.map(\.signal) == RemoteDrumPads.signals)
                #expect(patch.routes.allSatisfy { $0.destination.kind == .note && $0.destination.channel == 9 })
                #expect(patch.routes.map { $0.destination.number } == RemoteDrumPads.defaults.map(\.note))
            case .helper:
                #expect(patch.routes.map(\.signal) == RemotePedalboard.signals)
                #expect(!patch.routes.contains { $0.destination.kind == .note })
                #expect(patch.routes.map(\.destination) == RemotePedalboard.routes(source: source).map(\.destination))
            }
        }
    }
}

@Test func mobilePlaySetupRejectsSourcesOwnedByOtherSetupFlows() {
    for role in PlaySetupMobileRole.allCases {
        for source in SensorSource.allCases where source != .phone && source != .tablet {
            #expect(role.patch(source: source) == nil)
        }
    }
}
