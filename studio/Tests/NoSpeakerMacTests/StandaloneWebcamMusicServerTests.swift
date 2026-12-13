#if os(macOS)
import Foundation
import Testing
import NoSpeakerCore
@testable import NoSpeakerMac

@Test func standaloneWebcamServesOnlyItsPlayerAndScriptOnNumericLoopback() async throws {
    let server = RemoteLoopbackPageServer(handStudioDirectory: nil)
    defer { server.stop() }
    let url = try await server.startStandalone()
    #expect(url.scheme == "http")
    #expect(url.host == "127.0.0.1")
    #expect((url.port ?? 0) > 0)
    let reopened = try await server.startStandalone()
    #expect(reopened == url)

    let config = URLSessionConfiguration.ephemeral
    config.connectionProxyDictionary = [:]
    config.timeoutIntervalForRequest = 5
    let session = URLSession(configuration: config)
    defer { session.invalidateAndCancel() }

    let (pageData, pageResponse) = try await session.data(from: url)
    let response = try #require(pageResponse as? HTTPURLResponse)
    #expect(response.statusCode == 200)
    #expect(response.mimeType == "text/html")
    #expect(response.value(forHTTPHeaderField: "Permissions-Policy")?.contains("camera=(self)") == true)
    let policy = try #require(response.value(forHTTPHeaderField: "Content-Security-Policy"))
    #expect(policy.contains("connect-src 'none'"))
    #expect(policy.contains("script-src 'self'"))
    let page = String(decoding: pageData, as: UTF8.self)
    #expect(page.contains("<body class=\"localWebcam\">"))
    #expect(page.contains("<script src=\"/control.js\" defer></script>"))

    let (jsData, jsResponse) = try await session.data(from: url.appendingPathComponent("control.js"))
    #expect((jsResponse as? HTTPURLResponse)?.statusCode == 200)
    #expect(jsResponse.mimeType == "text/javascript")
    let js = String(decoding: jsData, as: UTF8.self)
    #expect(js.contains("const standaloneWebcam = \"yes\" === \"yes\""))
    #expect(!js.contains("__WEBCAM_STANDALONE__"))

    await #expect(throws: URLError.self) {
        _ = try await session.data(from: url.appendingPathComponent("Webcam-Music.html"))
    }
}
@Test func onlyFullPocketEditorCanExchangeAnEncryptedPairingReply() async throws {
    let folder = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
    defer { try? FileManager.default.removeItem(at: folder) }
    let editor = "mobile-studio/index.html"
    let files = [editor, "mobile-studio/paired-panel.html", "mobile-studio/pairing-auto.js",
                 "mobile-studio/pairing-internet.js", "mobile-studio/peer-sound.js", "scale-piano/index.html"]
    for name in files {
        let file = folder.appendingPathComponent(name)
        try FileManager.default.createDirectory(at: file.deletingLastPathComponent(), withIntermediateDirectories: true)
        try Data(name.utf8).write(to: file)
    }
    let server = RemoteLoopbackPageServer(handStudioDirectory: nil, publishedDirectory: folder)
    defer { server.stop() }
    let root = try await server.startStandalone()
    let config = URLSessionConfiguration.ephemeral
    config.connectionProxyDictionary = [:]
    config.timeoutIntervalForRequest = 5
    let session = URLSession(configuration: config)
    defer { session.invalidateAndCancel() }
    for name in files + ["control.js"] {
        let (_, reply) = try await session.data(from: root.appendingPathComponent(name))
        let response = try #require(reply as? HTTPURLResponse)
        #expect(response.statusCode == 200)
        let policy = try #require(response.value(forHTTPHeaderField: "Content-Security-Policy"))
        if name == editor {
            let connect = try #require(policy.components(separatedBy: "; ").first { $0.hasPrefix("connect-src ") })
            #expect(connect.hasSuffix(" wss://ntfy.sh https://ntfy.sh wss://broker.emqx.io:8084/mqtt"))
            #expect(policy.contains("img-src 'self' data: blob:;"))
            #expect(response.value(forHTTPHeaderField: "Permissions-Policy")?.contains("camera=(self)") == true)
        } else {
            #expect(!policy.contains("ntfy.sh"))
            #expect(!policy.contains("broker.emqx.io"))
            #expect(!policy.contains("img-src 'self' data: blob:;"))
        }
        if name.hasSuffix(".js") { #expect(response.mimeType == "text/javascript") }
    }
}

@Test func packagedHandStudioOffersItsPlayerAndKeepsTheClassicRoute() async throws {
    let folder = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
    try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
    defer { try? FileManager.default.removeItem(at: folder) }
    let html = "<title>Hand Studio</title><link href=\"./style.css\"><script src=\"./player.mjs\"></script>" +
        "<a href=\"./SONG_DATA_LICENSE.md\">Score credits</a>"
    for asset in HandStudioAsset.allCases {
        let file = folder.appendingPathComponent(asset.rawValue)
        try FileManager.default.createDirectory(at: file.deletingLastPathComponent(), withIntermediateDirectories: true)
        try Data((asset == .index ? html : asset.rawValue).utf8).write(to: file)
    }
    let server = RemoteLoopbackPageServer(handStudioDirectory: folder)
    defer { server.stop() }
    let root = try await server.startStandalone()
    let session = URLSession(configuration: .ephemeral)
    defer { session.invalidateAndCancel() }
    let (entryData, response) = try await session.data(from: root)
    let entry = String(decoding: entryData, as: UTF8.self)
    #expect(entry.contains("href=\"/gesture/style.css\""))
    #expect(entry.contains("src=\"/gesture/player.mjs\""))
    #expect(entry.contains("href=\"/gesture/SONG_DATA_LICENSE.md\""))
    let policy = (response as? HTTPURLResponse)?.value(forHTTPHeaderField: "Content-Security-Policy") ?? ""
    #expect(policy.contains("connect-src 'self'"))
    #expect(policy.contains("'wasm-unsafe-eval'"))
    #expect(policy.contains("worker-src 'self'"))
    let classic = try await session.data(from: root.appendingPathComponent("classic")).0
    #expect(String(decoding: classic, as: UTF8.self).contains("localWebcam"))
    for asset in HandStudioAsset.allCases {
        let url = root.appendingPathComponent("gesture/" + asset.rawValue)
        let (data, response) = try await session.data(from: url)
        let type = (response as? HTTPURLResponse)?.value(forHTTPHeaderField: "Content-Type")
        #expect(type == asset.contentType)
        #expect(String(decoding: data, as: UTF8.self) == (asset == .index ? html : asset.rawValue))
    }
}

@Test func cameraBundleWithoutTheOptionalDrumFilesKeepsItsCameraPlayer() async throws {
    let folder = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
    try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
    defer { try? FileManager.default.removeItem(at: folder) }
    let cameraHTML = "<title>Hand Studio</title><link href=\"./style.css\"><script src=\"./player.mjs\"></script>"
    let drumLink = "<a href=\"/gesture/drums.html\">Drum Pads &amp; Air Drums</a>"
    for asset in HandStudioAsset.allCases where !asset.isDrumAsset && !asset.isSongAsset &&
        ![HandStudioAsset.chordNoteEditor, .freeAssignments, .freePitches].contains(asset) {
        let file = folder.appendingPathComponent(asset.rawValue)
        try FileManager.default.createDirectory(at: file.deletingLastPathComponent(), withIntermediateDirectories: true)
        try Data((asset == .index ? cameraHTML + drumLink : asset.rawValue).utf8).write(to: file)
    }
    // A partially copied drum addition must not expose a broken drum player.
    try Data("<title>Drum Pads</title>".utf8).write(to: folder.appendingPathComponent(HandStudioAsset.drumsPage.rawValue))
    let server = RemoteLoopbackPageServer(handStudioDirectory: folder)
    defer { server.stop() }
    let root = try await server.startStandalone()
    let config = URLSessionConfiguration.ephemeral
    config.connectionProxyDictionary = [:]
    config.timeoutIntervalForRequest = 5
    let session = URLSession(configuration: config)
    defer { session.invalidateAndCancel() }
    let entry = String(decoding: try await session.data(from: root).0, as: UTF8.self)
    #expect(entry.contains("<title>Hand Studio</title>"))
    #expect(entry.contains("src=\"/gesture/player.mjs\""))
    #expect(!entry.contains("/gesture/drums.html"))
    let module = try await session.data(from: root.appendingPathComponent("gesture/player.mjs")).0
    #expect(String(decoding: module, as: UTF8.self) == HandStudioAsset.player.rawValue)
    await #expect(throws: URLError.self) {
        _ = try await session.data(from: root.appendingPathComponent("gesture/drums.html"))
    }
}

