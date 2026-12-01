#if os(macOS)
import CoreMIDI
import Foundation
import Testing
import NoSpeakerCore
@testable import NoSpeakerMac

@Test(.enabled(if:ProcessInfo.processInfo.environment["TIHULU_NATIVE_OBSERVER_FIXTURE"] == "1" &&
                   ProcessInfo.processInfo.environment["CI"] == "true"))
@MainActor func nativeKeyboardScaleReceiverVerifiesScopedCleanup() async throws {
    var client = MIDIClientRef()
    try #require(makePlaybackFixtureClient(&client) == noErr)
    defer { _ = MIDIClientDispose(client) }
    let host = NativeKeyboardScaleHost.shared
    defer { host.stop() }
    func source() throws -> MIDIEndpointRef {
        var handle = MIDIEndpointRef()
        let name = "Keyboard fixture " + UUID().uuidString
        try #require(MIDISourceCreate(client, name as CFString, &handle) == noErr)
        return handle
    }
    func receive(_ source: MIDIEndpointRef) throws -> PlaybackFixtureTrace {
        let trace = PlaybackFixtureTrace()
        var port = MIDIPortRef()
        try #require(makePlaybackFixturePort(client, &port, trace: trace, allowBatch: true) == noErr)
        try #require(MIDIPortConnectSource(port, source, nil) == noErr)
        return trace
    }
    func inject(_ source: MIDIEndpointRef, _ bytes: [UInt8]) throws {
        var list = MIDIPacketList()
        let first = MIDIPacketListInit(&list)
        let added = bytes.withUnsafeBufferPointer {
            MIDIPacketListAdd(&list, MemoryLayout<MIDIPacketList>.size, first, 0, $0.count, $0.baseAddress!) != nil
        }
        try #require(added)
        try #require(MIDIReceived(source, &list) == noErr)
    }
    func waitFor(_ predicate: () -> Bool) async throws {
        let deadline = ContinuousClock.now.advanced(by: .seconds(2))
        while !predicate(), ContinuousClock.now < deadline { try await Task.sleep(for: .milliseconds(5)) }
        try #require(predicate())
    }
    let other = try source()
    let independent = try receive(other)
    let filter = try #require(PhysicalKeyboardScaleLock(intervals: [0,2,4,5,7,9,11], root: 60))
    var retiredSession: UUID?
    for disconnect in [true, false] {
        let input = try source()
        let selected = try #require(host.sources().first { $0.endpoint == input })
        host.start(source: selected, filter: filter, confirmedReleased: true, scaleDescription: "C major")
        try #require(host.occupied)
        let output = try NativeMIDIMonitor.resolve(name: NativeKeyboardScaleHost.outputName)
        #expect(!host.sources().contains { $0.endpoint == output })
        let trace = try receive(output)
        let before = independent.snapshot().count
        try inject(other, [0x90, 67, 82])
        try inject(input, [0x90, 61, 100])
        try inject(input, [0x91, 62, 100])
        try inject(input, [0x90, 60, 94])
        try await waitFor { trace.snapshot().count >= 1 }
        try inject(input, [0x80, 60, 0])
        try await waitFor { trace.snapshot().count >= 2 }
        try inject(input, [0xb0, 64, 127])
        try await waitFor { trace.snapshot().count >= 3 }
        try inject(input, [0x90, 64, 95])
        try await waitFor { trace.snapshot().count >= 4 }
        let session = try #require(host.sessionID)
        if let retiredSession {
            host.stop(session: retiredSession)
            try #require(host.sessionID == session)
        }
        if disconnect { try #require(MIDIEndpointDispose(input) == noErr) }
        else { host.stop(session: session) }
        try await waitFor { !host.occupied && trace.snapshot().count >= 6 }
        retiredSession = session
        try inject(other, [0x80, 67, 0])
        try await waitFor { independent.snapshot().count >= before + 2 }
        #expect(independent.snapshot().dropFirst(before).map(\.word) == [0x20904352, 0x20804300])
        #expect(trace.snapshot().map(\.word) == [
            0x20903c5e, 0x20803c00, 0x20b0407f, 0x2090405f, 0x20804000, 0x20b04000
        ])
    }
}
#endif
