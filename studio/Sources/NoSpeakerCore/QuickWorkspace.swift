/// Declarative quick-start choices. No hardware or MIDI side effects.
public enum QuickWorkspace: String, CaseIterable, Identifiable, Sendable {
    case solo = "Solo Haptic"
    case logic = "Logic Instrument"
    case hybrid = "Trackpad + Mouse Helper"
    case reverse = "Mouse + Trackpad Helper"
    case drums = "GM Drum Kit"

    public var id: String { rawValue }
    public var usesDAW: Bool { self == .logic || usesExpressionHelper }
    public var usesExpressionHelper: Bool { self == .hybrid || self == .reverse }
    public var instrumentUsesMouse: Bool { self == .reverse }
    public var helperUsesMouse: Bool { self == .hybrid }
    public var touchPressureExpression: Bool { !usesExpressionHelper }
    public var usesDrums: Bool { self == .drums }
    public var detail: String {
        switch self {
        case .solo: "Trackpad melody, local haptic output."
        case .logic: "Trackpad melody routed to your DAW."
        case .hybrid: "Trackpad plays notes; Magic Mouse controls expression."
        case .reverse: "Magic Mouse plays notes; Trackpad controls expression."
        case .drums: "Trackpad GM percussion, 16 pads, local haptics."
        }
    }
    public var nextStep: String {
        switch self {
        case .solo, .drums: "Press Start in Touch Instrument when ready. Local haptics require a compatible Force Touch trackpad."
        case .logic: "Enable the MIDI Bridge on the MIDI / Logic page, select NoSpeaker Touch MIDI Out in your DAW, then start Touch Instrument."
        case .hybrid, .reverse: "Start Touch Instrument, then open MIDI Helper and explicitly start the second device. Both use MIDI channel 1 and the Helper owns CC11 expression."
        }
    }
}
