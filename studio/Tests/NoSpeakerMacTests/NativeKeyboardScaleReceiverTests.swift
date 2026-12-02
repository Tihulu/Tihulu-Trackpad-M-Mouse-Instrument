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
    let outputName = "Keyboard scale fixture " + UUID().uuidString
    let fixtureOutput = ChordMIDIOutput(name: outputName)
    var disposalCalls = 0
    var disposalFaultReported = false
    var failNextPedalRelease = true
    let faultHost = NativeKeyboardScaleHost(output: fixtureOutput, disposeInputPort: { port in
        disposalCalls += 1
        // Never pass an already disposed handle back to CoreMIDI, even if the host regresses.
        guard !disposalFaultReported else { return -1 }
        let result = MIDIPortDispose(port)
        #expect(result == noErr)
        if result == noErr {
            disposalFaultReported = true
            return -1
        }
        return result
    }, releaseOutput: { command in
        if failNextPedalRelease, command.destination.kind == .sustain, command.value == 0 {
            failNextPedalRelease = false
            return false
        }
        return fixtureOutput.send(command)
    })
    func source() throws -> MIDIEndpointRef {
        var handle = MIDIEndpointRef()
        let name = "Keyboard fixture " + UUID().uuidString
        try #require(MIDISourceCreate(client, name as CFString, &handle) == noErr)
        return handle
    }
    func receive(_ source: MIDIEndpointRef, capacity: Int = 16) throws -> PlaybackFixtureTrace {
        let trace = PlaybackFixtureTrace(capacity: capacity)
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
    func waitFor(line: Int = #line, _ predicate: () -> Bool) async throws {
        let deadline = ContinuousClock.now.advanced(by: .seconds(2))
        while !predicate(), ContinuousClock.now < deadline { try await Task.sleep(for: .milliseconds(5)) }
        try #require(predicate(), "Timed out waiting for the keyboard receiver at line \(line)")
    }
    let other = try source()
    let independent = try receive(other)
    let filter = try #require(PhysicalKeyboardScaleLock(intervals: [0,2,4,5,7,9,11], root: 60))
    var retiredSession: UUID?
    enum Ending { case disconnect, manualStop, ambiguousDisposal }
    for ending in [Ending.disconnect, .manualStop, .ambiguousDisposal] {
        let host = ending == .ambiguousDisposal ? faultHost : NativeKeyboardScaleHost.shared
        let name = ending == .ambiguousDisposal ? outputName : NativeKeyboardScaleHost.outputName
        let input = try source()
        let selected = try #require(host.sources().first { $0.endpoint == input })
        host.start(source: selected, filter: filter, confirmedReleased: true, scaleDescription: "C major")
        try #require(host.occupied)
        #expect(host.activeFilter?.guideDisposition(60) == .member)
        #expect(host.activeFilter?.guideDisposition(61) == .locked)
        let session = try #require(host.sessionID)
        defer { host.stop(session: session) }
        let output = try NativeMIDIMonitor.resolve(name: name)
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
        if let retiredSession {
            host.stop(session: retiredSession)
            try #require(host.sessionID == session)
        }
        switch ending {
        case .disconnect:
            try #require(MIDIEndpointDispose(input) == noErr)
        case .manualStop:
            host.stop(session: session)
        case .ambiguousDisposal:
            host.stop(session: session)
            try #require(disposalFaultReported && disposalCalls == 1)
            try #require(host.inputUnavailable && host.outputCleanupPending && host.occupied)
            #expect(host.activeFilter?.guideDisposition(61) == .locked)
            try #require(host.sessionID == session)
            try await waitFor { trace.snapshot().count >= 5 }
            #expect(trace.snapshot().map(\.word).last == 0x20804000)
            let staleSession = try #require(retiredSession)
            host.stop(session: staleSession)
            try #require(host.outputCleanupPending && host.sessionID == session)
            host.stop(session: session)
        }
        try await waitFor { !host.occupied && trace.snapshot().count >= 6 }
        #expect(!host.outputCleanupPending)
        #expect(host.activeFilter == nil)
        if ending == .ambiguousDisposal {
            host.stop(session: session)
            host.stop()
            host.start(source: selected, filter: filter, confirmedReleased: true, scaleDescription: "C major")
            #expect(host.inputUnavailable && !host.occupied && host.sessionID == nil)
            #expect(disposalCalls == 1)
        }
        retiredSession = session
        try inject(other, [0x80, 67, 0])
        try await waitFor { independent.snapshot().count >= before + 2 }
        #expect(independent.snapshot().dropFirst(before).map(\.word) == [0x20904352, 0x20804300])
        #expect(trace.snapshot().map(\.word) == [
            0x20903c5e, 0x20803c00, 0x20b0407f, 0x2090405f, 0x20804000, 0x20b04000
        ])
    }

    // The workspace can unlock just C#4. C#5 is still outside the scale.
    let intervals = [0,2,4,5,7,9,11]
    let workspace = try #require(PracticeKeyPolicy(intervals: intervals, root: 60, mode: .locked))
    let token = workspace.settingException(61, allowed: true, allOctaves: false)
    let withUnlock = try #require(PhysicalKeyboardScaleLock(intervals: intervals, root: 60, overrideToken: token))
    let host = NativeKeyboardScaleHost.shared
    let input = try source()
    let selected = try #require(host.sources().first { $0.endpoint == input })
    host.start(source: selected, filter: withUnlock, confirmedReleased: true, scaleDescription: "C major with C#4")
    let session = try #require(host.sessionID)
    defer { host.stop(session: session) }
    let output = try NativeMIDIMonitor.resolve(name: NativeKeyboardScaleHost.outputName)
    let trace = try receive(output)
    try inject(input, [0x90, 73, 100])
    try inject(input, [0x80, 73, 0])
    try inject(input, [0x90, 61, 93])
    try await waitFor { trace.snapshot().count >= 1 }
    try inject(input, [0x80, 61, 0])
    try await waitFor { trace.snapshot().count >= 2 }
    host.stop(session: session)
    #expect(!host.occupied)
    #expect(trace.snapshot().map(\.word) == [0x20903d5d, 0x20803d00])

    // The following in-scale note fences both edges of C#4, even when both were muted.
    for mode in [PracticeKeyMode.free, .highlight, .locked] {
        let modeFilter = try #require(PhysicalKeyboardScaleLock(scale: CustomScale(), root: 60, mode: mode))
        host.start(source: selected, filter: modeFilter, confirmedReleased: true, scaleDescription: mode.rawValue)
        #expect(host.activeFilter?.mode == mode)
        let modeSession = try #require(host.sessionID)
        defer { host.stop(session: modeSession) }
        let modeOutput = try NativeMIDIMonitor.resolve(name: NativeKeyboardScaleHost.outputName)
        let modeTrace = try receive(modeOutput)
        try inject(input, [0x90, 61, 93])
        try inject(input, [0x80, 61, 0])
        try inject(input, [0x90, 60, 87])
        try inject(input, [0x80, 60, 0])
        try await waitFor { modeTrace.snapshot().last?.word == 0x20803c00 }
        let expected: [UInt32] = mode == .locked
            ? [0x20903c57, 0x20803c00]
            : [0x20903d5d, 0x20803d00, 0x20903c57, 0x20803c00]
        #expect(modeTrace.snapshot().map(\.word) == expected)
    }

    // Select the DAW port before arming. Receive the actual CoreMIDI stream
    // while a physical-keyboard fixture, surface and gamepad share CH 6.
    host.prepareStandardOutput()
    let standardPort = try NativeMIDIMonitor.resolve(name: NativeKeyboardScaleHost.outputName)
    let controlsTrace = try receive(standardPort)
    #expect(host.sessionID == nil && host.performanceRoute == nil)
    let standard = try #require(PhysicalKeyboardScaleLock(intervals: intervals, root: 60, channel: 5))
    host.start(source: selected, filter: standard, confirmedReleased: true, scaleDescription: "CH 6 controls")
    let route = try #require(host.performanceRoute)
    defer { host.stop(session: route.session) }
    #expect(route.target == .standard && route.channel == 5 && route.portName == NativeKeyboardScaleHost.outputName)
    #expect(host.activeWorldPerformanceSessionID == nil)
    let wheel = SensorDestination(.pitchBend)
    let stale = host.replaceAttachedControls(.helper, values: [wheel: .init(9500, neutral: 8192)], session: session)
    #expect(!stale)
    try inject(input, [0x95, 60, 90])
    try await waitFor { controlsTrace.snapshot().last?.word == 0x20953c5a }
    try #require(host.replaceAttachedControls(.gamepad, values: [wheel: .init(9216, neutral: 8192)], session: route.session))
    try #require(host.replaceAttachedControls(.helper, values: [wheel: .init(11264, neutral: 8192)], session: route.session))
    try inject(input, [0xe5, 0, 100])
    try inject(input, [0xb5, 1, 71])
    try await waitFor { controlsTrace.snapshot().last?.word == 0x20b50147 }
    try inject(input, [0xe5, 0, 64])
    try await waitFor { controlsTrace.snapshot().count >= 6 }
    try #require(host.replaceAttachedControls(.helper, values: [:], session: route.session))
    try #require(host.replaceAttachedControls(.gamepad, values: [:], session: route.session))
    try inject(input, [0xb5, 64, 127])
    try await waitFor { controlsTrace.snapshot().last?.word == 0x20b5407f }
    try #require(host.setAttachedPedal(.helper, value: 127, session: route.session))
    try inject(input, [0xb5, 64, 0])
    try inject(input, [0x85, 60, 0])
    try await waitFor { controlsTrace.snapshot().last?.word == 0x20853c00 }
    try #require(host.setAttachedPedal(.helper, value: 0, session: route.session))
    host.stop(session: route.session)
    try await waitFor { controlsTrace.snapshot().last?.word == 0x20b50100 }
    #expect(controlsTrace.snapshot().map(\.word) == [
        0x20953c5a, 0x20e50048, 0x20e50058, 0x20e50064, 0x20b50147, 0x20e50058,
        0x20e50048, 0x20e50040, 0x20b5407f, 0x20853c00, 0x20b54000, 0x20b50100
    ])

    let hicaz = try #require(WorldTuningLibrary.preset(id: "tr.hicaz-a"))
    let world = try #require(PhysicalKeyboardScaleLock(world: hicaz, root: 60, channel: 0, mode: .locked))
    host.prepareWorldOutput()
    #expect(!host.occupied)
    let mpe = try NativeMIDIMonitor.resolve(name: NativeKeyboardScaleHost.worldOutputName)
    let worldTrace = try receive(mpe)
    host.start(source: selected, filter: world, confirmedReleased: true, scaleDescription: "World Hicaz")
    let worldSession = try #require(host.sessionID)
    defer { host.stop(session: worldSession) }
    #expect(host.performanceRoute == nil)
    let stalePedal = host.setAttachedPedal(.helper, value: 127, session: route.session)
    #expect(!stalePedal)
    let standardTrace = try receive(output)
    try inject(input, [0x90, 62, 80]) // outside Hicaz
    try inject(input, [0x90, 61, 93]) // +13.2075 cents on member channel 2
    try inject(input, [0x80, 61, 0])
    try await waitFor { worldTrace.snapshot().last?.word == 0x20813d00 }
    host.stop(session: worldSession)
    try await waitFor { worldTrace.snapshot().last?.word == 0x20e10040 }
    #expect(worldTrace.snapshot().map(\.word) == [0x20e11d44, 0x20913d5d, 0x20813d00, 0x20e10040])
    #expect(standardTrace.snapshot().isEmpty)

    let nihavend = try #require(WorldTuningLibrary.preset(id: "tr.nihavend"))
    let permitted = try #require(PhysicalKeyboardScaleLock(world: nihavend, root: 60, channel: 0,
                                                           mode: .locked, keyPermissions: [61: true, 62: false]))
    let prior = worldTrace.snapshot().count
    host.start(source: selected, filter: permitted, confirmedReleased: true, scaleDescription: "Nihâvend exact keys")
    let permissionSession = try #require(host.sessionID)
    defer { host.stop(session: permissionSession) }
    try inject(input, [0x90, 62, 92]) // Locked D4, despite its normal scale membership.
    try inject(input, [0x80, 62, 0])
    try inject(input, [0x90, 73, 92]) // C#5 is outside and has no override.
    try inject(input, [0x80, 73, 0])
    try inject(input, [0x90, 61, 89])
    try inject(input, [0x90, 63, 87])
    try await waitFor { worldTrace.snapshot().last?.word == 0x20923f57 }
    host.stop(session: permissionSession)
    try await waitFor { worldTrace.snapshot().last?.word == 0x20e20040 }
    #expect(worldTrace.snapshot().dropFirst(prior).map(\.word) == [
        0x20e10040, 0x20913d59, 0x20e2183e, 0x20923f57,
        0x20813d00, 0x20823f00, 0x20e20040
    ])
    #expect(!host.occupied && standardTrace.snapshot().isEmpty)

    // Two keyboard zones share a CoreMIDI endpoint. Watch the actual Logic
    // port while a surface wheel and a gamepad pedal are attached.
    let logicFilter = try #require(PhysicalKeyboardScaleLock(world: hicaz, root: 60, channel: 5, mode: .locked,
        keyPermissions: [60: true, 64: true], centOverrides: [60: 25, 64: -25], nativeLogicSustain: true))
    host.prepareWorldOutput(nativeLogicSustain: true)
    let logicPort = try NativeMIDIMonitor.resolve(name: NativeKeyboardScaleHost.worldLogicOutputName)
    let logicTrace = try receive(logicPort, capacity: 32)
    let oldWorldCount = worldTrace.snapshot().count
    host.start(source: selected, filter: logicFilter, confirmedReleased: true, scaleDescription: "CH 6 World Logic split")
    let logicSession = try #require(host.activeWorldLogicSessionID)
    defer { host.stop(session: logicSession) }
    // Other channel's wheel and pedal, selected channel's pressure and unassigned CC.
    let extra: [UInt8] = [0xe4, 0, 100, 0xb4, 64, 127, 0xa5, 60, 63, 0xb5, 16, 80]
    let split = Array(repeating: extra, count: 8).flatMap { $0 }
    try inject(input, split + [0x95, 60, 99, 0x95, 64, 88])
    try await waitFor { logicTrace.snapshot().last?.word == 0x20924058 }
    try #require(host.replaceAttachedControls(.helper, values: [wheel: .init(11264, neutral: 8192)], session: logicSession))
    try inject(input, split + [0xe5, 0, 100, 0xb5, 1, 71, 0xb5, 64, 95])
    try await waitFor { logicTrace.snapshot().last?.word == 0x20b0405f }
    try #require(host.setAttachedPedal(.gamepad, value: 127, session: logicSession))
    try inject(input, split + [0xe5, 0, 64, 0xb5, 64, 0, 0x85, 64, 0])
    try await waitFor { logicTrace.snapshot().last?.word == 0x20824000 }
    #expect(host.activeFilter?.heldInputNotes == [60])
    try #require(host.setAttachedPedal(.gamepad, value: 0, session: logicSession))
    try #require(host.replaceAttachedControls(.helper, values: [:], session: logicSession))
    try inject(input, split + [0xb5, 1, 0, 0x85, 60, 0])
    try await waitFor { logicTrace.snapshot().last?.word == 0x20813c00 }
    host.stop(session: logicSession)
    try await waitFor { logicTrace.snapshot().last?.word == 0x20e20040 }
    #expect(logicTrace.snapshot().map(\.word) == [
        0x20e10048, 0x20913c63, 0x20e20038, 0x20924058,
        0x20e00058, 0x20e00064, 0x20b00147, 0x20b0405f,
        0x20b0407f, 0x20e00058, 0x20824000, 0x20b04000,
        0x20e00040, 0x20b00100, 0x20813c00, 0x20e10040, 0x20e20040
    ])
    #expect(!host.occupied && standardTrace.snapshot().isEmpty && worldTrace.snapshot().count == oldWorldCount)

    // Exercise the same strip entry point used by both Studio surfaces.
    let barTrace = try receive(logicPort, capacity: 40)
    host.start(source: selected, filter: logicFilter, confirmedReleased: true, scaleDescription: "World Touch Bar")
    let barSession = try #require(host.activeWorldLogicSessionID)
    defer { host.stop(session: barSession) }
    var helperEnded: [UUID] = []
    var barEnded: [UUID] = []
    try #require(host.observeHelperTermination(session: barSession) { helperEnded.append($0) })
    try #require(host.observeTermination(of: .touchBar, session: barSession) { barEnded.append($0) })
    #expect(!host.observeTermination(of: .touchBar, session: barSession) { _ in })
    #expect(!host.setTouchBarControl(.pitchBend, position: 1, session: logicSession))
    #expect(!host.setTouchBarControl(.fretless, position: 1, session: barSession))
    try inject(input, [0x95, 60, 99, 0x95, 64, 88, 0xb5, 64, 93])
    try await waitFor { barTrace.snapshot().last?.word == 0x20b0405d }
    for zone in TouchBarProfile.liftConfigurableZones {
        let position = zone == .expression ? 0.0 : 1.0
        try #require(host.setTouchBarControl(zone, position: position, session: barSession))
        try #require(host.setTouchBarControl(zone, position: position, session: barSession))
    }
    try #require(host.setAttachedPedal(.touchBar, value: 127, session: barSession))
    try #require(host.replaceAttachedControls(.helper, values: [wheel: .init(11264, neutral: 8192)], session: barSession))
    try #require(host.releaseTouchBarControls(session: barSession))
    try #require(host.releaseTouchBarControls(session: barSession))
    try await waitFor { barTrace.snapshot().last?.word == 0x20b04a00 }
    #expect(host.activeFilter?.heldInputNotes == [60, 64])
    let prefix: [UInt32] = [0x20e10048, 0x20913c63, 0x20e20038, 0x20924058, 0x20b0405d,
                            0x20e07f7f, 0x20b0017f, 0x20b00b00, 0x20b04a7f, 0x20b0047f,
                            0x20b0407f, 0x20e00058, 0x20b0405d, 0x20b00100, 0x20b00400, 0x20b00b7f, 0x20b04a00]
    #expect(barTrace.snapshot().map(\.word) == prefix)
    try inject(input, [0xb5, 64, 0, 0x85, 60, 0, 0x85, 64, 0])
    try await waitFor { barTrace.snapshot().last?.word == 0x20824000 }
    host.stop(session: barSession)
    #expect(helperEnded == [barSession] && barEnded == [barSession])
    host.start(source: selected, filter: logicFilter, confirmedReleased: true, scaleDescription: "Replacement keyboard")
    let replacement = try #require(host.activeWorldLogicSessionID)
    defer { host.stop(session: replacement) }
    #expect(replacement != barSession)
    #expect(!host.setTouchBarControl(.vibrato, position: 1, session: barSession))
    #expect(!host.setAttachedPedal(.touchBar, value: 127, session: barSession))
    #expect(!host.releaseTouchBarControls(session: barSession))
    try #require(host.observeTermination(of: .touchBar, session: replacement) { barEnded.append($0) })
    host.removeTermination(of: .touchBar, session: barSession)
    try #require(host.setTouchBarControl(.pitchBend, position: 1, session: replacement))
    try await waitFor { barTrace.snapshot().last?.word == 0x20e07f7f }
    host.stop(session: replacement)
    #expect(helperEnded == [barSession] && barEnded == [barSession, replacement])
}
#endif
