import Foundation
import Testing
@testable import NoSpeakerCore

private struct Fixture: Codable, Equatable {
    var notes: [Int]
    var bpm: Double
}

@Test func workspaceArchiveRoundTrip() throws {
    let payload = Fixture(notes: [60, 64, 67], bpm: 120)
    let data = try WorkspaceArchive.encode(name: "Studio", payload: payload)
    let decoded = try WorkspaceArchive.decode(Fixture.self, from: data)
    #expect(decoded.name == "Studio")
    #expect(decoded.version == 1)
    #expect(decoded.payload == payload)
}

@Test func workspaceArchiveRejectsOversizeAndInvalidName() {
    #expect(throws: WorkspaceArchiveError.tooLarge) {
        try WorkspaceArchive.decode(Fixture.self, from: Data(repeating: 0, count: WorkspaceArchive.maximumBytes + 1))
    }
    #expect(throws: WorkspaceArchiveError.invalidName) {
        try WorkspaceArchive.encode(name: " ", payload: Fixture(notes: [], bpm: 120))
    }
}

@Test func workspaceArchiveRejectsUnknownVersionAndFormat() throws {
    let data = try WorkspaceArchive.encode(name: "Test", payload: Fixture(notes: [], bpm: 120))
    var object = try #require(JSONSerialization.jsonObject(with: data) as? [String: Any])
    object["version"] = 99
    let future = try JSONSerialization.data(withJSONObject: object)
    #expect(throws: WorkspaceArchiveError.unsupportedVersion) {
        try WorkspaceArchive.decode(Fixture.self, from: future)
    }
    object["version"] = 1
    object["format"] = "unrelated"
    let foreign = try JSONSerialization.data(withJSONObject: object)
    #expect(throws: WorkspaceArchiveError.unsupportedVersion) {
        try WorkspaceArchive.decode(Fixture.self, from: foreign)
    }
}


@Test func workspaceFileImportReadsCompleteBoundedFileAndRejectsOversize() throws {
    let dir=FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString,isDirectory:true)
    try FileManager.default.createDirectory(at:dir,withIntermediateDirectories:true)
    defer { try? FileManager.default.removeItem(at:dir) }
    let url=dir.appendingPathComponent("layout.json")
    for count in [0,1,65537,WorkspaceArchive.maximumBytes] {
        let bytes=Data(repeating:42,count:count)
        try bytes.write(to:url)
        #expect(try WorkspaceArchive.readFile(at:url)==bytes)
    }
    try Data(repeating:42,count:WorkspaceArchive.maximumBytes+1).write(to:url)
    #expect(throws:WorkspaceArchiveError.tooLarge) { try WorkspaceArchive.readFile(at:url) }
    #expect(throws:CocoaError.self) { try WorkspaceArchive.readFile(at:dir) }
    let remote=try #require(URL(string:"https://example.invalid/layout.json"))
    #expect(throws:CocoaError.self) { try WorkspaceArchive.readFile(at:remote) }
}

private struct TuningFixture: Codable, Equatable {
    var notes: [Int]
    var touchTuning: WorkspaceTouchTuning? = nil
}

@Test func workspaceTouchTuningRoundTripAndLegacyDefault() throws {
    var scale = CustomScale()
    scale.name = "Test intonation"
    scale.centOffsets = [2: -19, 4: 12]
    let custom = WorkspaceTouchTuning(customScale: scale)
    #expect(custom.isValid)
    let data = try WorkspaceArchive.encode(name: "Tuned", payload: TuningFixture(notes:[60],touchTuning:custom))
    let decoded = try WorkspaceArchive.decode(TuningFixture.self, from:data)
    #expect(decoded.payload.touchTuning == custom)
    let builtin = WorkspaceTouchTuning(customScale:nil)
    let plain = try WorkspaceArchive.encode(name:"Built-in",payload:TuningFixture(notes:[60],touchTuning:builtin))
    #expect(try WorkspaceArchive.decode(TuningFixture.self,from:plain).payload.touchTuning == builtin)
    let legacy = try WorkspaceArchive.encode(name:"Legacy",payload:Fixture(notes:[60],bpm:120))
    let old = try WorkspaceArchive.decode(TuningFixture.self,from:legacy)
    #expect(old.payload.touchTuning == nil)
    #expect(WorkspaceTouchTuning.resolved(old.payload.touchTuning) == builtin)
    scale.centOffsets = [2: 50]
    #expect(!WorkspaceTouchTuning(customScale:scale).isValid)
}
