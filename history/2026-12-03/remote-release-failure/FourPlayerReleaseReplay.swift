import Foundation
import Testing
@testable import NoSpeakerCore

@Test func fourPlayersReleaseTheSamePitchOnIndependentOutputsAfterOneSendFails() throws {
    let sources: [SensorSource] = [.phone, .tablet, .gamepad1, .trackpad]
    let signals: [SensorSignal] = [.pianoKey0, .pianoKey0, .padA, .contact]
    func piano(_ sequence: Int, _ mask: Int) -> Data {
        Data("{\"kind\":\"pianoKeys\",\"version\":5,\"sequence\":\(sequence),\"mask\":\(mask)}".utf8)
    }
    let rest = try #require(GamepadFrame(buttons: Array(repeating: 0, count: 12), triggers: [0,0], sticks: [0,0,0,0]))
    var buttons = Array(repeating: 0.0, count: 12)
    buttons[0] = 1
    let press = try #require(GamepadFrame(buttons: buttons, triggers: [0,0], sticks: [0,0,0,0]))
    for failed in [0, 1] {
        let survivor = 1 - failed
        for first in [survivor, 2, 3] {
            for second in [survivor, 2, 3] where first != second {
                let third = try #require([survivor, 2, 3].first { $0 != first && $0 != second })
                for retryFirst in [false, true] {
                    let groups = zip(sources, signals).map { source, signal in
                        PerformanceInstrumentGroup(name: source.rawValue, patch: .init(routes: [
                            .init(id: "note", source: source, signal: signal, destination: .init(.note, number: 60))
                        ]))
                    }
                    var session = try PerformanceGroupGamepadSession(profile: .init(groups: groups), allowSurfaces: true, allowRemote: true)
                    var bridge = PerformanceGroupRemoteBridge()
                    var sent: [PerformanceGroupCommand] = []
                    let ok: (PerformanceGroupCommand) -> Bool = { sent.append($0); return true }
                    let ids = [UUID(), UUID()]
                    _ = bridge.process([.ready], now: 1, session: &session, send: ok)
                    for i in ids.indices {
                        let key = Data(repeating: UInt8(i+1), count: 32)
                        try bridge.issue(secret: key, source: sources[i], now: 1, session: session)
                        _ = bridge.process([.invitation(ids[i], key, 1), .frame(ids[i], piano(1,0), 1)],
                                           now: 1, session: &session, send: ok)
                    }
                    let pad = try session.bind(.gamepad1, now: 1), touch = try session.bind(.trackpad, now: 1)
                    _ = session.receive(.gamepad1, token: pad, frame: rest, now: 1, send: ok)
                    _ = session.receiveSurface(.trackpad, token: touch, x: nil, y: nil, size: nil, hostTime: 1, now: 1, send: ok)
                    _ = session.receive(.gamepad1, token: pad, frame: press, now: 1.01, send: ok)
                    _ = session.receiveSurface(.trackpad, token: touch, x: 0.5, y: 0.5, size: 0.5, hostTime: 1.01, now: 1.01, send: ok)
                    for id in ids {
                        _ = bridge.process([.frame(id, piano(2,1), 1.01)], now: 1.01, session: &session, send: ok)
                    }
                    #expect(Set(sent.map(\.groupID)) == Set(groups.map(\.id)))
                    #expect(sent.count == 4 && sent.allSatisfy { $0.command.value > 0 })
                    sent.removeAll()
                    let loss = bridge.process([.frame(ids[failed], piano(3,0), 1.02)], now: 1.02, session: &session) {
                        sent.append($0); return false
                    }
                    #expect(loss.actions == [.acknowledge(ids[failed], false)])
                    #expect(bridge.connectionIDs == [ids[survivor]])
                    #expect(sent.count == 2 && sent.allSatisfy { $0.groupID == groups[failed].id && $0.command.value == 0 })
                    #expect(session.pendingCleanup == [groups[failed].id])
                    sent.removeAll()
                    let order = retryFirst ? [failed,first,second,third] : [first,second,third,failed]
                    for i in order {
                        if i == failed {
                            _ = session.retryCleanup(groups[i].id, send: ok)
                        } else if i == survivor {
                            let lift = bridge.process([.frame(ids[i], piano(3,0), 1.03)], now: 1.03, session: &session, send: ok)
                            #expect(lift.actions == [.acknowledge(ids[i], true)])
                        } else if i == 2 {
                            _ = session.receive(.gamepad1, token: pad, frame: rest, now: 1.03, send: ok)
                        } else {
                            _ = session.receiveSurface(.trackpad, token: touch, x: nil, y: nil, size: nil, hostTime: 1.03, now: 1.03, send: ok)
                        }
                    }
                    _ = session.retryCleanup(groups[failed].id, send: ok)
                    #expect(sent.map(\.groupID) == order.map { groups[$0].id })
                    #expect(sent.allSatisfy { $0.command.destination == .init(.note, number: 60) && $0.command.value == 0 })
                    #expect(session.pendingCleanup.isEmpty)
                }
            }
        }
    }
}
