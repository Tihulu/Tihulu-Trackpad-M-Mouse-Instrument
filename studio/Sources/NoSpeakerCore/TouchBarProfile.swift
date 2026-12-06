import Foundation

/// User-chosen zones for a native or on-screen Touch Bar performance surface.
public enum TouchBarZone: String, CaseIterable, Codable, Identifiable, Sendable {
    case keys = "Piano Keys"
    case chords = "Chord Pads"
    case fretless = "Fretless Glide"
    case pitchBend = "Pitch Bend"
    case vibrato = "Vibrato"
    case expression = "Expression"
    case sustain = "Sustain"
    case filter = "Filter Cutoff"
    case wah = "Wah (CC4)"

    public var id: String { rawValue }

    /// Lift position for profiles that have no override.
    public var releasePosition: Double? {
        switch self { case .pitchBend,.fretless: 0.5; default: nil }
    }
    public var initialPosition: Double {
        switch self { case .pitchBend,.fretless: 0.5; case .expression: 1; default: 0 }
    }

    public func midiControlDestination(channel: Int) -> SensorDestination? {
        switch self {
        case .pitchBend, .fretless: return .init(.pitchBend, channel: channel)
        case .vibrato: return .init(.controlChange, channel: channel, number: 1)
        case .expression: return .init(.controlChange, channel: channel, number: 11)
        case .filter: return .init(.controlChange, channel: channel, number: 74)
        case .wah: return .init(.controlChange, channel: channel, number: 4)
        case .sustain, .keys, .chords: return nil
        }
    }

    /// The five performance strips share the keyboard master. The fretless
    /// instrument owns its notes and tuning; pedals use a separate ledger.
    public func keyboardControl(at position: Double) -> SensorCommand? {
        guard self != .fretless, position.isFinite, (0...1).contains(position),
              let target = midiControlDestination(channel: 0) else { return nil }
        return SensorCommand(target, value: ContinuousResponse.wireValue(position, target: target))
    }

    var controllerZone: TouchBarZone { self == .fretless ? .pitchBend : self }
}

public enum TouchBarLiftBehavior: String, CaseIterable, Codable, Identifiable, Sendable {
    case returnToNeutral = "Return on Lift"
    case keepLastValue = "Keep Last Value"
    public var id: String { rawValue }

    /// AppKit can supply a new finger position in the end event. A returning
    /// control already has a neutral release, so only a kept value uses it.
    public func finalSample(at position: Double, after lastPosition: Double) -> Double? {
        guard self == .keepLastValue, position.isFinite else { return nil }
        let value = min(1, max(0, position))
        return value == lastPosition ? nil : value
    }
}

public enum TouchBarSustainMode: String, CaseIterable, Codable, Identifiable, Sendable {
    case hold = "Hold"
    case toggle = "Toggle"
    case slideLock = "Hold / Slide to Lock"
    public var id: String { rawValue }
}

public enum TiltMIDITarget: String, CaseIterable, Codable, Identifiable, Sendable {
    case disabled = "Disabled"
    case filter = "CC74 Filter"
    case wah = "CC4 Wah"
    case expression = "CC11 Expression"
    case vibrato = "CC1 Vibrato"
    case pitchBend = "Pitch Bend"
    public var id: String { rawValue }
}

/// Monotonic, invertible response curves for calibrated lid input.
public enum TiltResponseCurve: String, CaseIterable, Codable, Identifiable, Sendable {
    case linear = "Linear"
    case softStart = "Soft start"
    case fastStart = "Fast start"
    public var id: String { rawValue }
    public func output(_ input: Double) -> Double {
        let x = min(1, max(0, input))
        switch self {
        case .linear: return x
        case .softStart: return x * x
        case .fastStart: return sqrt(x)
        }
    }
    public func input(for output: Double) -> Double {
        let y = min(1, max(0, output))
        switch self {
        case .linear: return y
        case .softStart: return sqrt(y)
        case .fastStart: return y * y
        }
    }
}

