#if os(macOS)
import AppKit
import NoSpeakerCore
@preconcurrency import GameController
@preconcurrency import WebKit

/// GameController exposes one process-wide switch. Keep events flowing to
/// every armed monitor, then restore the setting the app inherited.
@MainActor
final class StudioGamepadBackgroundMonitoring {
    static let shared = StudioGamepadBackgroundMonitoring(
        read: { GCController.shouldMonitorBackgroundEvents },
        write: { GCController.shouldMonitorBackgroundEvents = $0 }
    )

    private let read: () -> Bool
    private let write: (Bool) -> Void
    private var owners = Set<UUID>()
    private var previous = false

    init(read: @escaping () -> Bool, write: @escaping (Bool) -> Void) {
        self.read = read
        self.write = write
    }

    func acquire(_ owner: UUID) {
        if owners.isEmpty {
            previous = read()
            write(true)
        }
        owners.insert(owner)
    }

    func release(_ owner: UUID) {
        guard owners.remove(owner) != nil, owners.isEmpty else { return }
        write(previous)
    }
}

/// Read extended controllers without replacing another Studio instrument's input callbacks.
@MainActor
final class StudioGamepadInput: NSObject {
    private weak var web: WKWebView?
    private var slots = [GCController?](repeating: nil, count: 4)

    private var motors = [StudioControllerMotor?](repeating: nil, count: 4)
    func drive(_ message: [String: Any]) -> Bool {
        guard started, let index = message["index"] as? Int, slots.indices.contains(index),
              let controller = slots[index], GCController.controllers().contains(where: { $0 === controller }),
              let motor = motors[index], motor.identity == message["identity"] as? String else { return false }
        if message["action"] as? String == "reset" { motor.reset(); return true }
        guard message["action"] as? String == "play", let strong = message["strong"] as? Double,
              let weak = message["weak"] as? Double, let ms = message["duration"] as? Double else { return false }
        return motor.play(strong: strong, weak: weak, milliseconds: ms)
    }

    private var timer: Timer?
    private let backgroundOwner = UUID()
    private var nextDiscovery: TimeInterval = 0
    private var deliveryGate = StudioGamepadDeliveryGate()
    private var sending = false
    private var started = false

    private func object(_ report: StudioGamepadSnapshot) -> [String: Any] {
        ["motor": motors[report.index]?.identity ?? "", "index": report.index, "id": report.name, "connected": report.connected, "mapping": "standard",
         "buttons": report.buttons.map(Double.init), "axes": report.axes.map(Double.init)]
    }

    init(web: WKWebView) { self.web = web }

    func start() {
        guard !started else { return }
        started = true
        StudioGamepadBackgroundMonitoring.shared.acquire(backgroundOwner)
        tick()
    }

    func stop() {
        guard started else { return }
        started = false
        timer?.invalidate(); timer = nil
        StudioGamepadBackgroundMonitoring.shared.release(backgroundOwner)
        slots = [GCController?](repeating: nil, count: 4)
        for motor in motors { motor?.reset() }
        motors = [StudioControllerMotor?](repeating: nil, count: 4)
        deliveryGate.reset()
    }

