import Foundation

/// Bounded, locally reviewed catalog format. Decoding does not grant trust,
/// download anything, or infer that the model license is suitable for use.
public struct VoiceMarketCatalog: Sendable {
    public enum Failure: Error, Equatable, Sendable {
        case oversized, unsupportedSchema, tooManyEntries, invalidEntry, duplicateIdentity
    }

    public let entries: [VoiceMarketManifest]

    private struct Document: Decodable {
        let schema: Int
        let entries: [Record]
    }

    private struct Record: Decodable {
        let language: String
        let voice: String
        let quality: String
        let revision: String
        let modelBytes: Int
        let modelSHA256: String
        let configBytes: Int
        let configSHA256: String
        let cardBytes: Int
        let cardSHA256: String
        let licenseSummary: String
    }

    /// Only pass app-reviewed catalog bytes; this is structural validation,
    /// not an authenticity or signing mechanism. No partial catalog admission.
    public static func decode(_ data: Data) throws -> Self {
        guard data.count <= 1024 * 1024 else { throw Failure.oversized }
        let doc = try JSONDecoder().decode(Document.self, from: data)
        guard doc.schema == 1 else { throw Failure.unsupportedSchema }
        guard doc.entries.count <= 512 else { throw Failure.tooManyEntries }
        var result: [VoiceMarketManifest] = []
        var ids = Set<String>()
        for row in doc.entries {
            guard let manifest = VoiceMarketManifest(language: row.language, voice: row.voice,
                quality: row.quality, revision: row.revision, modelBytes: row.modelBytes,
                modelSHA256: row.modelSHA256, configBytes: row.configBytes, configSHA256: row.configSHA256,
                cardBytes: row.cardBytes, cardSHA256: row.cardSHA256, licenseSummary: row.licenseSummary),
                let location = PiperVoiceLocation(locale: row.language, filename: manifest.model.url.lastPathComponent) else {
                throw Failure.invalidEntry
            }
            // APFS is commonly case-insensitive. Reject potential collisions
            // even when entries differ in revision or filename casing.
            guard ids.insert(location.identifier.lowercased()).inserted else { throw Failure.duplicateIdentity }
            result.append(manifest)
        }
        return Self(entries: result.sorted { $0.model.url.lastPathComponent < $1.model.url.lastPathComponent })
    }

    public func entries(language: String) -> [VoiceMarketManifest] {
        entries.filter { VoiceLanguageCode.matches($0.language, language: language) }
    }
}
