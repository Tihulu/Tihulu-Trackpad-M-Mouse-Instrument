/// After the router has reconciled held notes, a command still has its MIDI channel.
/// Split only patches in which that channel identifies exactly one remote player.
public struct RemotePlayerMIDIPlan: Equatable, Sendable {
    public enum Port: String, Sendable {
        case phone = "TIHULU Jam Phone"
        case tablet = "TIHULU Jam Tablet"
    }

    private let channels: [Int: Port]

    public init?(patch: InstrumentPatch) {
        guard patch.isValid else { return nil }
        var result: [Int: Port] = [:]
        for route in patch.routes {
            let port: Port
            switch route.source {
            case .phone: port = .phone
            case .tablet: port = .tablet
            default: return nil
            }
            let channel = route.destination.channel
            if let owner = result[channel], owner != port { return nil }
            result[channel] = port
        }
        guard result.values.contains(.phone), result.values.contains(.tablet) else { return nil }
        channels = result
    }

    public func port(for destination: SensorDestination) -> Port? {
        destination.isValid ? channels[destination.channel] : nil
    }
}
