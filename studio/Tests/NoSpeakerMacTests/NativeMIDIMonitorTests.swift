#if os(macOS)
import Foundation
import CoreMIDI
import Testing
import NoSpeakerCore
@testable import NoSpeakerMac

/// This test creates only a uniquely named virtual source on a disposable
/// CI runner. Never emits fixture traffic into a user's local MIDI graph.
private func makeObserverFixtureClient(_ client:inout MIDIClientRef)->OSStatus {
    MIDIClientCreateWithBlock("TIHULU CI observer fixture" as CFString,&client) { @Sendable _ in }
}

@Test(.enabled(if:ProcessInfo.processInfo.environment["TIHULU_NATIVE_OBSERVER_FIXTURE"] == "1" &&
                  ProcessInfo.processInfo.environment["CI"] == "true"))
@MainActor func nativeObserverReceivesIsolatedFixtureAndClosesItsPort() async throws {
    var client=MIDIClientRef()
    let status=makeObserverFixtureClient(&client)
    try #require(status==noErr && client != 0)
    defer { _ = MIDIClientDispose(client) }
    var source=MIDIEndpointRef()
    let name="TIHULU CI "+UUID().uuidString
    let created=MIDISourceCreate(client,name as CFString,&source)
    try #require(created==noErr && source != 0)
    defer { _ = MIDIEndpointDispose(source) }
    var display:Unmanaged<CFString>?
    let named=MIDIObjectGetStringProperty(source,kMIDIPropertyDisplayName,&display)
    try #require(named==noErr)
    let label=try #require(display).takeRetainedValue() as String
    let resolved=try NativeMIDIMonitor.resolve(name:label)
    #expect(resolved==source)
    print("Native observer fixture: source resolved; opening receive port")
    let report=try await NativeMIDIMonitor.observe(sourceName:label,seconds:1,onConnected:{
        print("Native observer fixture: connected; injecting isolated packet")
        // Channel pressure zero, only from the disposable virtual source.
        // No physical output or destination is opened.
        var list=MIDIPacketList()
        let packet=MIDIPacketListInit(&list)
        let bytes:[UInt8]=[0xD0,0]
        let added=bytes.withUnsafeBufferPointer { buffer in
            MIDIPacketListAdd(&list,MemoryLayout<MIDIPacketList>.size,packet,
                              0,buffer.count,buffer.baseAddress!) != nil
        }
        try #require(added)
        let sent=MIDIReceived(source,&list)
        try #require(sent==noErr)
    })
    print("Native observer fixture: first session closed")
    #expect(report.callbackCount>=1)
    #expect(report.packetCount>=1)
    #expect(report.sourceStillPresent && report.cleanupConfirmed)
    // Cancellation while connected must never return a successful report.
    let cancelled=Task { @MainActor in
        try await NativeMIDIMonitor.observe(sourceName:label,seconds:10,onConnected:{
            withUnsafeCurrentTask { $0?.cancel() }
        })
    }
    do {
        _ = try await cancelled.value
        Issue.record("Cancelled native observation unexpectedly succeeded")
    } catch is CancellationError {
        // Expected: no successful report from a cancelled session.
    }
    // A second idle session must not inherit the first session's counts.
    let next=try await NativeMIDIMonitor.observe(sourceName:label,seconds:1)
    #expect(next.callbackCount==0 && next.packetCount==0 && next.cleanupConfirmed)
}

@Test @MainActor func nativeObserverRejectsInvalidDurationBeforeInventoryAccess() async {
    await #expect(throws:NativeMIDIMonitor.Failure.self) {
        try await NativeMIDIMonitor.observe(sourceName:"",seconds:0)
    }
}

