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

@Test func nativeLogicPedalPreservesThreeTunedVoicesAndRealKeyRelease() throws {
    let rast = try #require(WorldTuningLibrary.preset(id: "tr.rast"))
    var filter = try #require(PhysicalKeyboardScaleLock(world: rast, root: 60, channel: 0, mode: .locked,
        keyPermissions: [60: true, 64: true, 67: true],
        centOverrides: [60: 25, 64: -37.5, 67: 70], nativeLogicSustain: true))
    let notes = [60, 64, 67]
    var sent: [SensorCommand] = []
    func output(_ command: SensorCommand) -> Bool { sent.append(command); return true }
    #expect(filter.usesNativeLogicSustain)
    var attacks: [SensorCommand] = []
    for (index, note) in notes.enumerated() {
        let pitch = try #require(filter.worldKeyTuning(note))
        #expect(filter.note(note, velocity: 90, send: output) == .delivered)
        let attack = try #require(sent.last)
        let expectedBend = try #require(PhysicalKeyboardScaleMap.pitchBend(cents: pitch.cents, rangeSemitones: 2))
        #expect(sent[sent.count - 2] == .init(.init(.pitchBend, channel: attack.destination.channel), value: expectedBend))
        #expect(attack.destination == .init(.note, channel: index + 1, number: pitch.anchor))
        attacks.append(attack)
    }
    #expect(sent.count == 6)
    #expect(Set(attacks.map(\.destination.channel)).count == 3)
    let pedal = SensorDestination(.sustain, channel: 0)
    #expect(filter.sustain(93, send: output) == .delivered)
    #expect(sent.last == .init(pedal, value: 93))
    #expect(filter.note(60, velocity: 0, send: output) == .delivered)
    #expect(sent.last == .init(attacks[0].destination, value: 0))
    let next = try #require(PhysicalKeyboardScaleLock(world: rast, root: 60, channel: 0, mode: .locked,
        keyPermissions: [60: true, 64: true, 67: true],
        centOverrides: [60: -60, 64: 0, 67: 0], nativeLogicSustain: true))
    let updated = filter.updateWorldMap(next)
    #expect(updated)
    let oldRoute = try #require(PhysicalKeyboardScaleLock(world: rast, root: 60, channel: 0, mode: .locked,
        centOverrides: [:]))
    let changedReceiver = filter.updateWorldMap(oldRoute)
    #expect(!changedReceiver)
    sent.removeAll()
    #expect(filter.note(60, velocity: 80, send: output) == .delivered)
    #expect(sent.count == 2)
    let repeated = try #require(sent.last)
    #expect(repeated.destination.channel != attacks[1].destination.channel)
    #expect(repeated.destination.channel != attacks[2].destination.channel)
    let repeatedBend = try #require(PhysicalKeyboardScaleMap.pitchBend(cents: -60, rangeSemitones: 2))
    #expect(sent.first == .init(.init(.pitchBend, channel: repeated.destination.channel), value: repeatedBend))
    sent.removeAll()
    #expect(filter.sustain(31, send: output) == .delivered)
    #expect(filter.sustain(0, send: output) == .delivered)
    #expect(sent == [.init(pedal, value: 31), .init(pedal, value: 0)])
    #expect(filter.note(64, velocity: 0, send: output) == .delivered)
    #expect(sent.last == .init(attacks[1].destination, value: 0))
    #expect(filter.note(67, velocity: 0, send: output) == .delivered)
    #expect(sent.last == .init(attacks[2].destination, value: 0))
    #expect(filter.note(60, velocity: 0, send: output) == .delivered)
    #expect(sent.last == .init(repeated.destination, value: 0))
    #expect(filter.isIdle)
}

@Test func nativeLogicPedalCleanupIsRetriedOnOriginalRoute() throws {
    let preset = try #require(WorldTuningLibrary.preset(id: "tr.rast"))
    var filter = try #require(PhysicalKeyboardScaleLock(world: preset, root: 60, channel: 0, mode: .locked,
        centOverrides: [:], nativeLogicSustain: true))
    let pedal = SensorDestination(.sustain, channel: 0)
    var allowPedalUp = false
    var sent: [SensorCommand] = []
    func output(_ command: SensorCommand) -> Bool {
        sent.append(command)
        return allowPedalUp || command != .init(pedal, value: 0)
    }
    #expect(filter.sustain(93, send: output) == .delivered)
    #expect(filter.sustain(0, send: output) == .failed)
    #expect(filter.retired)
    #expect(filter.pendingCleanup)
    #expect(filter.note(60, velocity: 80, send: output) == .retired)
    allowPedalUp = true
    let clean = filter.stop(send: output)
    #expect(clean)
    #expect(!filter.pendingCleanup)
    #expect(sent.last == .init(pedal, value: 0))
}

@Test func nativeLogicSustainNeverStealsPhysicallyHeldNotes() throws {
    let preset = try #require(WorldTuningLibrary.preset(id: "tr.rast"))
    let keys = Dictionary(uniqueKeysWithValues: (48...64).map { ($0, true) })
    var filter = try #require(PhysicalKeyboardScaleLock(world: preset, root: 60, channel: 0, mode: .locked,
        keyPermissions: keys, centOverrides: [:], nativeLogicSustain: true))
    var sent: [SensorCommand] = []
    func output(_ command: SensorCommand) -> Bool { sent.append(command); return true }
    #expect(filter.sustain(127, send: output) == .delivered)
    for note in 48...62 { #expect(filter.note(note, velocity: 90, send: output) == .delivered) }
    let count = sent.count
    #expect(filter.note(63, velocity: 90, send: output) == .muted)
    #expect(sent.count == count)
    #expect(filter.note(48, velocity: 0, send: output) == .delivered)
    #expect(filter.note(63, velocity: 90, send: output) == .ignored)
    #expect(filter.note(63, velocity: 0, send: output) == .ignored)
    #expect(filter.note(63, velocity: 90, send: output) == .delivered)
    let clean = filter.stop(send: output)
    #expect(clean)
    #expect(!filter.pendingCleanup)
}
