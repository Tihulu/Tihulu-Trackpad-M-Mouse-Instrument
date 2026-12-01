import Foundation
import Testing
@testable import NoSpeakerCore

@Test func builderPresetAppendPreservesCustomRoutesLayoutAndSource() throws {
    let custom = SensorMapping(id:"custom",source:.phone,signal:.pianoKey0,destination:.init(.note,channel:3,number:70))
    let patch = InstrumentPatch(routes:[custom],performanceLayout:.init(widgets:[.init(source:.phone,signal:.pianoKey0,label:"Custom key")]))
    let preset = BuilderRouteTools.MobilePreset.piano
    #expect(preset.missingCount(in:patch,source:.phone) == 25)
    let next = try preset.appending(to:patch,source:.phone)
    #expect(next.routes.count == 26 && next.routes.first == custom)
    #expect(next.performanceLayout == patch.performanceLayout)
    #expect(try preset.appending(to:next,source:.phone) == next)
    #expect(preset.missingCount(in:next,source:.tablet) == 26)
    #expect(try preset.appending(to:next,source:.tablet).routes.count == 52)
}
@Test func builderPresetRejectsOverflowAndInvalidSourceAtomically() throws {
    let routes = (0..<60).map { i in SensorMapping(id:"route-\(i)",source:.trackpad,signal:.contact,destination:.init(.note,number:i)) }
    let patch = InstrumentPatch(routes:routes)
    #expect(throws:SensorRouterError.invalidMappings) { try BuilderRouteTools.MobilePreset.pedals.appending(to:patch,source:.phone) }
    #expect(throws:SensorRouterError.invalidMappings) { try BuilderRouteTools.MobilePreset.drums.appending(to:patch,source:.camera) }
    #expect(patch.routes == routes)
}
@Test func builderFilterUsesSourceTargetsAndLabelsWithoutReordering() {
    let patch = InstrumentPatch(routes:[
        .init(id:"a",source:.phone,signal:.x,destination:.init(.controlChange,channel:1,number:74)),
        .init(id:"b",source:.tablet,signal:.x,destination:.init(.controlChange,channel:1,number:74)),
        .init(id:"c",source:.phone,signal:.contact,destination:.init(.note,number:60))
    ],performanceLayout:.init(widgets:[.init(source:.phone,signal:.x,label:"Guitar filter")]))
    #expect(BuilderRouteTools.visibleIDs(in:patch,source:nil,query:"cc 74") == ["a","b"])
    #expect(BuilderRouteTools.visibleIDs(in:patch,source:.phone,query:"GUITAR Ch 2") == ["a"])
    #expect(BuilderRouteTools.visibleIDs(in:patch,source:.tablet,query:"guitar").isEmpty)
    #expect(BuilderRouteTools.visibleIDs(in:patch,source:nil,query:"  ") == ["a","b","c"])
}

@Test func builderSourceRolesDescribeRoutesRatherThanDeviceType() {
    let patch=InstrumentPatch.starter
    let roles=BuilderRouteTools.sourceRoles(in:patch)
    #expect(roles.count==2)
    #expect(roles.first(where:{$0.source == .trackpad})?.role == .hybrid)
    #expect(roles.first(where:{$0.source == .magicMouse})?.role == .helper)
    let piano=InstrumentPatch(routes:[.init(id:"key",source:.phone,signal:.pianoKey0,destination:.init(.note,number:60))])
    #expect(BuilderRouteTools.sourceRoles(in:piano).first?.role == .instrument)
    #expect(BuilderRouteTools.sourceRoles(in:.init()).isEmpty)
    #expect(patch == InstrumentPatch.starter)
}

