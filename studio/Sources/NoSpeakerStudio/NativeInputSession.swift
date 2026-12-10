#if os(macOS)
import AppKit
import SwiftUI
import AVFoundation
@preconcurrency import GameController
import NoSpeakerCore
import NoSpeakerMac

/// One native instrument, with its own physical input, persistent MIDI endpoint and cleanup ledger.
@MainActor
final class NativeInputSession: ObservableObject {
    typealias Configuration = StudioController.NativeStudioRun
    typealias ControllerPulse = (strong: Double, weak: Double, milliseconds: Double)
    enum TakeEvent { case start(InstrumentPatch), command(SensorCommand), end(interrupted: Bool) }

    let midiPortName: String
    @Published private(set) var run: Configuration?
    @Published private(set) var status = "Off"
    @Published private(set) var lastMessage: String?
    @Published private(set) var hand: AirHandSample?
    @Published private(set) var cameraStatus = "Camera off"
    @Published private(set) var sharesDrumVibration = false
    @Published private(set) var drumVibrationRecipients: Set<UUID> = []
    @Published private(set) var unavailableVibrationRecipients: Set<UUID> = []
    @Published private(set) var hasPendingCleanup = false
    @Published private(set) var driverAccepted = false
    @Published private(set) var testState: StudioRouteTestState = .idle
    @Published private(set) var panelNoteRange: MIDIPanelNoteRange?
    private(set) var sendsMIDI = false
    var sendsHaptics: Bool { motorLease != nil }
    var cameraIsRetiring: Bool { retiringCamera.map { !$0.isStopped } ?? false }
    var panelSession: UUID? { token }
    var panelChannels: [Int] { Array(Set(run?.patch.routes.map(\.destination.channel) ?? [])).sorted() }
    var panelRangeAvailable: Bool { run?.preset != .drums }

    private let midi: ChordMIDIOutput
    private var sendMIDI: (SensorCommand) -> Bool
    private let lifecycleChanged: () -> Void
    private let record: (TakeEvent) -> Void
    private let level: () -> Double
    private let clock: () -> Double
    private var runtime = PhysicalPatchRuntime()
    private var ledger = PatchOutputLedger()
    private var panelControls = MIDIPanelControlState()
    private var panelLedger = MIDIPanelOutputLedger()
    private let preferences: UserDefaults?
    private var rangeKey: String { "TihuluInstrument.NativeMIDIPanelRange." + midiPortName }
    private var token: UUID?
    private var camera: BuilderCameraSource?
    private var retiringCamera: BuilderCameraSource?
    private var cameraOrientation = AirControlOrientation.upright
    private var mirrorX = false
    private var gate = AirTrackingGate()
    private var lastFrame: Double = 0
    private var hasFrame = false
    private var gamepad: BuilderGamepadSource?
    private struct ControllerOutput {
        let motor: StudioControllerMotor
        let disconnectObserver: NSObjectProtocol
    }
    private var playingController: UUID?
    private var controllerOutputs: [UUID: ControllerOutput] = [:]
    private var pendingControllerPulse: ControllerPulse?
    private var motor: SharedLiveNoteOutput?
    private var motorLease: HapticMixLease?
    private var voices = GamepadHapticVoices()
    private var heartbeat: StudioRouteHeartbeat?
    private var watchdog: Task<Void, Never>?
    private var sleepObserver: NSObjectProtocol?

    init(midiPortName: String, level: @escaping () -> Double,
         lifecycleChanged: @escaping () -> Void, record: @escaping (TakeEvent) -> Void = { _ in },
         clock: @escaping () -> Double = { ProcessInfo.processInfo.systemUptime }, preferences: UserDefaults? = .standard) {
        self.midiPortName = midiPortName
        let output = ChordMIDIOutput(name: midiPortName)
        self.midi = output
        self.sendMIDI = output.send
        self.record = record
        self.level = level
        self.lifecycleChanged = lifecycleChanged
        self.clock = clock
        self.preferences = preferences
        if let data = preferences?.data(forKey: "TihuluInstrument.NativeMIDIPanelRange." + midiPortName) {
            panelNoteRange = try? JSONDecoder().decode(MIDIPanelNoteRange.self, from: data)
        }
    }

    func refuse(_ reason: String) {
        if run == nil { status = reason }
    }

