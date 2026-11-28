import Foundation
import Testing
@testable import NoSpeakerCore

private func catalogRecord(language: String = "tr_TR", voice: String = "test") -> [String: Any] {
    let hash = String(repeating: "b", count: 64)
    return ["language": language, "voice": voice, "quality": "medium",
        "revision": String(repeating: "a", count: 40), "modelBytes": 10,
        "modelSHA256": hash, "configBytes": 10, "configSHA256": hash,
        "cardBytes": 10, "cardSHA256": hash, "licenseSummary": "Fixture only"]
}

private func catalogData(_ records: [[String: Any]], schema: Int = 1) throws -> Data {
    try JSONSerialization.data(withJSONObject: ["schema": schema, "entries": records])
}

@Test func voiceCatalogFiltersLanguagesAndSortsDeterministically() throws {
    let catalog = try VoiceMarketCatalog.decode(catalogData([
        catalogRecord(voice: "z"), catalogRecord(language: "de_DE"), catalogRecord(voice: "a")]))
    #expect(catalog.entries.count == 3)
    #expect(catalog.entries(language: "tr").map { $0.model.url.lastPathComponent } ==
        ["tr_TR-a-medium.onnx", "tr_TR-z-medium.onnx"])
    #expect(catalog.entries(language: "de-DE").count == 1)
    #expect(catalog.entries(language: "en").isEmpty)
}

@Test func voiceCatalogRejectsDuplicateAndCaseCollidingIdentities() throws {
    var revised = catalogRecord()
    revised["revision"] = String(repeating: "c", count: 40)
    let duplicate = try catalogData([catalogRecord(), revised])
    #expect(throws: VoiceMarketCatalog.Failure.duplicateIdentity) { try VoiceMarketCatalog.decode(duplicate) }
    let casing = try catalogData([catalogRecord(voice: "Test"), catalogRecord(voice: "test")])
    #expect(throws: VoiceMarketCatalog.Failure.duplicateIdentity) { try VoiceMarketCatalog.decode(casing) }
}

@Test func voiceCatalogRejectsMalformedOversizedAndUnsupportedCatalogs() throws {
    let invalid = try catalogData([catalogRecord(), catalogRecord(language: "tr_tr")])
    #expect(throws: VoiceMarketCatalog.Failure.invalidEntry) { try VoiceMarketCatalog.decode(invalid) }
    let unsupported = try catalogData([], schema: 2)
    #expect(throws: VoiceMarketCatalog.Failure.unsupportedSchema) { try VoiceMarketCatalog.decode(unsupported) }
    let big = Data(repeating: 0, count: 1024 * 1024 + 1)
    #expect(throws: VoiceMarketCatalog.Failure.oversized) { try VoiceMarketCatalog.decode(big) }
    let many = try catalogData(Array(repeating: catalogRecord(), count: 513))
    #expect(throws: VoiceMarketCatalog.Failure.tooManyEntries) { try VoiceMarketCatalog.decode(many) }
    let empty = try VoiceMarketCatalog.decode(catalogData([]))
    #expect(empty.entries.isEmpty)
}