@Test @MainActor func nativeObserverCancellationPrecedesInventoryAccess() async {
    let cancelled=Task { @MainActor in
        withUnsafeCurrentTask { $0?.cancel() }
        return try await NativeMIDIMonitor.observe(sourceName:"",seconds:1)
    }
    do {
        _ = try await cancelled.value
        Issue.record("Cancelled native observation unexpectedly succeeded")
    } catch is CancellationError {
        // Expected before source resolution.
    } catch {
        Issue.record("Unexpected error: \(error)")
    }
}
@Test(.enabled(if:ProcessInfo.processInfo.environment["TIHULU_NATIVE_OBSERVER_FIXTURE"] == "1" &&
                  ProcessInfo.processInfo.environment["CI"] == "true"))
@MainActor func nativeObserverRefusesSuccessAfterIdentityLoss() async throws {
    var client=MIDIClientRef()
    try #require(makeObserverFixtureClient(&client)==noErr && client != 0)
    defer { _=MIDIClientDispose(client) }
    var source=MIDIEndpointRef()
    let name="TIHULU observer identity fixture "+UUID().uuidString
    try #require(MIDISourceCreate(client,name as CFString,&source)==noErr && source != 0)
    defer { _=MIDIEndpointDispose(source) }
    do {
        _=try await NativeMIDIMonitor.observe(sourceName:name,seconds:1,onConnected:{
            let renamed="TIHULU retired observer "+UUID().uuidString
            try #require(MIDIObjectSetStringProperty(source,kMIDIPropertyName,renamed as CFString)==noErr)
        })
        Issue.record("Observation returned success after original source identity changed")
    } catch NativeMIDIMonitor.Failure.sourceUnavailable {
        // Expected: ambiguous counts cannot be returned as success.
    }
    try #require(MIDIObjectSetStringProperty(source,kMIDIPropertyName,name as CFString)==noErr)
    let next=try await NativeMIDIMonitor.observe(sourceName:name,seconds:1)
    #expect(next.cleanupConfirmed && next.sourceStillPresent && next.callbackCount==0)
}
@Test(.enabled(if:ProcessInfo.processInfo.environment["TIHULU_NATIVE_OBSERVER_FIXTURE"] == "1" &&
                  ProcessInfo.processInfo.environment["CI"] == "true"))
@MainActor func nativeObserverSharedClientSurvivesIndependentPortCleanup() async throws {
    let client=try MIDIProcessClient.shared.acquire()
    let nameA="TIHULU shared observer A "+UUID().uuidString
    let nameB="TIHULU shared observer B "+UUID().uuidString
    var a=MIDIEndpointRef(),b=MIDIEndpointRef()
    try #require(MIDISourceCreate(client,nameA as CFString,&a)==noErr && a != 0)
    defer { _=MIDIEndpointDispose(a) }
    try #require(MIDISourceCreate(client,nameB as CFString,&b)==noErr && b != 0)
    defer { _=MIDIEndpointDispose(b) }
    var readyA=false,readyB=false
    let first=Task { @MainActor in
        try await NativeMIDIMonitor.observe(sourceName:nameA,seconds:10,onConnected:{ readyA=true })
    }
    defer { first.cancel() }
    let second=Task { @MainActor in
        try await NativeMIDIMonitor.observe(sourceName:nameB,seconds:2,onConnected:{ readyB=true })
    }
    defer { second.cancel() }
    let deadline=ContinuousClock().now.advanced(by:.seconds(1))
    while (!readyA || !readyB) && ContinuousClock().now<deadline {
        try await Task.sleep(nanoseconds:5_000_000)
    }
    try #require(readyA && readyB)
    first.cancel()
    do {
        _=try await first.value
        Issue.record("Cancelled first observation returned success")
    } catch is CancellationError {}
    #expect(try MIDIProcessClient.shared.acquire()==client)
    // Send a harmless channel-pressure packet on the second fixture
    // source only, after the first observation has fully cleaned up.
    var list=MIDIPacketList()
    let packet=MIDIPacketListInit(&list)
    let bytes:[UInt8]=[0xD0,0]
    let added=bytes.withUnsafeBufferPointer { buffer in
        MIDIPacketListAdd(&list,MemoryLayout<MIDIPacketList>.size,packet,
                          0,buffer.count,buffer.baseAddress!) != nil
    }
    try #require(added)
    try #require(MIDIReceived(b,&list)==noErr)
    let report=try await second.value
    #expect(report.callbackCount>=1 && report.packetCount>=1 && report.cleanupConfirmed)
    #expect(try MIDIProcessClient.shared.acquire()==client)
    let again=try await NativeMIDIMonitor.observe(sourceName:nameA,seconds:1)
    #expect(again.packetCount==0 && again.cleanupConfirmed)
    try await verifyNamedJamInputs(client: client)
}