    private func configure(_ configuration: Configuration, midiEnabled: Bool) throws {
        try ledger.configure(configuration.patch)
        try runtime.configure(configuration.patch)
        token = UUID()
        panelControls = MIDIPanelControlState()
        for route in configuration.patch.routes where route.destination.kind != .note {
            let neutral = route.response?.releaseValue(for: route.destination)
                ?? ContinuousResponse.defaultRelease(route.destination)
            _ = panelControls.receive(.init(route.destination, value: neutral))
        }
        sendsMIDI = midiEnabled
        lastMessage = nil
        run = configuration
    }

    func startCamera(_ configuration: Configuration, midiEnabled: Bool, deviceID: String,
                     orientation: AirControlOrientation, mirrorX: Bool) {
        guard run == nil, !hasPendingCleanup, !cameraIsRetiring else { return }
        switch BuilderCameraSource.authorization {
        case .authorized: break
        case .notDetermined:
            status = "Grant camera permission, then start explicitly again."
            AVCaptureDevice.requestAccess(for: .video) { _ in }
            return
        default:
            status = "Camera permission denied or restricted. Check System Settings."
            return
        }
        do {
            sendMIDI = midi.send
            if midiEnabled { try midi.open() }
            try configure(configuration, midiEnabled: midiEnabled)
            retiringCamera = nil
            let source = BuilderCameraSource()
            camera = source
            cameraOrientation = orientation
            self.mirrorX = mirrorX
            lastFrame = clock()
            hasFrame = false
            gate.reset()
            status = "Camera starting. Move your hand into view."
            cameraStatus = status
            source.start(deviceID: deviceID)
            record(.start(configuration.patch))
            startWatchdog()
            lifecycleChanged()
        } catch { stop(reason: error.localizedDescription) }
    }

    func startGamepad(_ configuration: Configuration, midiEnabled: Bool,
                      input: BuilderGamepadSource, choice: UUID,
                      controllerVibration: Bool = false,
                      reserveMotor: (() throws -> SharedLiveNoteOutput)?) {
        guard run == nil, !hasPendingCleanup else { return }
        guard input.bind(required: [.gamepad1], choices: [.gamepad1: choice]) else {
            input.stop()
            status = "Controller disconnected. Select a controller and arm again."
            return
        }
        do {
            sendMIDI = midi.send
            if midiEnabled { try midi.open() }
            try configure(configuration, midiEnabled: midiEnabled)
            gamepad = input
            playingController = choice
            setControllerVibration(controllerVibration)
            guard let token else { return }
            if let reserveMotor {
                let output = try reserveMotor()
                let freshness = StudioRouteHeartbeat(maximumPause: PhysicalPatchRuntime.timeout)
                motor = output
                heartbeat = freshness
                motorLease = try output.begin(.gamepad, admitted: { freshness.permits }) { [weak self] message in
                    Task { @MainActor in
                        guard let self, self.token == token else { return }
                        self.stop(reason: message)
                    }
                }
            }
            StudioGamepadBackgroundMonitoring.shared.acquire(token)
            // Timestamp the initial snapshot after any slow port acquisition.
            let receipt = clock()
            guard let frame = input.read(.gamepad1) else {
                stop(reason: "Controller disconnected. Select a controller and arm again.")
                return
            }
            status = "Listening for the selected controller."
            record(.start(configuration.patch))
            receiveGamepad(frame, receipt: receipt)
            guard self.token == token else { return }
            input.beginEventsWithReceipt { [weak self] _, frame, receipt in
                guard let self, self.token == token else { return }
                self.receiveGamepad(frame, receipt: receipt)
            }
            startWatchdog()
            lifecycleChanged()
        } catch {
            input.stop()
            stop(reason: error.localizedDescription)
        }
    }

    func setDrumSharing(_ share: Bool, input: UUID?, enabled: Bool) {
        if share, !sharesDrumVibration, drumVibrationRecipients.isEmpty, let input {
            drumVibrationRecipients.insert(input)
        }
        sharesDrumVibration = share
        setControllerVibration(enabled)
    }

    func setDrumRecipient(_ id: UUID, selected: Bool, enabled: Bool) {
        if selected {
            guard drumVibrationRecipients.count < 4 else { return }
            drumVibrationRecipients.insert(id)
        } else {
            drumVibrationRecipients.remove(id)
        }
        setControllerVibration(enabled)
    }

    func pruneDrumRecipients(connected: Set<UUID>) {
        // Called after an explicit device refresh while the room is stopped.
        drumVibrationRecipients.formIntersection(connected)
    }

