import Foundation
import Testing
@testable import NoSpeakerCore

private func fourSlotPatch() -> InstrumentPatch {
    .init(routes:GamepadFrame.orderedSources.enumerated().map { i,source in
        .init(id:"slot-\(i)",source:source,signal:.padA,
              destination:.init(.note,channel:i,number:60+i))
    })
}

@Test func fourGamepadsReserveExistingSessionBudgetAndReleaseIndependently() throws {
    let patch = fourSlotPatch()
    #expect(GamepadFrame.orderedSources.count == 4)
    #expect(patch.isValid)
    var runtime = PhysicalPatchRuntime()
    try runtime.configure(patch)
    #expect(runtime.reservedGamepadSessions == 4)
    #expect(runtime.remoteSessionLimit == 7)
    let idle = try #require(GamepadFrame(buttons:Array(repeating:0,count:12),triggers:[0,0],sticks:[0,0,0,0]))
    var buttons = Array(repeating:0.0,count:12)
    buttons[0] = 1
    let down = try #require(GamepadFrame(buttons:buttons,triggers:[0,0],sticks:[0,0,0,0]))
    for (i,source) in GamepadFrame.orderedSources.enumerated() {
        #expect(runtime.receiveGamepad(source:source,frame:down,now:1).isEmpty)
        _ = runtime.receiveGamepad(source:source,frame:idle,now:1.01)
        let commands = runtime.receiveGamepad(source:source,frame:down,now:1.02)
        #expect(commands == [.init(.init(.note,channel:i,number:60+i),value:100)])
    }
    #expect(runtime.activeRouterSessionCount == 4)
    let thirdOff = runtime.releaseGamepad(.gamepad3)
    #expect(thirdOff == [.init(.init(.note,channel:2,number:62),value:0)])
    #expect(runtime.activeSources == Set([.gamepad1,.gamepad2,.gamepad4]))
    let stopped = runtime.stop()
    #expect(Set(stopped.map(\.destination.channel)) == Set([0,1,3]))
    #expect(stopped.allSatisfy { $0.value == 0 })
    #expect(runtime.activeRouterSessionCount == 0)
}

@Test func fourGamepadsCanChooseDistinctOutputsWithoutCrossChannelLeakage() throws {
    let patch = fourSlotPatch()
    let selection = GamepadOutputSelection(slot1:.midi,slot2:.haptic,slot3:.both,slot4:.midi)
    let plan = try #require(GamepadOutputPlan(patch:patch,selection:selection))
    for route in patch.routes {
        let output = try #require(selection.output(for:route.source))
        #expect(plan.sendsMIDI(route.destination) == output.sendsMIDI)
        #expect(plan.sendsHaptics(route.destination) == output.sendsHaptics)
    }
    var conflict = patch
    conflict.routes[3].destination.channel = 1
    #expect(GamepadOutputPlan(patch:conflict,selection:selection) == nil)
    var nonConsecutive = patch
    nonConsecutive.routes.removeAll { $0.source == .gamepad1 || $0.source == .gamepad3 }
    #expect(GamepadOutputPlan(patch:nonConsecutive,selection:selection) != nil)
}

@Test func fourGamepadArchiveCopyAndPedalboardRemainScoped() throws {
    let base = try GamepadPedalboardPreset.install(in:.init(),source:.gamepad3,channel:2)
    let copied = try GamepadMappingEditor.copy(in:base,from:.gamepad3,to:.gamepad4,channel:3)
    #expect(copied.routes.count == 20)
    #expect(copied.routes.filter { $0.source == .gamepad3 } == base.routes)
    #expect(copied.routes.filter { $0.source == .gamepad4 && $0.pedalMode == .toggle }.count == 5)
    let archive = try copied.archive()
    #expect(try InstrumentPatch.read(archive) == copied)
    #expect(throws:SensorRouterError.invalidMappings) {
        try GamepadMappingEditor.copy(in:copied,from:.gamepad3,to:.gamepad4)
    }
}

@Test func twoSlotDefaultsAndReservationRemainCompatible() throws {
    let selection = GamepadOutputSelection()
    #expect(selection.output(for:.gamepad1) == .midi)
    #expect(selection.output(for:.gamepad2) == .haptic)
    #expect(selection.output(for:.trackpad) == nil)
    var runtime = PhysicalPatchRuntime()
    var patch = fourSlotPatch()
    patch.routes.removeAll { $0.source == .gamepad3 || $0.source == .gamepad4 }
    try runtime.configure(patch)
    #expect(runtime.reservedGamepadSessions == 2)
    #expect(runtime.remoteSessionLimit == 9)
    #expect(GamepadOutputPlan(patch:patch,selection:selection) != nil)
}

