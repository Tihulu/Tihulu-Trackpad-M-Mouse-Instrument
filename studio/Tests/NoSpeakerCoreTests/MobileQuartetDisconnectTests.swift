import Foundation
import Testing
@testable import NoSpeakerCore

@Test(arguments: [SensorSource.phone, .tablet, .phone2, .tablet2])
func quartetDisconnectAndRejoinPreservesThreeHeldPlayers(departing: SensorSource) throws {
    let profile = try #require(PerformanceGroupPartyJamPreset.mobileQuartet.makeProfile())
    var router = try PerformanceGroupRouter(profile: profile)
    let players: [(source: SensorSource, signal: SensorSignal)] = [
        (.phone, .drumPad1), (.tablet, .pianoKey0), (.phone2, .contact), (.tablet2, .pedalSustain)
    ]
    var leases: [SensorSource: UUID] = [:]
    var expectedAttacks: [SensorSource: PerformanceGroupCommand] = [:]
    var expectedReleases: [SensorSource: PerformanceGroupCommand] = [:]
    for player in players {
        let group = try #require(profile.groups.first { group in
            group.patch.routes.contains { $0.source == player.source && $0.signal == player.signal }
        })
        let route = try #require(group.patch.routes.first { $0.source == player.source && $0.signal == player.signal })
        let lease = try router.connect(player.source, now: 1)
        leases[player.source] = lease
        expectedReleases[player.source] = .init(groupID: group.id, command: .init(route.destination, value: 0))
        let attack = router.frame(lease: lease, sequence: 1, now: 1.01, values: [player.signal: 1])
        let expected = PerformanceGroupCommand(groupID: group.id,
            command: .init(route.destination, value: route.destination.kind == .sustain ? 127 : route.velocity))
        expectedAttacks[player.source] = expected
        #expect(attack == [expected])
    }

    let old = try #require(leases[departing])
    let release = try #require(expectedReleases[departing])
    let lost = router.disconnect(old)
    #expect(lost == [release])
    #expect(router.sessionCount == 3)
    let signal = try #require(players.first { $0.source == departing }?.signal)
    let replacement = try router.connect(departing, now: 1.02)
    let stale = router.frame(lease: old, sequence: 2, now: 1.03, values: [signal: 1])
    #expect(stale.isEmpty)
    let resumed = router.frame(lease: replacement, sequence: 1, now: 1.04, values: [signal: 1])
    let expectedAttack = try #require(expectedAttacks[departing])
    #expect(resumed == [expectedAttack])
    let duplicateDisconnect = router.disconnect(old)
    #expect(duplicateDisconnect.isEmpty && router.sessionCount == 4)
    leases[departing] = replacement

    for player in players {
        let lease = try #require(leases[player.source])
        let expected = try #require(expectedReleases[player.source])
        let released = router.disconnect(lease)
        #expect(released == [expected])
    }
    #expect(router.sessionCount == 0)
}