    private func schedule(_ interval: TimeInterval) {
        if let timer, timer.timeInterval == interval { return }
        timer?.invalidate()
        let next = Timer(timeInterval: interval, target: self, selector: #selector(tick), userInfo: nil, repeats: true)
        next.tolerance = interval > 0.1 ? 0.02 : 0.001
        RunLoop.main.add(next, forMode: .common)
        timer = next
    }

    @objc private func tick() {
        guard started, let web else { return }
        let now = ProcessInfo.processInfo.systemUptime
        if now >= nextDiscovery {
            nextDiscovery = now + 0.18
            let connected = GCController.controllers().filter { $0.extendedGamepad != nil }
            var justRemoved = Set<Int>()
            for i in slots.indices {
                if let old = slots[i], !connected.contains(where: { $0 === old }) {
                    motors[i]?.reset()
                    motors[i] = nil
                    slots[i] = nil
                    justRemoved.insert(i)
                }
            }
            for pad in connected where !slots.contains(where: { $0 === pad }) {
                if let i = slots.indices.first(where: { slots[$0] == nil && !justRemoved.contains($0) }) {
                    slots[i] = pad
                    motors[i] = StudioControllerMotor(controller: pad)
                }
            }
        }
        let connected = slots.contains(where: { $0 != nil })
        schedule(connected ? 1.0/90.0 : 0.25)
        guard !sending else { return }
        let reports = slots.enumerated().map { index, controller -> StudioGamepadSnapshot in
            guard let controller, let p = controller.extendedGamepad else {
                return StudioGamepadSnapshot(index: index, name: "", connected: false, buttons: [], axes: [])
            }
            let buttons: [GCControllerButtonInput?] = [p.buttonA, p.buttonB, p.buttonX, p.buttonY,
                p.leftShoulder, p.rightShoulder, p.leftTrigger, p.rightTrigger, p.buttonOptions, p.buttonMenu,
                p.leftThumbstickButton, p.rightThumbstickButton, p.dpad.up, p.dpad.down, p.dpad.left, p.dpad.right]
            let axes = [p.leftThumbstick.xAxis.value, -p.leftThumbstick.yAxis.value,
                        p.rightThumbstick.xAxis.value, -p.rightThumbstick.yAxis.value]
            return StudioGamepadSnapshot(index: index, name: controller.vendorName ?? "Mac gamepad", connected: true,
                          buttons: buttons.map { $0?.value ?? 0 }, axes: axes)
        }
        // A real native sample heartbeat distinguishes a held control from a frozen web report.
        guard deliveryGate.admit(reports, at: now) else { return }
        sending = true
        web.callAsyncJavaScript("window.TihuluGamepads?.update(reports)", arguments: ["reports": reports.map(object)],
                                in: nil, in: .page) { [weak self] result in
            self?.sending = false
            if case .failure = result { self?.deliveryGate.reset() }
        }
    }

    static let pageAdapter = #"""
    (() => {
      let reports = [], floating = false;
      Object.defineProperty(navigator, 'getGamepads', {value: () => reports.slice()});
      window.TihuluGamepads = Object.freeze({update(snapshot) {
        const stamp = performance.now();
        const prior = reports;
        reports = snapshot.map(p => ({...p, timestamp:stamp,
          vibrationActuator:p.motor ? {
            type:'dual-rumble', effects:['dual-rumble'],
            playEffect(type, options) {
              if (type !== 'dual-rumble') return Promise.resolve('not-supported');
              return window.webkit.messageHandlers.tihuluRumble.postMessage({
                action:'play',index:p.index,identity:p.motor,duration:options.duration,
                strong:options.strongMagnitude,weak:options.weakMagnitude
              }).then(ok => ok ? 'complete' : 'not-supported');
            },
            reset() {
              return window.webkit.messageHandlers.tihuluRumble.postMessage({action:'reset',index:p.index,identity:p.motor});
            }
          } : null,
          buttons:p.buttons.map(value => ({value, pressed:value > 0.5, touched:value > 0}))}));
        for (const [index,p] of reports.entries()) {
          if (!p.connected && prior[index]?.connected) {
            const event = new Event('gamepaddisconnected');
            Object.defineProperty(event, 'gamepad', {value:prior[index]});
            window.dispatchEvent(event);
          }
        }
        window.dispatchEvent(new Event('tihulu-gamepad-frame'));
      }});
      // Pin the actual input window alongside the DAW. There is only one sound engine.
      document.addEventListener('click', async e => {
        const button = e.target.closest?.('#live-window-button');
        if (!button || !e.isTrusted) return;
        e.preventDefault(); e.stopImmediatePropagation();
        floating = await window.webkit.messageHandlers.tihuluStudioWindow.postMessage({});
        button.setAttribute('aria-pressed',String(floating));
        button.classList.toggle('active',floating);
      }, true);
    })();
    """#
}
#endif
