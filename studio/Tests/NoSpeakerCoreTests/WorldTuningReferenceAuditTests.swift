import Foundation
import Testing
@testable import NoSpeakerCore

// Independent reference fixtures, transcribed from the sources identified in
// docs/WORLD_TUNING_AUDIT.md. Do not generate these values from the catalog.
private let auditedGridPositions: [Int: [String: [Int]]] = [
    // Grifsas (2016), Table 1, p.10; Hajibeyov example 161; Scherbaum score notation.
    12: [
        "gr.armoniko-minore": [0,2,3,5,7,8,11],
        "gr.diatoniko-minore": [0,2,3,5,7,8,10],
        "gr.kartziyar": [0,2,3,5,6,9,10],
        "gr.kiourdi": [0,2,3,5,7,9,10],
        "gr.niavent": [0,2,3,6,7,8,11],
        "gr.ousak": [0,1,3,5,7,8,10],
        "gr.poimeniko-minore": [0,2,3,6,7,9,10],
        "gr.sambah": [0,2,3,4,7,8,10],
        "gr.hitzaz": [0,1,4,5,7,8,10],
        "gr.hitzazkiar": [0,1,4,5,7,8,11],
        "gr.houzam": [0,3,4,5,7,9,11],
        "gr.matzore": [0,2,4,5,7,9,11],
        "gr.peiraiotikos": [0,1,4,6,7,8,11],
        "gr.rast-ascending": [0,2,4,5,7,9,11],
        "gr.rast-descending": [0,2,4,5,7,9,10],
        "gr.segiah": [0,3,4,5,7,8,11],
        "gr.tabahaniotikos": [0,2,4,5,7,8,11],
        "az.bayati-shiraz": [0,2,3,5,7,8,9,11],
        "ge.score-diatonic": [0,2,4,5,7,9,11]
    ],
    53: [
        "az.ayriliq-symbtr53": [0,9,13,17,22,31,35,44,48],
        "tr.furkans-ney": [0,9,13,17,22,26,31,44],
        "tr.rast": [0,9,17,22,31,40,48],
        "tr.ussak": [0,8,13,22,31,35,44],
        "tr.ussak-lower1": [0,7,13,22,31,35,44],
        "tr.ussak-lower2": [0,6,13,22,31,35,44],
        "tr.huseyni": [0,8,13,22,31,39,44],
        "tr.buselik": [0,9,13,22,31,35,44],
        "tr.nihavend": [0,9,13,22,31,35,44],
        "tr.nihavend-yeden53": [0,9,13,22,31,35,44,48],
        "tr.nihavend-hicaz53": [0,9,13,22,31,36,48],
        "tr.nihavend-song53": [0,9,13,22,26,31,35,39,44,48],
        "tr.hicaz-a": [0,5,17,22,31,35,44],
        "tr.hicaz-b": [0,5,17,22,31,39,44],
        "tr.hicazkar": [0,5,17,22,31,36,48],
        "tr.sedaraban": [0,5,17,22,31,36,48],
        "tr.suzidil": [0,5,18,22,31,36,48],
        "tr.suzinak": [0,9,17,22,31,36,48],
        "tr.segah-a": [0,5,14,22,31,36,45],
        "tr.segah-b": [0,5,14,22,31,36,49],
        "tr.kurdilihicazkar": [0,4,13,22,31,35,44],
        "tr.saba": [0,8,13,18,31,35,44,49]
    ],
    72: [
        "byz.first": [0,10,18,30,42,52,60],
        "byz.first-plagal": [0,10,18,30,42,52,60],
        "byz.second": [0,8,22,30,42,50,64],
        "byz.second-plagal": [0,6,26,30,42,48,68],
        "byz.third": [0,12,24,30,42,54,66],
        "byz.grave": [0,8,20,30,42,50,66],
        "byz.fourth": [0,8,20,32,42,50,62],
        "byz.fourth-plagal": [0,12,22,30,42,54,64]
    ],
    24: [
        "ar.rast": [0,4,7,10,14,18,21],
        "ar.bayati": [0,3,6,10,14,16,20],
        "ar.hijaz": [0,2,8,10,14,16,20],
        "ar.kurd": [0,2,6,10,14,16,20],
        "ar.nahawand": [0,4,6,10,14,16,22],
        "ar.ajam": [0,4,8,10,14,18,22],
        "ar.bayati-shuri": [0,3,6,10,12,18,20],
        "ar.suznak": [0,4,7,10,14,16,22],
        "ar.nikriz": [0,4,6,12,14,18,20],
        "ar.nahawand-kurd": [0,4,6,10,14,16,20],
        "ar.rast-nahawand": [0,4,7,10,14,18,20],
        "ar.huzam": [0,3,7,9,15,17,21],
        "ar.jins-sikah": [0,3,7],
        "ar.jins-saba": [0,3,6,8]
    ],
    7: ["asia.thai-7": [0,1,2,3,4,5,6]]
]