    func setControllerVibration(_ enabled: Bool) {
        pendingControllerPulse = nil
        var targets: Set<UUID> = []
        if enabled, run?.preset == .drums, let playingController {
            targets = sharesDrumVibration ? drumVibrationRecipients : [playingController]
        }
        for id in Set(controllerOutputs.keys).subtracting(targets) { removeControllerOutput(id) }
        var unavailable: Set<UUID> = []
        for id in targets where controllerOutputs[id] == nil {
            guard let controller = gamepad?.connectedController(for: id),
                  let motor = StudioControllerMotor(controller: controller) else {
                unavailable.insert(id)
                continue
            }
            let observer = NotificationCenter.default.addObserver(forName: .GCControllerDidDisconnect,
                object: controller, queue: .main) { [weak self, weak motor] _ in
                MainActor.assumeIsolated {
                    guard let self, let motor, self.controllerOutputs[id]?.motor === motor else { return }
                    self.removeControllerOutput(id)
                    self.unavailableVibrationRecipients.insert(id)
                }
            }
            controllerOutputs[id] = ControllerOutput(motor: motor, disconnectObserver: observer)
        }
        unavailableVibrationRecipients = unavailable
    }

    private func removeControllerOutput(_ id: UUID) {
        guard let output = controllerOutputs.removeValue(forKey: id) else { return }
        NotificationCenter.default.removeObserver(output.disconnectObserver)
        output.motor.reset()
    }

    private func startWatchdog() {
        guard let token else { return }
        sleepObserver = NSWorkspace.shared.notificationCenter.addObserver(forName: NSWorkspace.willSleepNotification,
            object: nil, queue: .main) { [weak self] _ in
            MainActor.assumeIsolated {
                guard let self, self.token == token else { return }
                self.stop(reason: "Mac is sleeping. Start the instrument again after wake.")
            }
        }
        watchdog = Task { [weak self] in
            while !Task.isCancelled {
                do { try await Task.sleep(for: .milliseconds(20)) } catch { return }
                guard let self, self.token == token else { return }
                self.tick()
            }
        }
    }

    private func tick() {
        if let heartbeat, !heartbeat.touch() {
            stop(reason: "Controller input timed out. Start the instrument again.")
            return
        }
        if let camera {
            guard BuilderCameraSource.authorization == .authorized else {
                stop(reason: "Camera permission denied or restricted. Check System Settings.")
                return
            }
            for event in camera.drain() {
                guard run != nil else { return }
                switch event {
                case .frame(let sample, let receipt): receiveHand(sample, receipt: receipt)
                case .ready: cameraStatus = "Camera running · show configured hands"
                case .fault(let reason): stop(reason: reason); return
                default: break // Quick camera presets request a single hand.
                }
            }
            let elapsed = clock() - lastFrame
            if elapsed >= (hasFrame ? 2 : 8) {
                stop(reason: "Camera stopped delivering fresh frames. Start the instrument again.")
                return
            }
            if elapsed >= PhysicalPatchRuntime.timeout, hand != nil {
                gate.reset()
                hand = nil
                cameraStatus = "Tracking lost · controls released"
            }
        } else if let gamepad {
            let receipt = clock()
            receiveGamepad(gamepad.read(.gamepad1), receipt: receipt)
        }
        guard run != nil else { return }
        let releases = runtime.expire(now: clock())
        deliver(releases)
        if let pulse = pendingControllerPulse {
            pendingControllerPulse = nil
            for (id, output) in controllerOutputs {
                if !output.motor.play(strong: pulse.strong, weak: pulse.weak, milliseconds: pulse.milliseconds) {
                    removeControllerOutput(id)
                    unavailableVibrationRecipients.insert(id)
                }
            }
        }
        if let motorLease, let receipt = motor?.receipt(for: motorLease) {
            if driverAccepted != receipt.performanceAccepted { driverAccepted = receipt.performanceAccepted }
            if testState != receipt.testState { testState = receipt.testState }
        }
    }

    func testTrackpad() {
        guard let motor, let motorLease else { return }
        testState = motor.testTrackpad(motorLease, level: level())
    }

