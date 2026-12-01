import Testing
@testable import NoSpeakerMac

@Test func incomingNotesStaySilentUntilRoutedAndNeverReplayAcrossDisable() {
    var route = IncomingHapticPlayback()
    route.noteOn(channel: 0, note: 60, velocity: 100, now: 1)
    route.control(channel: 0, controller: 64, value: 127)
    #expect(route.gates.notes.isEmpty)
    let silentAttacks = route.drainAttacks(now: 1)
    #expect(silentAttacks.isEmpty)
    route.setEnabled(true)
    #expect(route.gates.notes.isEmpty)
    let first = route.revision
    route.noteOn(channel: 0, note: 62, velocity: 100, now: 2)
    #expect(route.gates.notes.count == 1)
    let activeAttacks = route.drainAttacks(now: 2)
    #expect(activeAttacks.count == 1)
    route.setEnabled(true)
    #expect(route.admits(first))
    route.noteOff(channel: 0, note: 62)
    #expect(route.gates.notes.isEmpty)
    route.noteOn(channel: 0, note: 64, velocity: 100, now: 3)
    route.setEnabled(false)
    route.setEnabled(true)
    #expect(!route.admits(first))
    #expect(route.gates.notes.isEmpty)
    let staleAttacks = route.drainAttacks(now: 3)
    #expect(staleAttacks.isEmpty)
}

#if os(macOS)
import CoreMIDI
import Foundation

/// Called inside the isolated Touch Bar fixture on the CI Mac. Observe the actual
/// bridge render callback with a recording sink in place of a physical motor.
@MainActor func checkTouchBarBridgeHapticRouting(client: MIDIClientRef) async throws {
    let frames = PlaybackFixtureTrace()
    let messages = PlaybackFixtureTrace()
    var input = MIDIEndpointRef()
    try #require(MIDISourceCreate(client, "Touch Bar haptics test input" as CFString, &input) == noErr)
    defer { MIDIEndpointDispose(input) }
    let bridge = MIDIHapticService(renderFrame: { _ in frames.record(1) })
    try bridge.start(masterLevel: 1, inputHapticsEnabled: false, onMessage: { message in
        messages.record(UInt32(message.note))
    })
    defer { bridge.stop() }

    func strike(_ note: UInt8) throws {
        var list = MIDIPacketList()
        let first = MIDIPacketListInit(&list)
        let bytes: [UInt8] = [0x90, note, 80]
        try #require(bytes.withUnsafeBufferPointer {
            MIDIPacketListAdd(&list, MemoryLayout<MIDIPacketList>.size, first, 0, $0.count, $0.baseAddress!) != nil
        })
        try #require(MIDIReceived(input, &list) == noErr)
    }
    func waitFor(_ predicate: () -> Bool) async throws {
        let deadline = ContinuousClock.now.advanced(by: .seconds(2))
        while !predicate(), ContinuousClock.now < deadline { try await Task.sleep(for: .milliseconds(5)) }
        try #require(predicate())
    }
    bridge.sendTouchBarControl(.init(.controlChange, channel: 0, number: 1), value: 94)
    try strike(60)
    try await waitFor { messages.snapshot().contains { $0.word == 60 } }
    try await Task.sleep(for: .milliseconds(60))
    #expect(frames.snapshot().isEmpty)
    let snapshot = try #require(bridge.incomingSnapshot(since: nil))
    #expect(snapshot.notes.contains { $0.note == 60 })
    #expect(bridge.incomingSnapshot(since: snapshot.revision) == nil)
    bridge.setInputHapticsEnabled(true)
    try await Task.sleep(for: .milliseconds(60))
    #expect(frames.snapshot().isEmpty)
    try strike(62)
    try await waitFor { !frames.snapshot().isEmpty }
    bridge.setInputHapticsEnabled(false)
    let stopped = frames.snapshot().count
    try strike(65)
    try await waitFor { messages.snapshot().contains { $0.word == 65 } }
    try await Task.sleep(for: .milliseconds(60))
    #expect(frames.snapshot().count == stopped)
}
#endif