/// Opt-in live input smoothing. No synthetic samples, timers or MIDI output.
public enum TiltSmoothing: Int, Codable, CaseIterable, Identifiable, Sendable {
    case off = 0, light = 40, medium = 100, strong = 200
    public var id: Int { rawValue }
    public var label: String { self == .off ? "Off" : "\(rawValue) ms" }
}

public struct TiltSampleFilter: Sendable {
    private var previous: Double?
    private var timestamp: Double?
    public init() {}
    public mutating func reset() { previous = nil; timestamp = nil }
    public mutating func sample(_ value: Double, at time: Double, smoothing: TiltSmoothing) -> Double? {
        guard value.isFinite, (0...1).contains(value), time.isFinite, time >= 0 else { return nil }
        if let timestamp, time <= timestamp { return nil }
        var next = value
        if let previous, let timestamp, smoothing != .off, value != 0, value != 1 {
            let elapsed = time - timestamp
            // Never interpolate across a long discontinuity.
            if elapsed <= 0.5 {
                let alpha = 1 - exp(-elapsed / (Double(smoothing.rawValue) / 1000))
                next = previous + alpha * (value - previous)
            }
        }
        previous = next; timestamp = time
        return next
    }
}

/// Manual controls can temporarily move a shared target after a live sample.
/// Ending that gesture restores the live value once, without a neutral pulse.
public struct LiveTiltManualHandoff: Sendable {
    private var needsRestore = false

    public init() {}

    public mutating func manualPosition(_ position: Double, zone: TouchBarZone,
                                        tiltZone: TouchBarZone?, livePosition: Double?,
                                        releaseOnly: Bool) -> Double? {
        guard (0...1).contains(position) else { return nil }
        guard zone.controllerZone == tiltZone?.controllerZone,
              let livePosition, (0...1).contains(livePosition) else { return position }
        if releaseOnly { return restore(livePosition: livePosition) }
        needsRestore = position != livePosition
        return position
    }

    /// A new live sample or a retired sensor supersedes any manual value.
    public mutating func reset() { needsRestore = false }

    public mutating func restore(livePosition: Double?) -> Double? {
        guard needsRestore else { return nil }
        reset()
        guard let livePosition, (0...1).contains(livePosition) else { return nil }
        return livePosition
    }
}

/// Layout-only shortcuts. They never change MIDI destination, output,
/// sustain behavior, velocity or tilt calibration.
public enum TouchBarLayoutPreset:String,CaseIterable,Identifiable,Sendable {
    case piano="Piano"
    case helper="Helper"
    case chords="Chords"
    case ribbon="Fretless"
    case hybrid="Hybrid"
    public var id:String{rawValue}
    public var zones:[TouchBarZone] {
        switch self {
        case .piano:return [.keys,.sustain]
        case .helper:return [.sustain,.pitchBend,.vibrato,.expression]
        case .chords:return [.chords,.sustain]
        case .ribbon:return [.fretless,.expression,.sustain]
        case .hybrid:return [.keys,.pitchBend,.vibrato,.sustain]
        }
    }
}
public struct TouchBarProfile: Codable, Equatable, Sendable {
    /// The fretless instrument owns a note; it is not an attached keyboard Helper.
    public static let keyboardControlZones: [TouchBarZone] = [.pitchBend, .vibrato, .expression, .filter, .wah]
    public static let liftConfigurableZones: [TouchBarZone] = [.fretless] + keyboardControlZones

