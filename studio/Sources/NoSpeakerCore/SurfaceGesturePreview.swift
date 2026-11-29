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
        public var pitchSemitones = 0.0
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
    public var slideRange = 12.0
    public init() {}
    public var isValid: Bool {
        bendRange.isFinite && (0.5...24).contains(bendRange) &&
        slideRange.isFinite && (1...48).contains(slideRange) &&
        (!xyEnabled || xAxis == .off || yAxis == .off ||
         (xAxis != yAxis && !(Self.isPitch(xAxis) && Self.isPitch(yAxis))))
    }
    private static func isPitch(_ axis: Axis) -> Bool { axis == .slide || axis == .bend }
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
                result.pitchSemitones = pitchMode == .fretted ? pitch.rounded() : pitch
            case .bend: result.pitchSemitones = delta * bendRange
            case .vibrato: result.vibratoDepth = abs(delta)
            case .expression: result.expression = abs(delta)
            case .modulation: result.modulation = abs(delta)
            }
        }
        return result
    }
}
