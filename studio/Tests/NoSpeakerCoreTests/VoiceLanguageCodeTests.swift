import Testing
@testable import NoSpeakerCore

@Test(arguments: ["tr_TR", "TR-tr", "tr", "tr-Latn-TR"])
func voiceLanguageNormalizesTurkish(locale: String) {
    #expect(VoiceLanguageCode.primary(locale) == "tr")
}

@Test(arguments: ["", "e", "english", "en-", "en__US", "en/US", "en_US\n", "éé", "12", "en-abcdefghi"])
func voiceLanguageRejectsMalformedLocale(locale: String) {
    #expect(VoiceLanguageCode.primary(locale) == nil)
}

@Test func voiceLanguageCatalogGroupsAllInstalledLocalesWithoutPrefixCollisions() {
    let locales = ["en_US", "en-GB", "tr_TR", "de_DE", "ja_JP", "zh-Hant-TW", "ar_SA", "pt-BR", "eng", "invalid", "ja_JP"]
    #expect(VoiceLanguageCode.installedGroups(locales) == ["ar", "de", "en", "eng", "ja", "pt", "tr", "zh"])
    #expect(VoiceLanguageCode.matches("en_GB", language: "en"))
    #expect(!VoiceLanguageCode.matches("eng", language: "en"))
    #expect(!VoiceLanguageCode.matches("", language: ""))
    #expect(VoiceLanguageCode.matches("zh-Hant-TW", language: "zh"))
}
