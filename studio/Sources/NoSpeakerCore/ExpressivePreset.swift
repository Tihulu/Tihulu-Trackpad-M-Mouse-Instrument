import Foundation

public enum ExpressivePresetError: LocalizedError, Equatable {
    case unsupportedInput, invalidChannel, targetConflict, invalidPatch
    public var errorDescription: String? {
        switch self {
        case .unsupportedInput: "Choose a supported input signal for this preset."
        case .invalidChannel: "Choose MIDI channel 1–16."
        case .targetConflict: "A route already owns this MIDI target. Edit that route or choose another channel."
        case .invalidPatch: "The resulting instrument exceeds its limits or is invalid."
        }
    }
}

/// Ready-to-edit controller mappings, not audio effects. Every route uses
/// the existing InstrumentPatch, calibration and SensorRouter.
public enum ExpressivePreset: String, CaseIterable, Identifiable, Sendable {
    case wah = "Wah Pedal (CC4)"
    case filter = "Filter Cutoff (CC74)"
    case whammy = "Whammy (Pitch Bend)"
    case expression = "Expression (CC11)"
    case volume = "Volume (CC7)"
    case vibrato = "Vibrato (CC1)"
    case pan = "Pan (CC10)"
    case xyFilter = "XY Filter & Resonance"
    case tiltEffects = "Tilt Bend + Wah + Expression"
    case breath = "Breath (CC2)"
    case resonance = "Resonance (CC71)"
    case attack = "Attack (CC73)"
    case decay = "Decay (CC75)"
    case releaseTime = "Release Time (CC72)"
    case portamentoTime = "Portamento Time (CC5)"
    case reverb = "Reverb Send (CC91)"
    case chorus = "Chorus Depth (CC93)"
    case drive = "Drive / Gain (Learn CC16)"
    case delayMix = "Delay Mix (Learn CC17)"
    case feedback = "Feedback (Learn CC18)"
    case macro = "FX / Instrument Macro (Learn CC19)"
    case crossfade = "Crossfade (Learn CC20)"
    case compression = "Compressor Amount (Learn CC21)"
    case granular = "Granular / Sample Position (Learn CC22)"
    public var id: String { rawValue }
    /// Only continuous expressive CCs; no bank/RPN/data entry or switch lanes.
    public static let learnCCChoices = (0...119).filter { ContinuousResponse.permitsRelative(.init(.controlChange, number: $0)) }
    // Retain the legacy identifier; the actual preset uses cutoff (CC74), not CC4.
    public var title: String {
        switch self {
        case .tiltEffects: "Tilt Bend + Filter + Expression"
        case .macro: "Custom MIDI / FX Macro"
        default: rawValue
        }
    }
    public enum Category: String, CaseIterable, Sendable {
        case performance = "Performance & dynamics"
        case tone = "Tone & synthesis"
        case effects = "Effects & mixing"
        case multi = "Multi-axis & custom"
    }
    public var category: Category {
        switch self {
        case .expression,.volume,.breath,.vibrato,.whammy,.portamentoTime: .performance
        case .wah,.filter,.resonance,.attack,.decay,.releaseTime: .tone
        case .pan,.reverb,.chorus,.drive,.delayMix,.feedback,.crossfade,.compression,.granular: .effects
        case .xyFilter,.tiltEffects,.macro: .multi
        }
    }
    public var compatibleSources: [SensorSource] {
        Self.sources.filter { source in Self.signals(for:source).contains { supports(source:source,signal:$0) } }
    }
    public func compatibleSignals(for source: SensorSource) -> [SensorSignal] {
        Self.signals(for:source).filter { supports(source:source,signal:$0) }
    }

