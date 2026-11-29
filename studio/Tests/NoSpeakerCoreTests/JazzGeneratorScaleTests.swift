import Foundation
import Testing
@testable import NoSpeakerCore

@Test func generatorSharesEveryJazzPresetAndPreservesLegacyScaleIdentifiers() throws {
    let values = MelodicPatternGenerator.Scale.allCases
    #expect(Set(values.compactMap(\.jazzPreset)) == Set(JazzScalePreset.allCases))
    for legacy in ["major", "minor", "dorian", "mixolydian", "majorPentatonic", "minorPentatonic", "blues", "phrygian", "harmonicMinor"] {
        let decoded = try JSONDecoder().decode(MelodicPatternGenerator.Scale.self, from: Data("\"\(legacy)\"".utf8))
        #expect(decoded.rawValue == legacy)
    }
}

@Test(arguments: MelodicPatternGenerator.Scale.allCases)
func generatedJazzAndLegacyNotesStayInSelectedScale(scale: MelodicPatternGenerator.Scale) throws {
    for root in 0..<12 {
        for role in MelodicPatternGenerator.Role.allCases {
            var config = MelodicPatternGenerator.Configuration()
            config.genre = .jazz
            config.role = role
            config.scale = scale
            config.root = root
            config.bars = 2
            config.density = 100
            config.complexity = 100
            let sequence = try MelodicPatternGenerator.generate(config)
            #expect(sequence.steps.allSatisfy { step in
                step.midi.map { scale.intervals.contains(($0 - root + 144) % 12) } ?? true
            })
            if let preset = scale.jazzPreset { #expect(scale.intervals == preset.intervals) }
        }
    }
}
