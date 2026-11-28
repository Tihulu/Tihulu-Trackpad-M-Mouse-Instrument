import Testing
@testable import NoSpeakerCore

private func manifest(language: String = "ja_JP", voice: String = "test", quality: String = "medium", revision: String = String(repeating: "a", count: 40), modelBytes: Int = 100, configBytes: Int = 10, cardBytes: Int = 10, hash: String = String(repeating: "b", count: 64), license: String = "Test fixture, not a real model license") -> VoiceMarketManifest? {
    .init(language: language, voice: voice, quality: quality, revision: revision,
          modelBytes: modelBytes, modelSHA256: hash, configBytes: configBytes, configSHA256: hash,
          cardBytes: cardBytes, cardSHA256: hash, licenseSummary: license)
}

@Test func voiceMarketManifestPinsAllThreeArtifacts() throws {
    let entry = try #require(manifest())
    let prefix = "https://huggingface.co/rhasspy/piper-voices/resolve/" + String(repeating: "a", count: 40) + "/ja/ja_JP/test/medium/"
    #expect(entry.model.url.absoluteString == prefix + "ja_JP-test-medium.onnx")
    #expect(entry.configuration.url.absoluteString == prefix + "ja_JP-test-medium.onnx.json")
    #expect(entry.modelCard.url.absoluteString == prefix + "MODEL_CARD")
    #expect(entry.model.byteCount == 100)
    #expect(entry.model.sha256 == String(repeating: "b", count: 64))
}

@Test(arguments: ["../test", "x/y", "x%2Fy", "x?y", "x#y", "", "x-y", "é"])
func voiceMarketManifestRejectsUnsafeVoicePath(voice: String) {
    #expect(manifest(voice: voice) == nil)
}

@Test func voiceMarketManifestRejectsUnpinnedOversizedOrUnreviewedEntries() {
    #expect(manifest(language: "en/US") == nil)
    #expect(manifest(language: "en") == nil)
    #expect(manifest(quality: "../medium") == nil)
    #expect(manifest(revision: "main") == nil)
    #expect(manifest(hash: "not-a-digest") == nil)
    #expect(manifest(modelBytes: 0) == nil)
    #expect(manifest(modelBytes: 512*1024*1024+1) == nil)
    #expect(manifest(configBytes: 1024*1024+1) == nil)
    #expect(manifest(cardBytes: 256*1024+1) == nil)
    #expect(manifest(license: " \n") == nil)
}

@Test(arguments: ["EN_US", "en_us", "en_123", "en_ABC", "en_1", "eng_US", "tr_TR"])
func voiceMarketManifestLocaleMatchesLibrary(locale: String) {
    #expect((manifest(language: locale) != nil) == PiperVoiceLocation.validLocale(locale))
}