    public var zones: [TouchBarZone]
    public var sustainMode: TouchBarSustainMode
    /// Zero-based CoreMIDI channel: 0 means DAW Channel 1.
    public var channel: Int
    public var baseNote: Int
    public var noteVelocity: Int
    /// Optional for backward compatibility with saved eight-key profiles.
    public var visibleKeyCount: Int?
    public var effectiveKeyCount:Int {min(13,max(2,visibleKeyCount ?? 8))}
    /// Horizontal travel multiplier. Missing values retain the original layout.
    public var fretlessLengthScale: Double?
    public var effectiveFretlessLengthScale: Double {
        guard let value = fretlessLengthScale, value.isFinite else { return 1 }
        return min(4, max(1, value))
    }
    public var nativeFretlessWidth: Double { 114 * effectiveFretlessLengthScale }
    public var tiltTarget: TiltMIDITarget
    public var tiltMinDegrees: Double
    public var tiltMaxDegrees: Double
    /// Optional for older saved profiles. Reversal changes input direction, not output neutral.
    public var tiltInverted: Bool?
    public var tiltCurve: TiltResponseCurve?
    public var tiltSmoothing: TiltSmoothing?
    public var effectiveTiltCurve: TiltResponseCurve { tiltCurve ?? .linear }
    public var effectiveTiltSmoothing: TiltSmoothing { tiltSmoothing ?? .off }
    /// Optional so existing profiles decode unchanged.
    public var synthBank: TouchBarSynthBank?
    public var effectiveSynthBank: TouchBarSynthBank {synthBank ?? .init()}
    public var musicalOutput: MusicalOutput?
    public var effectiveOutput: MusicalOutput { musicalOutput ?? .midi }
    /// Older profiles have no overrides and retain their original lift behavior.
    private var liftOverrides: [String: TouchBarLiftBehavior]?

    public init(
        zones: [TouchBarZone] = [.keys, .pitchBend, .vibrato, .sustain],
        sustainMode: TouchBarSustainMode = .slideLock,
        channel: Int = 0,
        baseNote: Int = 60,
        noteVelocity: Int = 100,
        tiltTarget: TiltMIDITarget = .disabled,
        tiltMinDegrees: Double = 50,
        tiltMaxDegrees: Double = 135
    ) {
        self.zones = zones
        self.sustainMode = sustainMode
        self.channel = channel
        self.baseNote = baseNote
        self.noteVelocity = noteVelocity
        self.tiltTarget = tiltTarget
        self.tiltMinDegrees = tiltMinDegrees
        self.tiltMaxDegrees = tiltMaxDegrees
    }

    /// Temporary keyboard role. Saved lift settings and pedal mode still
    /// apply when the player returns to a keyboard after using another layout.
    public var keyboardHelperProfile: TouchBarProfile {
        var copy = self
        copy.zones = [.sustain] + Self.keyboardControlZones
        copy.musicalOutput = .midi
        copy.synthBank = nil
        copy.tiltTarget = .disabled
        return copy
    }

    public func liftBehavior(for zone: TouchBarZone) -> TouchBarLiftBehavior {
        let fallback: TouchBarLiftBehavior = zone.releasePosition == nil ? .keepLastValue : .returnToNeutral
        guard Self.liftConfigurableZones.contains(zone) else { return fallback }
        return liftOverrides?[zone.rawValue] ?? fallback
    }

    public mutating func setLiftBehavior(_ behavior: TouchBarLiftBehavior, for zone: TouchBarZone) {
        guard Self.liftConfigurableZones.contains(zone) else { return }
        if behavior == (zone.releasePosition == nil ? .keepLastValue : .returnToNeutral) {
            liftOverrides?.removeValue(forKey: zone.rawValue)
            if liftOverrides?.isEmpty == true { liftOverrides = nil }
        } else {
            if liftOverrides == nil { liftOverrides = [:] }
            liftOverrides?[zone.rawValue] = behavior
        }
    }

    public func releasePosition(for zone: TouchBarZone) -> Double? {
        liftBehavior(for: zone) == .returnToNeutral ? zone.initialPosition : nil
    }

    /// Explicit configuration only; does not arm hardware or send MIDI.
    public func guitarWahPreset() -> TouchBarProfile {
        var copy = self
        copy.musicalOutput = .midi
        copy.tiltTarget = .wah
        copy.tiltMinDegrees = 70
        copy.tiltMaxDegrees = 120
        copy.tiltInverted = false
        copy.tiltCurve = .linear
        copy.tiltSmoothing = .off
        return copy.normalized()
    }