    public var instructions: String {
        switch self {
        case .wah: "Map CC4 to your DAW's wah pedal position using MIDI Learn or controller assignment. No audio wah is generated here."
        case .filter: "CC74 is a conventional brightness/cutoff control; assign it to the receiver's filter if needed."
        case .whammy: "Pitch Bend uses the receiving instrument's configured bend range; this preset does not change it."
        case .expression: "CC11 controls expression on compatible instruments."
        case .volume: "CC7 controls MIDI channel volume on compatible instruments."
        case .vibrato: "CC1 modulation can control vibrato if assigned in the receiving instrument."
        case .pan: "CC10 is conventional MIDI pan. This preset returns to center (64) on release."
        case .xyFilter: "X sends CC74 cutoff, Y sends CC71 resonance. Assign both in the DAW. Both axes require a compatible input."
        case .tiltEffects: "Calibrate the paired phone/tablet neutral orientation; roll controls bend, pitch controls filter (CC74), relative yaw controls expression. No absolute heading or measured force."
        case .breath: "Wind and brass dynamics; receiver must support breath control."
        case .resonance: "Filter resonance or receiver-assigned control."
        case .attack: "Synth envelope attack; receiver support varies."
        case .decay: "Synth envelope decay; receiver support varies."
        case .releaseTime: "Synth envelope release time; not note-off."
        case .portamentoTime: "Glide time; enabling portamento is a separate receiver setting."
        case .reverb: "Conventional effects depth; map to the desired reverb or send."
        case .chorus: "Conventional chorus effects depth; receiver mapping may differ."
        case .drive: "Assign CC16 to drive, amplifier gain or saturation; not a standardized drive CC."
        case .delayMix: "Assign CC17 to delay wet/dry; does not set delay time automatically."
        case .feedback: "Assign CC18 to feedback. Set a safe maximum on the receiving effect."
        case .macro: "Assign the selected learned CC to a plugin parameter, Smart Control or linked macro."
        case .crossfade: "Assign CC20 to a DJ or DAW crossfader; center on release."
        case .compression: "Assign CC21 to a compressor threshold or amount; map the useful range in the receiver."
        case .granular: "Assign CC22 to grain position, sample scrub or another continuous parameter."
        }
    }

    public static let sources: [SensorSource] = [.trackpad,.magicMouse,.touchBar,.lid,.phone,.tablet,.camera] + GamepadFrame.orderedSources
    public static func signals(for source: SensorSource) -> [SensorSignal] {
        switch source {
        case .trackpad, .magicMouse: [.x,.y,.contactSize]
        case .touchBar: [.x]
        case .lid: [.angle]
        case .phone, .tablet: [.x,.y,.tiltYaw,.tiltPitch,.tiltRoll,.accelerationMagnitude,.rotationMagnitude]
        case .camera: [.x,.y,.gesture]
        case .gamepad1,.gamepad2,.gamepad3,.gamepad4: GamepadFrame.sticks + GamepadFrame.triggers
        default: []
        }
    }

    public func supports(source: SensorSource, signal: SensorSignal) -> Bool {
        let signals = Self.signals(for: source)
        if self == .tiltEffects { return (source == .phone || source == .tablet) && signal == .tiltRoll }
        if self == .xyFilter { return signal == .x && signals.contains(.x) && signals.contains(.y) }
        return signals.contains(signal)
    }

    /// Calibrate a comfortable lid sweep, without requiring extreme movement.
    public static func lidCalibration(lower:Double,upper:Double,inverted:Bool = false) -> SensorCalibration? {
        guard lower.isFinite,upper.isFinite,(5...175).contains(lower),(5...175).contains(upper),
              upper-lower >= 10 else { return nil }
        return .init(minimum:(lower-5)/170,maximum:(upper-5)/170,inverted:inverted)
    }

