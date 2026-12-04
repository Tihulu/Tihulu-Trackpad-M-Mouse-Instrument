import Foundation
import NoSpeakerCore

let preset = WorldTuningLibrary.preset(id: "tr.rast")!
var results: [String: Int] = [:]
for channel in 0..<16 {
    let configurations = [
        ("Standard", PhysicalKeyboardScaleLock(intervals: [0, 4, 7], root: 60, channel: channel)!),
        ("World Logic", PhysicalKeyboardScaleLock(world: preset, root: 60, channel: channel, mode: .locked,
            centOverrides: [60:25], nativeLogicSustain: true)!),
        ("Native MPE + Helpers", PhysicalKeyboardScaleLock(world: preset, root: 60, channel: channel, mode: .locked,
            centOverrides: [60:25], nativeMPEPerformance: true)!)
    ]
    for (name, filter) in configurations {
        let binding = PhysicalKeyboardIngress.Binding(generation: UUID(), sourceID: 1, group: 0, channel: channel)!
        var input = PhysicalKeyboardIngress(binding: binding, filter: filter, confirmedReleased: true)!
        var wire: [SensorCommand] = []
        func send(_ command: SensorCommand) -> Bool { wire.append(command); return true }
        func play(_ status: Int, _ key: Int, _ value: Int) -> PhysicalKeyboardScaleLock.Result {
            let word = UInt32(0x20000000 | ((status + channel) << 16) | (key << 8) | value)
            return input.receive(word: word, from: binding, send: send)
        }
        var good = play(0x90, 60, 99) == .delivered
        for zone in TouchBarProfile.liftConfigurableZones {
            let c = zone.keyboardControl(at: 0.75)!
            let neutral = WorldLogicControlPolicy.neutral(for: c.destination)!
            let values = [c.destination: LegacyContinuousOwners.Value(c.value, neutral: neutral)]
            let r = input.replaceAttachedControls(.touchBar, values: values, send: send)
            let duplicate = input.replaceAttachedControls(.touchBar, values: values, send: send)
            let last = wire.last
            let reset = input.replaceAttachedControls(.touchBar, values: [:], send: send)
            good = good && r == .delivered && duplicate == .ignored && reset == .delivered &&
                last == .init(.init(c.destination.kind, channel: filter.usesWorldMPE ? 0 : channel, number: c.destination.number), value: c.value)
        }
        _ = play(0xb0, 64, 93)
        let down = input.setAttachedPedal(.touchBar, value: 127, send: send)
        _ = play(0x80, 60, 0)
        let count = wire.count
        let up = input.setAttachedPedal(.touchBar, value: 0, send: send)
        let stillOwned = filter.usesNativeLogicSustain ? wire.last == .init(.init(.sustain), value: 93) : wire.count == count
        _ = play(0xb0, 64, 0)
        let stopped = input.stop(send: send)
        good = good && down == .delivered && up == .delivered && stillOwned && stopped &&
            wire.filter { $0.destination.kind == .note && $0.value > 0 }.count == 1 &&
            wire.filter { $0.destination.kind == .note && $0.value == 0 }.count == 1
        results[name, default: 0] += good ? 1 : 0
    }
}
for name in results.keys.sorted() { print("\(name): \(results[name]!)/16") }
if results.values.reduce(0, +) != 48 { exit(1) }
