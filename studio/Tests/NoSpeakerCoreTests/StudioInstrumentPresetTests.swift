import Testing
import NoSpeakerCore

@Test func nativeRoomPresetsUseExistingRealDeviceMappings() throws {
    for preset in StudioInstrumentPreset.allCases {
        let patch = try #require(preset.patch(root:61,channel:5))
        #expect(patch.isValid)
        #expect(!patch.routes.isEmpty)
        let sources = Set(patch.routes.map(\.source))
        if preset.isCamera {
            #expect(sources == [.camera])
            #expect(patch.routes.allSatisfy { $0.destination.channel == 5 })
            if preset != .wah { #expect(patch.routes.contains { $0.destination.kind == .note && $0.destination.number == 61 }) }
        } else if preset.isController {
            #expect(sources == [.gamepad1])
        } else {
            let mobile = try #require(preset.mobile)
            #expect(sources == [mobile.source])
            #expect(PhysicalPatchRuntime.supports(patch,allowRemote:true))
        }
        #expect(preset.patch(root:128,channel:0) == nil)
        #expect(preset.patch(root:60,channel:16) == nil)
    }
}
