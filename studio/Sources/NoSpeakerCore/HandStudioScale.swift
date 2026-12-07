import Foundation

public struct HandStudioScale: Codable, Identifiable, Sendable {
    public let id: String
    public let label: String
    public let group: String
    public let steps: [Double]                 // Root-relative semitones, including fractional values.
    public let octavePeriodic: Bool
    public let kind: String
    public let source: String
    public let note: String
    public let equalDivisions: Int?

    public static let nativeCatalog: [Self] = {
        let classical = ChordScale.allCases.map { scale in
            Self(id: "classical." + scale.rawValue, label: scale.rawValue, group: "Classical & chord scales",
                 steps: scale.intervals.map(Double.init), octavePeriodic: true, kind: "12-TET",
                 source: "ChordScale", note: "Twelve-tone equal temperament.", equalDivisions: 12)
        }
        let jazz = JazzScalePreset.allCases.map { scale in
            Self(id: "jazz." + scale.rawValue, label: scale.title, group: "Jazz",
                 steps: scale.intervals.map(Double.init), octavePeriodic: true, kind: "12-TET",
                 source: "JazzScalePreset", note: scale.practiceHint, equalDivisions: 12)
        }
        let world = WorldTuningLibrary.presets.map { tuning in
            Self(id: tuning.id, label: tuning.name, group: tuning.region.rawValue,
                 steps: tuning.cents.map { $0 / 100 }, octavePeriodic: tuning.octavePeriodic,
                 kind: tuning.kind.rawValue, source: tuning.source, note: tuning.note,
                 equalDivisions: tuning.equalDivisions)
        }
        return classical + jazz + world
    }()

}

extension HandStudioScale {
    public init(saved: SavedPracticeScale) {
        self.init(id: "saved." + saved.id.uuidString, label: saved.scale.name,
                  group: "My scales", steps: saved.scale.degreeCents.map { Double($0) / 100 },
                  octavePeriodic: true, kind: "Custom", source: "My scales", note: "", equalDivisions: nil)
    }
}

/// Only a dedicated camera/keys group can use a single-track Scripter map.
/// Input note numbers follow the same ordered logical keys advertised to the remote.
public struct CameraJamInput: Identifiable, Sendable {
    public let id: UUID
    public let name: String
    public let port: String
    public let channel: Int
    public let notes: [Int]

    public init?(group: PerformanceInstrumentGroup) {
        let routes = group.patch.routes
        guard group.isValid, let source = routes.first?.source, source.isGroupRemote,
              routes.allSatisfy({ $0.source == source }),
              Set(routes.map(\.destination.channel)).count == 1,
              let channel = routes.first?.destination.channel else { return nil }
        let keys = routes.filter { $0.destination.kind == .note }
        let ordered = RemotePiano.keySignals.compactMap { signal in
            keys.first { $0.signal == signal }?.destination.number
        }
        guard !ordered.isEmpty, ordered.count == keys.count, Set(ordered).count == ordered.count else { return nil }
        id = group.id
        name = group.name
        port = group.plannedPortName
        self.channel = channel + 1
        notes = ordered
    }
}