@Test func simpleGamepadStartRequiresDistinctAvailableBindingsOnlyForMappedSlots() {
    let a = UUID(), b = UUID(), c = UUID()
    let slots: Set<SensorSource> = [.gamepad1, .gamepad3]
    #expect(GamepadQuickAssignment.ready(required: slots,
        selected: [.gamepad1:a, .gamepad3:b, .gamepad4:c], available: [a,b]))
    #expect(!GamepadQuickAssignment.ready(required: slots,
        selected: [.gamepad1:a, .gamepad3:a], available: [a,b]))
    #expect(!GamepadQuickAssignment.ready(required: slots,
        selected: [.gamepad1:a, .gamepad3:b], available: [a]))
    #expect(!GamepadQuickAssignment.ready(required: slots,
        selected: [.gamepad1:a], available: [a,b]))
    #expect(!GamepadQuickAssignment.ready(required: [.trackpad],
        selected: [.trackpad:a], available: [a]))
}

@Test func controllerPickerConflictsMatchCurrentRolesAndAllowRepairOfOldDuplicates() {
    let a = UUID(), b = UUID()
    let required: Set<SensorSource> = [.gamepad1, .gamepad3]
    var selected: [SensorSource: UUID] = [.gamepad1: a, .gamepad3: a, .gamepad4: b]
    func other(_ id: UUID, for slot: SensorSource) -> SensorSource? {
        GamepadQuickAssignment.otherSlot(using: id, for: slot, required: required, selected: selected)
    }
    #expect(other(a, for: .gamepad1) == .gamepad3)
    #expect(other(a, for: .gamepad3) == .gamepad1)
    #expect(other(b, for: .gamepad3) == nil)
    selected[.gamepad3] = nil
    #expect(other(a, for: .gamepad1) == nil)
    selected[.gamepad3] = b
    #expect(GamepadQuickAssignment.ready(required: required, selected: selected, available: [a, b]))
    #expect(other(b, for: .gamepad1) == .gamepad3)
    #expect(other(b, for: .gamepad3) == nil)
}

@Test func disconnectWithSharedNoteAndPedalKeepsPeerUntilLastOwnerLifts() throws {
    let shared = SensorDestination(.note, channel: 0, number: 60)
    let extra = SensorDestination(.note, channel: 0, number: 67)
    let pedal = SensorDestination(.sustain, channel: 0)
    var patch = InstrumentPatch(routes: [])
    for slot in [SensorSource.gamepad1, .gamepad2] {
        patch = try GamepadMappingEditor.replace(in: patch, source: slot, signal: .padA,
                                                 destinations: slot == .gamepad1 ? [shared, extra] : [shared])
        patch = try GamepadMappingEditor.replace(in: patch, source: slot, signal: .padB, destinations: [pedal])
    }
    var runtime = PhysicalPatchRuntime()
    try runtime.configure(patch)
    let idle = try #require(GamepadFrame(buttons: Array(repeating: 0, count: 12), triggers: [0,0], sticks: [0,0,0,0]))
    var buttons = Array(repeating: 0.0, count: 12)
    buttons[0] = 1
    buttons[1] = 1
    let held = try #require(GamepadFrame(buttons: buttons, triggers: [0,0], sticks: [0,0,0,0]))
    for slot in [SensorSource.gamepad1, .gamepad2] {
        _ = runtime.receiveGamepad(source: slot, frame: idle, now: 1)
        _ = runtime.receiveGamepad(source: slot, frame: held, now: 1.01)
    }
    #expect(runtime.releaseGamepads([.gamepad1], now: 1.02) == [.init(extra, value: 0)])
    #expect(runtime.receiveGamepad(source: .gamepad1, frame: idle, now: 1.03, hostTime: 1.01).isEmpty)
    #expect(runtime.receiveGamepad(source: .gamepad1, frame: held, now: 1.04).isEmpty)
    #expect(runtime.activeSources == [.gamepad2])
    let lift = runtime.receiveGamepad(source: .gamepad2, frame: idle, now: 1.05)
    #expect(lift.count == 2 && Set(lift.map(\.destination)) == [shared, pedal])
    #expect(lift.allSatisfy { $0.value == 0 })
}
