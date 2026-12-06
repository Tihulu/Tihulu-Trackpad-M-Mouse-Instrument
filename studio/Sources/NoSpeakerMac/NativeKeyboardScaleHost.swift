#if os(macOS)
import Combine
import CoreMIDI
@preconcurrency import Dispatch
import Foundation
import NoSpeakerCore

/// One process-owned keyboard lane. A failed output release retains its ledger
/// for retry. An input port with uncertain disposal is never used again.
@MainActor
public final class NativeKeyboardScaleHost: ObservableObject {
    public struct Source: Identifiable, Hashable, Sendable {
        public let id: MIDIUniqueID
        let endpoint: MIDIEndpointRef
        public let name: String
    }

    public static let shared = NativeKeyboardScaleHost()
    public static let outputName = "Tihulu Keyboard Scale Out"
    public static let worldOutputName = "Tihulu World Keyboard MPE Out"
    public static let worldLogicOutputName = "Tihulu World Keyboard Logic Out"
    public struct PerformanceRoute {
        public let session: UUID
        public let target: KeyboardPerformanceTarget
        public let portName: String
        /// Zero-based wire channel for performance controls.
        public let channel: Int
    }
    @Published public private(set) var status = "Stopped"
    @Published public private(set) var occupied = false
    @Published public private(set) var inputUnavailable = false
    @Published public private(set) var outputCleanupPending = false
    private let standardOutput: ChordMIDIOutput
    private let worldOutput = ChordMIDIOutput(name: worldOutputName)
    private let worldLogicOutput = ChordMIDIOutput(name: worldLogicOutputName)
    private var worldSession = false
    private var nativeLogicSession = false
    private var worldPortName: String { nativeLogicSession ? Self.worldLogicOutputName : Self.worldOutputName }
    private var output: ChordMIDIOutput {
        worldSession ? (nativeLogicSession ? worldLogicOutput : worldOutput) : standardOutput
    }
    private let disposeInputPort: (MIDIPortRef) -> OSStatus
    private let releaseOutput: (SensorCommand) -> Bool
    private var port = MIDIPortRef()
    private var inbox: PhysicalKeyboardInbox?
    private var ingress: PhysicalKeyboardIngress?
    private var wake: DispatchSourceUserDataAdd?
    private var worker: Task<Void, Never>?
    private var terminations: [WorldLogicPerformanceOwner: (session: UUID, notify: (UUID) -> Void)] = [:]
    private var touchBarValues: [SensorDestination: LegacyContinuousOwners.Value] = [:]
    private convenience init() {
        let output = ChordMIDIOutput(name: Self.outputName)
        self.init(output: output, disposeInputPort: MIDIPortDispose, releaseOutput: output.send)
    }

    init(output: ChordMIDIOutput, disposeInputPort: @escaping (MIDIPortRef) -> OSStatus,
         releaseOutput: @escaping (SensorCommand) -> Bool) {
        self.standardOutput = output
        self.disposeInputPort = disposeInputPort
        self.releaseOutput = releaseOutput
    }