    public func appending(to patch: InstrumentPatch, source: SensorSource, signal: SensorSignal,
                          channel: Int, inverted: Bool = false,
                          lidRange: ClosedRange<Double>? = nil,
                          curveExponent: Double = 1, smoothingMS: Int? = nil,
                          customCC: Int? = nil, outputRange: ClosedRange<Double>? = nil) throws -> InstrumentPatch {
        guard curveExponent.isFinite, (0.25...4).contains(curveExponent),
              smoothingMS.map({ (0...250).contains($0) }) ?? true else { throw ExpressivePresetError.invalidPatch }
        guard (0...15).contains(channel) else { throw ExpressivePresetError.invalidChannel }
        guard customCC.map({ self == .macro && Self.learnCCChoices.contains($0) }) ?? true,
              outputRange.map({ $0.lowerBound.isFinite && $0.upperBound.isFinite &&
                  (0...1).contains($0.lowerBound) && (0...1).contains($0.upperBound) }) ?? true else {
            throw ExpressivePresetError.invalidPatch
        }
        guard supports(source: source, signal: signal) else { throw ExpressivePresetError.unsupportedInput }
        guard patch.isValid else { throw ExpressivePresetError.invalidPatch }
        var calibration:SensorCalibration
        if let lidRange {
            guard source == .lid,let value = Self.lidCalibration(lower:lidRange.lowerBound,upper:lidRange.upperBound,inverted:inverted) else { throw ExpressivePresetError.unsupportedInput }
            calibration = value
        } else { calibration = .init(inverted:inverted) }
        calibration.exponent = curveExponent
        let targets: [(SensorSignal, SensorDestination)]
        switch self {
        case .wah: targets = [(signal,.init(.controlChange, channel: channel, number: 4))]
        case .filter: targets = [(signal,.init(.controlChange, channel: channel, number: 74))]
        case .whammy: targets = [(signal,.init(.pitchBend, channel: channel))]
        case .expression: targets = [(signal,.init(.controlChange, channel: channel, number: 11))]
        case .volume: targets = [(signal,.init(.controlChange, channel: channel, number: 7))]
        case .vibrato: targets = [(signal,.init(.controlChange, channel: channel, number: 1))]
        case .pan: targets = [(signal,.init(.controlChange, channel: channel, number: 10))]
        case .xyFilter: targets = [(.x,.init(.controlChange, channel: channel, number: 74)),
                                   (.y,.init(.controlChange, channel: channel, number: 71))]
        case .tiltEffects: targets = [(.tiltRoll,.init(.pitchBend,channel:channel)),
                                      (.tiltPitch,.init(.controlChange,channel:channel,number:74)),
                                      (.tiltYaw,.init(.controlChange,channel:channel,number:11))]
        case .breath: targets = [(signal,.init(.controlChange, channel: channel, number: 2))]
        case .resonance: targets = [(signal,.init(.controlChange, channel: channel, number: 71))]
        case .attack: targets = [(signal,.init(.controlChange, channel: channel, number: 73))]
        case .decay: targets = [(signal,.init(.controlChange, channel: channel, number: 75))]
        case .releaseTime: targets = [(signal,.init(.controlChange, channel: channel, number: 72))]
        case .portamentoTime: targets = [(signal,.init(.controlChange, channel: channel, number: 5))]
        case .reverb: targets = [(signal,.init(.controlChange, channel: channel, number: 91))]
        case .chorus: targets = [(signal,.init(.controlChange, channel: channel, number: 93))]
        case .drive: targets = [(signal,.init(.controlChange, channel: channel, number: 16))]
        case .delayMix: targets = [(signal,.init(.controlChange, channel: channel, number: 17))]
        case .feedback: targets = [(signal,.init(.controlChange, channel: channel, number: 18))]
        case .macro: targets = [(signal,.init(.controlChange, channel: channel, number: customCC ?? 19))]
        case .crossfade: targets = [(signal,.init(.controlChange, channel: channel, number: 20))]
        case .compression: targets = [(signal,.init(.controlChange, channel: channel, number: 21))]
        case .granular: targets = [(signal,.init(.controlChange, channel: channel, number: 22))]
        }
        let occupied = Set(patch.routes.map(\.destination))
        guard targets.allSatisfy({ !occupied.contains($0.1) }) else { throw ExpressivePresetError.targetConflict }
        var result = patch
        result.routes += targets.map { input, target in
            var response: ContinuousResponse? = self == .pan || self == .crossfade
                ? ContinuousResponse(release: 64.0 / 127.0)
                : (self == .tiltEffects ? ContinuousResponse(smoothingMS:25) : nil)
            if let smoothingMS {
                var settings = response ?? ContinuousResponse()
                settings.smoothingMS = smoothingMS
                response = settings
            }
            if let outputRange {
                var settings = response ?? ContinuousResponse()
                settings.minimum = outputRange.lowerBound
                settings.maximum = outputRange.upperBound
                response = settings
            }
            return SensorMapping(id: UUID().uuidString, source: source, signal: input, destination: target,
                                 calibration: calibration, response: response)
        }
        guard result.isValid else { throw ExpressivePresetError.invalidPatch }
        return result
    }
}
