/// In-memory draft only. Never persists or starts a runtime.
public struct BuilderDraftSession: Sendable {
    private var savedBaseline: InstrumentPatch?
    private var pending: InstrumentPatch?
    public private(set) var activeRemotePatch: InstrumentPatch?
    public init() {}

    public mutating func remember(_ draft: InstrumentPatch, saved: InstrumentPatch) {
        if draft == saved { clear(); return }
        savedBaseline = saved
        pending = draft
    }

    /// A changed saved instrument invalidates the old session draft instead
    /// of silently applying it over a newer saved patch.
    public mutating func resume(saved: InstrumentPatch) -> InstrumentPatch {
        if let activeRemotePatch { return activeRemotePatch }
        guard savedBaseline == saved, let pending else { clear(); return saved }
        return pending
    }

    /// Keep a snapshot for the running listener only after input configuration succeeds.
    /// The editable draft survives navigating away and stopping from another screen.
    public mutating func admitRemote(_ draft: InstrumentPatch, saved: InstrumentPatch,
                                     configure: () throws -> Void) rethrows {
        try configure()
        remember(draft, saved: saved)
        activeRemotePatch = draft
    }

    public mutating func endRemoteRun() { activeRemotePatch = nil }

    public mutating func clear() { savedBaseline = nil; pending = nil }
}