    func receiveHand(_ sample: AirHandSample?, receipt: Double) {
        guard run?.preset.isCamera == true else { return }
        let now = clock()
        guard PhysicalPatchRuntime.admitsPhysicalReceipt(receipt, now: now) else {
            stop(reason: "Camera frames expired. Start the instrument again.")
            return
        }
        lastFrame = receipt
        hasFrame = true
        let oriented = sample?.oriented(cameraOrientation, mirrorX: mirrorX)
        let accepted = gate.accept(oriented, at: receipt, now: now)
        if hand != accepted { hand = accepted }
        let label = accepted != nil ? "Hand tracked" : "Waiting for a hand"
        if cameraStatus != label { cameraStatus = label }
        let commands = runtime.receiveHand(accepted, hostTime: receipt, now: now)
        deliver(commands, receipt: receipt)
    }

    func receiveGamepad(_ frame: GamepadFrame?, receipt: Double) {
        guard run?.preset.isController == true else { return }
        if runtime.isRetiredGamepadReceipt(.gamepad1, receipt: receipt) { return }
        let now = clock()
        guard PhysicalPatchRuntime.admitsPhysicalReceipt(receipt, now: now) else {
            stop(reason: "Controller input timed out. Start the instrument again.")
            return
        }
        if frame == nil, gamepad?.isBound(.gamepad1) != true {
            stop(reason: "Controller disconnected. Select a controller and arm again.")
            return
        }
        let commands = runtime.receiveGamepad(source: .gamepad1, frame: frame, now: now, hostTime: receipt)
        let next = runtime.isGamepadArmed(.gamepad1) ? "Listening for the selected controller."
            : "Release all buttons and triggers, then center both sticks."
        if status != next { status = next }
        deliver(commands, receipt: receipt)
    }

    private func deliver(_ commands: [SensorCommand], receipt: Double? = nil, fromPanel: Bool = false) {
        guard !commands.isEmpty else { return }
        var fence = receipt.map { PhysicalReceiptSendFence(receipt: $0, maximumAge: PhysicalPatchRuntime.timeout) }
        let result = PhysicalReceiptCommandBatch.dispatch(commands, fence: &fence, now: clock) { received in
            if received.destination.kind == .note, received.value > 0,
               panelRangeAvailable, let range = panelNoteRange,
               !range.contains(Double(received.destination.number)) { return true }
            guard let command = fromPanel ? received : panelControls.receive(received) else { return true }
            if sendsMIDI {
                let delivered = fromPanel
                    ? panelLedger.deliver(command, neutral: panelNeutral(command.destination), send: sendMIDI)
                    : ledger.deliver(command, send: sendMIDI)
                guard delivered else { return false }
            }
            if let motor, let motorLease {
                voices.apply(command)
                if let attack = voices.attackFrame(command) {
                    motor.update(motorLease, frame: attack, level: level(), attack: true)
                }
            }
            record(.command(command))
            return true
        }
        guard result == .completed else {
            stop(reason: result == .expired ? "Input expired during delivery. Start the instrument again." : "MIDI delivery failed. Check DAW.")
            return
        }
        if let motor, let motorLease { motor.update(motorLease, frame: voices.frame(), level: level()) }
        // Coalesce rapid attacks until the next 20 ms watchdog tick. The physical input
        // callback never waits for a haptic engine to start before sending MIDI.
        if !controllerOutputs.isEmpty {
            pendingControllerPulse = Self.controllerDrumPulse(commands, merging: pendingControllerPulse)
        }
        if let last = commands.last { lastMessage = BuilderCommandMonitor.updated([], attempted: [last]).first }
    }

    static func controllerDrumPulse(_ commands: [SensorCommand], merging pending: ControllerPulse? = nil) -> ControllerPulse? {
        var strong = pending?.strong ?? 0, weak = pending?.weak ?? 0, milliseconds = pending?.milliseconds ?? 0
        for command in commands where command.destination.kind == .note && command.destination.isValid
                && (1...127).contains(command.value) {
            // The native drum room uses 80% motor gain, as on first launch in the full editor.
            let intensity = 0.8
            let boost = max(0, (intensity - 0.5) * 2)
            let minimumHitLevel = 0.20
            let level = intensity * (minimumHitLevel + (1 - minimumHitLevel) * Double(command.value) / 127)
            let low = [35, 36, 41, 43, 45].contains(command.destination.number)
            strong = max(strong, level * (low ? 1 : 0.24 + 0.36 * boost))
            weak = max(weak, level * (low ? 0.28 + 0.32 * boost : 1))
            milliseconds = max(milliseconds, ((low ? 76.0 : 42.0) * (1 + 0.4 * boost)).rounded())
        }
        return milliseconds == 0 ? nil : (strong, weak, milliseconds)
    }

