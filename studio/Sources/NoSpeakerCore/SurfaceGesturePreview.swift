import Foundation

/// Offline gesture rehearsal only. No MIDI, note ownership or native input.
/// Appearance is deliberately independent of the gesture assignments.
public struct SurfaceGesturePreview: Equatable, Sendable {
    public enum Layout: String, CaseIterable, Identifiable, Sendable {
        case piano = "Piano", strips = "Note strips", strings = "Strings", drums = "Drum pads", chords = "Chord pads", custom = "Custom"
        public var id: String { rawValue }
    }
    public enum PitchMode: String, CaseIterable, Identifiable, Sendable {
        case fretted = "Fretted", fretless = "Fretless"
        public var id: String { rawValue }
    }
    public enum Axis: String, CaseIterable, Identifiable, Sendable {
        case off = "Off", slide = "Slide", bend = "Bend", vibrato = "Vibrato depth", expression = "Expression", modulation = "Modulation"
        public var id: String { rawValue }
    }
    public struct Values: Equatable, Sendable {
        public var slideSemitones = 0.0
        public var bendSemitones = 0.0
        public var pitchSemitones: Double { slideSemitones + bendSemitones }
        public var vibratoDepth = 0.0
        public var expression = 0.0
        public var modulation = 0.0
    }
    public var layout: Layout = .piano
    public var pitchMode: PitchMode = .fretted
    public var xAxis: Axis = .slide
    public var yAxis: Axis = .vibrato
    public var xyEnabled = true
    public var animationEnabled = true
    public var bendRange = 2.0
    /// Normalized travel required for full bend; 1 retains the original response.
    public var bendTravel = 1.0
    public var bendDeadZone = 0.0
    public var slideRange = 12.0
    public init() {}
    /// Explicit layout preset; switching a custom layout need not overwrite edited axes.
    public static func recommended(for layout: Layout) -> Self {
        var result = Self()
        result.layout = layout
        if layout == .strings {
            result.yAxis = .bend
            result.bendTravel = 0.16
            result.bendDeadZone = 0.01
        }
        return result
    }
    public var isValid: Bool {
        bendRange.isFinite && (0.5...24).contains(bendRange) &&
        bendTravel.isFinite && (0.05...1).contains(bendTravel) &&
        bendDeadZone.isFinite && (0...0.04).contains(bendDeadZone) && bendDeadZone < bendTravel &&
        slideRange.isFinite && (1...48).contains(slideRange) &&
        (!xyEnabled || xAxis == .off || yAxis == .off ||
         xAxis != yAxis)
    }
    /// Signed displacement from the touch-down point; no initial jump.
    /// Nil denotes an invalid draft or sample, never a retained prior value.
    public func values(dx: Double, dy: Double) -> Values? {
        guard isValid, dx.isFinite, dy.isFinite, (-1...1).contains(dx), (-1...1).contains(dy) else { return nil }
        var result = Values()
        guard xyEnabled else { return result }
        for (axis, delta) in [(xAxis, dx), (yAxis, dy)] {
            switch axis {
            case .off: break
            case .slide:
                let pitch = delta * slideRange
                result.slideSemitones = pitchMode == .fretted ? pitch.rounded() : pitch
            case .bend:
                let amount = min(1, max(0, (abs(delta) - bendDeadZone) / (bendTravel - bendDeadZone)))
                result.bendSemitones = (delta < 0 ? -amount : amount) * bendRange
            case .vibrato: result.vibratoDepth = abs(delta)
            case .expression: result.expression = abs(delta)
            case .modulation: result.modulation = abs(delta)
            }
        }
        return result
    }
}
