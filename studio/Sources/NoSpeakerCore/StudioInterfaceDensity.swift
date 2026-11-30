/// Presentation preference only. Never modifies a performance configuration,
/// MIDI routing, device permissions, or output ownership.
public enum StudioInterfaceDensity: String, CaseIterable, Identifiable, Sendable {
    case basic = "Basic"
    case pro = "Pro"
    public var id: String { rawValue }
    public var expandsAdvancedByDefault: Bool { self == .pro }
    public func showsSession(active: Bool, needsAttention: Bool = false) -> Bool {
        self == .pro || active || needsAttention
    }
    public func showsCaptureControls(override: Bool?, armed: Bool, captured: Bool, recording: Bool = false) -> Bool {
        armed || captured || recording || (override ?? expandsAdvancedByDefault)
    }
}
