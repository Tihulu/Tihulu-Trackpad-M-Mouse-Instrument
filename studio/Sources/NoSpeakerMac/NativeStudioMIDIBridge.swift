#if os(macOS)
import CoreMIDI
@preconcurrency import Dispatch
import Foundation
import NoSpeakerCore

/// One output per studio for the life of the process. Logic's selected source survives a window
/// close or reload. An interrupted document only silences the channels it touched on this source.
@MainActor
final class StudioMIDIRoute {
    private let openOutput: () throws -> Void
    private let write: ([UInt8]) -> Bool
    private(set) var owner: UUID?
    private var channels: Set<UInt8> = []
    private var held: Set<UInt16> = []

    init(open: @escaping () throws -> Void, send: @escaping ([UInt8]) -> Bool) {
        openOutput = open
        write = send
    }

    func open(_ session: UUID) throws {
        if owner == session { return }
        guard owner == nil, release() else { throw NativeStudioMIDIBridge.Failure.unavailable }
        try openOutput()
        owner = session
    }

    func send(_ bytes: [UInt8], owner session: UUID) -> Bool {
        guard owner == session, NativeStudioMIDIBridge.isChannelVoice(bytes) else { return false }
        let channel = bytes[0] & 15, kind = bytes[0] & 0xf0
        channels.insert(channel)
        let key = UInt16(channel) << 8 | UInt16(bytes[1])
        if kind == 0x90 && bytes[2] > 0 { held.insert(key) }
        guard write(bytes) else {
            close(session)
            return false
        }
        if kind == 0x80 || (kind == 0x90 && bytes[2] == 0) { held.remove(key) }
        return true
    }

    func close(_ session: UUID) {
        guard owner == session else { return }
        owner = nil
        _ = release()
    }

    private func release() -> Bool {
        for channel in channels.sorted() {
            var ok = write([0xb0 | channel, 64, 0])
            let keys = held.filter { UInt8($0 >> 8) == channel }
            for key in keys {
                if write([0x80 | channel, UInt8(key & 127), 0]) { held.remove(key) }
                else { ok = false }
            }
            for bytes: [UInt8] in [[0xb0 | channel,123,0],[0xb0 | channel,120,0],
                                    [0xb0 | channel,121,0],[0xe0 | channel,0,64]] {
                if !write(bytes) { ok = false }
            }
            if ok { channels.remove(channel) }
        }
        return channels.isEmpty
    }
}

/// One bounded queue per selected source. CoreMIDI's receive thread never calls WebKit or creates
/// an unbounded series of tasks. When data is lost, retire the subscription and notify the page.
final class StudioMIDIInbox: @unchecked Sendable {
    private let lock = NSLock()
    private var words: [UInt32] = []
    private var oldest: UInt64?
    private var failed = false
    func offer(_ batch: [UInt32]?) {
        lock.lock(); defer { lock.unlock() }
        guard !failed, let batch, batch.count <= 256 - words.count else {
            failed = true; words.removeAll(); return
        }
        if !batch.isEmpty && oldest == nil { oldest = DispatchTime.now().uptimeNanoseconds }
        words.append(contentsOf: batch)
    }
    func drain() -> [UInt32]? {
        lock.lock(); defer { lock.unlock() }
        if let oldest, DispatchTime.now().uptimeNanoseconds - oldest > PhysicalKeyboardInbox.maximumAgeNS { failed = true }
        defer { words.removeAll(keepingCapacity:true); oldest = nil }
        return failed ? nil : words
    }
}

