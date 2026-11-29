#if os(macOS)
import Foundation
import Darwin
import Testing
import NoSpeakerCore
@testable import NoSpeakerMac

@Test func voiceMarketCatalogFileLoadsOnlyBoundedRegularFiles() throws {
    let fm = FileManager.default
    let root = fm.temporaryDirectory.appendingPathComponent(UUID().uuidString)
    try fm.createDirectory(at: root, withIntermediateDirectories: false)
    defer { try? fm.removeItem(at: root) }
    let good = root.appendingPathComponent("good.json")
    try Data("{\"schema\":1,\"entries\":[]}".utf8).write(to: good)
    #expect(try VoiceMarketCatalogFile.load(good).entries.isEmpty)
    let large = root.appendingPathComponent("large.json")
    try Data(repeating: 0, count: 1024 * 1024 + 1).write(to: large)
    #expect(throws: VoiceMarketCatalog.Failure.oversized) { try VoiceMarketCatalogFile.load(large) }
    #expect(throws: VoiceMarketCatalogFile.Failure.notRegular) { try VoiceMarketCatalogFile.load(root) }
    let link = root.appendingPathComponent("link.json")
    try fm.createSymbolicLink(at: link, withDestinationURL: good)
    #expect(throws: VoiceMarketCatalogFile.Failure.cannotOpen) { try VoiceMarketCatalogFile.load(link) }
    let fifo = root.appendingPathComponent("pipe.json")
    let created = fifo.withUnsafeFileSystemRepresentation { path in path.map { mkfifo($0, 0o600) } ?? -1 }
    try #require(created == 0)
    #expect(throws: VoiceMarketCatalogFile.Failure.notRegular) { try VoiceMarketCatalogFile.load(fifo) }
}
#endif
