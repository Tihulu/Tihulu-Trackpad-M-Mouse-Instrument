import Foundation

/// Fixed assets only. No file access, query parameters, uploads or redirects.
/// This parser handles one bounded HTTP/1.1 GET request per TLS connection.
public enum RemotePageRequest: Equatable, Sendable {
    case incomplete, page, classic, script, gesture(HandStudioAsset), gamepad(GamepadStudioAsset), studioWorldScales, published(PublishedStudioAsset), rejected
    public static let maximumBytes = 8192
    public static func parse(_ bytes: Data, authority: String, gamepadStudio: Bool = false) -> Self {
        guard bytes.count <= maximumBytes else { return .rejected }
        guard let end = bytes.range(of: Data([13,10,13,10])) else {
            return bytes.count == maximumBytes ? .rejected : .incomplete
        }
        guard end.upperBound == bytes.endIndex,
              let header = String(data: bytes[..<end.lowerBound], encoding: .ascii)
        else { return .rejected }
        let lines = header.components(separatedBy: "\r\n")
        guard let first = lines.first, lines.count <= 40 else { return .rejected }
        let asset: Self
        switch first {
        case "GET / HTTP/1.1": asset = .page
        case "GET /control.js HTTP/1.1": asset = .script
        case "GET /classic HTTP/1.1": asset = .classic
        default:
            let fields = first.components(separatedBy: " ")
            guard fields.count == 3, fields[0] == "GET", fields[2] == "HTTP/1.1" else { return .rejected }
            if fields[1].hasPrefix("/gesture/"),
               let file = HandStudioAsset(rawValue: String(fields[1].dropFirst("/gesture/".count))) {
                asset = .gesture(file)
            } else if fields[1] == "/shared/world-scales.js" {
                asset = .studioWorldScales
            } else if ["/camera/song-repertoire.mjs", "/camera/song-repertoire.mjs?v=song-tempos-1"].contains(fields[1]) {
                asset = .gesture(.songRepertoire)
            } else if fields[1] == "/camera/scale-catalog.mjs" {
                asset = .gesture(.scaleCatalog)
            } else if gamepadStudio, let file = GamepadStudioAsset(requestPath: fields[1]) {
                asset = .gamepad(file)
            } else if let file = PublishedStudioAsset(requestPath: fields[1]), gamepadStudio || file.isSharedSongAsset {
                asset = .published(file)
            } else { return .rejected }
        }
        var hosts: [String] = []
        for line in lines.dropFirst() {
            guard let colon = line.firstIndex(of: ":"), colon != line.startIndex,
                  !line.contains(where: { $0.isNewline || ($0.isWhitespace && $0 != " " && $0 != "\t") })
            else { return .rejected }
            let name = String(line[..<colon]).lowercased()
            let value = String(line[line.index(after: colon)...]).trimmingCharacters(in: .whitespaces)
            guard name.allSatisfy({ $0.isASCII && ($0.isLetter || $0.isNumber || $0 == "-") }) else { return .rejected }
            if name == "host" { hosts.append(value) }
            if ["content-length","transfer-encoding","upgrade","expect"].contains(name) { return .rejected }
        }
        return hosts == [authority] ? asset : .rejected
    }
}

/// The complete set of browser assets that may be read from the signed app bundle.
public enum HandStudioAsset: String, CaseIterable, Sendable {
    case index = "index.html"
    case style = "style.css"
    case player = "player.mjs"
    case tracker = "hand-tracker.mjs"
    case playerTracker = "standalone-tracker.mjs"
    case pairedWorker = "paired-hands-worker.js"
    case midiPanel = "midi-panel.js", midiPanelStyle = "midi-panel.css"
    case panelTemplate = "panel-template.js", panelPresets = "panel-presets.js"
    case panelControls = "panel-controls.js", instrumentProfiles = "instrument-profiles.js", noteRange = "note-range.js"
    case music = "music.mjs"
    case scaleCatalog = "scale-catalog.mjs"
    case practiceScales = "practice-scales.mjs"
    case output = "output.mjs"
    case handVoices = "hand-voices.mjs"
    case legend = "legend.mjs"
    case keyboardBridge = "keyboard-bridge.mjs"
    case expressiveHelpers = "expressive-helpers.mjs"
    case chordNoteEditor = "chord-note-editor.mjs"
    case freeAssignments = "free-assign.mjs"
    case freePitches = "free-pitches.mjs"
    case cameraLanguage = "camera-language.mjs"
    case cameraPresets = "camera-presets.mjs"
    case songRepertoire = "song-repertoire.mjs"
    case songWorkspace = "song-workspace.mjs"
    case songPlayer = "song-player.mjs"
    case songLibrary = "song-library.mjs"
    case kimseyeScore = "kimseye-score.mjs"
    case kimseyeArrangement = "kimseye-arrangement.mjs"
    case songDataLicense = "SONG_DATA_LICENSE.md"
    case drumsPage = "drums.html"
    case drumsStyle = "drums.css"
    case drums = "drums.mjs"
    case drumPlayer = "drum-player.mjs"
    case penTracker = "pen-tracker.mjs"
    case penShaftVision = "pen-shaft-vision.mjs"
    case penColorShafts = "pen-color-shafts.mjs"
    case penKit = "pen-kit.mjs"
    case penCamera = "pen-camera.mjs"
    case drumMidi = "drum-midi.mjs"
    case performanceTimers = "performance-timers.mjs"
    case drumPattern = "drum-pattern.mjs"
    case accompanimentClock = "accompaniment-clock.mjs"
    case cameraAccompaniment = "camera-accompaniment.mjs"
    case runtime = "vendor/vision_bundle.mjs"
    case simdLoader = "vendor/wasm/vision_wasm_internal.js"
    case scalarLoader = "vendor/wasm/vision_wasm_nosimd_internal.js"
    case simdBinary = "vendor/wasm/vision_wasm_internal.wasm"
    case scalarBinary = "vendor/wasm/vision_wasm_nosimd_internal.wasm"
    case model = "vendor/hand_landmarker.task"

    public var isMidiPanelAsset: Bool {
        [.midiPanel, .midiPanelStyle, .panelTemplate, .panelPresets, .panelControls, .instrumentProfiles, .noteRange].contains(self)
    }

    public var isPenDrumAsset: Bool {
        switch self {
        case .penTracker, .penShaftVision, .penColorShafts, .penKit, .penCamera, .drumMidi: return true
        default: return false
        }
    }

    public var isDrumAsset: Bool {
        switch self {
        case .drumsPage, .drumsStyle, .drums, .drumPlayer: return true
        default: return isPenDrumAsset
        }
    }

    public var isSongAsset: Bool {
        switch self {
        case .songWorkspace, .songPlayer, .songLibrary, .kimseyeScore,
             .kimseyeArrangement, .songDataLicense: return true
        default: return false
        }
    }

    public var contentType: String {
        switch self {
        case .index, .drumsPage: return "text/html; charset=utf-8"
        case .style, .drumsStyle, .midiPanelStyle: return "text/css; charset=utf-8"
        case .songDataLicense: return "text/plain; charset=utf-8"
        case .simdBinary, .scalarBinary: return "application/wasm"
        case .model: return "application/octet-stream"
        default: return "text/javascript; charset=utf-8"
        }
    }
}
