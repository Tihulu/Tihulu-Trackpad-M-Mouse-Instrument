import Foundation
@testable import NoSpeakerCore

func keys(_ sequence: Int, _ mask: Int) -> Data {
    Data("{\"kind\":\"pianoKeys\",\"version\":5,\"sequence\":\(sequence),\"mask\":\(mask)}".utf8)
}

func pair(_ runtime: inout PhysicalPatchRuntime, _ source: SensorSource,
          _ index: Int, _ destination: SensorDestination) throws -> UUID {
    let token = Data(repeating: source == .phone ? 17 : 29, count: 32)
    try runtime.issueRemotePairing(secret: token, source: source, now: 1, mappingDetails: true)
    let id = try runtime.admitRemote(secret: token, now: 1)
    let capabilities = Data(#"{"version":7,"sequence":1,"kind":"capabilities"}"#.utf8)
    let mapping = Data(#"{"version":8,"sequence":2,"kind":"mapping","page":0}"#.utf8)
    precondition(runtime.receiveRemote(id, bytes: capabilities, now: 1.03) == .accepted([]))
    precondition(runtime.receiveRemote(id, bytes: mapping, now: 1.09) == .accepted([]))
    let page = try runtime.remoteMappingPage(id, page: 0, sequence: 2)
    precondition(page.rows == [[17+index, 0, destination.channel, destination.number, 1]])
    return id
}

var passed = 0
for number in 0..<128 {
    for tabletFirst in [false, true] {
        let target = SensorDestination(.note, channel: number % 16, number: number)
        var runtime = PhysicalPatchRuntime()
        try runtime.configure(.init(routes: [
            .init(id: "phone", source: .phone, signal: .pianoKey0, destination: target),
            .init(id: "tablet", source: .tablet, signal: .pianoKey24, destination: target)
        ]), allowRemote: true)
        let phone = try pair(&runtime, .phone, 0, target)
        let tablet = try pair(&runtime, .tablet, 24, target)
        let first = tabletFirst ? (tablet, 1 << 24) : (phone, 1)
        let second = tabletFirst ? (phone, 1) : (tablet, 1 << 24)
        precondition(runtime.receiveRemote(first.0, bytes: keys(3,first.1), now: 1.16) ==
                     .accepted([.init(target,value:100)]))
        precondition(runtime.receiveRemote(second.0, bytes: keys(3,second.1), now: 1.18) == .accepted([]))
        precondition(runtime.revokeRemote(first.0).isEmpty)
        precondition(runtime.remotePeerIDs == [second.0])
        precondition(runtime.receiveRemote(second.0, bytes: keys(4,0), now: 1.25) ==
                     .accepted([.init(target,value:0)]))
        precondition(runtime.revokeRemote(second.0).isEmpty && runtime.remotePeerIDs.isEmpty)
        passed += 1
    }
}
print("PASS \(passed)/256 shared note cases, 512 disclosed targets, 256 surviving holds, 256 matched final releases")
