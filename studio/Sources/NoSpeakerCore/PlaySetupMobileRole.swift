/// A small, task-oriented entry into the existing mobile presets. Preparing a
/// role produces an editable draft only; it grants no connection or output.
public enum PlaySetupMobileRole: String, CaseIterable, Identifiable, Sendable {
    case notes, drums, helper

    public var id: String { rawValue }

    public var title: String {
        switch self {
        case .notes: "Play notes"
        case .drums: "Play drum pads"
        case .helper: "Control another instrument"
        }
    }

    public var detail: String {
        switch self {
        case .notes: "Eight note strips in C major, plus sustain. You can change the notes after setup."
        case .drums: "Eight touch pads for a drum kit on MIDI channel 10."
        case .helper: "A pedalboard for effects and sustain. Play the notes on a separate instrument."
        }
    }

    public var firstAction: String {
        switch self {
        case .notes: "On the paired device, open Play → Piano, choose Note strips, then tap a strip."
        case .drums: "On the paired device, open Play → Drum pads and tap a pad."
        case .helper: "On the paired device, open Play → Effects & pedals and move a control while playing your instrument."
        }
    }

    public func patch(source: SensorSource) -> InstrumentPatch? {
        guard source == .phone || source == .tablet else { return nil }
        switch self {
        case .notes:
            let preset: MusicianQuickStart = source == .phone ? .phoneExpression : .tabletExpression
            return preset.patch()
        case .drums, .helper:
            let preset: BuilderRouteTools.MobilePreset = self == .drums ? .drums : .pedals
            let device = source == .phone ? "Phone" : "Tablet"
            let name = device + (self == .drums ? " drum pads" : " MIDI Helper")
            guard let patch = try? preset.appending(to: InstrumentPatch(name: name), source: source),
                  PhysicalPatchRuntime.supports(patch, allowRemote: true) else { return nil }
            return patch
        }
    }
}
