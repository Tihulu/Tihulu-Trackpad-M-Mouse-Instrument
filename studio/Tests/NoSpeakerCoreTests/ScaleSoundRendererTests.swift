import Foundation
import Testing
@testable import NoSpeakerCore

private func sound(_ id: String) throws -> ScaleSoundPatch { try #require(ScaleSoundBank.patch(id: id)) }
private func renderSound(_ id: String, frequency: Double = 220, rate: Double = 24_000,
                         seconds: Double = 1, velocity: Double = 1,
                         recording: ScaleSoundSampleBuffer? = nil) throws -> [Float] {
    var voice = try ScaleSoundVoice(patch: sound(id), frequency: frequency, sampleRate: rate,
                                   velocity: velocity, recording: recording)
    return (0..<Int(rate * seconds)).map { _ in voice.nextSample() }
}
private func rms(_ values: ArraySlice<Float>) -> Double {
    sqrt(values.reduce(0.0) { $0 + Double($1) * Double($1) } / Double(max(1, values.count)))
}
private func magnitude(_ values: ArraySlice<Float>, at frequency: Double, rate: Double = 24_000) -> Double {
    // Hann-windowed Goertzel measurement of the actual rendered waveform.
    let coefficient = 2 * cos(2 * Double.pi * frequency / rate)
    var previous = 0.0, before = 0.0
    for (index, sample) in values.enumerated() {
        let window = 0.5 - 0.5 * cos(2 * Double.pi * Double(index) / Double(max(1, values.count - 1)))
        let current = Double(sample) * window + coefficient * previous - before
        before = previous
        previous = current
    }
    return sqrt(max(0, previous * previous + before * before - coefficient * previous * before)) / Double(values.count)
}
private func measuredPitch(_ samples: ArraySlice<Float>, rate: Double) -> Double {
    var crossings: [Double] = []
    let start = samples.startIndex
    for offset in 1..<samples.count {
        let before = Double(samples[start + offset - 1]), after = Double(samples[start + offset])
        if before <= 0, after > 0 { crossings.append(Double(offset - 1) - before / (after - before)) }
    }
    guard let first = crossings.first, let last = crossings.last, crossings.count > 2 else { return 0 }
    return rate * Double(crossings.count - 1) / (last - first)
}
private func recording(rate: Double = 44_100, midi: Double = 69.1267, seconds: Double = 1.25) throws -> ScaleSoundSampleBuffer {
    let frequency = 440 * pow(2, (midi - 69) / 12)
    let samples = (0..<Int(rate * seconds)).map { Float(0.7 * sin(2 * Double.pi * frequency * Double($0) / rate)) }
    return try #require(ScaleSoundSampleBuffer(frames: samples, sampleRate: rate, midi: midi))
}
private func mixed(_ mixer: ScaleSoundMixer, frames: Int = 7200) -> (left: [Float], right: [Float]) {
    var left = [Float](repeating: 0, count: frames), right = left
    _ = left.withUnsafeMutableBufferPointer { l in
        right.withUnsafeMutableBufferPointer { r in mixer.render(left: l, right: r) }
    }
    return (left, right)
}

@Test func scaleSoundCatalogueKeepsSavedIDsAndRecordedIdentity() throws {
    let previous = [
        "grand-piano", "electric-piano", "drawbar-organ", "baglama", "oud", "kanun-sampled", "kanun", "ney",
        "tanbur", "kemence", "mey", "analog-lead", "warm-pad", "pulse-keys", "sub-bass", "bright-piano",
        "upright-piano", "reed-electric-piano", "clavinet", "harpsichord", "church-organ", "reed-organ",
        "accordion", "nylon-guitar", "steel-guitar", "muted-guitar", "harp", "mandolin", "violin", "viola",
        "cello", "string-ensemble", "flute", "clarinet", "oboe", "bassoon", "trumpet", "french-horn",
        "trombone", "marimba", "vibraphone", "glockenspiel", "tubular-bell", "celesta", "finger-bass",
        "picked-bass", "acoustic-bass", "glass-pad", "soft-lead", "saw-pad"
    ]
    #expect(Array(ScaleSoundBank.patches.prefix(previous.count).map(\.id)) == previous)
    #expect(ScaleSoundBank.patches.count == 96 && ScaleSoundBank.groups.count == 14)
    #expect(Set(ScaleSoundBank.patches.map(\.id)).count == ScaleSoundBank.patches.count)
    #expect(ScaleSoundBank.groups.allSatisfy { group in ScaleSoundBank.patches.contains { $0.group == group.id } })
    let turkish = ScaleSoundBank.patches.filter { $0.group == "turkish" }
    let turkishIDs: Set<String> = [
        "baglama", "oud", "kanun-sampled", "kanun", "ney", "tanbur", "kemence", "mey",
        "cura", "divan-sazi", "cumbus", "kabak-kemane", "yayli-tanbur", "kaval", "zurna", "tulum"
    ]
    #expect(Set(turkish.map(\.id)) == turkishIDs)
    for language in ["tr", "en"] {
        let labels = ScaleSoundBank.patches.map { $0.name(language: language) }
        #expect(!labels.contains("") && Set(labels).count == ScaleSoundBank.patches.count)
    }
    #expect(ScaleSoundBank.patches.filter { $0.kind == .sample }.map(\.id) == ["kanun-sampled"])
    #expect(try sound("kanun-sampled").kind == .sample)
    #expect(try sound("kanun").kind == .harmonic)
    #expect(ScaleSoundBank.references(for: "kanun").count == 18)
    #expect(ScaleSoundBank.references(for: "kanun").contains { $0.midi != $0.midi.rounded() })
    #expect(ScaleSoundBank.patch(id: "unknown-sound") == nil)
}

@Test func scaleSoundEveryRecipeProducesDistinctFiniteAudioAcrossItsRange() throws {
    let sample = try recording()
    var fingerprints = Set<[UInt32]>()
    for patch in ScaleSoundBank.patches {
        for frequency in [110.0, 440.0, 1760.0] {
            let output = try renderSound(patch.id, frequency: frequency, seconds: 0.25,
                                        recording: patch.kind == .sample ? sample : nil)
            #expect(output.allSatisfy { $0.isFinite }, "Non-finite audio: \(patch.id)")
            let peak = output.map { abs($0) }.max() ?? 0
            #expect(peak > 0.00001 && peak < 0.9, "Unexpected level: \(patch.id) at \(frequency) Hz: \(peak)")
            if frequency == 440 {
                fingerprints.insert(stride(from: 64, to: output.count, by: 83).map { output[$0].bitPattern })
            }
        }
    }
    #expect(fingerprints.count == ScaleSoundBank.patches.count)
}

@Test func scaleSoundPianosAndPluckedStringsDecayWhileHeld() throws {
    for id in ["grand-piano", "electric-piano", "baglama", "oud", "kanun", "tanbur", "harpsichord",
               "nylon-guitar", "finger-bass", "cura", "divan-sazi", "cumbus", "felt-grand", "tack-piano",
               "fm-keys", "pizzicato"] {
        let output = try renderSound(id, seconds: 4)
        let attack = rms(output[4800..<9600]), late = rms(output[86_400..<96_000])
        #expect(late < attack * 0.3, "Held plucked sound did not decay: \(id), \(late / attack)")
    }
}

@Test func scaleSoundOrgansWindsBowedStringsAndPadsRemainSustained() throws {
    for id in ["drawbar-organ", "church-organ", "ney", "mey", "kemence", "flute", "clarinet", "violin", "cello",
               "trumpet", "warm-pad", "kabak-kemane", "yayli-tanbur", "kaval", "zurna", "tulum"] {
        let output = try renderSound(id, seconds: 4)
        let settled = rms(output[24_000..<36_000]), late = rms(output[84_000..<96_000])
        #expect(late > settled * 0.5, "Sustained sound faded while held: \(id), \(late / settled)")
    }
}

@Test func scaleSoundWoodwindsAndOrganHaveDifferentMeasuredPartialBalances() throws {
    let flute = try renderSound("flute")[12_000..<24_000]
    let clarinet = try renderSound("clarinet")[12_000..<24_000]
    let organ = try renderSound("drawbar-organ")[12_000..<24_000]
    let fluteThird = magnitude(flute, at: 660) / magnitude(flute, at: 220)
    let clarinetThird = magnitude(clarinet, at: 660) / magnitude(clarinet, at: 220)
    let fluteSecond = magnitude(flute, at: 440) / magnitude(flute, at: 220)
    let organSecond = magnitude(organ, at: 440) / magnitude(organ, at: 220)
    #expect(clarinetThird > fluteThird * 4)
    #expect(organSecond > fluteSecond * 8)
}

@Test func scaleSoundBellsRenderTheirInharmonicModesInsteadOfIntegerHarmonics() throws {
    let bell = try renderSound("glockenspiel")[2400..<24_000]
    let nonInteger = magnitude(bell, at: 220 * 2.76)
    #expect(nonInteger > 0.0005)
    #expect(nonInteger > magnitude(bell, at: 220 * 3) * 20)
    #expect(nonInteger > magnitude(bell, at: 220 * 2) * 20)
}

@Test func scaleSoundPickBrightnessDecaysIndependentlyOfNotePitch() throws {
    let output = try renderSound("picked-bass", frequency: 440, seconds: 1.4)
    let early = output[480..<2880], late = output[28_800..<33_600]
    let earlyBrightness = magnitude(early, at: 2640) / magnitude(early, at: 440)
    let lateBrightness = magnitude(late, at: 2640) / magnitude(late, at: 440)
    #expect(earlyBrightness > lateBrightness * 1.5)
}

@Test func scaleSoundFractionalTuningAndPitchExpressionSurviveTimbreRendering() throws {
    let rate = 48_000.0, frequency = 440 * pow(2, 0.37 / 12)
    var voice = try ScaleSoundVoice(patch: sound("sub-bass"), frequency: frequency, sampleRate: rate)
    let initial = (0..<48_000).map { _ in voice.nextSample() }
    #expect(abs(measuredPitch(initial[12_000..<48_000], rate: rate) - frequency) < 0.04)
    voice.setBend(semitones: 1.5)
    let bent = (0..<48_000).map { _ in voice.nextSample() }
    #expect(abs(measuredPitch(bent[12_000..<48_000], rate: rate) - frequency * pow(2, 1.5 / 12)) < 0.04)
    voice.setBend(semitones: 0)
    let restored = (0..<48_000).map { _ in voice.nextSample() }
    #expect(abs(measuredPitch(restored[12_000..<48_000], rate: rate) - frequency) < 0.04)
}

@Test func scaleSoundRecordedPlaybackUsesMeasuredRootAndActualSampleRate() throws {
    let sample = try recording(), frequency = 600.0, rate = 48_000.0
    var voice = try ScaleSoundVoice(patch: sound("kanun-sampled"), frequency: frequency,
                                   sampleRate: rate, recording: sample)
    let recordedFrequency = 440 * pow(2, (sample.midi - 69) / 12)
    let expectedFrames = Int(ceil(Double(sample.frames.count) * rate / sample.sampleRate * recordedFrequency / frequency))
    let output = (0..<(expectedFrames + 8)).map { _ in voice.nextSample() }
    #expect(abs(measuredPitch(output[2400..<24_000], rate: rate) - frequency) < 0.03)
    #expect(!voice.isActive)
    #expect(output.suffix(7).allSatisfy { $0 == 0 })
    #expect(output[(expectedFrames - 12)..<(expectedFrames - 2)].contains { $0 != 0 })
}

@Test func scaleSoundRecordedPatchRejectsMissingOrInvalidPCMWithoutFallback() throws {
    let patch = try sound("kanun-sampled")
    #expect(throws: ScaleSoundVoice.Failure.missingRecording) {
        try ScaleSoundVoice(patch: patch, frequency: 440, sampleRate: 48_000)
    }
    #expect(ScaleSoundSampleBuffer(frames: [], sampleRate: 48_000, midi: 69) == nil)
    #expect(ScaleSoundSampleBuffer(frames: [0, 0], sampleRate: 48_000, midi: 69) == nil)
    #expect(ScaleSoundSampleBuffer(frames: [.nan, 1], sampleRate: 48_000, midi: 69) == nil)
    #expect(ScaleSoundSampleBuffer(frames: [1], sampleRate: .infinity, midi: 69) == nil)
    #expect(ScaleSoundSampleBuffer(frames: [1], sampleRate: 48_000, midi: .nan) == nil)
}

