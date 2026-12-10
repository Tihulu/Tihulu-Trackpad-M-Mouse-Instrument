import Foundation

/// Local copies of the Pocket and Scale Piano editors. The shared song modules
/// are also available to Hand Studio on its paired listener.
public struct PublishedStudioAsset: Equatable, Sendable {
    public let path: String
    private static let paths: Set<String> = [
        "mobile-studio/LICENSE.txt",
        "mobile-studio/air-mapping.js",
        "mobile-studio/app.js",
        "mobile-studio/audio.js",
        "mobile-studio/bluetooth-midi.mjs",
        "mobile-studio/daw-pairing.js",
        "mobile-studio/drum-engine.js",
        "mobile-studio/drum-kits.js",
        "mobile-studio/drum-pattern.mjs",
        "mobile-studio/fonts/barlow-OFL.txt",
        "mobile-studio/fonts/barlow-condensed.ttf",
        "mobile-studio/fonts/dm-sans-OFL.txt",
        "mobile-studio/fonts/dm-sans.ttf",
        "mobile-studio/icons.js",
        "mobile-studio/index.html",
        "mobile-studio/instrument-profiles.js",
        "mobile-studio/language.js",
        "mobile-studio/mark.svg",
        "mobile-studio/midi-panel.js",
        "mobile-studio/midi-panel.css",
        "mobile-studio/panel-template.js",
        "mobile-studio/panel-presets.js",
        "mobile-studio/note-range.js",
        "mobile-studio/midi.js",
        "mobile-studio/mixer.js",
        "mobile-studio/music.js",
        "mobile-studio/pad-bank.js",
        "mobile-studio/pad-editor.js",
        "mobile-studio/pad-library.js",
        "mobile-studio/pad-presets.js",
        "mobile-studio/pad-sounds.js",
        "mobile-studio/native-panel.html",
        "mobile-studio/native-panel.js",
        "mobile-studio/paired-panel.html",
        "mobile-studio/paired-panel.js",
        "mobile-studio/panel-controls.js",
        "mobile-studio/pairing-auto.js",
        "mobile-studio/pairing-internet.js",
        "mobile-studio/pairing-panel.js",
        "mobile-studio/pairing-qr.js",
        "mobile-studio/peer.js",
        "mobile-studio/peer-sound.js",
        "mobile-studio/performance-loop.mjs",
        "mobile-studio/performance-timers.mjs",
        "mobile-studio/receiver.js",
        "mobile-studio/scale-sounds.js",
        "mobile-studio/sensors.js",
        "mobile-studio/sequencer.js",
        "mobile-studio/song-sets.css",
        "mobile-studio/song-sets.mjs",
        "mobile-studio/song-order.mjs",
        "mobile-studio/style.css",
        "mobile-studio/tabletop.js",
        "mobile-studio/trackpad.css",
        "mobile-studio/trackpad.js",
        "mobile-studio/tuned-midi.js",
        "mobile-studio/vendor/fflate-0.8.2.mjs",
        "mobile-studio/vendor/qrcode-2.0.4.mjs",
        "mobile-studio/vendor/jsqr-1.4.0.mjs",
        "mobile-studio/vendor/fflate-LICENSE.txt",
        "mobile-studio/vendor/qrcode-LICENSE.txt",
        "mobile-studio/vendor/jsqr-LICENSE.txt",
        "mobile-studio/vendor/README.md",
        "scale-piano/app.js",
        "scale-piano/engine.js",
        "scale-piano/index.html",
        "scale-piano/samples/CREDITS.md",
        "scale-piano/samples/kanun-53.flac",
        "scale-piano/samples/kanun-55.flac",
        "scale-piano/samples/kanun-57.flac",
        "scale-piano/samples/kanun-59.flac",
        "scale-piano/samples/kanun-61.flac",
        "scale-piano/samples/kanun-63.flac",
        "scale-piano/samples/kanun-65.flac",
        "scale-piano/samples/kanun-67.flac",
        "scale-piano/samples/kanun-69.flac",
        "scale-piano/samples/kanun-71.flac",
        "scale-piano/samples/kanun-73.flac",
        "scale-piano/samples/kanun-75.flac",
        "scale-piano/samples/kanun-77.flac",
        "scale-piano/samples/kanun-79.flac",
        "scale-piano/samples/kanun-81.flac",
        "scale-piano/samples/kanun-83.flac",
        "scale-piano/samples/kanun-85.flac",
        "scale-piano/samples/kanun-87.flac",
        "scale-piano/samples.js",
        "scale-piano/studio.css",
        "scale-piano/tuning.js",
        "shared/pitch-check.js",
        "shared/performance-embed.js",
        "shared/song-import.mjs",
        "shared/song-import-core.mjs",
        "shared/song-import.css",
        "shared/song-search.mjs",
        "camera/source.json",
        "camera/standalone-tracker.8201c61bc5e86b90c6dc9c0478dc6e6a930eea49.mjs",
    ]

    public init?(requestPath: String) {
        guard requestPath.hasPrefix("/") else { return nil }
        let fields = requestPath.dropFirst().split(separator: "?", maxSplits: 1, omittingEmptySubsequences: false)
        guard let name = fields.first, Self.paths.contains(String(name)) else { return nil }
        if fields.count == 2 {
            let version = fields[1]
            guard version.hasPrefix("v="), version.count == 18,
                  version.dropFirst(2).allSatisfy({ "0123456789abcdef".contains($0) }) else { return nil }
        }
        path = String(name)
    }

    public var resource: String {
        path.hasPrefix("camera/") ? "published-studio-camera/" + String(path.dropFirst(7)) : path
    }

    public var isSharedSongAsset: Bool { path.hasPrefix("shared/song-") }

    public var contentType: String {
        switch (resource as NSString).pathExtension {
        case "html": "text/html; charset=utf-8"
        case "js", "mjs": "text/javascript; charset=utf-8"
        case "json": "application/json"
        case "css": "text/css; charset=utf-8"
        case "svg": "image/svg+xml"
        case "ttf": "font/ttf"
        case "flac": "audio/flac"
        default: "text/plain; charset=utf-8"
        }
    }
}