private let auditedCentReferences: [String: [Double]] = [
    // Abdoli (2011), Table 1: classification prototypes, not all radif practice.
    "ir.shur": [0,149,300,500,702,783,985],
    "ir.nava": [0,149,300,500,702,783,985],
    "ir.segah": [0,198,352,495,707,826,1013],
    "ir.chahargah": [0,134,397,497,634,888,994],
    "ir.homayun": [0,100,398,502,715,800,990],
    "ir.mahur": [0,208,397,497,702,891,994],
    "ir.rast-panjgah": [0,208,397,497,702,891,994],
    // DaMuSc measured_scales.csv, original unnormalized consecutive intervals.
    "asia.slendro-m0001": [0,263,486,739,975],
    "asia.pelog-m0002": [0,167,412,537,683,935,1100],
    "asia.koto-m0420": [0,683,868,1020,1366,1473,1883],
    "asia.korea-m0240": [0,141,458,705,881,1208],
    "americas.peru-m0153": [0,235,465,525,765,930,1215],
    "africa.likembe-m0196": [0,149,361,538,674,851],
    "americas.bolivia-m0045": [0,326,742,1046,1382,1739,2108,2394],
    "americas.brazil-m0154": [0,180,350,590,810,1000,1120,1300]
]

private let auditedAEURatios: [String: [Double]] = [
    // Yarman (2007), Table 6, divided by Rast's 3/2 and octave-normalized.
    "tr.nihavend-aeu-yeden": [1,9.0/8,32.0/27,4.0/3,3.0/2,128.0/81,16.0/9,4096.0/2187],
    "tr.nihavend-aeu-hicaz": [1,9.0/8,32.0/27,4.0/3,3.0/2,6561.0/4096,4096.0/2187],
    "tr.nihavend-song-aeu": [1,9.0/8,32.0/27,4.0/3,1024.0/729,3.0/2,128.0/81,32768.0/19683,16.0/9,4096.0/2187]
]

private let auditedFiniteIDs: Set<String> = ["tr.saba", "ar.jins-sikah", "ar.jins-saba",
    "asia.koto-m0420", "asia.korea-m0240", "americas.peru-m0153",
    "americas.bolivia-m0045", "americas.brazil-m0154"]

private let auditedWorldCents: [String: [Double]] = {
    var values = auditedCentReferences
    for (divisions, entries) in auditedGridPositions {
        for (id, steps) in entries { values[id] = steps.map { Double($0) * 1200 / Double(divisions) } }
    }
    for (id, ratios) in auditedAEURatios { values[id] = ratios.map { 1200 * log2($0) } }
    for count in [5,7,12,17,19,22,24,31,36,41,53,60,72,96,128] {
        values["edo.\(count)"] = (0..<count).map { Double($0) * 1200 / Double(count) }
    }
    let fifths: [(String, Double)] = [
        ("eu.pythagorean", 1.5),
        ("eu.meantone-quarter", 1.5 / pow(81.0/80, 0.25)),
        ("eu.meantone-third", 1.5 / pow(81.0/80, 1.0/3))
    ]
    for (id, fifth) in fifths {
        values[id] = (-5...6).map { index in
            let frequency = pow(fifth, Double(index))
            let reduced = frequency / pow(2, floor(log2(frequency)))
            return 1200 * log2(reduced)
        }.sorted()
    }
    let justMajor: [Double] = [1,9.0/8,5.0/4,4.0/3,3.0/2,5.0/3,15.0/8]
    values["eu.ji-major"] = justMajor.map { 1200 * log2($0) }
    return values
}()

@Test func everyWorldRecordMatchesItsIndependentReferenceRecipe() throws {
    let catalog = WorldTuningLibrary.presets
    #expect(Set(catalog.map(\.id)) == Set(auditedWorldCents.keys))
    for preset in catalog {
        let expected = try #require(auditedWorldCents[preset.id])
        try #require(preset.cents.count == expected.count)
        #expect(zip(preset.cents, expected).allSatisfy { abs($0 - $1) < 1e-8 },
                "Reference transcription changed for \(preset.id)")
        #expect(preset.octavePeriodic == !auditedFiniteIDs.contains(preset.id))
        let division = auditedGridPositions.first { $0.value[preset.id] != nil }?.key
            ?? (preset.id.hasPrefix("edo.") ? Int(preset.id.dropFirst(4)) : nil)
        #expect(preset.equalDivisions == division)
    }
}

