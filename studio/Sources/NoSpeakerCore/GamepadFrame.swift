import Foundation

/// Explicit host slot, not a model name or mutable OS player index.
public struct GamepadFrame: Sendable {
    public static let orderedSources: [SensorSource] = [.gamepad1,.gamepad2,.gamepad3,.gamepad4]
    public static let sources = Set(orderedSources)
    public static func slotLabel(_ source:SensorSource) -> String {
        orderedSources.firstIndex(of:source).map { "Controller "+String($0+1) } ?? source.rawValue
    }
    public static let buttons:[SensorSignal] = [.padA,.padB,.padX,.padY,.padLB,.padRB,.padUp,.padDown,.padLeft,.padRight,.padLClick,.padRClick]
    public static let triggers:[SensorSignal] = [.padLT,.padRT]
    public static let sticks:[SensorSignal] = [.padLSX,.padLSY,.padRSX,.padRSY]
    public static let signals = buttons+triggers+sticks
    /// Full snapshot: buttons and triggers [0,1], sticks [-1,1].
    public let active:[SensorSignal:Double]
    public init?(buttons:[Double],triggers:[Double],sticks:[Double]) {
        guard buttons.count == Self.buttons.count,triggers.count == Self.triggers.count,sticks.count == Self.sticks.count,
              buttons.allSatisfy({ $0 == 0 || $0 == 1 }),
              triggers.allSatisfy({ $0.isFinite && (0...1).contains($0) }),
              sticks.allSatisfy({ $0.isFinite && (-1...1).contains($0) }) else { return nil }
        var values:[SensorSignal:Double] = [:]
        for (s,v) in zip(Self.buttons,buttons) where v > 0 { values[s] = v }
        for (s,v) in zip(Self.triggers,triggers) where v > 0.05 { values[s] = v }
        for (s,v) in zip(Self.sticks,sticks) where abs(v) > 0.10 {
            values[s] = (v+1)/2
        }
        active = values
    }
    public static func permits(_ route:SensorMapping) -> Bool {
        let source = sources.contains(route.source), signal = signals.contains(route.signal)
        guard source || signal else { return true }
        guard source && signal else { return false }
        if sticks.contains(route.signal) { return ContinuousResponse.isContinuous(route.destination) }
        return true
    }
    public enum Role:String,CaseIterable,Identifiable,Sendable {
        case drums, lead, helper
        public var id:String { rawValue }
        public func routes(source:SensorSource,channel:Int) -> [SensorMapping] {
            guard GamepadFrame.sources.contains(source),(0...15).contains(channel) else { return [] }
            func route(_ signal:SensorSignal,_ kind:SensorDestinationKind,_ number:Int = 0) -> SensorMapping {
                .init(id:source.rawValue+"-"+signal.rawValue,source:source,signal:signal,
                      destination:.init(kind,channel:channel,number:number))
            }
            switch self {
            case .drums: return zip([SensorSignal.padA,.padB,.padX,.padY,.padLB,.padRB,.padUp,.padDown],[36,38,42,46,39,47,49,51]).map { route($0.0,.note,$0.1) }
            case .lead: return zip([SensorSignal.padA,.padB,.padX,.padY],[60,62,64,67]).map { route($0.0,.note,$0.1) } +
                [route(.padLSX,.pitchBend),route(.padRSY,.controlChange,74),route(.padRT,.sustain)]
            case .helper: return [route(.padRT,.sustain),route(.padLT,.controlChange,74),route(.padLSX,.pitchBend),route(.padRSY,.controlChange,1)]
            }
        }
    }
}


/// A setup suggestion, not a device binding. Never guess among multiple
/// controllers or overwrite a valid existing assignment. Only the sole
/// missing required slot and sole unused available controller can match.
public enum GamepadQuickAssignment {
    /// Only slots in the current patch reserve a controller. Return a
    /// deterministic owner even when opening an old ambiguous draft.
    public static func otherSlot(using controller: UUID, for slot: SensorSource,
                                 required: Set<SensorSource>, selected: [SensorSource: UUID]) -> SensorSource? {
        GamepadFrame.orderedSources.first {
            $0 != slot && required.contains($0) && selected[$0] == controller
        }
    }

    /// Every required slot must resolve to a distinct currently paired device.
    /// Ignore stale selections for slots that are not in the current patch.
    public static func ready(required: Set<SensorSource>, selected: [SensorSource: UUID],
                             available: Set<UUID>) -> Bool {
        guard !required.isEmpty, required.isSubset(of: GamepadFrame.sources) else { return false }
        let bindings = required.compactMap { selected[$0] }
        return bindings.count == required.count && Set(bindings).count == bindings.count &&
            Set(bindings).isSubset(of: available)
    }

    public static func suggest(required:Set<SensorSource>,selected:[SensorSource:UUID],
                               available:Set<UUID>) -> [SensorSource:UUID]? {
        guard !required.isEmpty,required.isSubset(of:GamepadFrame.sources) else { return nil }
        let existing=selected.filter { required.contains($0.key) && available.contains($0.value) }
        guard Set(existing.values).count==existing.count else { return nil }
        let missing=required.subtracting(existing.keys)
        let unused=available.subtracting(selected.values)
        guard missing.count==1,unused.count==1,
              let slot=missing.first,let id=unused.first else { return nil }
        var next=selected
        next[slot]=id
        return next
    }
}

public enum GamepadQuickPerformance {
    static func factoryDrumName(_ number: Int) -> String? {
        [36:"Kick",38:"Snare",42:"Closed hi-hat",46:"Open hi-hat",39:"Clap",47:"Mid tom",49:"Crash",51:"Ride"][number]
    }

    /// Describes the actual saved/draft MIDI target, without claiming a DAW received it.
    public static func label(for destination: SensorDestination) -> String {
        switch destination.kind {
        case .note:
            let name = destination.channel == 9 ? factoryDrumName(destination.number) : nil
            return (name.map { $0 + " · " } ?? "") + "Note " + String(destination.number)
        case .pitchBend: return "Pitch bend"
        case .sustain: return "Sustain · CC64"
        case .controlChange:
            switch destination.number {
            case 1: return "Modulation · CC1"
            case 4: return "Wah / foot control · CC4"
            case 7: return "Volume · CC7"
            case 11: return "Expression · CC11"
            case 71: return "Resonance · CC71"
            case 74: return "Filter · CC74"
            case 91: return "Reverb send · CC91"
            default: return "CC" + String(destination.number)
            }
        }
    }

    /// The prepared patch—not a selected template—is the start authority.
    public static func matches(_ draft: InstrumentPatch, template: MusicianQuickStart, helperChannel: Int) -> Bool {
        template.patch(helperChannel: helperChannel) == draft
    }
}
