#if os(macOS)
import Foundation
import CoreMIDI
import NoSpeakerCore

/// Explicit dedicated Ready Songs virtual source, no physical destination or
/// sensor registration. One process-owned recovery record; never auto-rearm.
@MainActor
public final class NativeReadySongMIDIHost {
    public static let shared = NativeReadySongMIDIHost()
    private let host: TrackpadSongEndpointHost
    private var watchdog: Task<Void, Never>?

    private init() {
        host = TrackpadSongEndpointHost(backend: .init(
            create: { Self.create($0) }, owns: { Self.matches($0) },
            send: { Self.send($0, command: $1) }, dispose: { Self.dispose($0) }
        ), clock: { DispatchTime.now().uptimeNanoseconds })
    }

    public var status: TrackpadSongEndpointHost.Status { host.status }
    @discardableResult
    public func open(phrase: TrackpadSongMIDIPhrase, loop: Bool = false,
                     receiptTimeoutNS: UInt64, freshnessNS: UInt64) -> TrackpadSongEndpointHost.Status {
        let result = host.open(phrase: phrase, loop: loop, receiptTimeoutNS: receiptTimeoutNS, freshnessNS: freshnessNS)
        reconcileWatchdog()
        return result
    }
    @discardableResult
    public func frame(token: UUID, sequence: UInt64, observedAt: UInt64, contacts: [Int],
                      valid: Bool = true) -> TrackpadSongEndpointHost.Status {
        let result = host.frame(token: token, sequence: sequence, observedAt: observedAt, contacts: contacts, valid: valid)
        reconcileWatchdog()
        return result
    }
    @discardableResult
    public func stop(token: UUID) -> TrackpadSongEndpointHost.Status {
        let result = host.stop(token: token)
        reconcileWatchdog()
        return result
    }
    private func reconcileWatchdog() {
        guard host.status.phase == .live, let token = host.status.token else {
            watchdog?.cancel(); watchdog = nil; return
        }
        guard watchdog == nil else { return }
        watchdog = Task { @MainActor [weak self] in
            while !Task.isCancelled {
                do { try await Task.sleep(for: .milliseconds(25)) } catch { return }
                guard let self, !Task.isCancelled, self.host.status.token == token else { return }
                _ = self.host.poll(token: token)
                if self.host.status.phase != .live { self.watchdog = nil; return }
            }
        }
    }

    private static func create(_ name: String) -> TrackpadSongEndpointHost.Creation? {
        guard let client = try? MIDIProcessClient.shared.acquire() else { return nil }
        var source = MIDIEndpointRef()
        let result = MIDISourceCreate(client, name as CFString, &source)
        guard source != 0 else { return nil }
        MIDIProcessClient.shared.registerIsolatedSource(source)
        var uid: Int32 = 0
        let identified = MIDIObjectGetIntegerProperty(source, kMIDIPropertyUniqueID, &uid)
        let endpoint = TrackpadSongEndpointHost.Endpoint(handle: source, uniqueID: uid, name: name)
        return .init(endpoint: endpoint, succeeded: result == noErr && identified == noErr && matches(endpoint))
    }
    private static func matches(_ endpoint: TrackpadSongEndpointHost.Endpoint) -> Bool {
        var actual: Int32 = 0
        guard endpoint.handle != 0, endpoint.uniqueID != 0,
              MIDIObjectGetIntegerProperty(endpoint.handle, kMIDIPropertyUniqueID, &actual) == noErr,
              actual == endpoint.uniqueID else { return false }
        var label: Unmanaged<CFString>?
        guard MIDIObjectGetStringProperty(endpoint.handle, kMIDIPropertyName, &label) == noErr,
              let label else { return false }
        return label.takeRetainedValue() as String == endpoint.name
    }
    private static func send(_ endpoint: TrackpadSongEndpointHost.Endpoint, command: SensorCommand) -> Bool {
        let key = command.destination
        guard key.kind == .note, key.isValid, (0...127).contains(command.value) else { return false }
        let bytes = [UInt8((command.value == 0 ? 0x80 : 0x90) | key.channel), UInt8(key.number), UInt8(command.value)]
        var list = MIDIPacketList()
        let packet = MIDIPacketListInit(&list)
        let added = bytes.withUnsafeBufferPointer { buffer in
            MIDIPacketListAdd(&list, MemoryLayout<MIDIPacketList>.size, packet,
                              0, buffer.count, buffer.baseAddress!) != nil
        }
        return added && MIDIReceived(endpoint.handle, &list) == noErr
    }
    private static func dispose(_ endpoint: TrackpadSongEndpointHost.Endpoint) -> Bool {
        guard MIDIEndpointDispose(endpoint.handle) == noErr else { return false }
        MIDIProcessClient.shared.unregisterIsolatedSource(endpoint.handle)
        return true
    }
}
#endif