    private var calibratedTiltRange: ClosedRange<Double> {
        let lower = tiltMinDegrees.isFinite ? min(170, max(5, tiltMinDegrees)) : 90
        let upper = min(175, max(lower + 5, tiltMaxDegrees.isFinite ? tiltMaxDegrees : 120))
        return lower...upper
    }

    public func normalized() -> TouchBarProfile {
        var copy = self
        var unique = Set<TouchBarZone>()
        copy.zones = zones.filter { unique.insert($0).inserted }
        if copy.zones.isEmpty && copy.effectiveSynthBank.controls.isEmpty { copy.zones = [.keys] }
        copy.channel = max(0, min(15, channel))
        copy.baseNote = max(0, min(115, baseNote))
        copy.noteVelocity = max(1, min(127, noteVelocity))
        if visibleKeyCount != nil {copy.visibleKeyCount=effectiveKeyCount}
        if fretlessLengthScale != nil {
            copy.fretlessLengthScale = effectiveFretlessLengthScale == 1 ? nil : effectiveFretlessLengthScale
        }
        let range = calibratedTiltRange
        copy.tiltMinDegrees = range.lowerBound
        copy.tiltMaxDegrees = range.upperBound
        copy.liftOverrides = nil
        for zone in Self.liftConfigurableZones {
            copy.setLiftBehavior(liftBehavior(for: zone), for: zone)
        }
        return copy
    }

    /// Shared note identity for native tap segments and on-screen hold pads.
    public struct PianoKey: Equatable, Sendable, Identifiable {
        public let note:Int
        public let label:String
        public var id:Int { note }
    }
    public var pianoKeys:[PianoKey] {
        let base=normalized().baseNote
        return (0..<effectiveKeyCount).compactMap { index in
            let note=base+index
            guard let label=try? MusicTheory.noteName(midi:note) else{return nil}
            return PianoKey(note:note,label:label.replacingOccurrences(of:"#",with:"♯"))
        }
    }

    public var tiltControlZone: TouchBarZone? {
        switch tiltTarget {
        case .disabled: return nil
        case .filter: return .filter
        case .wah: return .wah
        case .vibrato: return .vibrato
        case .expression: return .expression
        case .pitchBend: return .pitchBend
        }
    }

    /// Neutral values follow the same convention as the MIDI release ledger.
    /// The calibrated angle is for the simulator display, not a new live sample.
    public var neutralTilt: (zone: TouchBarZone, value: Double, angle: Double)? {
        guard let zone = tiltControlZone else { return nil }
        let value = zone.initialPosition
        let range = calibratedTiltRange
        let curvedInput = effectiveTiltCurve.input(for: value)
        let input = tiltInverted == true ? 1 - curvedInput : curvedInput
        let angle = range.lowerBound + input * (range.upperBound - range.lowerBound)
        return (zone, value, angle)
    }

    public func normalizedTilt(_ degrees: Double) -> Double? {
        guard degrees.isFinite, tiltTarget != .disabled else { return nil }
        let range = calibratedTiltRange
        let position = min(1, max(0, (degrees - range.lowerBound) / (range.upperBound - range.lowerBound)))
        let directed = tiltInverted == true ? 1 - position : position
        return effectiveTiltCurve.output(directed)
    }

    /// Mapped controller shared by Touch Bar controls and Tilt input.
    public var tiltMIDIDestination: SensorDestination? {
        tiltControlZone?.midiControlDestination(channel: channel)
    }

    /// Before the first Tilt sample, a matching controller can still belong
    /// to a manual gesture and must be released with the rest of the bar.
    public func tiltDestinationForScopedRelease(liveSampled: Bool, simulatorSampled: Bool) -> SensorDestination? {
        guard liveSampled || simulatorSampled else { return nil }
        return tiltMIDIDestination
    }
}
