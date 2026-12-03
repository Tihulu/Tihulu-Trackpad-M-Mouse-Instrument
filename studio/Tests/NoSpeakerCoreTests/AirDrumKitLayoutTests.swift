import Foundation
import Testing
@testable import NoSpeakerCore

struct AirDrumKitLayoutTests {
    @Test func factoryKitsUseStablePadSlots() {
        #expect(AirDrumKitLayout.mini.isValid)
        #expect(AirDrumKitLayout.full.isValid)
        #expect(AirDrumKitLayout.mini.visibleSlots == [0,1,2,4,5,6])
        #expect(AirDrumKitLayout.full.visibleSlots == Array(0..<8))
        #expect(AirDrumKitLayout.full.overlappingSlots.isEmpty)
    }

    @Test func transferContainsOnlyVersionedGeometry() throws {
        var kit = AirDrumKitLayout.mini
        let moved = kit.move(slot: 1, x: 38.25, y: 62.5)
        #expect(moved)
        let code = try #require(kit.transferCode())
        let object = try #require(JSONSerialization.jsonObject(with: Data(code.utf8)) as? [String: Any])
        #expect(Set(object.keys) == Set(["version","parts"]))
        #expect(object["version"] as? Int == 1)
        let parts = try #require(object["parts"] as? [[String: Any]])
        #expect(parts.count == 8)
        for (index, part) in parts.enumerated() {
            #expect(Set(part.keys) == Set(["slot","x","y","radius","visible"]))
            #expect(part["slot"] as? Int == index)
            #expect(part["visible"] as? Bool == kit.parts[index].visible)
        }
        #expect(parts[1]["x"] as? Double == 38.25)
        #expect(parts[1]["y"] as? Double == 62.5)
        #expect(code.utf8.count <= 2048)
    }

    @Test func moveAndResizeStayWithinCanvas() {
        var kit = AirDrumKitLayout.mini
        let result1 = kit.move(slot: 1, x: -40, y: 180)
        #expect(result1)
        #expect(kit.parts[1].x == 11)
        #expect(kit.parts[1].y == 89)
        let result2 = kit.resize(slot: 1, radius: 99)
        #expect(result2)
        #expect(kit.parts[1].radius == 18)
        #expect(kit.parts[1].x == 18)
        #expect(kit.parts[1].y == 82)
        #expect(kit.isValid)
        let before = kit
        let result3 = kit.move(slot: 9, x: 0, y: 0)
        #expect(!result3)
        let result4 = kit.move(slot: 1, x: .nan, y: 0)
        #expect(!result4)
        let result5 = kit.resize(slot: 1, radius: .infinity)
        #expect(!result5)
        #expect(kit == before)
    }

    @Test func overlapWarningAndVisibilityPreserveLogicalSlots() {
        var kit = AirDrumKitLayout.full
        let result6 = kit.move(slot: 1, x: kit.parts[0].x, y: kit.parts[0].y)
        #expect(result6)
        #expect(kit.overlappingSlots.contains(0))
        #expect(kit.overlappingSlots.contains(1))
        let result7 = kit.setVisible(slot: 1, false)
        #expect(result7)
        #expect(!kit.overlappingSlots.contains(1))
        for slot in 2..<8 {
            let hidden = kit.setVisible(slot: slot, false)
            #expect(hidden)
        }
        let result8 = kit.setVisible(slot: 0, false)
        #expect(!result8)
        #expect(kit.visibleSlots == [0])
        let result9 = kit.setVisible(slot: 7, true)
        #expect(result9)
        #expect(kit.visibleSlots == [0,7])
        #expect(kit.isValid)
    }

    @Test func layoutRoundTripsAndOldArchiveHasNoLayout() throws {
        let old = InstrumentPatch.starter
        #expect(try InstrumentPatch.read(old.archive()).airDrumKitLayout == nil)
        var kit = AirDrumKitLayout.mini
        kit.move(slot: 6, x: 60, y: 20)
        var patch = old
        patch.airDrumKitLayout = kit
        let decoded = try InstrumentPatch.read(patch.archive())
        #expect(decoded == patch)
        #expect(decoded.routes == old.routes)
    }

    @Test func prepareKeepsCustomRoutesAndAddsOnlyMissingVisiblePads() throws {
        var custom = RemoteDrumPads.routes(source: .phone)[0]
        custom.destination.number = 35
        var patch = InstrumentPatch.starter
        patch.routes.append(custom)
        let kit = AirDrumKitLayout.mini
        #expect(kit.missingSlots(in: patch, source: .phone) == [1,2,4,5,6])
        let next = try #require(kit.preparing(patch, source: .phone))
        #expect(Array(next.routes.prefix(patch.routes.count)) == patch.routes)
        #expect(next.routes.count == patch.routes.count + 5)
        #expect(next.airDrumKitLayout == kit)
        #expect(kit.missingSlots(in: next, source: .phone).isEmpty)
        #expect(kit.preparing(next, source: .phone) == next)
        #expect(kit.preparing(patch, source: .gamepad1) == nil)
        let other = try #require(kit.preparing(next, source: .tablet))
        #expect(Array(other.routes.prefix(next.routes.count)) == next.routes)
        #expect(other.routes.count == next.routes.count + 6)
    }

    @Test func invalidDecodedLayoutCannotPrepareOrEnterArchive() throws {
        let data = try JSONEncoder().encode(AirDrumKitLayout.mini)
        var object = try #require(JSONSerialization.jsonObject(with: data) as? [String: Any])
        var parts = try #require(object["parts"] as? [[String: Any]])
        parts[0]["x"] = -100
        object["parts"] = parts
        let invalid = try JSONDecoder().decode(AirDrumKitLayout.self, from: JSONSerialization.data(withJSONObject: object))
        #expect(!invalid.isValid)
        #expect(invalid.transferCode() == nil)
        #expect(invalid.preparing(.starter, source: .phone) == nil)
        var patch = InstrumentPatch.starter
        patch.airDrumKitLayout = invalid
        #expect(!patch.isValid)
    }

    @Test func insufficientCapacityDoesNotOverwriteDraft() {
        let routes = (0..<SensorRouter.maxMappings).map { i in
            SensorMapping(id: "existing-\(i)", source: .trackpad, signal: .contact,
                          destination: .init(.note, number: i))
        }
        let patch = InstrumentPatch(name: "Full draft", routes: routes)
        #expect(patch.isValid)
        #expect(AirDrumKitLayout.mini.preparing(patch, source: .phone) == nil)
        #expect(patch.routes == routes)
    }
}