@Test(arguments: [false, true], [HandStudioAsset.penTracker, .penShaftVision, .penColorShafts])
func penKitIsOptionalForSongPlaybackAndRequiredForItsOwnDrumPage(importsMissingAsset: Bool, missing: HandStudioAsset) async throws {
    let folder = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
    try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
    defer { try? FileManager.default.removeItem(at: folder) }
    let link = "<a href=\"/gesture/drums.html\">Drum pads &amp; two-pen camera kit</a>"
    for asset in HandStudioAsset.allCases where asset != missing {
        let file = folder.appendingPathComponent(asset.rawValue)
        try FileManager.default.createDirectory(at: file.deletingLastPathComponent(), withIntermediateDirectories: true)
        var text = asset.rawValue
        if asset == .index { text = "<title>Hand Studio</title>" + link }
        if asset == .player { text = "import './song-workspace.mjs'" }
        if asset == .drumPlayer && (importsMissingAsset || missing != .penTracker) {
            text = "import './pen-camera.mjs'"
        }
        if asset == .penTracker && importsMissingAsset { text = "import './pen-shaft-vision.mjs'" }
        try Data(text.utf8).write(to: file)
    }
    let server = RemoteLoopbackPageServer(handStudioDirectory: folder)
    defer { server.stop() }
    let url = try await server.startStandalone()
    let config = URLSessionConfiguration.ephemeral
    config.connectionProxyDictionary = [:]
    config.timeoutIntervalForRequest = 5
    let session = URLSession(configuration: config)
    defer { session.invalidateAndCancel() }
    let root = String(decoding: try await session.data(from: url).0, as: UTF8.self)
    #expect(root.contains("<title>Hand Studio</title>"))
    #expect(root.contains(link) == !importsMissingAsset)
    let synth = try await session.data(from: url.appendingPathComponent("gesture/drums.mjs")).0
    #expect(String(decoding: synth, as: UTF8.self) == HandStudioAsset.drums.rawValue)
    let drums = url.appendingPathComponent("gesture/drums.html")
    if importsMissingAsset {
        await #expect(throws: URLError.self) { _ = try await session.data(from: drums) }
    } else {
        let data = try await session.data(from: drums).0
        #expect(String(decoding: data, as: UTF8.self) == HandStudioAsset.drumsPage.rawValue)
    }
}

