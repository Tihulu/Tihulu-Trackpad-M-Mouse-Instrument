#if os(macOS) && DEBUG
import AppKit
import NoSpeakerCore

/// Uses the real window manager and monitor delivery paths in the isolated UI
/// inspection bundle. Only the camera, controller and phone inputs are synthetic.
@MainActor
enum NativePerformanceWindowAudit {
    private typealias Failure = MacStudioWindowAudit.Failure

    static func verify(studio: StudioController, navigation: StudioNavigation, main: NSWindow) async throws {
        let manager = navigation.studioWindows
        guard studio.uiInspection, manager.openRooms.isEmpty, !studio.patchRunning,
              studio.nativeHand.run == nil, studio.nativeGamepad.run == nil else {
            throw Failure(message: "Window rehearsal requires an idle inspection session")
        }
        func show(_ room: PlayStudio) {
            manager.open(room, studio: studio, navigation: navigation) { main.makeKeyAndOrderFront(nil) }
        }
        defer {
            studio.scaleStudioPlayer.stopAll()
            for room in PlayStudio.allCases { manager.window(for: room)?.close() }
            studio.stopNativeStudio(.pinch)
            studio.stopNativeStudio(.melody)
            if studio.nativeStudioRun?.preset == .phoneNotes { studio.stopInstrumentPatch() }
            main.makeKeyAndOrderFront(nil)
        }

        // The inspection executable is launched directly by CI. Give its
        // windows the same foreground activation as a user opening the app.
        NSApp.activate(ignoringOtherApps: true)
        for room in PlayStudio.allCases { show(room) }
        try await wait("Four separate Swift instrument windows did not open") {
            guard manager.openRooms == Set(PlayStudio.allCases) else { return false }
            return PlayStudio.allCases.allSatisfy { room in
                guard let window = manager.window(for: room), window.isVisible else { return false }
                window.contentView?.layoutSubtreeIfNeeded()
                let marker = "native-window-" + String(describing: room)
                guard let frame = StudioLayoutGeometry.frames(in: window)[marker] else { return false }
                return StudioLayoutGeometry.contains(window.contentLayoutRect, frame)
            }
        }
        let before = Dictionary(uniqueKeysWithValues: PlayStudio.allCases.compactMap { room in
            manager.window(for: room).map { (room, $0) }
        })
        guard before.count == 4, Set(before.values.map(ObjectIdentifier.init)).count == 4,
              !before.values.contains(main), let padWindow = before[.gamepad], let handWindow = before[.hand],
              !studio.patchRunning, studio.nativeHand.run == nil, studio.nativeGamepad.run == nil,
              !studio.liveRoutes.pocketArmed, !studio.liveRoutes.gamepadArmed, !studio.scaleStudioPlayer.connected else {
            throw Failure(message: "Opening Swift instruments duplicated a window or armed an output")
        }

        let hand = try run(.pinch), pad = try run(.melody), phone = try run(.phoneNotes)
        try studio.nativeHand.startForInspection(hand)
        try studio.nativeGamepad.startForInspection(pad)
        studio.startInstrumentPatch(sendMIDI: false, physical: false, nativePreset: phone)
        func allPlaying() -> Bool {
            studio.nativeHand.run?.preset == .pinch && studio.nativeGamepad.run?.preset == .melody &&
            studio.patchRunning && studio.nativeStudioRun?.preset == .phoneNotes
        }
        guard allPlaying(), !studio.patchPhysical, !studio.patchMIDIEnabled, !studio.patchHapticEnabled,
              !studio.nativeHand.sendsMIDI, !studio.nativeHand.sendsHaptics,
              !studio.nativeGamepad.sendsMIDI, !studio.nativeGamepad.sendsHaptics else {
            throw Failure(message: "Hand, Gamepad and Pocket could not start together in their input monitors")
        }
        padWindow.miniaturize(nil)
        try await wait("Gamepad window did not minimize") { padWindow.isMiniaturized }
        show(.gamepad)
        try await wait("Showing Gamepad failed to restore its original key window") {
            manager.window(for: .gamepad) === padWindow && !padWindow.isMiniaturized && padWindow.isKeyWindow
        }
        handWindow.performClose(nil)
        try await wait("Closing Hand also removed another room or left a stale registration") {
            manager.openRooms == Set(PlayStudio.allCases.filter { $0 != .hand }) &&
            before.allSatisfy { room, previous in room == .hand || manager.window(for: room) === previous }
        }
        guard allPlaying() else { throw Failure(message: "Closing the Hand window stopped a shared input session") }
        show(.hand)
        try await wait("Reopening Hand did not create a fresh window for its running session") {
            guard let current = manager.window(for: .hand) else { return false }
            return current !== handWindow && current.isVisible && current.isKeyWindow && allPlaying()
        }

        let piano = studio.scaleStudioPlayer
        guard let tuning = PhysicalKeyboardScaleMap.standardLock(intervals: [0, 4, 7], root: 60),
              let pitch = ScalePianoKeys.pitch(60, map: tuning, locked: true) else {
            throw Failure(message: "Missing C for the four-instrument rehearsal")
        }
        let manual = UUID(), key = UUID()
        piano.begin(manual, gesture: key, pitch: pitch, output: .midi)
        guard allPlaying(), piano.connected, piano.current == pitch else {
            throw Failure(message: "Scale Piano could not join the three input sessions")
        }
        try verifyDelivery(studio: studio, hand: hand, pad: pad, phone: phone)
        guard piano.current == pitch, piano.owner == manual else {
            throw Failure(message: "Stopping Gamepad also released the piano's held note")
        }
        // Stop All must also clean the independently rearmed Gamepad session.
        try studio.nativeGamepad.startForInspection(pad)
        studio.panicStop()
        guard !studio.patchRunning, studio.nativeHand.run == nil, studio.nativeGamepad.run == nil,
              piano.soundingKeys.isEmpty, !piano.connected, piano.owner == nil else {
            throw Failure(message: "Panic left an input or the piano running")
        }
    }

