#if os(macOS)
import Foundation
import CryptoKit
import Testing
import NoSpeakerCore
@testable import NoSpeakerMac

private func installFixture(in root: URL) throws -> (VoiceMarketManifest, VoiceMarketStagedDownload.Files) {
    let model = Data([1, 2, 3])
    let config = Data("{\"audio\":{\"sample_rate\":22050}}".utf8)
    let card = Data("Fixture only".utf8)
    func hash(_ bytes: Data) -> String { SHA256.hash(data: bytes).map { String(format: "%02x", Int($0)) }.joined() }
    let manifest = try #require(VoiceMarketManifest(language: "tr_TR", voice: "test", quality: "medium",
        revision: String(repeating: "a", count: 40), modelBytes: model.count, modelSHA256: hash(model),
        configBytes: config.count, configSHA256: hash(config), cardBytes: card.count, cardSHA256: hash(card),
        licenseSummary: "Fixture only"))
    let files = VoiceMarketStagedDownload.Files(model: root.appendingPathComponent("model"),
        configuration: root.appendingPathComponent("config"), modelCard: root.appendingPathComponent("card"))
    try model.write(to: files.model)
    try config.write(to: files.configuration)
    try card.write(to: files.modelCard)
    return (manifest, files)
}

@Test func marketInstallerPublishesModelLastWithProvenanceAndNoOverwrite() async throws {
    let fm = FileManager.default
    let root = fm.temporaryDirectory.appendingPathComponent(UUID().uuidString)
    try fm.createDirectory(at: root, withIntermediateDirectories: false)
    defer { try? fm.removeItem(at: root) }
    let (manifest, files) = try installFixture(in: root)
    let library = root.appendingPathComponent("library")
    let installer = VoiceMarketInstaller()
    let id = try await installer.publish(manifest: manifest, files: files, root: library)
    let entry = try #require(PiperVoiceLocation(identifier: id))
    #expect(entry.isAvailable(in: library))
    let target = entry.model(in: library)
    #expect(try Data(contentsOf: target) == Data([1, 2, 3]))
    #expect(try Data(contentsOf: URL(fileURLWithPath: target.path + ".MODEL_CARD")) == Data("Fixture only".utf8))
    let receipt = try Data(contentsOf: URL(fileURLWithPath: target.path + ".market.json"))
    let json = try #require(JSONSerialization.jsonObject(with: receipt) as? [String: Any])
    #expect(json["id"] as? String == id)
    #expect(json["licenseSummary"] as? String == "Fixture only")
    await #expect(throws: VoiceMarketInstaller.Failure.destinationExists) {
        try await installer.publish(manifest: manifest, files: files, root: library)
    }
    #expect(try fm.contentsOfDirectory(atPath: target.deletingLastPathComponent().path).count == 4)
}

@Test func marketInstallerRejectsTamperingAndCleansStage() async throws {
    let fm = FileManager.default
    let root = fm.temporaryDirectory.appendingPathComponent(UUID().uuidString)
    try fm.createDirectory(at: root, withIntermediateDirectories: false)
    defer { try? fm.removeItem(at: root) }
    let (manifest, files) = try installFixture(in: root)
    try Data([4, 5, 6]).write(to: files.model)
    let library = root.appendingPathComponent("library")
    let installer = VoiceMarketInstaller()
    await #expect(throws: VoiceMarketInstaller.Failure.invalidAsset) {
        try await installer.publish(manifest: manifest, files: files, root: library)
    }
    #expect(PiperVoiceLocation.discover(in: library).isEmpty)
    #expect(try fm.contentsOfDirectory(atPath: library.appendingPathComponent("tr_TR").path).isEmpty)
}

@Test func marketInstallerRejectsSymlinkLocaleAndNoApproval() async throws {
    let fm = FileManager.default
    let root = fm.temporaryDirectory.appendingPathComponent(UUID().uuidString)
    try fm.createDirectory(at: root, withIntermediateDirectories: false)
    defer { try? fm.removeItem(at: root) }
    let (manifest, files) = try installFixture(in: root)
    let library = root.appendingPathComponent("library")
    try fm.createDirectory(at: library, withIntermediateDirectories: false)
    try fm.createSymbolicLink(at: library.appendingPathComponent("tr_TR"), withDestinationURL: root)
    let installer = VoiceMarketInstaller()
    await #expect(throws: VoiceMarketInstaller.Failure.unsafeDirectory) {
        try await installer.publish(manifest: manifest, files: files, root: library)
    }
    await #expect(throws: VoiceMarketStagedDownload.Failure.approvalRequired) {
        try await installer.install(manifest: manifest, approved: false)
    }
}
@Test func marketPreflightDetectsOrphanAndDanglingLinkWithoutMutation() async throws {
    let fm = FileManager.default
    let root = fm.temporaryDirectory.appendingPathComponent(UUID().uuidString)
    try fm.createDirectory(at: root, withIntermediateDirectories: false)
    defer { try? fm.removeItem(at: root) }
    let (manifest, _) = try installFixture(in: root)
    let library = root.appendingPathComponent("library")
    let installer = VoiceMarketInstaller()
    try await installer.preflight(manifest: manifest, root: library)
    #expect(!fm.fileExists(atPath: library.path))
    let entry = try #require(PiperVoiceLocation(locale: manifest.language, filename: manifest.model.url.lastPathComponent))
    try fm.createDirectory(at: entry.directory(in: library), withIntermediateDirectories: true)
    let model = entry.model(in: library)
    let config = URL(fileURLWithPath: model.path + ".json")
    try Data("orphan".utf8).write(to: config)
    await #expect(throws: VoiceMarketInstaller.Failure.destinationExists) {
        try await installer.preflight(manifest: manifest, root: library)
    }
    #expect(try Data(contentsOf: config) == Data("orphan".utf8))
    try fm.removeItem(at: config)
    try fm.createSymbolicLink(at: model, withDestinationURL: root.appendingPathComponent("missing"))
    await #expect(throws: VoiceMarketInstaller.Failure.destinationExists) {
        try await installer.preflight(manifest: manifest, root: library)
    }
    #expect(try fm.destinationOfSymbolicLink(atPath: model.path) == root.appendingPathComponent("missing").path)
}
#endif
