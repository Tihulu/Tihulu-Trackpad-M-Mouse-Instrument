import Foundation
import Testing
@testable import NoSpeakerCore

private func pageRequest(_ text: String) -> RemotePageRequest {
    RemotePageRequest.parse(Data(text.utf8), authority: "127.0.0.1:9444")
}
@Test func remotePageOnlyServesFixedGetAssets() {
    #expect(pageRequest("GET / HTTP/1.1\r\nHost: 127.0.0.1:9444\r\n\r\n") == .page)
    #expect(pageRequest("GET /control.js HTTP/1.1\r\nhost: 127.0.0.1:9444\r\n\r\n") == .script)
    #expect(pageRequest("GET /?token=secret HTTP/1.1\r\nHost: 127.0.0.1:9444\r\n\r\n") == .rejected)
    #expect(pageRequest("POST / HTTP/1.1\r\nHost: 127.0.0.1:9444\r\n\r\n") == .rejected)
}
@Test func remotePageRejectsWrongHostAndRequestBodies() {
    #expect(pageRequest("GET / HTTP/1.1\r\nHost: example.test\r\n\r\n") == .rejected)
    #expect(pageRequest("GET / HTTP/1.1\r\nHost: 127.0.0.1:9444\r\nHost: 127.0.0.1:9444\r\n\r\n") == .rejected)
    #expect(pageRequest("GET / HTTP/1.1\r\nHost: 127.0.0.1:9444\r\nTransfer-Encoding: chunked\r\n\r\n") == .rejected)
    #expect(pageRequest("GET / HTTP/1.1\r\nHost: 127.0.0.1:9444\r\n\r\nmore") == .rejected)
}
@Test func remotePageBoundsIncompleteRequests() {
    #expect(pageRequest("GET / HTTP/1.1\r\nHost: 127.0.0.1:9444") == .incomplete)
    #expect(RemotePageRequest.parse(Data(repeating: 65, count: 8192), authority: "127.0.0.1:9444") == .rejected)
}


@Test func handStudioUsesOnlyItsDeclaredAssetsAndExistingHostBoundary() {
    let authority = "192.168.4.12:9444"
    func request(_ path: String, host: String = "192.168.4.12:9444") -> RemotePageRequest {
        .parse(Data("GET \(path) HTTP/1.1\r\nHost: \(host)\r\n\r\n".utf8), authority: authority)
    }
    #expect(request("/classic") == .classic)
    for file in HandStudioAsset.allCases {
        #expect(request("/gesture/" + file.rawValue) == .gesture(file))
        #expect(request("/gesture/" + file.rawValue, host: "example.test") == .rejected)
    }
    for path in ["/gesture/unknown.js", "/gesture/index.html?profile=abc", "/gesture/../index.html",
                 "/gesture/%2e%2e/index.html", "/gesture//style.css", "/gesture/vendor/",
                 "/gesture/README.md", "/gesture/SONG_DATA_LICENSE.md?raw=1",
                 "/SONG_DATA_LICENSE.md", "/gesture/../SONG_DATA_LICENSE.md"] {
        #expect(request(path) == .rejected)
    }
    #expect(HandStudioAsset.songDataLicense.contentType == "text/plain; charset=utf-8")
    #expect(HandStudioAsset.songLibrary.contentType == "text/javascript; charset=utf-8")
}

