#if os(macOS)
import Foundation
import CoreMIDI

// Standalone, opt-in CoreMIDI 1.0 verification. Does not read private touch
// APIs, alter a DAW project, or send messages to any existing MIDI destination.
private let receiverName = "TIHULU QA Receiver"

private func fail(_ message: String) -> Never {
    FileHandle.standardError.write(Data(("FAIL: " + message + "\n").utf8))
    exit(1)
}

private final class Received: @unchecked Sendable {
    private let lock = NSLock()
    private var packets: [[UInt8]] = []

    func append(_ list: UnsafePointer<MIDIPacketList>) {
        withUnsafePointer(to: list.pointee.packet) { first in
            var cursor = first
            for _ in 0..<Int(list.pointee.numPackets) {
                let packet = cursor.pointee
                let bytes = withUnsafeBytes(of: packet.data) {
                    Array($0.prefix(Int(packet.length)))
                }
                lock.lock()
                if packets.count < 8192, !bytes.isEmpty { packets.append(bytes) }
                lock.unlock()
                cursor = UnsafePointer(MIDIPacketNext(cursor))
            }
        }
    }

    func snapshot() -> [[UInt8]] {
        lock.lock()
        defer { lock.unlock() }
        return packets
    }
}

private func checked(_ result: OSStatus, _ step: String) {
    guard result == noErr else { fail(step + " (CoreMIDI status " + String(result) + ")") }
}

private func pitchBend(_ channel: UInt8, _ semitoneOffset: Double, range: Double) -> [UInt8] {
    let clamped = max(-range, min(range, semitoneOffset))
    let value = max(0, min(16383, Int((8192 + (clamped / range) * 8192).rounded())))
    return [0xE0 | channel, UInt8(value & 127), UInt8((value >> 7) & 127)]
}

private func send(_ bytes: [UInt8], to destination: MIDIEndpointRef, via port: MIDIPortRef) {
    let capacity = 256
    let raw = UnsafeMutableRawPointer.allocate(
        byteCount: capacity, alignment: MemoryLayout<MIDIPacketList>.alignment)
    defer { raw.deallocate() }
    let list = raw.assumingMemoryBound(to: MIDIPacketList.self)
    let initial = MIDIPacketListInit(list)
    _ = bytes.withUnsafeBufferPointer { data in
        MIDIPacketListAdd(list, capacity, initial, 0, data.count, data.baseAddress!)
    }
    checked(MIDISend(port, destination, list), "MIDI loopback send")
}

private func printSummary(_ packets: [[UInt8]], mode: String) -> Bool {
    var held: [String: Int] = [:]
    var notesOn = 0, notesOff = 0, bends = 0, sustain = 0
    var noteChannels = Set<Int>()
    var allChannels = Set<Int>()
    var unmatchedOffs = 0
    var lastBend: [String: Int] = [:]
    var sustainDown = Set<Int>()
    for bytes in packets {
        guard bytes.count >= 3, bytes[0] >= 0x80 && bytes[0] <= 0xEF else { continue }
        let status = bytes[0] & 0xF0
        let channel = Int(bytes[0] & 0x0F) + 1
        allChannels.insert(channel)
        let key = String(channel) + ":" + String(bytes[1])
        if status == 0x90 && bytes[2] != 0 {
            notesOn += 1
            noteChannels.insert(channel)
            held[key, default: 0] += 1
        } else if status == 0x80 || (status == 0x90 && bytes[2] == 0) {
            notesOff += 1
            if (held[key] ?? 0) > 0 {
                held[key, default: 0] -= 1
            } else {
                unmatchedOffs += 1
            }
        } else if status == 0xE0 {
            bends += 1
            lastBend[String(channel)] = Int(bytes[1]) + 128 * Int(bytes[2])
        } else if status == 0xB0 && bytes[1] == 64 {
            sustain += 1
            if bytes[2] >= 64 { sustainDown.insert(channel) }
            else { sustainDown.remove(channel) }
        }
    }
    let unresolved = held.values.reduce(0, +)
    let report: [String: Any] = [
        "mode": mode,
        "endpoint": receiverName,
        "packetCount": packets.count,
        "noteOn": notesOn,
        "noteOff": notesOff,
        "pitchBend": bends,
        "sustainCC64": sustain,
        "midiChannels": allChannels.sorted(),
        "noteChannels": noteChannels.sorted(),
        "unmatchedNoteOff": unmatchedOffs,
        "unreleasedNotes": unresolved,
        "lastPitchBend14BitByChannel": lastBend,
        "sustainStillDownOnChannels": sustainDown.sorted(),
        "testScope": mode == "ci-loopback" ? "macOS CoreMIDI transport only" :
            "MIDI emitted by the selected application while the user played"
    ]
    guard let data = try? JSONSerialization.data(withJSONObject: report, options: [.prettyPrinted, .sortedKeys]),
          let json = String(data: data, encoding: .utf8) else { fail("JSON report encoding") }
    print(json)
    return notesOn > 0 && unresolved == 0 && unmatchedOffs == 0 && sustainDown.isEmpty
}