@MainActor
public final class NativeStudioMIDIBridge {
    enum Failure: LocalizedError {
        case unavailable, invalid
        var errorDescription: String? {
            switch self {
            case .unavailable: return "The studio MIDI port is unavailable. Reconnect your MIDI input or reopen the studio."
            case .invalid: return "Invalid studio MIDI request."
            }
        }
    }
    private struct Input {
        let source: NativeKeyboardScaleHost.Source
        let port: MIDIPortRef
        let inbox: StudioMIDIInbox
        let wake: DispatchSourceUserDataAdd
    }
    private static var routes: [String: StudioMIDIRoute] = [:]
    private static var outputs: [String: ChordMIDIOutput] = [:]
    private static let camera = "Tihulu Hand Studio Out", gamepad = "Tihulu Gamepad Studio Out"
    private var cameraSource: MIDIEndpointRef {
        guard name == Self.gamepad, Self.routes[Self.camera]?.owner != nil else { return 0 }
        return Self.outputs[Self.camera]?.registeredEndpoint ?? 0
    }
    private static var pocketPrograms = PocketMIDIProgramContext()
    public static var pocketInstrumentContext: [String: Any] {
        ["programs": pocketPrograms.programs.map {
            ["channel": $0.channel, "program": $0.program, "bankMSB": $0.bankMSB, "bankLSB": $0.bankLSB]
        }]
    }
    private func pocketInputKey(_ id: String) -> String { session.uuidString + "/" + id }
    private static var retiredPorts: [MIDIPortRef] = []
    private let name: String
    private let tracksPocketPrograms: Bool
    private let session = UUID()
    private let route: StudioMIDIRoute
    private var inputs: [String: Input] = [:]
    private var known: [String: NativeKeyboardScaleHost.Source] = [:]
    private var watch: Task<Void,Never>?
    private let systemDestinations: PocketSystemMIDI?
    public var onOutputsChanged: (([[String:String]]) -> Void)?
    public var onReceive: ((String,[UInt8]) -> Void)?
    public var onPortsChanged: (([[String:String]]) -> Void)?

    public init(outputName: String, pocketSystemOutputs: Bool = false, tracksPocketPrograms: Bool = false) {
        systemDestinations = pocketSystemOutputs ? PocketSystemMIDI() : nil
        name = outputName
        self.tracksPocketPrograms = tracksPocketPrograms
        if let existing = Self.routes[outputName] { route = existing }
        else {
            let output = ChordMIDIOutput(name:outputName)
            let new = StudioMIDIRoute(open:{ try output.open() }, send:output.sendChannelVoice)
            Self.routes[outputName] = new
            Self.outputs[outputName] = output
            route = new
        }
    }

    /// Native instruments can publish notes without subscribing to external inputs.
    public func openOutputOnly() throws { try route.open(session) }

    public func sendOutput(_ bytes: [UInt8]) -> Bool { route.send(bytes, owner: session) }

    public func handle(_ message: [String: Any]) throws -> Any {
        switch message["op"] as? String {
        case "open":
            try route.open(session)
            refresh(notify:false)
            if watch == nil {
                watch = Task { @MainActor [weak self] in
                    while !Task.isCancelled {
                        do { try await Task.sleep(for:.seconds(1)) } catch { return }
                        guard let self else { return }
                        self.refresh(notify:true)
                    }
                }
            }
            return ["output":["id":"studio-out","name":name],"inputs":descriptors(),"outputs":systemDestinations?.descriptors ?? []] as [String:Any]
        case "destinations":
            guard route.owner == session, let systemDestinations else { throw Failure.unavailable }
            systemDestinations.refresh()
            return systemDestinations.descriptors
        case "send":
            guard route.owner == session, let id = message["id"] as? String,
                  let bytes = Self.decode(message["bytes"]) else { throw Failure.invalid }
            if id == "studio-out" { return route.send(bytes,owner:session) }
            guard let systemDestinations else { throw Failure.invalid }
            return systemDestinations.send(bytes,to:id)
        case "input":
            guard route.owner == session, let id = message["id"] as? String,
                  let flag = message["enabled"] as? NSNumber, CFGetTypeID(flag) == CFBooleanGetTypeID() else { throw Failure.invalid }
            if flag.boolValue { try connect(id) } else { disconnect(id) }
            return true
        case "close":
            close()
            return true
        default: throw Failure.invalid
        }
    }

    nonisolated static func isChannelVoice(_ bytes: [UInt8]) -> Bool {
        guard let status = bytes.first, (0x80...0xef).contains(status) else { return false }
        let kind = status & 0xf0
        return bytes.count == ((kind == 0xc0 || kind == 0xd0) ? 2 : 3) && bytes.dropFirst().allSatisfy { $0 < 128 }
    }
    nonisolated static func decode(_ value: Any?) -> [UInt8]? {
        guard let values = value as? [NSNumber], (2...3).contains(values.count) else { return nil }
        let bytes = values.compactMap { n -> UInt8? in
            guard CFGetTypeID(n) != CFBooleanGetTypeID() else { return nil }
            return UInt8(exactly:n.doubleValue)
        }
        return bytes.count == values.count && isChannelVoice(bytes) ? bytes : nil
    }

