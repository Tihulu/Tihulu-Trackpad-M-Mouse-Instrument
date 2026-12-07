#if os(macOS)
import CoreMIDI
import Foundation
import Testing
@testable import NoSpeakerMac

@Test(.enabled(if:ProcessInfo.processInfo.environment["TIHULU_NATIVE_OBSERVER_FIXTURE"] == "1" &&
                   ProcessInfo.processInfo.environment["CI"] == "true"))
@MainActor func nativePocketHapticInputReceivesOnlyItsDestinationAndRetiresQueuedPackets() async throws {
    var client = MIDIClientRef()
    try #require(makePlaybackFixtureClient(&client) == noErr)
    defer { _ = MIDIClientDispose(client) }
    var output = MIDIPortRef()
    try #require(MIDIOutputPortCreate(client, "Pocket fixture output" as CFString, &output) == noErr)
    defer { _ = MIDIPortDispose(output) }
    var other = MIDIEndpointRef()
    try #require(MIDISourceCreate(client, "Independent Pocket fixture source" as CFString, &other) == noErr)
    defer { _ = MIDIEndpointDispose(other) }

    func destinations() -> Set<MIDIEndpointRef> {
        Set((0..<MIDIGetNumberOfDestinations()).map { MIDIGetDestination($0) })
    }
    let before = destinations()
    func createdDestination() throws -> MIDIEndpointRef {
        // Only ever send to an endpoint created by this test instance.
        let matches = destinations().subtracting(before).filter { endpoint in
            var label: Unmanaged<CFString>?
            guard MIDIObjectGetStringProperty(endpoint, kMIDIPropertyDisplayName, &label) == noErr,
                  let label else { return false }
            return (label.takeRetainedValue() as String).contains(PocketHapticMIDIInput.name)
        }
        try #require(matches.count == 1)
        return try #require(matches.first)
    }
    func packet(_ bytes: [UInt8], send: (UnsafePointer<MIDIPacketList>) -> OSStatus) throws {
        var list = MIDIPacketList()
        let first = MIDIPacketListInit(&list)
        let appended = bytes.withUnsafeBufferPointer { buffer in
            MIDIPacketListAdd(&list, MemoryLayout<MIDIPacketList>.size, first, 0, buffer.count, buffer.baseAddress!) != nil
        }
        try #require(appended)
        try #require(send(&list) == noErr)
    }
    func waitFor(_ predicate: () -> Bool) async throws {
        let deadline = ContinuousClock.now.advanced(by: .seconds(2))
        while !predicate(), ContinuousClock.now < deadline { try await Task.sleep(for: .milliseconds(5)) }
        try #require(predicate())
    }

    let input = PocketHapticMIDIInput()
    defer { input.stop() }
    var firstSession: [[UInt8]] = [], secondSession: [[UInt8]] = [], failures: [String] = []
    try input.start(receive: { firstSession.append($0) }, failed: { failures.append($0) })
    let first = try createdDestination()
    let messages: [[UInt8]] = [[0x93, 60, 103], [0xB3, 64, 127], [0x83, 60, 0], [0xB3, 64, 0]]
    try packet([0x90, 72, 111]) { MIDIReceived(other, $0) }
    for bytes in messages {
        try packet(bytes) { MIDISend(output, first, $0) }
    }
    try await waitFor { firstSession.count >= messages.count }
    #expect(firstSession == messages)

    // Delivery runs on the main actor. Retire the old generation before yielding to its callback.
    try packet([0x90, 69, 88]) { MIDISend(output, first, $0) }
    input.stop()
    try input.start(receive: { secondSession.append($0) }, failed: { failures.append($0) })
    let second = try createdDestination()
    let next: [UInt8] = [0x92, 65, 100]
    try packet(next) { MIDISend(output, second, $0) }
    try await waitFor { !secondSession.isEmpty }
    #expect(secondSession == [next])
    #expect(firstSession == messages)
    input.stop()
    #expect(!destinations().contains(second))
    #expect(failures.isEmpty)
}
#endif
