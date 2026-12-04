import Foundation
import Testing
@testable import NoSpeakerCore

private func pianoFrame(_ sequence: Int, _ mask: Int, version: Int = 5) -> Data {
    Data("{\"version\":\(version),\"sequence\":\(sequence),\"kind\":\"pianoKeys\",\"mask\":\(mask)}".utf8)
}
private func pianoPair(_ runtime: inout PhysicalPatchRuntime, routes: [SensorMapping] = RemotePiano.routes()) throws -> UUID {
    try runtime.configure(.init(routes: routes), allowRemote: true)
    let token = Data(repeating: 53, count: 32)
    try runtime.issueRemotePairing(secret: token, source: .phone, now: 1)
    return try runtime.admitRemote(secret: token, now: 1)
}
private let lowC = SensorDestination(.note, number: 48)
private let middleC = SensorDestination(.note, number: 60)
private let highC = SensorDestination(.note, number: 72)
private let pedal = SensorDestination(.sustain)

@Test func remotePianoPoliphonyAndIndependentRelease() throws {
    var runtime = PhysicalPatchRuntime()
    let id = try pianoPair(&runtime)
    let mask = 1 | (1 << 12) | (1 << 24)
    let on = runtime.receiveRemote(id, bytes: pianoFrame(1,mask), now: 1.1)
    #expect(on == .accepted([.init(highC,value:100),.init(middleC,value:100),.init(lowC,value:100)]))
    let same = runtime.receiveRemote(id, bytes: pianoFrame(2,mask), now: 1.2)
    #expect(same == .accepted([]))
    let lift = runtime.receiveRemote(id, bytes: pianoFrame(3,1 << 12), now: 1.3)
    #expect(lift == .accepted([.init(lowC,value:0),.init(highC,value:0)]))
    let end = runtime.receiveRemote(id, bytes: pianoFrame(4,0), now: 1.4)
    #expect(end == .accepted([.init(middleC,value:0)]))
}

@Test func remotePianoSustainAndTimeoutRelease() throws {
    var runtime = PhysicalPatchRuntime()
    let id = try pianoPair(&runtime)
    let first = runtime.receiveRemote(id, bytes: pianoFrame(1,RemotePiano.sustainBit | 1), now: 1.1)
    #expect(first == .accepted([.init(pedal,value:127),.init(lowC,value:100)]))
    let lift = runtime.receiveRemote(id, bytes: pianoFrame(2,RemotePiano.sustainBit), now: 1.2)
    #expect(lift == .accepted([.init(lowC,value:0)]))
    let expired = runtime.expire(now: 1.6)
    #expect(expired == [.init(pedal,value:0)])
    #expect(runtime.remotePeerIDs.isEmpty)
}

@Test func remotePianoZeroMaskReleasesKeysAndSustain() throws {
    var runtime = PhysicalPatchRuntime()
    let id = try pianoPair(&runtime)
    _ = runtime.receiveRemote(id, bytes: pianoFrame(1,RemotePiano.sustainBit | 1), now: 1.1)
    let end = runtime.receiveRemote(id, bytes: pianoFrame(2,0), now: 1.2)
    #expect(end == .accepted([.init(lowC,value:0),.init(pedal,value:0)]))
    #expect(runtime.remotePeerIDs.contains(id))
}

@Test func remotePianoUnmappedBitsAndSchemaFailClosed() throws {
    var runtime = PhysicalPatchRuntime()
    let id = try pianoPair(&runtime,routes: Array(RemotePiano.routes().prefix(1)))
    _ = runtime.receiveRemote(id,bytes:pianoFrame(1,1),now:1.1)
    let rejected = runtime.receiveRemote(id,bytes:pianoFrame(2,3),now:1.2)
    #expect(rejected == .close([.init(lowC,value:0)]))
    #expect(throws: RemoteTouchError.invalidFrame) { try RemoteTouchFrame.read(pianoFrame(1,1<<26)) }
    #expect(throws: RemoteTouchError.invalidFrame) { try RemoteTouchFrame.read(pianoFrame(1,1,version:4)) }
    #expect(throws: RemoteTouchError.invalidFrame) { try RemoteTouchFrame.read(pianoFrame(1,-1)) }
    var route = RemotePiano.routes()[0]
    route.destination = .init(.sustain)
    #expect(!InstrumentPatch(routes:[route]).isValid)
    #expect(InstrumentPatch(routes: RemotePiano.routes()).isValid)
}

@Test func remotePianoExpiryPreservesPeerAndFailedFinalPedalCanRetry() throws {
    let patch = InstrumentPatch(routes: RemotePiano.routes())
    var runtime = PhysicalPatchRuntime()
    try runtime.configure(patch, allowRemote: true)
    var ledger = PatchOutputLedger()
    try ledger.configure(patch)
    var bridge = RemoteHostBridge()
    _ = bridge.process([.ready], now: 1, runtime: &runtime)
    let phone = UUID(), peer = UUID()
    for (index, connection) in [phone, peer].enumerated() {
        let secret = Data(repeating: UInt8(index + 1), count: 32)
        try bridge.issue(secret: secret, source: .phone, now: 1, runtime: &runtime)
        let admitted = bridge.process([.invitation(connection, secret, 1)], now: 1, runtime: &runtime)
        #expect(admitted.actions == [.acknowledge(connection, true)])
    }
    let held = RemotePiano.sustainBit | 1
    let attack = bridge.process([.frame(phone, pianoFrame(1, held), 1.1),
                                 .frame(peer, pianoFrame(1, held), 1.1)], now: 1.1, runtime: &runtime)
    #expect(attack.commands == [.init(pedal, value: 127), .init(lowC, value: 100)])
    for command in attack.commands {
        let sent = ledger.deliver(command) { _ in true }
        #expect(sent)
    }
    let renewed = bridge.process([.frame(peer, pianoFrame(2, held), 1.33)], now: 1.33, runtime: &runtime)
    #expect(renewed.commands.isEmpty && renewed.actions == [.acknowledge(peer, true)])
    let expired = bridge.process([], now: 1.5, runtime: &runtime)
    #expect(expired.actions == [.revoke(phone)] && expired.commands.isEmpty)
    #expect(bridge.connectionIDs == [peer])
    let lift = bridge.process([.frame(peer, pianoFrame(3, 0), 1.52)], now: 1.52, runtime: &runtime)
    #expect(lift.commands == [.init(lowC, value: 0), .init(pedal, value: 0)])
    for command in lift.commands {
        let sent = ledger.deliver(command) { $0.destination != pedal }
        #expect(sent == (command.destination != pedal))
    }
    #expect(ledger.outstanding == [pedal])
    var retried: [SensorCommand] = []
    let clean = ledger.releaseAll { retried.append($0); return true }
    #expect(clean && retried == [.init(pedal, value: 0)] && ledger.outstanding.isEmpty)
}
