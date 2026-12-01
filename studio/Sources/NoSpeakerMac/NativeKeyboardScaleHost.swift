#if os(macOS)
import Combine
import CoreMIDI
@preconcurrency import Dispatch
import Foundation
import NoSpeakerCore

/// One process-owned keyboard lane. A failed cleanup retains the ingress and
/// its endpoint for an explicit retry. The output stays stable for DAW routing.
@MainActor
public final class NativeKeyboardScaleHost: ObservableObject {
    public struct Source: Identifiable, Hashable, Sendable {
        public let id: MIDIUniqueID
        let endpoint: MIDIEndpointRef
        public let name: String
    }

    public static let shared = NativeKeyboardScaleHost()
    public static let outputName = "Tihulu Keyboard Scale Out"
    @Published public private(set) var status = "Stopped"
    @Published public private(set) var occupied = false
    private let output = ChordMIDIOutput(name: NativeKeyboardScaleHost.outputName)
    private var port = MIDIPortRef()
    private var inbox: PhysicalKeyboardInbox?
    private var ingress: PhysicalKeyboardIngress?
    private var wake: DispatchSourceUserDataAdd?
    private var worker: Task<Void, Never>?
    private init() {}

    static func identify(_ endpoint: MIDIEndpointRef) -> Source? {
        var uid: MIDIUniqueID = 0
        var offline: Int32 = 0
        var name: Unmanaged<CFString>?
        guard endpoint != 0, !MIDIProcessClient.shared.isIsolatedSource(endpoint),
              MIDIObjectGetIntegerProperty(endpoint, kMIDIPropertyUniqueID, &uid) == noErr, uid != 0,
              MIDIObjectGetIntegerProperty(endpoint, kMIDIPropertyOffline, &offline) != noErr || offline == 0,
              MIDIObjectGetStringProperty(endpoint, kMIDIPropertyDisplayName, &name) == noErr,
              let name else { return nil }
        return Source(id: uid, endpoint: endpoint, name: name.takeRetainedValue() as String)
    }

    public func sources() -> [Source] {
        let count = MIDIGetNumberOfSources()
        guard count <= 256 else { return [] }
        return (0..<count).compactMap { Self.identify(MIDIGetSource($0)) }
    }

    private nonisolated static func makePort(client: MIDIClientRef, port: inout MIDIPortRef,
                                              inbox: PhysicalKeyboardInbox, wake: DispatchSourceUserDataAdd) -> OSStatus {
        MIDIInputPortCreateWithProtocol(client, "Keyboard scale input" as CFString, ._1_0, &port) { @Sendable list, _ in
            defer { wake.add(data: 1) }
            guard let words = LegacyMIDIEventReader.boundedMIDI1(in: list) else { inbox.retire(); return }
            _ = inbox.offer(words, from: inbox.binding, at: DispatchTime.now().uptimeNanoseconds)
        }
    }

    public var sessionID: UUID? { inbox?.binding.generation }

    public func start(source: Source, filter: PhysicalKeyboardScaleLock, confirmedReleased: Bool, scaleDescription: String) {
        guard !occupied else { return }
        guard sources().contains(source),
              let binding = PhysicalKeyboardIngress.Binding(generation: UUID(), sourceID: source.id,
                                                            group: 0, channel: filter.channel),
              let next = PhysicalKeyboardIngress(binding: binding, filter: filter, confirmedReleased: confirmedReleased)
        else { status = "Select an available source and release the keys and pedal."; return }
        let queue = PhysicalKeyboardInbox(binding: binding)
        inbox = queue
        ingress = next
        occupied = true
        let signal = DispatchSource.makeUserDataAddSource(queue: .main)
        wake = signal
        signal.setEventHandler { [weak self] in
            guard let self, self.inbox === queue else { return }
            self.consume(queue, source: source)
        }
        signal.activate()
        do {
            let client = try MIDIProcessClient.shared.acquire()
            try output.open()
            guard Self.makePort(client: client, port: &port, inbox: queue, wake: signal) == noErr, port != 0,
                  Self.identify(source.endpoint) == source,
                  MIDIPortConnectSource(port, source.endpoint, nil) == noErr
            else { finish("Could not connect the selected input."); return }
        } catch { finish(error.localizedDescription); return }
        status = "\(source.name) → \(Self.outputName) · channel \(filter.channel + 1) · \(scaleDescription)"
        worker = Task { @MainActor in
            while !Task.isCancelled {
                do { try await Task.sleep(for: .milliseconds(100)) } catch { return }
                guard Self.identify(source.endpoint) == source else { finish("Selected input disconnected."); return }
            }
        }
    }

    private func consume(_ queue: PhysicalKeyboardInbox, source: Source) {
        guard Self.identify(source.endpoint) == source else { finish("Selected input disconnected."); return }
        guard case .words(let words) = queue.drain(now: DispatchTime.now().uptimeNanoseconds)
        else { finish("Input expired or overflowed."); return }
        for word in words {
            if ingress?.receive(word: word, from: queue.binding, send: output.send) == .failed {
                finish("MIDI delivery failed."); return
            }
        }
    }

    /// A Stop action from an earlier presentation cannot retire a replacement session.
    public func stop(session: UUID) {
        guard session == sessionID else { return }
        stop()
    }

    public func stop() { if occupied { finish("Stopped") } }

    private func finish(_ message: String) {
        worker?.cancel()
        worker = nil
        inbox?.retire()
        wake?.cancel()
        wake = nil
        if port != 0, MIDIPortDispose(port) == noErr { port = 0 }
        let released = ingress?.stop(send: output.send) ?? true
        guard released, port == 0 else { status = "Cleanup pending · retry Stop"; return }
        ingress = nil
        inbox = nil
        occupied = false
        status = message
    }
}
#endif
