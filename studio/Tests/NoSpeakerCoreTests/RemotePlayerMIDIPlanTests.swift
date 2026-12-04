import Testing
@testable import NoSpeakerCore

@Test func jamPortsRequireAnUnambiguousRemotePlayerPerChannel() throws {
    let patch = try #require(MusicianQuickStart.webcamDuo.patch())
    let plan = try #require(RemotePlayerMIDIPlan(patch: patch))
    for route in patch.routes {
        #expect(plan.port(for: route.destination) == (route.source == .phone ? .phone : .tablet))
    }
    #expect(plan.port(for: .init(.note, channel: 9, number: 60)) == nil)
    var mixed = patch
    let tablet = try #require(mixed.routes.firstIndex { $0.source == .tablet })
    mixed.routes[tablet].destination.channel = 0
    #expect(RemotePlayerMIDIPlan(patch: mixed) == nil)
    mixed = patch
    mixed.routes[0].source = .gamepad1
    #expect(RemotePlayerMIDIPlan(patch: mixed) == nil)
    mixed = patch
    mixed.routes.removeAll { $0.source == .tablet }
    #expect(RemotePlayerMIDIPlan(patch: mixed) == nil)
}

@Test func jamPortStopRetriesOnlyTheUnreleasedPlayerOnItsOriginalPort() throws {
    let patch = try #require(MusicianQuickStart.webcamDuo.patch())
    let plan = try #require(RemotePlayerMIDIPlan(patch: patch))
    var ledger = PatchOutputLedger()
    try ledger.configure(patch)
    let phone = SensorDestination(.note, channel: 0, number: 60)
    let tablet = SensorDestination(.note, channel: 1, number: 60)
    var writes: [RemotePlayerMIDIPlan.Port] = []
    var failingPhone = false
    func send(_ command: SensorCommand) -> Bool {
        guard let port = plan.port(for: command.destination) else { return false }
        writes.append(port)
        return !(failingPhone && port == .phone && command.value == 0)
    }
    let first = ledger.deliver(.init(phone, value: 91), send: send)
    let second = ledger.deliver(.init(tablet, value: 82), send: send)
    #expect(first && second)
    #expect(writes == [.phone, .tablet])
    failingPhone = true
    let partial = ledger.releaseAll(send: send)
    #expect(!partial && ledger.outstanding == [phone])
    writes.removeAll()
    failingPhone = false
    let recovered = ledger.releaseAll(send: send)
    #expect(recovered && ledger.outstanding.isEmpty && writes == [.phone])
}
