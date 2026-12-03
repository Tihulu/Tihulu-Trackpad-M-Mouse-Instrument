import Testing
@testable import NoSpeakerCore

@Test func ensembleClockAbsoluteDeadlinesAndMeter() throws {
    var clock = try #require(EnsembleClock(bpm:120,beatsPerBar:3,now:0))
    var beats:[Int] = []
    let interval = clock.interval
    for i in 1...97 {
        let time = Double(i)*interval
        if case .wait(let delay) = clock.tick(now:time-0.001) { #expect(delay > 0 && delay < 0.002) }
        else { Issue.record("Expected wait") }
        if case .pulse(let beat) = clock.tick(now:time+0.001) { if let beat { beats.append(beat) } }
        else { Issue.record("Expected pulse") }
    }
    #expect(beats == [1,2,3,1,2])
}

@Test func ensembleClockNeverBurstsOrRearmsAfterMiss() throws {
    var clock = try #require(EnsembleClock(bpm:120,beatsPerBar:4,now:10))
    #expect(clock.tick(now:10.022) == .pulse(beat:1))
    #expect(clock.tick(now:10.2) == .fault)
    #expect(clock.tick(now:10.21) == .fault)
    var backwards = try #require(EnsembleClock(bpm:120,beatsPerBar:4,now:10))
    #expect(backwards.tick(now:9) == .fault)
    #expect(EnsembleClock(bpm:.nan,beatsPerBar:4,now:0) == nil)
    #expect(EnsembleClock(bpm:120,beatsPerBar:0,now:0) == nil)
    #expect(EnsembleClock(bpm:120,beatsPerBar:4,now:.infinity) == nil)
    #expect(EnsembleClock.Message.clock.rawValue == 0xF8)
}


@Test func builderStopSequenceAttemptsBothCleanupsBeforeTeardownEvenOnFailure() {
    for notesOK in [false,true] {
        for clockOK in [false,true] {
            var steps:[String]=[]
            let result=BuilderStopSequence.run(invalidate:{steps.append("fence")},
                notes:{steps.append("notes");return notesOK},
                clock:{steps.append("clock");return clockOK},
                teardown:{steps.append("teardown")})
            #expect(steps==["fence","notes","clock","teardown"])
            #expect(result.complete==(notesOK && clockOK))
            let notice=result.notice(reason:"Input expired.")
            #expect(notice.contains("Input expired."))
            #expect(notice.contains("Builder MIDI release failed") == !notesOK)
            #expect(notice.contains("Clock Stop failed") == !clockOK)
        }
    }
}

@Test func builderRestartCleanupRetriesIndependentDebtWithoutShortCircuit() {
    var calls:[String]=[]
    let result=BuilderStopSequence.release(notes:{calls.append("notes");return false},
                                          clock:{calls.append("clock");return true})
    #expect(calls==["notes","clock"] && !result.complete)
    #expect(result.clockReleased && !result.notesReleased)
    calls=[]
    let next=BuilderStopSequence.release(notes:{calls.append("notes");return true},
                                        clock:{calls.append("clock");return false})
    #expect(calls==["notes","clock"] && !next.complete)
    #expect(next.notice(reason:"Start refused.").contains("Clock Stop failed"))
}

@Test func stoppedBuilderShowsOnlyOutstandingRecoveryAfterEachRetry() {
    for notesOK in [false, true] {
        for clockOK in [false, true] {
            let state = BuilderStopSequence.release(notes: { notesOK }, clock: { clockOK })
            let notice = state.pendingRecoveryNotice
            #expect((notice == nil) == (notesOK && clockOK))
            #expect((notice?.contains("Builder MIDI release failed") ?? false) == !notesOK)
            #expect((notice?.contains("Clock Stop failed") ?? false) == !clockOK)
        }
    }
}

@Test func builderFailedReleaseDirectsPlayerToOriginalOutput() throws {
    let targets: [SensorDestination] = [
        .init(.note, channel: 2, number: 60), .init(.sustain, channel: 4),
        .init(.pitchBend, channel: 6), .init(.controlChange, channel: 8, number: 1)
    ]
    for target in targets {
        var ledger = PatchOutputLedger()
        let held = ledger.deliver(SensorCommand(target, value: 100)) { _ in true }
        #expect(held)
        let failed = BuilderStopSequence.release(notes: { ledger.releaseAll { _ in false } }, clock: { true })
        let notice = try #require(failed.pendingRecoveryNotice)
        #expect(notice.contains("original MIDI output"))
        #expect(!notice.contains("Clock Stop"))
        var retried: [SensorCommand] = []
        let recovered = BuilderStopSequence.release(notes: {
            ledger.releaseAll { command in
                retried.append(command)
                return true
            }
        }, clock: { true })
        let expected = SensorCommand(target, value: PatchOutputLedger.neutral(target))
        #expect(retried == [expected])
        #expect(recovered.pendingRecoveryNotice == nil)
    }
}
