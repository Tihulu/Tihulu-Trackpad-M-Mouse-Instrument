/// Declarative quick-start choices. No hardware or MIDI side effects.
public enum QuickWorkspace: String, CaseIterable, Identifiable, Sendable {
    case solo = "Solo Haptic"
    case logic = "Logic Instrument"
    case hybrid = "Trackpad + Mouse Helper"
    case reverse = "Mouse + Trackpad Helper"
    case drums = "GM Drum Kit"

    public var id: String { rawValue }
    /// Keep the legacy raw value as the stable identifier; present the shared DAW workflow by name.
    public var displayTitle: String { self == .logic ? "DAW Instrument" : rawValue }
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
        guard usesDAW else {
            return "Press Start in Touch Instrument when ready. Local haptics require a compatible Force Touch trackpad."
        }
        let receiver = "Enable the MIDI Bridge in \(StudioMode.midi.navigationTitle). In your DAW, select a software-instrument track and set its input to NoSpeaker Touch MIDI Out."
        if usesExpressionHelper {
            return receiver + " Start Touch Instrument, then open MIDI Helper and start the second device. Both use channel 1. The Helper controls CC11 expression."
        }
        return receiver + " Start Touch Instrument and play the trackpad."
    }
}