@Test(arguments: [HandStudioAsset.songDataLicense, .songLibrary, .drums, .chordNoteEditor, .freeAssignments, .freePitches])
func songCameraBundleRequiresItsDataCreditAndImportedModules(missing: HandStudioAsset) async throws {
    let folder = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
    try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
    defer { try? FileManager.default.removeItem(at: folder) }
    for asset in HandStudioAsset.allCases where asset != missing {
        let file = folder.appendingPathComponent(asset.rawValue)
        try FileManager.default.createDirectory(at: file.deletingLastPathComponent(), withIntermediateDirectories: true)
        let body = asset == .player ? "import './free-assign.mjs'; import {createSongWorkspace} from \"./song-workspace.mjs\";" : asset.rawValue
        try Data(body.utf8).write(to: file)
    }
    let server = RemoteLoopbackPageServer(handStudioDirectory: folder)
    defer { server.stop() }
    let root = try await server.startStandalone()
    let config = URLSessionConfiguration.ephemeral
    config.connectionProxyDictionary = [:]
    config.timeoutIntervalForRequest = 5
    let session = URLSession(configuration: config)
    defer { session.invalidateAndCancel() }
    let entry = String(decoding: try await session.data(from: root).0, as: UTF8.self)
    #expect(entry.contains("<body class=\"localWebcam\">"))
    #expect(!entry.contains("src=\"/gesture/player.mjs\""))
}
#endif