@Test func sharedDeviceOutputListsActualOwnersAndRestoresSurvivors() throws {
    let devices: [(SensorSource, SensorSignal)] = [
        (.trackpad, .x), (.magicMouse, .x), (.gamepad1, .padRT), (.phone, .x),
        (.tablet, .x), (.touchBar, .x), (.lid, .angle)
    ]
    let targets = [SensorDestination(.sustain, channel: 2), .init(.note, channel: 2, number: 60),
                   .init(.controlChange, channel: 2, number: 11)]
    let routes = devices.enumerated().flatMap { index, device in
        targets.map { target in
            SensorMapping(id: "\(device.0.rawValue)-\(target.kind.rawValue)", source: device.0, signal: device.1,
                          destination: target, priority: index)
        }
    }
    let separate = SensorMapping(id: "different-channel", source: .phone, signal: .y,
                                destination: .init(.controlChange, channel: 3, number: 11))
    let patch = InstrumentPatch(name: "Shared performance", routes: routes + [separate])
    try #require(patch.isValid)
    let summary = BuilderRouteTools.sharedDestinations(in: patch)
    #expect(Set(summary.map(\.target)) == Set(targets))
    #expect(summary.allSatisfy { $0.routes.map(\.source) == Array(devices.map(\.0).reversed()) })
    #expect(summary.filter(\.heldUntilLastRelease).count == 2)

    var router = SensorRouter()
    try router.configure(patch.routes)
    var sessions: [UUID] = []
    var expressionValues: [Int] = []
    for (index, device) in devices.enumerated() {
        let session = try router.connect(device.0, now: 1)
        sessions.append(session)
        let commands = router.ingest(.init(session: session, signal: device.1,
            value: 0.6 + Double(index) * 0.05, sequence: 1, timestamp: 1), now: 1)
        let controls = commands.filter { $0.destination == targets[2] }
        expressionValues.append(try #require(controls.first?.value))
        #expect(commands.filter { $0.destination.kind == .note }.count == (index == 0 ? 1 : 0))
        #expect(commands.filter { $0.destination.kind == .sustain }.count == (index == 0 ? 1 : 0))
    }
    for i in sessions.indices.reversed() {
        let released = router.disconnect(sessions[i])
        if i > 0 {
            #expect(released == [.init(targets[2], value: expressionValues[i-1])])
        } else {
            #expect(released.contains(.init(targets[0], value: 0)))
            #expect(released.contains(.init(targets[1], value: 0)))
            #expect(released.contains(.init(targets[2], value: 127)))
        }
    }
}

@Test func groupHelpersJoinOneExistingPortAndKeepOtherTracksIndependent() throws {
    let chord = SensorMapping(id: "keys", source: .trackpad, signal: .contact,
                              destination: .init(.note, channel: 4, number: 60))
    let lead = PerformanceInstrumentGroup(name: "Lead", patch: .init(routes: [chord]))
    let sibling = PerformanceInstrumentGroup(name: "Sibling", patch: .init(routes: [
        .init(id: "sibling", source: .gamepad2, signal: .padA, destination: .init(.note, channel: 4, number: 60))
    ]))
    var profile = PerformanceGroupProfile(groups: [lead, sibling])
    for helper in InstrumentGroupHelper.allCases {
        let next = try #require(helper.adding(to: profile, group: lead.id, channel: 4))
        #expect(next.groups[0].plannedPortName == lead.plannedPortName)
        #expect(next.groups[0].patch.routes.last?.destination.channel == 4)
        #expect(next.groups[0].patch.routes.dropLast() == profile.groups[0].patch.routes[...])
        #expect(next.groups[1] == sibling)
        #expect(helper.adding(to: next, group: lead.id, channel: 4) == nil)
        #expect(helper.adding(to: profile, group: lead.id, channel: 0) == nil)
        profile = next
    }
    #expect(profile.layeredInputs.isEmpty)
    #expect(PerformanceGroupGamepadSession.supports(profile, allowSurfaces: true, allowScalars: true, allowRemote: true))
    let shared = BuilderRouteTools.sharedDestinations(in: profile.groups[0].patch)
    #expect(Set(shared.map(\.target)) == [.init(.controlChange, channel: 4, number: 11),
                                          .init(.controlChange, channel: 4, number: 74),
                                          .init(.sustain, channel: 4)])
}
