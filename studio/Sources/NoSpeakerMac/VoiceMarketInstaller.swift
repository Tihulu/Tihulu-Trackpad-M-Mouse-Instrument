#if os(macOS)
import Foundation
import CryptoKit
import Darwin
import NoSpeakerCore

/// Serialized Market publication and Studio manual imports. Direct callers
/// of the legacy service outside this actor remain responsible for coordination.
public actor VoiceMarketInstaller {
    public static let shared = VoiceMarketInstaller()

    public enum Failure: Error, Equatable, Sendable {
        case unsafeDirectory, invalidPair, invalidAsset, destinationExists
    }

    public func install(manifest: VoiceMarketManifest, approved: Bool) async throws -> String {
        try await install(manifest: manifest, approved: approved, progress: nil)
    }

    public func install(manifest: VoiceMarketManifest, approved: Bool,
                        progress: (@Sendable (VoiceMarketDownloadProgress) async -> Void)?) async throws -> String {
        guard approved else { throw VoiceMarketStagedDownload.Failure.approvalRequired }
        try Task.checkCancellation()
        let root = VoiceHapticService.piperVoiceLibraryDirectory()
        try preflight(manifest: manifest, root: root)
        return try await VoiceMarketStagedDownload.withVerifiedFiles(manifest: manifest, approved: approved, progress: progress) { files in
            try await self.publish(manifest: manifest, files: files,
                                   root: root)
        }
    }

    /// Non-mutating admission before network activity. Existing or ambiguous
    /// files (including dangling links and orphan sidecars) are never repaired
    /// or removed automatically. Publication repeats this check after download.
    func preflight(manifest: VoiceMarketManifest, root: URL) throws {
        guard root.isFileURL,
              let entry = PiperVoiceLocation(locale: manifest.language, filename: manifest.model.url.lastPathComponent) else {
            throw Failure.unsafeDirectory
        }
        guard let rootMode = try diskMode(root) else { return }
        guard rootMode == S_IFDIR else { throw Failure.unsafeDirectory }
        let directory = entry.directory(in: root)
        guard let localeMode = try diskMode(directory) else { return }
        guard localeMode == S_IFDIR else { throw Failure.unsafeDirectory }
        let target = entry.model(in: root)
        for suffix in ["", ".json", ".MODEL_CARD", ".market.json"] {
            let path = URL(fileURLWithPath: target.path + suffix)
            if try diskMode(path) != nil { throw Failure.destinationExists }
        }
    }

    private func diskMode(_ url: URL) throws -> mode_t? {
        var info = stat()
        let result = url.withUnsafeFileSystemRepresentation { path in
            guard let path else { return Int32(-1) }
            return lstat(path, &info)
        }
        if result == 0 { return info.st_mode & S_IFMT }
        if errno == ENOENT { return nil }
        throw Failure.unsafeDirectory
    }

    /// Studio manual imports share the same publication actor. No network or
    /// model execution occurs here.
    public func importManual(_ model: URL, allowLegacyTurkishName: Bool) throws {
        try Task.checkCancellation()
        try VoiceHapticService.importPiperModel(model, allowLegacyTurkishName: allowLegacyTurkishName)
    }

    /// Synchronous on the actor: no reentrancy between publication steps.
    /// Model last is the discovery commit point. A crash may leave orphan
    /// sidecars; those are deliberately not overwritten on the next attempt.
    func publish(manifest: VoiceMarketManifest, files: VoiceMarketStagedDownload.Files, root: URL) throws -> String {
        try Task.checkCancellation()
        let fm = FileManager.default
        guard root.isFileURL,
              let entry = PiperVoiceLocation(locale: manifest.language, filename: manifest.model.url.lastPathComponent) else {
            throw Failure.unsafeDirectory
        }
        try fm.createDirectory(at: root, withIntermediateDirectories: true)
        guard PiperVoiceLocation.isDirectoryWithoutSymlink(root) else { throw Failure.unsafeDirectory }
        let directory = entry.directory(in: root)
        if !fm.fileExists(atPath: directory.path) {
            try fm.createDirectory(at: directory, withIntermediateDirectories: false)
        }
        guard PiperVoiceLocation.isDirectoryWithoutSymlink(directory) else { throw Failure.unsafeDirectory }
        try preflight(manifest: manifest, root: root)
        let stage = directory.appendingPathComponent(".market-" + UUID().uuidString, isDirectory: true)
        try fm.createDirectory(at: stage, withIntermediateDirectories: false, attributes: [.posixPermissions: 0o700])
        defer { try? fm.removeItem(at: stage) }

        let model = stage.appendingPathComponent(entry.filename)
        let config = stage.appendingPathComponent(entry.filename + ".json")
        let card = stage.appendingPathComponent(entry.filename + ".MODEL_CARD")
        let receipt = stage.appendingPathComponent(entry.filename + ".market.json")
        try copyVerified(files.model, to: model, asset: manifest.model)
        try copyVerified(files.configuration, to: config, asset: manifest.configuration)
        try copyVerified(files.modelCard, to: card, asset: manifest.modelCard)
        guard LocalVoiceModel.validPair(model) else { throw Failure.invalidPair }
        let assets = [manifest.model, manifest.configuration, manifest.modelCard].map {
            ["url": $0.url.absoluteString, "sha256": $0.sha256, "bytes": String($0.byteCount)]
        }
        let metadata: [String: Any] = ["schema": 1, "id": entry.identifier,
            "licenseSummary": manifest.licenseSummary, "assets": assets]
        try JSONSerialization.data(withJSONObject: metadata, options: [.sortedKeys]).write(to: receipt, options: .atomic)

        let sources = [config, card, receipt, model]
        let destinations = sources.map { directory.appendingPathComponent($0.lastPathComponent) }
        guard destinations.allSatisfy({ !fm.fileExists(atPath: $0.path) }) else { throw Failure.destinationExists }
        var published: [URL] = []
        do {
            for (src, dst) in zip(sources, destinations) {
                try Task.checkCancellation()
                // Hard links within the same volume are atomic and refuse
                // existing entries (including dangling symlinks).
                try fm.linkItem(at: src, to: dst)
                published.append(dst)
            }
        } catch {
            for url in published.reversed() { try? fm.removeItem(at: url) }
            throw error
        }
        return entry.identifier
    }

    private func copyVerified(_ input: URL, to output: URL, asset: VoiceMarketManifest.Asset) throws {
        let fm = FileManager.default
        guard let attrs = try? fm.attributesOfItem(atPath: input.path),
              attrs[.type] as? FileAttributeType == .typeRegular,
              (attrs[.size] as? NSNumber)?.int64Value == Int64(asset.byteCount),
              fm.createFile(atPath: output.path, contents: nil, attributes: [.posixPermissions: 0o600]) else {
            throw Failure.invalidAsset
        }
        let reader = try FileHandle(forReadingFrom: input)
        defer { try? reader.close() }
        let writer = try FileHandle(forWritingTo: output)
        defer { try? writer.close() }
        var remaining = asset.byteCount
        var hash = SHA256()
        while let data = try reader.read(upToCount: 64 * 1024), !data.isEmpty {
            try Task.checkCancellation()
            guard data.count <= remaining else { throw Failure.invalidAsset }
            remaining -= data.count
            hash.update(data: data)
            try writer.write(contentsOf: data)
        }
        let digest = hash.finalize().map { String(format: "%02x", Int($0)) }.joined()
        guard remaining == 0, digest == asset.sha256 else { throw Failure.invalidAsset }
        try writer.synchronize()
    }
}
#endif
