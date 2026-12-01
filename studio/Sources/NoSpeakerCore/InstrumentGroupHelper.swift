import Foundation

/// Append one opt-in control to an existing instrument port. This changes
/// the draft only. Source binding, network pairing and hardware arming stay
/// in the normal group lifecycle.
public enum InstrumentGroupHelper: String, CaseIterable, Sendable {
    case trackpad = "Trackpad Y · expression"
    case mouse = "Magic Mouse contact · sustain"
    case xbox = "Xbox player 1 right trigger · sustain"
    case phone = "Phone pedalboard · expression"
    case tablet = "Tablet pedalboard · filter"
    case bar = "Touch Bar ribbon · modulation"
    case lid = "Compatible lid angle · filter"

    private var assignment: (source: SensorSource, signal: SensorSignal, target: SensorDestination) {
        switch self {
        case .trackpad: (.trackpad, .y, .init(.controlChange, number: 11))
        case .mouse: (.magicMouse, .contact, .init(.sustain))
        case .xbox: (.gamepad1, .padRT, .init(.sustain))
        case .phone: (.phone, .pedalExpression, .init(.controlChange, number: 11))
        case .tablet: (.tablet, .pedalWah, .init(.controlChange, number: 74))
        case .bar: (.touchBar, .x, .init(.controlChange, number: 1))
        case .lid: (.lid, .angle, .init(.controlChange, number: 74))
        }
    }

    public func isAssigned(in group: PerformanceInstrumentGroup) -> Bool {
        let a = assignment
        return group.patch.routes.contains { $0.source == a.source && $0.signal == a.signal }
    }

    /// Keep a musician's existing signal assignment and channel. Use the
    /// configured group's channel explicitly instead of assuming channel 1.
    public func adding(to profile: PerformanceGroupProfile, group id: UUID,
                       channel: Int) -> PerformanceGroupProfile? {
        guard profile.isValid, (0...15).contains(channel),
              let index = profile.groups.firstIndex(where: { $0.id == id }) else { return nil }
        let routes = profile.groups[index].patch.routes
        let a = assignment
        guard routes.contains(where: { $0.destination.channel == channel }),
              !isAssigned(in: profile.groups[index]) else { return nil }
        var target = a.target
        target.channel = channel
        let route = SensorMapping(id: "helper-\(a.source.rawValue)-\(a.signal.rawValue)", source: a.source,
                                  signal: a.signal, destination: target, priority: 10,
                                  response: target.kind == .controlChange && target.number == 11 ? .init(release: 1) : nil)
        var next = profile
        next.groups[index].patch.routes.append(route)
        guard next.isValid, PerformanceGroupGamepadSession.supports(next, allowSurfaces: true,
            allowScalars: true, allowCamera: true, allowRemote: true) else { return nil }
        return next
    }
}
