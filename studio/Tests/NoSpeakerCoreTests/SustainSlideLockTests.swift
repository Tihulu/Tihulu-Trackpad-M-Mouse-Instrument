import Testing
@testable import NoSpeakerCore

@Test func sustainSlideLockMomentaryAndDeliberateLatch() {
    var s=SustainSlideLock()
    let a=s.apply(.begin,owner:.screen)
    #expect(a == true)
    let b=s.apply(.end(lock:false),owner:.screen)
    #expect(b == false)
    _=s.apply(.begin,owner:.screen)
    let latched=s.apply(.end(lock:true),owner:.screen)
    #expect(latched == nil)
    #expect(s.phase(.screen) == .locked && s.active)
    let unlock=s.apply(.begin,owner:.screen)
    #expect(unlock == false)
    let end=s.apply(.end(lock:true),owner:.screen)
    #expect(end == nil && !s.active)
}
@Test func sustainSlideLockOwnersAndCancellationAreIsolated() {
    var s=SustainSlideLock()
    _=s.apply(.begin,owner:.screen)
    _=s.apply(.end(lock:true),owner:.screen)
    let native=s.apply(.begin,owner:.native)
    #expect(native == nil)
    let release=s.apply(.end(lock:false),owner:.native)
    #expect(release == nil && s.active)
    let cancelled=s.apply(.cancel,owner:.screen)
    #expect(cancelled == false)
    let stale=s.apply(.end(lock:true),owner:.screen)
    #expect(stale == nil && !s.active)
    _=s.apply(.begin,owner:.native)
    let reset=s.reset()
    #expect(reset == false && !s.active)
}

@Test func explicitSustainLockTogglesOnlyItsOwnerAndIgnoresAnInProgressSlide() {
    var lock = SustainSlideLock()
    #expect(lock.apply(.toggleLock, owner: .screen) == true)
    #expect(lock.phase(.screen) == .locked)
    #expect(lock.apply(.begin, owner: .native) == nil)
    #expect(lock.apply(.toggleLock, owner: .screen) == nil)
    #expect(lock.active && lock.phase(.screen) == .idle)
    #expect(lock.apply(.end(lock: false), owner: .native) == false)

    #expect(lock.apply(.begin, owner: .screen) == true)
    #expect(lock.apply(.toggleLock, owner: .screen) == nil)
    #expect(lock.phase(.screen) == .held)
    #expect(lock.apply(.end(lock: true), owner: .screen) == nil)
    #expect(lock.apply(.begin, owner: .screen) == false)
    #expect(lock.apply(.toggleLock, owner: .screen) == nil)
    #expect(lock.phase(.screen) == .unlocking)
    #expect(lock.apply(.cancel, owner: .screen) == nil)
    #expect(lock.phase(.screen) == .idle && !lock.active)

    #expect(lock.apply(.toggleLock, owner: .screen) == true)
    #expect(lock.apply(.toggleLock, owner: .screen) == false)
}

@Test func touchBarHoldSustainReleasesOnTheLastScreenOrNativeOwner() {
    let owners: [SustainSlideLock.Owner] = [.screen, .native]
    let channel = 4
    let pedal = SensorDestination(.sustain, channel: channel)
    for first in owners {
        for released in owners {
            let second: SustainSlideLock.Owner = first == .screen ? .native : .screen
            let remaining: SustainSlideLock.Owner = released == .screen ? .native : .screen
            var sustain = SustainSlideLock()
            var midi = LegacySustainOwners()

            #expect(sustain.apply(.begin, owner: first, mode: .hold) == true)
            #expect(midi.replace(.touchBar, channels: [channel]) == [.init(pedal, value: 127)])
            #expect(sustain.apply(.begin, owner: second, mode: .hold) == nil)
            #expect(sustain.apply(.end(lock: true), owner: released, mode: .hold) == nil)
            #expect(sustain.phase(released) == .idle && sustain.phase(remaining) == .held)
            #expect(sustain.apply(.cancel, owner: remaining, mode: .hold) == false)
            #expect(midi.replace(.touchBar, channels: []) == [.init(pedal, value: 0)])
            #expect(sustain.apply(.end(lock: false), owner: remaining, mode: .hold) == nil)
        }
    }
}

@Test func touchBarHoldRejectsLockAndToggleRejectsGestureOnset() {
    var sustain = SustainSlideLock()
    #expect(sustain.apply(.toggleLock, owner: .screen, mode: .hold) == nil)
    #expect(sustain.apply(.begin, owner: .native, mode: .toggle) == nil)
    #expect(sustain.apply(.begin, owner: .screen, mode: .hold) == true)
    #expect(sustain.apply(.toggleLock, owner: .screen, mode: .hold) == nil)
    #expect(sustain.phase(.screen) == .held)
    #expect(sustain.reset() == false)
    #expect(!sustain.active)
}

@Test func sustainSlideRequiresDeliberateRightwardTravelAndInsideLift() {
    #expect(SustainSlideGeometry.shouldLock(startX: 60, endX: 128, width: 146))
    #expect(SustainSlideGeometry.shouldLock(startX: 86, endX: 110, width: 146))
    #expect(!SustainSlideGeometry.shouldLock(startX: 120, endX: 128, width: 146))
    #expect(!SustainSlideGeometry.shouldLock(startX: 105, endX: 112, width: 146))
    #expect(!SustainSlideGeometry.shouldLock(startX: 80, endX: 70, width: 146))
    #expect(!SustainSlideGeometry.shouldLock(startX: 80, endX: 147, width: 146))
    #expect(!SustainSlideGeometry.shouldLock(startX: 60, endX: 128, width: 146, inside: false))
    #expect(!SustainSlideGeometry.shouldLock(startX: 0, endX: 40, width: 40))
    #expect(!SustainSlideGeometry.shouldLock(startX: .nan, endX: 128, width: 146))
}

@Test func nativeSlideLockDoesNotReleaseIndependentScreenPedal() {
    var state = SustainSlideLock()
    let down = state.apply(.begin, owner: .native)
    #expect(down == true)
    let latch = state.apply(.end(lock: true), owner: .native)
    #expect(latch == nil)
    #expect(state.phase(.native) == .locked)
    _ = state.apply(.begin, owner: .screen)
    _ = state.apply(.begin, owner: .native)
    _ = state.apply(.end(lock: true), owner: .native)
    #expect(state.phase(.native) == .idle)
    #expect(state.active)
    let up = state.apply(.end(lock: false), owner: .screen)
    #expect(up == false)
}

@Test func sustainLatchUsesBothAxesAndReleasesOnlyTheFingerThatLifted() {
    let cases: [(Double, Double, Bool)] = [
        (30, 0, true), (30, 15, true), (34, 34, true), (30, -0.5, false),
        (30, 30.5, false), (0, 0, false), (30, .nan, false), (.infinity, 15, false)
    ]
    for (height, endY, shouldLatch) in cases {
        let latch = SustainSlideGeometry.shouldLock(startX: 60, endX: 128, endY: endY,
                                                   width: 146, height: height)
        #expect(latch == shouldLatch)
        var pedal = SustainSlideLock()
        _ = pedal.apply(.begin, owner: .screen)
        _ = pedal.apply(.begin, owner: .native)
        let lift = pedal.apply(.end(lock: latch), owner: .native)
        #expect(lift == nil && pedal.active)
        #expect(pedal.phase(.native) == (shouldLatch ? .locked : .idle))
        _ = pedal.apply(.end(lock: false), owner: .screen)
        #expect(pedal.active == shouldLatch)
    }
}
