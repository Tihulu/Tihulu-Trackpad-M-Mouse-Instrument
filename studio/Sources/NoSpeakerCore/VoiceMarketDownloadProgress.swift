import Foundation

/// Download byte counts are not installation success. The final verified
/// installation is reported separately by the installer return value.
public struct VoiceMarketDownloadProgress: Equatable, Sendable {
    public enum Phase: String, Sendable {
        case model, configuration, modelCard, installing
    }
    public let phase: Phase
    public let receivedBytes: Int
    public let totalBytes: Int

    public init?(phase: Phase, receivedBytes: Int, totalBytes: Int) {
        guard totalBytes > 0, receivedBytes >= 0, receivedBytes <= totalBytes,
              phase != .installing || receivedBytes == totalBytes else { return nil }
        self.phase = phase
        self.receivedBytes = receivedBytes
        self.totalBytes = totalBytes
    }
}
