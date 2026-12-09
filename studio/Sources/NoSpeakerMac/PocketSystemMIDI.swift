#if os(macOS)
import AppKit
import Combine
import CoreAudioKit
import CoreMIDI
import NoSpeakerCore

/// The macOS Bluetooth MIDI panel is shared by the embedded and native Pocket rooms.
@MainActor
public enum PocketBluetoothSetup {
    private static let panel = CABTLEMIDIWindowController()
    public static func open() {
        panel.showWindow(nil)
        panel.window?.makeKeyAndOrderFront(nil)
    }
}

/// A Pocket session owns only the notes, sustain and pitch it actually sent to
/// a selected CoreMIDI destination. Discovery alone does not open an output port.
@MainActor
public final class PocketSystemMIDI: ObservableObject {
    public struct Destination: Identifiable, Equatable, Sendable {
        public let id: String
        public let name: String
        let endpoint: MIDIEndpointRef
    }
    private struct Key: Hashable { let channel: UInt8; let note: UInt8 }
    private struct Held {
        var notes: [Key:Int] = [:]
        var sustain: Set<UInt8> = []
        var pitch: Set<UInt8> = []
        var empty: Bool { notes.isEmpty && sustain.isEmpty && pitch.isEmpty }
    }
    @Published public private(set) var destinations: [Destination] = []
    private var port = MIDIPortRef()
    private var owned: [String:Held] = [:]

    public init() {}

    static func identify(_ endpoint: MIDIEndpointRef) -> Destination? {
        var uid: MIDIUniqueID = 0, offline: Int32 = 0
        var label: Unmanaged<CFString>?
        guard endpoint != 0, MIDIObjectGetIntegerProperty(endpoint,kMIDIPropertyUniqueID,&uid) == noErr, uid != 0,
              MIDIObjectGetIntegerProperty(endpoint,kMIDIPropertyOffline,&offline) != noErr || offline == 0,
              MIDIObjectGetStringProperty(endpoint,kMIDIPropertyDisplayName,&label) == noErr, let label else { return nil }
        return .init(id:"destination-\(uid)",name:label.takeRetainedValue() as String,endpoint:endpoint)
    }
    public func refresh() {
        guard (try? MIDIProcessClient.shared.acquire()) != nil else { return }
        let all = (0..<MIDIGetNumberOfDestinations()).compactMap { Self.identify(MIDIGetDestination($0)) }
        let next = Dictionary(grouping:all,by:\.id).values.compactMap { $0.count == 1 ? $0[0] : nil }
            .sorted { ($0.name,$0.id) < ($1.name,$1.id) }
        guard next != destinations else { return }
        // A reconnected endpoint may reuse a display name or a unique ID.
        for old in destinations where !next.contains(where:{ $0.id == old.id && $0.endpoint == old.endpoint }) {
            owned.removeValue(forKey:old.id)
        }
        destinations = next
    }
    public var descriptors: [[String:String]] { destinations.map { ["id":$0.id,"name":$0.name] } }
    private func write(_ bytes: [UInt8], to dest: Destination) -> Bool {
        guard Self.identify(dest.endpoint)?.id == dest.id else { return false }
        if port == 0 {
            guard let client = try? MIDIProcessClient.shared.acquire(),
                  MIDIOutputPortCreate(client,"Pocket Studio selected output" as CFString,&port) == noErr, port != 0 else { return false }
        }
        var packets = MIDIPacketList()
        let first = MIDIPacketListInit(&packets)
        let added = bytes.withUnsafeBufferPointer {
            MIDIPacketListAdd(&packets,MemoryLayout<MIDIPacketList>.size,first,0,$0.count,$0.baseAddress!) != nil
        }
        return added && MIDISend(port,dest.endpoint,&packets) == noErr
    }
    @discardableResult
    public func send(_ bytes: [UInt8], to id: String) -> Bool {
        guard NativeStudioMIDIBridge.isChannelVoice(bytes), let dest = destinations.first(where:{ $0.id == id }) else { return false }
        let kind = bytes[0] & 0xf0, ch = bytes[0] & 15
        if kind == 0xb0 && [120,121,123].contains(bytes[1]) { return release(id,channel:ch) }
        guard write(bytes,to:dest) else { return false }
        var state = owned[id] ?? Held()
        if kind == 0x80 || kind == 0x90 {
            let key = Key(channel:ch,note:bytes[1])
            let count = (state.notes[key] ?? 0) + (kind == 0x90 && bytes[2] > 0 ? 1 : -1)
            state.notes[key] = count > 0 ? count : nil
        } else if kind == 0xb0 && bytes[1] == 64 {
            if bytes[2] >= 64 { state.sustain.insert(ch) } else { state.sustain.remove(ch) }
        } else if kind == 0xe0 {
            if bytes[1] == 0 && bytes[2] == 64 { state.pitch.remove(ch) } else { state.pitch.insert(ch) }
        }
        owned[id] = state.empty ? nil : state
        return true
    }
    @discardableResult
    public func release(_ id: String, channel: UInt8? = nil) -> Bool {
        guard var state = owned[id] else { return true }
        guard let dest = destinations.first(where:{ $0.id == id }), Self.identify(dest.endpoint)?.id == id else {
            owned.removeValue(forKey:id); return false
        }
        for ch in Array(state.sustain) where channel == nil || channel == ch {
            if write([0xb0 | ch,64,0],to:dest) { state.sustain.remove(ch) }
        }
        for (key,n) in state.notes where channel == nil || channel == key.channel {
            var left = n
            while left > 0 && write([0x80 | key.channel,key.note,0],to:dest) { left -= 1 }
            state.notes[key] = left == 0 ? nil : left
        }
        for ch in Array(state.pitch) where channel == nil || channel == ch {
            if write([0xe0 | ch,0,64],to:dest) { state.pitch.remove(ch) }
        }
        owned[id] = state.empty ? nil : state
        guard let channel else { return state.empty }
        return !state.sustain.contains(channel) && !state.pitch.contains(channel) && !state.notes.keys.contains { $0.channel == channel }
    }
    public func close() {
        for id in Array(owned.keys) { release(id) }
        if port != 0, MIDIPortDispose(port) == noErr { port = 0 }
    }
}
#endif
