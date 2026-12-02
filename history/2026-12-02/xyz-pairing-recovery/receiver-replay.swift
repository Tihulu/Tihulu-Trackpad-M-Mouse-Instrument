import Foundation
import NoSpeakerCore

// Route the actual encoded hybrid snapshots into the group's MIDI-command sink.
// The tablet holds its note across both releases, including quiet-frame expiry.
var cases = 0
for channel in 0..<16 {
    for pitch in DepthXYZPitchAxis.allCases {
        let lead = PerformanceInstrumentGroup(name: "Rear depth")
        let tablet = PerformanceInstrumentGroup(name: "Tablet", patch: .init(routes: [
            .init(id: "tablet-note", source: .tablet, signal: .pianoKey0, destination: .init(.note, channel: channel, number: 55))
        ]))
        let base = PerformanceGroupProfile(groups: [lead, tablet])
        let ccChannel = (channel + 1) % 16
        var draft = try PerformanceGroupMobileDraft(profile: base, groupID: lead.id, source: .phone)
        precondition(draft.addXYZHybrid(.beam, helperChannel: ccChannel, scale: .pentatonic, root: 60, noteChannel: channel))
        var host = try PerformanceGroupGamepadSession(profile: draft.applying(to: base), allowRemote: true)
        let phoneToken = try host.bind(.phone, now: 0)
        let tabletToken = try host.bind(.tablet, now: 0)
        var commands: [PerformanceGroupCommand] = []
        let send: (PerformanceGroupCommand) -> Bool = { commands.append($0); return true }
        let tabletLane = MobileAirWireLane.keys(authorized: 1)
        func tabletKey(_ on: Bool, _ sequence: UInt64, _ at: Double) throws {
            let bytes = try tabletLane.encode(.init(keys: on ? 1 : 0), sequence: sequence)
            _ = host.receiveRemote(.tablet, token: tabletToken, bytes: bytes, hostTime: at, now: at, send: send)
        }
        try tabletKey(false, 1, 0)
        try tabletKey(true, 2, 0.001)
        precondition(commands.count == 1 && commands[0].groupID == tablet.id && commands[0].command.value > 0)
        commands.removeAll()
        let lane = MobileAirWireLane.xyzHybrid(mask: 4, pedals: 4, piano: 7)
        var gate = MobileAirSendGate(lane: lane, initialSequence: 0)!
        var tracking = DepthXYZTracking()!
        var keys = DepthXYZKeys(authorized: 7, axis: pitch)!
        func deliver(_ action: MobileAirSendGate.Action, at ms: Int) {
            guard case .send(let data) = action else { fatalError("Expected hybrid frame") }
            let at = Double(ms)/1000
            let result = host.receiveRemote(.phone, token: phoneToken, bytes: data, hostTime: at, now: at, send: send)
            precondition(result.status != .lost)
            precondition(gate.acknowledge("accepted", now: Int64(ms + 1)*1_000_000) == .wait)
        }
        func sample(_ meters: Double, _ ms: Int) -> MobileAirSendGate.Action {
            let time = Double(ms)/1000
            let levels = tracking.observe(.init(x: 0.5, y: 0.5, meters: meters, confidence: 1), at: time, now: time)
            var output = keys.output(levels)
            if let levels { output.xyz = [nil,nil,levels.z] }
            return gate.offer(output, observedAt: Int64(ms)*1_000_000, now: Int64(ms)*1_000_000)
        }
        func checkLead(_ on: Bool) {
            precondition(commands.count == 2 && commands.allSatisfy { $0.groupID == lead.id })
            let note = commands.first { $0.command.destination.kind == .note }!.command
            let expression = commands.first { $0.command.destination.kind == .controlChange }!.command
            precondition(note.destination.channel == channel && note.destination.number == 62 && (on ? note.value > 0 : note.value == 0))
            precondition(expression.destination.channel == ccChannel && expression.destination.number == 11 && (on ? expression.value > 0 : expression.value == 0))
            commands.removeAll()
        }
        deliver(gate.begin(now: 2_000_000), at: 2)
        precondition(sample(0.55, 20) == .wait)
        deliver(sample(0.55, 40), at: 40)
        checkLead(true)
        deliver(sample(1.0, 60), at: 60)
        checkLead(false)
        precondition(sample(0.55, 80) == .wait)
        deliver(sample(0.55, 100), at: 100)
        checkLead(true)
        precondition(tracking.expire(now: 0.25))
        deliver(gate.poll(now: 250_000_000), at: 250)
        checkLead(false)
        try tabletKey(false, 3, 0.252)
        precondition(commands.count == 1 && commands[0].groupID == tablet.id && commands[0].command.destination.number == 55 && commands[0].command.value == 0)
        cases += 1
    }
}
print("\(cases) scoped receiver cases passed, \(cases*8) lead commands and \(cases*2) tablet commands")
