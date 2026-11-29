#if os(macOS)
import Foundation
import Testing
import NoSpeakerCore
@testable import NoSpeakerMac

private func marketBudget() throws -> VoiceMarketTransferBudget {
    let hash = "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
    let entry = try #require(VoiceMarketManifest(language: "tr_TR", voice: "test", quality: "medium",
        revision: String(repeating: "a", count: 40), modelBytes: 3, modelSHA256: hash,
        configBytes: 3, configSHA256: hash, cardBytes: 3, cardSHA256: hash, licenseSummary: "Fixture only"))
    var budget = VoiceMarketTransferBudget(asset: entry.model)
    try budget.admit(status: 200, length: -1, encoding: nil, finalURL: entry.model.url)
    return budget
}

private func marketBytes(_ value: String) -> AsyncStream<UInt8> {
    AsyncStream { continuation in
        for byte in value.utf8 { continuation.yield(byte) }
        continuation.finish()
    }
}

@Test func marketStagingChecksRealSHA256AndPreservesExistingFile() async throws {
    let dir = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
    try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: false)
    defer { try? FileManager.default.removeItem(at: dir) }
    let file = dir.appendingPathComponent("model.onnx")
    try await VoiceMarketStagedDownload.writeVerified(marketBytes("abc"), to: file, budget: marketBudget())
    #expect(try Data(contentsOf: file) == Data("abc".utf8))
    await #expect(throws: VoiceMarketStagedDownload.Failure.cannotCreateFile) {
        try await VoiceMarketStagedDownload.writeVerified(marketBytes("xyz"), to: file, budget: marketBudget())
    }
    #expect(try Data(contentsOf: file) == Data("abc".utf8))
}

@Test(arguments: ["ab", "abcd", "xyz"])
func marketStagingRemovesUnverifiedFiles(value: String) async throws {
    let dir = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
    try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: false)
    defer { try? FileManager.default.removeItem(at: dir) }
    let file = dir.appendingPathComponent("model.onnx")
    let budget = try marketBudget()
    let expected: VoiceMarketTransferBudget.Failure = value == "ab" ? .incomplete : value == "abcd" ? .tooManyBytes : .digestMismatch
    await #expect(throws: expected) {
        try await VoiceMarketStagedDownload.writeVerified(marketBytes(value), to: file, budget: budget)
    }
    #expect(!FileManager.default.fileExists(atPath: file.path))
}

private actor WrittenCounts {
    private var values: [Int] = []
    func add(_ count: Int) { values.append(count) }
    func snapshot() -> [Int] { values }
}

@Test func marketStagingReportsFinalVerifiedByteCount() async throws {
    let dir = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
    try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: false)
    defer { try? FileManager.default.removeItem(at: dir) }
    let counts = WrittenCounts()
    try await VoiceMarketStagedDownload.writeVerified(marketBytes("abc"), to: dir.appendingPathComponent("good"),
        budget: marketBudget(), written: { await counts.add($0) })
    let observed = await counts.snapshot()
    #expect(observed == [3])
    let rejected = WrittenCounts()
    await #expect(throws: VoiceMarketTransferBudget.Failure.digestMismatch) {
        try await VoiceMarketStagedDownload.writeVerified(marketBytes("xyz"), to: dir.appendingPathComponent("bad"),
            budget: marketBudget(), written: { await rejected.add($0) })
    }
    let rejectedCounts = await rejected.snapshot()
    #expect(rejectedCounts.isEmpty)
}
#endif