@Test func scaleSoundNoteOffRetiresEverySoundAndPanicNeverRaisesAReleaseTail() throws {
    let sample = try recording(seconds: 4)
    for patch in ScaleSoundBank.patches {
        var voice = try ScaleSoundVoice(patch: patch, frequency: 220, sampleRate: 24_000,
                                       recording: patch.kind == .sample ? sample : nil)
        for _ in 0..<12_000 { _ = voice.nextSample() }
        voice.release()
        let seconds = patch.kind == .sample ? 0.19 : max(0.006, patch.adsr[3])
        for _ in 0..<(Int(ceil(seconds * 24_000)) + 2) { _ = voice.nextSample() }
        #expect(!voice.isActive && voice.nextSample() == 0, "Unretired sound: \(patch.id)")
    }
    let dc = try #require(ScaleSoundSampleBuffer(frames: .init(repeating: 0.5, count: 48_000), sampleRate: 48_000, midi: 69))
    var tail = try ScaleSoundVoice(patch: sound("kanun-sampled"), frequency: 440, sampleRate: 48_000, recording: dc)
    for _ in 0..<2400 { _ = tail.nextSample() }
    tail.release()
    for _ in 0..<1440 { _ = tail.nextSample() }
    let before = tail.nextSample()
    tail.release(immediate: true)
    let panic = (0..<400).map { _ in tail.nextSample() }
    #expect((panic.max() ?? 0) <= before)
    #expect(!tail.isActive && panic.suffix(100).allSatisfy { $0 == 0 })
}

