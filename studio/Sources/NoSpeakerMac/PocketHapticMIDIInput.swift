#if os(macOS)
import CoreMIDI
import Foundation
import NoSpeakerCore

/// A destination chosen explicitly in the desktop Pocket receiver. The port
/// never subscribes to other instruments or sends received packets back out.
@MainActor
public final class PocketHapticMIDIInput {
    public static let name = "TIHULU Pocket Haptics"
    private var endpoint = MIDIEndpointRef()
    private var wake: DispatchSourceUserDataAdd?
    private var generation: UUID?

    public init() {}

    public func start(receive: @escaping @MainActor ([UInt8]) -> Void,
                      failed: @escaping @MainActor (String) -> Void) throws {
        stop()
        guard endpoint == 0 else { throw NativeStudioMIDIBridge.Failure.unavailable }
        let client = try MIDIProcessClient.shared.acquire()
        let inbox = StudioMIDIInbox()
        let wake = DispatchSource.makeUserDataAddSource(queue: .main)
        let token = UUID()
        generation = token
        self.wake = wake
        wake.setEventHandler { [weak self] in
            MainActor.assumeIsolated {
                guard let self, self.generation == token else { return }
                guard let words = inbox.drain() else {
                    self.stop()
                    failed("Pocket MIDI input overflowed or arrived late. Arm the route again.")
                    return
                }
                for word in words where word >> 24 == 0x20 {
                    guard self.generation == token else { return }
                    let status = UInt8(truncatingIfNeeded: word >> 16)
                    var bytes = [status, UInt8(truncatingIfNeeded: word >> 8)]
                    if ![0xc0, 0xd0].contains(status & 0xf0) { bytes.append(UInt8(truncatingIfNeeded: word)) }
                    if NativeStudioMIDIBridge.isChannelVoice(bytes) { receive(bytes) }
                }
            }
        }
        wake.resume()
        let status = Self.create(client: client, name: Self.name, endpoint: &endpoint, inbox: inbox, wake: wake)
        if let failure = LegacyRecoveryPolicy.endpointCreationFailure(status: status, handle: endpoint) {
            stop()
            throw MIDIHapticError.destination(failure)
        }
    }

    private nonisolated static func create(client: MIDIClientRef, name: String, endpoint: inout MIDIEndpointRef,
                                           inbox: StudioMIDIInbox, wake: DispatchSourceUserDataAdd) -> OSStatus {
        MIDIDestinationCreateWithProtocol(client, name as CFString, ._1_0, &endpoint) { @Sendable events, _ in
            inbox.offer(LegacyMIDIEventReader.boundedMIDI1(in: events))
            wake.add(data: 1)
        }
    }

    public func stop() {
        generation = nil
        wake?.cancel()
        wake = nil
        if endpoint != 0, MIDIEndpointDispose(endpoint) == noErr { endpoint = 0 }
    }
}
#endif