    static func identify(_ endpoint: MIDIEndpointRef, allowingIsolated allowed: MIDIEndpointRef = 0) -> Source? {
        var uid: MIDIUniqueID = 0
        var offline: Int32 = 0
        var name: Unmanaged<CFString>?
        guard endpoint != 0, endpoint == allowed || !MIDIProcessClient.shared.isIsolatedSource(endpoint),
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
            guard let words = LegacyMIDIEventReader.boundedMIDI1(in: list) else {
                inbox.retire()
                wake.add(data: 1)
                return
            }
            let result = inbox.offer(words, from: inbox.binding, at: DispatchTime.now().uptimeNanoseconds)
            if result != .ignored { wake.add(data: 1) }
        }
    }

    /// Publish this isolated source for DAW input selection before the player
    /// confirms routing. No input subscription, configuration messages or notes.
    public func prepareWorldOutput(nativeLogicSustain: Bool = false) {
        let selected = nativeLogicSustain ? worldLogicOutput : worldOutput
        let name = nativeLogicSustain ? Self.worldLogicOutputName : Self.worldOutputName
        prepareOutput(selected, name: name)
    }

    public func prepareStandardOutput() {
        prepareOutput(standardOutput, name: Self.outputName)
    }

    private func prepareOutput(_ selected: ChordMIDIOutput, name: String) {
        guard !occupied, !inputUnavailable else { return }
        do {
            try selected.open()
            status = "Select \(name) as the input on your receiving track."
        } catch { status = error.localizedDescription }
    }

    /// The same mapping driving MIDI, including after navigation and until cleanup succeeds.
    public var activeFilter: PhysicalKeyboardScaleLock? { ingress?.filter }
    public var sessionID: UUID? { inbox?.binding.generation }

    public func start(source: Source, filter: PhysicalKeyboardScaleLock, confirmedReleased: Bool, scaleDescription: String) {
        guard !occupied, !inputUnavailable else { return }
        guard sources().contains(source),
              let binding = PhysicalKeyboardIngress.Binding(generation: UUID(), sourceID: source.id,
                                                            group: 0, channel: filter.channel),
              let next = PhysicalKeyboardIngress(binding: binding, filter: filter, confirmedReleased: confirmedReleased)
        else { status = "Select an available source and release the keys and pedal."; return }
        let queue = PhysicalKeyboardInbox(ingress: next)
        worldSession = filter.usesWorldMPE
        nativeLogicSession = filter.usesNativeLogicSustain
        inbox = queue
        ingress = next
        occupied = true
        let signal = DispatchSource.makeUserDataAddSource(queue: .main)
        wake = signal
        signal.setEventHandler { [weak self] in
            guard let self, self.inbox === queue, self.wake != nil else { return }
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
        status = "\(source.name) · input channel \(filter.channel + 1) → \(worldSession ? worldPortName : Self.outputName) · \(scaleDescription)"
        worker = Task { @MainActor in
            while !Task.isCancelled {
                do { try await Task.sleep(for: .milliseconds(100)) } catch { return }
                guard !Task.isCancelled, self.inbox === queue else { return }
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

    @discardableResult
    public func updateWorldMap(_ filter: PhysicalKeyboardScaleLock, session: UUID, name: String) -> Bool {
        guard session == sessionID, !inputUnavailable, !outputCleanupPending, let binding = inbox?.binding,
              ingress?.updateWorldMap(filter, binding: binding) == true else { return false }
        status = "World keyboard · \(name) · input channel \(filter.channel + 1) → \(worldPortName)"
        return true
    }

    /// The original Scripter route remains distinguishable from native MPE.
    public var activeWorldLogicSessionID: UUID? {
        nativeLogicSession ? activeWorldPerformanceSessionID : nil
    }

    /// A Helper binds this exact explicitly armed World performance session,
    /// never a later keyboard or the unchanged legacy receiver.
    public var activeWorldPerformanceSessionID: UUID? {
        guard let route = performanceRoute, route.target == .world else { return nil }
        return route.session
    }

    public var activeWorldPerformancePortName: String? {
        activeWorldPerformanceSessionID == nil ? nil : worldPortName
    }

    public var performanceRoute: PerformanceRoute? {
        guard occupied, wake != nil, !inputUnavailable, !outputCleanupPending,
              let filter = ingress?.filter, !filter.retired,
              let target = filter.performanceTarget, let session = sessionID else { return nil }
        return PerformanceRoute(session: session, target: target,
            portName: target == .standard ? Self.outputName : worldPortName,
            channel: target == .standard ? filter.channel : 0)
    }

    @discardableResult
    public func replaceWorldLogicControls(_ owner: WorldLogicPerformanceOwner,
        values: [SensorDestination: LegacyContinuousOwners.Value], session: UUID,
        permits: () -> Bool = { true }) -> Bool {
        guard activeWorldPerformanceSessionID == session else { return false }
        return replaceAttachedControls(owner, values: values, session: session, permits: permits)
    }

    @discardableResult
    public func replaceAttachedControls(_ owner: WorldLogicPerformanceOwner,
        values: [SensorDestination: LegacyContinuousOwners.Value], session: UUID,
        permits: () -> Bool = { true }) -> Bool {
        guard performanceRoute?.session == session else { return false }
        let result = ingress?.replaceAttachedControls(owner, values: values, permits: permits, send: output.send)
        if result == .failed { finish("Keyboard control delivery failed."); return false }
        guard result == .delivered || result == .ignored else { return false }
        if owner == .touchBar { touchBarValues = values }
        return true
    }

    @discardableResult
    public func setWorldLogicPedal(_ owner: WorldLogicPerformanceOwner, value: Int, session: UUID) -> Bool {
        guard activeWorldPerformanceSessionID == session else { return false }
        return setAttachedPedal(owner, value: value, session: session)
    }

    @discardableResult
    public func setAttachedPedal(_ owner: WorldLogicPerformanceOwner, value: Int, session: UUID) -> Bool {
        guard performanceRoute?.session == session else { return false }
        let result = ingress?.setAttachedPedal(owner, value: value, send: output.send)
        if result == .failed { finish("Keyboard pedal delivery failed."); return false }
        return result == .delivered || result == .ignored
    }

    /// Both the physical and on-screen strips submit to the exact keyboard
    /// generation. A spring or a return to neutral relinquishes only its strip.
    public func setTouchBarControl(_ zone: TouchBarZone, position: Double, session: UUID) -> Bool {
        guard performanceRoute?.session == session, let command = zone.keyboardControl(at: position),
              let neutral = WorldLogicControlPolicy.neutral(for: command.destination) else { return false }
        let value: LegacyContinuousOwners.Value? = command.value == neutral ? nil : .init(command.value, neutral: neutral)
        if touchBarValues[command.destination] == value { return true }
        var next = touchBarValues
        next[command.destination] = value
        return replaceAttachedControls(.touchBar, values: next, session: session)
    }

    /// The physical pedal, a surface Helper and the gamepad retain their owners.
    public func releaseTouchBarControls(session: UUID) -> Bool {
        guard performanceRoute?.session == session,
              setAttachedPedal(.touchBar, value: 0, session: session),
              replaceAttachedControls(.touchBar, values: [:], session: session) else { return false }
        return true
    }

    /// One explicitly attached Helper, notified once when the keyboard retires.
    public func observeWorldHelperTermination(session: UUID, notify: @escaping (UUID) -> Void) -> Bool {
        guard activeWorldPerformanceSessionID == session else { return false }
        return observeHelperTermination(session: session, notify: notify)
    }

    public func observeHelperTermination(session: UUID, notify: @escaping (UUID) -> Void) -> Bool {
        observeTermination(of: .helper, session: session, notify: notify)
    }

    public func observeTermination(of owner: WorldLogicPerformanceOwner, session: UUID,
                                   notify: @escaping (UUID) -> Void) -> Bool {
        guard owner == .helper || owner == .touchBar,
              performanceRoute?.session == session, terminations[owner] == nil else { return false }
        terminations[owner] = (session, notify)
        return true
    }

    public func removeWorldHelperTermination(session: UUID) {
        guard activeWorldPerformanceSessionID == session else { return }
        removeHelperTermination(session: session)
    }

    public func removeHelperTermination(session: UUID) {
        removeTermination(of: .helper, session: session)
    }

    public func removeTermination(of owner: WorldLogicPerformanceOwner, session: UUID) {
        if terminations[owner]?.session == session { terminations.removeValue(forKey: owner) }
    }

    /// A Stop action from an earlier presentation cannot retire a replacement session.
    public func stop(session: UUID) {
        guard session == sessionID else { return }
        stop()
    }

    public func stop() { if occupied { finish("Stopped") } }

    private func finish(_ message: String) {
        let observers = terminations
        terminations.removeAll()
        touchBarValues.removeAll()
        defer { for observer in observers.values { observer.notify(observer.session) } }
        worker?.cancel()
        worker = nil
        inbox?.retire()
        wake?.cancel()
        wake = nil
        if port != 0 {
            let retiringPort = port
            port = 0
            if disposeInputPort(retiringPort) != noErr { inputUnavailable = true }
        }
        let released = ingress?.stop(send: worldSession ? output.send : releaseOutput) ?? true
        outputCleanupPending = !released
        guard released else {
            status = "Keyboard input stopped. Retry Stop to release remaining MIDI notes or sustain."
            return
        }
        ingress = nil
        inbox = nil
        occupied = false
        status = inputUnavailable
            ? "Keyboard input port closure unconfirmed. Quit and reopen Tihulu Instrument after other sessions finish."
            : message
    }
}
#endif