@Test func scaleSoundMixerVolumeExpressionAndPanAffectRenderedOutput() throws {
    let mixer = ScaleSoundMixer(sampleRate: 24_000)
    try mixer.start(channel: 1, patch: sound("drawbar-organ"), frequency: 220)
    let full = rms(mixed(mixer).left[4800..<7200])
    mixer.expression(volume: 0.5)
    let half = rms(mixed(mixer).left[4800..<7200])
    #expect(abs(half / full - 0.5) < 0.015)
    mixer.expression(expression: 0.25)
    let quiet = rms(mixed(mixer).left[4800..<7200])
    #expect(abs(quiet / half - 0.25) < 0.01)
    mixer.expression(volume: 0)
    #expect(rms(mixed(mixer).left[4800..<7200]) < 0.00000001)
    mixer.expression(volume: 1, expression: 1, pan: -1)
    let left = mixed(mixer)
    #expect(rms(left.left[4800..<7200]) > full * 0.99)
    #expect(rms(left.right[4800..<7200]) < 0.00000001)
    mixer.expression(pan: 0)
    let center = mixed(mixer)
    #expect(abs(rms(center.left[4800..<7200]) - rms(center.right[4800..<7200])) < 0.000001)
    mixer.silenceAll()
    #expect(mixed(mixer).left.allSatisfy { $0 == 0 })
}

