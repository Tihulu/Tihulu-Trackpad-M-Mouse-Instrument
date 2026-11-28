import Foundation
import Testing
@testable import NoSpeakerCore

@Test(arguments: ["tr_TR", "en_US", "de_DE", "ja_JP", "cmn_CN"])
func piperLocationRoundTripsWithoutChangingLegacyIDs(locale: String) throws {
    let entry = try #require(PiperVoiceLocation(locale: locale, filename: "test.onnx"))
    #expect(PiperVoiceLocation(identifier: entry.identifier) == entry)
    #expect(entry.identifier == (locale == "tr_TR" ? "piper:test.onnx" : "piper:\(locale)/test.onnx"))
    #expect(PiperVoiceLocation.declaredLocale(filename: "\(locale)-test-medium.onnx") == locale)
}

@Test(arguments: ["piper:", "piper:../x.onnx", "piper:/x.onnx", "piper:tr_TR/x.onnx", "piper:EN_US/x.onnx", "piper:en_us/x.onnx", "piper:en_US/../x.onnx", "piper:en_US/.x.onnx", "piper:en_US/x\\y.onnx", "av:x.onnx"])
func piperLocationRejectsMalformedIDs(identifier: String) {
    #expect(PiperVoiceLocation(identifier: identifier) == nil)
}

@Test func piperLibraryDiscoversIndependentLocalesAndRejectsSymlinks() throws {
    let fm = FileManager.default
    let root = fm.temporaryDirectory.appendingPathComponent(UUID().uuidString)
    try fm.createDirectory(at: root, withIntermediateDirectories: false)
    defer { try? fm.removeItem(at: root) }
    let config = Data("{\"audio\":{\"sample_rate\":22050}}".utf8)
    for locale in ["tr_TR", "ja_JP", "en_US"] {
        let entry = try #require(PiperVoiceLocation(locale: locale, filename: "same.onnx"))
        try fm.createDirectory(at: entry.directory(in: root), withIntermediateDirectories: false)
        try Data([1]).write(to: entry.model(in: root))
        if locale != "en_US" { try config.write(to: URL(fileURLWithPath: entry.model(in: root).path + ".json")) }
    }
    try fm.createSymbolicLink(at: root.appendingPathComponent("de_DE"), withDestinationURL: root.appendingPathComponent("ja_JP"))
    let entries = PiperVoiceLocation.discover(in: root)
    #expect(entries.map(\.identifier) == ["piper:ja_JP/same.onnx", "piper:same.onnx"])
    let symlinkEntry = try #require(PiperVoiceLocation(locale: "de_DE", filename: "same.onnx"))
    #expect(!symlinkEntry.isAvailable(in: root))
    #expect(PiperVoiceLocation.declaredLocale(filename: "custom.onnx") == nil)
    try fm.removeItem(at: root.appendingPathComponent("ja_JP/same.onnx.json"))
    #expect(PiperVoiceLocation.discover(in: root).map(\.identifier) == ["piper:same.onnx"])
}
