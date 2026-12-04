#if os(macOS)
import CoreMIDI
import Foundation
import Testing
import NoSpeakerCore
@testable import NoSpeakerMac

// Synthetic observations enter the same physical router used by Vision. A separate
// CoreMIDI client reads the named Builder source that a Logic instrument can select.
@Test(.enabled(if:ProcessInfo.processInfo.environment["TIHULU_NATIVE_OBSERVER_FIXTURE"] == "1" &&
                  ProcessInfo.processInfo.environment["CI"] == "true"))
@MainActor func nativeWebcamLogicReceiverObservesNotesAndHelperRelease() async throws {
    let notes = try #require(MusicianQuickStart.macWebcamNotes.patch())
    let helper = try #require(MusicianQuickStart.macWebcamHelper.patch())
    let name = try #require(DAWSetupProjection(patch: notes, sendMIDI: true).port)
    try #require(name == "TIHULU Instrument Builder")
    try #require(DAWSetupProjection(patch: helper, sendMIDI: true).port == name)

    var client = MIDIClientRef()
    try #require(makePlaybackFixtureClient(&client) == noErr && client != 0)
    defer { _ = MIDIClientDispose(client) }
    let output = ChordMIDIOutput(name: name)
    try output.open()
    let source = try NativeMIDIMonitor.resolve(name: name)
    let trace = PlaybackFixtureTrace(capacity: 64)
    var port = MIDIPortRef()
    try #require(makePlaybackFixturePort(client, &port, trace: trace, allowBatch: true) == noErr && port != 0)
    defer { _ = MIDIPortDispose(port) }
    try #require(MIDIPortConnectSource(port, source, nil) == noErr)
    defer { _ = MIDIPortDisconnectSource(port, source) }

    var router = PhysicalPatchRuntime()
    var ledger = PatchOutputLedger()
    func observe(_ commands: [SensorCommand]) async throws -> [UInt32] {
        let start = trace.snapshot().count
        for command in commands {
            let delivered = ledger.deliver(command, send: output.send)
            try #require(delivered)
        }
        let end = start + commands.count
        let deadline = ContinuousClock.now.advanced(by: .seconds(2))
        while trace.snapshot().count < end && ContinuousClock.now < deadline {
            try await Task.sleep(for: .milliseconds(5))
        }
        let samples = trace.snapshot()
        try #require(samples.count == end)
        return samples.dropFirst(start).map(\.word)
    }

    try router.configure(notes)
    try ledger.configure(notes)
    let open = try #require(AirHandSample.debugSample(x: 0.8, y: 0.7, aperture: 0.9))
    let pinch = try #require(AirHandSample.debugSample(x: 0.8, y: 0.7, aperture: 0.05))
    _ = try await observe(router.receiveHand(open, hostTime: 1, now: 1))
    let attack = try await observe(router.receiveHand(pinch, hostTime: 1.07, now: 1.07))
    #expect(attack.contains { ($0 & 0xffffff00) == 0x20903c00 && ($0 & 0x7f) > 0 })
    let release = try await observe(router.receiveHand(open, hostTime: 1.14, now: 1.14))
    #expect(release.contains(0x20803c00))
    _ = try await observe(router.releaseCamera())
    try #require(ledger.outstanding.isEmpty)

    try router.configure(helper)
    try ledger.configure(helper)
    var movement = try await observe(router.receiveHelperHands(left: open, right: open, hostTime: 2, now: 2))
    movement += try await observe(router.receiveHelperHands(left: open, right: open, hostTime: 2.07, now: 2.07))
    #expect(movement.contains { ($0 & 0xffffff00) == 0x20b00100 && ($0 & 0x7f) > 0 })
    #expect(movement.contains { ($0 & 0xffff0000) == 0x20e00000 && ($0 & 0x7f) > 64 })
    #expect(movement.allSatisfy { ($0 & 0xffff0000) == 0x20e00000 || ($0 & 0xffffff00) == 0x20b00100 })
    let liftLeft = try await observe(router.receiveHelperHands(left: nil, right: open, hostTime: 2.14, now: 2.14))
    #expect(liftLeft == [0x20e00040])
    let lost = try await observe(router.releaseCamera())
    #expect(lost == [0x20b00100])
    #expect(ledger.outstanding.isEmpty)
}
#endif
