#if os(macOS)
import Foundation
@preconcurrency import GameController
import NoSpeakerCore

/// Main-actor adapter to paired macOS controllers. Session bindings are
/// frozen by object identity, not display name, OS player index or order.
@MainActor public final class BuilderGamepadSource {
    public struct Choice:Identifiable,Equatable {
        public let id:UUID
        public let name:String
    }
    private var available:[UUID:GCController] = [:]
    private var bound:[SensorSource:GCController] = [:]
    private var eventToken: UUID?
    private var faceButtonToken: UUID?
    private var faceButtons: [GCControllerButtonInput] = []
    private var previousQueues: [SensorSource:DispatchQueue] = [:]
    public init() {}
    public func refresh() -> [Choice] {
        var next:[UUID:GCController] = [:]
        var result:[Choice] = []
        for (index,controller) in GCController.controllers().filter({ $0.extendedGamepad != nil }).prefix(16).enumerated() {
            let id = available.first(where:{ $0.value === controller })?.key ?? UUID()
            next[id] = controller
            result.append(.init(id:id,name:"\(index+1) · "+(controller.vendorName ?? "Game controller")))
        }
        available = next
        return result
    }
    /// Freeze the picker identities for an independent session, without sharing
    /// bindings or installing a second handler on an already claimed controller.
    public func independentInput() -> BuilderGamepadSource {
        let input = BuilderGamepadSource()
        input.available = available
        return input
    }

    public func bind(required:Set<SensorSource>,slot1:UUID?,slot2:UUID?) -> Bool {
        var choices: [SensorSource:UUID] = [:]
        choices[.gamepad1] = slot1
        choices[.gamepad2] = slot2
        return bind(required:required,choices:choices)
    }

    public func bind(required:Set<SensorSource>,choices:[SensorSource:UUID]) -> Bool {
        guard bound.isEmpty, eventToken == nil else { return false }
        let connected = GCController.controllers()
        var next:[SensorSource:GCController] = [:]
        for source in required.intersection(GamepadFrame.sources) {
            guard let id = choices[source],let controller = available[id],
                  controller.extendedGamepad != nil,connected.contains(where:{ $0 === controller }),
                  !next.values.contains(where:{ $0 === controller }) else { return false }
            next[source] = controller
        }
        bound = next
        return true
    }
    /// GameController delivers these callbacks on the explicitly selected main
    /// queue. Handle immediately, without creating a separate task per edge.
    /// Polling remains the heartbeat/disconnect fallback.
    public func beginEvents(onFrame: @escaping @MainActor (SensorSource,GamepadFrame?) -> Void) {
        beginEventsWithReceipt { source,frame,_ in onFrame(source,frame) }
    }

    /// Receipt is the start of the synchronous snapshot read, not its
    /// completion or a claim about the hardware's original event time.
    public func beginEventsWithReceipt(onFrame: @escaping @MainActor (SensorSource,GamepadFrame?,Double) -> Void) {
        guard eventToken == nil, !bound.isEmpty else { return }
        let token = UUID()
        eventToken = token
        for (source,controller) in bound {
            guard let profile = controller.extendedGamepad else { continue }
            previousQueues[source] = controller.handlerQueue
            controller.handlerQueue = .main
            profile.valueChangedHandler = { [weak self] _,_ in
                MainActor.assumeIsolated {
                    guard let self, self.eventToken == token, self.isBound(source) else { return }
                    let receipt=ProcessInfo.processInfo.systemUptime
                    onFrame(source,self.read(source),receipt)
                }
            }
        }
    }

    /// A failed sample can be retried while the original controller is still bound.
    public func isBound(_ source: SensorSource) -> Bool { bound[source] != nil }

    /// Feedback recipients use frozen picker UUIDs even if the operating system reorders controllers.
    public func connectedController(for choice: UUID) -> GCController? {
        guard let controller = available[choice],
              GCController.controllers().contains(where: { $0 === controller }) else { return nil }
        return controller
    }

    /// Read a specific paired controller for the setup diagram without changing bindings or callbacks.
    public func inspect(choice: UUID) -> GamepadFrame? {
        guard let controller = available[choice],
              GCController.controllers().contains(where: { $0 === controller }),
              let profile = controller.extendedGamepad else { return nil }
        return Self.snapshot(profile)
    }

    /// Capture short taps between polling snapshots without replacing the profile
    /// handler used by Instrument Builder or changing the device's delivery queue.
    /// Any occupied button handler remains the responsibility of the polling path.
    public func watchFaceButtons(choice: UUID,
                                 onEdge: @escaping @MainActor @Sendable (SensorSignal, Bool) -> Void) -> Set<SensorSignal> {
        stopWatchingFaceButtons()
        guard let profile = available[choice]?.extendedGamepad else { return [] }
        let token = UUID()
        faceButtonToken = token
        let buttons: [(SensorSignal, GCControllerButtonInput)] = [
            (.padA, profile.buttonA), (.padB, profile.buttonB),
            (.padX, profile.buttonX), (.padY, profile.buttonY)
        ]
        var watching: Set<SensorSignal> = []
        for (signal, button) in buttons where button.pressedChangedHandler == nil {
            button.pressedChangedHandler = { [weak self] _, _, pressed in
                DispatchQueue.main.async { [weak self] in
                    guard let self, self.faceButtonToken == token else { return }
                    onEdge(signal, pressed)
                }
            }
            watching.insert(signal)
            faceButtons.append(button)
        }
        return watching
    }

    public func stopWatchingFaceButtons() {
        faceButtonToken = nil
        for button in faceButtons { button.pressedChangedHandler = nil }
        faceButtons.removeAll()
    }

    public func read(_ source:SensorSource) -> GamepadFrame? {
        guard let controller = bound[source] else { return nil }
        guard GCController.controllers().contains(where:{ $0 === controller }),let g = controller.extendedGamepad else {
            // Never bind a replacement automatically during a run.
            detach(source)
            return nil
        }
        return Self.snapshot(g)
    }

    /// The same normalization for bound performance and read-only diagnostics.
    /// Does not bind a controller or install event handlers.
    static func snapshot(_ g:GCExtendedGamepad) -> GamepadFrame? {
        let buttons:[GCControllerButtonInput?] = [g.buttonA,g.buttonB,g.buttonX,g.buttonY,g.leftShoulder,g.rightShoulder,
            g.dpad.up,g.dpad.down,g.dpad.left,g.dpad.right,g.leftThumbstickButton,g.rightThumbstickButton]
        return GamepadFrame(buttons:buttons.map{ $0?.isPressed == true ? 1 : 0 },
            triggers:[Double(g.leftTrigger.value),Double(g.rightTrigger.value)],
            sticks:[Double(g.leftThumbstick.xAxis.value),Double(g.leftThumbstick.yAxis.value),
                    Double(g.rightThumbstick.xAxis.value),Double(g.rightThumbstick.yAxis.value)])
    }
    private func detach(_ source:SensorSource) {
        guard let controller = bound.removeValue(forKey:source) else { return }
        if let queue = previousQueues.removeValue(forKey:source) {
            controller.extendedGamepad?.valueChangedHandler = nil
            controller.handlerQueue = queue
        }
    }

    public func stop() {
        eventToken = nil
        for source in Array(bound.keys) { detach(source) }
        previousQueues.removeAll()
    }
}
#endif
