#if os(macOS)
import Foundation
import AppKit
import SwiftUI
import NoSpeakerCore
import NoSpeakerMac

// The sink runs independently of the main actor. A stalled or sleeping host
// must not keep replaying the last physical snapshot indefinitely.
private final class StudioRouteHeartbeat: @unchecked Sendable {
    private let lock = NSLock()
    private var last = ProcessInfo.processInfo.systemUptime
    private static let maximumPause = 1.0

    func touch() -> Bool {
        lock.lock(); defer { lock.unlock() }
        let now = ProcessInfo.processInfo.systemUptime
        let fresh = now - last <= Self.maximumPause
        if fresh { last = now }
        return fresh
    }

    var permits: Bool {
        lock.lock(); defer { lock.unlock() }
        return ProcessInfo.processInfo.systemUptime - last <= Self.maximumPause
    }
}

@MainActor
final class StudioLiveRoutes: ObservableObject {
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
        gamepads = pads.refresh()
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
        guard let id = selectedGamepad, let frame = pads.inspect(choice: id) else {
            gamepadStatus = "Select a paired controller."
            return
        }
        do {
            _ = try begin(.gamepad)
            _ = gamepadButtons.receive(frame)
            StudioGamepadBackgroundMonitoring.shared.acquire(gamepadBackgroundOwner)
            gamepadArmed = true
            notifyOwner()
            gamepadStatus = "A · C4, B · D4, X · E4, Y · G4"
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
        return token
    }

    private func apply(_ commands: [SensorCommand], from source: HapticMixSource, discardPendingAttacks: Bool = false) {
        guard !commands.isEmpty || discardPendingAttacks, let lease = leases[source], var voice = voices[source] else { return }
        for command in commands {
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
            let messages = gamepadButtons.receive(frame)
            for bytes in messages {
                let velocity = bytes[0] == 0x90 ? Int(bytes[2]) : 0
                apply([SensorCommand(.init(.note, channel: 0, number: Int(bytes[1])), value: velocity)], from: .gamepad)
            }
        }
        return gamepadArmed ? 8 : 100
    }

    private func release(_ source: HapticMixSource) {
        sources.removeValue(forKey: source)
        if let lease = leases.removeValue(forKey: source) { mixer?.release(lease) }
        voices.removeValue(forKey: source)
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
        release(.pocketStudio)
        if pocketArmed { pocketArmed = false; notifyOwner() }
        pocketStatus = status
    }

    private func stopGamepad(_ status: String) {
        StudioGamepadBackgroundMonitoring.shared.release(gamepadBackgroundOwner)
        gamepadButtons = .init()
        release(.gamepad)
        if gamepadArmed { gamepadArmed = false; notifyOwner() }
        gamepadStatus = status
    }

    func stopAll() {
        stopPocket("Off")
        stopGamepad("Off")
    }
}
#endif