@Test func scaleSoundMixerRetiresOnlyReleasedMembersAndCapturesTheirSound() throws {
    let mixer = ScaleSoundMixer(sampleRate: 24_000)
    try mixer.start(channel: 1, patch: sound("drawbar-organ"), frequency: 220)
    try mixer.start(channel: 2, patch: sound("drawbar-organ"), frequency: 220)
    let two = rms(mixed(mixer).left[4800..<7200])
    mixer.release(channel: 1)
    let one = rms(mixed(mixer).left[4800..<7200])
    #expect(abs(one / two - 0.5) < 0.015)
    // Another sound on one member must leave the held organ on the other member.
    try mixer.start(channel: 1, patch: sound("muted-guitar"), frequency: 440)
    _ = mixed(mixer, frames: 72_000)
    let afterPluck = mixed(mixer).left
    #expect(abs(rms(afterPluck[4800..<7200]) / one - 1) < 0.02)
    mixer.release(channel: 2)
    #expect(rms(mixed(mixer).left[4800..<7200]) < 0.000001)
    #expect(throws: ScaleSoundMixer.Failure.invalidChannel) { try mixer.start(channel: 9, patch: sound("flute"), frequency: 220) }
    #expect(throws: ScaleSoundMixer.Failure.invalidChannel) { try mixer.start(channel: 0, patch: sound("flute"), frequency: 220) }
}
