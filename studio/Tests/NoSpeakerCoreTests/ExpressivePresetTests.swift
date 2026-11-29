import Testing
@testable import NoSpeakerCore

@Test func wahPresetUsesCC4AndFirstNeutralAndScopedRelease() throws {
    let patch = try ExpressivePreset.wah.appending(to: .init(), source: .trackpad, signal: .x, channel: 2)
    #expect(PhysicalPatchRuntime.supports(patch))
    var runtime = PhysicalPatchRuntime()
    try runtime.configure(patch)
    let target = SensorDestination(.controlChange, channel: 2, number: 4)
    let heel = runtime.receive(source: .trackpad, x: 0, y: 0, size: 0.5, hostTime: 1, now: 1)
    #expect(heel == [.init(target, value: 0)])
    let toe = runtime.receive(source: .trackpad, x: 1, y: 0, size: 0.5, hostTime: 1.1, now: 1.1)
    #expect(toe == [.init(target, value: 127)])
    #expect(runtime.stop() == [.init(target, value: 0)])
}

@Test func expressivePresetAppendsWithoutMutatingOrReplacingOtherRoutes() throws {
    let original = InstrumentPatch.starter
    let patch = try ExpressivePreset.expression.appending(to: original, source: .magicMouse,
                                                           signal: .y, channel: 0, inverted: true)
    #expect(Array(patch.routes.prefix(original.routes.count)) == original.routes)
    #expect(patch.routes.last?.calibration.inverted == true)
    #expect(try InstrumentPatch.read(patch.archive()) == patch)
    #expect(throws: ExpressivePresetError.targetConflict) {
        try ExpressivePreset.expression.appending(to: patch, source: .trackpad, signal: .x, channel: 0)
    }
}

@Test func xyPresetRequiresTwoAxesAndProducesIndependentTargets() throws {
    let patch = try ExpressivePreset.xyFilter.appending(to: .init(), source: .trackpad, signal: .x, channel: 0)
    #expect(patch.routes.map(\.signal) == [.x,.y])
    #expect(patch.routes.map(\.destination.number) == [74,71])
    #expect(throws: ExpressivePresetError.unsupportedInput) {
        try ExpressivePreset.xyFilter.appending(to: .init(), source: .lid, signal: .angle, channel: 0)
    }
    let phone = try ExpressivePreset.whammy.appending(to: .init(), source: .phone, signal: .tiltRoll, channel: 0)
    #expect(!PhysicalPatchRuntime.supports(phone))
    #expect(PhysicalPatchRuntime.supports(phone,allowRemote:true))
    #expect(phone.routes.first?.destination.kind == .pitchBend)
}

@Test func firstContinuousNeutralIsSentOnlyWhenOwned() throws {
    var router = SensorRouter()
    let bend = SensorDestination(.pitchBend)
    try router.configure([.init(id: "bend", source: .lid, signal: .angle, destination: bend)])
    #expect(router.panic().isEmpty)
    let id = try router.connect(.lid, now: 1)
    let first = router.ingest(.init(session: id, signal: .angle, value: 0.5, sequence: 1, timestamp: 1), now: 1)
    #expect(first == [.init(bend, value: 8192)])
    let repeatSample = router.ingest(.init(session: id, signal: .angle, value: 0.5, sequence: 2, timestamp: 1.1), now: 1.1)
    #expect(repeatSample.isEmpty)
    #expect(router.disconnect(id).isEmpty)
}

@Test func allRemoteExpressiveSignalsHaveNativeTransport() throws {
    for source in [SensorSource.phone,.tablet] {
        for signal in ExpressivePreset.signals(for:source) {
            let patch = try ExpressivePreset.whammy.appending(to:.init(),source:source,signal:signal,channel:0)
            #expect(PhysicalPatchRuntime.supports(patch,allowRemote:true))
        }
        let patch = try ExpressivePreset.tiltEffects.appending(to:.init(),source:source,signal:.tiltRoll,channel:3)
        #expect(PhysicalPatchRuntime.supports(patch,allowRemote:true))
        #expect(patch.routes.map(\.signal) == [.tiltRoll,.tiltPitch,.tiltYaw])
        #expect(patch.routes.allSatisfy { $0.destination.channel == 3 && $0.response?.smoothingMS == 25 })
        #expect(try InstrumentPatch.read(patch.archive()) == patch)
    }
    #expect(throws:ExpressivePresetError.unsupportedInput) {
        try ExpressivePreset.whammy.appending(to:.init(),source:.phone,signal:.angle,channel:0)
    }
}

