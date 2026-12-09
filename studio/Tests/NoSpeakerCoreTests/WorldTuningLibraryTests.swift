import Foundation
import Testing
@testable import NoSpeakerCore

@Test func worldTuningCatalogIDsAndPitchDomainsAreValid() throws {
    let presets=WorldTuningLibrary.presets
    #expect(presets.count == 100)
    #expect(Set(presets.map(\.id)).count == presets.count)
    for p in presets {
        #expect(!p.source.isEmpty && !p.note.isEmpty)
        #expect(p.cents.first == 0)
        #expect(p.cents.allSatisfy{$0.isFinite})
        #expect(zip(p.cents,p.cents.dropFirst()).allSatisfy{$0.0<$0.1})
        if p.octavePeriodic {
            let t=try #require(p.tuning())
            #expect(t.degrees==p.cents)
            #expect(t.pitch(step:t.degrees.count)?.centsFromRoot==1200)
        } else {
            #expect(p.tuning()==nil)
        }
    }
}
@Test func worldTuningDoesNotCollapseRegionalRastOrSamePitchAliases() throws {
    let tr=try #require(WorldTuningLibrary.preset(id:"tr.rast"))
    let ar=try #require(WorldTuningLibrary.preset(id:"ar.rast"))
    #expect(tr.cents != ar.cents)
    #expect(abs(tr.cents[2]-1200*17/53)<0.000001)
    #expect(ar.cents[2]==350)
    let shur=try #require(WorldTuningLibrary.preset(id:"ir.shur"))
    let nava=try #require(WorldTuningLibrary.preset(id:"ir.nava"))
    #expect(shur.id != nava.id && shur.cents == nava.cents)
}
@Test func worldTuningFiniteSamplesNeverBecomeOctaveScales() throws {
    let p=try #require(WorldTuningLibrary.preset(id:"americas.bolivia-m0045"))
    #expect(p.cents.last==2394 && p.tuning()==nil)
    let s=try #require(WorldTuningLibrary.preset(id:"tr.saba"))
    #expect(!s.octavePeriodic && s.tuning()==nil)
    #expect(WorldTuningLibrary.preset(id:"ar.jins-sikah")?.tuning()==nil)
}

@Test func worldTuningContextVariantsAndGlobalMeasurementsStayDistinct() throws {
    let u=try #require(WorldTuningLibrary.preset(id:"tr.ussak"))
    let low=try #require(WorldTuningLibrary.preset(id:"tr.ussak-lower2"))
    #expect(abs(u.cents[1]-low.cents[1]-2400/53)<0.000001)
    #expect(Array(u.cents.dropFirst(2)) == Array(low.cents.dropFirst(2)))
    #expect(low.kind == .approximation)
    for id in ["asia.koto-m0420","asia.korea-m0240","americas.peru-m0153"] {
        let p=try #require(WorldTuningLibrary.preset(id:id))
        #expect(p.kind == .documentedSample && p.tuning()==nil)
    }
}

@Test func worldTuningAuditionEncodesHicazPitchAndRejectsFiniteOrInvalidSteps() throws {
    let hicaz = try #require(WorldTuningLibrary.preset(id: "tr.hicaz-a"))
    let cases = [(60, 0, 261.625565), (60, 1, 279.305338), (60, 7, 523.251131),
                 (72, 1, 558.610676), (127, 0, 12543.853951)]
    for (root, step, expectedHz) in cases {
        let wav = try #require(hicaz.auditionWAV(step: step, rootMIDI: root))
        #expect(String(decoding: wav.prefix(4), as: UTF8.self) == "RIFF")
        try #require(wav.count == 44 + 24_000 * 2)
        let samples = stride(from: 44, to: wav.count, by: 2).map { offset in
            Int16(bitPattern: UInt16(wav[offset]) | (UInt16(wav[offset + 1]) << 8))
        }
        #expect(samples.first == 0 && samples.last == 0)
        let crossings = (1..<samples.count).filter { samples[$0 - 1] <= 0 && samples[$0] > 0 }
        let first = try #require(crossings.first)
        let last = try #require(crossings.last)
        try #require(last > first)
        #expect(Array(wav[24..<28]) == [0x80, 0xbb, 0, 0]) // 48 kHz, little endian
        let measuredHz = 48_000 * Double(crossings.count - 1) / Double(last - first)
        #expect(abs(measuredHz - expectedHz) < max(0.15, expectedHz * 0.00015))
    }
    #expect(hicaz.auditionWAV(step: 1) == hicaz.auditionWAV(step: 1, rootMIDI: 60))
    #expect(hicaz.auditionWAV(step: 1, rootMIDI: 127) == nil)
    #expect(hicaz.auditionWAV(step: 0, rootMIDI: -1) == nil)
    #expect(hicaz.auditionWAV(step: -1) == nil)
    #expect(hicaz.auditionWAV(step: 8) == nil)
    let finite = try #require(WorldTuningLibrary.preset(id: "tr.saba"))
    #expect(finite.auditionWAV(step: 0) == nil)
}