    private static func run(_ preset: StudioInstrumentPreset) throws -> StudioController.NativeStudioRun {
        guard let patch = preset.patch(root: 65, channel: 4) else {
            throw Failure(message: "Invalid rehearsal preset " + preset.rawValue)
        }
        return .init(preset: preset, patch: patch, root: 65, channel: 4)
    }

    private static func verifyDelivery(studio: StudioController, hand: StudioController.NativeStudioRun,
                                       pad: StudioController.NativeStudioRun, phone: StudioController.NativeStudioRun) throws {
        guard let handRoute = hand.patch.routes.first(where: { $0.destination.kind == .note }),
              let padRoute = pad.patch.routes.first(where: { $0.signal == .padA }),
              let phoneRoute = phone.patch.routes.first(where: { $0.destination.kind == .note }),
              let open = AirHandSample.debugSample(x: 0.5, y: 0.5, aperture: 1),
              let pinch = AirHandSample.debugSample(x: 0.5, y: 0.5, aperture: 0) else {
            throw Failure(message: "Missing playable input for concurrent rehearsal")
        }
        let start = ProcessInfo.processInfo.systemUptime - 0.080
        // All timestamps precede submission. Two neutral samples acquire the
        // camera before a pinch; controller A also starts released.
        studio.nativeHand.receiveHand(open, receipt: start)
        studio.nativeHand.receiveHand(open, receipt: start + 0.010)
        studio.nativeHand.receiveHand(pinch, receipt: start + 0.020)
        for (offset, down) in [(0.010, false), (0.020, true)] {
            var buttons = Array(repeating: 0.0, count: GamepadFrame.buttons.count)
            buttons[0] = down ? 1 : 0
            guard let frame = GamepadFrame(buttons: buttons, triggers: [0, 0], sticks: [0, 0, 0, 0]) else {
                throw Failure(message: "Invalid controller rehearsal frame")
            }
            studio.nativeGamepad.receiveGamepad(frame, receipt: start + offset)
        }
        let mobile = PatchSimulation.Input(source: phoneRoute.source, signal: phoneRoute.signal)
        let on = phoneRoute.calibration.inverted ? 0.0 : 1.0
        studio.sendPatchInput(mobile, value: 1 - on)
        studio.sendPatchInput(mobile, value: on)
        func message(_ route: SensorMapping, _ value: Int) -> String {
            BuilderCommandMonitor.updated([], attempted: [SensorCommand(route.destination, value: value)])[0]
        }
        guard studio.nativeHand.lastMessage == message(handRoute, handRoute.velocity),
              studio.nativeGamepad.lastMessage == message(padRoute, padRoute.velocity),
              studio.patchMessages.contains(message(phoneRoute, phoneRoute.velocity)) else {
            throw Failure(message: "Overlapping notes did not reach all three independent monitors")
        }
        studio.stopNativeStudio(.melody)
        guard studio.nativeGamepad.run == nil, studio.nativeHand.run?.preset == .pinch,
              studio.nativeStudioRun?.preset == .phoneNotes else {
            throw Failure(message: "Stopping Gamepad interrupted Hand or Pocket")
        }
        studio.nativeHand.receiveHand(open, receipt: ProcessInfo.processInfo.systemUptime)
        studio.releasePatchInput(mobile)
        guard studio.nativeHand.lastMessage == message(handRoute, 0),
              studio.patchMessages.contains(message(phoneRoute, 0)) else {
            throw Failure(message: "Hand or Pocket could not release its held note after Gamepad stopped")
        }
    }

    private static func wait(_ failure: String, until predicate: () -> Bool) async throws {
        for _ in 0..<80 {
            if predicate() { return }
            try await Task.sleep(for: .milliseconds(50))
        }
        throw Failure(message: failure)
    }
}
#endif
