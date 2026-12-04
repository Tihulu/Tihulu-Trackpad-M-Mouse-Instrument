#if os(macOS)
import NoSpeakerCore

/// Like the Builder source, these isolated endpoints are retained for DAW track selection.
/// No events can be dispatched until both endpoints open and a plan is armed.
@MainActor
public final class RemotePlayerMIDIOutputs {
    private let phone = ChordMIDIOutput(name: RemotePlayerMIDIPlan.Port.phone.rawValue)
    private let tablet = ChordMIDIOutput(name: RemotePlayerMIDIPlan.Port.tablet.rawValue)

    public init() {}

    public func open() throws {
        try phone.open()
        try tablet.open()
    }

    public func send(_ command: SensorCommand, plan: RemotePlayerMIDIPlan) -> Bool {
        guard let port = plan.port(for: command.destination) else { return false }
        switch port {
        case .phone: return phone.send(command)
        case .tablet: return tablet.send(command)
        }
    }
}
#endif
