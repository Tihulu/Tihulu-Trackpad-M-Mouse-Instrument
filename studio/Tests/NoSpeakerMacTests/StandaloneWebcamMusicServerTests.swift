#if os(macOS)
import Foundation
import Testing
@testable import NoSpeakerMac

@Test func standaloneWebcamServesOnlyItsPlayerAndScriptOnNumericLoopback() async throws {
    let server = RemoteLoopbackPageServer()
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
#endif
