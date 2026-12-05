import Foundation
import Testing
@testable import NoSpeakerCore

@Test func webcamQuartetPairsFourIndependentPlayersAndReleasesOnlyTheDepartingInstrument() throws {
    let preset = PerformanceGroupStarterPreset.webcamQuartet
    let profile = try #require(preset.makeProfile())
    #expect(try PerformanceGroupProfile.read(profile.archive()) == profile)
    #expect(profile.layeredInputs.isEmpty)
    #expect(Set(profile.groups.map(\.plannedPortName)).count == 4)
    let roots = [60, 36, 48, 72]
    var host = try PerformanceGroupGamepadSession(profile: profile, allowRemote: true)
    var bridge = PerformanceGroupRemoteBridge()
    var sent: [PerformanceGroupCommand] = []
    let sink: (PerformanceGroupCommand) -> Bool = { sent.append($0); return true }
    var peers: [UUID] = []
    _ = bridge.process([.ready], now: 1, session: &host, send: sink)
    func keys(_ sequence: Int, _ mask: Int) -> Data {
        Data("{\"version\":5,\"kind\":\"pianoKeys\",\"sequence\":\(sequence),\"mask\":\(mask)}".utf8)
    }
    func pedals(_ sequence: Int, _ mask: Int) -> Data {
        Data("{\"version\":6,\"kind\":\"pedalboard\",\"sequence\":\(sequence),\"mask\":\(mask),\"levels\":[0,0,\(mask == 0 ? 0 : 1),0,0,0]}".utf8)
    }
    for (index, group) in profile.groups.enumerated() {
        let source = preset.requiredSources[index]
        #expect(group.patch.routes.count == 13)
        #expect(group.patch.routes.allSatisfy { $0.source == source && $0.destination.channel == index })
        #expect(PerformanceGroupRemoteSurface.modes(for: group.patch.routes) == [.piano, .pedalboard])
        let time = 1 + Double(index) * 0.01
        let peer = UUID(), secret = Data(repeating: UInt8(index + 1), count: 32)
        try bridge.issue(secret: secret, source: source, now: time, session: host)
        let bound = bridge.process([.invitation(peer, secret, time)], now: time, session: &host, send: sink)
        #expect(bound.actions == [.acknowledge(peer, true)])
        peers.append(peer)
        _ = bridge.process([.frame(peer, keys(1, 0), time), .frame(peer, pedals(2, 0), time)],
                           now: time, session: &host, send: sink)
    }
    #expect(bridge.connectionIDs.count == 4)
    let replay = UUID()
    let refused = bridge.process([.invitation(replay, Data(repeating: 4, count: 32), 1.04)],
                                 now: 1.04, session: &host, send: sink)
    #expect(refused.actions.contains(.acknowledge(replay, false)))
    #expect(bridge.connectionIDs == Set(peers))
    _ = bridge.process(peers.flatMap { [.frame($0, keys(3, 1), 1.06), .frame($0, pedals(4, 4), 1.06)] },
                       now: 1.06, session: &host, send: sink)
    for (index, group) in profile.groups.enumerated() {
        let commands = sent.filter { $0.groupID == group.id }.map(\.command)
        #expect(commands.contains { $0.destination == .init(.note, channel: index, number: roots[index]) && $0.value > 0 })
        #expect(commands.contains { $0.destination == .init(.controlChange, channel: index, number: 74) && $0.value == 127 })
    }
    sent.removeAll()
    _ = bridge.revoke(peers[2], session: &host, send: sink)
    #expect(Set(sent.map(\.groupID)) == [profile.groups[2].id])
    #expect(sent.contains { $0.command.destination == .init(.note, channel: 2, number: roots[2]) && $0.command.value == 0 })
    #expect(bridge.connectionIDs == Set([peers[0], peers[1], peers[3]]))
    sent.removeAll()
    _ = bridge.stop(session: &host, send: sink)
    #expect(Set(sent.filter { $0.command.destination.kind == .note && $0.command.value == 0 }.map(\.groupID))
            == Set([profile.groups[0].id, profile.groups[1].id, profile.groups[3].id]))
}
