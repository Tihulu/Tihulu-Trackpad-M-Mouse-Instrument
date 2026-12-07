#if os(macOS)
import Foundation
import AppKit
import SwiftUI
import NoSpeakerCore
import NoSpeakerMac

// The sink runs independently of the main actor. A stalled or sleeping host
// must not keep replaying the last physical snapshot indefinitely.
final class StudioRouteHeartbeat: @unchecked Sendable {
    private let lock = NSLock()
    private var last = ProcessInfo.processInfo.systemUptime
    private let maximumPause: Double

    init(maximumPause: Double = 1.0) { self.maximumPause = maximumPause }

    func touch() -> Bool {
        lock.lock(); defer { lock.unlock() }
        let now = ProcessInfo.processInfo.systemUptime
        let fresh = now - last <= maximumPause
        if fresh { last = now }
        return fresh
    }

    var permits: Bool {
        lock.lock(); defer { lock.unlock() }
        return ProcessInfo.processInfo.systemUptime - last <= maximumPause
    }
}

struct StudioRouteSignal: Equatable {
    var lastNote: Int?
    var lastChannel: Int?
    var lastButton: String?
    var inputCount = 0
    var driverAccepted = false
    var testState = StudioRouteTestState.idle
}

@MainActor
final class StudioLiveRoutes: ObservableObject {
    enum Input {
        case gamepad, pocket
        var source: HapticMixSource { self == .gamepad ? .gamepad : .pocketStudio }
    }

    @Published private(set) var gamepadSignal = StudioRouteSignal()
    @Published private(set) var pocketSignal = StudioRouteSignal()
    @Published private(set) var pocketArmed = false
    @Published private(set) var gamepadArmed = false
    @Published private(set) var pocketStatus = "Off"
    @Published private(set) var gamepadStatus = "Off"
    @Published private(set) var gamepads: [BuilderGamepadSource.Choice] = []
    @Published var selectedGamepad: UUID? {
        didSet {
            if oldValue != selectedGamepad && gamepadArmed { setGamepadArmed(false) }
        }
    }

    var ownsHaptics: Bool { !leases.isEmpty }
    private let reserve: @MainActor () throws -> SharedLiveNoteOutput
    private let releaseMixer: @MainActor () -> Void
    private let level: @MainActor () -> Double
    private let notifyOwner: @MainActor () -> Void
    private let pocket = PocketHapticMIDIInput()
    private let pads = BuilderGamepadSource()
    private let gamepadBackgroundOwner = UUID()
    private var gamepadButtons = StudioGamepadNotes()
    private var watchedButtons: Set<SensorSignal> = []
    private var signals: [HapticMixSource: StudioRouteSignal] = [:]
    private var lastSignalRefresh = -Double.infinity
    private var pocketNotes = StudioRouteNotes()
    private var mixer: SharedLiveNoteOutput?
    private var leases: [HapticMixSource: HapticMixLease] = [:]
    private var voices: [HapticMixSource: GamepadHapticVoices] = [:]
    private var sources: [HapticMixSource: UUID] = [:]
    private var heartbeat = StudioRouteHeartbeat()
    private var poll: Task<Void, Never>?
    private var activity: NSObjectProtocol?
    private var sleepObserver: NSObjectProtocol?

    init(reserve: @escaping @MainActor () throws -> SharedLiveNoteOutput,
         releaseMixer: @escaping @MainActor () -> Void,
         level: @escaping @MainActor () -> Double,
         notifyOwner: @escaping @MainActor () -> Void) {
        self.reserve = reserve
        self.releaseMixer = releaseMixer
        self.level = level
        self.notifyOwner = notifyOwner
    }

    func refreshGamepads() {
        let available = pads.refresh()
        if gamepads != available { gamepads = available }
        if let selectedGamepad, !gamepads.contains(where: { $0.id == selectedGamepad }) {
            if gamepadArmed { stopGamepad("Controller disconnected. Select a controller and arm again.") }
            self.selectedGamepad = nil
        } else if selectedGamepad == nil && gamepads.count == 1 {
            selectedGamepad = gamepads.first?.id
        }
    }

