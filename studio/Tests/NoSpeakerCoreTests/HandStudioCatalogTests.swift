import Foundation
import Testing
import NoSpeakerCore

// The browser has no Swift runtime. Export the native catalog into its offline module.
@Test func handStudioCatalogMatchesNativeScales() throws {
    let studio = URL(fileURLWithPath: #filePath)
        .deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()
    let module = studio.appendingPathComponent("Resources/gesture-player/scale-catalog.mjs")
    var source = try String(contentsOf: module, encoding: .utf8)
    let start = try #require(source.range(of: "const presets = [\n")).upperBound
    let end = try #require(source.range(of: "\n];", range: start..<source.endIndex)).lowerBound
    let entries = HandStudioScale.nativeCatalog

    if ProcessInfo.processInfo.environment["UPDATE_HAND_STUDIO_SCALES"] == "1" {
        let encoder = JSONEncoder()
        encoder.outputFormatting = [.sortedKeys, .withoutEscapingSlashes]
        let rows = try entries.map { String(decoding: try encoder.encode($0), as: UTF8.self) }
        source.replaceSubrange(start..<end, with: rows.joined(separator: ",\n"))
        try source.write(to: module, atomically: true, encoding: .utf8)
        return
    }

    let json = "[" + source[start..<end] + "]"
    let actual = try JSONDecoder().decode([HandStudioScale].self, from: Data(json.utf8))
    try #require(actual.map(\.id) == entries.map(\.id))
    #expect(Set(actual.map(\.id)).count == entries.count)
    for (value, expected) in zip(actual, entries) {
        #expect(value.label == expected.label && value.group == expected.group)
        #expect(value.kind == expected.kind && value.octavePeriodic == expected.octavePeriodic)
        #expect(value.source == expected.source && value.note == expected.note)
        try #require(value.steps.count == expected.steps.count)
        // Platforms can differ by a few ULPs when computing historical fifth chains via log2.
        #expect(zip(value.steps, expected.steps).allSatisfy { abs($0.0 - $0.1) < 1e-10 },
                "Camera degrees differ from the native pitches in \(value.id)")
    }
}

@Test func pairedCameraInputsExportThePlayersActualKeysAndTuning() throws {
    let quartet = try #require(PerformanceGroupStarterPreset.webcamQuartet.makeProfile())
    let players = quartet.groups.compactMap { CameraJamInput(group: $0) }
    #expect(players.map(\.channel) == [1, 2, 3, 4])
    #expect(Set(players.map(\.port)).count == 4)
    let bass = players[1]
    #expect(bass.notes == [36, 38, 40, 41, 43, 45, 47, 48])
    for scale in HandStudioScale.nativeCatalog {
        let cents = scale.steps.map { $0 * 100 }
        let set = try LogicWorldSet(cameraNotes: bass.notes, channel: bass.channel, degrees: cents,
                                    periodic: scale.octavePeriodic, root: 48)
        #expect(set.inputChannel == 2)
        for (i, note) in bass.notes.enumerated() {
            if !scale.octavePeriodic && i >= cents.count { #expect(set.keys[note] == nil); continue }
            let key = try #require(set.keys[note])
            let actual = Double(key.pitch - 48) * 100 + key.cents
            #expect(abs(actual - (cents[i % cents.count] + Double(i / cents.count) * 1200)) < 0.00001)
        }
    }
    let dense = try #require(HandStudioScale.nativeCatalog.first { $0.steps.count == 128 })
    let set = try LogicWorldSet(cameraNotes: bass.notes, channel: 2, degrees: dense.steps.map { $0 * 100 },
                                periodic: true, root: 48, firstDegree: 120)
    #expect(Set(bass.notes.compactMap { set.keys[$0] }.map { "\($0.pitch)/\($0.lane)" }).count == 8)
    #expect(try !set.scripterPreset().isEmpty)
    let kit = try #require(PerformanceGroupStarterPreset.singlePhoneStick.makeProfile()?.groups.first)
    #expect(CameraJamInput(group: kit) == nil)
    #expect(throws: LogicWorldSet.ExportError.self) {
        try LogicWorldSet(cameraNotes: [60,60], channel: 1, degrees: [0,150], periodic: true, root: 60)
    }
}
