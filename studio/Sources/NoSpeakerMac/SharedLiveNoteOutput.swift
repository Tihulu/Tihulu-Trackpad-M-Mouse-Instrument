import Foundation
import NoSpeakerCore

public enum StudioRouteTestState: Equatable, Sendable {
    case idle, pending, accepted, muted, playing, unavailable
}

public struct LiveNoteOutputReceipt: Equatable, Sendable {
    public fileprivate(set) var performanceAccepted = false
    public fileprivate(set) var testState = StudioRouteTestState.idle
}

/// Opt-in shared live-note path. One timer, one synchronous sink, one lease per
/// admitted source. All held-note intents and timer callbacks are queue-confined.
/// Only the controller may reserve the driver against legacy producers.
public final class SharedLiveNoteOutput: @unchecked Sendable {
    private struct Input {
        let lease: HapticMixLease
        let failure: @Sendable (String) -> Void
        let admitted: @Sendable () -> Bool
        var frame: HapticFrame?
        var level: Double = 0
        var attacks = HapticAttackBuffer<HapticFrame>()
        var receipt = LiveNoteOutputReceipt()
        var testDeadline: Double?

        mutating func finishTest() {
            testDeadline = nil
            if receipt.testState == .pending { receipt.testState = .unavailable }
        }
    }

    private let queue = DispatchQueue(label: "com.tihulu.shared-live-notes", qos: .userInitiated)
    // Match the pitch and velocity of a real A press and keep each write bounded
    // to the same hardware slice as the performer's notes.
    private static let testFrame = NoteHapticRenderer.frame(notes: [60], velocity: 100)
    private let coordinator: HapticOutputCoordinator
    private let automaticScheduling: Bool
    private let clock: @Sendable () -> Double
    private var inputs: [HapticMixSource: Input] = [:]
    private var timer: DispatchSourceTimer?
    private var timerGeneration: UInt64 = 0

    #if os(macOS)
    public convenience init(driver: HapticTrackpadDriver) {
        let coordinator = HapticOutputCoordinator(accepting: { frame in
            try driver.playIfAudible(frame)
        }, clock: { ProcessInfo.processInfo.systemUptime })
        self.init(coordinator: coordinator, automaticScheduling: true)
    }

    #endif

    // Deterministic sink injection for Mac integration tests; production uses
    // the same render path with a timer and the real driver.
    init(coordinator: HapticOutputCoordinator, automaticScheduling: Bool,
         clock: @escaping @Sendable () -> Double = { ProcessInfo.processInfo.systemUptime }) {
        self.coordinator = coordinator
        self.automaticScheduling = automaticScheduling
        self.clock = clock
    }

    public func begin(_ source: HapticMixSource,
                      onFailure: @escaping @Sendable (String) -> Void) throws -> HapticMixLease {
        try begin(source,admitted:{true},onFailure:onFailure)
    }

    // Nonblocking publication check, never reenter the host or sink.
    public func begin(_ source:HapticMixSource,admitted:@escaping @Sendable ()->Bool,
               onFailure:@escaping @Sendable (String)->Void) throws -> HapticMixLease {
        try queue.sync {
            guard source == .chords || source == .touchBar || source == .gamepad || source == .pocketStudio else {
                throw SharedLiveNoteError.unsupportedSource
            }
            guard inputs[source] == nil else { throw SharedLiveNoteError.alreadyArmed }
            guard inputs.count < 3 else { throw SharedLiveNoteError.capacity }
            let lease = try coordinator.begin(source)
            inputs[source] = Input(lease:lease,failure:onFailure,admitted:admitted)
            return lease
        }
    }

    public func update(_ lease: HapticMixLease, frame: HapticFrame?, level: Double,
                       attack: Bool = false, discardPendingAttacks: Bool = false) {
        queue.sync {
            guard var input = inputs[lease.source], input.lease == lease,input.admitted() else { return }
            let gain = level.isFinite ? min(1, max(0, level)) : 0
            let sounding = gain > 0 && (frame?.level ?? 0) > 0 ? frame : nil
            if discardPendingAttacks || gain == 0 { input.attacks.removeAll() }
            if input.testDeadline != nil && (gain == 0 || sounding != nil || discardPendingAttacks) {
                if gain == 0 {
                    input.receipt.testState = .muted
                } else if sounding != nil, input.receipt.testState == .pending {
                    input.receipt.testState = .playing
                }
                input.finishTest()
            }
            if attack, let sounding {
                input.attacks.offer(sounding,now:clock())
            }
            input.frame = sounding
            input.level = gain
            inputs[lease.source] = input
            if sounding == nil { _ = coordinator.submit(nil, from: lease) }
            reconcileTimer()
        }
    }

