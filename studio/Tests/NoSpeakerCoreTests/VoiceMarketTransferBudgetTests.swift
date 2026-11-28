import Foundation
import Testing
@testable import NoSpeakerCore

private func transferAsset() throws -> VoiceMarketManifest.Asset {
    let hash = String(repeating: "b", count: 64)
    return try #require(VoiceMarketManifest(language: "tr_TR", voice: "test", quality: "medium",
        revision: String(repeating: "a", count: 40), modelBytes: 10, modelSHA256: hash,
        configBytes: 1, configSHA256: hash, cardBytes: 1, cardSHA256: hash,
        licenseSummary: "Fixture only")).model
}

@Test func voiceMarketTransferAdmitsExactBytesAndDigest() throws {
    let asset = try transferAsset()
    var budget = VoiceMarketTransferBudget(asset: asset)
    #expect(throws: VoiceMarketTransferBudget.Failure.invalidResponse) { try budget.accept(bytes: 1) }
    try budget.admit(status: 200, length: -1, encoding: nil, finalURL: asset.url)
    try budget.accept(bytes: 4)
    #expect(throws: VoiceMarketTransferBudget.Failure.incomplete) { try budget.finish(sha256: asset.sha256) }
    #expect(throws: VoiceMarketTransferBudget.Failure.tooManyBytes) { try budget.accept(bytes: Int.max) }
    #expect(throws: VoiceMarketTransferBudget.Failure.tooManyBytes) { try budget.accept(bytes: -1) }
    #expect(budget.received == 4)
    try budget.accept(bytes: 6)
    #expect(throws: VoiceMarketTransferBudget.Failure.digestMismatch) { try budget.finish(sha256: "bad") }
    try budget.finish(sha256: asset.sha256)
    #expect(throws: VoiceMarketTransferBudget.Failure.tooManyBytes) { try budget.accept(bytes: 1) }
}

@Test func voiceMarketTransferRejectsPartialEncodedAndRepeatedResponses() throws {
    let asset = try transferAsset()
    var budget = VoiceMarketTransferBudget(asset: asset)
    #expect(throws: VoiceMarketTransferBudget.Failure.invalidResponse) { try budget.admit(status: 206, length: 10, encoding: nil, finalURL: asset.url) }
    #expect(throws: VoiceMarketTransferBudget.Failure.invalidResponse) { try budget.admit(status: 200, length: 10, encoding: "gzip", finalURL: asset.url) }
    #expect(throws: VoiceMarketTransferBudget.Failure.invalidLength) { try budget.admit(status: 200, length: 11, encoding: nil, finalURL: asset.url) }
    #expect(throws: VoiceMarketTransferBudget.Failure.invalidLength) { try budget.admit(status: 200, length: -2, encoding: nil, finalURL: asset.url) }
    try budget.admit(status: 200, length: 10, encoding: "identity", finalURL: asset.url)
    #expect(throws: VoiceMarketTransferBudget.Failure.invalidResponse) { try budget.admit(status: 200, length: 10, encoding: nil, finalURL: asset.url) }
}

@Test(arguments: ["http://huggingface.co/a", "https://huggingface.co.evil.test/a", "https://evil.test/a",
                  "https://user@huggingface.co/a", "https://huggingface.co:444/a", "https://huggingface.co/a#x",
                  "https://127.0.0.1/a", "file:///tmp/x", "https://cas-bridge.xethub.hf.co.evil.test/a"])
func voiceMarketTransferRejectsUnsafeEndpoints(raw: String) throws {
    let url = try #require(URL(string: raw))
    #expect(!VoiceMarketTransferBudget.allowsURL(url))
    var budget = VoiceMarketTransferBudget(asset: try transferAsset())
    #expect(throws: VoiceMarketTransferBudget.Failure.unsafeURL) { try budget.admit(status: 200, length: -1, encoding: nil, finalURL: url) }
}

@Test func voiceMarketTransferAcceptsReviewedHTTPSHosts() throws {
    for raw in ["https://huggingface.co/a", "https://cas-bridge.xethub.hf.co/a?signature=example", "https://cdn-lfs.hf.co:443/a"] {
        #expect(VoiceMarketTransferBudget.allowsURL(try #require(URL(string: raw))))
    }
}
