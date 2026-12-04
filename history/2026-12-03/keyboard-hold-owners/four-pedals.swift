import Foundation
import NoSpeakerCore

let owners: [WorldLogicPerformanceOwner] = [.keyboard, .helper, .touchBar, .gamepad]
func orders(_ remaining: [WorldLogicPerformanceOwner]) -> [[WorldLogicPerformanceOwner]] {
    if remaining.isEmpty { return [[]] }
    return remaining.flatMap { first in orders(remaining.filter { $0 != first }).map { [first] + $0 } }
}

let preset = WorldTuningLibrary.preset(id: "tr.rast")!
for mode in ["Standard", "World Logic", "Native MPE"] {
    var count = 0
    for channel in 0..<16 {
        for order in orders(owners) {
            let filter: PhysicalKeyboardScaleLock
            if mode == "Standard" {
                filter = PhysicalKeyboardScaleLock(intervals: [0,4,7], root: 60, channel: channel)!
            } else {
                filter = PhysicalKeyboardScaleLock(world: preset, root: 60, channel: channel,
                    mode: .locked, centOverrides: [60:25], nativeLogicSustain: mode == "World Logic",
                    nativeMPEPerformance: mode == "Native MPE")!
            }
            let binding = PhysicalKeyboardIngress.Binding(generation: UUID(), sourceID: 1, group: 0, channel: channel)!
            var input = PhysicalKeyboardIngress(binding: binding, filter: filter, confirmedReleased: true)!
            var commands: [SensorCommand] = []
            func send(_ c: SensorCommand) -> Bool { commands.append(c); return true }
            func play(_ status: Int, _ key: Int, _ value: Int) {
                let word = UInt32(0x20000000 | ((status + channel) << 16) | (key << 8) | value)
                _ = input.receive(word: word, from: binding, send: send)
            }
            func pedal(_ owner: WorldLogicPerformanceOwner, _ value: Int) {
                if owner == .keyboard { play(0xb0, 64, value) }
                else { _ = input.setAttachedPedal(owner, value: value, send: send) }
            }
            for note in [60,72] { play(0x90, note, 96) }
            for owner in owners { pedal(owner,127) }
            for note in [60,72] { play(0x80,note,0) }
            for owner in order.dropLast() {
                let before = commands.count
                pedal(owner,0)
                precondition(!commands.dropFirst(before).contains {
                    ($0.destination.kind == .sustain || $0.destination.kind == .note) && $0.value == 0
                }, "Early release in \(mode) on channel \(channel+1)")
            }
            pedal(order.last!,0)
            let notes = commands.filter { $0.destination.kind == .note }
            let ons = notes.filter { $0.value > 0 }.map(\.destination)
            let offs = notes.filter { $0.value == 0 }.map(\.destination)
            precondition(ons.count == 2 && Set(ons).count == 2 && offs.count == 2 && Set(ons) == Set(offs))
            if mode != "Native MPE" {
                precondition(commands.last { $0.destination.kind == .sustain }?.value == 0)
            }
            precondition(input.stop(send: send))
            count += 1
        }
    }
    print("\(mode): \(count)/384 four-owner lift permutations passed")
}
