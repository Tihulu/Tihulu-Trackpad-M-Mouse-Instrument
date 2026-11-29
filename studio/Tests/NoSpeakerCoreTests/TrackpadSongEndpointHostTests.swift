import Foundation
import Testing
@testable import NoSpeakerCore

private final class ReadyEndpointFixture {
    var now: UInt64 = 0
    var owned = true
    var accept = true
    var disposeOK = true
    var sends: [SensorCommand] = []
    var disposals = 0
    lazy var host = TrackpadSongEndpointHost(backend: .init(create: {
        .init(endpoint: .init(handle: 1, uniqueID: 7, name: $0), succeeded: true)
    }, owns: { [unowned self] _ in owned }, send: { [unowned self] _, command in
        sends.append(command); return accept
    }, dispose: { [unowned self] _ in disposals += 1; return disposeOK }), clock: { [unowned self] in now })
    func open() throws -> UUID {
        let phrase = try #require(TrackpadSongMIDIPhrase(notes: [.init(pitch: 64, velocity: 90)], channel: 3))
        return try #require(host.open(phrase: phrase, loop: false, receiptTimeoutNS: 20, freshnessNS: 100).token)
    }
    func start(_ token: UUID) {
        host.frame(token: token, sequence: 0, observedAt: now, contacts: [])
        host.frame(token: token, sequence: 1, observedAt: now, contacts: [1])
    }
}

@Test func readyEndpointWatchdogReleasesOnlyOwnedNoteThenDisposes() throws {
    let f = ReadyEndpointFixture()
    let token = try f.open()
    f.start(token)
    #expect(f.host.status.outstanding.count == 1)
    f.now = 101
    #expect(f.host.poll(token: token).phase == .idle)
    #expect(f.sends.map(\.value) == [90, 0])
    #expect(f.disposals == 1)
    #expect(f.host.frame(token: token, sequence: 2, observedAt: 101, contacts: [1]).phase == .idle)
}

@Test func readyEndpointQuarantinesLostIdentityAndNeverSendsOrDisposesReplacement() throws {
    let f = ReadyEndpointFixture()
    let token = try f.open()
    f.start(token)
    f.owned = false
    #expect(f.host.stop(token: token).phase == .identityLost)
    f.owned = true
    #expect(f.host.stop(token: token).phase == .identityLost)
    #expect(f.sends.map(\.value) == [90])
    #expect(f.disposals == 0)
}

@Test func readyEndpointRetainsFailedCleanupAndDisposalForExplicitRetry() throws {
    let f = ReadyEndpointFixture()
    let token = try f.open()
    f.start(token)
    f.accept = false
    #expect(f.host.stop(token: token).phase == .cleanupPending)
    #expect(f.host.status.outstanding.count == 1)
    #expect(f.host.stop(token: UUID()).phase == .cleanupPending)
    f.accept = true
    f.disposeOK = false
    #expect(f.host.stop(token: token).phase == .disposalPending)
    #expect(f.host.status.outstanding.isEmpty)
    f.disposeOK = true
    #expect(f.host.stop(token: token).phase == .idle)
    #expect(f.sends.map(\.value) == [90, 0, 0])
    #expect(f.disposals == 2)
}
