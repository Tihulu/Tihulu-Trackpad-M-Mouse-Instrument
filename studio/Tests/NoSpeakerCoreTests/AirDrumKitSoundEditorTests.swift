import Testing
@testable import NoSpeakerCore

struct AirDrumKitSoundEditorTests {
    @Test func addOneSoundAndPrepareRemainingVisiblePads() throws {
        let base = InstrumentPatch.starter
        let changed = try #require(AirDrumKitSoundEditor.assigning(in: base, source: .phone,
            slot: 1, note: 49, channel: 9, velocity: 83))
        #expect(Array(changed.routes.prefix(base.routes.count)) == base.routes)
        #expect(changed.routes.count == base.routes.count+1)
        #expect(AirDrumKitSoundEditor.title(in: changed, source: .phone, slot: 1) ==
                RemoteDrumPads.defaults[6].label)
        #expect(AirDrumKitSoundEditor.routes(in: changed, source: .tablet, slot: 1).isEmpty)
        let prepared = try #require(AirDrumKitLayout.mini.preparing(changed, source: .phone))
        #expect(prepared.routes.count == base.routes.count+6)
        #expect(AirDrumKitSoundEditor.routes(in: prepared, source: .phone, slot: 1) ==
                AirDrumKitSoundEditor.routes(in: changed, source: .phone, slot: 1))
        #expect(try InstrumentPatch.read(prepared.archive()) == prepared)
    }

    @Test func retargetPreservesIdentityAndAllOtherRoutes() throws {
        var base = InstrumentPatch.starter
        base.routes += RemoteDrumPads.routes(source: .phone)
        base.routes += RemoteDrumPads.routes(source: .tablet)
        let index = try #require(base.routes.firstIndex { $0.source == .phone && $0.signal == .drumPad2 })
        base.routes[index].priority = 7
        base.routes[index].threshold = 0.65
        base.routes[index].hysteresis = 0.1
        let original = base.routes[index]
        let changed = try #require(AirDrumKitSoundEditor.assigning(in: base, source: .phone,
            slot: 1, note: 60, channel: 2, velocity: 75))
        var expected = original
        expected.destination.number = 60
        expected.destination.channel = 2
        expected.velocity = 75
        #expect(changed.routes[index] == expected)
        #expect(changed.routes.count == base.routes.count)
        for i in base.routes.indices where i != index { #expect(changed.routes[i] == base.routes[i]) }
        #expect(AirDrumKitSoundEditor.title(in: changed, source: .phone, slot: 1) == "C4")
        #expect(AirDrumKitSoundEditor.detail(expected) == "C4 · MIDI 60 · Ch 3 · Vel 75")
    }

    @Test func layeredMappingIsNotOverwritten() throws {
        var base = InstrumentPatch.starter
        var first = RemoteDrumPads.routes(source: .phone)[0]
        first.id = "layer-a"
        var second = first
        second.id = "layer-b"
        second.destination.number = 38
        base.routes += [first,second]
        #expect(base.isValid)
        #expect(AirDrumKitSoundEditor.title(in: base, source: .phone, slot: 0) == "2 targets")
        #expect(AirDrumKitSoundEditor.assigning(in: base, source: .phone, slot: 0,
            note: 51, channel: 9, velocity: 100) == nil)
        #expect(AirDrumKitSoundEditor.routes(in: base, source: .phone, slot: 0) == [first,second])
    }

    @Test func invalidInputsAndCapacityRejectWithoutChangingPatch() {
        let base = InstrumentPatch.starter
        for slot in [-1,8] {
            #expect(AirDrumKitSoundEditor.assigning(in: base, source: .phone, slot: slot,
                note: 36, channel: 9, velocity: 100) == nil)
        }
        for source in [SensorSource.gamepad1,.phone2,.tablet2] {
            #expect(AirDrumKitSoundEditor.assigning(in: base, source: source, slot: 0,
                note: 36, channel: 9, velocity: 100) == nil)
        }
        for (note,channel,velocity) in [(-1,9,100),(128,9,100),(36,-1,100),(36,16,100),(36,9,0),(36,9,128)] {
            #expect(AirDrumKitSoundEditor.assigning(in: base, source: .phone, slot: 0,
                note: note, channel: channel, velocity: velocity) == nil)
        }
        let routes = (0..<SensorRouter.maxMappings).map { i in
            SensorMapping(id: "existing-\(i)", source: .trackpad, signal: .contact,
                          destination: .init(.note, number: i))
        }
        let full = InstrumentPatch(name: "Full draft", routes: routes)
        #expect(full.isValid)
        #expect(AirDrumKitSoundEditor.assigning(in: full, source: .tablet, slot: 0,
            note: 36, channel: 9, velocity: 100) == nil)
        #expect(full.routes == routes)
    }

    @Test func hiddenSlotAndOtherDeviceRemainUnchanged() throws {
        var base = InstrumentPatch.starter
        base.routes += RemoteDrumPads.routes(source: .phone)
        base.routes += RemoteDrumPads.routes(source: .tablet)
        base.airDrumKitLayout = .mini
        let hidden = AirDrumKitSoundEditor.routes(in: base, source: .phone, slot: 7)
        let other = AirDrumKitSoundEditor.routes(in: base, source: .tablet, slot: 0)
        let changed = try #require(AirDrumKitSoundEditor.assigning(in: base, source: .phone,
            slot: 0, note: 38, channel: 9, velocity: 64))
        #expect(changed.airDrumKitLayout == base.airDrumKitLayout)
        #expect(AirDrumKitSoundEditor.routes(in: changed, source: .phone, slot: 7) == hidden)
        #expect(AirDrumKitSoundEditor.routes(in: changed, source: .tablet, slot: 0) == other)
    }
}
