import Testing
@testable import NoSpeakerCore

@Test func marketProgressSeparatesBytesFromInstallationPhase() {
    #expect(VoiceMarketDownloadProgress(phase: .model, receivedBytes: 0, totalBytes: 100)?.receivedBytes == 0)
    #expect(VoiceMarketDownloadProgress(phase: .configuration, receivedBytes: 90, totalBytes: 100)?.phase == .configuration)
    #expect(VoiceMarketDownloadProgress(phase: .installing, receivedBytes: 99, totalBytes: 100) == nil)
    #expect(VoiceMarketDownloadProgress(phase: .installing, receivedBytes: 100, totalBytes: 100)?.phase == .installing)
    #expect(VoiceMarketDownloadProgress(phase: .model, receivedBytes: -1, totalBytes: 100) == nil)
    #expect(VoiceMarketDownloadProgress(phase: .model, receivedBytes: 101, totalBytes: 100) == nil)
    #expect(VoiceMarketDownloadProgress(phase: .model, receivedBytes: 0, totalBytes: 0) == nil)
}
