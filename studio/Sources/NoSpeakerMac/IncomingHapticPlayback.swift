import Foundation
import NoSpeakerCore

/// Protected by the bridge receive lock. The activity monitor has its own note ledger.
struct IncomingHapticPlayback {
    private(set) var enabled = false
    private(set) var revision: UInt64 = 0
    private(set) var gates = LegacyIncomingNotes()
    private var attacks = HapticAttackBuffer<SensorCommand>()

    mutating func setEnabled(_ value: Bool) {
        guard enabled != value else { return }
        enabled = value
        revision &+= 1
        gates = LegacyIncomingNotes()
        attacks.removeAll()
    }

    mutating func noteOn(channel: Int, note: Int, velocity: Int, now: Double) {
        guard enabled else { return }
        for command in gates.noteOn(channel: channel, note: note, velocity: velocity) {
            attacks.offer(command, now: now)
        }
    }

    mutating func noteOff(channel: Int, note: Int) {
        if enabled { _ = gates.noteOff(channel: channel, note: note) }
    }

    mutating func control(channel: Int, controller: Int, value: Int) {
        guard enabled else { return }
        _ = gates.control(channel: channel, controller: controller, value: value)
        if [120, 121, 123].contains(controller) { attacks.removeAll() }
    }

    mutating func drainAttacks(now: Double) -> [SensorCommand] { attacks.drain(now: now) }

    func admits(_ snapshot: UInt64) -> Bool { enabled && revision == snapshot }
}