@Test func worldScaleAuditionPlaysActualDegreesThroughTheOctave() throws {
    let hicaz = try #require(WorldTuningLibrary.preset(id: "tr.hicaz-a"))
    let dense = try #require(WorldTuningLibrary.preset(id: "edo.128"))
    let hicazDegrees = [0, 5, 17, 22, 31, 35, 44, 53]
    let denseDegrees = [0, 1, 19, 37, 55, 74, 92, 110, 128]
    #expect(hicaz.scaleAuditionSteps == Array(0...7))
    #expect(dense.scaleAuditionSteps == denseDegrees)

    // Independent interval recipes for Hicaz A in 53 commas and dense 128-EDO.
    for (preset, root, steps, divisions) in [(hicaz, 60, hicazDegrees, 53), (dense, 69, denseDegrees, 128)] {
        let wav = try #require(preset.scaleAuditionWAV(rootMIDI: root))
        let noteFrames = 7_680
        let gapFrames = 960
        let frames = steps.count * noteFrames + (steps.count - 1) * gapFrames
        try #require(wav.count == 44 + 2 * frames)
        #expect(String(decoding: wav.prefix(4), as: UTF8.self) == "RIFF")
        #expect(Array(wav[24..<28]) == [0x80, 0xbb, 0, 0])
        let samples = stride(from: 44, to: wav.count, by: 2).map { offset in
            Int16(bitPattern: UInt16(wav[offset]) | (UInt16(wav[offset + 1]) << 8))
        }
        let rootHz = 440 * pow(2, Double(root - 69) / 12)
        for (index, step) in steps.enumerated() {
            let start = index * (noteFrames + gapFrames)
            let end = start + noteFrames
            #expect(samples[start] == 0 && samples[end - 1] == 0)
            if index > 0 { #expect(samples[(start - gapFrames)..<start].allSatisfy { $0 == 0 }) }
            let crossings = ((start + 1)..<end).filter { samples[$0 - 1] <= 0 && samples[$0] > 0 }
            let first = try #require(crossings.first)
            let last = try #require(crossings.last)
            try #require(last > first)
            let measured = Double(crossings.count - 1) * 48_000 / Double(last - first)
            let expected = rootHz * pow(2, Double(step) / Double(divisions))
            #expect(abs(measured - expected) < 0.25)
        }
    }
}

@Test func worldScaleAuditionBoundsAndCancellation() async throws {
    let hicaz = try #require(WorldTuningLibrary.preset(id: "tr.hicaz-a"))
    #expect(hicaz.scaleAuditionWAV(rootMIDI: 115) != nil)
    #expect(hicaz.scaleAuditionWAV(rootMIDI: 116) == nil)
    #expect(hicaz.scaleAuditionWAV(rootMIDI: -1) == nil)
    for finite in WorldTuningLibrary.presets.filter({ !$0.octavePeriodic }) {
        #expect(finite.scaleAuditionSteps.isEmpty)
        #expect(finite.scaleAuditionWAV(rootMIDI: 60) == nil)
    }
    let cancelled = await Task.detached {
        withUnsafeCurrentTask { $0?.cancel() }
        return hicaz.scaleAuditionWAV(rootMIDI: 60)
    }.value
    #expect(cancelled == nil)
}