@Test func nihavendScoreReferencesDistinguishTheWrittenAccidentals() throws {
    let score = try #require(WorldTuningLibrary.preset(id: "tr.nihavend-song53"))
    let ratios = try #require(WorldTuningLibrary.preset(id: "tr.nihavend-song-aeu"))
    let semitones = [0,2,3,5,6,7,8,9,10,11]
    let expectedOffsets = [0,3.77358490566038,-5.66037735849056,-1.88679245283021,
        -11.3207547169811,1.88679245283015,-7.54716981132071,-16.9811320754717,
        -3.77358490566041,-13.2075471698113]
    for (index, semitone) in semitones.enumerated() {
        #expect(abs(score.cents[index] - Double(semitone * 100) - expectedOffsets[index]) < 1e-8)
    }
    #expect(score.equalDivisions == 53 && ratios.equalDivisions == nil)
    #expect(abs(score.cents.last! - 1200 * 48 / 53) < 1e-8)
    #expect(abs(score.cents.last! - 1200 * 49 / 53) > 22)
    #expect(abs(score.cents[7] - 850) > 30) // XML quarter-flat is not a literal 24-EDO E.
    #expect(!score.cents.contains { abs($0 - 400) < 1 }) // No B-natural grace above G.
    for (actual, expected) in zip(ratios.cents, auditedAEURatios[ratios.id]!) {
        #expect(abs(pow(2, actual / 1200) - expected) < 1e-12)
    }
    // AEU preserves its stated ratios, including a non-5-limit minor third.
    #expect(abs(ratios.cents[2] - 1200 * log2(6.0/5)) > 20)
    let legacy = try #require(WorldTuningLibrary.preset(id: "tr.nihavend"))
    #expect(legacy.cents == [0,9,13,22,31,35,44].map { 1200 * Double($0) / 53 })
}

@Test(arguments: WorldTuningLibrary.presets.map(\.id))
func everyWorldDegreeKeepsItsOwnPolyphonicTuning(id: String) throws {
    let preset = try #require(WorldTuningLibrary.preset(id: id))
    let expected = try #require(auditedWorldCents[id])
    let map = try #require(preset.keyboardMap(root: 0, includeFiniteSpan: true))
    let keys = try expected.indices.map { degree in
        try #require((0...127).first { input in
            let pitch = map.key(input)?.pitch
            return pitch?.degree == degree && pitch?.octave == 0
        })
    }
    // All dense 128-EDO degrees are checked, in separately owned chords.
    for start in stride(from: 0, to: keys.count, by: 12) {
        let end = min(start + 12, keys.count)
        var route = try #require(PhysicalKeyboardScaleLock(world: preset, root: 0, channel: 0,
            mode: .locked, centOverrides: [:], includeFiniteSpan: true, nativeMPEPerformance: true))
        var wire: [SensorCommand] = []
        func send(_ command: SensorCommand) -> Bool { wire.append(command); return true }
        for index in start..<end {
            let result = route.note(keys[index], velocity: 91, send: send)
            #expect(result == .delivered)
        }
        try #require(wire.count == (end - start) * 2)
        let members = stride(from: 1, to: wire.count, by: 2).map { wire[$0].destination.channel }
        #expect(Set(members).count == end - start)
        for (voice, degree) in (start..<end).enumerated() {
            let bend = wire[voice * 2], note = wire[voice * 2 + 1]
            #expect(bend.destination.kind == .pitchBend && note.destination.kind == .note)
            #expect(bend.destination.channel == note.destination.channel)
            let delta = Double(bend.value - 8192)
            let actualCents = Double(note.destination.number) * 100 + 200 * delta / (delta < 0 ? 8192 : 8191)
            #expect(abs(actualCents - expected[degree]) < 0.013)
        }
        wire.removeAll()
        let wheel = route.keyboardWorldLogicControl(.init(.pitchBend, channel: 0), value: 12288, send: send)
        let vibrato = route.keyboardWorldLogicControl(.init(.controlChange, channel: 0, number: 1), value: 73, send: send)
        #expect(wheel == .delivered && vibrato == .delivered)
        #expect(wire.count == 2 && wire.allSatisfy { $0.destination.channel == 0 })
        let pedalDown = route.sustain(127, send: send)
        #expect(pedalDown == .delivered)
        for index in start..<end {
            let result = route.note(keys[index], velocity: 0, send: send)
            #expect(result == .delivered)
        }
        #expect(wire.count == 2) // Local MPE sustain retains every original member.
        let pedalUp = route.sustain(0, send: send)
        #expect(pedalUp == .delivered)
        let offs = wire.filter { $0.destination.kind == .note && $0.value == 0 }
        #expect(Set(offs.map(\.destination.channel)) == Set(members))
        let stopped = route.stop(send: send)
        #expect(stopped && !route.pendingCleanup)
    }
}