    func setPocketArmed(_ enabled: Bool) {
        guard enabled else { stopPocket("Off"); return }
        guard !pocketArmed else { return }
        do {
            let token = try begin(.pocketStudio)
            try pocket.start(receive: { [weak self] bytes in
                guard let self, self.sources[.pocketStudio] == token else { return }
                let commands = self.pocketNotes.receive(bytes)
                let silence = bytes.count == 3 && bytes[0] & 0xf0 == 0xb0 &&
                    (bytes[1] == 120 || ([7, 11].contains(bytes[1]) && bytes[2] == 0))
                self.apply(commands, from: .pocketStudio, discardPendingAttacks: silence)
            }, failed: { [weak self] message in
                guard let self, self.sources[.pocketStudio] == token else { return }
                self.stopPocket(message)
            })
            pocketStatus = "Listening on TIHULU Pocket Haptics"
            pocketArmed = true
            notifyOwner()
            startPolling()
        } catch {
            stopPocket(error.localizedDescription)
        }
    }

    func setGamepadArmed(_ enabled: Bool) {
        guard enabled else { stopGamepad("Off"); return }
        guard !gamepadArmed else { return }
        refreshGamepads()
        guard let id = selectedGamepad else {
            gamepadStatus = "Select a paired controller."
            return
        }
        do {
            let token = try begin(.gamepad)
            guard let frame = pads.inspect(choice: id) else {
                stopGamepad("Controller disconnected. Select a controller and arm again.")
                refreshGamepads()
                return
            }
            _ = gamepadButtons.receive(frame)
            watchedButtons = pads.watchFaceButtons(choice: id) { [weak self] button, pressed in
                guard let self, self.sources[.gamepad] == token, self.heartbeat.permits,
                      let bytes = self.gamepadButtons.receive(button: button, pressed: pressed) else { return }
                self.receiveGamepadNote(bytes)
            }
            StudioGamepadBackgroundMonitoring.shared.acquire(gamepadBackgroundOwner)
            gamepadArmed = true
            notifyOwner()
            gamepadStatus = "Listening for A, B, X or Y."
            startPolling()
        } catch {
            stopGamepad(error.localizedDescription)
        }
    }

    private func begin(_ source: HapticMixSource) throws -> UUID {
        let output = try reserve()
        if mixer == nil { heartbeat = StudioRouteHeartbeat() }
        mixer = output
        let token = UUID()
        let gate = heartbeat
        let lease = try output.begin(source, admitted: { gate.permits }) { [weak self] message in
            Task { @MainActor in
                guard let self, self.sources[source] == token else { return }
                if source == .gamepad { self.stopGamepad(message) }
                else { self.stopPocket(message) }
            }
        }
        sources[source] = token
        leases[source] = lease
        voices[source] = GamepadHapticVoices()
        signals[source] = StudioRouteSignal()
        publishSignal(source)
        return token
    }

    private func apply(_ commands: [SensorCommand], from source: HapticMixSource, discardPendingAttacks: Bool = false) {
        guard !commands.isEmpty || discardPendingAttacks, let lease = leases[source], var voice = voices[source] else { return }
        for command in commands {
            if command.destination.kind == .note, command.value > 0 {
                let note = command.destination.number
                signals[source]?.lastNote = note
                signals[source]?.lastChannel = command.destination.channel + 1
                signals[source]?.inputCount += 1
                if source == .gamepad { signals[source]?.lastButton = StudioGamepadNotes.buttonName(for: note) }
            }
            voice.apply(command)
            if let attack = voice.attackFrame(command) {
                mixer?.update(lease, frame: attack, level: level(), attack: true)
            }
        }
        voices[source] = voice
        mixer?.update(lease, frame: voice.frame(), level: level(), discardPendingAttacks: discardPendingAttacks)
    }

    func updateLevel() {
        for (source, lease) in leases {
            mixer?.update(lease, frame: voices[source]?.frame(), level: level(), discardPendingAttacks: true)
        }
    }

    func testTrackpad(_ input: Input) {
        let source = input.source
        guard let mixer, let lease = leases[source] else { return }
        signals[source]?.testState = mixer.testTrackpad(lease, level: level())
        publishSignal(source)
    }

    private func receiveGamepadNote(_ bytes: [UInt8]) {
        let velocity = bytes[0] == 0x90 ? Int(bytes[2]) : 0
        apply([SensorCommand(.init(.note, channel: 0, number: Int(bytes[1])), value: velocity)], from: .gamepad)
    }