    private func descriptors() -> [[String:String]] {
        known.keys.sorted().compactMap { id in known[id].map { ["id":id,"name":$0.name] } }
    }
    private func refresh(notify: Bool) {
        if let systemDestinations {
            let previous = systemDestinations.destinations
            systemDestinations.refresh()
            if notify && previous != systemDestinations.destinations { onOutputsChanged?(systemDestinations.descriptors) }
        }
        var sources = NativeKeyboardScaleHost.shared.sources()
        // Only a live, process-owned Hand Studio source can feed Gamepad Studio. Neither
        // instrument consumes itself; Gamepad → Hand is excluded to keep the route acyclic.
        let camera = cameraSource
        if camera != 0, let source = NativeKeyboardScaleHost.identify(camera,allowingIsolated:camera) { sources.append(source) }
        let grouped = Dictionary(grouping:sources) { "source-\($0.id)" }
        let next = grouped.compactMapValues { $0.count == 1 ? $0[0] : nil }
        guard next != known else { return }
        for (id, input) in inputs where next[id] != input.source { disconnect(id) }
        known = next
        if notify { onPortsChanged?(descriptors()) }
    }
    private func connect(_ id: String) throws {
        Self.retiredPorts = Self.retiredPorts.filter { MIDIPortDispose($0) != noErr }
        guard Self.retiredPorts.isEmpty else { throw Failure.unavailable }
        refresh(notify:true)
        guard let source = known[id] else { throw Failure.unavailable }
        if inputs[id]?.source == source { return }
        let client = try MIDIProcessClient.shared.acquire()
        let inbox = StudioMIDIInbox()
        let wake = DispatchSource.makeUserDataAddSource(queue:.main)
        var port = MIDIPortRef()
        let result = Self.makePort(client,&port,inbox,wake)
        wake.setEventHandler { [weak self] in self?.deliver(id, from:inbox) }
        wake.activate()
        guard result == noErr, port != 0, NativeKeyboardScaleHost.identify(source.endpoint,allowingIsolated:cameraSource) == source,
              MIDIPortConnectSource(port,source.endpoint,nil) == noErr else {
            wake.cancel()
            Self.dispose(port)
            throw Failure.unavailable
        }
        inputs[id] = Input(source:source,port:port,inbox:inbox,wake:wake)
        if tracksPocketPrograms { Self.pocketPrograms.select(pocketInputKey(id)) }
    }
    nonisolated private static func makePort(_ client: MIDIClientRef, _ port: inout MIDIPortRef,
                                              _ inbox: StudioMIDIInbox, _ wake: DispatchSourceUserDataAdd) -> OSStatus {
        MIDIInputPortCreateWithProtocol(client,"Tihulu Studio keyboard" as CFString,._1_0,&port) { @Sendable events,_ in
            inbox.offer(LegacyMIDIEventReader.boundedMIDI1(in:events))
            wake.add(data:1)
        }
    }
    private static func dispose(_ port: MIDIPortRef) {
        if port != 0, MIDIPortDispose(port) != noErr { retiredPorts.append(port) }
    }
    private func disconnect(_ id: String) {
        guard let input = inputs.removeValue(forKey:id) else { return }
        if Self.pocketPrograms.source == pocketInputKey(id) { Self.pocketPrograms.select(nil) }
        input.wake.cancel()
        Self.dispose(input.port)
    }
    private func deliver(_ id: String, from inbox: StudioMIDIInbox) {
        guard let input = inputs[id], input.inbox === inbox, route.owner == session else { return }
        guard let words = inbox.drain(), NativeKeyboardScaleHost.identify(input.source.endpoint,allowingIsolated:cameraSource) == input.source else {
            disconnect(id)
            known.removeValue(forKey:id)
            onPortsChanged?(descriptors())
            return
        }
        for word in words {
            // MIDI 1.0 input is reported to these single-group studios only on UMP group zero.
            guard (word >> 24) == 0x20 else { continue }
            let status = UInt8((word >> 16) & 255)
            var bytes = [status,UInt8((word >> 8) & 255)]
            if ![0xc0,0xd0].contains(status & 0xf0) { bytes.append(UInt8(word & 255)) }
            if Self.isChannelVoice(bytes) {
                if tracksPocketPrograms { Self.pocketPrograms.receive(bytes,from:pocketInputKey(id)) }
                onReceive?(id,bytes)
            }
        }
    }
    public func close() {
        watch?.cancel()
        watch = nil
        for id in Array(inputs.keys) { disconnect(id) }
        known.removeAll()
        systemDestinations?.close()
        route.close(session)
    }
}
#endif
