import Testing
@testable import NoSpeakerCore

@Test func pocketProgramFeedbackUsesSelectedInputAndSnapshotsBankAtProgramChange() {
    var context = PocketMIDIProgramContext()
    context.select("return-a")
    context.receive([0xc4,73],from:"unselected")
    #expect(context.programs.isEmpty)
    context.receive([0xc4,73],from:"return-a")
    #expect(context.programs.first?.channel == 5)
    #expect(context.programs.first?.program == 73)
    #expect(context.programs.first?.bankMSB == 0)
    context.receive([0xb4,0,9],from:"return-a")
    context.receive([0xb4,32,12],from:"return-a")
    #expect(context.programs.first?.bankMSB == 0)
    context.receive([0xc4,5],from:"return-a")
    #expect(context.programs.first?.program == 5)
    #expect(context.programs.first?.bankMSB == 9)
    #expect(context.programs.first?.bankLSB == 12)
    context.select("return-b")
    #expect(context.programs.isEmpty)
    context.receive([0xc4,40],from:"return-a")
    #expect(context.programs.isEmpty)
    context.receive([0xc0,40],from:"return-b")
    context.receive([0xc0,255],from:"return-b")
    #expect(context.programs.first?.program == 40)
    context.select(nil)
    #expect(context.programs.isEmpty)
}
