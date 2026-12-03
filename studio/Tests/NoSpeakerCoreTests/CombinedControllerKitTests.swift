import Testing
@testable import NoSpeakerCore

struct CombinedControllerKitTests {
    @Test func mobileKitEditAndControllerRemapSurviveOnePatchArchive() throws {
        let duo = try #require(MusicianQuickStart.controllerDuo.patch())
        let before = GamepadMapPresentation.assignments(in: duo, source: .gamepad1)
        let phone = try #require(AirDrumKitSoundEditor.assigning(
            in: duo, source: .phone, slot: 1, note: 49, channel: 9, velocity: 83))
        let tablet = try #require(AirDrumKitSoundEditor.assigning(
            in: phone, source: .tablet, slot: 1, note: 62, channel: 2, velocity: 70))
        let edited = try GamepadMappingEditor.replace(in: tablet, source: .gamepad2, signal: .padA,
            destinations: [.init(.note, channel: 9, number: 51)])
        let saved = try InstrumentPatch.read(edited.archive())
        #expect(GamepadMapPresentation.assignments(in: saved, source: .gamepad1) == before)
        #expect(GamepadMapPresentation.assignments(in: saved, source: .gamepad2)[.padA]?.compact == "Ride")
        let phoneRoute = try #require(AirDrumKitSoundEditor.routes(in: saved, source: .phone, slot: 1).first)
        let tabletRoute = try #require(AirDrumKitSoundEditor.routes(in: saved, source: .tablet, slot: 1).first)
        #expect(phoneRoute.destination == .init(.note, channel: 9, number: 49))
        #expect(phoneRoute.velocity == 83)
        #expect(tabletRoute.destination == .init(.note, channel: 2, number: 62))
        #expect(tabletRoute.velocity == 70)
    }
}
