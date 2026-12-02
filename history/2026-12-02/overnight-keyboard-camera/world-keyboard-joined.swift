import Foundation
import NoSpeakerCore

// Run against the built app's shared core. The independent JS receiver checks
// the resulting command stream without opening a CoreMIDI port or Logic.
struct Wire: Codable {
    let stage: String
    let kind: String
    let channel, number, value: Int
}

struct Take: Codable {
    let channel: Int
    let wire: [Wire]
}

let held = [57, 64, 67]
let moving = [72, 74, 76]
let cents = [57: 25.0, 64: -37.5, 67: 70, 72: -40, 74: 35, 76: -20]
let permissions = Dictionary(uniqueKeysWithValues: (held + moving).map { ($0, true) })
let preset = WorldTuningLibrary.preset(id: "tr.rast")!
let helpers = MIDIHelperAssignments(vibrato: true, pitchBend: true, expression: false)

func play(channel: Int) -> Take {
    let filter = PhysicalKeyboardScaleLock(world: preset, root: 60, channel: channel,
        mode: .locked, keyPermissions: permissions, centOverrides: cents, nativeLogicSustain: true)!
    let binding = PhysicalKeyboardIngress.Binding(generation: UUID(), sourceID: 1, group: 2, channel: channel)!
    var session = PhysicalKeyboardIngress(binding: binding, filter: filter, confirmedReleased: true)!
    var wire = [Wire]()
    var stage = ""
    func capture(_ command: SensorCommand) -> Bool {
        wire.append(Wire(stage: stage, kind: command.destination.kind.rawValue,
                         channel: command.destination.channel, number: command.destination.number, value: command.value))
        return true
    }
    @discardableResult
    func key(_ status: Int, _ data1: Int, _ data2: Int) -> PhysicalKeyboardScaleLock.Result {
        let word = UInt32(0x22000000 | ((status + channel) << 16) | data1 << 8 | data2)
        return session.receive(word: word, from: binding, send: capture)
    }
    stage = "first_neutral"
    for pass in 0..<2 {
        let expected: PhysicalKeyboardScaleLock.Result = pass == 0 ? .delivered : .ignored
        precondition(key(0xe0, 0, 64) == expected)
        precondition(key(0xb0, 1, 0) == expected)
        precondition(key(0xb0, 64, 0) == expected)
    }
    for note in held {
        stage = "hold_\(note)"
        precondition(key(0x90, note, 100) == .delivered)
    }
    stage = "helper"
    let values = HelperPerformancePolicy.controls(x: 1, y: 0.5, size: 0.35,
        assignments: helpers, channel: 0, bendRange: 2, vibratoCC: 1, expressionCC: 11)!
    precondition(session.replaceAttachedControls(.helper, values: values, send: capture) == .delivered)
    stage = "physical"
    _ = key(0xe0, 0, 80)
    _ = key(0xb0, 1, 85)
    _ = key(0xb0, 64, 93)
    stage = "helper_pedal"
    _ = session.setAttachedPedal(.helper, value: 127, send: capture)
    stage = "physical_lift"
    _ = key(0xe0, 0, 64)
    _ = key(0xb0, 1, 0)
    _ = key(0xb0, 64, 0)
    for i in 0..<128 {
        let note = moving[i % moving.count]
        stage = "play_\(note)"
        precondition(key(0x90, note, 90) == .delivered)
        precondition(key(0x80, note, 0) == .delivered)
    }
    stage = "release_held"
    for note in held { precondition(key(0x80, note, 0) == .delivered) }
    stage = "helper_lift"
    _ = session.replaceAttachedControls(.helper, values: [:], send: capture)
    _ = session.setAttachedPedal(.helper, value: 0, send: capture)
    stage = "stop"
    precondition(session.stop(send: capture))
    precondition(session.stop(send: capture))
    precondition(!session.filter.pendingCleanup)
    return Take(channel: channel, wire: wire)
}

let data = try JSONEncoder().encode((0..<16).map(play))
FileHandle.standardOutput.write(data)
