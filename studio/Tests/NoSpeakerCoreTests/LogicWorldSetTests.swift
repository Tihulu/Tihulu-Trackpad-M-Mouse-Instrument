import Foundation
import Testing
@testable import NoSpeakerCore

@Test func logicSetCoversEveryLibraryPresetAndProtectsNoteReleases() throws {
    for preset in WorldTuningLibrary.presets {
        let set = try LogicWorldSet(preset: preset, root: 60, channel: 1, permissions: [:], cents: [:])
        let filter = PhysicalKeyboardScaleLock(world: preset, root: 60, channel: 0, mode: .locked)
        var addresses = Set<Int>()
        for note in 0...127 {
            let expected: Double?
            if let filter {
                expected = filter.worldKeyTuning(note).map { Double($0.anchor) * 100 + $0.cents }
            } else {
                let degree = note - 60
                expected = preset.cents.indices.contains(degree) ? 6000 + preset.cents[degree] : nil
            }
            if let expected {
                let key = try #require(set.keys[note])
                #expect(abs(Double(key.pitch) * 100 + key.cents - expected) < 0.00001)
                #expect(abs(key.cents) <= 100)
                #expect(addresses.insert(key.lane * 128 + key.pitch).inserted)
            } else { #expect(set.keys[note] == nil) }
        }
    }
}

@Test func logicSetKeepsScopedEditsAndMutedKeys() throws {
    let preset = try #require(WorldTuningLibrary.preset(id: "tr.rast"))
    let set = try LogicWorldSet(preset: preset, root: 60, channel: 3,
                                permissions: [61: true, 72: false], cents: [60: -200, 61: 27.5])
    #expect(set.keys[60]?.pitch == 58)
    #expect(set.keys[61]?.cents == 27.5)
    #expect(set.keys[72] == nil)
    #expect(set.inputChannel == 3)
    #expect(throws: LogicWorldSet.ExportError.self) {
        try LogicWorldSet(preset: preset, root: 60, channel: 3, permissions: [:], cents: [60: 201])
    }
}

@Test func finiteLogicKeyEditsMatchExport() throws {
    let preset = try #require(WorldTuningLibrary.presets.first { !$0.octavePeriodic })
    let key = try #require(LogicWorldSet.finiteKey(preset: preset, root: 60, note: 61, permission: nil, cents: -35))
    let set = try LogicWorldSet(preset: preset, root: 60, channel: 1,
                                permissions: [59: true, 60: false], cents: [59: 22, 61: -35])
    #expect(set.keys[60] == nil)
    #expect(set.keys[59]?.cents == 22)
    #expect(set.keys[61]?.pitch == key.anchor)
    #expect(set.keys[61]?.cents == -35)
}