    private func panelNeutral(_ destination: SensorDestination) -> Int {
        if let route = run?.patch.routes.first(where: { $0.destination == destination }) {
            return route.response?.releaseValue(for: destination) ?? ContinuousResponse.defaultRelease(destination)
        }
        return MIDIPanelControlState.rest(destination)
    }

    @discardableResult
    func sendPanel(_ command: SensorCommand, owner: UUID, session: UUID, release: Bool = false) -> Bool {
        guard token == session, run != nil, sendsMIDI,
              panelChannels.contains(command.destination.channel), MIDIPanelControlState.admits(command) else { return false }
        if let output = panelControls.receive(command, owner: owner, release: release) {
            deliver([output], fromPanel: true)
        }
        return token == session && run != nil
    }

    func releasePanel(_ owner: UUID, session: UUID) {
        guard token == session, run != nil else { return }
        deliver(panelControls.release(owner), fromPanel: true)
    }

    @discardableResult
    func setPanelRange(_ range: MIDIPanelNoteRange?, session: UUID) -> Bool {
        guard token == session, let configuration = run, panelRangeAvailable else { return false }
        if range == panelNoteRange { return true }
        // Retire old notes and re-arm the same frozen mapping. Camera/gamepad
        // gestures must regain their normal neutral gate after the explicit edit.
        let heldPedals = panelControls.current.filter { $0.destination.kind == .sustain && $0.value >= 64 }
        deliver(heldPedals.map { .init($0.destination, value: 0) }, fromPanel: true)
        guard token == session, run != nil else { return false }
        deliver(runtime.stop())
        guard token == session, run != nil else { return false }
        deliver(heldPedals.map { .init($0.destination, value: panelControls.value($0.destination)) }, fromPanel: true)
        guard token == session, run != nil else { return false }
        do { try runtime.configure(configuration.patch) }
        catch { stop(reason: error.localizedDescription); return false }
        gate.reset(); hand = nil
        panelNoteRange = range
        if let range, let data = try? JSONEncoder().encode(range) { preferences?.set(data, forKey: rangeKey) }
        else { preferences?.removeObject(forKey: rangeKey) }
        return true
    }

    func updateLevel() {
        if let motor, let motorLease {
            motor.update(motorLease, frame: voices.frame(), level: level(), discardPendingAttacks: true)
        }
    }

    func stop(reason: String? = nil) {
        let previous = token
        token = nil
        watchdog?.cancel()
        watchdog = nil
        if let sleepObserver { NSWorkspace.shared.notificationCenter.removeObserver(sleepObserver) }
        sleepObserver = nil
        setControllerVibration(false)
        gamepad?.stop()
        gamepad = nil
        playingController = nil
        if let previous { StudioGamepadBackgroundMonitoring.shared.release(previous) }
        if let camera {
            retiringCamera = camera
            camera.stop()
        }
        camera = nil
        hand = nil
        gate.reset()
        cameraStatus = "Camera off"
        if let motorLease { motor?.release(motorLease) }
        motorLease = nil
        motor = nil
        driverAccepted = false
        testState = .idle
        heartbeat = nil
        voices = GamepadHapticVoices()
        if run != nil { record(.end(interrupted: reason != nil)) }
        run = nil
        sendsMIDI = false
        _ = runtime.stop()
        let physicalClean = ledger.releaseAll(send: sendMIDI)
        let panelClean = panelLedger.releaseAll(send: sendMIDI)
        panelControls = MIDIPanelControlState()
        hasPendingCleanup = !physicalClean || !panelClean
        let ended = reason ?? "Off"
        status = hasPendingCleanup ? ended + " · MIDI cleanup pending. Retry Stop." : ended
        lifecycleChanged()
    }

    #if DEBUG
    /// Uses the production runtime without opening a MIDI source, creating a listener or acquiring hardware.
    func startForInspection(_ configuration: Configuration, send: ((SensorCommand) -> Bool)? = nil) throws {
        guard run == nil, !hasPendingCleanup else { throw WorkspaceArchiveError.invalidPayload }
        self.sendMIDI = send ?? { _ in true }
        try configure(configuration, midiEnabled: send != nil)
        status = "Input monitor"
        record(.start(configuration.patch))
        lifecycleChanged()
    }
    #endif
}
#endif
