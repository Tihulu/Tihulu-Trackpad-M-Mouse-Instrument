import Foundation

/// A reviewed catalog entry, not a downloader or a grant of model rights.
/// Only pinned assets from the official voice repository are admitted here.
public struct VoiceMarketManifest: Equatable, Sendable {
    public struct Asset: Equatable, Sendable {
        public let url: URL
        public let byteCount: Int
        public let sha256: String
    }
    public let language: String
    public let model: Asset
    public let configuration: Asset
    public let modelCard: Asset
    public let licenseSummary: String

    public init?(language: String, voice: String, quality: String, revision: String,
                 modelBytes: Int, modelSHA256: String, configBytes: Int, configSHA256: String,
                 cardBytes: Int, cardSHA256: String, licenseSummary: String) {
        func safeToken(_ value: String) -> Bool {
            (1...64).contains(value.utf8.count) && value.utf8.allSatisfy {
                (65...90).contains($0) || (97...122).contains($0) || (48...57).contains($0) || $0 == 95
            }
        }
        func hex(_ value: String, length: Int) -> Bool {
            value.utf8.count == length && value.utf8.allSatisfy { (48...57).contains($0) || (97...102).contains($0) }
        }
        let locale = language.split(separator: "_", omittingEmptySubsequences: false)
        guard locale.count == 2, let family = VoiceLanguageCode.primary(language),
              safeToken(language), safeToken(voice), ["x_low", "low", "medium", "high"].contains(quality),
              hex(revision, length: 40), (1...512*1024*1024).contains(modelBytes),
              (1...1024*1024).contains(configBytes), (1...256*1024).contains(cardBytes),
              [modelSHA256, configSHA256, cardSHA256].allSatisfy({ hex($0, length: 64) }),
              !licenseSummary.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty,
              licenseSummary.utf8.count <= 4096 else { return nil }
        let base = "https://huggingface.co/rhasspy/piper-voices/resolve/\(revision)/\(family)/\(language)/\(voice)/\(quality)/"
        let stem = "\(language)-\(voice)-\(quality).onnx"
        guard let modelURL = URL(string: base + stem), let configURL = URL(string: base + stem + ".json"),
              let cardURL = URL(string: base + "MODEL_CARD") else { return nil }
        self.language = language
        model = .init(url: modelURL, byteCount: modelBytes, sha256: modelSHA256)
        configuration = .init(url: configURL, byteCount: configBytes, sha256: configSHA256)
        modelCard = .init(url: cardURL, byteCount: cardBytes, sha256: cardSHA256)
        self.licenseSummary = licenseSummary
    }
}
