#if os(macOS)
import CoreMIDI
import Foundation
import Testing
import NoSpeakerCore
@testable import NoSpeakerMac

// Exercise the same host, invitations and frame decoder as LAN sessions, with isolated
// CoreMIDI receivers. The transport events are injected; this does not exercise Wi-Fi.
@Test(.enabled(if: ProcessInfo.processInfo.environment["TIHULU_NATIVE_OBSERVER_FIXTURE"] == "1" &&
                   ProcessInfo.processInfo.environment["CI"] == "true"))
@MainActor func nativeFourCameraPlayersReachIndependentMIDIInputs() async throws {
    let preset = PerformanceGroupStarterPreset.webcamQuartet
    let profile = try #require(preset.makeProfile())
    let host = PerformanceGroupMIDIHost.shared
    try host.startGamepads(profile: profile, allowRemote: true)
    defer { _ = host.panic(); _ = host.close() }
    var client = MIDIClientRef()
    try #require(makePlaybackFixtureClient(&client) == noErr && client != 0)
    defer { _ = MIDIClientDispose(client) }
    var traces: [PlaybackFixtureTrace] = []
    var inputs: [(MIDIPortRef, MIDIEndpointRef)] = []
    defer {
        for (port, endpoint) in inputs {
            _ = MIDIPortDisconnectSource(port, endpoint)
            _ = MIDIPortDispose(port)
        }
    }
    for group in profile.groups {
        let endpoint = try NativeMIDIMonitor.resolve(name: group.plannedPortName)
        let trace = PlaybackFixtureTrace()
        var port = MIDIPortRef()
        try #require(makePlaybackFixturePort(client, &port, trace: trace, allowBatch: true) == noErr && port != 0)
        inputs.append((port, endpoint))
        try #require(MIDIPortConnectSource(port, endpoint, nil) == noErr)
        traces.append(trace)
    }
    let run = try host.beginRemoteGroupBridge()
    func now() -> Double { ProcessInfo.processInfo.systemUptime }
    func deliver(_ events: [RemoteHostEvent]) -> PerformanceGroupRemoteBatch {
        host.processRemoteGroupEvents(run: run, events: events, now: now())
    }
    _ = deliver([.ready])
    var peers: [UUID] = []
    let neutralKeys = Data(#"{"version":5,"kind":"pianoKeys","sequence":1,"mask":0}"#.utf8)
    let neutralPedals = Data(#"{"version":6,"kind":"pedalboard","sequence":2,"mask":0,"levels":[0,0,0,0,0,0]}"#.utf8)
    let attack = Data(#"{"version":5,"kind":"pianoKeys","sequence":3,"mask":1}"#.utf8)
    for (index, source) in preset.requiredSources.enumerated() {
        let peer = UUID(), secret = Data(repeating: UInt8(index + 1), count: 32)
        try host.issueRemoteGroupInvitation(run: run, secret: secret, source: source, now: now())
        let accepted = deliver([.invitation(peer, secret, now())])
        try #require(accepted.actions == [.acknowledge(peer, true)])
        let armed = deliver([.frame(peer, neutralKeys, now()), .frame(peer, neutralPedals, now())])
        try #require(armed.actions == [.acknowledge(peer, true), .acknowledge(peer, true)])
        peers.append(peer)
    }
    try #require(host.remoteGroupConnections(run: run) == Set(peers))
    _ = deliver(peers.map { .frame($0, attack, now()) })
    _ = host.revokeRemoteGroupConnection(run: run, connection: peers[2])
    let roots: [UInt32] = [60, 36, 48, 72]
    func words(_ i: Int) -> [UInt32] { traces[i].snapshot().map(\.word) }
    func noteOn(_ i: Int) -> UInt32 { 0x20900000 | UInt32(i) << 16 | roots[i] << 8 }
    func noteOff(_ i: Int) -> UInt32 { 0x20800000 | UInt32(i) << 16 | roots[i] << 8 }
    let deadline = ContinuousClock.now.advanced(by: .seconds(2))
    while (words(2).count < 2 || traces.contains(where: { $0.snapshot().isEmpty })) && ContinuousClock.now < deadline {
        try await Task.sleep(for: .milliseconds(5))
    }
    for i in roots.indices {
        let notes = words(i)
        try #require(notes.count == (i == 2 ? 2 : 1))
        #expect(notes[0] & 0xffffff00 == noteOn(i) && notes[0] & 0x7f > 0)
    }
    #expect(words(2).last == noteOff(2))
    #expect(host.remoteGroupConnections(run: run) == Set([peers[0], peers[1], peers[3]]))
    _ = host.stopRemoteGroupBridge(run: run)
    let stopDeadline = ContinuousClock.now.advanced(by: .seconds(2))
    while traces.contains(where: { $0.snapshot().count < 2 }) && ContinuousClock.now < stopDeadline {
        try await Task.sleep(for: .milliseconds(5))
    }
    for i in roots.indices {
        #expect(words(i).count == 2 && words(i).last == noteOff(i))
    }
}
#endif
