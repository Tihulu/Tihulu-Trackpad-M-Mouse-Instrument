import Foundation
import Testing
@testable import NoSpeakerCore

@Test func expressiveStringMPEPreservesFrettedPitchAndSignedEndpoints() throws {
    let layout = StringSurfaceLayout()
    let response = LocalStringResponse(range: 2)
    let base = try #require(layout.cell(x: 0.4, y: 0.75))
    let center = try #require(ExpressiveStringMPEPitch(layout: layout, row: base.string, x: 0.4, fretless: false, semitones: 0, response: response))
    let high = try #require(ExpressiveStringMPEPitch(layout: layout, row: base.string, x: 0.4, fretless: false, semitones: 2, response: response))
    let low = try #require(ExpressiveStringMPEPitch(layout: layout, row: base.string, x: 0.4, fretless: false, semitones: -2, response: response))
    #expect(center.anchor == base.note)
    #expect(center.bend == 8192)
    #expect(high.bend == 16383)
    #expect(low.bend == 0)
    #expect(high.pitch == Double(base.note) + 2)
}

@Test func expressiveStringMPEAddsBendToActualCustomCents() throws {
    let layout = StringSurfaceLayout(customFretCents: [0, 181, 355, 1200])
    let response = LocalStringResponse(range: 2.5)
    let base = try #require(layout.microtonalCell(x: 0.3, y: 0.9))
    let pitch = try #require(ExpressiveStringMPEPitch(layout: layout, row: base.string, x: 0.3, fretless: false, semitones: 0.75, response: response))
    #expect(pitch.anchor == base.anchor)
    #expect(pitch.bendRange == 3)
    #expect(abs(pitch.pitch - base.pitch - 0.75) < 1e-10)
    let scale = pitch.bend >= 8192 ? 8191.0 : 8192.0
    let decoded = Double(pitch.anchor) + Double(pitch.bend - 8192) / scale * Double(pitch.bendRange)
    #expect(abs(decoded - pitch.pitch) < 0.001)
}

@Test func expressiveFretlessMPEKeepsAnchorAndRangeAcrossEntireSpan() throws {
    let layout = StringSurfaceLayout(frets: 24)
    let response = LocalStringResponse(range: 12)
    for row in 0..<layout.rows {
        let a = try #require(ExpressiveStringMPEPitch(layout: layout, row: row, x: 0, fretless: true, semitones: -12, response: response))
        let b = try #require(ExpressiveStringMPEPitch(layout: layout, row: row, x: 1, fretless: true, semitones: 12, response: response))
        #expect(a.anchor == b.anchor)
        #expect(a.bendRange == 24)
        #expect(b.bendRange == 24)
        #expect(a.bend == 0)
        #expect(b.bend == 16383)
        #expect(abs(b.pitch - a.pitch - 48) < 1e-10)
    }
}

@Test func expressiveStringMPERejectsUntrustedProjectionAndKeepsRowsIndependent() throws {
    let layout = StringSurfaceLayout()
    let response = LocalStringResponse()
    let a = try #require(ExpressiveStringMPEPitch(layout: layout, row: 0, x: 0.5, fretless: true, semitones: 1, response: response))
    let b = try #require(ExpressiveStringMPEPitch(layout: layout, row: 1, x: 0.5, fretless: true, semitones: -1, response: response))
    #expect(a.anchor != b.anchor)
    #expect(a.bend > b.bend)
    #expect(ExpressiveStringMPEPitch(layout: layout, row: -1, x: 0.5, fretless: true, semitones: 0, response: response) == nil)
    #expect(ExpressiveStringMPEPitch(layout: layout, row: 0, x: .nan, fretless: false, semitones: 0, response: response) == nil)
    #expect(ExpressiveStringMPEPitch(layout: layout, row: 0, x: 0.5, fretless: false, semitones: 3, response: response) == nil)
}

@Test func expressiveStringMPEMatchesLocalTunedPitchAcrossStringDivisions() throws {
    let response = LocalStringResponse(range: 7)
    for division in [StringFretDivision.edo12, .edo24, .edo53] {
        let layout = StringSurfaceLayout(fretDivision: division)
        for row in 0..<layout.rows {
            let y = 1 - (Double(row) + 0.5) / Double(layout.rows)
            for x in [0.0, 0.31, 0.99, 1.0] {
                let base: Double
                if layout.isMicrotonal {
                    base = try #require(layout.microtonalCell(x: x, y: y)).pitch
                } else {
                    base = Double(try #require(layout.cell(x: x, y: y)).note)
                }
                let projected = try #require(ExpressiveStringMPEPitch(layout: layout, row: row, x: x, fretless: false, semitones: -0.75, response: response))
                #expect(abs(projected.pitch - (base - 0.75)) < 1e-10)
            }
        }
    }
}
