import Foundation
import Testing
@testable import NoSpeakerCore

private func word(_ data: Data, _ offset: Int) -> UInt32 {
    (0..<4).reduce(UInt32(0)) { $0 | (UInt32(data[offset + $1]) << ($1 * 8)) }
}

/// Decode the documented envelope independently of the writer.
private func scripts(in data: Data) throws -> [String] {
    try #require(data.count >= 4104 + 16)
    #expect(word(data, 0) == UInt32(data.count))
    #expect(word(data, 4) == 1)
    #expect(word(data, 8) == 1020)
    #expect(String(decoding: data[12..<20], as: UTF8.self) == "GAMETSPP")
    #expect(word(data, 20) == 302)
    var position = 4104
    var scripts: [String] = []
    for expected in ["TSCS", "TSDE"] {
        try #require(position + 8 <= data.count)
        #expect(String(decoding: data[position..<(position + 4)], as: UTF8.self) == expected)
        let size = Int(word(data, position + 4))
        try #require(size >= 16 && size <= data.count - position)
        let payload = Data(data[(position + 8)..<(position + size)])
        #expect(String(decoding: payload.prefix(8), as: UTF8.self) == "bplist00")
        let object = try PropertyListSerialization.propertyList(from: payload, options: [], format: nil)
        scripts.append(try #require(object as? String))
        position += size
    }
    #expect(position == data.count)
    return scripts
}

@Test func scripterPresetPreservesSourceAndParameterDefaults() throws {
    let source = "// Rast, U\u{015F}\u{015F}ak — 25.375 cents\nfunction HandleMIDI(event) { event.detune = 25.375; event.send(); }"
    let data = try LogicScripterPreset.encode(script: source, parameterDefaults: [0, 0.25, -1.5])
    #expect(word(data, 104) == Float(0).bitPattern)
    #expect(word(data, 108) == Float(0.25).bitPattern)
    #expect(word(data, 112) == Float(-1.5).bitPattern)
    let decoded = try scripts(in: data)
    #expect(decoded == [source, source])
}

@Test func scripterPresetKeepsEveryWorldMapAndEditedTuning() throws {
    for preset in WorldTuningLibrary.presets {
        let set = try LogicWorldSet(preset: preset, root: 60, channel: 1, permissions: [:], cents: [:])
        let script = try set.scripter()
        let data = try set.scripterPreset()
        let decoded = try scripts(in: data)
        #expect(decoded == [script, script])
        #expect(word(data, 104) == 0)
    }
    let rast = try #require(WorldTuningLibrary.preset(id: "tr.rast"))
    let edited = try LogicWorldSet(preset: rast, root: 60, channel: 3,
                                   permissions: [61: true, 72: false], cents: [61: 27.5])
    let script = try edited.scripter()
    let decoded = try scripts(in: edited.scripterPreset())
    #expect(decoded == [script, script])
    #expect(edited.keys[61]?.cents == 27.5)
    #expect(edited.keys[72] == nil)
}

@Test func scripterPresetRejectsInvalidOrOversizedInput() throws {
    for invalid in ["", "  \n", "x\u{0}y", String(repeating: "x", count: 65_536)] {
        #expect(throws: LogicScripterPreset.EncodingError.self) {
            try LogicScripterPreset.encode(script: invalid)
        }
    }
    #expect(throws: LogicScripterPreset.EncodingError.self) {
        try LogicScripterPreset.encode(script: "x", parameterDefaults: [.infinity])
    }
    #expect(throws: LogicScripterPreset.EncodingError.self) {
        try LogicScripterPreset.encode(script: "x", parameterDefaults: Array(repeating: 0, count: 1001))
    }
    let maximum = String(repeating: "x", count: 65_535)
    let decoded = try scripts(in: LogicScripterPreset.encode(script: maximum))
    #expect(decoded == [maximum, maximum])
}