@Test func gamepadAndSharedCatalogAssetsUseTheirDeclaredRoutesAndKnownReleaseTags() {
    let host = "127.0.0.1:49152"
    func request(_ path: String, standalone: Bool) -> RemotePageRequest {
        .parse(Data("GET \(path) HTTP/1.1\r\nHost: \(host)\r\n\r\n".utf8),
               authority: host, gamepadStudio: standalone)
    }
    for file in GamepadStudioAsset.allCases {
        let path = "/gamepad-studio/" + file.rawValue
        #expect(request(path, standalone: true) == .gamepad(file))
        #expect(request(path, standalone: false) == .rejected)
    }
    #expect(request("/shared/world-scales.js", standalone: true) == .studioWorldScales)
    #expect(request("/camera/scale-catalog.mjs", standalone: true) == .gesture(.scaleCatalog))
    #expect(request("/camera/song-repertoire.mjs", standalone: true) == .gesture(.songRepertoire))
    for file in [GamepadStudioAsset.app, .songPresets] {
        #expect(request("/gamepad-studio/" + file.rawValue + "?v=song-tempos-1", standalone: true) == .gamepad(file))
    }
    #expect(request("/gamepad-studio/rumble.mjs", standalone: true) == .gamepad(.rumble))
    #expect(request("/gamepad-studio/rumble.mjs", standalone: false) == .rejected)
    #expect(request("/camera/song-repertoire.mjs?v=song-tempos-1", standalone: true) == .gesture(.songRepertoire))
    #expect(request("/camera/song-repertoire.mjs?v=song-tempos-1", standalone: false) == .gesture(.songRepertoire))
    #expect(request("/gamepad-studio/styles.css?v=song-tempos-1", standalone: true) == .rejected)
    #expect(request("/gamepad-studio/app.js?v=song-presets-1", standalone: true) == .gamepad(.app))
    for path in ["/shared/world-scales.js", "/camera/scale-catalog.mjs", "/camera/song-repertoire.mjs"] {
        #expect(request(path, standalone: false) == request(path, standalone: true))
        #expect(request(path + "?other=1", standalone: true) == .rejected)
    }
    #expect(request("/gamepad-studio/", standalone: true) == .gamepad(.index))
    #expect(request("/gamepad-studio/app.js?v=seq-1", standalone: true) == .gamepad(.app))
    for file in [GamepadStudioAsset.app, .style, .worldBank, .songPresets] {
        #expect(request("/gamepad-studio/" + file.rawValue + "?v=song-banks-2", standalone: true) == .gamepad(file))
    }
    for file in [GamepadStudioAsset.app, .style, .performance, .core, .audio, .labels, .drumPattern, .accompaniment, .songPresets] {
        #expect(request("/gamepad-studio/" + file.rawValue + "?v=drum-kits-1", standalone: true) == .gamepad(file))
    }
    #expect(request("/gamepad-studio/drum-kits.js", standalone: true) == .gamepad(.drumKits))
    #expect(request("/gamepad-studio/app.js?v=performance-language-1", standalone: true) == .gamepad(.app))
    let xboxRelease: [GamepadStudioAsset] = [.core, .performance, .midi, .logicJam, .worldBank, .tunedMIDI, .songPresets]
    for file in xboxRelease {
        #expect(request("/gamepad-studio/" + file.rawValue + "?v=xbox-tuning-1", standalone: true) == .gamepad(file))
    }
    let worldRelease: [GamepadStudioAsset] = [.app, .style, .core, .audio, .performance, .midi, .sequence]
    for file in worldRelease {
        #expect(request("/gamepad-studio/" + file.rawValue + "?v=world-1", standalone: true) == .gamepad(file))
    }
    #expect(request("/gamepad-studio/world-bank.js?v=world-1", standalone: true) == .rejected)
    #expect(request("/gamepad-studio/controller-view.js?v=map-3", standalone: true) == .gamepad(.controllerView))
    for path in ["../control.js", "%2e%2e/control.js", "/app.js", "app.js?",
                 "app.js?v=seq-1&extra", "LICENSE.txt?v=seq-1", "file.js"] {
        #expect(request("/gamepad-studio/" + path, standalone: true) == .rejected)
    }
}

@Test func packagedStudioAssetsStayOnTheStandaloneLoopbackListener() throws {
    let authority = "127.0.0.1:42500"
    func request(_ path: String, standalone: Bool) -> RemotePageRequest {
        RemotePageRequest.parse(Data("GET \(path) HTTP/1.1\r\nHost: \(authority)\r\n\r\n".utf8),
                                authority: authority, gamepadStudio: standalone)
    }
    for path in ["/mobile-studio/index.html", "/mobile-studio/app.js?v=e947f0a2fb2554c9",
                 "/mobile-studio/instrument-profiles.js", "/mobile-studio/paired-panel.html", "/mobile-studio/paired-panel.js",
                 "/mobile-studio/midi-panel.js", "/mobile-studio/panel-controls.js",
                 "/mobile-studio/bluetooth-midi.mjs", "/mobile-studio/daw-pairing.js",
                 "/mobile-studio/pairing-auto.js", "/mobile-studio/pairing-panel.js", "/mobile-studio/pairing-qr.js",
                 "/mobile-studio/pairing-internet.js", "/mobile-studio/peer-sound.js",
                 "/mobile-studio/vendor/fflate-0.8.2.mjs", "/mobile-studio/vendor/qrcode-2.0.4.mjs",
                 "/mobile-studio/vendor/jsqr-1.4.0.mjs", "/mobile-studio/vendor/fflate-LICENSE.txt",
                 "/mobile-studio/vendor/qrcode-LICENSE.txt", "/mobile-studio/vendor/jsqr-LICENSE.txt",
                 "/mobile-studio/vendor/README.md",
                 "/scale-piano/index.html", "/scale-piano/samples/kanun-53.flac", "/shared/pitch-check.js", "/camera/source.json"] {
        let asset = try #require(PublishedStudioAsset(requestPath: path))
        #expect(request(path, standalone: true) == .published(asset))
        #expect(request(path, standalone: false) == .rejected)
    }
    for path in ["/mobile-studio/../scale-piano/index.html", "/mobile-studio/private-key", "/camera/source.json?path=123",
                 "/scale-piano/extra.js", "/mobile-studio/app.js?v=."] {
        #expect(request(path, standalone: true) == .rejected)
    }
}

@Test func handStudioSharesFixedSongAssetsOnBothLocalAndPairedRoutes() throws {
    let authority = "192.168.4.12:9444"
    for path in ["/shared/song-import.mjs", "/shared/song-import-core.mjs",
                 "/shared/song-import.css", "/shared/song-search.mjs"] {
        let asset = try #require(PublishedStudioAsset(requestPath: path))
        #expect(asset.isSharedSongAsset)
        for standalone in [false, true] {
            let request = Data("GET \(path) HTTP/1.1\r\nHost: \(authority)\r\n\r\n".utf8)
            #expect(RemotePageRequest.parse(request, authority: authority, gamepadStudio: standalone) == .published(asset))
            #expect(RemotePageRequest.parse(request, authority: "other:9444", gamepadStudio: standalone) == .rejected)
        }
    }
    for path in ["/shared/song-import.mjs?proxy=1", "/shared/../song-import.mjs", "/shared/song-private.mjs"] {
        #expect(PublishedStudioAsset(requestPath: path) == nil)
    }
}
