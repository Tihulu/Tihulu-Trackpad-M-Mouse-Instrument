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
    let live = try #require(PhysicalKeyboardScaleLock(world: preset, root: 60, channel: 0, mode: .locked,
                                 keyPermissions: [59: true, 60: false], centOverrides: [59: 22, 61: -35], includeFiniteSpan: true))
    let key = try #require(live.worldKeyTuning(61))
    #expect(key.cents == -35)
    #expect(live.worldKeyTuning(59)?.cents == 22)
    #expect(live.worldKeyTuning(60) == nil)
    #expect(live.octaveKeys(for: 61).isEmpty)
    let set = try LogicWorldSet(preset: preset, root: 60, channel: 1,
                                permissions: [59: true, 60: false], cents: [59: 22, 61: -35])
    #expect(set.keys[60] == nil)
    #expect(set.keys[59]?.cents == 22)
    #expect(set.keys[61]?.pitch == key.anchor)
    #expect(set.keys[61]?.cents == -35)
}

@Test func liveWorldPortTunesEveryDocumentedFiniteSpanAndReleasesPedal() throws {
    for preset in WorldTuningLibrary.presets.filter({ !$0.octavePeriodic }) {
        var live = try #require(PhysicalKeyboardScaleLock(world: preset, root: 60, channel: 0, mode: .locked,
                                                          centOverrides: [:], includeFiniteSpan: true))
        for (i, cents) in preset.cents.enumerated() {
            let key = try #require(live.worldKeyTuning(60 + i))
            #expect(abs(Double(key.anchor - 60) * 100 + key.cents - cents) < 0.00001)
            #expect(live.note(60 + i, velocity: 90) { _ in true } == .delivered)
        }
        #expect(live.worldKeyTuning(59) == nil)
        #expect(live.worldKeyTuning(60 + preset.cents.count) == nil)
        _ = live.sustain(127) { _ in true }
        for i in preset.cents.indices { _ = live.note(60 + i, velocity: 0) { _ in true } }
        _ = live.sustain(0) { _ in true }
        #expect(live.isIdle)
    }
}

@Test func worldLiveEditPreservesHeldAndPedalVoicesAcrossPresetChanges() throws {
    let rast = try #require(WorldTuningLibrary.preset(id: "tr.rast"))
    let saba = try #require(WorldTuningLibrary.preset(id: "tr.saba"))
    let old = try #require(PhysicalKeyboardScaleLock(world: rast, root: 60, channel: 0, mode: .locked,
                                                     keyPermissions: [61: true], centOverrides: [61: 25]))
    let next = try #require(PhysicalKeyboardScaleLock(world: saba, root: 60, channel: 0, mode: .locked,
                                                      keyPermissions: [60: false], centOverrides: [61: -30], includeFiniteSpan: true))
    let binding = try #require(PhysicalKeyboardIngress.Binding(generation: UUID(), sourceID: 1, group: 0, channel: 0))
    var ingress = try #require(PhysicalKeyboardIngress(binding: binding, filter: old, confirmedReleased: true))
    var sent: [SensorCommand] = []
    func output(_ command: SensorCommand) -> Bool { sent.append(command); return true }
    _ = ingress.receive(word: 0x20903c64, from: binding, send: output)
    let heldC = try #require(sent.last)
    _ = ingress.receive(word: 0x20b0407f, from: binding, send: output)
    _ = ingress.receive(word: 0x20903d64, from: binding, send: output)
    let pedalled = try #require(sent.last)
    _ = ingress.receive(word: 0x20803d00, from: binding, send: output)
    sent.removeAll()
    let updated = ingress.updateWorldMap(next, binding: binding)
    #expect(updated)
    #expect(ingress.receive(word: 0x20903d64, from: binding, send: output) == .delivered)
    #expect(sent.count == 2)
    #expect(sent.first?.value == PhysicalKeyboardScaleMap.pitchBend(cents: -30, rangeSemitones: 2))
    let new = try #require(sent.last)
    #expect(new.destination.channel != heldC.destination.channel)
    #expect(new.destination.channel != pedalled.destination.channel)
    sent.removeAll()
    _ = ingress.receive(word: 0x20b04000, from: binding, send: output)
    #expect(sent == [.init(pedalled.destination, value: 0)])
    _ = ingress.receive(word: 0x20803c00, from: binding, send: output)
    #expect(sent.last == .init(heldC.destination, value: 0))
    _ = ingress.receive(word: 0x20803d00, from: binding, send: output)
    #expect(sent.last == .init(new.destination, value: 0))
    #expect(ingress.filter.isIdle)
    #expect(ingress.receive(word: 0x20903c64, from: binding, send: output) == .muted)
}