@Test func lidSweepUsesComfortableCalibratedDegrees() throws {
    let p = try ExpressivePreset.whammy.appending(to:.init(),source:.lid,signal:.angle,channel:0,lidRange:90...120)
    #expect(PhysicalPatchRuntime.supports(p))
    var runtime = PhysicalPatchRuntime()
    try runtime.configure(p)
    let bend = SensorDestination(.pitchBend)
    #expect(runtime.receiveScalar(source:.lid,value:PhysicalPatchRuntime.normalizedLid(90),hostTime:1,now:1) == [.init(bend,value:0)])
    let middle = runtime.receiveScalar(source:.lid,value:PhysicalPatchRuntime.normalizedLid(105),hostTime:1.1,now:1.1)
    #expect(middle.count == 1)
    #expect(abs((middle.first?.value ?? 0)-8192) <= 1)
    #expect(runtime.receiveScalar(source:.lid,value:PhysicalPatchRuntime.normalizedLid(120),hostTime:1.2,now:1.2) == [.init(bend,value:16383)])
    #expect(runtime.receiveScalar(source:.lid,value:nil,hostTime:1.3,now:1.3) == [.init(bend,value:8192)])
    #expect(ExpressivePreset.lidCalibration(lower:100,upper:105) == nil)
    #expect(ExpressivePreset.lidCalibration(lower:.nan,upper:120) == nil)
}

@Test func universalExpressivePresetsUseExistingValidatedRoutes() throws {
    for preset in ExpressivePreset.allCases where preset != .tiltEffects && preset != .xyFilter {
        for source in ExpressivePreset.sources {
            for signal in ExpressivePreset.signals(for: source) {
                let patch = try preset.appending(to: .init(), source: source, signal: signal,
                                                 channel: 3, curveExponent: 2, smoothingMS: 40)
                #expect(patch.isValid)
                #expect(PhysicalPatchRuntime.supports(patch, allowRemote: true))
                #expect(patch.routes.count == 1)
                #expect(patch.routes.first?.calibration.exponent == 2)
                #expect(patch.routes.first?.response?.smoothingMS == 40)
                #expect(patch.routes.first?.destination.channel == 3)
            }
        }
    }
}

@Test func learnedEffectPresetKeepsRouteOwnershipAndLegacyTiltID() throws {
    let patch = try ExpressivePreset.feedback.appending(to: .init(), source: .lid, signal: .angle, channel: 2)
    #expect(patch.routes.first?.destination.number == 18)
    #expect(throws: ExpressivePresetError.targetConflict) {
        try ExpressivePreset.feedback.appending(to: patch, source: .trackpad, signal: .x, channel: 2)
    }
    #expect(throws: ExpressivePresetError.invalidPatch) {
        try ExpressivePreset.drive.appending(to: .init(), source: .trackpad, signal: .x, channel: 0, curveExponent: .nan)
    }
    #expect(ExpressivePreset.tiltEffects.rawValue == "Tilt Bend + Wah + Expression")
    #expect(ExpressivePreset.tiltEffects.title == "Tilt Bend + Filter + Expression")
}

@Test func customMacroCCAndLiveRangeUseValidatedRouter() throws {
    let patch = try ExpressivePreset.macro.appending(to: .init(), source: .trackpad,
        signal: .x, channel: 2, customCC: 23, outputRange: 0.2...0.6)
    let target = SensorDestination(.controlChange, channel: 2, number: 23)
    #expect(patch.routes.first?.destination == target)
    var runtime = PhysicalPatchRuntime()
    try runtime.configure(patch)
    let low = runtime.receive(source: .trackpad, x: 0, y: 0, size: 0.5, hostTime: 1, now: 1)
    #expect(low == [.init(target, value: 25)])
    let high = runtime.receive(source: .trackpad, x: 1, y: 0, size: 0.5, hostTime: 1.1, now: 1.1)
    #expect(high == [.init(target, value: 76)])
    let stop = runtime.stop()
    #expect(stop == [.init(target, value: 0)])
    #expect(try InstrumentPatch.read(patch.archive()) == patch)
    for cc in [0,6,32,38,64,65,69,96,98,100,101,120,127] {
        #expect(throws: ExpressivePresetError.invalidPatch) {
            try ExpressivePreset.macro.appending(to: .init(), source: .trackpad, signal: .x, channel: 0, customCC: cc)
        }
    }
    #expect(throws: ExpressivePresetError.invalidPatch) {
        try ExpressivePreset.wah.appending(to: .init(), source: .trackpad, signal: .x, channel: 0, customCC: 23)
    }
    #expect(throws: ExpressivePresetError.invalidPatch) {
        try ExpressivePreset.macro.appending(to: .init(), source: .trackpad, signal: .x, channel: 0, outputRange: -1...0.5)
    }
}

@Test func expressivePresetPickerListsOnlySupportedSourcesAndSignals() {
    for preset in ExpressivePreset.allCases {
        #expect(!preset.compatibleSources.isEmpty)
        for source in ExpressivePreset.sources {
            let expected = ExpressivePreset.signals(for:source).filter { preset.supports(source:source,signal:$0) }
            #expect(preset.compatibleSignals(for:source) == expected)
            #expect(preset.compatibleSources.contains(source) == !expected.isEmpty)
        }
    }
    #expect(ExpressivePreset.tiltEffects.compatibleSources == [.phone,.tablet])
    #expect(!ExpressivePreset.xyFilter.compatibleSources.contains(.lid))
    #expect(Set(ExpressivePreset.Category.allCases).count == 4)
}
