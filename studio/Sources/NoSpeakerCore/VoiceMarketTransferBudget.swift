import Foundation

/// Admission rules for one pinned asset. No networking or file writes here.
public struct VoiceMarketTransferBudget: Sendable {
    public enum Failure: Error, Equatable, Sendable {
        case invalidResponse, invalidLength, tooManyBytes, incomplete, digestMismatch, unsafeURL
    }

    public let asset: VoiceMarketManifest.Asset
    public private(set) var received = 0
    private var admitted = false

    public init(asset: VoiceMarketManifest.Asset) { self.asset = asset }

    /// Exact hosts only; no credentials, arbitrary ports or HTTP downgrade.
    /// Unknown CDN endpoints fail closed until explicitly reviewed.
    public static func allowsURL(_ url: URL) -> Bool {
        guard let c = URLComponents(url: url, resolvingAgainstBaseURL: false),
              c.scheme == "https", c.user == nil, c.password == nil,
              c.port == nil || c.port == 443, c.fragment == nil,
              let host = c.host?.lowercased() else { return false }
        return ["huggingface.co", "cdn-lfs.huggingface.co", "cdn-lfs.hf.co",
                "cdn-lfs-us-1.huggingface.co", "cdn-lfs-eu-1.huggingface.co",
                "cas-bridge.xethub.hf.co"].contains(host)
    }

    public mutating func admit(status: Int, length: Int64, encoding: String?, finalURL: URL) throws {
        guard !admitted, status == 200 else { throw Failure.invalidResponse }
        guard Self.allowsURL(finalURL) else { throw Failure.unsafeURL }
        guard encoding == nil || encoding?.lowercased() == "identity" else { throw Failure.invalidResponse }
        guard length == -1 || length == Int64(asset.byteCount) else { throw Failure.invalidLength }
        admitted = true
    }

    /// Call before writing each chunk; use subtraction to avoid integer overflow.
    public mutating func accept(bytes: Int) throws {
        guard admitted else { throw Failure.invalidResponse }
        guard bytes >= 0, bytes <= asset.byteCount - received else { throw Failure.tooManyBytes }
        received += bytes
    }

    public func finish(sha256: String) throws {
        guard admitted, received == asset.byteCount else { throw Failure.incomplete }
        guard sha256 == asset.sha256 else { throw Failure.digestMismatch }
    }
}
