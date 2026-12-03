import Foundation

extension AirDrumKitLayout {
    /// Preserve all existing routes, including custom/layered targets and
    /// hidden slots. Geometry is separate from route authorization.
    public func missingSlots(in patch: InstrumentPatch, source: SensorSource) -> [Int] {
        guard isValid, source == .phone || source == .tablet else { return [] }
        return visibleSlots.filter { slot in
            !patch.routes.contains { $0.source == source && $0.signal == RemoteDrumPads.signals[slot] }
        }
    }

    /// Prepare a draft only. This never starts a listener, device or output.
    public func preparing(_ patch: InstrumentPatch, source: SensorSource) -> InstrumentPatch? {
        guard isValid, patch.isValid, source == .phone || source == .tablet else { return nil }
        let missing = missingSlots(in: patch, source: source)
        guard patch.routes.count + missing.count <= SensorRouter.maxMappings else { return nil }
        let factory = RemoteDrumPads.routes(source: source)
        var next = patch
        next.airDrumKitLayout = self
        next.routes.append(contentsOf: missing.map { factory[$0] })
        return next.isValid && PhysicalPatchRuntime.supports(next, allowRemote: true) ? next : nil
    }
}