    public func receipt(for lease: HapticMixLease) -> LiveNoteOutputReceipt? {
        queue.sync {
            guard let input = inputs[lease.source], input.lease == lease else { return nil }
            return input.receipt
        }
    }

    /// Audition the same destination and gain, without taking over held notes
    /// or fabricating a controller/MIDI event. A disconnected lease cannot play.
    public func testTrackpad(_ lease: HapticMixLease, level: Double) -> StudioRouteTestState {
        queue.sync {
            guard var input = inputs[lease.source], input.lease == lease,
                  input.admitted(), !coordinator.isRetired else { return .unavailable }
            if input.testDeadline != nil { return input.receipt.testState }
            if !level.isFinite || level <= 0 {
                input.receipt.testState = .muted
            } else if input.frame != nil || !input.attacks.isEmpty {
                input.receipt.testState = .playing
            } else {
                input.level = min(1, level)
                input.testDeadline = clock() + 0.18
                input.receipt.testState = .pending
            }
            inputs[lease.source] = input
            reconcileTimer()
            return input.receipt.testState
        }
    }

    public func release(_ lease: HapticMixLease) {
        queue.sync {
            guard inputs[lease.source]?.lease == lease else { return }
            inputs.removeValue(forKey: lease.source)
            _ = coordinator.release(lease)
            reconcileTimer()
        }
    }

    public func retire() {
        queue.sync {
            stopTimer()
            inputs.removeAll()
            coordinator.retire()
        }
    }

    /// Synchronous manual tick for the injected-clock test path.
    func renderOnce() {
        queue.sync { renderLocked() }
    }

    private func stopTimer() {
        timerGeneration &+= 1
        timer?.cancel()
        timer = nil
    }

    private func reconcileTimer() {
        let sounding = inputs.values.contains { $0.frame != nil || !$0.attacks.isEmpty || $0.testDeadline != nil }
        guard sounding else { stopTimer(); return }
        guard automaticScheduling, timer == nil else { return }
        timerGeneration &+= 1
        let generation = timerGeneration
        let timer = DispatchSource.makeTimerSource(queue: queue)
        timer.schedule(deadline: .now(), repeating: .milliseconds(12), leeway: .milliseconds(1))
        timer.setEventHandler { [weak self] in
            guard let self, self.timerGeneration == generation else { return }
            self.renderLocked()
        }
        self.timer = timer
        timer.resume()
    }

    private func renderLocked() {
        guard !coordinator.isRetired else { return }
        let now = clock()
        var testing: Set<HapticMixSource> = []
        for source in Array(inputs.keys) {
            guard var input = inputs[source] else { continue }
            if !input.admitted() {
                input.finishTest()
                input.frame=nil
                input.attacks.removeAll()
                inputs[source]=input
                guard coordinator.submit(nil,from:input.lease) else {
                    failLocked("Invalid or expired shared haptic source.")
                    return
                }
                continue
            }
            var frame = LiveHapticFrameSelection.select(held:input.frame,attack:input.attacks.take(now:now))
            if let deadline = input.testDeadline {
                let remainingMS = (deadline - now) * 1_000
                if remainingMS >= 0.5, frame == nil, var testFrame = Self.testFrame {
                    testFrame.durationMS = min(testFrame.durationMS, remainingMS)
                    frame = testFrame
                    testing.insert(source)
                } else {
                    input.finishTest()
                }
            }
            inputs[source] = input
            guard coordinator.submit(frame, from:input.lease, masterLevel:input.level) else {
                failLocked("Invalid or expired shared haptic source.")
                return
            }
        }
        do {
            let delivered = try coordinator.tickReportingSources(sliceMS: 18)
            for source in delivered {
                if testing.contains(source) {
                    inputs[source]?.receipt.testState = .accepted
                } else {
                    inputs[source]?.receipt.performanceAccepted = true
                }
            }
            // A transient pulse is not a new held mixer voice.
            for input in inputs.values where input.frame == nil {
                _ = coordinator.submit(nil,from:input.lease)
            }
            reconcileTimer()
        } catch { failLocked(error.localizedDescription) }
    }

    private func failLocked(_ message: String) {
        let handlers = inputs.values.map(\.failure)
        stopTimer()
        inputs.removeAll()
        coordinator.retire()
        // Handlers must schedule back to their owner, never reenter this queue.
        for handler in handlers { handler(message) }
    }
}

public enum SharedLiveNoteError: LocalizedError {
    case unsupportedSource, alreadyArmed, capacity
    public var errorDescription: String? {
        switch self {
        case .unsupportedSource: "This source is not supported by experimental shared output."
        case .alreadyArmed: "This shared output source is already armed."
        case .capacity: "Three live haptic sources are already armed."
        }
    }
}
