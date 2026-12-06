import Foundation

/// One presentation projection for factory previews, prepared/running maps and
/// the custom editor. It never writes routes or authorizes a live input.
public enum GamepadMapPresentation {
    public static func initialSlot(in patch: InstrumentPatch) -> SensorSource {
        let mapped = Set(patch.routes.map(\.source))
        return GamepadFrame.orderedSources.first(where: mapped.contains) ?? .gamepad1
    }

    /// Stick samples are stored in [0, 1], with physical center at 0.5.
    /// A fully negative stick reports zero and still appears as active in a snapshot.
    public static func inputLabel(_ signal: SensorSignal, value: Double) -> String {
        guard GamepadFrame.signals.contains(signal), (0...1).contains(value) else { return "Unavailable" }
        if GamepadFrame.sticks.contains(signal) {
            let position = Int(((2 * value - 1) * 100).rounded())
            return (position > 0 ? "+" : "") + String(position) + "%"
        }
        if GamepadFrame.triggers.contains(signal) { return String(Int((value * 100).rounded())) + "%" }
        return "Pressed"
    }

    public struct Assignment: Equatable, Sendable {
        public let compact: String
        public let detail: String
    }

    public static func assignments(in patch: InstrumentPatch, source: SensorSource,
                                   helperChannel: Int? = nil) -> [SensorSignal: Assignment] {
        guard GamepadFrame.sources.contains(source) else { return [:] }
        let override = helperChannel.flatMap { (0...15).contains($0) ? $0 : nil }
        let routes = Dictionary(grouping: patch.routes.filter {
            $0.source == source && GamepadFrame.signals.contains($0.signal)
        }, by: \.signal)
        return routes.mapValues { items in
            let targets = items.map { route -> SensorDestination in
                var target = route.destination
                if target.kind != .note, let override { target.channel = override }
                return target
            }
            let compact: String
            if targets.count == 1, let first = targets.first {
                compact = name(first, pedalMode: items[0].pedalMode)
            } else if targets.allSatisfy({ $0.kind == .note }),
                      Set(targets.map(\.channel)).count == 1 {
                compact = "\(targets.count) notes"
            } else {
                compact = "\(targets.count) targets"
            }
            let detail = zip(items, targets).map { route, target in
                let description: String
                switch target.kind {
                case .note: description = name(target) + " · MIDI \(target.number)"
                case .pitchBend: description = "Pitch bend"
                case .sustain:
                    description = name(target, pedalMode: route.pedalMode) + " · CC64"
                case .controlChange:
                    description = GamepadQuickPerformance.label(for: target)
                }
                return description + " · Ch \(target.channel+1)" +
                    (target.kind == .controlChange ? route.pedalMode.map { " · " + $0.rawValue } ?? "" : "")
            }.joined(separator: "\n")
            return Assignment(compact: compact, detail: detail)
        }
    }

    private static func name(_ target: SensorDestination, pedalMode: GamepadPedalMode? = nil) -> String {
        switch target.kind {
        case .note:
            if target.channel == GMDrumPads.midiChannel {
                return GamepadQuickPerformance.factoryDrumName(target.number) ??
                    GMDrumPads.name(for: target.number) ?? "MIDI \(target.number)"
            }
            return (try? MusicTheory.noteName(midi: target.number)) ?? "MIDI \(target.number)"
        case .pitchBend: return "Pitch bend"
        case .sustain: return pedalMode == .toggle ? "Sustain Lock" : "Sustain Hold"
        case .controlChange:
            switch target.number {
            case 1: return "Modulation"
            case 4: return "Wah / foot"
            case 7: return "Volume"
            case 11: return "Expression"
            case 74: return "Filter"
            default: return "CC\(target.number)"
            }
        }
    }
}
