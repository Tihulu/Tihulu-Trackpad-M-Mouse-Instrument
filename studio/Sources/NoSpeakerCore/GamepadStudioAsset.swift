/// Static resources from the bundled Gamepad Studio release. Only the macOS
/// standalone listener opts into this route. Cache tags are exact release inputs.
public enum GamepadStudioAsset: String, CaseIterable, Sendable {
    case index = "index.html", style = "styles.css", app = "app.js", favicon = "favicon.svg"
    case calibrationCSS = "calibration.css", calibration = "calibration.js", backup = "calibration-backup.js"
    case audio = "audio.js", core = "core.js", polling = "gamepad-polling.js", inputMap = "input-map.js"
    case profiles = "device-profiles.js", controllerMap = "controller-map.js", controllerView = "controller-view.js"
    case labels = "instrument-labels.js", liveStyle = "live-window.css", live = "live-window.js"
    case logicJam = "logic-jam.js", midi = "midi.js", pads = "pad-behavior.js", performance = "performance.js"
    case player = "player-display.js", sequence = "sequencer.js", sequenceSettings = "sequence-settings.js"
    case worldBank = "world-bank.js", tunedMIDI = "tuned-midi.js", melodyMIDI = "melody-midi.js"
    case performanceLoop = "performance-loop.mjs"
    case accompaniment = "gamepad-accompaniment.js", drumPattern = "drum-pattern.mjs", timers = "performance-timers.mjs"
    case songPresets = "song-presets.js", drumKits = "drum-kits.js", rumble = "rumble.mjs"
    case license = "LICENSE.txt"

    public init?(requestPath: String) {
        let prefix = "/gamepad-studio/"
        guard requestPath.hasPrefix(prefix) else { return nil }
        let relative = requestPath.dropFirst(prefix.count)
        if relative.isEmpty { self = .index; return }
        let parts = relative.split(separator: "?", maxSplits: 1, omittingEmptySubsequences: false)
        guard let name = parts.first, let file = Self(rawValue: String(name)) else { return nil }
        if parts.count == 2 {
            let tag = parts[1]
            if tag == "v=song-tempos-1" {
                guard file == .app || file == .songPresets else { return nil }
                self = file
                return
            }
            if tag == "v=drum-kits-1" {
                guard [.app, .style, .performance, .core, .audio, .labels, .drumPattern, .accompaniment, .songPresets].contains(file) else { return nil }
                self = file
                return
            }
            if tag == "v=xbox-tuning-1" {
                guard [.core, .performance, .midi, .logicJam, .worldBank, .tunedMIDI, .songPresets].contains(file) else { return nil }
                self = file
                return
            }
            switch file {
            case .app where tag == "v=performance-language-1":
                break
            case .app, .style:
                guard ["v=world-1", "v=seq-1", "v=song-presets-1", "v=song-banks-2"].contains(parts[1]) else { return nil }
            case .songPresets, .worldBank:
                guard parts[1] == "v=song-banks-2" else { return nil }
            case .audio, .core, .performance:
                guard parts[1] == "v=world-1" || parts[1] == "v=seq-1" else { return nil }
            case .midi, .sequence:
                guard parts[1] == "v=world-1" else { return nil }
            case .pads, .player:
                guard parts[1] == "v=seq-1" else { return nil }
            case .controllerMap, .controllerView:
                guard parts[1] == "v=map-3" else { return nil }
            default: return nil
            }
        }
        self = file
    }

    public var contentType: String {
        switch self {
        case .index: return "text/html; charset=utf-8"
        case .style, .liveStyle, .calibrationCSS: return "text/css; charset=utf-8"
        case .favicon: return "image/svg+xml"
        case .license: return "text/plain; charset=utf-8"
        default: return "text/javascript; charset=utf-8"
        }
    }
}