    private func publishSignal(_ source: HapticMixSource) {
        let signal = signals[source] ?? StudioRouteSignal()
        if source == .gamepad {
            if gamepadSignal != signal { gamepadSignal = signal }
        } else if pocketSignal != signal {
            pocketSignal = signal
        }
    }

    // Input and output keep their own timing. Only repaint when evidence changes,
    // and at most ten times per second during a performance.
    private func refreshSignals() {
        let now = ProcessInfo.processInfo.systemUptime
        guard now - lastSignalRefresh >= 0.1 else { return }
        lastSignalRefresh = now
        for (source, lease) in leases {
            if let receipt = mixer?.receipt(for: lease) {
                signals[source]?.driverAccepted = receipt.performanceAccepted
                signals[source]?.testState = receipt.testState
            }
            publishSignal(source)
        }
    }

    private func startPolling() {
        guard poll == nil else { return }
        activity = ProcessInfo.processInfo.beginActivity(options: .userInitiatedAllowingIdleSystemSleep,
                                                        reason: "Live trackpad instrument input")
        let gate = heartbeat
        sleepObserver = NSWorkspace.shared.notificationCenter.addObserver(
            forName: NSWorkspace.willSleepNotification, object: nil, queue: .main
        ) { [weak self] _ in
            MainActor.assumeIsolated {
                guard let self, self.heartbeat === gate else { return }
                self.stopAll()
            }
        }
        poll = Task { @MainActor [weak self] in
            while !Task.isCancelled {
                guard let delay = self?.pollInputs() else { return }
                do { try await Task.sleep(for: .milliseconds(delay)) } catch { return }
            }
        }
    }

    private func pollInputs() -> Int {
        guard heartbeat.touch() else {
            let reason = "Input paused. Arm the route again."
            if pocketArmed { stopPocket(reason) }
            if gamepadArmed { stopGamepad(reason) }
            return 100
        }
        if pocketArmed {
            let releases = pocketNotes.expire(now: ProcessInfo.processInfo.systemUptime)
            apply(releases, from: .pocketStudio)
        }
        if gamepadArmed {
            // Read a snapshot without replacing any existing Studio's handler.
            guard let id = selectedGamepad, let frame = pads.inspect(choice: id) else {
                stopGamepad("Controller disconnected. Select a controller and arm again.")
                refreshGamepads()
                return 100
            }
            let messages = gamepadButtons.receive(frame, ignoring: watchedButtons)
            for bytes in messages { receiveGamepadNote(bytes) }
        }
        refreshSignals()
        // An event-driven controller only needs periodic disconnect checks.
        return gamepadArmed && watchedButtons.count < 4 ? 8 : 100
    }

    private func release(_ source: HapticMixSource, failed: Bool) {
        sources.removeValue(forKey: source)
        if let lease = leases.removeValue(forKey: source) { mixer?.release(lease) }
        voices.removeValue(forKey: source)
        if failed, var signal = signals[source] {
            // Keep the last received note visible when the sink fails on its
            // first write, even if the next visual refresh has not run yet.
            signal.driverAccepted = false
            signal.testState = .unavailable
            signals[source] = signal
        } else {
            signals.removeValue(forKey: source)
        }
        publishSignal(source)
        if leases.isEmpty {
            poll?.cancel()
            poll = nil
            if let activity { ProcessInfo.processInfo.endActivity(activity); self.activity = nil }
            if let sleepObserver {
                NSWorkspace.shared.notificationCenter.removeObserver(sleepObserver)
                self.sleepObserver = nil
            }
            mixer = nil
            releaseMixer()
        }
    }

    private func stopPocket(_ status: String) {
        pocket.stop()
        pocketNotes = .init()
        release(.pocketStudio, failed: status != "Off")
        if pocketArmed { pocketArmed = false; notifyOwner() }
        pocketStatus = status
    }

    private func stopGamepad(_ status: String) {
        pads.stopWatchingFaceButtons()
        watchedButtons.removeAll()
        StudioGamepadBackgroundMonitoring.shared.release(gamepadBackgroundOwner)
        gamepadButtons = .init()
        release(.gamepad, failed: status != "Off")
        if gamepadArmed { gamepadArmed = false; notifyOwner() }
        gamepadStatus = status
    }

    func stopAll() {
        stopPocket("Off")
        stopGamepad("Off")
    }
}
#endif
