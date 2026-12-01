import Testing
@testable import NoSpeakerCore

@Test func builderDraftSessionRetainsInvalidUnsavedEditsWithoutSaving() {
    let saved = InstrumentPatch.starter
    var draft = saved
    draft.name = ""
    var session = BuilderDraftSession()
    session.remember(draft,saved:saved)
    #expect(session.resume(saved:saved) == draft)
    #expect(saved == .starter)
    session.clear()
    #expect(session.resume(saved:saved) == saved)
}

@Test func builderDraftSessionDoesNotOverwriteNewSavedInstrument() {
    let saved = InstrumentPatch.starter
    var draft = saved
    draft.name = "Unsaved"
    var newer = saved
    newer.name = "Saved elsewhere"
    var session = BuilderDraftSession()
    session.remember(draft,saved:saved)
    #expect(session.resume(saved:newer) == newer)
    #expect(session.resume(saved:saved) == saved)
    session.remember(draft,saved:saved)
    session.remember(saved,saved:saved)
    #expect(session.resume(saved:saved) == saved)
}

@Test func remoteAdmissionFailurePreservesSavedInstrumentAndPreviousDraft() throws {
    let saved = try InstrumentPatch.read(InstrumentPatch.starter.archive())
    var pending = saved
    pending.name = "My unsaved layout"
    let phone = try #require(MusicianQuickStart.phoneExpression.patch())
    var drafts = BuilderDraftSession()
    drafts.remember(pending, saved: saved)
    var runtime = PhysicalPatchRuntime()

    // This physical runtime refuses phone routes when its remote transport is unavailable.
    #expect(throws: SensorRouterError.self) {
        try drafts.admitRemote(phone, saved: saved) {
            try runtime.configure(phone, allowRemote: false)
        }
    }
    #expect(drafts.activeRemotePatch == nil)
    #expect(drafts.resume(saved: saved) == pending)
}

@Test func remoteRunKeepsItsRoutesAcrossNavigationAndRestartsWithoutSaving() throws {
    let saved = try InstrumentPatch.read(InstrumentPatch.starter.archive())
    let phone = try #require(MusicianQuickStart.phoneDrums.patch())
    let tablet = try #require(MusicianQuickStart.tabletExpression.patch())
    var drafts = BuilderDraftSession()
    var runtime = PhysicalPatchRuntime()
    for selected in [phone, tablet] {
        try drafts.admitRemote(selected, saved: saved) {
            try runtime.configure(selected, allowRemote: true)
        }
        #expect(drafts.activeRemotePatch == selected)
        #expect(drafts.resume(saved: saved) == selected)
        _ = runtime.stop()
        drafts.endRemoteRun()
        #expect(drafts.activeRemotePatch == nil)
        #expect(drafts.resume(saved: saved) == selected)
    }
    drafts.clear()
    #expect(drafts.resume(saved: saved) == .starter)
}
