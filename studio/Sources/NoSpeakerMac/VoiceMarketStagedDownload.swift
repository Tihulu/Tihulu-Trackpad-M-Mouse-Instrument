#if os(macOS)
import Foundation
import CryptoKit
import NoSpeakerCore

/// Stages the exact three reviewed files for an explicitly approved download.
/// Nothing is installed, executed or retained by this service.
public enum VoiceMarketStagedDownload {
    public enum Failure: Error, Equatable, Sendable {
        case approvalRequired, invalidHTTPResponse, cannotCreateFile, invalidModelPair
    }

    public struct Files: Sendable {
        public let model: URL
        public let configuration: URL
        public let modelCard: URL
    }

    /// URLs are valid only inside body. The private staging directory is
    /// removed on completion, cancellation or failure. The caller must
    /// separately implement installation and retain provenance.
    public static func withVerifiedFiles<T: Sendable>(
        manifest: VoiceMarketManifest, approved: Bool,
        body: @Sendable (Files) async throws -> T
    ) async throws -> T {
        try await withVerifiedFiles(manifest: manifest, approved: approved, progress: nil, body: body)
    }

    public static func withVerifiedFiles<T: Sendable>(
        manifest: VoiceMarketManifest, approved: Bool,
        progress: (@Sendable (VoiceMarketDownloadProgress) async -> Void)?,
        body: @Sendable (Files) async throws -> T
    ) async throws -> T {
        guard approved else { throw Failure.approvalRequired }
        try Task.checkCancellation()
        let fm = FileManager.default
        let root = fm.temporaryDirectory.appendingPathComponent("tihulu-market-" + UUID().uuidString, isDirectory: true)
        try fm.createDirectory(at: root, withIntermediateDirectories: false, attributes: [.posixPermissions: 0o700])
        defer { try? fm.removeItem(at: root) }

        let config = URLSessionConfiguration.ephemeral
        config.httpShouldSetCookies = false
        config.httpCookieStorage = nil
        config.urlCredentialStorage = nil
        config.urlCache = nil
        config.requestCachePolicy = .reloadIgnoringLocalCacheData
        config.timeoutIntervalForRequest = 30
        config.timeoutIntervalForResource = 300
        let session = URLSession(configuration: config, delegate: RedirectFence(), delegateQueue: nil)
        defer { session.invalidateAndCancel() }

        let total = manifest.model.byteCount + manifest.configuration.byteCount + manifest.modelCard.byteCount
        let model = try await download(manifest.model, in: root, session: session, phase: .model,
                                       offset: 0, total: total, progress: progress)
        let configuration = try await download(manifest.configuration, in: root, session: session, phase: .configuration,
                                               offset: manifest.model.byteCount, total: total, progress: progress)
        let card = try await download(manifest.modelCard, in: root, session: session, phase: .modelCard,
                                      offset: manifest.model.byteCount + manifest.configuration.byteCount, total: total, progress: progress)
        guard LocalVoiceModel.validPair(model) else { throw Failure.invalidModelPair }
        try Task.checkCancellation()
        if let value = VoiceMarketDownloadProgress(phase: .installing, receivedBytes: total, totalBytes: total) {
            await progress?(value)
        }
        try Task.checkCancellation()
        return try await body(Files(model: model, configuration: configuration, modelCard: card))
    }

    private static func download(_ asset: VoiceMarketManifest.Asset, in root: URL,
                                 session: URLSession, phase: VoiceMarketDownloadProgress.Phase,
                                 offset: Int, total: Int,
                                 progress: (@Sendable (VoiceMarketDownloadProgress) async -> Void)?) async throws -> URL {
        try Task.checkCancellation()
        if let value = VoiceMarketDownloadProgress(phase: phase, receivedBytes: offset, totalBytes: total) {
            await progress?(value)
        }
        try Task.checkCancellation()
        guard VoiceMarketTransferBudget.allowsURL(asset.url) else { throw VoiceMarketTransferBudget.Failure.unsafeURL }
        var request = URLRequest(url: asset.url)
        request.setValue("identity", forHTTPHeaderField: "Accept-Encoding")
        let (bytes, response) = try await session.bytes(for: request)
        guard let http = response as? HTTPURLResponse, let finalURL = http.url else { throw Failure.invalidHTTPResponse }
        var budget = VoiceMarketTransferBudget(asset: asset)
        try budget.admit(status: http.statusCode, length: http.expectedContentLength,
                         encoding: http.value(forHTTPHeaderField: "Content-Encoding"), finalURL: finalURL)
        let file = root.appendingPathComponent(asset.url.lastPathComponent)
        try await writeVerified(bytes, to: file, budget: budget, written: { count in
            if let value = VoiceMarketDownloadProgress(phase: phase, receivedBytes: offset + count, totalBytes: total) {
                await progress?(value)
            }
        })
        return file
    }

    /// Separated from networking so the real SHA-256, truncation and overflow
    /// paths can be exercised using synthetic byte streams without internet.
    static func writeVerified<S: AsyncSequence>(_ bytes: S, to file: URL,
                                                 budget initial: VoiceMarketTransferBudget,
                                                 written: (@Sendable (Int) async -> Void)? = nil) async throws where S.Element == UInt8 {
        var budget = initial
        let fm = FileManager.default
        try Task.checkCancellation()
        guard !fm.fileExists(atPath: file.path),
              fm.createFile(atPath: file.path, contents: nil, attributes: [.posixPermissions: 0o600]) else {
            throw Failure.cannotCreateFile
        }
        var verified = false
        defer { if !verified { try? fm.removeItem(at: file) } }
        let handle = try FileHandle(forWritingTo: file)
        defer { try? handle.close() }
        var hash = SHA256()
        var chunk = Data()
        chunk.reserveCapacity(64 * 1024)
        for try await byte in bytes {
            // Fence every byte before it can enter the write buffer.
            try budget.accept(bytes: 1)
            chunk.append(byte)
            if chunk.count == 64 * 1024 {
                try Task.checkCancellation()
                hash.update(data: chunk)
                try handle.write(contentsOf: chunk)
                chunk.removeAll(keepingCapacity: true)
                // Bounded update rate: at most once per MiB plus asset completion.
                if budget.received.isMultiple(of: 1024 * 1024) {
                    await written?(budget.received)
                }
            }
        }
        try Task.checkCancellation()
        if !chunk.isEmpty {
            hash.update(data: chunk)
            try handle.write(contentsOf: chunk)
        }
        let digest = hash.finalize().map { String(format: "%02x", Int($0)) }.joined()
        try budget.finish(sha256: digest)
        try handle.synchronize()
        try handle.close()
        try Task.checkCancellation()
        verified = true
        // A final count is published only after successful digest and disk checks.
        if !budget.received.isMultiple(of: 1024 * 1024) {
            await written?(budget.received)
        }
    }

    private final class RedirectFence: NSObject, URLSessionTaskDelegate, @unchecked Sendable {
        func urlSession(_ session: URLSession, task: URLSessionTask,
                        willPerformHTTPRedirection response: HTTPURLResponse,
                        newRequest request: URLRequest) async -> URLRequest? {
            guard let url = request.url, VoiceMarketTransferBudget.allowsURL(url),
                  request.httpMethod == "GET" else { return nil }
            var safe = request
            safe.setValue(nil, forHTTPHeaderField: "Authorization")
            safe.setValue(nil, forHTTPHeaderField: "Cookie")
            safe.setValue(nil, forHTTPHeaderField: "Proxy-Authorization")
            safe.setValue("identity", forHTTPHeaderField: "Accept-Encoding")
            return safe
        }
    }
}
#endif