/// Use the same public outputs as the Builder. Observe the actual two sources in the isolated CI process.
@MainActor private func verifyNamedJamInputs(client: MIDIClientRef) async throws {
    let patch = try #require(MusicianQuickStart.webcamDuo.patch())
    let plan = try #require(RemotePlayerMIDIPlan(patch: patch))
    let outputs = RemotePlayerMIDIOutputs()
    try outputs.open()
    let phoneSource = try NativeMIDIMonitor.resolve(name: RemotePlayerMIDIPlan.Port.phone.rawValue)
    let tabletSource = try NativeMIDIMonitor.resolve(name: RemotePlayerMIDIPlan.Port.tablet.rawValue)
    try #require(phoneSource != tabletSource)
    let phone = PlaybackFixtureTrace(capacity: 8), tablet = PlaybackFixtureTrace(capacity: 8)
    var phoneInput = MIDIPortRef(), tabletInput = MIDIPortRef()
    try #require(makePlaybackFixturePort(client, &phoneInput, trace: phone, allowBatch: true) == noErr)
    defer { _ = MIDIPortDispose(phoneInput) }
    try #require(makePlaybackFixturePort(client, &tabletInput, trace: tablet, allowBatch: true) == noErr)
    defer { _ = MIDIPortDispose(tabletInput) }
    try #require(MIDIPortConnectSource(phoneInput, phoneSource, nil) == noErr)
    try #require(MIDIPortConnectSource(tabletInput, tabletSource, nil) == noErr)

    let first = SensorDestination(.note, channel: 0, number: 60)
    let second = SensorDestination(.note, channel: 1, number: 60)
    let wheel = SensorDestination(.pitchBend, channel: 0)
    try #require(outputs.send(.init(first, value: 91), plan: plan))
    try #require(outputs.send(.init(second, value: 82), plan: plan))
    try #require(outputs.send(.init(wheel, value: 12288), plan: plan))
    try #require(outputs.send(.init(first, value: 0), plan: plan))
    try #require(outputs.send(.init(wheel, value: 8192), plan: plan))
    #expect(!outputs.send(.init(.init(.note, channel: 8, number: 60), value: 110), plan: plan))
    func waitFor(_ predicate: () -> Bool) async throws {
        let until = ContinuousClock.now.advanced(by: .seconds(2))
        while !predicate(), ContinuousClock.now < until { try await Task.sleep(for: .milliseconds(5)) }
        try #require(predicate())
    }
    try await waitFor { phone.snapshot().count >= 4 && tablet.snapshot().count >= 1 }
    #expect(phone.snapshot().map(\.word) == [0x20903c5b, 0x20e00060, 0x20803c00, 0x20e00040])
    #expect(tablet.snapshot().map(\.word) == [0x20913c52])
    try #require(outputs.send(.init(second, value: 0), plan: plan))
    try await waitFor { tablet.snapshot().count >= 2 }
    #expect(tablet.snapshot().map(\.word) == [0x20913c52, 0x20813c00])
    #expect(phone.snapshot().count == 4)
    print("Jam MIDI: 2 distinct named CoreMIDI sources, Phone 4/4 packets and Tablet 2/2 packets")
}
#endif