private func listEndpoints() {
    print("MIDI destinations visible to macOS:")
    for index in 0..<min(256, MIDIGetNumberOfDestinations()) {
        let endpoint = MIDIGetDestination(index)
        var label: Unmanaged<CFString>?
        if MIDIObjectGetStringProperty(endpoint, kMIDIPropertyDisplayName, &label) == noErr,
           let label {
            print("  " + (label.takeRetainedValue() as String))
        }
    }
    print("This list proves endpoint discovery, not that a DAW produced audio.")
}

let args = CommandLine.arguments
guard args.count >= 2 else {
    print("Usage: verify-mac-midi-io --self-test | --list | --capture <seconds>")
    exit(2)
}
if args[1] == "--list" {
    listEndpoints()
    exit(0)
}
let ci = args[1] == "--self-test"
let manual = args[1] == "--capture"
guard ci || manual else { fail("unknown mode") }
if manual && ProcessInfo.processInfo.environment["CI"] == "true" {
    fail("physical performance capture cannot be marked successful in hosted CI")
}
var duration = 0
if manual {
    guard args.count == 3, let seconds = Int(args[2]), (5...120).contains(seconds) else {
        fail("capture duration must be between 5 and 120 seconds")
    }
    duration = seconds
}
private let received = Received()
var client = MIDIClientRef()
checked(MIDIClientCreateWithBlock("TIHULU MIDI QA" as CFString, &client) { @Sendable _ in },
        "MIDI client creation")
defer { _ = MIDIClientDispose(client) }
var destination = MIDIEndpointRef()
checked(MIDIDestinationCreateWithBlock(client, receiverName as CFString, &destination) {
    @Sendable packetList, _ in
    received.append(packetList)
}, "MIDI QA destination")
defer { _ = MIDIEndpointDispose(destination) }

if ci {
    var output = MIDIPortRef()
    checked(MIDIOutputPortCreate(client, "TIHULU QA output" as CFString, &output),
            "MIDI output port")
    defer { _ = MIDIPortDispose(output) }
    // Two independent voices, authentic 53-EDO offsets, sustain before release,
    // and bends returned to center only after the pedal and notes have released.
    let a = 12.0 / 53.0 * 3.0
    let b = 12.0 / 53.0 * 7.0
    let pattern: [[UInt8]] = [
        [0xB1, 64, 127], pitchBend(1, a, range: 12), [0x91, 60, 94],
        [0xB2, 64, 127], pitchBend(2, b, range: 12), [0x92, 67, 91],
        pitchBend(1, a + 0.1, range: 12), [0x81, 60, 0], [0x82, 67, 0],
        [0xB1, 64, 0], [0xB2, 64, 0],
        pitchBend(1, 0, range: 12), pitchBend(2, 0, range: 12)
    ]
    for message in pattern { send(message, to: destination, via: output) }
    let deadline = Date().addingTimeInterval(3)
    while received.snapshot().count < pattern.count && Date() < deadline {
        RunLoop.current.run(until: Date().addingTimeInterval(0.02))
    }
    let actual = received.snapshot()
    guard actual == pattern else {
        _ = printSummary(actual, mode: "ci-loopback")
        fail("CoreMIDI did not preserve the complete ordered, per-channel 53-EDO pattern")
    }
    for (offset, midi) in [(a, pattern[1]), (b, pattern[4])] {
        let bend = Double(Int(midi[1]) + 128 * Int(midi[2]))
        let roundTrip = (bend - 8192) * 12 / 8192
        guard abs(roundTrip - offset) * 100 < 0.075 else {
            fail("14-bit bend quantization exceeded 0.075 cents")
        }
    }
    guard printSummary(actual, mode: "ci-loopback") else {
        fail("MIDI note lifecycle failed")
    }
    print("PASS: macOS CoreMIDI received the exact channel-isolated 53-EDO stream.")
    print("NOT TESTED: physical Trackpad/Magic Mouse, Logic Pro, AU/VST3 or audio.")
} else {
    print("MIDI QA destination: " + receiverName)
    print("In TIHULU Instrument choose this MIDI output, then perform your physical gestures.")
    print("Capture started for " + String(duration) + " seconds. No MIDI is sent to a DAW.")
    print("Release all fingers and the sustain pedal before capture ends.")
    fflush(stdout)
    RunLoop.current.run(until: Date().addingTimeInterval(Double(duration)))
    let actual = received.snapshot()
    guard printSummary(actual, mode: "manual-capture") else {
        fail("no complete note-on/note-off performance captured; check destination and release")
    }
    print("PASS: real application MIDI output reached the macOS QA destination.")
    print("Still NOT proved: raw contact geometry or audible DAW tuning.")
}
#else
#error("This verification requires macOS and CoreMIDI")
#endif
