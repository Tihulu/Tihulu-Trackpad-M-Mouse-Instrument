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
@Test func packagedHandStudioOffersItsPlayerAndKeepsTheClassicRoute() async throws {
    let folder = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
    try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
    defer { try? FileManager.default.removeItem(at: folder) }
    let html = "<title>Hand Studio</title><link href=\"./style.css\"><script src=\"./player.mjs\"></script>"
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
#endif
